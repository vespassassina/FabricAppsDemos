// D43 browser check of the expanded decision disclosure with a deterministic mock connector.
// Edge only, no Fabric, no network beyond the local preview. Run from the worktree root:
//   & '<main>\.vscode\gallery-tools\node_modules\node-win-arm64\bin\node.exe' --test tests\depth-view.browser.mjs
// Not part of scripts/check.ps1. Screenshots go to the git-ignored dist/depth-view.

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogue } from '../src/catalogue.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
const outDir = join(repo, 'dist', 'depth-view');
const profileDir = join(outDir, 'browser-profile');
const edgePath = process.env.SMOKE_EDGE ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const viewports = [
  { name: 'narrow-light', width: 390, height: 844, mobile: true, theme: 'light' },
  { name: 'wide-dark', width: 1440, height: 900, mobile: false, theme: 'dark' },
];
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

let preview, browser, ws, session, base, nextId = 0;
const pending = new Map();
const pageErrors = [];

function send(method, params = {}, sessionId) {
  const id = ++nextId;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 15000);
    pending.set(id, { resolve: v => { clearTimeout(timer); resolve(v); }, reject: e => { clearTimeout(timer); reject(e); } });
  });
}

function onMessage(message) {
  if (message.id !== undefined) {
    const waiter = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) waiter?.reject(new Error(message.error.message));
    else waiter?.resolve(message.result);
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

async function waitFor(fn, arg, timeout = 5000) {
  const deadline = Date.now() + timeout;
  let value;
  do {
    value = await evaluate(fn, arg).catch(() => null);
    if (value) return value;
    await pause(50);
  } while (Date.now() < deadline);
  return value;
}

async function key(name, code, vk, text) {
  const base = { key: name, code, windowsVirtualKeyCode: vk };
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, ...(text ? { text } : {}) }, session);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base }, session);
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

// Runs in the page. Mounts the real Report with the local model plus a deterministic mock depth loader.
async function mount({ id, mode }) {
  const [{ mountIndustry }, { localIndustry }, { catalogue }] = await Promise.all([
    import('/industry.mjs'), import('/industry-data.mjs'), import('/catalogue.mjs'),
  ]);
  document.querySelector('#depth-host')?.remove();
  const host = document.createElement('div');
  host.id = 'depth-host';
  host.dataset.id = id;
  host.style.background = 'var(--canvas)';
  document.body.replaceChildren(host);
  const row = (ordinal, period, segment, entity, metric, unit, baseline, scenario) => ({
    ordinal, period, segment, entity, metric, unit, baseline, scenario,
    evidence: `Synthetic evidence ${ordinal}: <b>not markup</b>`, sourcekey: `SRC-${id}-${ordinal}`,
  });
  const rows = [
    row(1, 'Q1', 'North', 'Alpha', 'Cost', 'EUR', 100, 140), row(2, 'Q1', 'North', 'Beta', 'Cost', 'EUR', -50, -20),
    row(3, 'Q1', 'North', 'Gamma', 'Cost', 'EUR', 0, 5), row(4, 'Q1', 'North', 'Delta', 'Cost', 'EUR', null, 30),
    row(5, 'Q1', 'South', 'Epsilon', 'Cost', 'EUR', 10, 11), row(6, 'Q2', 'North', 'Zeta', 'Cost', 'EUR', 70, 60),
    row(7, 'Q1', 'North', 'Eta', 'Rate', 'percent', 0.5, 0.75),
  ];
  window.__depth = { loads: 0, mode };
  const model = { ...(await localIndustry(id)), depth: async () => {
    window.__depth.loads += 1;
    if (window.__depth.mode === 'fail' && window.__depth.loads === 1) throw new Error('mock connector down');
    return rows;
  } };
  await mountIndustry(host, catalogue.find(entry => entry.id === id), 'report', model);
  return true;
}

function state() {
  const root = document.querySelector('[data-industry-page]');
  const d = root.querySelector('.ip-depth');
  const body = d.querySelector('.ip-depth-body');
  const doc = document.documentElement;
  const pressed = d.querySelector('.dp-row[aria-pressed="true"]');
  return {
    open: d.open, loads: window.__depth.loads, overflow: doc.scrollWidth - doc.clientWidth,
    afterAsk: root.querySelector('.ip-ask').nextElementSibling === d,
    alert: body.querySelector('[role="alert"]')?.textContent ?? null,
    rows: [...d.querySelectorAll('.dp-row')].map(b => b.firstChild.textContent),
    nums: [...d.querySelectorAll('.dp-num')].map(n => n.textContent),
    bars: [...d.querySelectorAll('.dp-row')].map(b => b.querySelectorAll('.dp-bar').length),
    selected: pressed?.firstChild.textContent ?? null,
    evidence: d.querySelector('.dp-evidence')?.textContent ?? '',
    evidenceHtml: d.querySelector('.dp-evidence b') !== null,
    lead: d.querySelector('.dp-lead')?.textContent ?? '',
    focus: document.activeElement?.className || document.activeElement?.tagName,
    focusName: document.activeElement?.firstChild?.textContent ?? '',
    summaryHeight: d.querySelector('summary').getBoundingClientRect().height,
  };
}

before(async () => {
  assert.match(process.version, /^v24\./, `Run with the project Node 24, found ${process.version}`);
  await access(edgePath);
  await rm(outDir, { recursive: true, force: true });
  await mkdir(profileDir, { recursive: true });
  preview = spawn(process.execPath, [join(repo, 'scripts', 'preview.mjs')], { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] });
  base = await new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error(`preview did not start: ${text}`)), 10000);
    preview.stdout.on('data', chunk => {
      text += chunk;
      const match = /Local gallery: (http:\/\/127\.0\.0\.1:\d+)\//.exec(text);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
  });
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
  await send('Page.navigate', { url: `${base}/` }, session);
  assert.ok(await waitFor(() => document.readyState === 'complete' && !!document.querySelector('main'), null, 15000), 'gallery did not load');
});

after(async () => {
  try { ws?.close(); } catch { /* ignored */ }
  browser?.kill();
  preview?.kill();
  await pause(300);
  await rm(profileDir, { recursive: true, force: true }).catch(() => {});
});

for (const viewport of viewports) {
  test(`depth view: all 15 reports, ${viewport.name}`, async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: viewport.mobile }, session);
    await evaluate(({ theme }) => { document.documentElement.dataset.theme = theme; return true; }, { theme: viewport.theme });
    for (const entry of catalogue) {
      pageErrors.length = 0;
      await evaluate(mount, { id: entry.id, mode: 'ok' });
      let s = await evaluate(state);
      assert.equal(s.open, false, `${entry.id}: closed by default`);
      assert.equal(s.loads, 0, `${entry.id}: nothing loads before opening`);
      assert.ok(s.afterAsk, `${entry.id}: disclosure sits beneath the question`);
      assert.ok(s.summaryHeight >= 44, `${entry.id}: summary target ${s.summaryHeight}px`);

      await clickSelector('.ip-depth > summary');
      assert.ok(await waitFor(() => document.querySelectorAll('.dp-row').length > 0), `${entry.id}: rows appear`);
      s = await evaluate(state);
      assert.equal(s.loads, 1);
      // Ranked by absolute gap: Alpha 40, Beta 30, Gamma 5, then unknown gap (Delta) last. Eta (Rate) is another metric.
      assert.deepEqual(s.rows, ['Alpha', 'Beta', 'Gamma', 'Delta'], `${entry.id}: ranked, unknown last`);
      assert.deepEqual(s.bars, [2, 2, 2, 1], `${entry.id}: unknown baseline draws no mark`);
      assert.ok(s.nums[3].includes('Baseline Unknown') && s.nums[3].includes('Gap Unknown'), `${entry.id}: unknown shown, not zero: ${s.nums[3]}`);
      assert.match(s.lead, /Cost · Q1 · EUR/);
      assert.match(s.lead, /Expanded synthetic snapshot/);
      assert.match(s.lead, /Not live/);
      assert.equal(s.selected, 'Alpha');
      assert.ok(s.evidence.includes(`SRC-${entry.id}-1`) && s.evidence.includes('<b>not markup</b>'), `${entry.id}: source key and literal text`);
      assert.equal(s.evidenceHtml, false, 'values never become markup');
      assert.ok(s.overflow <= 0, `${entry.id}: horizontal overflow ${s.overflow}px`);

      await clickSelector('.dp-row', 1);
      s = await evaluate(state);
      assert.equal(s.selected, 'Beta');
      assert.ok(s.evidence.includes(`SRC-${entry.id}-2`));

      if (entry.id === '01' || entry.id === '15') {
        const shot = await send('Page.captureScreenshot', { format: 'png' }, session);
        await mkdir(join(outDir, viewport.name), { recursive: true });
        await writeFile(join(outDir, viewport.name, `${entry.id}-open.png`), Buffer.from(shot.data, 'base64'));
      }
      assert.deepEqual(pageErrors, [], `${entry.id}: page errors`);
    }
  });
}

test('depth view: keyboard, selectors, baseline only and reset', async () => {
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, session);
  await evaluate(mount, { id: '03', mode: 'ok' });
  await clickSelector('.ip-depth > summary');
  await waitFor(() => document.querySelectorAll('.dp-row').length > 0);
  await evaluate(() => { document.querySelector('.dp-row').focus(); return true; });
  await key('ArrowDown', 'ArrowDown', 40);
  let s = await evaluate(state);
  assert.equal(s.focusName, 'Beta', 'arrow moves focus to the next row');
  await key('Enter', 'Enter', 13, '\r');
  s = await evaluate(state);
  assert.equal(s.selected, 'Beta', 'Enter selects the focused row');
  assert.ok(s.evidence.includes('SRC-03-2'));

  // Segment South has one entity; the selection and rows follow.
  await evaluate(() => {
    const select = [...document.querySelectorAll('.dp-field')].find(f => f.firstChild.textContent === 'Segment').lastChild;
    select.value = 'South';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  });
  s = await evaluate(state);
  assert.deepEqual(s.rows, ['Epsilon']);
  assert.equal(s.selected, 'Epsilon');
  assert.match(s.focus, /^SELECT$/, 'focus stays on the selector');

  // Baseline independent of scenario.
  await clickSelector('.dp-toggle input');
  s = await evaluate(state);
  assert.ok(s.nums.every(n => !n.includes('Scenario')), 'scenario hidden');
  assert.ok(s.nums[0].includes('Baseline 10'), 'baseline still shown');
  assert.ok(!s.evidence.includes('Scenario') && !s.evidence.includes('Gap'));

  await clickSelector('.ip-depth button.chip');
  s = await evaluate(state);
  assert.deepEqual(s.rows, ['Alpha', 'Beta', 'Gamma', 'Delta'], 'reset restores the first comparison');
  assert.ok(s.nums[0].includes('Scenario'), 'reset shows the scenario again');
  assert.equal(s.selected, 'Alpha');

  // Metric with another unit never mixes with EUR rows.
  await evaluate(() => {
    const select = [...document.querySelectorAll('.dp-field')].find(f => f.firstChild.textContent === 'Metric').lastChild;
    select.value = select.options[1].value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  });
  s = await evaluate(state);
  assert.deepEqual(s.rows, ['Eta']);
  assert.match(s.lead, /Rate · Q1 · percent/);
});

test('depth view: a failed read is visible, never replaced by other data, and can be retried', async () => {
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, session);
  await evaluate(mount, { id: '12', mode: 'fail' });
  await clickSelector('.ip-depth > summary');
  assert.ok(await waitFor(() => document.querySelector('.ip-depth [role="alert"]')), 'alert shown');
  let s = await evaluate(state);
  assert.match(s.alert, /could not be read from Fabric/);
  assert.match(s.alert, /No other data is shown/);
  assert.deepEqual(s.rows, []);
  assert.ok(!/mock connector/.test(s.alert), 'raw error text is not shown');
  const shot = await send('Page.captureScreenshot', { format: 'png' }, session);
  await mkdir(join(outDir, 'narrow-light'), { recursive: true });
  await writeFile(join(outDir, 'narrow-light', '12-error.png'), Buffer.from(shot.data, 'base64'));
  await clickSelector('.ip-depth button.chip');
  assert.ok(await waitFor(() => document.querySelectorAll('.dp-row').length > 0), 'retry loads');
  s = await evaluate(state);
  assert.equal(s.loads, 2);
  assert.equal(s.alert, null);
});
