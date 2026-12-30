import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function createSwHarness({ swSource, origin = 'https://fake-gallery.webapp.fabricapps.net' } = {}) {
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

  const fetchMock = async input => {
    const url = typeof input === 'string' ? new URL(input, `${origin}/`).href : input.url;
    networkCalls.push(url);
    const res = new Response(`body:${url}`, { status: 200 });
    Object.defineProperty(res, 'type', { value: 'basic' });
    return res;
  };

  const selfObj = {
    location: new URL(`${origin}/sw.mjs`),
    caches: cachesMock,
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    addEventListener(type, fn) { listeners.set(type, fn); },
  };

  runInNewContext(swSource ?? readFileSync(join(ROOT, 'src', 'sw.mjs'), 'utf8'), {
    self: selfObj,
    caches: cachesMock,
    fetch: fetchMock,
    URL,
    Headers,
    Response,
    Promise,
    Set,
  });

  async function dispatchFetch(pathOrUrl, { method = 'GET', mode = 'cors', headers = {} } = {}) {
    const url = new URL(pathOrUrl, `${origin}/`).href;
    let responded = null;
    const waits = [];
    listeners.get('fetch')?.({
      request: { url, method, mode, headers: new Headers(headers) },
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

  return { stores, networkCalls, dispatchFetch, dispatchMessage };
}

test('D94.1: package.mjs stamps deterministic content-hash ?v=<12hex>, data-asset-version, and sw.mjs CACHE_NAME/PRECACHE_URLS', t => {
  const dist = join(ROOT, 'dist');
  const staticA = execFileSync(process.execPath, ['scripts/package.mjs', '--bundle'], {
    cwd: ROOT, encoding: 'utf8', timeout: 30000,
  }).trim();
  const staticB = execFileSync(process.execPath, ['scripts/package.mjs', '--bundle'], {
    cwd: ROOT, encoding: 'utf8', timeout: 30000,
  }).trim();
  const finLakes = execFileSync(process.execPath, ['scripts/package.mjs', '--finance', '--lakes'], {
    cwd: ROOT, encoding: 'utf8', timeout: 30000,
  }).trim();

  t.after(() => {
    for (const dir of [staticA, staticB, finLakes]) {
      if (dirname(dir) === dist && /^gallery-[a-zA-Z0-9]{6}$/.test(relative(dist, dir))) {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  const extractHash = dir => {
    const html = readFileSync(join(dir, 'site', 'index.html'), 'utf8');
    const htmlMatch = html.match(/<html[^>]*\sdata-asset-version="([0-9a-f]{12})"/);
    assert.ok(htmlMatch, `${dir}: index.html must carry data-asset-version="<12hex>"`);
    const hash = htmlMatch[1];
    assert.match(
      html,
      new RegExp(`<link\\s+rel="stylesheet"\\s+href="\\./app\\.bundle\\.css\\?v=${hash}">`),
      `${dir}: stylesheet href must include ?v=${hash}`,
    );
    assert.match(
      html,
      new RegExp(`<script\\s+type="module"\\s+src="\\./app\\.bundle\\.mjs\\?v=${hash}"><\\/script>`),
      `${dir}: module script src must include ?v=${hash}`,
    );
    const sw = readFileSync(join(dir, 'site', 'sw.mjs'), 'utf8');
    assert.ok(
      sw.includes(`fabric-demos-static-${hash}`),
      `${dir}: packaged sw.mjs CACHE_NAME must embed content hash ${hash}`,
    );
    assert.ok(
      sw.includes(`./app.bundle.css?v=${hash}`) && sw.includes(`./app.bundle.mjs?v=${hash}`),
      `${dir}: packaged sw.mjs PRECACHE_URLS must pre-cache versioned CSS and JS`,
    );
    return hash;
  };

  const hashA = extractHash(staticA);
  const hashB = extractHash(staticB);
  const hashFin = extractHash(finLakes);

  assert.equal(hashA, hashB, 'identical inputs must produce deterministic content hash');
  assert.notEqual(hashA, hashFin, '--finance --lakes adds briefing.mjs and prunes fixtures, so its content hash must differ');
});

test('D94.2: sw.mjs caches ?v=<hash> static assets cache-first, misses immediately on new hash, and still bypasses non-version queries', async () => {
  const h = createSwHarness();

  // First fetch of versioned CSS & JS hits network and populates cache
  const r1 = await h.dispatchFetch('/app.bundle.css?v=111111111111');
  assert.ok(r1, 'sw.mjs must handle ?v=<hash> static CSS');
  assert.equal(await r1.text(), 'body:https://fake-gallery.webapp.fabricapps.net/app.bundle.css?v=111111111111');
  assert.equal(h.networkCalls.length, 1);

  // Repeat fetch of same ?v= hash is served from cache with 0 network calls
  const r2 = await h.dispatchFetch('/app.bundle.css?v=111111111111');
  assert.equal(await r2.text(), 'body:https://fake-gallery.webapp.fabricapps.net/app.bundle.css?v=111111111111');
  assert.equal(h.networkCalls.length, 1, 'same ?v=<hash> must resolve from Cache Storage');

  // New build hash ?v=222222222222 is an immediate cache miss and fetches fresh bytes
  const r3 = await h.dispatchFetch('/app.bundle.css?v=222222222222');
  assert.equal(await r3.text(), 'body:https://fake-gallery.webapp.fabricapps.net/app.bundle.css?v=222222222222');
  assert.equal(h.networkCalls.length, 2, 'changed ?v=<hash> must bypass old cached entry and fetch fresh bytes');

  // WARM_STATIC warms versioned split modules too
  await h.dispatchMessage({
    type: 'WARM_STATIC',
    urls: ['./system-twins.mjs?v=222222222222', './launch.mjs?v=222222222222'],
  });
  const afterWarm = h.networkCalls.length;
  const warmModule = await h.dispatchFetch('/system-twins.mjs?v=222222222222');
  assert.ok((await warmModule.text()).includes('system-twins.mjs?v=222222222222'));
  assert.equal(h.networkCalls.length, afterWarm, 'WARM_STATIC must pre-cache versioned split modules');

  // Arbitrary query parameters, network-first config files with queries, and auth/BaaS paths remain bypassed
  assert.equal(await h.dispatchFetch('/frame-test.html?connected=1'), null, 'must bypass HTML query params');
  assert.equal(await h.dispatchFetch('/app.bundle.mjs?token=secret'), null, 'must bypass non-?v= query params');
  assert.equal(await h.dispatchFetch('/launch.mjs?v=222222222222'), null, 'must never treat launch.mjs as immutable static');
  assert.equal(await h.dispatchFetch('/bindings.mjs?v=222222222222'), null, 'must never treat bindings.mjs as immutable static');
  assert.equal(await h.dispatchFetch('/BaaSService/connectors/finance/executeQuery?v=222222222222'), null, 'must bypass BaaSService even with ?v=');
});

test('D94.3: app.mjs versions dynamic module imports via data-asset-version and registers sw.mjs with updateViaCache: none', () => {
  const appSrc = readFileSync(join(ROOT, 'src', 'app.mjs'), 'utf8');
  assert.match(appSrc, /dataset\.assetVersion/, 'app.mjs must read html[data-asset-version]');
  assert.match(appSrc, /updateViaCache:\s*['"]none['"]/, 'app.mjs must bypass HTTP cache when checking sw.mjs');
  assert.match(appSrc, /\.update(?:\?\.)?\s*\(/, 'app.mjs must proactively check for sw.mjs updates');
  assert.match(appSrc, /controllerchange/, 'app.mjs must handle Service Worker controller upgrades');
  // Every ./briefing.mjs load must go through the versioned import helper rather than raw unversioned import()
  assert.doesNotMatch(appSrc, /\bimport\(\s*['"]\.\/briefing\.mjs['"]\s*\)/, 'briefing.mjs imports must be cache-busted via versioned helper');
});

test('D94.4: rayfin.yml and connected staging scripts allow direct static URL access while keeping Entra Fabric auth enabled', () => {
  const rayfinYml = readFileSync(join(ROOT, 'rayfin', 'rayfin.yml'), 'utf8');
  assert.match(rayfinYml, /assetAccess:\s*public/, 'rayfin.yml must set staticHosting.assetAccess: public so direct *.webapp.fabricapps.net visits do not fail with HTTP 401');
  assert.match(rayfinYml, /auth:\s*\r?\n\s*enabled:\s*true/, 'rayfin.yml must keep auth.enabled: true');
  assert.match(rayfinYml, /fabric:\s*\r?\n\s*enabled:\s*true/, 'rayfin.yml must keep fabric.enabled: true for Entra data connectors');

  const stageConnected = readFileSync(join(ROOT, 'scripts', 'stage-connected.ps1'), 'utf8');
  const stageLakes = readFileSync(join(ROOT, 'scripts', 'stage-lakes.ps1'), 'utf8');
  assert.doesNotMatch(stageConnected, /assetAccess:\s*protected/, 'stage-connected.ps1 must accept public static hosting');
  assert.doesNotMatch(stageLakes, /assetAccess:\s*protected/, 'stage-lakes.ps1 must accept public static hosting');
});
