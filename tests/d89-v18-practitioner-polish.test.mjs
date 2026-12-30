// D89a red tests: single-truth metadata, period, scale and entity alignment.
// Source-text checks cover surfaces that cannot be imported under Node.
// Producer-backed checks read the real modules where the output is pure data.
// Expected values come from the producers where a producer exists. Where the
// brief value has no producer or source support, the test names the conflict.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const SRC = {
  catalogue: 'src/catalogue.mjs',
  scenarios: 'src/scenarios.mjs',
  industry: 'src/industry-pages.mjs',
  dossierA: 'src/workflow-dossiers-a.mjs',
  dossierB: 'src/workflow-dossiers-b.mjs',
  dossierC: 'src/workflow-dossiers-c.mjs',
  dossierD: 'src/workflow-dossiers-d.mjs',
  twinsEnterprise: 'src/twins-enterprise.mjs',
  twinsOperations: 'src/twins-operations.mjs',
  v11: 'src/v11-data.mjs',
  v15: 'src/v15-data.mjs',
  plantLive: 'src/plant-live.mjs',
  carFleet: 'src/car-fleet.mjs',
  buildingTwin: 'src/building-twin.mjs',
  app: 'src/app.mjs',
};

const text = Object.fromEntries(Object.entries(SRC).map(([k, rel]) => [k, read(rel)]));

const { catalogue } = await import('../src/catalogue.mjs');
const { filterCatalogue, renderStepperRail } = await import('../src/shell.mjs');
const { ROOM_IDS } = await import('../src/building-twin.mjs');
const { RETAIL_STORES, FINOPS_PODS, FINOPS_REGIONS, computeScope2KgPerH } = await import('../src/v15-data.mjs');
const { PHARMA_TWIN_LOTS, evaluateLotEligibility } = await import('../src/v11-data.mjs');
const industryPages = await import('../src/industry-pages.mjs');
const industryData = await import('../src/industry-data.mjs');
const { default: workforce } = await import('../src/workforce.mjs');
const { WORKFLOW_DOSSIERS_A } = await import('../src/workflow-dossiers-a.mjs');
const { WORKFLOW_DOSSIERS_B } = await import('../src/workflow-dossiers-b.mjs');
const { WORKFLOW_DOSSIERS_D } = await import('../src/workflow-dossiers-d.mjs');
const { WORKFLOW_DOSSIERS } = await import('../src/workflow-workbench.mjs');
const { mountSystemTwin } = await import('../src/system-twins.mjs');
const { default: sampleData } = await import('../src/sample-data.mjs');
const { withDom, FakeEvent } = await import('./dom-shim.mjs');
const { mountWorkflowWorkbench } = await import('../src/workflow-workbench.mjs');
const { mountOntologyGraph } = await import('../src/ontology-graph.mjs');
const { relationships } = await import('../src/studio.mjs');

const idsOf = (rows) => rows.map((row) => (typeof row === 'string' ? row : row.id));
// Collect every string leaf so regexes never span unrelated JSON fields.
const strings = (value) => {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
};
const flat = (value) => strings(value).join('\n');
const lines = (src, re) => src.split('\n').filter((line) => re.test(line));
const entry = (id) => catalogue.find((row) => row.id === id);

describe('D89a — Single-truth metadata, period, scale, and entity alignment', () => {
  describe('13 Civic Notice & Evidence Audit domain', () => {
    it('is classified as Public sector, not Defence', () => {
      assert.equal(entry('13').industry, 'Public sector');
    });

    it('is included under the Public sector filter', () => {
      assert.ok(idsOf(filterCatalogue(catalogue, { industry: ['Public sector'] })).includes('13'));
    });

    it('is excluded from the Defence filter, which returns only 11', () => {
      assert.deepEqual(idsOf(filterCatalogue(catalogue, { industry: ['Defence'] })), ['11']);
    });
  });

  describe('01 Executive Briefing period and EUR scale', () => {
    it('scenario 01 does not close on May and June', () => {
      assert.doesNotMatch(text.scenarios, /case '01'[\s\S]{0,400}\['May', ?'June'\]/);
    });

    it('industry page 01 uses the single period 2026-11', () => {
      assert.match(text.industry, /2026-11/);
    });

    it('uses the EUR 4.82M plan and EUR 4.61M actual, not the Plan 40 / Actual 32 or EUR 23,650 leftovers', () => {
      const combined = text.scenarios + text.industry;
      assert.match(combined, /EUR 4\.82M/);
      assert.match(combined, /EUR 4\.61M/);
      assert.doesNotMatch(combined, /Plan 40|Actual 32|EUR 23,650/);
    });

    it('shows the EUR 206k variance as -EUR 206k', () => {
      assert.match(text.scenarios + text.industry, /-EUR 206k/);
    });
  });

  describe('02 People & Workforce taxonomy, stage rail and period', () => {
    // Producer taxonomy: workforce.mjs and d56 line 360 use Department 01 and Division 1..6.
    const dossier = WORKFLOW_DOSSIERS_B['02'];
    const dossierText = flat(dossier);

    it('uses numeric stage labels 1 to 4 in the dossier rail', () => {
      assert.equal(dossier.stageLabels.length, 4);
      dossier.stageLabels.forEach((label, i) => assert.match(label, new RegExp(`^${i + 1} ·`)));
      for (const label of dossier.stageLabels) assert.doesNotMatch(label, /^[A-D]\s*·/);
    });

    it('has no Department A, Department B or Division A drift in the dossier', () => {
      assert.doesNotMatch(dossierText, /Department A\b/);
      assert.doesNotMatch(dossierText, /Department B\b/);
      assert.doesNotMatch(dossierText, /Division A\b/);
    });

    it('uses the canonical Department 01 and Division 1 labels in the dossier', () => {
      assert.match(dossierText, /Department 01\b/);
      assert.match(dossierText, /Division 1\b/);
    });

    it('uses the latest period 2026-12 in the dossier', () => {
      assert.match(dossierText, /2026-12/);
    });

    it('states EUR 30.1M for the Stage 1 cost in the dossier', () => {
      // Producer: ENT 2026-12 Cost 3,012,426,640 cents = EUR 30.12M.
      assert.match(dossierText, /EUR 30\.1M/);
    });

    it('defaults the scenario month to the latest period, not 2025-07', () => {
      // Producer: scenarios.mjs case '02' must use months.length - 1 (2026-12).
      assert.doesNotMatch(text.scenarios, /case '02'[\s\S]{0,400}indexOf\('2025-07'\)/);
      assert.match(text.scenarios, /case '02'[\s\S]{0,400}months\.length - 1/);
    });
  });

  describe('04 Plant Floor Live default hour', () => {
    it('Detail opens at 10:00, matching plant-live DEFAULT_SLOT = 2', () => {
      const detail = industryPages.pages['04'].detail;
      assert.equal(detail.controls[0].options[0], '10');
    });

    it('10:00 reports 5 of 6 lines with Line 03 silent', async () => {
      const model = await industryData.localIndustry('04');
      const result = industryPages.pages['04'].detail.run(model, ['10']);
      assert.match(result.finding, /5 of 6 lines report at 10:00/);
      assert.match(result.finding, /Line 03/);
    });
  });

  describe('06 Commodity Exposure one Cocoa book', () => {
    // Producer (workflow-dossiers-b.mjs 265-310): Cocoa · Mar closing MTM EUR 114,000;
    // all-books closing MTM EUR 218,500 (FX-FIXING). The EUR 99,000 and Cocoa 72,000
    // drift claimed in the brief is not present in src; these guards hold the line.
    const cocoaLines = (src) => lines(src, /Cocoa · Mar/);

    it('carries no EUR 99,000 on twins-enterprise, dossier, scenario or industry surfaces', () => {
      for (const key of ['twinsEnterprise', 'dossierB', 'scenarios', 'industry']) {
        assert.doesNotMatch(text[key], /99,000/, key);
      }
    });

    it('labels the Cocoa · Mar closing MTM as EUR 114,000 in dossierB', () => {
      assert.ok(
        cocoaLines(text.dossierB).some((line) => /Closing MTM[^\n]*EUR 114,000|EUR 114,000 MTM/.test(line)),
        'no Cocoa · Mar closing MTM line states EUR 114,000',
      );
    });

    it('labels any 72,000 figure as prior close, never as the Cocoa opening', () => {
      for (const line of lines(text.dossierB, /72,000/)) {
        assert.doesNotMatch(line, /Cocoa/, line);
        if (/opening exposure/i.test(line)) assert.match(line, /prior close/i, line);
      }
    });

    it('labels EUR 218,500 as the all-books closing total, not a single Cocoa book', () => {
      const totals = lines(text.dossierB, /218,500/);
      assert.ok(totals.length > 0, 'EUR 218,500 is missing from dossierB');
      for (const line of totals) {
        assert.doesNotMatch(line, /Cocoa · Mar/, line);
        assert.match(line, /All books|Total closing MTM/, line);
      }
    });

    it('labels the 06 portfolio KPI as 3-book so totals are never read as single-book Cocoa · Mar', () => {
      assert.match(text.twinsEnterprise, /3-book prior close \(/);
      assert.match(text.twinsEnterprise, /3-book total/);
    });
  });

  describe('08 Car Sharing Fleet entity IDs', () => {
    // Producer (car-fleet.mjs / sample-data.mjs): 8 vehicles, EV-101..EV-104 (Central)
    // and EV-201..EV-204 (Airport). Dossier 08 lives in WORKFLOW_DOSSIERS_A, not C.
    const fleetIds = ['EV-101', 'EV-102', 'EV-103', 'EV-104', 'EV-201', 'EV-202', 'EV-203', 'EV-204'];
    const drift = /\bEV-(10[89]|11\d)\b|\bCAR-0\d\b/;

    it('references the eight producer fleet IDs in dossier 08', () => {
      const dossier = flat(WORKFLOW_DOSSIERS_A['08']);
      for (const id of fleetIds) assert.ok(dossier.includes(id), `dossier 08 misses ${id}`);
    });

    it('references the eight producer fleet IDs in the catalogue 08 guide', () => {
      const guide = flat(entry('08'));
      for (const id of fleetIds) assert.ok(guide.includes(id), `catalogue 08 misses ${id}`);
    });

    it('references the eight producer fleet IDs in industry 08', () => {
      for (const id of fleetIds) assert.ok(text.industry.includes(id), `industry misses ${id}`);
    });

    it('has no EV-108..EV-118 or CAR-0x drift in dossier 08, catalogue 08 or industry', () => {
      assert.doesNotMatch(flat(WORKFLOW_DOSSIERS_A['08']), drift);
      assert.doesNotMatch(flat(entry('08')), drift);
      assert.doesNotMatch(text.industry, drift);
    });
  });

  describe('09 Smart Building floor-tied room IDs', () => {
    // Producer: building-twin.mjs ROOM_IDS = R101..R203 (floor-tied). Dossier 09 lives in
    // WORKFLOW_DOSSIERS_A (not C); the brief's dossierC placement does not match the code.
    const roomDrift = /\b(G03|F03)\b/;

    it('uses the building-twin floor-tied room IDs R101..R203', () => {
      assert.deepEqual([...ROOM_IDS], ['R101', 'R102', 'R103', 'R201', 'R202', 'R203']);
    });

    it('uses floor-tied R1xx and R2xx room IDs in dossier 09 and the catalogue 09 guide', () => {
      for (const surface of [flat(WORKFLOW_DOSSIERS_A['09']), flat(entry('09'))]) {
        assert.match(surface, /\bR1\d\d\b/);
        assert.match(surface, /\bR2\d\d\b/);
      }
    });

    it('has zero G03 or F03 room IDs in dossier 09, catalogue, scenarios and industry', () => {
      assert.doesNotMatch(flat(WORKFLOW_DOSSIERS_A['09']), roomDrift);
      assert.doesNotMatch(flat(entry('09')), roomDrift);
      assert.doesNotMatch(text.scenarios, roomDrift);
      assert.doesNotMatch(text.industry, roomDrift);
    });
  });

  describe('10 Hospital Capacity ward census', () => {
    it('uses the same four campus wards in scenarios and dossiers', () => {
      const wards = (src) => new Set(src.match(/\b(North|South|East|West)\b/g) ?? []);
      assert.deepEqual([...wards(text.scenarios)].sort(), ['East', 'North', 'South', 'West']);
      assert.deepEqual([...wards(text.dossierC)].sort(), ['East', 'North', 'South', 'West']);
    });

    it('keeps North silent (Unknown) at 09:00 in scenarios', () => {
      assert.match(text.scenarios, /North[^\n]{0,80}Unknown/);
    });
  });

  describe('15 Kanban Replenishment missing units', () => {
    // d56 lines 382-383 keep the 10:00 contract. The 13:00 finding must reconcile the
    // single-hour -28 at 09:00 with the cumulative 31, so 28 and 31 never compete unexplained.
    it('keeps the 10:00 finding: 30 units missing before 10:00 and 1 after', async () => {
      const model = await industryData.localIndustry('15');
      const result = industryPages.pages['15'].detail.run(model, ['10']);
      assert.match(result.finding, /30 units missing before 10:00 and 1 after/);
    });

    it('reconciles the 28-unit 09:00 starvation loss with the cumulative 31 at 13:00', async () => {
      const model = await industryData.localIndustry('15');
      const { finding } = industryPages.pages['15'].detail.run(model, ['13']);
      assert.match(finding, /31 units missing before 13:00/);
      // One sentence must tie the single-hour 28 (09:00) to the cumulative 31.
      const reconciled = finding.split(/(?<=\.)\s+/).some((sentence) =>
        /(28|−28|-28)/.test(sentence) && /09:00/.test(sentence) && /\b31\b/.test(sentence),
      );
      assert.ok(reconciled, `finding does not reconcile 28 at 09:00 with 31: ${finding}`);
    });
  });

  describe('17 Cold-Chain MKT per lot', () => {
    it('LOT-B201 MKT on every surface matches the producer', () => {
      const lot = PHARMA_TWIN_LOTS.find((row) => row.lotId === 'LOT-B201');
      const mkt = evaluateLotEligibility(lot).mktC.toFixed(1);
      // Conflict: brief says 5.2 °C; producer gives 4.9 °C; source has 4.7 and 5.4.
      assert.match(text.catalogue, new RegExp(`LOT-B201[^\\n]{0,160}${mkt} °C`));
      assert.match(text.dossierD, new RegExp(`LOT-B201[^\\n]{0,160}${mkt} °C`));
    });

    it('LOT-B206 MKT on every surface matches the producer', () => {
      const lot = PHARMA_TWIN_LOTS.find((row) => row.lotId === 'LOT-B206');
      const mkt = evaluateLotEligibility(lot).mktC.toFixed(1);
      assert.match(text.catalogue, new RegExp(`LOT-B206[^\\n]{0,160}${mkt} °C`));
      assert.match(text.dossierD, new RegExp(`LOT-B206[^\\n]{0,160}${mkt} °C`));
    });
  });

  describe('21 Omnichannel Retail store names', () => {
    it('uses the unified STR-01..04 display names from the producer', () => {
      const expected = RETAIL_STORES.map((s) => `${s.storeId} ${s.name}`);
      assert.equal(expected.length, 4);
      for (const key of ['catalogue', 'scenarios', 'industry']) {
        for (const label of expected) assert.ok(text[key].includes(label), `${key}: ${label}`);
      }
      // The 21 dossier object keeps id and label as separate fields, so the joined
      // "STR-01 Flagship-North" literal is absent from JSON.stringify(dossier). Assert per entity.
      const entities = WORKFLOW_DOSSIERS['21'].entities;
      for (const store of RETAIL_STORES) {
        const entity = entities.find((e) => e.id === store.storeId);
        assert.ok(entity, `21 dossier misses entity ${store.storeId}`);
        assert.equal(entity.label, store.name, `21 dossier ${store.storeId} label`);
      }
    });

    it('has no unaligned Milan Flagship, Antwerp Central or Vienna Kohlmarkt aliases', () => {
      for (const key of ['catalogue', 'dossierD', 'scenarios', 'industry']) {
        assert.doesNotMatch(text[key], /Milan Flagship|Antwerp Central|Vienna Kohlmarkt/, key);
      }
    });
  });

  describe('22 Carbon & FinOps pod vs batch spillover Scope-2', () => {
    // Producer (v15-data.mjs): POD-DE01 264.0 kW x PUE 1.34 x 380 g = 134.4 kgCO2/h;
    // POD-DE02 batch spillover 277.3 kW x 1.34 x 380 = 141.2 kgCO2/h (hardcoded at 339, 344).
    const sentencesWith = (src, re) => src.split(/(?<=\.)\s+|\n/).filter((s) => re.test(s));

    it('names POD-DE01 interactive at 134.4 kgCO2/h in catalogue 22 and dossier 22', () => {
      const surfaces = [flat(entry('22')), flat(WORKFLOW_DOSSIERS_D['22'])];
      for (const surface of surfaces) {
        assert.ok(
          sentencesWith(surface, /POD-DE01/).some((s) => /134\.4 kgCO2\/h/.test(s)),
          'POD-DE01 is not stated at 134.4 kgCO2/h',
        );
      }
    });

    it('names POD-DE02 batch spillover at 141.2 kgCO2/h, never POD-DE01', () => {
      const surfaces = [flat(entry('22')), flat(WORKFLOW_DOSSIERS_D['22'])];
      for (const surface of surfaces) {
        const batch = sentencesWith(surface, /141\.2 kgCO2\/h/);
        assert.ok(batch.length > 0, 'batch spillover 141.2 kgCO2/h is not stated');
        for (const s of batch) {
          assert.doesNotMatch(s, /POD-DE01/, s);
          assert.match(s, /POD-DE02|batch|spillover/i, s);
        }
      }
    });

    it('does not vaguely attribute 141.2 kgCO2/h to "active pods"', () => {
      assert.doesNotMatch(flat(entry('22')), /141\.2 kgCO2\/h across active pods/);
    });

    it('producer pod is POD-DE01', () => {
      assert.ok(FINOPS_PODS.some((pod) => pod.podId === 'POD-DE01'));
    });
  });
});

describe('D89b: Stage 1 side-by-side split, 22/22 executive headlines, and <= 32 primary controls', () => {
  // Contract: docs/DESIGN.md D89b. One test per experience so a failure names the ID.
  // Mounts run through the shared tests/dom-shim.mjs with the sample-data facts.
  const ALL_IDS = Array.from({ length: 22 }, (_, i) => String(i + 1).padStart(2, '0'));
  const CAMERA_BAR = '.tw-cam-bar, .pl-cam-bar, .cf-cam-bar, .bt-cam-bar';
  const CONTROL_SELECTOR = 'button, a[href], input, select, summary';

  const facts = (id) => {
    const spec = sampleData[id] ?? { fields: [], rows: [] };
    return spec.rows.map((row) => Object.fromEntries(spec.fields.map((f, i) => [f.name, row[i]])));
  };
  const isOpen = (node) => node.open === true || node.hasAttribute('open');
  const ancestorsOf = (node) => {
    const out = [];
    for (let cur = node.parentNode; cur && cur.tagName !== undefined; cur = cur.parentNode) out.push(cur);
    return out;
  };

  // A control counts as primary and visible when no ancestor (or self) is hidden, and it is not
  // inside a closed <details> unless it is that details' own direct <summary>.
  function isPrimaryVisible(el) {
    if (el.tagName === 'INPUT' && (el.getAttribute('type') ?? '').toLowerCase() === 'hidden') return false;
    let child = el;
    for (let node = el; node && node.tagName !== undefined; node = node.parentNode) {
      if (node.hidden === true || node.hasAttribute('hidden')) return false;
      if (node.tagName === 'DETAILS' && !isOpen(node)) {
        if (!(child.tagName === 'SUMMARY' && child.parentNode === node)) return false;
      }
      child = node;
    }
    return true;
  }

  // Returns every {...} block that follows a matching @media prelude, brace-matched.
  function mediaBlocks(css, preludeRe) {
    const out = [];
    const re = new RegExp(preludeRe.source, 'g');
    let m;
    while ((m = re.exec(css))) {
      const open = css.indexOf('{', m.index + m[0].length);
      let depth = 0;
      for (let i = open; i < css.length; i++) {
        if (css[i] === '{') depth += 1;
        else if (css[i] === '}' && (depth -= 1) === 0) {
          out.push(css.slice(open, i + 1));
          break;
        }
      }
    }
    return out;
  }

  async function withMounted(id, check) {
    await withDom({}, async (doc) => {
      const host = doc.createElement('section');
      doc.body.append(host);
      const dispose = mountSystemTwin(host, id, facts(id));
      // Stream twins (04, 08, 09) render after their async loader resolves.
      await new Promise((resolve) => setTimeout(resolve, 0));
      try {
        check(host);
      } finally {
        if (typeof dispose === 'function') dispose();
      }
    });
  }

  it('covers exactly the 22 catalogue experiences 01 to 22', () => {
    assert.deepEqual([...catalogue.map((row) => row.id)].sort(), ALL_IDS);
  });

  for (const id of ALL_IDS) {
    it(`${id} renders a role="region" executive headline with text inside the twin host (B1)`, async () => {
      await withMounted(id, (host) => {
        const headline = host.querySelector('[data-tw-exec-summary="true"]');
        assert.ok(headline, `${id} misses [data-tw-exec-summary="true"]`);
        assert.equal(headline.getAttribute('role'), 'region', `${id} headline role`);
        assert.ok(headline.textContent.trim().length >= 16, `${id} headline text is too short: "${headline.textContent}"`);
      });
    });
  }

describe('D89c — Unified Stage 3 rehearsal, single-bar navigation and Home fold', () => {
  // Contract: docs/DESIGN.md D89c and docs/PLAN.md D89c. Source guards read src/app.mjs because
  // showData, home and guide are not importable under Node. Behavioural checks mount the real
  // workflow workbench, the real system twin and the real ontology producer through the DOM shim.
  const ONTOLOGY_IDS = ['03', '05', '07', '08', '09', '11', '13', '16', '17', '18', '19', '20', '21', '22'];
  const REHEARSAL_IDS = ['01', '04', '08', '14', '18', '22'];
  const SURFACES = ['explore', 'report', 'detail', 'board', 'guide'];
  const PANES = ['observe', 'analyze', 'decide'];
  const LIVE = '[data-wf-live-state="true"]';
  const TELEMETRY = [
    '<strong>11</strong> Executive Dashboards',
    '<strong>11</strong> 3D Spatial Twins',
    '<strong>7</strong> Live Eventstreams',
    '<strong>22</strong> Semantic Models &amp; SQL',
    '<strong>14</strong> V2 Ontologies',
    '<strong>22</strong> Data Agents &amp; MCP',
    '<strong>2</strong> Governed Rehearsals',
  ];

  // Lazy slices: a missing marker fails one test instead of crashing the whole file at load.
  const sliceBetween = (src, start, end) => {
    const from = src.indexOf(start);
    const to = src.indexOf(end, from + start.length);
    assert.ok(from >= 0 && to > from, `markers "${start}" and "${end}" must bracket one block`);
    return src.slice(from, to);
  };
  const homeSrc = () => sliceBetween(text.app, 'function home()', 'function guide(entry)');
  const guideSrc = () => sliceBetween(text.app, 'function guide(entry)', 'const disposeBriefing');

  const setLever = (el, value) => {
    el.value = value;
    el.dispatchEvent(new FakeEvent('input', { bubbles: true }));
  };

  // Mounts the real twin into the Stage 1 slot, then the real workbench around it (Explore order).
  async function mountWorkbench(id, check) {
    await withDom({}, async (doc) => {
      const panel = doc.createElement('section');
      const twinSlot = doc.createElement('div');
      const content = doc.createElement('div');
      doc.body.append(panel);
      panel.append(twinSlot, content);
      const dispose = mountSystemTwin(twinSlot, id, facts(id));
      // Stream twins (04, 08, 09, 16, 18, 20, 22) finish their async render after one tick.
      await new Promise((resolve) => setTimeout(resolve, 0));
      const wb = mountWorkflowWorkbench(panel, { entry: entry(id), twinSlot, content });
      try {
        check({ panel, twinSlot });
      } finally {
        wb?.dispose?.();
        if (typeof dispose === 'function') dispose();
      }
    });
  }

  it('retires mountStudio from Explore: app.mjs no longer calls it', () => {
    assert.doesNotMatch(text.app, /mountStudio\s*\(/);
  });

  it('keeps mountRehearsal for the rehearsal entries 14 and 15', () => {
    assert.match(text.app, /mountRehearsal\s*\(/);
  });

  it('keeps studio.mjs and ontology-graph.mjs out of app.mjs static imports', () => {
    assert.doesNotMatch(text.app, /^import[^;]*from\s+['"]\.\/(studio|ontology-graph)\.mjs['"]/m);
  });

  it('keeps studio.mjs exported for its unit tests (mountStudio and relationships)', async () => {
    const studio = await import('../src/studio.mjs');
    assert.equal(typeof studio.mountStudio, 'function');
    assert.equal(typeof studio.relationships, 'function');
  });

  it('lists exactly the 14 ontology experiences from the catalogue', () => {
    assert.deepEqual(catalogue.filter((row) => row.ontology).map((row) => row.id), ONTOLOGY_IDS);
  });

  for (const id of REHEARSAL_IDS) {
    it(`${id} Stage 3 renders the domain rehearsal desk with stress lever, live delta and reset, and no legacy studio`, async () => {
      await mountWorkbench(id, ({ panel }) => {
        const pane = panel.querySelector('[data-wf-pane="rehearse"]');
        assert.ok(pane, `${id} has a Stage 3 pane`);
        const desk = pane.querySelector('section.wf-rehearse-desk[data-wf-rehearse-desk="true"]');
        assert.ok(desk, `${id} Stage 3 misses section.wf-rehearse-desk[data-wf-rehearse-desk="true"]`);
        assert.ok(desk.querySelector('input[type="range"][data-wf-rehearse-lever="stress"]'), `${id} desk misses the stress slider`);
        assert.ok(desk.querySelector('[data-wf-rehearse-delta="true"]'), `${id} desk misses the before-vs-rehearsed strip`);
        assert.ok(desk.querySelector('button[data-wf-rehearse-reset]'), `${id} desk misses the reset control`);
        assert.equal(pane.querySelector('.control-strip'), null, `${id} Stage 3 still shows a .control-strip`);
        assert.doesNotMatch(pane.textContent, /scenario V1|Synthetic · scenario/, `${id} Stage 3 still shows the legacy scenario studio`);
      });
    });

    it(`${id} stress lever updates the live banners in Stages 1, 2 and 4 and the mounted twin; reset restores baseline`, async () => {
      await mountWorkbench(id, ({ panel, twinSlot }) => {
        const lever = panel.querySelector('input[type="range"][data-wf-rehearse-lever="stress"]');
        assert.ok(lever, `${id} stress lever exists`);
        const twinRange = twinSlot.querySelector('.tw-stress-bar input[type="range"]');
        assert.ok(twinRange, `${id} mounted twin exposes its .tw-stress-bar range`);
        const max = lever.getAttribute('max');
        assert.notEqual(max, null, `${id} stress lever declares a max`);

        const bannerIn = (pane) => panel.querySelector(`[data-wf-pane="${pane}"] ${LIVE}`);
        const baselineText = Object.fromEntries(PANES.map((pane) => [pane, bannerIn(pane)?.textContent ?? '']));
        const leverBaseline = lever.value;
        const twinBaseline = twinRange.value;

        setLever(lever, max);

        assert.ok(panel.querySelectorAll(LIVE).length >= 3, `${id} shows >= 3 live-state banners`);
        for (const pane of PANES) {
          const banner = bannerIn(pane);
          assert.ok(banner, `${id} ${pane} pane shows a live-state banner`);
          assert.match(banner.textContent, /Rehearsed|Active|Scenario/i, `${id} ${pane} banner names the rehearsal`);
          assert.notEqual(banner.textContent, baselineText[pane], `${id} ${pane} banner changed with the lever`);
        }
        assert.equal(twinRange.value, twinRange.getAttribute('max'), `${id} twin stress range follows the desk to its max`);

        panel.querySelector('button[data-wf-rehearse-reset]').click();

        assert.equal(lever.value, leverBaseline, `${id} reset returns the desk lever to baseline`);
        assert.equal(twinRange.value, twinBaseline, `${id} reset returns the twin range to baseline`);
        for (const pane of PANES) {
          const banner = bannerIn(pane);
          assert.ok(banner, `${id} ${pane} pane still shows a live-state banner after reset`);
          assert.match(banner.textContent, /Baseline/, `${id} ${pane} banner returns to Baseline`);
          assert.doesNotMatch(banner.textContent, /Scenario/, `${id} ${pane} banner drops the scenario after reset`);
        }
      });
    });
  }

  for (const id of ONTOLOGY_IDS) {
    it(`${id} Explore keeps the ontology graph inside the closed technical drawer only`, async () => {
      await withDom({}, async (doc) => {
        const row = entry(id);
        const rowFacts = facts(id);
        const panel = doc.createElement('section');
        const twinSlot = doc.createElement('div');
        const content = doc.createElement('div');
        const ogHost = doc.createElement('div');
        doc.body.append(panel, ogHost);
        panel.append(twinSlot, content);
        mountOntologyGraph(ogHost, { entry: row, facts: rowFacts, relGroups: relationships(id, rowFacts), connected: false });
        const ogSection = ogHost.querySelector('section.og-section');
        assert.ok(ogSection, `${id} ontology producer renders section.og-section`);
        const wb = mountWorkflowWorkbench(panel, { entry: row, twinSlot, content, ogSection });
        try {
          const drawer = ogSection.closest('details[data-wf-tech-drawer="true"]');
          assert.ok(drawer, `${id} section.og-section sits inside details[data-wf-tech-drawer="true"]`);
          assert.equal(drawer.getAttribute('open'), null, `${id} technical drawer is closed by default`);
          assert.ok(ogSection.querySelector('[data-ontology-graph]'), `${id} drawer holds [data-ontology-graph]`);
          assert.equal(panel.querySelector('[data-wf-pane="observe"] section.og-section'), null, `${id} ontology graph is not in Stage 1`);
        } finally {
          wb?.dispose?.();
        }
      });
    });
  }

  it('stepper rail never renders a duplicate Home link on any experience or surface', () => {
    for (const row of catalogue) {
      for (const surface of SURFACES) {
        const html = renderStepperRail(catalogue, row, surface);
        assert.ok(!/exp-step-home|href="#\/"/.test(html), `${row.id} on ${surface} has no duplicate Home link`);
      }
    }
  });

  it('stepper rail keeps Prev as aria-disabled text and Next to 02 on experience 01', () => {
    const html = renderStepperRail(catalogue, catalogue[0], 'explore');
    assert.match(html, /<span class="chip exp-step-btn is-disabled" aria-disabled="true">← Prev<\/span>/);
    assert.match(html, new RegExp(`<a [^>]*href="#/${catalogue[1].slug}/explore"[^>]*>02 Next →</a>`));
  });

  it('stepper rail keeps Prev and Next on the report surface for a middle experience, with no Home link', () => {
    const html = renderStepperRail(catalogue, catalogue[9], 'report');
    assert.match(html, new RegExp(`<a [^>]*href="#/${catalogue[8].slug}/report"[^>]*>← 09 Prev</a>`));
    assert.match(html, new RegExp(`<a [^>]*href="#/${catalogue[10].slug}/report"[^>]*>11 Next →</a>`));
    assert.ok(!/href="#\/"/.test(html), 'no Home link in the rail');
  });

  for (const surface of ['explore', 'board']) {
    it(`stepper rail wraps experience 22 to 01 Start on ${surface} and never shows a disabled Next`, () => {
      const html = renderStepperRail(catalogue, catalogue[21], surface);
      const wrap = /<a [^>]*>01 Start →<\/a>/.exec(html)?.[0] ?? '';
      assert.ok(wrap, 'a "01 Start →" link ends the sequence on 22');
      assert.match(wrap, /exp-step-wrap/);
      assert.match(wrap, new RegExp(`href="#/${catalogue[0].slug}/${surface}"`));
      assert.ok(!/aria-disabled="true"[^>]*>Next →/.test(html), 'Next is never disabled on 22');
      assert.match(html, new RegExp(`<a [^>]*href="#/${catalogue[20].slug}/${surface}"[^>]*>← 21 Prev</a>`));
    });
  }

  it('Guide drops the duplicate .gd-surfaces row and keeps Connections and Return to Explore', () => {
    assert.doesNotMatch(text.app, /class="gd-surfaces/);
    assert.match(guideSrc(), /data-connections/);
    assert.match(guideSrc(), /Return to Explore/);
  });

  it('Home filter drawer is closed by default in the template', () => {
    assert.match(homeSrc(), /<details class="home-filter-drawer"/);
    assert.doesNotMatch(homeSrc(), /<details class="home-filter-drawer"\s+open>/);
  });

  it('Home filter summary carries data-home-filter-summary and a Filter (n) label', () => {
    assert.match(homeSrc(), /data-home-filter-summary/);
    assert.match(text.app, /Filter \(\$\{/);
  });

  it('Home telemetry bar sits inside the filter drawer body, above #cards and below the drawer opening', () => {
    const src = homeSrc();
    const drawer = src.indexOf('class="home-filter-drawer"');
    const body = src.indexOf('class="home-filter-body"');
    const bar = src.indexOf('class="os-telemetry-bar"');
    const applied = src.indexOf('id="applied"');
    const cards = src.indexOf('id="cards"');
    assert.ok(drawer >= 0 && body > drawer, 'home-filter-body sits inside the drawer');
    assert.ok(bar > body, 'os-telemetry-bar follows the drawer body opening');
    assert.ok(bar < applied, 'os-telemetry-bar closes before the applied chips');
    assert.ok(cards > applied, '#cards follows the drawer');
  });

  it('keeps the six D74d telemetry phrases inside the telemetry bar', () => {
    const src = homeSrc();
    const from = src.indexOf('class="os-telemetry-bar"');
    const barSrc = src.slice(from, src.indexOf('</div>', from));
    for (const phrase of TELEMETRY) {
      assert.ok(barSrc.includes(phrase), `telemetry bar keeps "${phrase}"`);
    }
  });
});

  for (const id of ALL_IDS) {
    it(`${id} wraps stage and companion in a companion split with a marked companion column (B2)`, async () => {
      await withMounted(id, (host) => {
        const split = host.querySelector('[data-tw-split="companion"]');
        assert.ok(split, `${id} misses [data-tw-split="companion"]`);
        assert.ok(split.querySelector('[data-tw-companion="true"]'), `${id} companion column is not inside the split`);
      });
    });
  }

  it('gallery.css lays companion splits side by side at >= 1280px and keeps stage-first order below 640px (B2)', () => {
    const css = read('src/gallery.css');
    const wide = mediaBlocks(css, /@media \((?:width >= 1280px|min-width: 1280px)\)/).join('\n');
    assert.ok(wide.length > 0, 'gallery.css has no @media (width >= 1280px) block');
    assert.match(wide, /\[data-tw-split="companion"\][^{}]*\{[^{}]*grid-template-columns/, 'companion split lacks grid columns at >= 1280px');
    assert.match(wide, /\.tw-workspace\s*\{[^{}]*display:\s*contents/, '.tw-workspace lacks display: contents at >= 1280px');
    assert.match(wide, /\.bt-workspace\s*\{[^{}]*grid-template-columns/, '.bt-workspace lacks a 2-column grid at >= 1280px');
    const narrow = mediaBlocks(css, /@media \(width < 640px\)/).join('\n');
    assert.match(narrow, /\.tw-workspace\s*\{[^{}]*order:\s*-1/, '.tw-workspace lost order: -1 below 640px');
  });

  const DASHBOARD_SET = new Set(['01', '02', '06', '07', '10', '11', '12', '13', '15', '19', '21']);
  for (const id of ALL_IDS) {
    it(`${id} wraps scenario comparison (and 3D camera where spatial) in a closed disclosure (B3/D92)`, async () => {
      await withMounted(id, (host) => {
        const disclosure = host.querySelector('details[data-tw-compare-camera="true"]');
        assert.ok(disclosure, `${id} misses details[data-tw-compare-camera="true"]`);
        assert.equal(isOpen(disclosure), false, `${id} disclosure must be closed by default`);
        if (DASHBOARD_SET.has(id)) {
          assert.match(disclosure.querySelector('summary')?.textContent ?? '', /Compare scenarios/, `${id} summary text`);
          assert.equal(disclosure.querySelector(CAMERA_BAR), null, `${id} UI dashboard must omit 3D camera toolbar`);
        } else {
          assert.match(disclosure.querySelector('summary')?.textContent ?? '', /Compare & camera/, `${id} summary text`);
          assert.ok(disclosure.querySelector(CAMERA_BAR), `${id} camera toolbar is not inside Compare & camera`);
        }
        if (host.querySelector('.tw-root')) {
          assert.ok(disclosure.querySelector('[data-pin-baseline]'), `${id} pin-baseline is not inside disclosure`);
          assert.ok(disclosure.querySelector('.tw-slot-group'), `${id} slot group is not inside disclosure`);
        }
      });
    });
  }

  it('04 keeps all 24 work-unit buttons in the DOM inside a closed onto drawer (B3)', async () => {
    await withMounted('04', (host) => {
      const units = host.querySelectorAll('[data-work-unit]');
      assert.equal(units.length, 24, '04 work-unit button count');
      for (const unit of units) {
        assert.equal(unit.tagName, 'BUTTON', '04 work unit is a button');
        const drawer = ancestorsOf(unit).find((node) => node.tagName === 'DETAILS'
          && (node.getAttribute('data-pl-onto-drawer') === 'true' || node.classList.contains('pl-onto-drawer')));
        assert.ok(drawer, '04 work unit is not inside the onto drawer <details>');
        assert.equal(isOpen(drawer), false, '04 onto drawer must be closed by default');
      }
    });
  });

  for (const id of ALL_IDS) {
    it(`${id} shows between 4 and 32 primary visible controls (B3)`, async () => {
      await withMounted(id, (host) => {
        const visible = host.querySelectorAll(CONTROL_SELECTOR).filter(isPrimaryVisible).length;
        assert.ok(visible <= 32, `${id} shows ${visible} primary visible controls; the ceiling is 32`);
        assert.ok(visible >= 4, `${id} shows ${visible} primary visible controls; expected at least 4`);
      });
    });
  }
});

// D89d: Board domain KPIs, plain practitioner copy on Home and Guide, and visual-gate fold selectors.
// Contract: docs/DESIGN.md D89d and docs/PLAN.md D89d. Board checks mount the real mountBoard through
// the DOM shim with the real localIndustry model. Home and Guide are not exported, so their checks
// read src/app.mjs text; scripts/visual-gate.mjs is a script, so it is read as text too.
// Middle dots are written as \u00b7 so the file encoding cannot change the expected strings.
const { mountBoard } = await import('../src/industry.mjs');

describe('D89d — Board domain KPIs, plain practitioner copy, Guide drawer & visual gate', () => {
  const ALL_IDS = Array.from({ length: 22 }, (_, i) => String(i + 1).padStart(2, '0'));
  const JARGON = /Power BI PBIR|PBIR v4|PBIR Visuals|Layout Canvas|\bDirect Lake\b|\bevidence rows\b|\bDecision records\b/i;
  const KPI_PARTS = ['.ip-board-kpi-label', '.ip-board-kpi-val', '.ip-board-kpi-sub'];
  const visualsFor = (id) => (id === '01' ? 16 : 15);

  // Lazy slice: a missing marker fails one test instead of crashing the whole file at load.
  const sliceBetween = (src, start, end) => {
    const from = src.indexOf(start);
    const to = src.indexOf(end, from + start.length);
    assert.ok(from >= 0 && to > from, `markers "${start}" and "${end}" must bracket one block`);
    return src.slice(from, to);
  };
  const homeSrc = () => sliceBetween(text.app, 'function home()', 'function guide(entry)');
  const guideSrc = () => sliceBetween(text.app, 'function guide(entry)', 'const disposeBriefing');
  const wait = () => new Promise((resolve) => setTimeout(resolve, 5));

  // Mounts the real Board for one experience; the check may be async (slicer changes re-render).
  async function withBoard(id, check) {
    await withDom({}, async (doc) => {
      const host = doc.createElement('section');
      doc.body.append(host);
      await mountBoard(host, entry(id), industryData.localIndustry(id));
      await wait();
      await check(host);
    });
  }

  const assertKpiCardsClean = (host, id) => {
    const strip = host.querySelector('.ip-board-kpis');
    assert.ok(strip, `${id} misses .ip-board-kpis`);
    const cards = strip.querySelectorAll('.ip-board-kpi');
    assert.equal(cards.length, 4, `${id} must show exactly four .ip-board-kpi cards`);
    for (const card of cards) {
      assert.doesNotMatch(card.textContent, JARGON, `${id} KPI card carries engineering jargon: "${card.textContent}"`);
    }
  };

  for (const id of ALL_IDS) {
    it(`${id} Board mounts exactly four .ip-board-kpi cards inside .ip-board-kpis`, async () => {
      await withBoard(id, (host) => {
        const strip = host.querySelector('.ip-board-kpis');
        assert.ok(strip, `${id} misses .ip-board-kpis`);
        assert.equal(strip.querySelectorAll('.ip-board-kpi').length, 4, `${id} KPI card count`);
      });
    });

    it(`${id} Board KPI cards contain no PBIR, Direct Lake, evidence-row or Decision-record jargon`, async () => {
      await withBoard(id, (host) => assertKpiCardsClean(host, id));
    });

    it(`${id} Board KPI cards each have a non-empty label, value and subtext`, async () => {
      await withBoard(id, (host) => {
        const cards = host.querySelector('.ip-board-kpis')?.querySelectorAll('.ip-board-kpi') ?? [];
        assert.equal(cards.length, 4, `${id} KPI card count`);
        for (const card of cards) {
          for (const part of KPI_PARTS) {
            const value = card.querySelector(part)?.textContent.trim() ?? '';
            assert.ok(value.length > 0, `${id} KPI card ${part} is empty`);
          }
        }
      });
    });

    it(`${id} Board report slicer change keeps .ip-board-kpis free of jargon`, async () => {
      await withBoard(id, async (host) => {
        const slicer = host.querySelector('[data-board-slicer="report"]');
        assert.ok(slicer, `${id} misses [data-board-slicer="report"]`);
        if (slicer.children.length > 1) {
          slicer.value = slicer.children[1].getAttribute('value');
          slicer.dispatchEvent(new FakeEvent('change'));
          await wait();
        }
        assertKpiCardsClean(host, id);
      });
    });

    it(`${id} Board export note keeps the "3 pages \u00b7 ${visualsFor(id)} visuals" pack count`, async () => {
      await withBoard(id, (host) => {
        const note = host.querySelector('p.ip-board-export-note[data-board-export-note="true"]');
        assert.ok(note, `${id} misses p.ip-board-export-note[data-board-export-note="true"]`);
        assert.ok(
          note.textContent.includes(`3 pages \u00b7 ${visualsFor(id)} visuals`),
          `${id} export note must read "3 pages \u00b7 ${visualsFor(id)} visuals"; got "${note.textContent}"`,
        );
      });
    });

    it(`${id} Board hero subtitle does not advertise the 3-Page PBIR Pack`, async () => {
      await withBoard(id, (host) => {
        const hero = host.querySelector('.ip-view');
        assert.ok(hero, `${id} misses .ip-view`);
        assert.doesNotMatch(hero.textContent, /PBIR/i, `${id} hero subtitle: "${hero.textContent}"`);
      });
    });
  }

  it('Home .os-sub omits "Direct Lake" and "Spatial twins"', () => {
    const match = homeSrc().match(/<p class="os-sub">([^<]*)<\/p>/);
    assert.ok(match, 'home() must render <p class="os-sub">');
    assert.doesNotMatch(match[1], /Direct Lake|Spatial twins/i);
  });

  it('modalityBadges emits no raw EVENTSTREAM, FABRIC SQL, DIRECT LAKE or ONTOLOGY tags on Home cards', () => {
    assert.doesNotMatch(text.app, /badges\.push\(['"](?:EVENTSTREAM|FABRIC SQL|DIRECT LAKE|ONTOLOGY)['"]\)/);
  });

  it('Guide wraps the technical architecture in a closed gd-arch-drawer', () => {
    assert.match(guideSrc(), /<details class="gd-arch-drawer" data-gd-arch-drawer="true">/);
  });

  it('Guide keeps Decision, Try it, Example questions and the playground slot outside the drawer', () => {
    const src = guideSrc();
    assert.match(src, /<details class="gd-arch-drawer"/, 'gd-arch-drawer must exist before the open area is checked');
    const open = src.replace(/<details class="gd-arch-drawer"[\s\S]*?<\/details>/, '');
    for (const marker of ['<h2>Decision</h2>', '<h2>Try it</h2>', 'class="gd-questions"', 'data-guide-playground-slot']) {
      assert.ok(open.includes(marker), `Guide open area must keep ${marker} outside the drawer`);
    }
  });

  it('Guide moves the pipeline, art, lineage copy, Agent MCP and connections inside the drawer', () => {
    const src = guideSrc();
    assert.match(src, /<details class="gd-arch-drawer"/, 'gd-arch-drawer must exist before the open area is checked');
    const open = src.replace(/<details class="gd-arch-drawer"[\s\S]*?<\/details>/, '');
    for (const marker of ['guidePipelineSvg', 'art(entry)', 'Seed creates repeatable', 'Agent MCP', 'data-connections']) {
      assert.equal(open.includes(marker), false, `Guide open area must not contain ${marker}`);
    }
  });

  it('visual-gate primary fold check includes the four live 3D stage selectors', () => {
    const match = read('scripts/visual-gate.mjs').match(/const primary = document\.querySelector\('([^']*)'\)/);
    assert.ok(match, 'scripts/visual-gate.mjs must define const primary = document.querySelector(...)');
    const selectors = match[1].split(',').map((sel) => sel.trim());
    for (const stage of ['.tw-stage-viewport', '.pl-stage', '.cf-stage-card', '.bt-stage']) {
      assert.ok(selectors.includes(stage), `visual-gate primary fold check must include ${stage}`);
    }
  });
});


