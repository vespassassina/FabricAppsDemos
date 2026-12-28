import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { art } from '../src/art.mjs';
import { catalogue } from '../src/catalogue.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { controlsFor, pages } from '../src/industry-pages.mjs';
import { columns, decodeRows, schemas } from '../src/lake-schema.mjs';
import samples from '../src/sample-data.mjs';
import { scenario } from '../src/scenarios.mjs';
import { describeConnections, guidePipelineSvg, missionLenses, pageNames, validateCatalogueRegistry } from '../src/shell.mjs';
import { relationships } from '../src/studio.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import {
  computeApparentMva,
  computeHaynesMktC,
  computePooledHistogramP99,
  computeUsableBessMwh,
  evaluateGridWindow,
  evaluateLotEligibility,
  evaluateSliceWindow,
} from '../src/v11-data.mjs';

const rootUrl = new URL('../', import.meta.url);
const readText = rel => readFileSync(new URL(rel, rootUrl), 'utf8');

function recordsFor(id) {
  const sample = samples[id];
  if (!sample) return [];
  return sample.rows.map(row => Object.fromEntries(sample.fields.map((f, i) => [f.name, row[i]])));
}

test('D68.1 (16 Grid): apparent MVA vector load, FCR usable MWh floor, silent RTU Unknown, and curtailment attribution', () => {
  // 16 MW active + 12 MVAr reactive = 20.0 MVA (100% of 20 MVA rating, whereas active-only falsely reads 80%).
  const mva = computeApparentMva(16, 12);
  assert.equal(mva, 20);

  // 5.0 MWh BESS at 62% SOE, 20% FCR floor, 12% hardware SOC floor, 0.92 efficiency -> 1.38 MWh usable.
  const usable = computeUsableBessMwh({
    soePct: 62,
    capacityMwh: 5.0,
    fcrFloorPct: 20,
    minHardwareSocPct: 12,
    dischargeEfficiency: 0.92,
  });
  assert.ok(Math.abs(usable - 1.38) < 1e-6, `Expected 1.38 MWh usable, got ${usable}`);

  // Window evaluation separates silent RTU (Unknown, never 0 MVA) and active curtailment order from inverter fault.
  const evaluated = evaluateGridWindow({
    feeders: [
      { id: 'FDR-04', name: 'North Industrial', ratedMva: 20, activeMw: 16, reactiveMvar: 12, rtuState: 'live', curtailmentMw: 0 },
      { id: 'FDR-02', name: 'Solar Park West', ratedMva: 18, activeMw: 7.5, reactiveMvar: 2.0, rtuState: 'live', curtailmentMw: 3.0, curtailmentOrderId: 'ORD-19' },
      { id: 'FDR-06', name: 'East Harbor', ratedMva: 15, activeMw: null, reactiveMvar: null, rtuState: 'silent', curtailmentMw: 0 },
    ],
    bess: [
      { id: 'BESS-A', capacityMwh: 5.0, soePct: 62, fcrFloorPct: 20, minHardwareSocPct: 12, dischargeEfficiency: 0.92, maxMw: 2.5 },
    ],
  });

  const fdr04 = evaluated.feeders.find(f => f.id === 'FDR-04');
  const fdr02 = evaluated.feeders.find(f => f.id === 'FDR-02');
  const fdr06 = evaluated.feeders.find(f => f.id === 'FDR-06');

  assert.equal(fdr04?.apparentMva, 20);
  assert.equal(fdr04?.loadingPct, 100);
  assert.equal(fdr04?.state, 'Thermal overload');

  assert.equal(fdr02?.curtailedMw, 3.0);
  assert.equal(fdr02?.unexplainedLossMw, 0);
  assert.match(fdr02?.attribution ?? '', /ORD-19/);

  assert.equal(fdr06?.apparentMva, null);
  assert.equal(fdr06?.loadingPct, null);
  assert.equal(fdr06?.state, 'Unknown');
});

test('D68.2 (17 Pharma): Kelvin Haynes MKT, cross-leg cumulative TOR, freeze floor breach, and expired logger quarantine', () => {
  // 23 readings at 4.0 C + 1 reading at 24.0 C -> arithmetic mean 4.83 C, Haynes MKT = 6.78 C.
  const samples24 = [...Array.from({ length: 23 }, () => 4.0), 24.0];
  const arith = samples24.reduce((a, b) => a + b, 0) / samples24.length;
  const mkt = computeHaynesMktC(samples24);
  assert.ok(Math.abs(arith - 4.8333) < 0.01);
  assert.ok(Math.abs(mkt - 6.78) < 0.03, `Expected Haynes MKT ~6.78 C, got ${mkt}`);

  const protocol = { minAllowedC: 2.0, maxAllowedC: 8.0, mktLimitC: 8.0, maxCumulativeTorHours: 24.0, freezeFloorC: 0.5, activationEnergyJPerMol: 83144 };

  // LOT-B204: two legs (14.0 h + 11.0 h above 8 C = 25.0 h > 24.0 h cap) -> Breach even if MKT <= 8.0 C.
  const b204 = evaluateLotEligibility({
    lotId: 'LOT-B204',
    protocol,
    legs: [
      { legId: 'LEG-1', intervalHours: 1, tempsC: [...Array(22).fill(5.0), ...Array(14).fill(11.0)], certValid: true, gapHours: 0 },
      { legId: 'LEG-2', intervalHours: 1, tempsC: [...Array(49).fill(5.0), ...Array(11).fill(10.5)], certValid: true, gapHours: 0 },
    ],
  });
  assert.equal(b204.torHours, 25);
  assert.equal(b204.state, 'Breach');
  assert.match(b204.reason, /TOR|time out of refrigeration/i);

  // LOT-B206: -0.4 C ice-pack contact breaches 0.5 C freeze floor even though MKT ~4.46 C <= 8.0 C.
  const b206 = evaluateLotEligibility({
    lotId: 'LOT-B206',
    protocol,
    legs: [
      { legId: 'LEG-1', intervalHours: 0.5, tempsC: [...Array(46).fill(4.6), -0.4, 0.2], certValid: true, gapHours: 0 },
    ],
  });
  assert.ok(b206.mktC < 8.0, `Expected MKT < 8.0 C on LOT-B206, got ${b206.mktC}`);
  assert.equal(b206.state, 'Breach');
  assert.match(b206.reason, /freeze/i);

  // LOT-B205: expired NIST certificate + unmonitored gap -> Unknown (Quarantined), never Eligible or Breach.
  const b205 = evaluateLotEligibility({
    lotId: 'LOT-B205',
    protocol,
    legs: [
      { legId: 'LEG-1', intervalHours: 1, tempsC: Array(24).fill(4.8), certValid: false, gapHours: 2.0 },
    ],
  });
  assert.equal(b205.state, 'Unknown (Quarantined)');

  // LOT-B201: clean 2-8 C chain with valid NIST certificates -> Eligible.
  const b201 = evaluateLotEligibility({
    lotId: 'LOT-B201',
    protocol,
    legs: [
      { legId: 'LEG-1', intervalHours: 1, tempsC: Array(48).fill(4.8), certValid: true, gapHours: 0 },
    ],
  });
  assert.equal(b201.state, 'Eligible');
});

test('D68.3 (18 Telecom): pooled histogram p99, shared fiber contention isolation, maintenance exclusion, and silent gNodeB Unknown', () => {
  // Pooled histogram nearest-rank p99 catches tail spike masked by naive sector-average p99.
  const binsA = [{ upperMs: 4, count: 495 }, { upperMs: 8, count: 5 }, { upperMs: 16, count: 0 }];
  const binsB = [{ upperMs: 4, count: 405 }, { upperMs: 8, count: 15 }, { upperMs: 16, count: 80 }];
  const pooledP99 = computePooledHistogramP99([binsA, binsB]);
  assert.equal(pooledP99, 16, `Expected pooled nearest-rank p99 in 16 ms bin, got ${pooledP99}`);
  assert.equal(computePooledHistogramP99([[{ upperMs: 4, count: 45 }]]), null, 'Below 100 packets must withhold p99');

  const evaluated = evaluateSliceWindow({
    slaP99Ms: 10.0,
    sectors: [
      {
        id: 'SEC-HA', name: 'Harbor-Alpha', spanId: 'Span-N2', sinrDb: 19.4, prbPct: 62, telemetryState: 'live',
        maintenanceId: null, breachMinutes: 15,
        bins: [{ upperMs: 4, count: 320 }, { upperMs: 8, count: 140 }, { upperMs: 16, count: 40 }],
      },
      {
        id: 'SEC-HB', name: 'Harbor-Beta', spanId: 'Span-N2', sinrDb: 18.8, prbPct: 58, telemetryState: 'live',
        maintenanceId: null, breachMinutes: 15,
        bins: [{ upperMs: 4, count: 330 }, { upperMs: 8, count: 135 }, { upperMs: 16, count: 35 }],
      },
      {
        id: 'SEC-MA', name: 'Midtown-Alpha', spanId: 'Span-M1', sinrDb: 4.2, prbPct: 89, telemetryState: 'live',
        maintenanceId: null, breachMinutes: 15,
        bins: [{ upperMs: 4, count: 290 }, { upperMs: 8, count: 160 }, { upperMs: 18, count: 50 }],
      },
      {
        id: 'SEC-EA', name: 'East-Port', spanId: 'Span-E4', sinrDb: 17.5, prbPct: 54, telemetryState: 'live',
        maintenanceId: 'MW-409', breachMinutes: 15,
        bins: [{ upperMs: 4, count: 300 }, { upperMs: 8, count: 150 }, { upperMs: 14, count: 50 }],
      },
      {
        id: 'GNB-09', name: 'Docklands-09', spanId: 'Span-N2', sinrDb: null, prbPct: null, telemetryState: 'silent',
        maintenanceId: null, breachMinutes: 0, bins: [],
      },
    ],
    spans: [
      { id: 'Span-N2', utilPct: 96, queueDelayMs: 9.2 },
      { id: 'Span-M1', utilPct: 41, queueDelayMs: 0.8 },
      { id: 'Span-E4', utilPct: 52, queueDelayMs: 1.1 },
    ],
  });

  const ha = evaluated.sectors.find(s => s.id === 'SEC-HA');
  const ma = evaluated.sectors.find(s => s.id === 'SEC-MA');
  const ea = evaluated.sectors.find(s => s.id === 'SEC-EA');
  const gnb09 = evaluated.sectors.find(s => s.id === 'GNB-09');

  assert.match(ha?.faultDomain ?? '', /Span-N2|Transport/i);
  assert.match(ma?.faultDomain ?? '', /RF|Radio/i);
  assert.equal(ea?.billableBreachMinutes, 0, 'Maintenance window MW-409 must exclude billable SLA breach minutes');
  assert.ok((ea?.p99Ms ?? 0) > 10, 'Observed p99 during maintenance remains visible');
  assert.equal(gnb09?.p99Ms, null);
  assert.equal(gnb09?.state, 'Unknown');
});

test('D68.4: 22-experience catalogue, briefs, palettes, bookplates, schemas, scenarios, twins, and workbenches', async () => {
  assert.equal(validateCatalogueRegistry(catalogue), 22);
  assert.deepEqual(catalogue.slice(15, 18).map(e => [e.id, e.slug, e.industry, Boolean(e.stream), e.ontology]), [
    ['16', 'grid', 'Energy and utilities', true, true],
    ['17', 'pharma', 'Life sciences', false, true],
    ['18', 'telecom', 'Telecoms', true, true],
  ]);

  const lensCounts = Object.fromEntries(missionLenses.map(l => [l.id, catalogue.filter(l.match).length]));
  assert.deepEqual(lensCounts, { all: 22, streams: 7, ontology: 14, commercial: 6, critical: 9, rehearsal: 2 });

  for (const [id, slug] of [['16', 'grid'], ['17', 'pharma'], ['18', 'telecom']]) {
    const briefPath = `docs/experiences/${id}-${slug}.md`;
    assert.ok(existsSync(new URL(briefPath, rootUrl)), `Missing promoted brief ${briefPath}`);
    assert.ok(!readText(briefPath).includes('\u2014'), `Em dash found in ${briefPath}`);
    assert.ok(existsSync(new URL(`src/photos/${id}.webp`, rootUrl)), `Missing WebP cover for ${id}`);

    const entry = catalogue.find(e => e.id === id);
    assert.equal(pageNames[id]?.length, 2);
    assert.match(guidePipelineSvg(entry), /<svg/);
    const conn = describeConnections(
      entry,
      'ws-test',
      { model: `m-${id}`, agent: `a-${id}`, mcp: `https://mcp/${id}`, ontology: `o-${id}`, ontologyMcp: `https://mcp/o-${id}` },
      { lakeOn: true },
    );
    assert.match(conn.ontologyMcp, /V2 Ontology MCP active/, `Ontology experience ${id} must expose Ontology MCP channel`);

    const thumbSvg = art(entry, { mode: 'thumb' });
    const fullSvg = art(entry, { mode: 'full' });
    assert.match(thumbSvg, /class="datum"/);
    assert.match(fullSvg, /class="callout"/);

    // Lake schema + sample decode + Studio scenario + Ontology relationships
    assert.ok(schemas[id], `Missing lake schema for ${id}`);
    const fields = ['Ordinal', ...columns(id).map(c => c.name)];
    const table = {
      columns: fields.map(name => ({ name: `${schemas[id][0]}[${name}]` })),
      rows: samples[id].rows.map((r, idx) => [idx, ...r]),
    };
    const decoded = decodeRows(id, table);
    assert.equal(decoded.length, schemas[id][2]);

    const [calc, ...controls] = scenario(id, recordsFor(id));
    assert.ok(controls.length >= 2);
    const out = calc(controls.map(c => c.initial));
    assert.ok(out.rows.length >= 3);

    const rels = relationships(id, recordsFor(id));
    assert.ok(rels.length >= 2);

    // Report and Detail industry workbenches
    const model = await localIndustry(id);
    for (const view of ['report', 'detail']) {
      const defs = controlsFor(id, view, model);
      const res = await pages[id][view].run(model, defs.map(d => d.options[0]));
      assert.ok(res.finding.length > 20);
      assert.ok(res.rows.length >= 3);
      assert.match(res.svg, /<svg/);
    }
  }

  // Mount 3D CAD twins 16, 17, 18 with pure Node built-ins fake DOM and verify shader modes, levers, and clean disposal.
  class FakeClassList {
    constructor(owner) { this._owner = owner; this._set = new Set(); }
    _syncFromString(str) { this._set = new Set(String(str || '').split(/\s+/).filter(Boolean)); }
    _syncToOwner() { this._owner._className = [...this._set].join(' '); }
    add(...names) { for (const n of names) if (n) this._set.add(n); this._syncToOwner(); }
    remove(...names) { for (const n of names) this._set.delete(n); this._syncToOwner(); }
    toggle(name, force) {
      const on = force === undefined ? !this._set.has(name) : Boolean(force);
      if (on) this._set.add(name); else this._set.delete(name);
      this._syncToOwner();
      return on;
    }
    contains(name) { return this._set.has(name); }
  }
  class FakeNode {
    constructor(tagName, ns = null) {
      this.tagName = String(tagName).toUpperCase();
      this.namespaceURI = ns;
      this.childNodes = [];
      this.parentNode = null;
      this.attributes = {};
      this.dataset = {};
      this.style = { setProperty(k, v) { this[k] = v; } };
      this._listeners = {};
      this._text = '';
      this._className = '';
      this.classList = new FakeClassList(this);
    }
    get className() { return this._className; }
    set className(v) { this._className = String(v || ''); this.classList._syncFromString(this._className); }
    get isConnected() { let cur = this; while (cur.parentNode) cur = cur.parentNode; return cur === body; }
    get textContent() { return this._text + this.childNodes.map(c => c.textContent).join(''); }
    set textContent(v) { this.childNodes = []; this._text = String(v ?? ''); }
    setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'class') this.className = String(v); }
    getAttribute(k) { return this.attributes[k] ?? null; }
    appendChild(child) {
      if (child.parentNode) {
        const idx = child.parentNode.childNodes.indexOf(child);
        if (idx >= 0) child.parentNode.childNodes.splice(idx, 1);
      }
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    append(...items) {
      for (const item of items) {
        this.appendChild(typeof item === 'string' ? Object.assign(new FakeNode('#text'), { _text: item }) : item);
      }
    }
    replaceChildren(...items) { this.childNodes = []; this._text = ''; this.append(...items); }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.childNodes.indexOf(this);
      if (idx >= 0) this.parentNode.childNodes.splice(idx, 1);
      this.parentNode = null;
    }
    addEventListener(type, fn) { (this._listeners[type] ??= []).push(fn); }
    removeEventListener(type, fn) {
      const arr = this._listeners[type];
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    }
    findAll(pred, out = []) {
      if (pred(this)) out.push(this);
      for (const c of this.childNodes) if (c.findAll) c.findAll(pred, out);
      return out;
    }
  }

  const body = new FakeNode('body');
  const prev = { document: globalThis.document, window: globalThis.window };
  globalThis.document = {
    documentElement: new FakeNode('html'),
    createElement: tag => new FakeNode(tag),
    createElementNS: (ns, tag) => new FakeNode(tag, ns),
  };
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  try {
    for (const id of ['16', '17', '18']) {
      const host = new FakeNode('div');
      body.appendChild(host);
      const dispose = mountSystemTwin(host, id, recordsFor(id));
      assert.ok(host.findAll(n => n.tagName === 'SVG' && n.classList.contains('tw-svg')).length === 1, `Twin ${id} must render svg.tw-svg`);
      assert.equal(host.findAll(n => n.attributes['data-shader-mode']).length, 3, `Twin ${id} must expose 3 shader buttons`);
      assert.ok(host.findAll(n => n.attributes['data-mode-id']).length >= 2, `Twin ${id} must expose counterfactual mode buttons`);
      assert.equal(host.findAll(n => n.attributes['data-stress-slider'] === 'true').length, 1, `Twin ${id} must expose counterfactual stress slider`);
      dispose();
    }
  } finally {
    globalThis.window = prev.window;
    globalThis.document = prev.document;
  }
});
