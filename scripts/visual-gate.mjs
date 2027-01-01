// Headless Microsoft Edge CDP visual and DOM gate across all 23 surfaces (Home plus 01 to 22).
// Uses only Node built-ins and an isolated temp profile; never touches user browser sessions.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { get as httpGet } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogue, DASHBOARD_IDS, FOLIO_DASHBOARD_IDS } from '../src/catalogue.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findEdge() {
  for (const p of EDGE_CANDIDATES) if (existsSync(p)) return p;
  throw new Error('Microsoft Edge executable not found in standard Program Files paths.');
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    httpGet(url, res => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

function startPreview() {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, ['scripts/preview.mjs'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buf = '';
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error(`Preview server timed out: ${buf}`));
    }, 10000);
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', chunk => {
      buf += chunk;
      const m = buf.match(/http:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        clearTimeout(timer);
        resolve({ proc, baseUrl: `http://127.0.0.1:${m[1]}` });
      }
    });
    proc.on('exit', code => {
      clearTimeout(timer);
      reject(new Error(`Preview exited early (${code}): ${buf}`));
    });
  });
}

function startEdge(edgePath, userDataDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn(edgePath, [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let errBuf = '';
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error(`Edge DevTools startup timed out: ${errBuf}`));
    }, 15000);
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', chunk => {
      errBuf += chunk;
      const m = errBuf.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/[^\r\n]+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ proc, port: Number(m[2]), browserWsUrl: m[1] });
      }
    });
    proc.on('exit', code => {
      clearTimeout(timer);
      reject(new Error(`Edge exited early (${code}): ${errBuf}`));
    });
  });
}

class CdpSession {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.seq = 0;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve(), { once: true });
      this.ws.addEventListener('error', e => reject(e), { once: true });
    });
    this.ws.addEventListener('message', ev => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(`${msg.error.message} (${JSON.stringify(msg.error)})`));
          else p.resolve(msg.result);
        }
      } else if (msg.method) {
        const list = this.listeners.get(msg.method);
        if (list) for (const fn of list) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const outDir = process.env.VISUAL_GATE_DIR || join(tmpdir(), 'fabric-demos-visual-gate');
  mkdirSync(outDir, { recursive: true });
  const profileDir = mkdtempSync(join(tmpdir(), 'msedge-gate-profile-'));
  const edgePath = findEdge();

  let preview = null;
  let edge = null;
  let cdp = null;

  try {
    preview = await startPreview();
    edge = await startEdge(edgePath, profileDir);

    const targets = await fetchJson(`http://127.0.0.1:${edge.port}/json/list`);
    const pageTarget = targets.find(t => t.type === 'page');
    if (!pageTarget) throw new Error('No page target found in headless Edge.');

    cdp = new CdpSession(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    const runtimeErrors = [];
    const networkFailures = [];
    let currentRoute = 'boot';

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');

    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        window.__cspViolations = [];
        document.addEventListener('securitypolicyviolation', e => {
          window.__cspViolations.push({
            directive: e.violatedDirective,
            blockedURI: e.blockedURI,
            sample: e.sample || '',
            sourceFile: e.sourceFile || '',
            lineNumber: e.lineNumber || 0
          });
        });
      `,
    });

    cdp.on('Runtime.exceptionThrown', params => {
      runtimeErrors.push({
        route: currentRoute,
        kind: 'exception',
        text: params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || 'Uncaught exception',
      });
    });

    cdp.on('Runtime.consoleAPICalled', params => {
      if (params.type === 'error') {
        const text = (params.args || []).map(a => a.value ?? a.description ?? '').join(' ');
        runtimeErrors.push({ route: currentRoute, kind: 'console.error', text });
      }
    });

    cdp.on('Log.entryAdded', params => {
      if (params.entry?.level === 'error') {
        runtimeErrors.push({
          route: currentRoute,
          kind: `log.${params.entry.source}`,
          text: `${params.entry.text} (${params.entry.url || ''})`,
        });
      }
    });

    cdp.on('Network.responseReceived', params => {
      if (params.response?.status >= 400) {
        networkFailures.push({
          route: currentRoute,
          status: params.response.status,
          url: params.response.url,
        });
      }
    });

    async function setViewport(width, height, theme, reducedMotion = false) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: width < 600,
      });
      await cdp.send('Emulation.setEmulatedMedia', {
        features: [
          { name: 'prefers-color-scheme', value: theme },
          { name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' },
        ],
      });
    }

    async function evalPage(expr) {
      const res = await cdp.send('Runtime.evaluate', {
        expression: expr,
        returnByValue: true,
        awaitPromise: true,
      });
      if (res.exceptionDetails) {
        throw new Error(`Eval error on ${currentRoute}: ${res.exceptionDetails.text}`);
      }
      return res.result.value;
    }

    async function navigateHash(hash, theme) {
      currentRoute = `${hash} [${theme}]`;
      if (process.env.VISUAL_GATE_VERBOSE) console.error(`route ${currentRoute}`);
      await evalPage(`
        (() => {
          document.documentElement.dataset.theme = ${JSON.stringify(theme)};
          if (location.hash === ${JSON.stringify(hash)}) {
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          } else {
            location.hash = ${JSON.stringify(hash)};
          }
        })()
      `);
      await sleep(160);
      await evalPage(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
    }

    await setViewport(1440, 900, 'dark', false);
    currentRoute = '/ [initial]';
    await cdp.send('Page.navigate', { url: `${preview.baseUrl}/` });
    await sleep(450);

    // Verify /favicon.svg returns 200 OK from the preview server
    const favStatus = await new Promise((resolve, reject) => {
      httpGet(`${preview.baseUrl}/favicon.svg`, res => {
        res.resume();
        resolve(res.statusCode);
      }).on('error', reject);
    });
    if (favStatus !== 200) {
      networkFailures.push({ route: '/favicon.svg', status: favStatus, url: '/favicon.svg' });
    }

    const findings = [];

    async function inspectCurrent(viewportLabel, width, height) {
      const report = await evalPage(`
        (() => {
          const issues = [];
          const csp = window.__cspViolations ? [...window.__cspViolations] : [];
          if (window.__cspViolations) window.__cspViolations.length = 0;

          const docW = document.documentElement.scrollWidth;
          if (docW > window.innerWidth + 1) {
            issues.push({ code: 'overflow-x', detail: 'scrollWidth=' + docW + ' > innerWidth=' + window.innerWidth });
          }

          const objLeak = (document.body?.innerText || '').match(/\\[object [A-Za-z]+\\]/);
          if (objLeak) {
            issues.push({ code: 'object-stringification', detail: objLeak[0] });
          }

          // Primary visual above the fold
          const primary = document.querySelector('#cards, .tw-dash-surface, .tw-stage-viewport, .pl-stage, .cf-stage-card, .bt-stage, .tw-stage-wrap, .pl-stage-wrap, .cf-stage-wrap, .bt-scene, .ip-vis, .ip-board-kpis, .st-chart, .gd-body');
          if (primary) {
            const pr = primary.getBoundingClientRect();
            if (pr.top > window.innerHeight * 0.9) {
              issues.push({ code: 'below-fold', detail: primary.className + ' top=' + Math.round(pr.top) + ' > ' + Math.round(window.innerHeight * 0.9) });
            }
          }

          // Check visible SVG text effective pixel size (skip Home decorative thumbnails)
          const minPx = ${width <= 420 ? 9.5 : 10.6};
          for (const svg of document.querySelectorAll('svg[viewBox]')) {
            if (svg.closest('.card-art')) continue;
            const sr = svg.getBoundingClientRect();
            if (sr.width < 20 || sr.height < 20) continue;
            const vbW = svg.viewBox?.baseVal?.width || sr.width;
            const scale = sr.width / (vbW || 1);
            for (const t of svg.querySelectorAll('text')) {
              const txt = (t.textContent || '').trim();
              if (!txt) continue;
              const cs = getComputedStyle(t);
              if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
              const fs = parseFloat(cs.fontSize) || 12;
              const eff = fs * scale;
              if (eff < minPx) {
                issues.push({
                  code: 'tiny-svg-text',
                  detail: JSON.stringify(txt.slice(0, 24)) + ' effPx=' + eff.toFixed(2) + ' (fs=' + fs.toFixed(1) + ', scale=' + scale.toFixed(2) + ')'
                });
                break;
              }
            }
          }

          // Check HTML 3D pin chip overlaps
          const pins = [...document.querySelectorAll('.tw-pin-chip')].map(el => ({
            text: (el.textContent || '').trim().slice(0, 22),
            r: el.getBoundingClientRect()
          })).filter(p => p.r.width > 2 && p.r.height > 2);
          for (let i = 0; i < pins.length; i++) {
            for (let j = i + 1; j < pins.length; j++) {
              const a = pins[i].r, b = pins[j].r;
              const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
              const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              if (ox > 4 && oy > 4) {
                issues.push({
                  code: 'pin-overlap',
                  detail: pins[i].text + ' <-> ' + pins[j].text + ' (' + Math.round(ox) + 'x' + Math.round(oy) + ')'
                });
              }
            }
          }

          // Check ASCII arrow/triple-equals leaks in visible copy
          const bodyTxt = document.body?.innerText || '';
          if (bodyTxt.includes('===') || /\\s->\\s/.test(bodyTxt)) {
            issues.push({ code: 'raw-ascii-operator', detail: 'Found === or -> in visible innerText' });
          }

          return { csp, issues };
        })()
      `);

      for (const v of report.csp) {
        runtimeErrors.push({
          route: `${currentRoute} @ ${viewportLabel}`,
          kind: 'csp-violation',
          text: `${v.directive} blocked ${v.blockedURI} (${v.sample})`,
        });
      }
      for (const issue of report.issues) {
        findings.push({ route: `${currentRoute} @ ${viewportLabel}`, ...issue });
      }
    }

    const routes = [
      '#/',
      ...catalogue.flatMap(e => [
        `#/${e.slug}/explore`,
        `#/${e.slug}/board`,
        `#/${e.slug}/report`,
        `#/${e.slug}/detail`,
        `#/${e.slug}/guide`,
      ]),
      '#/executive/ask',
      '#/executive/connections',
    ];

    // Pass 1: 1440x900 dark across all 75 routes
    await setViewport(1440, 900, 'dark', false);
    for (const r of routes) {
      await navigateHash(r, 'dark');
      await inspectCurrent('1440x900-dark', 1440, 900);
    }

    // Real pointer click check on #/executive/explore Strada UI dashboard tab + row AND #/investigator/explore 3D pin chip
    await navigateHash('#/executive/explore', 'dark');
    const dashTabTarget = await evalPage(`
      (() => {
        const btn = document.querySelector('[data-tw-dashboard="true"] [role="tab"][aria-selected="false"]');
        if (!btn) return null;
        const r = btn.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, idx: btn.dataset.dashTab };
      })()
    `);
    if (!dashTabTarget) {
      findings.push({ route: '#/executive/explore @ 1440x900-dark', code: 'missing-dash-tab', detail: 'No unselected Strada dashboard tab found' });
    } else {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dashTabTarget.x, y: dashTabTarget.y, button: 'left', clickCount: 1 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dashTabTarget.x, y: dashTabTarget.y, button: 'left', clickCount: 1 });
      await sleep(80);
      const tabSelectedOk = await evalPage(`
        (() => {
          const btn = document.querySelector('[data-tw-dashboard="true"] [role="tab"][data-dash-tab="' + ${JSON.stringify(dashTabTarget.idx)} + '"]');
          return btn?.getAttribute('aria-selected') === 'true' && !document.querySelector('svg.tw-svg');
        })()
      `);
      if (!tabSelectedOk) {
        findings.push({ route: '#/executive/explore @ click', code: 'dash-tab-click-failed', detail: `Tab ${dashTabTarget.idx} did not select` });
      }
    }

    await navigateHash('#/investigator/explore', 'dark');
    const pinTarget = await evalPage(`
      (() => {
        const btn = document.querySelector('button.tw-pin-chip[data-node-id][aria-pressed="false"]')
          || document.querySelector('button.tw-pin-chip[data-node-id]');
        if (!btn) return null;
        const r = btn.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, nodeId: btn.dataset.nodeId };
      })()
    `);
    if (!pinTarget) {
      findings.push({ route: '#/investigator/explore @ 1440x900-dark', code: 'missing-pin', detail: 'No button.tw-pin-chip[data-node-id] found' });
    } else {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pinTarget.x, y: pinTarget.y, button: 'left', clickCount: 1 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pinTarget.x, y: pinTarget.y, button: 'left', clickCount: 1 });
      await sleep(80);
      const pressedOk = await evalPage(`
        (() => {
          const btn = document.querySelector('button.tw-pin-chip[data-node-id="' + ${JSON.stringify(pinTarget.nodeId)} + '"]');
          return btn?.getAttribute('aria-pressed') === 'true';
        })()
      `);
      if (!pressedOk) {
        findings.push({ route: '#/investigator/explore @ click', code: 'pin-click-failed', detail: `Pin ${pinTarget.nodeId} did not become aria-pressed=true` });
      }
    }

    // Capture representative screenshots at 1440 dark
    for (const [slug, name] of [['#/', 'home-1440-dark.png'], ['#/executive/explore', '01-explore-1440-dark.png'], ['#/plant/explore', '04-plant-1440-dark.png'], ['#/spare-parts/explore', '14-parts-1440-dark.png']]) {
      await navigateHash(slug, 'dark');
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(outDir, name), Buffer.from(shot.data, 'base64'));
    }

    // Pass 2: 1366x768 light across Home + all 18 Explore + all 18 Reports
    await setViewport(1366, 768, 'light', false);
    const routes1366 = [
      '#/',
      ...catalogue.map(e => `#/${e.slug}/explore`),
      ...catalogue.map(e => `#/${e.slug}/board`),
      ...catalogue.map(e => `#/${e.slug}/report`),
    ];
    for (const r of routes1366) {
      await navigateHash(r, 'light');
      await inspectCurrent('1366x768-light', 1366, 768);
    }
    for (const [slug, name] of [['#/', 'home-1366-light.png'], ['#/logistics/explore', '05-logistics-1366-light.png'], ['#/palafabric/explore', '13-civic-1366-light.png']]) {
      await navigateHash(slug, 'light');
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(outDir, name), Buffer.from(shot.data, 'base64'));
    }

    // Pass 3: 390x844 mobile light across Home + all 18 Explore + key Detail tables
    await setViewport(390, 844, 'light', false);
    const routes390 = [
      '#/',
      ...catalogue.map(e => `#/${e.slug}/explore`),
      '#/logistics/detail',
      '#/ml/detail',
      '#/spare-parts/detail',
      '#/grid/detail',
      '#/pharma/detail',
      '#/telecom/detail',
      '#/reinsurance/detail',
      '#/aviation/detail',
      '#/markdown/detail',
      '#/finops/detail',
    ];
    for (const r of routes390) {
      await navigateHash(r, 'light');
      await inspectCurrent('390x844-light', 390, 844);
    }
    for (const [slug, name] of [['#/', 'home-390-light.png'], ['#/executive/explore', '01-explore-390-light.png'], ['#/spare-parts/detail', '14-parts-detail-390-light.png']]) {
      await navigateHash(slug, 'light');
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(outDir, name), Buffer.from(shot.data, 'base64'));
    }

    // Pass 4: prefers-reduced-motion check on Turntable button
    await setViewport(1366, 768, 'dark', true);
    await navigateHash('#/logistics/explore', 'dark');
    const rmState = await evalPage(`
      (() => {
        const more = document.querySelector('.cad-more > summary');
        if (more) more.click();
        const btn = document.querySelector('[data-cam-action="auto-orbit"]');
        return btn ? { ariaDisabled: btn.getAttribute('aria-disabled'), title: btn.getAttribute('title') } : null;
      })()
    `);
    if (!rmState || rmState.ariaDisabled !== 'true') {
      findings.push({ route: '#/logistics @ reduced-motion', code: 'turntable-not-disabled', detail: JSON.stringify(rmState) });
    }

    // Pass 5: D63-D65 interactive signature brief flows at 1366x768 light & 1440x900 dark
    const signatureChecks = [
      {
        hash: '#/logistics/explore',
        shot: '05-globe-corridors-1366-light.png',
        act: `(() => {
          const quayBtn = document.querySelector('[data-logistics-view="quay"]');
          const globeOk = Boolean(document.querySelector('[data-globe-stage="orthographic"]') && document.querySelector('[data-corridor-map="equirectangular"]'));
          if (quayBtn) quayBtn.click();
          const quayOk = !document.querySelector('[data-globe-stage="orthographic"]');
          const backBtn = document.querySelector('[data-logistics-view="globe"]');
          if (backBtn) backBtn.click();
          return globeOk && quayOk;
        })()`,
      },
      {
        hash: '#/building/explore',
        shot: '09-building-plan-1366-light.png',
        act: `(() => {
          const f1 = document.querySelector('[data-bt-floor="1"]');
          if (f1) f1.click();
          const m = document.querySelector('[data-meter-select="M-101"]');
          if (m) m.click();
          return Boolean(document.querySelector('.bt-plan-svg') && document.querySelectorAll('[data-plan-room]').length >= 3);
        })()`,
      },
      {
        hash: '#/investigator/explore',
        shot: '03-rca-desk-1366-light.png',
        act: `(() => {
          const cutBtn = document.querySelector('[data-rca-cut="at-review"]');
          if (cutBtn) cutBtn.click();
          return Boolean(document.querySelector('[data-rca-desk="investigation"]') && document.querySelector('[data-rca-timeline="lanes"]'));
        })()`,
      },
      {
        hash: '#/palafabric/explore',
        shot: '13-palafabric-desk-1366-light.png',
        act: `(() => {
          const cut1030 = document.querySelector('[data-pala-cut="10:30"]');
          if (cut1030) cut1030.click();
          return Boolean(document.querySelector('[data-palafabric-desk="correction"]') && document.querySelector('u.tw-pala-diff'));
        })()`,
      },
      {
        hash: '#/executive/explore',
        shot: '01-consolidation-desk-1366-light.png',
        act: `(() => {
          const orig = document.querySelector('[data-exec-budget="original"]');
          if (orig) orig.click();
          const pin = document.querySelector('[data-exec-pin]');
          if (pin) pin.click();
          const east = document.querySelector('[data-exec-region="East"]');
          if (east) east.click();
          return Boolean(document.querySelector('[data-exec-desk="consolidation"]') && document.querySelector('[data-exec-pinned-region]'));
        })()`,
      },
      {
        hash: '#/retail/explore',
        shot: '12-retail-mosaic-1366-light.png',
        act: `(() => {
          const pin = document.querySelector('[data-retail-pin]');
          if (pin) pin.click();
          return Boolean(document.querySelector('[data-retail-desk="mosaic"]') && document.querySelector('[data-retail-receipt="paper"]'));
        })()`,
      },
      {
        hash: '#/grid/explore',
        shot: '16-grid-dispatch-1366-light.png',
        act: `(() => {
          const fcr40 = document.querySelector('[data-grid-fcr="40"]');
          if (fcr40) fcr40.click();
          return Boolean(document.querySelector('[data-grid-desk="dispatch"]') && document.querySelector('[data-grid-phasor="true"]'));
        })()`,
      },
      {
        hash: '#/pharma/explore',
        shot: '17-pharma-release-1366-light.png',
        act: `(() => {
          const lot2 = document.querySelector('[data-pharma-lot="1"]');
          if (lot2) lot2.click();
          return Boolean(document.querySelector('[data-pharma-desk="release"]') && document.querySelector('[data-pharma-ledger="legs"]'));
        })()`,
      },
      {
        hash: '#/telecom/explore',
        shot: '18-telecom-slice-1366-light.png',
        act: `(() => {
          const reroute = document.querySelector('[data-telecom-mode="rerouted"]');
          if (reroute) reroute.click();
          return Boolean(document.querySelector('[data-telecom-desk="slice"]') && document.querySelector('[data-telecom-histogram="pooled"]'));
        })()`,
      },
      {
        hash: '#/reinsurance/explore',
        shot: '19-reinsurance-tower-1366-light.png',
        act: `(() => {
          const desk = document.querySelector('[data-reins-desk="tower"]');
          const clause = document.querySelector('[data-reins-clause="72"]');
          if (clause) clause.click();
          const text = document.querySelector('[data-reins-desk="tower"]')?.textContent || '';
          return Boolean(desk) && text.includes('Exhausted');
        })()`,
      },
      {
        hash: '#/aviation/explore',
        shot: '20-aviation-turnaround-1366-light.png',
        act: `(() => {
          const desk = document.querySelector('[data-aviation-desk="turnaround"]');
          const fuel = document.querySelector('[data-av-preset="fuel+6"]');
          if (fuel) fuel.click();
          const text = document.querySelector('[data-aviation-desk="turnaround"]')?.textContent || '';
          return Boolean(desk) && text.includes('CTOT +11');
        })()`,
      },
      {
        hash: '#/markdown/explore',
        shot: '21-retail-markdown-1366-light.png',
        act: `(() => {
          const desk = document.querySelector('[data-retail-desk]');
          const slotPin = document.querySelector('[data-slot-pin="base"]');
          if (slotPin) slotPin.click();
          const pgPreset = document.querySelector('[data-pg-preset]');
          if (pgPreset) pgPreset.click();
          return Boolean(desk && document.querySelector('[data-scenario-slots]') && document.querySelector('[data-agent-playground]'));
        })()`,
      },
      {
        hash: '#/finops/explore',
        shot: '22-finops-gpu-1366-light.png',
        act: `(() => {
          const desk = document.querySelector('[data-finops-desk]');
          const slotPin = document.querySelector('[data-slot-pin="base"]');
          if (slotPin) slotPin.click();
          const pgPreset = document.querySelector('[data-pg-preset]');
          if (pgPreset) pgPreset.click();
          return Boolean(desk && document.querySelector('[data-scenario-slots]') && document.querySelector('[data-agent-playground]'));
        })()`,
      },
    ];

    await setViewport(1366, 768, 'light', false);
    for (const sc of signatureChecks) {
      await navigateHash(sc.hash, 'light');
      const ok = await evalPage(sc.act);
      if (!ok) {
        findings.push({ route: `${sc.hash} @ D63-D65-interactive`, code: 'signature-flow-failed', detail: sc.shot });
      }
      await sleep(80);
      await inspectCurrent('1366x768-light-interactive', 1366, 768);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(outDir, sc.shot), Buffer.from(shot.data, 'base64'));
    }

    // Pass 6: D74 strict-CSP Decision depth track across all 20 reports + offline staged Ask UX
    await setViewport(1366, 768, 'dark', false);
    for (const e of catalogue) {
     for (const depthTheme of ['light', 'dark']) {
      const hash = `#/${e.slug}/report`;
      await setViewport(1366, 768, depthTheme, false);
      await navigateHash(hash, depthTheme);
      const depthCheck = await evalPage(`
        (async () => {
          const details = document.querySelector('details.ip-depth');
          if (!details) return { ok: false, reason: 'missing details.ip-depth' };
          details.open = true;
          details.dispatchEvent(new Event('toggle'));
          await new Promise(r => setTimeout(r, 80));
          const tracks = details.querySelectorAll('svg.dp-track');
          const styled = details.querySelectorAll('[style]');
          return { ok: tracks.length >= 3 && styled.length === 0, tracks: tracks.length, styled: styled.length };
        })()
      `);
      if (!depthCheck.ok) {
        findings.push({ route: `${hash} @ D74-depth`, code: 'depth-csp-or-track', detail: JSON.stringify(depthCheck) });
      }
      await inspectCurrent(`1366x768-${depthTheme}-depth`, 1366, 768);
     }
    }

    const streamHashes = ['#/grid/explore', '#/telecom/explore', '#/aviation/explore'];
    await setViewport(1366, 768, 'light', false);
    for (const askHash of streamHashes) {
     for (const askTheme of ['light', 'dark']) {
    await setViewport(1366, 768, askTheme, false);
    await navigateHash(askHash, askTheme);
    const askCheck = await evalPage(`
      (async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const ask = document.querySelector('[data-ask-iq="true"]');
        if (!ask) return { ok: false, reason: 'missing [data-ask-iq]' };
        const badge = document.querySelector('.tw-stream-badge');
        const stream = document.querySelector('[data-offline-replay]');
        if (!badge || !stream) return { ok: false, reason: 'missing offline replay strip' };
        const result = {
          badgeOk: badge.textContent.startsWith('Recorded replay (offline) · Synthetic · Not connected to Fabric') && !document.querySelector('[data-twin-stream]'),
          height: stream.getBoundingClientRect().height,
          aliasOk: ${JSON.stringify(askHash)} !== '#/telecom/explore' || stream.textContent.includes('Docklands-09'),
        };
        ask.focus(); ask.click();
        await wait(50);
        const staged = document.querySelector('[data-staged-prompt]');
        if (!staged) return { ok: false, ...result, reason: 'staged prompt did not open' };
        result.textareaOk = Boolean(staged.querySelector('textarea[readonly]'));
        result.styleFree = staged.querySelectorAll('[style]').length === 0 && stream.querySelectorAll('[style]').length === 0;
        const dismiss = staged.querySelector('[data-dismiss-staged]') || staged.querySelector('button[aria-label="Dismiss staged prompt"]');
        if (!dismiss) return { ok: false, ...result, reason: 'missing dismiss' };
        dismiss.click();
        await wait(50);
        result.dismissOk = !document.querySelector('[data-staged-prompt]') && document.activeElement === ask;
        ask.click();
        await wait(50);
        const again = document.querySelector('[data-staged-prompt]');
        if (!again) return { ok: false, ...result, reason: 'staged prompt did not reopen' };
        again.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await wait(50);
        result.escapeOk = !document.querySelector('[data-staged-prompt]') && document.activeElement === ask;
        result.ok = result.badgeOk && result.height <= 56 && result.aliasOk && result.textareaOk
          && result.styleFree && result.dismissOk && result.escapeOk;
        return result;
      })()
    `);
    if (!askCheck.ok) {
      findings.push({ route: `${askHash} @ D74-offline-ask-${askTheme}`, code: 'offline-ask-failed', detail: JSON.stringify(askCheck) });
    }
    await inspectCurrent(`1366x768-${askTheme}-ask`, 1366, 768);
     }
    }

    await setViewport(390, 844, 'light', false);
    for (const askHash of streamHashes) {
      await navigateHash(askHash, 'light');
      await inspectCurrent('390x844-light-stream', 390, 844);
    }

    // Pass 7: D75 companion desks and ontology graph (both on explore), light and dark, desktop and mobile
    const deskRoutes = catalogue.filter(e => ['02', '06', '07', '10', '11', '14', '15'].includes(e.id));
    const ontologyRoutes = catalogue.filter(e => e.ontology);
    const d75Viewports = [[1366, 768, 'light'], [1920, 1080, 'light'], [1440, 900, 'dark'], [390, 844, 'light']];
    // Visible <text> boxes inside one SVG must not intersect (1 px tolerance).
    const textOverlapJs = `
      const textOverlaps = svgEl => {
        const boxes = [...svgEl.querySelectorAll('text')].filter(t => {
          const r = t.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && getComputedStyle(t).display !== 'none' && getComputedStyle(t).visibility !== 'hidden';
        }).map(t => ({ t: t.textContent, r: t.getBoundingClientRect() }));
        const hits = [];
        for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
          const a = boxes[i].r; const b = boxes[j].r;
          if (a.right - 1 > b.left && b.right - 1 > a.left && a.bottom - 1 > b.top && b.bottom - 1 > a.top) hits.push(boxes[i].t + ' / ' + boxes[j].t);
        }
        return hits;
      };`;
    for (const [vw, vh, vtheme] of d75Viewports) {
      await setViewport(vw, vh, vtheme, false);
      for (const e of deskRoutes) {
        const hash = `#/${e.slug}/explore`;
        await navigateHash(hash, vtheme);
        const deskCheck = await evalPage(`
          (async () => {
            ${textOverlapJs}
            const desk = document.querySelector('section.tw-companion-card[class*="tw-d75"]');
            if (!desk) return { ok: false, reason: 'missing d75 desk' };
            const first = [...desk.querySelectorAll('svg.tw-desk-svg')].flatMap(textOverlaps);
            // Buyer view adds the price ladder, so check it too.
            document.querySelector('[data-parts-role="Buyer"]')?.click();
            await new Promise(r => setTimeout(r, 60));
            const deskNow = document.querySelector('section.tw-companion-card[class*="tw-d75"]') ?? desk;
            const small = [...deskNow.querySelectorAll('button')].filter(b => {
              const r = b.getBoundingClientRect();
              return r.width > 0 && (r.height < 43.5 || r.width < 43.5);
            }).length;
            const styled = deskNow.querySelectorAll('[style]').length;
            const overlaps = [...first, ...[...deskNow.querySelectorAll('svg.tw-desk-svg')].flatMap(textOverlaps)];
            return { ok: small === 0 && styled === 0 && overlaps.length === 0 && Boolean(deskNow.querySelector('.tw-desk-rehearsal-badge')), small, styled, overlaps };
          })()
        `);
        if (!deskCheck.ok) findings.push({ route: `${hash} @ D75-desk-${vw}-${vtheme}`, code: 'd75-desk-failed', detail: JSON.stringify(deskCheck) });
        await inspectCurrent(`${vw}x${vh}-${vtheme}-d75-desk`, vw, vh);
      }
      for (const e of ontologyRoutes) {
        const hash = `#/${e.slug}/explore`;
        await navigateHash(hash, vtheme);
        const ogCheck = await evalPage(`
          (async () => {
            ${textOverlapJs}
            const wait = ms => new Promise(r => setTimeout(r, ms));
            const techDrawer = document.querySelector('details[data-wf-tech-drawer="true"]');
            if (techDrawer && !techDrawer.open) {
              techDrawer.open = true;
              techDrawer.dispatchEvent(new Event('toggle'));
              await wait(40);
            }
            const svg = document.querySelector('svg.og-svg[data-ontology-graph]');
            if (!svg) return { ok: false, reason: 'missing ontology graph' };
            const overlaps = textOverlaps(svg);
            const node = svg.querySelector('.og-node');
            node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            await wait(40);
            const hop = document.querySelector('.og-hop-btn');
            const stage = document.querySelector('[data-stage-ontology-prompt]');
            if (!hop || !stage) return { ok: false, reason: 'inspector controls missing' };
            const small = [hop, stage, document.querySelector('[data-clear-ontology]')].filter(b => { if (!b) return true; const r = b.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).length;
            stage.click();
            await wait(40);
            const staged = Boolean(document.querySelector('.og-inspector [data-staged-prompt]'));
            const styled = document.querySelectorAll('.og-section [style]').length;
            const pills = [...document.querySelectorAll('.og-entity-pill')];
            const pillsOk = window.innerWidth >= 640 ? true : pills.length > 0 && pills.every(p => { const r = p.getBoundingClientRect(); return r.height >= 43.5 && r.width >= 43.5; });
            const liveRegions = document.querySelectorAll('.og-inspector > [aria-live], .og-inspector > .og-insp-body [aria-live]:not([data-staged-prompt] *)').length;
            return { ok: small === 0 && staged && styled === 0 && overlaps.length === 0 && pillsOk && liveRegions === 1, small, staged, styled, overlaps, pillsOk, liveRegions };
          })()
        `);
        if (!ogCheck.ok) findings.push({ route: `${hash} @ D75-ontology-${vw}-${vtheme}`, code: 'd75-ontology-failed', detail: JSON.stringify(ogCheck) });
        await inspectCurrent(`${vw}x${vh}-${vtheme}-d75-ontology`, vw, vh);
      }
    }

    // Pass 8: D76 Quick Switcher, Prev/Next rail, URL deep links and offline replay, light and dark, desktop and mobile
    const d76Viewports = [[1366, 768, 'light'], [1920, 1080, 'dark'], [390, 844, 'light']];
    for (const [vw, vh, vtheme] of d76Viewports) {
      await setViewport(vw, vh, vtheme, false);
      const gridHash = '#/grid/explore';
      await navigateHash(gridHash, vtheme);
      const railCheck = await evalPage(`
        (() => {
          const rail = document.querySelector('.exp-stepper-rail');
          if (!rail) return { ok: false, reason: 'missing rail' };
          const small = [...rail.querySelectorAll('a.exp-step-btn, span.exp-step-btn')].filter(b => { const r = b.getBoundingClientRect(); return r.height < 43.5; }).length;
          const hero = document.querySelector('.cover.cover-compact');
          const heroHeight = hero ? hero.getBoundingClientRect().height : 0;
          const heroOk = window.innerWidth < 720 || heroHeight <= 88;
          const links = [...rail.querySelectorAll('a')].map(a => a.getAttribute('href'));
          return { ok: small === 0 && heroOk && links.length === 2 && !links.includes('#/home') && rail.querySelectorAll('[style]').length === 0, small, heroHeight, links };
        })()
      `);
      if (!railCheck.ok) findings.push({ route: `${gridHash} @ D76-rail-${vw}-${vtheme}`, code: 'd76-rail-failed', detail: JSON.stringify(railCheck) });

      const replayCheck = await evalPage(`
        (async () => {
          const wait = ms => new Promise(r => setTimeout(r, ms));
          const strip = document.querySelector('[data-offline-replay="16"]');
          if (!strip) return { ok: false, reason: 'missing replay strip' };
          const height = strip.getBoundingClientRect().height;
          const step = strip.querySelector('[data-replay-step]');
          const range = strip.querySelector('[data-replay-wave]');
          step.click(); await wait(30);
          const waveTwo = range.getAttribute('aria-valuetext') === 'Wave 2 of 10';
          range.value = '5'; range.dispatchEvent(new Event('input', { bubbles: true })); await wait(30);
          range.value = '2'; range.dispatchEvent(new Event('input', { bubbles: true })); await wait(30);
          const back = range.getAttribute('aria-valuetext') === 'Wave 2 of 10';
          const small = [...strip.querySelectorAll('button')].filter(b => b.getBoundingClientRect().height < 43.5).length;
          const readout = strip.querySelector('.tw-replay-readout');
          const readoutVisible = Boolean(readout) && readout.getBoundingClientRect().height > 0 && getComputedStyle(readout).display !== 'none';
          const ok = (window.innerWidth < 720 || height <= 56) && waveTwo && back && small === 0 && readoutVisible
            && strip.textContent.includes('F-14: Unknown') && strip.textContent.includes('FDR-06: Unknown')
            && strip.querySelectorAll('[style]').length === 0 && !strip.textContent.includes('\\u2014');
          return { ok, height, waveTwo, back, small, readoutVisible };
        })()
      `);
      if (!replayCheck.ok) findings.push({ route: `${gridHash} @ D76-replay-${vw}-${vtheme}`, code: 'd76-replay-failed', detail: JSON.stringify(replayCheck) });

      // Deep link: step, stress and one unknown key. The unknown key is counted, never echoed.
      await navigateHash('#/grid/explore?step=2&stress=15&bogus=1', vtheme);
      const deepCheck = await evalPage(`
        (async () => {
          const wait = ms => new Promise(r => setTimeout(r, ms));
          const slider = document.querySelector('.tw-slider');
          const stress = document.querySelector('[data-stress-slider]');
          const status = document.querySelector('[data-deeplink-status]');
          if (!slider || !stress || !status) return { ok: false, reason: 'missing controls' };
          const seeded = slider.value === '2' && stress.value === '15';
          const noted = !status.hidden && /^Ignored 1 link parameter/.test(status.textContent) && !document.body.textContent.includes('bogus');
          const before = history.length;
          slider.value = '3'; slider.dispatchEvent(new Event('input', { bubbles: true }));
          await wait(400);
          const synced = location.hash.includes('step=3') && location.hash.includes('stress=15') && history.length === before;
          return { ok: seeded && noted && synced, seeded, noted, synced, hash: location.hash };
        })()
      `);
      if (!deepCheck.ok) findings.push({ route: `#/grid/explore?... @ D76-deeplink-${vw}-${vtheme}`, code: 'd76-deeplink-failed', detail: JSON.stringify(deepCheck) });

      await navigateHash('#/grid/guide?step=1&c0=0', vtheme);
      const guideCheck = await evalPage(`(() => { const s = document.querySelector('[data-deeplink-status]'); return { ok: Boolean(s) && !s.hidden && s.textContent === 'Ignored 2 link parameters' && s.getAttribute('role') === 'status', text: s?.textContent }; })()`);
      if (!guideCheck.ok) findings.push({ route: `#/grid/guide?... @ D76-guide-${vw}-${vtheme}`, code: 'd76-guide-status-failed', detail: JSON.stringify(guideCheck) });

      await navigateHash(gridHash, vtheme);
      const switcherCheck = await evalPage(`
        (async () => {
          const wait = ms => new Promise(r => setTimeout(r, ms));
          const trigger = document.querySelector('[data-open-switcher]');
          const dialog = document.querySelector('#quick-switcher');
          const input = document.querySelector('#qs-input');
          if (!trigger || !dialog || !input) return { ok: false, reason: 'missing switcher' };
          const triggerSmall = trigger.getBoundingClientRect().height < 43.5;
          trigger.focus();
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
          await wait(40);
          const opened = dialog.open && document.activeElement === input;
          // Pressing Ctrl+K again while open must preserve the original trigger as the focus-return invoker.
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
          await wait(20);
          const options = [...document.querySelectorAll('#qs-listbox .qs-option')];
          const sized = options.length > 0 && options.length <= 24;
          const first = input.getAttribute('aria-activedescendant');
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
          const moved = input.getAttribute('aria-activedescendant') !== first;
          input.value = '"><img src=x onerror=1>zzz'; input.dispatchEvent(new Event('input', { bubbles: true }));
          const empty = document.querySelector('#qs-empty');
          const emptyOk = !empty.hidden && empty.textContent.startsWith('No experience matches') && !document.querySelector('#qs-listbox img, #qs-empty img');
          document.querySelector('#qs-close').click();
          await wait(40);
          const restored = !dialog.open && document.activeElement === trigger;
          trigger.click(); await wait(40);
          input.value = 'Executive'; input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
          await wait(120);
          const navigated = !dialog.open && location.hash === '#/executive/explore';
          const styled = dialog.querySelectorAll('[style]').length;
          return { ok: !triggerSmall && opened && sized && moved && emptyOk && restored && navigated && styled === 0, triggerSmall, opened, sized, moved, emptyOk, restored, navigated, styled, hash: location.hash };
        })()
      `);
      if (!switcherCheck.ok) findings.push({ route: `${gridHash} @ D76-switcher-${vw}-${vtheme}`, code: 'd76-switcher-failed', detail: JSON.stringify(switcherCheck) });
      await inspectCurrent(`${vw}x${vh}-${vtheme}-d76`, vw, vh);
    }

    // Pass 9: D79/D95 Home Photography-only cards, Guided Demo Tours, Executive Board, Pin Baseline, CSV & Query Inspector
    const d79Viewports = [[1440, 900, 'dark'], [1366, 768, 'light'], [390, 844, 'light']];
    for (const [vw, vh, vtheme] of d79Viewports) {
      await setViewport(vw, vh, vtheme, false);
      await navigateHash('#/', vtheme);
      const homeD79 = await evalPage(`
        (async () => {
          const wait = ms => new Promise(r => setTimeout(r, ms));
          const noViewSwitcher = !document.querySelector('.surface-switch') && !document.querySelector('[data-visual-mode]');
          const photoCards = document.querySelectorAll('#cards article[data-id] .photo img').length;
          const cardsStyled = document.querySelectorAll('#cards [style]').length;
          const tourBtn = document.querySelector('[data-tour-start]');
          if (!tourBtn) return { ok: false, reason: 'missing tour button' };
          tourBtn.click(); await wait(120);
          const bar = document.querySelector('[data-tour-bar]');
          const barOk = Boolean(bar) && !bar.hidden && bar.querySelectorAll('[style]').length === 0;
          document.querySelector('[data-tour-exit]')?.click(); await wait(40);
          const closedOk = !document.querySelector('[data-tour-bar]') || document.querySelector('[data-tour-bar]').hidden;
          return { ok: noViewSwitcher && photoCards === ${catalogue.length} && cardsStyled === 0 && barOk && closedOk, noViewSwitcher, photoCards, cardsStyled, barOk, closedOk };
        })()
      `);
      if (!homeD79.ok) findings.push({ route: `#/ @ D79-home-${vw}-${vtheme}`, code: 'd79-home-failed', detail: JSON.stringify(homeD79) });
      await inspectCurrent(`${vw}x${vh}-${vtheme}-d79-home`, vw, vh);

      for (const slug of ['executive', 'grid', 'aviation']) {
        await navigateHash(`#/${slug}/board`, vtheme);
        const boardD79 = await evalPage(`
          (async () => {
            const wait = ms => new Promise(r => setTimeout(r, ms));
            const layout = document.querySelector('.ip-board');
            const csv = document.querySelector('[data-export-csv]');
            const inspector = document.querySelector('[data-query-inspector]');
            const tab2 = document.querySelector('[data-pbi-page="2"]');
            if (tab2) { tab2.click(); await wait(20); }
            const tab2Pressed = tab2?.getAttribute('aria-pressed') === 'true';
            const styled = layout ? layout.querySelectorAll(':not(svg)[style]').length : -1;
            return { ok: Boolean(layout && csv && inspector && tab2Pressed) && styled === 0, tab2Pressed, styled };
          })()
        `);
        if (!boardD79.ok) findings.push({ route: `#/${slug}/board @ D79-board-${vw}-${vtheme}`, code: 'd79-board-failed', detail: JSON.stringify(boardD79) });
        await inspectCurrent(`${vw}x${vh}-${vtheme}-d79-board`, vw, vh);
      }

      await navigateHash('#/grid/explore', vtheme);
      const pinD79 = await evalPage(`
        (async () => {
          const wait = ms => new Promise(r => setTimeout(r, ms));
          const pinBtn = document.querySelector('[data-pin-baseline]');
          if (!pinBtn) return { ok: false, reason: 'missing pin-baseline' };
          pinBtn.click(); await wait(40);
          const delta = document.querySelector('[data-pin-delta]');
          const styled = delta ? delta.querySelectorAll('[style]').length : -1;
          return { ok: Boolean(delta) && !delta.hidden && styled === 0, styled };
        })()
      `);
      if (!pinD79.ok) findings.push({ route: `#/grid/explore @ D79-pin-${vw}-${vtheme}`, code: 'd79-pin-failed', detail: JSON.stringify(pinD79) });
      await inspectCurrent(`${vw}x${vh}-${vtheme}-d79-pin`, vw, vh);
    }

    // Pass 10: D89 v1.8.0 practitioner polish (Home fold <= 260px, 22/22 side-by-side companion, <= 32 primary controls, Stage 3 rehearsal desk, Board KPIs, Guide drawer)
    for (const [vw, vh, vtheme] of [[1366, 768, 'light'], [1920, 1080, 'dark']]) {
      await setViewport(vw, vh, vtheme, false);
      await navigateHash('#/', vtheme);
      const homeD89 = await evalPage(`
        (() => {
          const drawer = document.querySelector('.home-filter-drawer');
          const cards = document.querySelector('#cards');
          const cardsTop = cards ? Math.round(cards.getBoundingClientRect().top) : -1;
          return {
            ok: Boolean(drawer && !drawer.open && cards && cardsTop > 0 && cardsTop <= 260),
            drawerOpen: Boolean(drawer?.open),
            cardsTop,
          };
        })()
      `);
      if (!homeD89.ok) findings.push({ route: `#/ @ D89-home-${vw}-${vtheme}`, code: 'd89-home-fold-failed', detail: JSON.stringify(homeD89) });

      for (const entry of catalogue) {
        const hash = `#/${entry.slug}/explore`;
        const expectDash = DASHBOARD_IDS.includes(entry.id);
        const isBusinessFolio = FOLIO_DASHBOARD_IDS.includes(entry.id);
        await navigateHash(hash, vtheme);
        const expD89 = await evalPage(`
          (() => {
            const isVis = el => {
              if (!el || el.hidden || el.closest('[hidden]')) return false;
              const closedDetails = el.closest('details:not([open])');
              if (closedDetails && !closedDetails.querySelector(':scope > summary')?.contains(el)) return false;
              const cs = getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden') return false;
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            };
            const observe = document.querySelector('[data-wf-stage-panel="observe"]') || document.querySelector('#main');
            const twinHost = observe.querySelector('.tw-root, .pl, .cf-root, .bt') || observe;
            const exec = observe.querySelector('[data-tw-exec-summary="true"]');
            const stage = observe.querySelector('.tw-dash-surface, .tw-stage-viewport, .pl-stage, .cf-stage-card, .bt-stage');
            const comp = observe.querySelector('[data-tw-companion="true"]');
            const sr = stage ? stage.getBoundingClientRect() : null;
            const cr = comp ? comp.getBoundingClientRect() : null;
            const companionSideBySide = Boolean(sr && cr && cr.width > 0 && cr.left >= sr.right - 4);
            const companionStacked = Boolean(sr && cr && cr.width > 0 && cr.top >= sr.bottom - 2 && Math.abs(cr.left - sr.left) <= ${isBusinessFolio ? 2 : 24});
            const companionOk = ${isBusinessFolio} ? companionStacked : companionSideBySide;
            const stageTop = sr ? Math.round(sr.top) : -1;
            const foldCap = ${vh <= 768 ? 600 : 620};
            const foldOk = !${isBusinessFolio} || (stageTop > 0 && stageTop <= foldCap);
            const primaryControls = [...twinHost.querySelectorAll('button:not(.tw-pin-chip), input, select, summary')].filter(isVis).length;
            const studioMounted = document.querySelectorAll('.wf-stage-rehearse .studio > *').length;
            const hasDash = Boolean(observe.querySelector('[data-tw-dashboard="true"]'));
            const has3d = Boolean(observe.querySelector('svg.tw-svg, .pl-stage svg, .cf-svg, .bt-stage svg'));
            const surfaceOk = ${expectDash} ? (hasDash && !has3d) : (!hasDash && has3d);
            return {
              ok: Boolean(exec && isVis(exec)) && companionOk && foldOk && primaryControls <= 32 && surfaceOk,
              execVisible: Boolean(exec && isVis(exec)),
              companionSideBySide,
              companionStacked,
              stageTop,
              foldCap,
              foldOk,
              primaryControls,
              studioMounted,
              surfaceOk,
              hasDash,
              has3d,
              stageRight: sr ? Math.round(sr.right) : -1,
              compLeft: cr ? Math.round(cr.left) : -1,
              stageBottom: sr ? Math.round(sr.bottom) : -1,
              compTop: cr ? Math.round(cr.top) : -1,
            };
          })()
        `);
        if (!expD89.ok) findings.push({ route: `${hash} @ D89-explore-${vw}-${vtheme}`, code: 'd89-explore-failed', detail: JSON.stringify(expD89) });
      }

      for (const slug of ['executive', 'plant', 'finops']) {
        await navigateHash(`#/${slug}/explore`, vtheme);
        const rehearseD89 = await evalPage(`
          (async () => {
            const wait = ms => new Promise(r => setTimeout(r, ms));
            const tab3 = document.querySelector('[data-wf-stage-btn="rehearse"]');
            if (!tab3) return { ok: false, reason: 'no tab3' };
            tab3.click(); await wait(30);
            const desk = document.querySelector('[data-wf-rehearse-desk="true"]');
            const slider = desk?.querySelector('input[type="range"]');
            if (!desk || !slider) return { ok: false, reason: 'missing desk or slider' };
            const baselineVal = slider.value;
            slider.value = slider.max || '2';
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            slider.dispatchEvent(new Event('change', { bubbles: true }));
            await wait(30);
            const tab4 = document.querySelector('[data-wf-stage-btn="decide"]');
            tab4?.click(); await wait(20);
            const live4 = document.querySelector('[data-wf-pane="decide"] [data-wf-live-state="true"]');
            const live4Active = Boolean(live4 && !live4.hidden && live4.textContent.trim().length > 0 && !live4.textContent.includes('Baseline snapshot'));
            tab3.click(); await wait(20);
            const resetBtn = desk.querySelector('[data-wf-rehearse-reset="true"]');
            resetBtn?.click(); await wait(20);
            const resetBaseline = Boolean(live4 && live4.textContent.includes('Baseline snapshot'));
            return { ok: live4Active && slider.value === baselineVal && resetBaseline, live4Active, baselineVal, afterReset: slider.value, resetBaseline };
          })()
        `);
        if (!rehearseD89.ok) findings.push({ route: `#/${slug}/explore @ D89-rehearse-${vw}-${vtheme}`, code: 'd89-rehearse-failed', detail: JSON.stringify(rehearseD89) });
      }

      for (const slug of ['executive', 'finops']) {
        await navigateHash(`#/${slug}/guide`, vtheme);
        const guideD89 = await evalPage(`
          (() => {
            const arch = document.querySelector('details[data-gd-arch-drawer="true"]');
            const dupSurfaces = document.querySelectorAll('.gd-surfaces').length;
            return { ok: Boolean(arch && !arch.open) && dupSurfaces === 0, archOpen: Boolean(arch?.open), dupSurfaces };
          })()
        `);
        if (!guideD89.ok) findings.push({ route: `#/${slug}/guide @ D89-guide-${vw}-${vtheme}`, code: 'd89-guide-failed', detail: JSON.stringify(guideD89) });
      }
    }

    // D99: Verify 1440x900 light & dark fold budget (<= 580px) and closed scope drawer across all 9 business experiences
    for (const vtheme of ['light', 'dark']) {
      await setViewport(1440, 900, vtheme, false);
      for (const entry of catalogue.filter(e => FOLIO_DASHBOARD_IDS.includes(e.id))) {
        const hash = `#/${entry.slug}/explore`;
        await navigateHash(hash, vtheme);
        const fold1440 = await evalPage(`
          (() => {
            const dash = document.querySelector('.tw-dash-surface');
            const scopeDrawer = document.querySelector('details.tw-scope-drawer');
            const top = dash ? Math.round(dash.getBoundingClientRect().top) : -1;
            return {
              ok: Boolean(dash && top > 0 && top <= 620 && scopeDrawer && !scopeDrawer.open),
              top,
              scopeClosed: Boolean(scopeDrawer && !scopeDrawer.open),
            };
          })()
        `);
        if (!fold1440.ok) findings.push({ route: `${hash} @ D99-fold-1440x900-${vtheme}`, code: 'd99-fold-1440-failed', detail: JSON.stringify(fold1440) });
      }
    }

    // D100: masthead stacking, single-line KPI numerals, SVG text collisions and folio token contrast on all 11 folio dashboards
    for (const [vw, vh] of [[1440, 900], [1366, 768], [390, 844]]) {
      for (const vtheme of ['light', 'dark']) {
        await setViewport(vw, vh, vtheme, false);
        for (const entry of catalogue.filter(e => FOLIO_DASHBOARD_IDS.includes(e.id))) {
          const hash = `#/${entry.slug}/explore`;
          await navigateHash(hash, vtheme);
          const d100 = await evalPage(`
            (() => {
              const main = document.querySelector('main[data-report-surface="folio"]');
              const h1 = main?.querySelector('h1');
              const kicker = main?.querySelector('.exp-hero-meta, .exp-id-badge');
              const hr = h1?.getBoundingClientRect();
              const kr = kicker?.getBoundingClientRect();
              const stacked = Boolean(hr && kr && Math.abs(hr.left - kr.left) <= 2 && hr.top >= kr.bottom - 1);
              const kpiWraps = [...document.querySelectorAll('.tw-kpi-val')].filter(el => {
                const lh = parseFloat(getComputedStyle(el).lineHeight) || el.getBoundingClientRect().height;
                return el.getBoundingClientRect().height > lh * 1.5;
              }).map(el => el.textContent.trim());
              const overlaps = [];
              for (const svg of document.querySelectorAll('.tw-dash-surface svg, .tw-companion svg')) {
                const boxes = [...svg.querySelectorAll('text')].map(t => ({ t: t.textContent.trim(), r: t.getBoundingClientRect() })).filter(b => b.r.width > 0 && b.t);
                for (let i = 0; i < boxes.length; i++) {
                  for (let j = i + 1; j < boxes.length; j++) {
                    const a = boxes[i].r; const b = boxes[j].r;
                    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                    if (w > 1 && h > 1) overlaps.push(boxes[i].t + ' | ' + boxes[j].t);
                  }
                }
              }
              const cs = getComputedStyle(main);
              const theme = document.documentElement.dataset.theme;
              const canvas = cs.getPropertyValue('--canvas').trim().toUpperCase();
              const expectCanvas = theme === 'dark' ? '#0B1220' : '#F7F6F2';
              return {
                ok: stacked && kpiWraps.length === 0 && overlaps.length === 0 && canvas === expectCanvas,
                stacked, kpiWraps, overlaps: overlaps.slice(0, 6), canvas, expectCanvas,
              };
            })()
          `);
          if (!d100.ok) findings.push({ route: `${hash} @ D100-folio-${vw}x${vh}-${vtheme}`, code: 'd100-folio-failed', detail: JSON.stringify(d100) });
        }
      }
    }

    // D101: unified white sheet, single left edge, square tabs, closed compare disclosure, non-black hatch
    for (const [vw, vh] of [[1440, 900], [1366, 768]]) {
      for (const vtheme of ['light', 'dark']) {
        await setViewport(vw, vh, vtheme, false);
        for (const entry of catalogue.filter(e => FOLIO_DASHBOARD_IDS.includes(e.id))) {
          const hash = `#/${entry.slug}/explore`;
          await navigateHash(hash, vtheme);
          const d101 = await evalPage(`
            (async () => {
              const wait = ms => new Promise(r => setTimeout(r, ms));
              const main = document.querySelector('main[data-report-surface="folio"]');
              const theme = document.documentElement.dataset.theme;
              const bg = main ? getComputedStyle(main).backgroundColor : '';
              const expectBg = theme === 'dark' ? 'rgb(17, 26, 43)' : 'rgb(255, 255, 255)';
              const lefts = ['h1', '.tw-kpis', '.tw-dash-surface h2.tw-dash-title', '[data-tw-companion="true"]']
                .map(sel => { const el = main?.querySelector(sel); return el ? el.getBoundingClientRect().left : null; });
              const leftsOk = lefts.every(v => v !== null) && Math.max(...lefts) - Math.min(...lefts) <= 2;
              const tab = document.querySelector('[data-tw-dashboard="true"] [role="tab"][aria-selected="true"]');
              const tabRadius = tab ? getComputedStyle(tab).borderRadius : 'missing';
              const body = document.querySelector('.tw-compare-camera:not([open]) .tw-compare-camera-body');
              const compareOk = !body || getComputedStyle(body).display === 'none' || body.getBoundingClientRect().height === 0;
              let hatchOk = true; let hatchFill = '';
              const analyze = document.querySelector('[data-wf-stage-btn="analyze"]');
              if (analyze) {
                analyze.click(); await wait(40);
                const bad = [...document.querySelectorAll('rect.wf-hatch-bg')].find(el => getComputedStyle(el).fill === 'rgb(0, 0, 0)');
                hatchOk = !bad; hatchFill = bad ? 'rgb(0, 0, 0)' : '';
                document.querySelector('[data-wf-stage-btn="observe"]')?.click(); await wait(20);
              }
              return {
                ok: bg === expectBg && leftsOk && tabRadius === '0px' && compareOk && hatchOk,
                bg, expectBg, lefts, tabRadius, compareOk, hatchOk, hatchFill,
              };
            })()
          `);
          if (!d101.ok) findings.push({ route: `${hash} @ D101-folio-${vw}x${vh}-${vtheme}`, code: 'd101-folio-failed', detail: JSON.stringify(d101) });
        }
      }
    }

    // D101: Stage 2 analytical SVG text never overlaps on any experience; hatch fill is never black
    for (const [vw, vh, vtheme] of [[1440, 900, 'light'], [1440, 900, 'dark'], [1366, 768, 'light'], [390, 844, 'light']]) {
      await setViewport(vw, vh, vtheme, false);
      for (const entry of catalogue) {
        const hash = `#/${entry.slug}/explore`;
        await navigateHash(hash, vtheme);
        const s2 = await evalPage(`
          (async () => {
            ${textOverlapJs}
            const wait = ms => new Promise(r => setTimeout(r, ms));
            const analyze = document.querySelector('[data-wf-stage-btn="analyze"]');
            if (!analyze) return { ok: false, reason: 'missing analyze stage button' };
            analyze.click(); await wait(60);
            const svg = document.querySelector('[data-wf-pane="analyze"] svg.wf-chart-svg');
            if (!svg) return { ok: false, reason: 'missing stage 2 chart' };
            const overlaps = textOverlaps(svg);
            const bad = [...document.querySelectorAll('rect.wf-hatch-bg')].find(el => getComputedStyle(el).fill === 'rgb(0, 0, 0)');
            document.querySelector('[data-wf-stage-btn="observe"]')?.click(); await wait(20);
            return { ok: overlaps.length === 0 && !bad, overlaps: overlaps.slice(0, 6), blackHatch: Boolean(bad) };
          })()
        `);
        if (!s2.ok) findings.push({ route: `${hash} @ D101-stage2-${vw}x${vh}-${vtheme}`, code: 'd101-stage2-failed', detail: JSON.stringify(s2) });
      }
    }

    // D101: masthead and exhibit/board KPI left edge on report, detail and board across all experiences
    await setViewport(1440, 900, 'light', false);
    for (const entry of catalogue) {
      for (const view of ['report', 'detail', 'board']) {
        const hash = `#/${entry.slug}/${view}`;
        await navigateHash(hash, 'light');
        const edge = await evalPage(`
          (() => {
            const h1 = document.querySelector('main h1');
            const peer = document.querySelector(${JSON.stringify(view === 'board' ? '.ip-board-kpis' : 'span.ip-exhibit-kicker')});
            if (!h1 || !peer) return { ok: false, reason: 'missing h1 or peer' };
            const spread = Math.abs(h1.getBoundingClientRect().left - peer.getBoundingClientRect().left);
            return { ok: spread <= 2, spread };
          })()
        `);
        if (!edge.ok) findings.push({ route: `${hash} @ D101-edge-1440x900-light`, code: 'd101-edge-failed', detail: JSON.stringify(edge) });
      }
    }

    // D101: board KPI values never overlap each other and stay inside their cell
    for (const [vw, vh, vtheme] of [[1440, 900, 'light'], [1440, 900, 'dark'], [1366, 768, 'light'], [390, 844, 'light']]) {
      await setViewport(vw, vh, vtheme, false);
      for (const entry of catalogue) {
        const hash = `#/${entry.slug}/board`;
        await navigateHash(hash, vtheme);
        const kpi = await evalPage(`
          (() => {
            const vals = [...document.querySelectorAll('.ip-board-kpi-val')];
            const rects = vals.map(v => v.getBoundingClientRect());
            const overlaps = [];
            for (let i = 0; i < rects.length; i++) {
              for (let j = i + 1; j < rects.length; j++) {
                const a = rects[i]; const b = rects[j];
                if (a.right - 1 > b.left && b.right - 1 > a.left && a.bottom - 1 > b.top && b.bottom - 1 > a.top) overlaps.push(vals[i].textContent.trim() + ' | ' + vals[j].textContent.trim());
              }
            }
            const escaped = vals.filter((v, i) => {
              const cell = v.closest('.ip-board-kpi');
              return cell && rects[i].right > cell.getBoundingClientRect().right + 2;
            }).map(v => v.textContent.trim());
            return { ok: vals.length > 0 && overlaps.length === 0 && escaped.length === 0, count: vals.length, overlaps: overlaps.slice(0, 6), escaped };
          })()
        `);
        if (!kpi.ok) findings.push({ route: `${hash} @ D101-board-kpi-${vw}x${vh}-${vtheme}`, code: 'd101-board-kpi-failed', detail: JSON.stringify(kpi) });
      }
    }

    if (process.argv.includes('--refresh-docs-screenshots')) {
      const docsShotsDir = join(ROOT, 'docs', 'screenshots');
      const docsShots = [
        ['#/', '00-home-gallery.png', 1440, 920],
        ['#/executive/board', '01-executive-board.png', 1480, 960],
        ['#/executive/report', '01-executive-report.png', 1480, 920],
        ['#/investigator/explore', '03-investigator-explore.png', 1480, 1040],
        ['#/plant/report', '04-plant-report.png', 1480, 920],
        ['#/logistics/explore', '05-logistics-explore.png', 1480, 1080],
        ['#/ml/report', '07-ml-report.png', 1480, 920],
        ['#/building/explore', '09-building-explore.png', 1480, 1080],
        ['#/grid/explore', '16-grid-explore.png', 1480, 1080],
        ['#/pharma/explore', '17-pharma-explore.png', 1480, 1080],
        ['#/reinsurance/explore', '19-reinsurance-explore.png', 1480, 1080],
        ['#/aviation/explore', '20-aviation-explore.png', 1480, 1080],
        ['#/markdown/explore', '21-retail-explore.png', 1480, 1080],
        ['#/finops/explore', '22-finops-explore.png', 1480, 1080],
      ];
      for (const [slug, file, sw, sh] of docsShots) {
        await setViewport(sw, sh, 'light', false);
        await navigateHash(slug, 'light');
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(join(docsShotsDir, file), Buffer.from(shot.data, 'base64'));
      }
    }

    const summary = {
      checkedRoutes: routes.length + routes1366.length + routes390.length + 2 + signatureChecks.length + catalogue.length * 2 + streamHashes.length * 2 + streamHashes.length + (deskRoutes.length + ontologyRoutes.length) * d75Viewports.length + d76Viewports.length * 5 + d79Viewports.length * 5 + 2 * (1 + catalogue.length + 3 + 2),
      screenshotsSavedTo: outDir,
      runtimeErrors,
      networkFailures,
      findings,
    };
    writeFileSync(join(outDir, 'visual-gate-report.json'), JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));

    if (runtimeErrors.length || networkFailures.length || findings.length) {
      process.exitCode = 1;
    }
  } finally {
    if (cdp) cdp.close();
    if (edge?.proc) edge.proc.kill();
    if (preview?.proc) preview.proc.kill();
    await sleep(250);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main()
  .then(() => { process.exit(process.exitCode || 0); })
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
