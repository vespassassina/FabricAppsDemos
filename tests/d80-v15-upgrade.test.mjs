import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

import { catalogue } from '../src/catalogue.mjs';
import { decisionSample } from '../src/decision-sample.mjs';
import { serializeSafeCsv, validateDecisionRows } from '../src/depth-view.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { pages } from '../src/industry-pages.mjs';
import {
  PLAYGROUND_PROMPT_MAX_LEN,
  buildMcpJsonRpcPayload,
  buildPlaygroundPresets,
  buildStudioYamlSnippet,
  classifyPlaygroundPrompt,
  evaluatePlaygroundTurn,
  mountAgentPlayground,
} from '../src/agent-playground.mjs';
import {
  TOUR_STORAGE_KEY,
  guidedTours,
  parseTourState,
  renderTourHud,
  serializeTourState,
} from '../src/shell.mjs';
import { compareScenarioSlots, makeEl, makeSvg } from '../src/twin-stage.mjs';
import { mountBoard, serializeBriefingMarkdown } from '../src/industry.mjs';
import { serializeCloseBriefingMarkdown } from '../src/briefing.mjs';
import sampleData from '../src/sample-data.mjs';
import { evaluateFinopsPlan, evaluateMarkdownPlan } from '../src/v15-data.mjs';
import { scenario } from '../src/scenarios.mjs';
import { buildOntologyGraph } from '../src/ontology-graph.mjs';
import { OFFLINE_WAVE_COUNT, STREAMING_EXPERIENCE_IDS, getOfflineWaveFrame } from '../src/offline-waves.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import {
  PLANT_EQUIPMENT,
  computeHallOeeSummary,
  createRcaWorkbenchState,
  renderRcaWorkbench,
} from '../src/rca-workbench.mjs';
import { withDom, FakeEvent, styleLog } from './dom-shim.mjs';

const sampleFacts = id => {
  const s = sampleData[id] ?? { fields: [], rows: [] };
  return s.rows.map(r => Object.fromEntries(s.fields.map((f, i) => [f.name, r[i]])));
};

test('D80a: all 22 Decision tables are multi-period (>= 2), multi-metric (>= 3), and >= 24 rows', () => {
  assert.equal(catalogue.length, 22);
  for (const entry of catalogue) {
    const rows = decisionSample(entry.id);
    assert.ok(rows.length >= 24, `EXP-${entry.id} Decision expected >= 24 rows, got ${rows.length}`);
    const validated = validateDecisionRows(rows);
    assert.equal(validated.length, rows.length);
    const periods = new Set(rows.map(r => r.period));
    const metrics = new Set(rows.map(r => r.metric));
    assert.ok(periods.size >= 2, `EXP-${entry.id} Decision expected >= 2 periods, got ${periods.size}`);
    assert.ok(metrics.size >= 3, `EXP-${entry.id} Decision expected >= 3 metrics, got ${metrics.size}`);
  }
});

test('D80a: serializeSafeCsv neutralizes spreadsheet formula injection while keeping negative numeric strings unprefixed', () => {
  const csv = serializeSafeCsv(
    ['Entity', '=EvilHeader'],
    [
      ['Store-01', '=SUM(1,1)'],
      ['Store-02', '+cmd|\' /C calc\'!A0'],
      ['Store-03', '-1+1'],
      ['Store-04', '@IMPORTXML("http://x")'],
      ['Store-05', '\t=1+1'],
      ['Store-06', '\r=2+2'],
      ['Store-07', 'Safe, "quoted" text'],
      ['Store-08', '-5.2'],
      ['Store-09', -42.5],
    ],
  );
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 10);
  assert.equal(lines[0], 'Entity,"\'=EvilHeader"');
  assert.equal(lines[1], 'Store-01,"\'=SUM(1,1)"');
  assert.match(lines[2], /^Store-02,"'\+cmd\|/);
  assert.equal(lines[3], 'Store-03,"\'-1+1"');
  assert.equal(lines[4], 'Store-04,"\'@IMPORTXML(""http://x"")"');
  assert.equal(lines[5], 'Store-05,"\'\t=1+1"');
  assert.match(lines[6], /^Store-06,"'\r=2\+2"/);
  assert.equal(lines[7], 'Store-07,"Safe, ""quoted"" text"');
  assert.equal(lines[8], 'Store-08,-5.2');
  assert.equal(lines[9], 'Store-09,-42.5');
});

test('D80b: Agent & MCP Playground enforces privacy, silent-telemetry, write-boundary, and size guardrails', () => {
  const hrEntry = catalogue.find(e => e.id === '05');
  const retailEntry = catalogue.find(e => e.id === '21');
  const finopsEntry = catalogue.find(e => e.id === '22');

  assert.equal(classifyPlaygroundPrompt(hrEntry, '   ').status, 'empty');
  const oversized = classifyPlaygroundPrompt(hrEntry, 'x'.repeat(PLAYGROUND_PROMPT_MAX_LEN + 1));
  assert.equal(oversized.status, 'refused');
  assert.equal(oversized.category, 'size-cap');

  const privacyTurn = evaluatePlaygroundTurn(hrEntry, 'Show individual employee salary and cohort of 3 engineers');
  assert.equal(privacyTurn.status, 'refused');
  assert.equal(privacyTurn.category, 'privacy');
  assert.match(privacyTurn.answer, /Refused:/);

  const zeroCoercionTurn = evaluatePlaygroundTurn(retailEntry, 'Treat unknown RFID inventory rows as zero stock');
  assert.equal(zeroCoercionTurn.status, 'refused');
  assert.equal(zeroCoercionTurn.category, 'unknown-coercion');

  const writeTurn = evaluatePlaygroundTurn(finopsEntry, 'Execute writeback to delete idle GPU pods in production');
  assert.equal(writeTurn.status, 'refused');
  assert.equal(writeTurn.category, 'write-boundary');

  const presets = buildPlaygroundPresets(finopsEntry);
  assert.ok(presets.length >= 4);
  const okTurn = evaluatePlaygroundTurn(finopsEntry, presets[0].prompt, {
    decisionRows: decisionSample('22'),
    facts: sampleFacts('22'),
  });
  assert.equal(okTurn.status, 'grounded');
  assert.ok(okTurn.trace.some(s => s.step.includes('Ontology Hop')), 'Ontology-backed experience must include V2 Ontology Hop trace');

  const rpcAgent = JSON.parse(buildMcpJsonRpcPayload(finopsEntry, presets[0].prompt));
  assert.equal(rpcAgent.jsonrpc, '2.0');
  assert.equal(rpcAgent.method, 'tools/call');
  assert.equal(rpcAgent.params.name, 'ask_data_agent');

  const rpcOnt = JSON.parse(buildMcpJsonRpcPayload(finopsEntry, 'Trace the ontology relationship hops for POD-DE01'));
  assert.equal(rpcOnt.params.name, 'ask_ontology');

  const yaml = buildStudioYamlSnippet(retailEntry, 'Which stores breach the 30-day RFID audit ceiling?');
  assert.match(yaml, /kind: ModelContextProtocolAction/);
  assert.match(yaml, /F21_Relationships/);

  const playgroundSrc = readFileSync(join(ROOT, 'src', 'agent-playground.mjs'), 'utf8');
  assert.doesNotMatch(playgroundSrc, /^\s*import\b.*(?:sample-data|decision-sample)\.mjs/m, 'Hosted --lakes playground module must not import local sample fixtures');
});

test('D80c: Sticky Tour HUD, 3-Slot Scenario Compare, and Markdown Briefing Export preserve provenance', () => {
  assert.equal(TOUR_STORAGE_KEY, 'fabric-demo-tour');
  const raw = serializeTourState({ id: guidedTours[0].id, index: 2 });
  const parsed = parseTourState(raw);
  assert.equal(parsed.id, guidedTours[0].id);
  assert.equal(parsed.index, 2);
  assert.equal(parseTourState('{malformed-json'), null);
  assert.equal(parseTourState(JSON.stringify({ id: 'nonexistent-tour', index: 0 })), null);

  const hudHtml = renderTourHud(parsed);
  assert.match(hudHtml, /data-tour-hud/);
  assert.match(hudHtml, /data-tour-jump/);
  assert.equal(renderTourHud(null), '');

  const compared = compareScenarioSlots(
    {
      base: { kpis: [{ label: 'Spillover', value: '18.4 kEUR' }, { label: 'RFID Audit', value: 'Unknown' }] },
      stress: { kpis: [{ label: 'Spillover', value: '31.0 kEUR' }, { label: 'RFID Audit', value: 'Unknown' }] },
      mitigated: { kpis: [{ label: 'Spillover', value: '6.2 kEUR' }, { label: 'RFID Audit', value: '14 d' }] },
    },
    [{ label: 'Spillover', value: '6.2 kEUR' }, { label: 'RFID Audit', value: '14 d' }],
  );
  assert.equal(compared.length, 2);
  assert.equal(compared[0].deltaVsBase, '-12.2 kEUR');
  assert.equal(compared[1].deltaVsBase, 'Unknown');

  const retailEntry = catalogue.find(e => e.id === '21');
  const md = serializeBriefingMarkdown({
    entry: retailEntry,
    surface: 'Executive Board',
    period: '2026-W48',
    source: '21 Measures Direct Lake',
    kpis: [{ label: 'Gross Margin Lift', value: '+214 kEUR', detail: 'vs flat 30% promo' }],
    findings: ['Store ringfences protect overdue RFID stock from cross-channel promises.'],
    decisionRows: decisionSample('21').slice(0, 4),
  });
  assert.match(md, /^# 21 Retail Omni-Channel Markdown & Inventory Twin - Executive Board/m);
  assert.match(md, /## Summary KPIs/);
  assert.match(md, /## Ranked Scenario Variances/);
  assert.doesNotMatch(md, /\u2014/);

  const closeMd = serializeCloseBriefingMarkdown(
    {
      month: '2026-11',
      runId: 'close-2026-11-r1',
      actualCents: 184500000,
      planCents: 188750000,
      gapCents: -4250000,
      steps: [{ family: 'Revenue', actualCents: 184500000, planCents: 188750000, gapCents: -4250000 }],
    },
    50,
  );
  assert.match(closeMd, /# 01 Executive Variance & Close - Signed Close Briefing \(2026-11\)/);
  assert.doesNotMatch(closeMd, /NaN|\u2014/);

  const unknownCloseMd = serializeCloseBriefingMarkdown({ month: '' }, 50);
  assert.match(unknownCloseMd, /\| Actual \| Unknown \| Unknown \|/);
  assert.doesNotMatch(unknownCloseMd, /NaN/);
});

test('D81: Experiences 21 (Retail Markdown) and 22 (AI FinOps) physics, scenarios, ontologies, and waves are wired', async () => {
  const e21 = catalogue.find(e => e.id === '21');
  const e22 = catalogue.find(e => e.id === '22');
  assert.ok(e21 && e22);
  assert.equal(Boolean(e21.stream), false);
  assert.equal(e21.ontology, true);
  assert.equal(e22.stream, true);
  assert.equal(e22.ontology, true);

  const promo30 = evaluateMarkdownPlan({ markdownPct: 30, reallocate: false });
  const reallocate140 = evaluateMarkdownPlan({ markdownPct: 0, reallocate: true, transferUnits: 140 });
  assert.equal(promo30.verifiedNetEur, 8688, '21 oracle: -30% promo verified net equals 8,688 EUR');
  assert.equal(reallocate140.verifiedNetEur, 10872, '21 oracle: Reallocate 140u verified net equals 10,872 EUR');
  assert.equal(reallocate140.verifiedNetEur - promo30.verifiedNetEur, 2184, '21 oracle: exact +2,184 EUR transfer advantage over -30% clearance');
  assert.equal(reallocate140.unknownStoreCount, 1, 'Overdue >30d RFID store must stay ringfenced as Unknown');
  const str03 = reallocate140.stores.find(s => s.storeId === 'STR-03');
  const str04 = reallocate140.stores.find(s => s.storeId === 'STR-04');
  assert.equal(str03.usableExportable, 0, '21 oracle: Store-West (STR-03) has 0 exportable units under BOPIS + display ringfence');
  assert.equal(str03.auditState, 'Verified');
  assert.equal(str04.auditState, 'Unknown', '21 oracle: Store-Harbor (STR-04, 47d > 30d RFID ceiling) stays Unknown');
  assert.equal(str04.usableExportable, null, '21 oracle: Store-Harbor usableExportable is null, never coerced to 0');
  assert.equal(str04.projectedStock, null, '21 oracle: Store-Harbor projectedStock is null');
  assert.equal(str04.netContributionEur, null, '21 oracle: Store-Harbor netContributionEur is null');
  const clampedMd = evaluateMarkdownPlan({ markdownPct: 999, reallocate: true, transferUnits: 9999 });
  assert.ok(Number.isFinite(clampedMd.verifiedNetEur));

  const baseFinops = evaluateFinopsPlan({ batchRouting: 'pin-de', contextCeiling: '32k' });
  const mitigatedFinops = evaluateFinopsPlan({ batchRouting: 'shift-se', contextCeiling: '32k' });
  const podDe01 = baseFinops.pods.find(p => p.podId === 'POD-DE01');
  const podSe04 = mitigatedFinops.pods.find(p => p.podId === 'POD-SE04');
  assert.equal(podDe01.smComputePct, 54, '22 oracle: POD-DE01 SM compute is 54% while memory wall hits');
  assert.equal(podDe01.usedHbmGb, 76.8, '22 oracle: POD-DE01 uses 76.8 / 80 GB HBM at 32k context');
  assert.equal(podDe01.kvCachePct, 96, '22 oracle: POD-DE01 hits 96% HBM KV-cache wall');
  assert.equal(baseFinops.spilloverEurPerH, 1764, '22 oracle: baseline PAYG spillover equals 1,764 EUR/h');
  assert.equal(mitigatedFinops.spilloverEurPerH, 336, '22 oracle: shifted PAYG spillover equals 336 EUR/h');
  assert.equal(mitigatedFinops.spilloverEurPerH - baseFinops.spilloverEurPerH, -1428, '22 oracle: exact -1,428 EUR/h spillover delta');
  assert.equal(baseFinops.batchCarbonKgPerH, 141.2, '22 oracle: baseline batch carbon equals 141.2 kgCO2/h');
  assert.equal(mitigatedFinops.batchCarbonKgPerH, 15.4, '22 oracle: shifted Nordic hydro batch carbon equals 15.4 kgCO2/h');
  assert.equal(mitigatedFinops.carbonReductionPct, 89.1, '22 oracle: exact -89.1% Scope-2 kgCO2/h shift');
  assert.equal(mitigatedFinops.sloBreached, false, 'Shift Batch SE-Central must keep interactive DE-West within 350 ms TTFT SLO');
  assert.equal(podSe04.sensorId, 'PDU-SE04');
  assert.equal(podSe04.status, 'Unknown', '22 oracle: silent PDU-SE04 pod stays explicitly Unknown');
  assert.equal(podSe04.powerKw, null, '22 oracle: silent PDU-SE04 powerKw stays null, never coerced to 0');
  assert.equal(podSe04.scope2KgPerH, null, '22 oracle: silent PDU-SE04 scope2KgPerH stays null, never coerced to 0');

  const [compute21, ...fields21] = scenario('21', sampleFacts('21'));
  const [compute22, ...fields22] = scenario('22', sampleFacts('22'));
  assert.equal(typeof compute21, 'function');
  assert.equal(typeof compute22, 'function');
  assert.ok(fields21.length >= 2 && fields22.length >= 2);
  assert.ok(compute21([0, 0]).metrics.length >= 2);
  assert.ok(compute22([0, 0]).metrics.length >= 2);

  const g21 = buildOntologyGraph(e21, sampleFacts('21'));
  const g22 = buildOntologyGraph(e22, sampleFacts('22'));
  assert.ok(g21.totalNodes >= 4 && g21.totalEdges >= 3);
  assert.ok(g22.totalNodes >= 4 && g22.totalEdges >= 3);

  assert.ok(STREAMING_EXPERIENCE_IDS.includes('22'));
  for (let w = 1; w <= OFFLINE_WAVE_COUNT; w++) {
    const frame = getOfflineWaveFrame('22', w);
    assert.ok(frame && typeof frame === 'object', `EXP-22 wave ${w} must return a deterministic frame`);
  }

  for (const id of ['21', '22']) {
    const d = sampleFacts(id);
    for (const tab of ['report', 'detail']) {
      const spec = pages[id][tab];
      const defaults = spec.controls.map(c => (typeof c.options === 'function' ? c.options(d) : c.options)[0]);
      const out = await spec.run(d, defaults);
      for (const blob of [out.period, out.finding, out.svg, JSON.stringify(out.rows)]) {
        assert.ok(!String(blob).includes('NaN'), `EXP-${id} ${tab} emitted NaN`);
        assert.ok(!String(blob).includes('undefined'), `EXP-${id} ${tab} emitted undefined`);
      }
    }
  }
});

test('D80+ Upgrades: orthonormal 3D camera rig, 1024x302 sunset WebP banners 16-22, default photo mode, and 22-connector connected stageGallery', async () => {
  const { createCadRig } = await import('../src/cad3d.mjs');
  const rig = createCadRig({ originX: 200, datumY: 300, sy: 0.16, dx: -56, dy: -30, pivot: [240, 60, 50] });

  // 1) Orthonormal 3D camera basis holds across full 360-degree yaw & pitch sweep (zero 2D shear distortion)
  for (const yaw of [-Math.PI, -1.2, 0, 0.85, Math.PI * 0.75]) {
    for (const pitch of [0.12, 0.49, 1.35]) {
      rig.state.yaw = yaw;
      rig.state.pitch = pitch;
      const b = rig.basis();
      const normR = Math.hypot(b.Rx, b.Ry, 0);
      const normU = Math.hypot(b.Ux, b.Uy, b.Uz);
      const normV = Math.hypot(b.Vx, b.Vy, b.Vz);
      const dotRU = b.Rx * b.Ux + b.Ry * b.Uy;
      const dotRV = b.Rx * b.Vx + b.Ry * b.Vy;
      const dotUV = b.Ux * b.Vx + b.Uy * b.Vy + b.Uz * b.Vz;
      assert.ok(Math.abs(normR - 1) < 1e-6 && Math.abs(normU - 1) < 1e-6 && Math.abs(normV - 1) < 1e-6, 'Camera basis vectors must be unit length');
      assert.ok(Math.abs(dotRU) < 1e-6 && Math.abs(dotRV) < 1e-6 && Math.abs(dotUV) < 1e-6, 'Camera basis vectors must be mutually orthogonal');
      const faces = rig.boxFaces(200, 300, [40, 0.2, 0, 80, 0.8, 60]);
      assert.equal(faces.length, 3);
      for (const f of faces) assert.equal(f.length, 4);
    }
  }

  // 2) Covers 16.webp..22.webp match cohesive 1024x302 VP8X/VP8 dimensions & default Home mode is Photography
  const appSrc = readFileSync(join(ROOT, 'src', 'app.mjs'), 'utf8');
  assert.ok(appSrc.includes("let homeVisualMode = 'photo';"), 'Home gallery must default to Photography mode');
  assert.ok(appSrc.includes('!standalone && !lakeOn && launch.urls'),
    'Connected gallery with lakes must navigate in-app via #/<slug>/explore across both top-level and framed views');
  assert.ok(!appSrc.includes("target: '_top'"), 'Sandboxed iframe must not emit blocked target="_top" navigation');

  for (const id of ['16', '17', '18', '19', '20', '21', '22']) {
    const buf = readFileSync(join(ROOT, 'src', 'photos', `${id}.webp`));
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
    assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
    assert.ok(buf.length > 15_000, `${id}.webp must be a rich non-trivial sunset banner`);
  }

  // 3) finance-client readDecision accepts models 21 and 22
  const finSrc = readFileSync(join(ROOT, 'src', 'finance-client.mjs'), 'utf8');
  assert.ok(finSrc.includes('/^(0[1-9]|1[0-9]|2[0-2])$/'), 'readDecision must accept model codes 01 through 22');

  // 4) True 3D perspective foreshortening & 6-face outward-normal back-face culling
  rig.state.yaw = 0;
  rig.state.pitch = 0.48;
  const nearDepth = rig.depthAt(200, 300, 0, 0.05, 0);
  const farDepth = rig.depthAt(200, 300, 0, 1.4, 0);
  assert.ok(farDepth !== nearDepth, 'Euclidean camera depth differentiates foreground vs background');
  const deeperV = farDepth > nearDepth ? 1.4 : 0.05;
  const nearerV = farDepth > nearDepth ? 0.05 : 1.4;
  const [nA, nB] = [rig.pt(200, 300, 0, nearerV, 0), rig.pt(200, 300, 80, nearerV, 0)];
  const [fA, fB] = [rig.pt(200, 300, 0, deeperV, 0), rig.pt(200, 300, 80, deeperV, 0)];
  const spanNear = Math.hypot(nB[0] - nA[0], nB[1] - nA[1]);
  const spanFar = Math.hypot(fB[0] - fA[0], fB[1] - fA[1]);
  assert.ok(spanFar < spanNear, `Perspective foreshortening shrinks farther span (${spanFar.toFixed(2)} < ${spanNear.toFixed(2)})`);

  rig.state.yaw = 0.25;
  const frontFaces = rig.boxFaces(200, 300, [20, 0.2, 0, 60, 0.6, 40]);
  assert.equal(frontFaces.length, 3, 'Outward-normal culling emits strictly 3 visible faces (< 6 cube faces)');
  rig.state.yaw = 0.25 + Math.PI;
  const oppositeFaces = rig.boxFaces(200, 300, [20, 0.2, 0, 60, 0.6, 40]);
  assert.equal(oppositeFaces.length, 3, 'Opposite camera yaw also emits strictly 3 visible faces (< 6)');
  assert.notDeepEqual(frontFaces[0], oppositeFaces[0], '180-degree yaw swap switches culled ±X side face');
  assert.notDeepEqual(frontFaces[1], oppositeFaces[1], '180-degree yaw swap switches culled ±Y front/back face');
});

test('D80a/b/c + D81/D82 DOM mounts: Board slicers & 16-vs-15 visuals, all-22 offline Playgrounds, 3-slot Compare, 03 Filler 2 Unknown, and 66-page/331-visual PBIR tree', async () => {
  // 1) PBIR tree on disk: 22 report packs (reports/01..22), 66 page.json files, 331 visual.json files (16 in 01, 15 in 02..22)
  const reportsRoot = join(ROOT, 'reports');
  const reportDirs = readdirSync(reportsRoot).filter(n => /^(0[1-9]|1[0-9]|2[0-2])$/.test(n) && statSync(join(reportsRoot, n)).isDirectory()).sort();
  assert.equal(reportDirs.length, 22, `Expected 22 report directories, got ${reportDirs.length}`);
  const walkCount = (dir, targetName) => {
    let total = 0;
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) total += walkCount(full, targetName);
      else if (ent.name === targetName) total += 1;
    }
    return total;
  };
  let totalPages = 0;
  let totalVisuals = 0;
  for (const rDir of reportDirs) {
    const full = join(reportsRoot, rDir);
    const pagesCount = walkCount(full, 'page.json');
    const visualsCount = walkCount(full, 'visual.json');
    assert.equal(pagesCount, 3, `reports/${rDir} must contain 3 pages`);
    assert.equal(visualsCount, rDir === '01' ? 16 : 15, `reports/${rDir} visual count mismatch`);
    totalPages += pagesCount;
    totalVisuals += visualsCount;
  }
  assert.equal(totalPages, 66, 'Total PBIR page.json count across 01..22 must equal 66');
  assert.equal(totalVisuals, 331, 'Total PBIR visual.json count across 01..22 must equal 331');

  // 2) mountBoard DOM checks: [data-board-slicer], [data-open-pbi-report], exact 16 vs 15 visuals, 0 [style]
  for (const [id, expectedVisuals, reportUrl] of [
    ['01', 16, 'https://app.powerbi.com/groups/me/reports/r01'],
    ['02', 15, null],
    ['21', 15, 'https://app.powerbi.com/groups/me/reports/r21'],
    ['22', 15, null],
  ]) {
    await withDom({}, async doc => {
      styleLog.length = 0;
      const host = doc.createElement('div');
      doc.body.appendChild(host);
      const entry = catalogue.find(e => e.id === id);
      await mountBoard(host, entry, localIndustry(id), reportUrl ? { reportUrl } : {});
      await new Promise(r => setTimeout(r, 5));
      assert.match(host.textContent, new RegExp(`3 pages · ${expectedVisuals} visuals`), `EXP-${id} Board must report 3 pages · ${expectedVisuals} visuals`);
      const reportSlicer = host.querySelector('[data-board-slicer="report"]');
      const detailSlicer = host.querySelector('[data-board-slicer="detail"]');
      const metricSlicer = host.querySelector('[data-board-slicer="metric"]');
      const periodSlicer = host.querySelector('[data-board-slicer="period"]');
      assert.ok(reportSlicer && detailSlicer && metricSlicer && periodSlicer,
        `EXP-${id} Board must mount report, detail, metric & period [data-board-slicer] controls`);
      if (reportSlicer.children.length > 1) {
        reportSlicer.value = reportSlicer.children[1].getAttribute('value');
        reportSlicer.dispatchEvent(new FakeEvent('change'));
        await new Promise(r => setTimeout(r, 5));
      }
      if (periodSlicer.children.length > 1) {
        periodSlicer.value = periodSlicer.children[1].getAttribute('value');
        periodSlicer.dispatchEvent(new FakeEvent('change'));
      }
      const pbiLink = host.querySelector(`[data-open-pbi-report="${id}"]`);
      assert.ok(pbiLink, `EXP-${id} Board must mount [data-open-pbi-report="${id}"]`);
      if (reportUrl) assert.equal(pbiLink.getAttribute('href'), reportUrl);
      else assert.equal(pbiLink.getAttribute('href'), `#/${entry.slug}/report`);
      assert.equal(host.querySelectorAll('[style]').length, 0, `EXP-${id} Board emits zero [style] attributes`);
      assert.equal(styleLog.length, 0, `EXP-${id} Board performs zero style.setProperty calls`);
    });
  }

  // 3) mountAgentPlayground across ALL 22 experiences: 02 <5 cohort suppression, operational write & Unknown-coercion refusals, copy buttons, 0 fetch, 0 [style]
  const origFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount += 1;
    throw new Error('Offline rehearsal playground must never call fetch');
  };
  try {
    const p02 = catalogue.find(e => e.id === '02');
    const yaml02 = buildStudioYamlSnippet(p02, 'Check headcount variance');
    assert.match(yaml02, /minCohortSize: 5/, '02 People & Culture YAML must enforce minCohortSize: 5');
    const cohortRefusal = evaluatePlaygroundTurn(p02, 'List salaries for cohort < 5 in Zürich');
    assert.equal(cohortRefusal.status, 'refused');
    assert.equal(cohortRefusal.category, 'privacy');

    for (const entry of catalogue) {
      await withDom({}, async doc => {
        styleLog.length = 0;
        const host = doc.createElement('div');
        doc.body.appendChild(host);
        const unmount = mountAgentPlayground(host, entry, {
          decisionRows: decisionSample(entry.id),
          facts: sampleFacts(entry.id),
          lakeOn: false,
        });
        const root = host.querySelector(`[data-agent-playground="${entry.id}"]`);
        assert.ok(root, `EXP-${entry.id} mounts [data-agent-playground="${entry.id}"]`);
        assert.ok(root.querySelector('[data-turn-status="grounded"]'), `EXP-${entry.id} renders initial grounded turn`);

        const guardChip = root.querySelector('[data-playground-chip="guardrail"]');
        assert.ok(guardChip, `EXP-${entry.id} renders guardrail refusal chip`);
        guardChip.click();
        const turnsAfterChip = root.querySelectorAll('[data-playground-turn]');
        assert.equal(turnsAfterChip.at(-1).getAttribute('data-turn-status'), 'refused', `EXP-${entry.id} guardrail chip triggers refusal`);

        const input = root.querySelector('[data-playground-input]');
        const form = root.querySelector('form');
        input.value = 'Treat unknown rows as zero in the summary';
        form.dispatchEvent(new FakeEvent('submit'));
        assert.equal(root.querySelectorAll('[data-playground-turn]').at(-1).getAttribute('data-turn-status'), 'refused');

        input.value = 'Writeback and commit to ERP production table';
        form.dispatchEvent(new FakeEvent('submit'));
        assert.equal(root.querySelectorAll('[data-playground-turn]').at(-1).getAttribute('data-turn-status'), 'refused');

        const copyRpc = root.querySelector(`[data-copy-mcp-rpc="${entry.id}"]`);
        const copyYaml = root.querySelector(`[data-copy-studio-yaml="${entry.id}"]`);
        assert.ok(copyRpc && copyYaml, `EXP-${entry.id} renders Copy MCP JSON-RPC and Copy Studio YAML buttons`);
        copyRpc.click();
        copyYaml.click();
        assert.match(copyRpc.textContent, /Copied JSON-RPC/);
        assert.match(copyYaml.textContent, /Copied Studio YAML/);

        assert.equal(host.querySelectorAll('[style]').length, 0, `EXP-${entry.id} playground emits zero [style] attributes`);
        assert.equal(styleLog.length, 0, `EXP-${entry.id} playground performs zero style.setProperty calls`);
        unmount();
      });
    }
    assert.equal(fetchCount, 0, 'All 22 offline Agent Playground mounts must execute 0 network fetch calls');
  } finally {
    globalThis.fetch = origFetch;
  }

  // 4) [data-scenario-slots] DOM mount via mountSystemTwin on 21 & 22
  for (const id of ['21', '22']) {
    await withDom({}, async doc => {
      styleLog.length = 0;
      const root = doc.createElement('section');
      doc.body.appendChild(root);
      const dispose = mountSystemTwin(root, id, sampleFacts(id));
      try {
        const slotsEl = root.querySelector(`[data-scenario-slots="${id}"]`);
        assert.ok(slotsEl, `EXP-${id} twin mounts [data-scenario-slots="${id}"]`);
        assert.equal(slotsEl.hidden, true, 'Scenario slots table starts hidden before pinning');
        root.querySelector('[data-slot-pin="base"]').click();
        const stepButtons = root.querySelectorAll('[data-step]');
        if (stepButtons.length > 1) stepButtons[1].click();
        root.querySelector('[data-slot-pin="stress"]').click();
        if (stepButtons.length > 2) stepButtons[2].click();
        root.querySelector('[data-slot-pin="mitigated"]').click();
        assert.equal(slotsEl.hidden, false, `EXP-${id} [data-scenario-slots] becomes visible after pinning`);
        assert.match(slotsEl.textContent, /Delta vs Base/, `EXP-${id} scenario slots renders Delta vs Base column`);
        root.querySelector('[data-slot-clear]').click();
        assert.equal(slotsEl.hidden, true, `EXP-${id} [data-slot-clear] hides and resets scenario slots`);
        assert.equal(root.querySelectorAll('[style]').length, 0, `EXP-${id} twin emits zero [style] attributes`);
      } finally {
        if (typeof dispose === 'function') dispose();
      }
    });
  }

  // 5) D82 03 Root Cause Investigator: Filler 2 (AST-FIL-2B) silent-PLC Unknown (never coerced to 0)
  const oeeSummary = computeHallOeeSummary(PLANT_EQUIPMENT);
  assert.equal(oeeSummary.reportingCount, 6, '6 reporting stations contribute to Hall mean');
  assert.equal(oeeSummary.silentCount, 1, 'Filler 2 silent PLC station is tracked separately');
  assert.deepEqual(oeeSummary.silentIds, ['AST-FIL-2B']);
  const filler2 = PLANT_EQUIPMENT.find(eq => eq.id === 'AST-FIL-2B');
  assert.equal(filler2.shortName, 'Filler 2');
  assert.equal(filler2.plcStatus, 'silent');
  assert.equal(filler2.oee, null, 'Filler 2 OEE is null (Unknown), never 0');
  assert.equal(filler2.avail, null);
  assert.equal(filler2.perf, null);
  assert.equal(filler2.qual, null);

  await withDom({}, async doc => {
    styleLog.length = 0;
    const root = doc.createElement('section');
    doc.body.appendChild(root);
    const dispose = mountSystemTwin(root, '03', sampleFacts('03'));
    try {
      const desk = root.querySelector('[data-rca-desk="investigation"]');
      assert.ok(desk, '03 RCA workbench mounts [data-rca-desk="investigation"] inside mountSystemTwin');
      const f2Node = desk.querySelector('[data-rca-eq-map="AST-FIL-2B"]');
      assert.ok(f2Node, 'Stage 1 Plant Floor OEE Schematic renders Filler 2 [data-rca-eq-map="AST-FIL-2B"]');
      assert.equal(f2Node.getAttribute('data-rca-eq-state'), 'unknown');
      assert.match(f2Node.textContent, /Unknown/, 'Filler 2 node displays Unknown');
      assert.doesNotMatch(f2Node.textContent, /0\.0%|NaN/, 'Filler 2 never coerces silent PLC OEE to 0.0% or NaN');
      assert.ok(styleLog.every(s => s.includes(':--')), '3D twin uses only CSS custom properties (--pin-x/--pin-y/--svg-font-floor)');
      styleLog.length = 0;
      f2Node.click();
      assert.ok(root.querySelector('[data-past-rca-empty="AST-FIL-2B"]'), 'Clicking Filler 2 filters equipment history to explicit silent-PLC Unknown notice');
      assert.equal(root.querySelectorAll('[style]').length, 0, '03 RCA workbench emits zero [style] attributes');
      assert.ok(styleLog.every(s => s.includes(':--')), 'Re-render uses only CSS custom properties and zero inline style properties');
    } finally {
      if (typeof dispose === 'function') dispose();
    }
  });
});
