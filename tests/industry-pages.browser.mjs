// Browser smoke for the 15 industry Report and Detail pages (D32 single batch).
// Run from the worktree root with the project Node 24:
//   & '<main>\.vscode\gallery-tools\node_modules\node-win-arm64\bin\node.exe' --test --test-reporter=tap tests\industry-pages.browser.mjs
// Serves the gallery with scripts/preview.mjs and drives the installed Microsoft Edge over the
// DevTools protocol using Node built-ins only. Not part of scripts/check.ps1, which runs *.test.mjs only.
// Screenshots, per-page records and summary.json are written to the git-ignored dist/industry-pages.

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogue } from '../src/catalogue.mjs';
import { resolveRoute } from '../src/shell.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
const outDir = join(repo, 'dist', 'industry-pages');
const profileDir = join(outDir, 'browser-profile');
const edgePath = process.env.SMOKE_EDGE ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const views = ['report', 'detail'];
const viewports = [
  { name: 'narrow-light', width: 390, height: 844, mobile: true, theme: 'light' },
  { name: 'wide-dark', width: 1440, height: 900, mobile: false, theme: 'dark' },
];
const wide = viewports[1];
// Interactive controls inside the visualization. Table cells are excluded by the callers.
const CONTROL = 'button:not([disabled]), [role="button"]:not([aria-disabled="true"]), [role="slider"], input:not([disabled]), select:not([disabled]), [tabindex="0"]';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

let preview;
let browserProcess;
let cdp;
let session;
let base;
const errors = [];
const results = [];

// Minimal DevTools protocol client over Node's built-in WebSocket.
class Cdp {
  #ws;
  #nextId = 0;
  #pending = new Map();
  #listeners = [];

  constructor(ws) {
    this.#ws = ws;
    ws.addEventListener('message', event => this.#receive(JSON.parse(event.data)));
  }

  static open(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.addEventListener('open', () => resolve(new Cdp(ws)), { once: true });
      ws.addEventListener('error', () => reject(new Error(`DevTools connection failed: ${url}`)), { once: true });
    });
  }

  send(method, params = {}, sessionId) {
    const id = ++this.#nextId;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    this.#ws.send(JSON.stringify(payload));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new Error(`${method} timed out`));
      }, 15000);
      this.#pending.set(id, {
        resolve: value => { clearTimeout(timer); resolve(value); },
        reject: error => { clearTimeout(timer); reject(error); },
      });
    });
  }

  on(listener) {
    this.#listeners.push(listener);
  }

  close() {
    this.#ws.close();
  }

  #receive(message) {
    if (message.id !== undefined) {
      const pending = this.#pending.get(message.id);
      this.#pending.delete(message.id);
      if (!pending) return;
      if (message.error) pending.reject(new Error(`${message.error.message} (${message.error.code})`));
      else pending.resolve(message.result);
      return;
    }
    for (const listener of this.#listeners) listener(message);
  }
}

function startPreview() {
  preview = spawn(process.execPath, [join(repo, 'scripts', 'preview.mjs')], {
    cwd: repo,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error(`preview did not start: ${text}`)), 10000);
    preview.stdout.on('data', chunk => {
      text += chunk;
      const match = /Local gallery: (http:\/\/127\.0\.0\.1:\d+)\//.exec(text);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    preview.on('exit', code => reject(new Error(`preview exited with ${code}: ${text}`)));
  });
}

async function launchEdge() {
  browserProcess = spawn(edgePath, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-gpu',
    'about:blank',
  ], { stdio: 'ignore' });
  const portFile = join(profileDir, 'DevToolsActivePort');
  const deadline = Date.now() + 20000;
  let lines = [];
  while (lines.length < 2) {
    lines = await readFile(portFile, 'utf8').then(text => text.trim().split('\n'), () => []);
    if (lines.length >= 2) break;
    if (Date.now() > deadline) throw new Error(`Edge did not expose DevTools in ${portFile}`);
    await pause(100);
  }
  return Cdp.open(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
}

async function evaluate(expression) {
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  }, session);
  if (exceptionDetails) {
    throw new Error(`page script failed: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
  }
  return result.value;
}

// Page functions are serialised and must not close over Node variables; pass data as arg.
const evaluateFn = (fn, arg = null) => evaluate(`(${fn.toString()})(${JSON.stringify(arg)})`);

async function waitFor(fn, arg = null, timeout = 5000) {
  const deadline = Date.now() + timeout;
  let value;
  do {
    value = await evaluateFn(fn, arg).catch(() => null);
    if (value) return value;
    await pause(50);
  } while (Date.now() < deadline);
  return value;
}

async function navigate(url) {
  const { errorText } = await cdp.send('Page.navigate', { url }, session);
  if (errorText) throw new Error(`Navigation to ${url} failed: ${errorText}`);
  const loaded = await waitFor(({ href }) => location.href === href && document.readyState === 'complete', { href: url }, 15000);
  assert.ok(loaded, `Timed out loading ${url}`);
}

// Each page loads in a fresh document so tab storage cannot leak between smoke cases.
async function openPage(hash) {
  await navigate(`${base}/#/`);
  await evaluateFn(() => {
    sessionStorage.clear();
    localStorage.clear();
    return true;
  });
  await navigate('about:blank');
  errors.length = 0;
  await navigate(`${base}/${hash}`);
}

async function setViewport({ width, height, mobile }) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }, session);
}

// Uses the app's own Settings control, not a direct dataset write.
async function setTheme(value) {
  const applied = await evaluateFn(({ value }) => {
    const select = document.querySelector('#theme');
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return document.documentElement.dataset.theme;
  }, { value });
  assert.equal(applied, value, `Settings appearance did not apply ${value}`);
}

async function clickAt({ x, y }) {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, session);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, session);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, session);
}

function settled() {
  return !!document.querySelector('[data-industry-page]') ||
    /Page unavailable/.test(document.querySelector('main')?.textContent ?? '');
}

function navSettled() {
  return !!document.querySelector('nav[aria-label="Experience"]');
}

function arrived({ hash }) {
  return location.hash === hash && !!document.querySelector('[data-industry-page]');
}

// Reads the page as the presenter sees it. Numbers come from table cells, not decoration.
function snapshot({ control }) {
  const container = document.querySelector('[data-industry-page]');
  const count = document.querySelectorAll('[data-industry-page]').length;
  const links = [...document.querySelectorAll('nav[aria-label="Experience"] a')].map(a => ({
    text: a.textContent.trim(),
    href: a.getAttribute('href'),
    current: a.getAttribute('aria-current') === 'page',
  }));
  const root = document.documentElement;
  const main = (document.querySelector('main')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const base = { containers: count, links, overflow: root.scrollWidth - root.clientWidth, main };
  if (!container) {
    return { ...base, width: 0, height: 0, text: '', tables: 0, numericCells: 0, controls: 0, evidence: '' };
  }
  const tables = [...container.querySelectorAll('table')];
  const cells = tables.flatMap(table => [...table.querySelectorAll('td, th')]);
  const rect = container.getBoundingClientRect();
  return {
    ...base,
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    text: container.textContent.replace(/\s+/g, ' ').trim(),
    tables: tables.length,
    numericCells: cells.filter(cell => /\d/.test(cell.textContent)).length,
    controls: [...container.querySelectorAll(control)].filter(el => !el.closest('table')).length,
    evidence: tables.map(table => table.textContent.replace(/\s+/g, ' ').trim()).join(' | '),
  };
}

// Finds a real, unobstructed point for a mouse click. Scrolls the target into view first.
function targetOf({ scope, selector }) {
  const root = document.querySelector(scope);
  const el = root && [...root.querySelectorAll(selector)].find(node => !node.closest('table'));
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const rect = el.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  return {
    x,
    y,
    hit: el.contains(document.elementFromPoint(x, y)),
    label: (el.getAttribute('aria-label') || el.textContent || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 80),
  };
}

async function waitForEvidenceChange(previous) {
  const deadline = Date.now() + 2000;
  let now;
  do {
    now = await evaluateFn(snapshot, { control: CONTROL });
    if (now.evidence !== previous.evidence) return now;
    await pause(50);
  } while (Date.now() < deadline);
  return now;
}

function assertNoErrors(label) {
  assert.deepEqual(errors, [], `${label}: captured page errors`);
}

async function checkIndustryPage(entry, view) {
  const hash = `#/${entry.slug}/${view}`;
  await waitFor(settled, null, 5000);
  const page = await evaluateFn(snapshot, { control: CONTROL });
  assert.equal(page.containers, 1,
    `${hash}: expected one [data-industry-page], found ${page.containers}. Main text: "${page.main}"`);
  assert.ok(page.width > 0 && page.height > 0, `${hash}: container has no rendered size (${page.width}x${page.height})`);
  assert.ok(page.text.includes(entry.title), `${hash}: container does not name "${entry.title}"`);
  const current = page.links.find(link => link.href === hash);
  assert.equal(current?.current, true, `${hash}: nav link for this view needs aria-current="page"`);
  assert.ok(page.tables >= 1, `${hash}: no table of numeric evidence`);
  assert.ok(page.numericCells >= 3, `${hash}: expected at least 3 numeric evidence cells, found ${page.numericCells}`);
  assert.ok(page.controls >= 1, `${hash}: no interactive control in the visualization`);
  assert.ok(page.overflow <= 0, `${hash}: horizontal overflow of ${page.overflow}px`);

  const target = await evaluateFn(targetOf, { scope: '[data-industry-page]', selector: CONTROL });
  assert.ok(target, `${hash}: no interactive control found to click`);
  assert.ok(target.hit, `${hash}: control "${target.label}" is covered by another element`);
  await clickAt(target);
  const after = await waitForEvidenceChange(page);
  assert.notEqual(after.evidence, page.evidence,
    `${hash}: clicking "${target.label}" did not change the numeric evidence`);
  assert.ok(after.numericCells >= 3, `${hash}: evidence lost numeric cells after click`);
  assertNoErrors(hash);
  return { clicked: target.label, before: page.evidence, after: after.evidence };
}

async function capture(entry, view, viewport, observed) {
  const name = `${entry.id}-${entry.slug}-${view}`;
  const dir = join(outDir, viewport.name);
  await mkdir(dir, { recursive: true });
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, session);
  await writeFile(join(dir, `${name}.png`), Buffer.from(shot.data, 'base64'));
  const record = {
    id: entry.id,
    slug: entry.slug,
    view,
    viewport: viewport.name,
    errors: [...errors],
    observed,
  };
  await writeFile(join(dir, `${name}.json`), `${JSON.stringify(record, null, 2)}\n`);
  results.push(record);
}

before(async () => {
  assert.match(process.version, /^v24\./, `Run with the project Node 24, found ${process.version}`);
  await access(edgePath).catch(() => {
    throw new Error(`Edge not found at ${edgePath}. Set SMOKE_EDGE to the browser path. No other browser is substituted.`);
  });
  await rm(profileDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  base = await startPreview();
  cdp = await launchEdge();
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId: session } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }));
  for (const domain of ['Page', 'Runtime', 'Log', 'Network']) {
    await cdp.send(`${domain}.enable`, {}, session);
  }
  cdp.on(message => {
    if (message.sessionId !== session) return;
    const { method, params } = message;
    if (method === 'Runtime.exceptionThrown') {
      const details = params.exceptionDetails;
      errors.push(`exception: ${details.exception?.description ?? details.text}`);
    } else if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(params.type)) {
      errors.push(`console.${params.type}: ${params.args.map(arg => arg.value ?? arg.description ?? '').join(' ')}`);
    } else if (method === 'Log.entryAdded' && params.entry.level === 'error' &&
      !params.entry.url?.endsWith('/favicon.ico')) {
      errors.push(`log: ${params.entry.text}${params.entry.url ? ` ${params.entry.url}` : ''}`);
    } else if (method === 'Network.responseReceived' && params.response.status >= 400 &&
      !params.response.url.endsWith('/favicon.ico')) {
      errors.push(`HTTP ${params.response.status}: ${params.response.url}`);
    } else if (method === 'Network.loadingFailed' && !params.canceled) {
      errors.push(`network: ${params.errorText}`);
    }
  });
});

after(async () => {
  if (results.length) {
    await writeFile(join(outDir, 'summary.json'), `${JSON.stringify(results, null, 2)}\n`);
  }
  await cdp?.send('Browser.close').catch(() => {});
  cdp?.close();
  browserProcess?.kill();
  preview?.kill();
});

for (const viewport of [...viewports,
  { name: 'short-light', width: 1280, height: 600, mobile: false, theme: 'light' },
  { name: 'narrow-dark', width: 390, height: 844, mobile: true, theme: 'dark' }]) {
  test(`Executive budget and account trail (${viewport.name})`, async () => {
    const entry = catalogue.find(e => e.id === '01');
    await setViewport(viewport);
    await openPage(`#/${entry.slug}/detail`);
    await setTheme(viewport.theme);
    assert.ok(await waitFor(() => !!document.querySelector('.ip-scroll tbody tr')));
    const read = () => evaluateFn(() => ({
      finding: document.querySelector('.ip-finding').textContent,
      rows: [...document.querySelectorAll('.ip-scroll tbody tr')].map(r => r.innerText),
      chart: document.querySelector('.ip-fig').innerHTML,
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    async function choose(option) {
      await evaluateFn(value => document.querySelector(`[data-option="${value}"]`).focus(), option);
      for (const type of ['keyDown', 'keyUp']) {
        await cdp.send('Input.dispatchKeyEvent', {
          type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : '',
        }, session);
      }
      assert.ok(await waitFor(value => document.activeElement.dataset.option === value &&
        document.activeElement.getAttribute('aria-pressed') === 'true', option));
      return read();
    }
    const approved = await read();
    assert.equal(approved.overflow, false);
    assert.ok(await evaluateFn(mobile => {
      const bridge = document.querySelector('.ip-fig table');
      return !!bridge && bridge.rows.length === 9 && !!bridge.offsetWidth === mobile;
    }, viewport.mobile), 'Show the signed bridge as a readable table on narrow screens');
    assert.match(approved.finding, /−€837\.12/);
    assert.equal(approved.rows.length, 12);
    await capture(entry, 'approved', viewport, { rows: approved.rows.length });
    const original = await choose('Original');
    assert.match(original.finding, /€22,812\.88.*\+€3,387\.63/);
    assert.notEqual(original.chart, approved.chart);
    const payroll = await choose('Payroll');
    assert.equal(payroll.chart, original.chart);
    assert.equal(payroll.rows.length, 2);
    assert.ok(payroll.rows.every(row => row.includes('Payroll')));
    await evaluateFn(() => document.querySelector('.ip-fig').scrollIntoView());
    await evaluateFn(() => Promise.all(document.getAnimations().filter(a => a.effect?.target?.matches('.chip')).map(a => a.finished)));
    await capture(entry, 'payroll', viewport, { rows: payroll.rows.length });
    assert.deepEqual(await choose('All'), original);
    assert.deepEqual(await choose('Approved'), approved);
    assertNoErrors('Executive detail');
  });
}

// D42 local Executive report: compact Month picker, regional drill to channel unit and account, reset, keyboard only.
for (const viewport of [...viewports,
  { name: 'wide-light', width: 1440, height: 900, mobile: false, theme: 'light' },
  { name: 'narrow-dark', width: 390, height: 844, mobile: true, theme: 'dark' }]) {
  test(`Executive ledger drill and reset (${viewport.name})`, async () => {
    const entry = catalogue.find(e => e.id === '01');
    await setViewport(viewport);
    await openPage(`#/${entry.slug}/report`);
    await setTheme(viewport.theme);
    assert.ok(await waitFor(() => !!document.querySelector('.ip-scroll tbody tr')));
    const read = () => evaluateFn(() => ({
      finding: document.querySelector('.ip-finding').textContent,
      rows: [...document.querySelectorAll('.ip-scroll tbody tr')].map(r => r.innerText),
      head: [...document.querySelectorAll('.ip-scroll thead th')].map(h => h.textContent),
      month: document.querySelector('select[data-picker]').value,
      pressed: [...document.querySelectorAll('.ip-ctl button[aria-pressed="true"]')].map(b => b.dataset.option),
      groups: [...document.querySelectorAll('.ip-ctl')].map(g => g.getAttribute('aria-label')),
      active: document.activeElement.dataset.option ?? document.activeElement.dataset.step ?? document.activeElement.tagName,
      reachable: !!document.querySelector('.ip-scroll[tabindex="0"]'),
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    async function enter(selector) {
      await evaluateFn(sel => document.querySelector(sel).focus(), selector);
      for (const type of ['keyDown', 'keyUp']) {
        await cdp.send('Input.dispatchKeyEvent', {
          type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : '',
        }, session);
      }
      await pause(150);
      return read();
    }
    const start = await read();
    assert.deepEqual(start.groups, ['Month', 'Region', 'Channel', 'Period']);
    assert.deepEqual(start.pressed, ['All', 'All', 'Month']);
    assert.equal(start.month, '2026-11');
    assert.equal(start.rows.length, 4, 'four regional offsets');
    assert.match(start.finding, /−€837\.12/);
    assert.equal(start.overflow, false);
    assert.ok(await evaluateFn(mobile => {
      const bridge = document.querySelector('.ip-bridge table');
      return bridge.rows.length === 9 && !!bridge.offsetWidth === mobile;
    }, viewport.mobile), 'signed bridge is a readable table on narrow screens');
    await capture(entry, 'ledger-region', viewport, { rows: start.rows.length });

    const region = await enter('.ip-scroll [data-drill-option="East"]');
    assert.deepEqual(region.pressed, ['East', 'All', 'Month']);
    assert.equal(region.active, 'East', 'focus moves to the Region control and stays in the page');
    assert.equal(region.rows.length, 4, 'four channel units in East');
    await capture(entry, 'ledger-unit', viewport, { rows: region.rows.length });

    const unit = await enter('.ip-scroll [data-drill-option="Partner"]');
    assert.deepEqual(unit.pressed, ['East', 'Partner', 'Month']);
    assert.equal(unit.rows.length, 36, '36 signed accounts for one unit');
    assert.ok(unit.rows.some(row => row.includes('6490') && row.includes('−€357.50')), 'the one-off charge is its own account');
    assert.match(unit.finding, /one-off service charge of −€357\.50/);
    assert.equal(unit.overflow, false);
    await capture(entry, 'ledger-account', viewport, { rows: unit.rows.length });

    const earlier = await enter('button[data-step="-1"]');
    assert.equal(earlier.month, '2026-10');
    assert.ok(earlier.rows.some(row => row.includes('6490') && row.includes('€0.00')), 'explicit zero outside November');
    assert.deepEqual(earlier.pressed, ['East', 'Partner', 'Month'], 'selections survive a month change');
    const ytd = await enter('.ip-ctl button[data-option="Year to date"]');
    assert.deepEqual(ytd.pressed, ['East', 'Partner', 'Year to date']);
    assert.match(ytd.finding, /East · Partner/);
    await evaluateFn(() => {
      const select = document.querySelector('select[data-picker]');
      select.value = '2024-12';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await pause(150);
    const first = await read();
    assert.equal(first.month, '2024-12');
    assert.equal(await evaluateFn(() => document.querySelector('button[data-step="-1"]').disabled), true, 'no earlier month than December 2024');

    const reset = await enter('button[data-reset]');
    assert.deepEqual(reset.pressed, ['All', 'All', 'Month']);
    assert.equal(reset.month, '2024-12', 'reset keeps the month');
    assert.equal(reset.rows.length, 4);
    assert.equal(reset.active, 'BUTTON', 'focus stays on the Reset view button');
    assert.equal(reset.overflow, false);
    assertNoErrors('Executive report');
  });
}

test('fixture: catalogue has 15 demos with unique slugs', () => {
  assert.equal(catalogue.length, 15, 'catalogue must have exactly 15 entries');
  assert.equal(new Set(catalogue.map(entry => entry.slug)).size, 15, 'slugs must be unique');
});

test('route resolver accepts the report and detail final segments', () => {
  for (const entry of catalogue) {
    for (const view of views) {
      const route = resolveRoute(catalogue, `#/${entry.slug}/${view}`);
      assert.equal(route.view, view, `${entry.id} ${view} must resolve to view "${view}"`);
      assert.equal(route.entry?.id, entry.id, `${entry.id} ${view} must resolve to its own entry`);
    }
  }
});

for (const entry of catalogue) {
  for (const view of views) {
    for (const viewport of viewports) {
      test(`${entry.id} ${entry.slug} ${view} is an interactive industry page (${viewport.name})`,
        { timeout: 120000 }, async () => {
          await setViewport(viewport);
          await openPage(`#/${entry.slug}/${view}`);
          let observed = null;
          try {
            await setTheme(viewport.theme);
            observed = await checkIndustryPage(entry, view);
          } finally {
            await capture(entry, view, viewport, observed);
          }
        });
    }
  }
}

for (const entry of catalogue) {
  test(`${entry.id} ${entry.slug} Explore and Guide reach Report and Detail as same-family links`,
    { timeout: 120000 }, async () => {
      await setViewport(wide);
      for (const start of ['guide', 'explore']) {
        await openPage(`#/${entry.slug}/${start}`);
        await waitFor(navSettled, null, 5000);
        const page = await evaluateFn(snapshot, { control: CONTROL });
        for (const view of views) {
          const matches = page.links.filter(link => link.href === `#/${entry.slug}/${view}`);
          assert.equal(matches.length, 1,
            `${start} page: expected one "${view}" link (#/${entry.slug}/${view}), found ${matches.length}. Links: ${JSON.stringify(page.links)}`);
        }
        assertNoErrors(`${entry.slug} ${start}`);
      }

      await openPage(`#/${entry.slug}/explore`);
      await waitFor(navSettled, null, 5000);
      for (const view of views) {
        const hash = `#/${entry.slug}/${view}`;
        const target = await evaluateFn(targetOf, {
          scope: 'nav[aria-label="Experience"]',
          selector: `a[href="${hash}"]`,
        });
        assert.ok(target?.hit, `${view} link is not clickable on the Explore page: ${JSON.stringify(target)}`);
        await clickAt(target);
        const reached = await waitFor(arrived, { hash }, 5000);
        const where = await evaluateFn(() => location.hash, null);
        assert.ok(reached, `"${target.label}" link did not open ${hash} with [data-industry-page]. Now at ${where}`);
        assertNoErrors(`${entry.slug} ${view} link`);
      }
    });
}
