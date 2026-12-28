// D44 browser check of directory and standalone routing. Edge only, no Fabric, no network.
// Every request is answered by this file: the gallery and each child are served from the packaged
// assets under mock *.webapp.fabricapps.net origins with a per-origin launch.mjs; anything else is blocked.
// Run from the worktree root:
//   & '<main>\.vscode\gallery-tools\node_modules\node-win-arm64\bin\node.exe' --test tests\standalone-routing.browser.mjs
// Not part of scripts/check.ps1. Screenshots go to the git-ignored dist/standalone-routing.

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogue } from '../src/catalogue.mjs';
import { galleryAssets } from '../scripts/assets.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
const outDir = join(repo, 'dist', 'standalone-routing');
const profileDir = join(outDir, 'browser-profile');
const edgePath = process.env.SMOKE_EDGE ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const viewports = [
  { name: 'narrow-light', width: 390, height: 844, mobile: true, theme: 'light' },
  { name: 'wide-dark', width: 1440, height: 900, mobile: false, theme: 'dark' },
];
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

const suffix = '.webapp.fabricapps.net';
const GALLERY = `https://gallery${suffix}/`;
const LEGACY = `https://legacy${suffix}/`;
const childUrl = id => `https://demo-${id}${suffix}/`;
const urls = Object.fromEntries(catalogue.map(({ id }) => [id, childUrl(id)]));
const bySlug = Object.fromEntries(catalogue.map(entry => [entry.slug, entry]));
const types = { mjs: 'text/javascript', css: 'text/css', html: 'text/html', webp: 'image/webp' };

const assets = new Map(galleryAssets().filter(([name]) => name !== 'launch.mjs'));
function launchFor(host) {
  if (host === `gallery${suffix}`) return { urls };
  const child = /^demo-(\d\d)\.webapp\.fabricapps\.net$/.exec(host);
  if (child) return { code: child[1], galleryUrl: GALLERY };
  if (host === `legacy${suffix}`) return {};
  return undefined;
}

let browser, ws, session, nextId = 0;
const pending = new Map();
const pageErrors = [];
const blocked = [];
const served = [];

function send(method, params = {}, sessionId) {
  const id = ++nextId;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 15000);
    pending.set(id, { resolve: v => { clearTimeout(timer); resolve(v); }, reject: e => { clearTimeout(timer); reject(e); } });
  });
}

async function intercept({ requestId, request }) {
  const url = new URL(request.url);
  const launch = url.protocol === 'https:' && url.host.endsWith(suffix) ? launchFor(url.host) : undefined;
  const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (launch && name === 'frame-test.html') {
    const src = url.searchParams.get('connected') === '1' ? '/?connected=1' : '/';
    const body = Buffer.from(`<!doctype html><title>frame</title><iframe id="f" src="${src}" style="width:100%;height:700px;border:0"></iframe>`).toString('base64');
    return send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html' }], body }, session);
  }
  if (!launch || request.method !== 'GET') {
    blocked.push(request.url);
    return send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }, session);
  }
  let bytes = name === 'launch.mjs' ? Buffer.from(`export const launch = ${JSON.stringify(launch)};\n`) : assets.get(name);
  if (name === 'index.html' && url.searchParams.get('connected') === '1' && bytes) {
    bytes = Buffer.from(bytes.toString('utf8').replace('data-finance="off"', 'data-finance="on" data-lakes="on"'));
  }
  served.push(`${url.host}/${name}`);
  const headers = [{ name: 'Content-Type', value: types[name.split('.').at(-1)] ?? 'text/plain' }, { name: 'Cache-Control', value: 'no-store' }];
  if (!bytes) return send('Fetch.fulfillRequest', { requestId, responseCode: 404, responseHeaders: headers, body: '' }, session);
  return send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: headers, body: bytes.toString('base64') }, session);
}

function onMessage(message) {
  if (message.id !== undefined) {
    const waiter = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) waiter?.reject(new Error(message.error.message));
    else waiter?.resolve(message.result);
  } else if (message.method === 'Fetch.requestPaused') {
    intercept(message.params).catch(() => {});
  } else if (message.method === 'Runtime.exceptionThrown') {
    pageErrors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    pageErrors.push(message.params.args.map(a => a.value ?? a.description).join(' '));
  }
}

async function evaluate(fn, arg = null) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', {
    expression: `(${fn.toString()})(${JSON.stringify(arg)})`, awaitPromise: true, returnByValue: true,
  }, session);
  if (exceptionDetails) throw new Error(`page script failed: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
  return result.value;
}

async function waitFor(fn, arg, timeout = 8000) {
  const deadline = Date.now() + timeout;
  let value;
  do {
    value = await evaluate(fn, arg).catch(() => null);
    if (value) return value;
    await pause(50);
  } while (Date.now() < deadline);
  return value;
}

async function clickSelector(selector, index = 0) {
  const point = await evaluate(({ selector, index }) => {
    const el = document.querySelectorAll(selector)[index];
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    return { x, y, hit: el.contains(document.elementFromPoint(x, y)) };
  }, { selector, index });
  assert.ok(point?.hit, `${selector}[${index}] is missing or covered`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y }, session);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 }, session);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 }, session);
}

async function open(url, viewport) {
  await send('Emulation.setDeviceMetricsOverride', { width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: viewport.mobile }, session);
  await send('Page.navigate', { url }, session);
  assert.ok(await waitFor(href => location.href.split('#')[0] === href.split('#')[0] && document.readyState === 'complete' && !!document.querySelector('main > *, #f'), url), `did not open ${url}`);
}

const theme = value => evaluate(value => {
  const select = document.querySelector('#theme');
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return document.documentElement.dataset.theme;
}, value);

const at = (origin, hash) => waitFor(({ origin, hash }) => location.origin === origin && location.hash === hash && document.readyState === 'complete' && !!document.querySelector('main > *'), { origin, hash });

const page = () => evaluate(() => {
  const doc = document.documentElement;
  const link = selector => {
    const el = document.querySelector(selector);
    return el ? { href: el.href, text: el.textContent.trim(), current: el.getAttribute('aria-current') } : null;
  };
  return {
    origin: location.origin, hash: location.hash, theme: doc.dataset.theme, overflow: doc.scrollWidth - doc.clientWidth,
    h1: [...document.querySelectorAll('main h1')].map(e => e.textContent), id: document.querySelector('main').dataset.id ?? null,
    focus: document.activeElement?.id || document.activeElement?.tagName, title: document.title,
    brand: link('.brand'), home: link('#home-link'), explore: link('#explore-link'), report: link('#report-link'), guide: link('#guide-link'),
    cards: document.querySelectorAll('#cards article').length, count: document.querySelector('#count')?.textContent ?? null,
    scenario: !!document.querySelector('main .studio, main .rehearsal'), text: document.querySelector('main').textContent,
  };
});

async function shot(viewport, name) {
  const png = await send('Page.captureScreenshot', { format: 'png' }, session);
  await mkdir(join(outDir, viewport.name), { recursive: true });
  await writeFile(join(outDir, viewport.name, `${name}.png`), Buffer.from(png.data, 'base64'));
}

before(async () => {
  await access(edgePath);
  await rm(outDir, { recursive: true, force: true });
  await mkdir(profileDir, { recursive: true });
  browser = spawn(edgePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  const portFile = join(profileDir, 'DevToolsActivePort');
  let lines = [];
  for (const deadline = Date.now() + 20000; lines.length < 2 && Date.now() < deadline; await pause(100)) {
    lines = await readFile(portFile, 'utf8').then(text => text.trim().split('\n'), () => []);
  }
  assert.ok(lines.length >= 2, 'Edge did not expose DevTools');
  ws = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('DevTools connection failed')); });
  ws.onmessage = event => onMessage(JSON.parse(event.data));
  const { targetInfos } = await send('Target.getTargets');
  const target = targetInfos.find(t => t.type === 'page');
  ({ sessionId: session } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true }));
  await send('Runtime.enable', {}, session);
  await send('Page.enable', {}, session);
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, session);
});

after(async () => {
  try { ws?.close(); } catch { /* ignored */ }
  browser?.kill();
  await pause(300);
  await rm(profileDir, { recursive: true, force: true }).catch(() => {});
  assert.deepEqual(blocked, [], 'no request may leave the mock origins');
});

test('legacy build (empty launch) keeps the in-page gallery routing', async () => {
  const viewport = viewports[1];
  await open(LEGACY, viewport);
  await evaluate(() => { window.__same = true; return true; });
  let s = await page();
  assert.equal(s.cards, catalogue.length);
  assert.equal(await evaluate(() => document.querySelector('#open-08').getAttribute('href')), '#/cars/explore');
  await clickSelector('#open-08');
  assert.ok(await at(new URL(LEGACY).origin, '#/cars/explore'));
  assert.equal(await evaluate(() => window.__same === true), true, 'legacy Open stays on the same document');
  s = await page();
  assert.equal(s.home.text, 'Back to Home');
  assert.equal(s.home.href, `${LEGACY}#/`);
  assert.equal(s.brand.href, `${LEGACY}#/`);
});

for (const viewport of viewports) {
  test(`directory to standalone and back: ${viewport.name}`, async () => {
    pageErrors.length = 0;
    served.length = 0;
    await open(GALLERY, viewport);
    assert.equal(await theme(viewport.theme), viewport.theme);
    let s = await page();
    assert.ok(s.overflow <= 0, `directory overflow ${s.overflow}px`);
    assert.equal(await evaluate(() => document.querySelector('.notice').textContent), 'Synthetic data · Fabric apps');
    assert.equal(await evaluate(() => document.querySelector('#connection-state').textContent.trim()), 'Open an app to see its connections.');
    assert.ok(!/Local|Unavailable/.test(await evaluate(() => document.body.textContent.replace(/\s+/g, ' '))), 'no local copy in the directory');
    const demoCode = served.filter(path => path.startsWith('gallery.') && /(industry|studio|rehearsal|sample-data|briefing|scenarios|workforce|insights)[\w-]*\.mjs$/.test(path));
    assert.deepEqual(demoCode, [], 'directory loads no demo code');
    const links = await evaluate(() => [...document.querySelectorAll('#cards article')].map(card => ({
      id: card.dataset.id, open: card.querySelector('a.primary').href, guide: card.querySelector('a[id^="guide-"]').href,
    })));
    assert.equal(links.length, catalogue.length);
    for (const { id, open, guide } of links) {
      const entry = catalogue.find(item => item.id === id);
      assert.equal(open, `${childUrl(id)}#/${entry.slug}/explore`);
      assert.equal(guide, `${childUrl(id)}#/${entry.slug}/guide`);
    }

    // Filters and search keep working, and a card link is a native anchor nothing intercepts.
    await evaluate(() => {
      const search = document.querySelector('#search');
      search.value = 'fleet';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    });
    await evaluate(() => { document.querySelector('[aria-label="Industry: Mobility"]').click(); return true; });
    s = await page();
    await shot(viewport, 'directory-filtered');
    const prevented = await evaluate(() => {
      let result;
      const spy = event => { result = event.defaultPrevented; event.preventDefault(); };
      document.addEventListener('click', spy);
      document.querySelector('#open-08').click();
      document.removeEventListener('click', spy);
      return result;
    });
    assert.equal(prevented, false, 'directory Open is not intercepted');
    await evaluate(() => { window.__directory = true; return true; });
    await clickSelector('#open-08');
    assert.ok(await at(new URL(childUrl('08')).origin, '#/cars/explore'), 'Open reaches the standalone Explore');
    assert.ok(await waitFor(() => !!document.querySelector('main .studio, main .rehearsal')));
    assert.equal(await evaluate(() => window.__directory === true), false, 'a full navigation, not an in-page route');
    assert.equal(await theme(viewport.theme), viewport.theme);

    s = await page();
    assert.equal(s.id, '08');
    assert.equal(s.home.text, 'Back to gallery');
    assert.equal(s.home.href, GALLERY);
    assert.equal(s.brand.href, GALLERY);
    assert.equal(s.explore.current, 'page');
    assert.ok(s.overflow <= 0, `child overflow ${s.overflow}px`);
    await shot(viewport, 'child-explore');

    // Internal links stay in the page and keep theme.
    await evaluate(() => { window.__child = true; return true; });
    await clickSelector('#guide-link');
    assert.ok(await at(new URL(childUrl('08')).origin, '#/cars/guide'));
    s = await page();
    assert.equal(s.theme, viewport.theme);
    assert.equal(s.focus, 'main');
    assert.equal(await evaluate(() => window.__child === true), true);
    await shot(viewport, 'child-guide');
    await clickSelector('#report-link');
    assert.ok(await at(new URL(childUrl('08')).origin, '#/cars/report'));
    assert.ok(await waitFor(() => !!document.querySelector('[data-industry-page]')), 'Report mounts');

    // Back to gallery is an external native link to the directory root.
    await clickSelector('#home-link');
    assert.ok(await at(new URL(GALLERY).origin, ''));
    s = await page();
    assert.equal(s.cards, catalogue.length);
    assert.deepEqual(pageErrors, []);
  });
}

test('directory: an old gallery hash replaces itself with the matching standalone hash and view', async () => {
  const viewport = viewports[0];
  for (const [slug, view] of [['cars', 'guide'], ['executive', 'report'], ['logistics', 'detail'], ['plant', 'explore']]) {
    const entry = bySlug[slug];
    await open(GALLERY, viewport);
    const base = new URL(childUrl(entry.id)).origin;
    const before = await evaluate(() => history.length);
    await send('Page.navigate', { url: `${GALLERY}#/${slug}/${view}` }, session);
    assert.ok(await at(base, `#/${slug}/${view}`), `${slug}/${view} should land on ${base}`);
    const history = await evaluate(() => history.length);
    assert.ok(history <= before + 1, `replace, not push: history ${before} then ${history}`);
  }
  // A hash typed into an open directory redirects too.
  await open(GALLERY, viewport);
  await evaluate(() => { location.hash = '#/hr/guide'; return true; });
  assert.ok(await at(new URL(childUrl('02')).origin, '#/hr/guide'));
  // Junk and unknown hashes never leave the directory.
  for (const hash of ['#/nope/explore', '#/cars/other', '#/cars/explore/extra']) {
    await open(GALLERY, viewport);
    await evaluate(hash => { location.hash = hash; return true; }, hash);
    await pause(300);
    const s = await page();
    assert.equal(s.origin, new URL(GALLERY).origin);
    assert.deepEqual(s.h1, ['Page unavailable']);
  }
});

test('top level keeps cross-app links in the same tab; a Fabric frame navigates the top window without opening a new tab', async () => {
  const viewport = viewports[0];
  const attrs = selector => evaluate(selector => {
    const el = document.querySelector(selector);
    return el && { target: el.getAttribute('target'), rel: el.getAttribute('rel') };
  }, selector);
  await open(GALLERY, viewport);
  assert.deepEqual(await attrs('#open-08'), { target: null, rel: null });
  await open(childUrl('08'), viewport);
  assert.ok(await at(new URL(childUrl('08')).origin, '#/cars/explore'));
  assert.deepEqual(await attrs('#home-link'), { target: null, rel: null });
  assert.deepEqual(await attrs('.brand'), { target: null, rel: null });

  const inFrame = selectors => waitFor(selectors => {
    const doc = document.querySelector('#f')?.contentDocument;
    if (!doc?.querySelector('main > *') || !doc.querySelector(selectors[0])) return null;
    return Object.fromEntries(selectors.map(s => [s, [doc.querySelector(s)?.getAttribute('href'), doc.querySelector(s)?.getAttribute('target'), doc.querySelector(s)?.getAttribute('rel')]]));
  }, selectors);
  // Connected Fabric gallery inside iframe: Open & Guide stay in-frame (#/<slug>/...) with no popup or blocked _top
  await open(`${GALLERY}frame-test.html?connected=1`, viewport);
  let found = await inFrame(['#open-08', '#guide-08']);
  assert.deepEqual(found['#open-08'], ['#/cars/explore', null, null], 'connected framed #open-08 stays in-frame');
  assert.deepEqual(found['#guide-08'], ['#/cars/guide', null, null], 'connected framed #guide-08 stays in-frame');
  // Unconnected cross-origin links inside sandboxed iframe use _blank + noopener noreferrer (never blocked _top)
  await open(`${GALLERY}frame-test.html`, viewport);
  found = await inFrame(['#open-08', '#guide-08']);
  for (const [selector, value] of Object.entries(found)) assert.deepEqual(value.slice(1), ['_blank', 'noopener noreferrer'], `framed ${selector}`);
  await open(`${childUrl('08')}frame-test.html`, viewport);
  found = await inFrame(['#home-link', '.brand']);
  for (const [selector, value] of Object.entries(found)) assert.deepEqual(value.slice(1), ['_blank', 'noopener noreferrer'], `framed ${selector}`);
});

test('standalone: root opens its own Explore, other apps are rejected, links go to the gallery', async () => {
  const viewport = viewports[1];
  const origin = new URL(childUrl('05')).origin;
  await open(childUrl('05'), viewport);
  assert.ok(await at(origin, '#/logistics/explore'), 'root goes to its Explore');
  let s = await page();
  assert.equal(s.id, '05');
  assert.equal(s.explore.current, 'page');
  assert.equal(s.home.text, 'Back to gallery');
  assert.equal(s.home.href, GALLERY);
  assert.equal(s.brand.href, GALLERY);
  assert.equal(s.cards, 0, 'no gallery mosaic in a child');
  await shot(viewport, 'child-root');

  // Another app's route, in any view, never shows that dataset or a mosaic.
  for (const hash of ['#/cars/explore', '#/cars/guide', '#/cars/report', '#/executive/detail']) {
    await evaluate(hash => { location.hash = hash; return true; }, hash);
    assert.ok(await waitFor(() => document.querySelector('main h1')?.textContent === 'Page unavailable'), `${hash} rejected`);
    s = await page();
    assert.equal(s.origin, origin);
    assert.equal(s.id, null);
    assert.equal(s.scenario, false);
    assert.ok(!/Vehicle|Fleet|Executive Briefing/.test(s.text), 'no other app content');
    assert.equal(s.home.text, 'Back to gallery');
    assert.equal(s.home.href, GALLERY);
    assert.equal(s.explore.href, `${childUrl('05')}#/logistics/explore`);
  }
  await shot(viewport, 'child-rejected');

  // The own Explore is reachable again from the rejection page, and root hash returns there too.
  await clickSelector('#explore-link');
  assert.ok(await at(origin, '#/logistics/explore'));
  await evaluate(() => { location.hash = '#/'; return true; });
  assert.ok(await at(origin, '#/logistics/explore'), '#/ also goes to Explore');
  await evaluate(() => { location.hash = ''; return true; });
  assert.ok(await waitFor(() => location.hash === '#/logistics/explore'), 'empty hash goes to Explore');
  await clickSelector('.brand');
  assert.ok(await at(new URL(GALLERY).origin, ''));
});
