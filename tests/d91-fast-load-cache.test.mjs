import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { get as httpGet } from 'node:http';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { assetCacheHeaders, galleryAssets, ifNoneMatchHit } from '../scripts/assets.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function createSwHarness({ origin = 'https://fake-gallery.webapp.fabricapps.net', networkImpl } = {}) {
  const listeners = new Map();
  const stores = new Map();
  const networkCalls = [];

  const getStore = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    return {
      async match(req) {
        const key = typeof req === 'string' ? new URL(req, `${origin}/`).href : req.url;
        const stored = map.get(key);
        return stored ? stored.clone() : undefined;
      },
      async put(req, res) {
        const key = typeof req === 'string' ? new URL(req, `${origin}/`).href : req.url;
        map.set(key, res.clone());
      },
      async add(url) {
        const full = new URL(url, `${origin}/`).href;
        const res = await fetchMock({ url: full, method: 'GET', mode: 'cors', headers: new Headers() });
        if (res.ok) map.set(full, res.clone());
      },
    };
  };

  const cachesMock = {
    open: getStore,
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(req) {
      const key = typeof req === 'string' ? new URL(req, `${origin}/`).href : req.url;
      for (const map of stores.values()) {
        if (map.has(key)) return map.get(key).clone();
      }
      return undefined;
    },
  };

  const makeResponse = (body, status = 200, type = 'basic') => {
    const res = new Response(body, { status });
    Object.defineProperty(res, 'type', { value: type });
    return res;
  };

  const fetchMock = async input => {
    const url = typeof input === 'string' ? new URL(input, `${origin}/`).href : input.url;
    networkCalls.push(url);
    if (networkImpl) return networkImpl(url, makeResponse);
    return makeResponse(`body:${url}`, 200, 'basic');
  };

  let claimed = false;
  let skippedWaiting = false;
  const selfObj = {
    location: new URL(`${origin}/sw.mjs`),
    caches: cachesMock,
    skipWaiting: async () => { skippedWaiting = true; },
    clients: { claim: async () => { claimed = true; } },
    addEventListener(type, fn) { listeners.set(type, fn); },
  };

  const swCode = readFileSync(join(ROOT, 'src', 'sw.mjs'), 'utf8');
  runInNewContext(swCode, {
    self: selfObj,
    caches: cachesMock,
    fetch: fetchMock,
    URL,
    Headers,
    Response,
    Promise,
    Set,
  });

  async function dispatchInstall() {
    const waits = [];
    listeners.get('install')?.({ waitUntil: p => waits.push(p) });
    await Promise.all(waits);
  }

  async function dispatchActivate() {
    const waits = [];
    listeners.get('activate')?.({ waitUntil: p => waits.push(p) });
    await Promise.all(waits);
  }

  async function dispatchFetch(pathOrUrl, { method = 'GET', mode = 'cors', headers = {} } = {}) {
    const url = new URL(pathOrUrl, `${origin}/`).href;
    let responded = null;
    const waits = [];
    const req = {
      url,
      method,
      mode,
      headers: new Headers(headers),
    };
    listeners.get('fetch')?.({
      request: req,
      respondWith: p => { responded = p; },
      waitUntil: p => waits.push(p),
    });
    const res = responded ? await responded : null;
    await Promise.all(waits);
    return res;
  }

  async function dispatchMessage(data) {
    const waits = [];
    listeners.get('message')?.({ data, waitUntil: p => waits.push(p) });
    await Promise.all(waits);
  }

  return { stores, networkCalls, dispatchInstall, dispatchActivate, dispatchFetch, dispatchMessage, state: () => ({ claimed, skippedWaiting }) };
}

test('D91.1: sw.mjs caches static photos/JS/CSS cache-first, keeps config/HTML network-first, evicts stale caches, and bypasses BaaS/auth', async () => {
  assert.ok(existsSync(join(ROOT, 'src', 'sw.mjs')), 'src/sw.mjs must exist');
  assert.ok(galleryAssets().some(([name]) => name === 'sw.mjs'), 'galleryAssets() must ship sw.mjs');

  const h = createSwHarness();
  h.stores.set('fabric-demos-static-v1.8.0', new Map([['https://fake-gallery.webapp.fabricapps.net/old.mjs', new Response('old')]]));

  await h.dispatchInstall();
  await h.dispatchActivate();
  assert.equal(h.state().skippedWaiting, true, 'install calls skipWaiting()');
  assert.equal(h.state().claimed, true, 'activate claims clients');
  assert.equal(h.stores.has('fabric-demos-static-v1.8.0'), false, 'activate evicts old versioned caches');

  // Static photo: first fetch hits network & caches; second fetch hits Cache Storage with zero network calls
  h.networkCalls.length = 0;
  const p1 = await h.dispatchFetch('/photos/08.webp');
  assert.equal(await p1.text(), 'body:https://fake-gallery.webapp.fabricapps.net/photos/08.webp');
  assert.equal(h.networkCalls.length, 1);

  const p2 = await h.dispatchFetch('/photos/08.webp');
  assert.equal(await p2.text(), 'body:https://fake-gallery.webapp.fabricapps.net/photos/08.webp');
  assert.equal(h.networkCalls.length, 1, 'second photo request must be served from Cache Storage with 0 network calls');

  // Static JS bundle: cached on first fetch, served from cache on repeat fetch
  const j1 = await h.dispatchFetch('/briefing.mjs');
  assert.ok((await j1.text()).includes('briefing.mjs'));
  const beforeRepeat = h.networkCalls.length;
  const j2 = await h.dispatchFetch('/briefing.mjs');
  assert.ok((await j2.text()).includes('briefing.mjs'));
  assert.equal(h.networkCalls.length, beforeRepeat, 'repeat briefing.mjs request must hit Cache Storage');

  // Mutable deployment config (launch.mjs, bindings.mjs, index.html): network-first on every load
  const countBeforeCfg = h.networkCalls.length;
  await h.dispatchFetch('/launch.mjs');
  await h.dispatchFetch('/launch.mjs');
  await h.dispatchFetch('/bindings.mjs');
  await h.dispatchFetch('/', { mode: 'navigate' });
  assert.equal(h.networkCalls.length, countBeforeCfg + 4, 'launch.mjs, bindings.mjs, and index navigation must be network-first');

  // Strict security bypass: BaaSService, auth, non-GET, Authorization header, cross-origin, and query strings
  const countBeforeBypass = h.networkCalls.length;
  assert.equal(await h.dispatchFetch('/BaaSService/connectors/finance/executeQuery'), null, 'must bypass /BaaSService/');
  assert.equal(await h.dispatchFetch('/.auth/me'), null, 'must bypass /.auth/');
  assert.equal(await h.dispatchFetch('/photos/01.webp', { method: 'POST' }), null, 'must bypass non-GET');
  assert.equal(await h.dispatchFetch('/app.mjs', { headers: { Authorization: 'Bearer secret' } }), null, 'must bypass Authorization requests');
  assert.equal(await h.dispatchFetch('https://api.fabric.microsoft.com/v1/workspaces'), null, 'must bypass cross-origin');
  assert.equal(await h.dispatchFetch('/frame-test.html?connected=1'), null, 'must bypass query-parameter requests');
  assert.equal(h.networkCalls.length, countBeforeBypass, 'bypassed requests are left to the browser');

  // Background idle pre-warm message caches unvisited static assets and ignores disallowed paths
  await h.dispatchMessage({
    type: 'WARM_STATIC',
    urls: ['./photos/01.webp', './system-twins.mjs', './BaaSService/secret.mjs', './bindings.mjs'],
  });
  const countAfterWarm = h.networkCalls.length;
  const warmHit = await h.dispatchFetch('/photos/01.webp');
  assert.ok((await warmHit.text()).includes('/photos/01.webp'));
  assert.equal(h.networkCalls.length, countAfterWarm, 'pre-warmed photo resolves from Cache Storage with 0 network calls');
});

test('D91.2: preview.mjs + assets.mjs serve Cache-Control, SHA-1 ETag, HTTP 304 Not Modified, and worker-src CSP', async t => {
  const previewSrc = readFileSync(join(ROOT, 'scripts', 'preview.mjs'), 'utf8');
  assert.match(previewSrc, /worker-src 'self'/, 'preview.mjs CSP must allow same-origin worker-src');
  assert.match(previewSrc, /connect-src 'self'/, 'preview.mjs CSP must allow same-origin connect-src for SW fetch');

  const indexHtml = readFileSync(join(ROOT, 'src', 'index.html'), 'utf8');
  assert.match(indexHtml, /<link\s+rel="modulepreload"\s+href="\.\/launch\.mjs"/, 'index.html must modulepreload launch.mjs');

  const photoHeader = assetCacheHeaders('photos/01.webp', Buffer.from('webp-bytes'));
  assert.match(photoHeader.etag, /^"[0-9a-f]{40}"$/, 'assetCacheHeaders produces quoted SHA-1 ETag');
  assert.equal(photoHeader.cacheControl, 'public, max-age=3600, must-revalidate');
  assert.equal(assetCacheHeaders('index.html', Buffer.from('<html/>')).cacheControl, 'no-cache');
  assert.equal(assetCacheHeaders('launch.mjs', Buffer.from('export default {}')).cacheControl, 'no-cache');
  assert.equal(ifNoneMatchHit(`W/${photoHeader.etag}`, photoHeader.etag), true);
  assert.equal(ifNoneMatchHit('"deadbeef"', photoHeader.etag), false);

  // Spawn live preview server and verify HTTP 200 ETag/Cache-Control + HTTP 304 Not Modified
  const proc = spawn(process.execPath, [join(ROOT, 'scripts', 'preview.mjs')], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => proc.kill());

  const baseUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('preview.mjs start timeout')), 8000);
    let buf = '';
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', chunk => {
      buf += chunk;
      const m = buf.match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (m) {
        clearTimeout(timer);
        resolve(m[0]);
      }
    });
    proc.once('exit', code => {
      clearTimeout(timer);
      reject(new Error(`preview.mjs exited early (${code})`));
    });
  });

  const requestPath = (path, headers = {}) => new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const req = httpGet({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      headers: { Host: url.host, ...headers },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
  });

  const firstPhoto = await requestPath('/photos/01.webp');
  assert.equal(firstPhoto.status, 200);
  assert.match(firstPhoto.headers.etag ?? '', /^"[0-9a-f]{40}"$/);
  assert.equal(firstPhoto.headers['cache-control'], 'public, max-age=3600, must-revalidate');
  assert.ok(firstPhoto.body.length > 100);

  const cachedPhoto = await requestPath('/photos/01.webp', { 'If-None-Match': firstPhoto.headers.etag });
  assert.equal(cachedPhoto.status, 304, 'matching If-None-Match must return 304 Not Modified');
  assert.equal(cachedPhoto.headers.etag, firstPhoto.headers.etag);
  assert.equal(cachedPhoto.body.length, 0, '304 response must carry empty body');

  const missPhoto = await requestPath('/photos/01.webp', { 'If-None-Match': '"0000000000000000000000000000000000000000"' });
  assert.equal(missPhoto.status, 200, 'mismatched If-None-Match must return 200 with full body');
  assert.equal(missPhoto.body.length, firstPhoto.body.length);

  const rootDoc = await requestPath('/');
  assert.equal(rootDoc.status, 200);
  assert.equal(rootDoc.headers['cache-control'], 'no-cache', 'root HTML must revalidate via no-cache + ETag');
  const root304 = await requestPath('/', { 'If-None-Match': rootDoc.headers.etag });
  assert.equal(root304.status, 304, 'revalidated unchanged root HTML returns 304');
});

test('D91.3: package.mjs --finance --lakes and --bundle emit app.bundle.css + app.bundle.mjs and prune redundant source modules', t => {
  const dist = join(ROOT, 'dist');
  const finRoot = execFileSync(process.execPath, ['scripts/package.mjs', '--finance', '--lakes'], {
    cwd: ROOT, encoding: 'utf8', timeout: 30000,
  }).trim();
  const staticRoot = execFileSync(process.execPath, ['scripts/package.mjs', '--bundle'], {
    cwd: ROOT, encoding: 'utf8', timeout: 30000,
  }).trim();
  t.after(() => {
    for (const dir of [finRoot, staticRoot]) {
      if (dirname(dir) === dist && /^gallery-[a-zA-Z0-9]{6}$/.test(relative(dist, dir))) {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  for (const [label, dir, expectFinance] of [['--finance --lakes', finRoot, true], ['--bundle', staticRoot, false]]) {
    const html = readFileSync(join(dir, 'site', 'index.html'), 'utf8');
    const cssLinks = [...html.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g)].map(m => m[1]);
    assert.equal(cssLinks.length, 1, `${label}: packaged index.html must load one bundled stylesheet`);
    assert.match(cssLinks[0], /^\.\/app\.bundle\.css\?v=[0-9a-f]{12}$/, `${label}: packaged index.html must load cache-busted ./app.bundle.css?v=<hash>`);
    assert.match(html, /<script\s+type="module"\s+src="\.\/app\.bundle\.mjs\?v=[0-9a-f]{12}"><\/script>/, `${label}: packaged index.html must load cache-busted ./app.bundle.mjs?v=<hash>`);
    assert.equal(html.includes('data-finance="on"'), expectFinance, `${label}: data-finance flag mismatch`);

    const bundledCss = readFileSync(join(dir, 'site', 'app.bundle.css'), 'utf8');
    const rawCssBytes = ['tokens.css', 'gallery.css', 'rehearsal.css', 'studio.css', 'industry.css']
      .reduce((sum, f) => sum + readFileSync(join(ROOT, 'src', f)).length, 0);
    assert.ok(bundledCss.length < rawCssBytes * 0.85, `${label}: app.bundle.css must be minified (<85% of raw 5-file CSS)`);

    const appJs = readFileSync(join(dir, 'site', 'app.bundle.mjs'), 'utf8');
    // Static imports like ./shell.mjs and ./art.mjs are inlined into app.bundle.mjs or shared chunk-*, while ./launch.mjs stays external
    assert.doesNotMatch(appJs, /from\s*["']\.\/shell\.mjs["']/, `${label}: app.bundle.mjs must bundle shell.mjs rather than waterfall-fetching it`);
    assert.match(appJs, /["']\.\/launch\.mjs["']/, `${label}: app.bundle.mjs must keep ./launch.mjs external per deployment`);
    assert.ok(existsSync(join(dir, 'site', 'sw.mjs')), `${label}: packaged site must include sw.mjs`);
    const swBundled = readFileSync(join(dir, 'site', 'sw.mjs'), 'utf8');
    assert.ok(swBundled.includes('./app.bundle.css') && swBundled.includes('./app.bundle.mjs'), `${label}: packaged sw.mjs precaches app.bundle.css and app.bundle.mjs`);

    const shipped = new Set(readdirSync(join(dir, 'site')));
    assert.ok([...shipped].some(f => f.startsWith('chunk-') && f.endsWith('.mjs')), `${label}: code-split shared chunks must be emitted`);
    for (const pruned of ['tokens.css', 'gallery.css', 'rehearsal.css', 'studio.css', 'industry.css', 'app.mjs', 'shell.mjs', 'art.mjs', 'twin-stage.mjs', 'cad3d.mjs']) {
      assert.equal(shipped.has(pruned), false, `${label}: redundant unbundled source file ${pruned} must be pruned`);
    }
  }
});

test('D91.4: app.mjs parallelizes module+data loads, sets intrinsic cover dimensions/priority, and routes connected gallery in-app', () => {
  const appSrc = readFileSync(join(ROOT, 'src', 'app.mjs'), 'utf8');

  // Service Worker registration
  assert.match(appSrc, /serviceWorker\.register\(\s*['"]\.\/sw\.mjs['"]/, 'app.mjs must register ./sw.mjs');

  // Intrinsic dimensions & async decode on cover images
  assert.match(appSrc, /width="1024"\s+height="302"/, 'cover photos must declare intrinsic 1024x302 dimensions');
  assert.match(appSrc, /decoding="async"/, 'cover photos must decode asynchronously');
  assert.match(appSrc, /fetchpriority=/, 'cover photos must prioritize above-the-fold cards vs lazy off-screen cards');

  // Connected gallery routes in-app (#/<slug>/...) both top-level and framed when lakeOn is enabled
  assert.ok(appSrc.includes('!standalone && !lakeOn && launch.urls'),
    'Connected gallery (lakeOn) must keep bases undefined so card navigation stays fast in-app without cross-origin reloads');

  // Parallel loading in showData: system-twins and workflow-workbench imports start concurrently with data read
  const showDataSlice = appSrc.slice(appSrc.indexOf('async function showData'), appSrc.indexOf('function renderTourBar'));
  assert.match(showDataSlice, /const\s+twinModPromise\s*=/, 'showData must start system-twins import before awaiting readLake');
  assert.match(showDataSlice, /const\s+wbModPromise\s*=/, 'showData must start workflow-workbench import before awaiting readLake');
});
