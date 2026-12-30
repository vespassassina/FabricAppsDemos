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
  AVIATION_SEED,
  buildBordereau,
  computeTurnCpm,
  evaluateHoldover,
  evaluateStandFit,
  evaluateTower,
  holdoverFloorMin,
  isSilentAsset,
  turnTobtState,
} from '../src/v12-data.mjs';

const rootUrl = new URL('../', import.meta.url);
const readText = rel => readFileSync(new URL(rel, rootUrl), 'utf8');
const hhmm = iso => iso.slice(11, 16);
const J = v => JSON.stringify(v);

function recordsFor(id) {
  const sample = samples[id];
  if (!sample) return [];
  return sample.rows.map(row => Object.fromEntries(sample.fields.map((f, i) => [f.name, row[i]])));
}

test('D71.1 (19 Reinsurance): half-open hours clause, inuring before tower, aggregate limit and reinstatement premium', () => {
  const t168 = evaluateTower({ clauseH: 168 });
  assert.deepEqual(t168.occurrences.map(o => o.gulEurM), [420, 120], '+171 h falls outside the 168 h window');
  assert.deepEqual(t168.occurrences.map(o => o.netSubjectEurM), [294, 84]);
  assert.deepEqual(t168.occurrences[0].ceded, [50, 100, 94, 0]);
  assert.deepEqual(t168.occurrences[1].ceded, [34, 0, 0, 0]);
  assert.equal(t168.totalCededEurM, 278);
  assert.equal(t168.reinstatementPremEurM, 16.76);
  assert.equal(t168.netBenefitEurM, 261.24);
  const prem = Object.fromEntries(t168.layers.map(l => [l.id, l.reinstatementPremEurM]));
  assert.deepEqual(prem, { L1: 6, L2: 7, L3: 3.76, L4: 0 });

  const t72 = evaluateTower({ clauseH: 72 });
  assert.deepEqual(t72.occurrences.map(o => o.netSubjectEurM), [224, 70, 84]);
  const l1 = t72.layers.find(l => l.id === 'L1');
  assert.equal(l1.cededEurM, 100);
  assert.equal(l1.aggregateLeftEurM, 0);
  assert.equal(l1.uncoveredEurM, 4);
  assert.equal(l1.status, 'Exhausted');
  assert.equal(t72.totalCededEurM, 224);
  assert.equal(t72.reinstatementPremEurM, 13.96);
  assert.equal(t72.netBenefitEurM, 210.04);

  // Half-open boundary: a notice exactly 168 h after the window start opens a new occurrence.
  const edge = evaluateTower({
    clauseH: 168,
    notices: [
      { noticeId: 'N1', lossUtc: '2026-01-14T06:00:00Z', zoneId: 'CZ-01', gulEurM: 100, modelStatus: 'modelled' },
      { noticeId: 'N2', lossUtc: '2026-01-21T05:59:00Z', zoneId: 'CZ-01', gulEurM: 10, modelStatus: 'modelled' },
      { noticeId: 'N3', lossUtc: '2026-01-21T06:00:00Z', zoneId: 'CZ-01', gulEurM: 10, modelStatus: 'modelled' },
    ],
  });
  assert.deepEqual(edge.occurrences.map(o => o.gulEurM), [110, 10]);
});

test('D71.2 (19 Reinsurance): counterexamples, stress threshold, Unknown surge gate and zero PII', () => {
  const noClause = evaluateTower({ clauseH: 168, ignoreClause: true });
  assert.equal(noClause.occurrences.length, 1);
  assert.equal(noClause.occurrences[0].gulEurM, 540);
  assert.equal(noClause.layers.find(l => l.id === 'L4').cededEurM, 28, 'ignoring the 168 h clause wrongly cedes 28 to L4');

  const noInuring = evaluateTower({ clauseH: 168, skipInuring: true });
  assert.deepEqual(noInuring.occurrences[0].ceded, [50, 100, 150, 70], 'skipping QS-30 wrongly cedes 70 to L4');

  const s10 = evaluateTower({ clauseH: 168, stressPct: 10 });
  assert.equal(s10.layers.find(l => l.id === 'L4').cededEurM, 0);
  const s20 = evaluateTower({ clauseH: 168, stressPct: 20 });
  assert.equal(s20.occurrences[0].gulEurM, 504);
  assert.equal(s20.occurrences[0].netSubjectEurM, 352.8);
  assert.equal(s20.layers.find(l => l.id === 'L4').cededEurM, 2.8);

  const base = evaluateTower({ clauseH: 168 });
  const l4 = base.layers.find(l => l.id === 'L4');
  assert.equal(l4.status, 'Unknown', 'unmodelled CZ-03 surge must keep L4 Unknown, never 0 EUR m final');
  assert.equal(l4.headroomNetEurM, 56);
  assert.equal(l4.headroomGrossEurM, 80);
  assert.equal(base.occurrences[0].provisional, true);
  assert.equal(base.provisional, true);

  const bordereau = buildBordereau();
  assert.equal(bordereau.risks.length, 1200);
  assert.equal(bordereau.zones.length, 8);
  assert.equal(bordereau.unverified.count, 36);
  assert.equal(bordereau.unverified.sumInsuredEurM, 184);
  assert.deepEqual([...bordereau.unverified.zones].sort(), ['CZ-03', 'CZ-04']);
  assert.match(bordereau.risks[0].riskId, /^R-000001$/);
  const allowed = new Set(['riskId', 'zoneId', 'occupancy', 'sumInsuredBand', 'sumInsuredEurM', 'geocodeStatus']);
  for (const risk of bordereau.risks) for (const key of Object.keys(risk)) assert.ok(allowed.has(key), `Unexpected risk field ${key}`);
  assert.doesNotMatch(J(bordereau), /"(policyNo|policyNumber|name|address)"/);
});

test('D71.3 (20 Aviation): critical-path TOBT, slack, slot tolerance and per-task delay propagation', () => {
  const base = computeTurnCpm({});
  assert.equal(base.efDoorsCloseMin, 43);
  assert.equal(hhmm(base.tobtUtc), '05:53');
  assert.equal(hhmm(base.etotUtc), '06:05');
  assert.equal(base.ctotDeltaMin, 5);
  assert.equal(base.compliant, true);
  const slack = Object.fromEntries(Object.entries(base.tasks).map(([id, t]) => [id, t.slackMin]));
  assert.equal(slack.fuel, 0);
  assert.equal(slack.cabinClean, 6);
  assert.equal(slack.catering, 14);
  assert.equal(slack.loadBaggage, 9);
  assert.equal(slack.potableWater, 35);

  const catering = computeTurnCpm({ delays: { catering: 9 } });
  assert.equal(hhmm(catering.etotUtc), '06:05');
  assert.equal(catering.ctotDeltaMin, 5);

  const fuel = computeTurnCpm({ delays: { fuel: 6 } });
  assert.equal(hhmm(fuel.tobtUtc), '05:59');
  assert.equal(hhmm(fuel.etotUtc), '06:11');
  assert.equal(fuel.ctotDeltaMin, 11);
  assert.equal(fuel.compliant, false);

  assert.equal(computeTurnCpm({ delays: { cabinClean: 6 } }).efDoorsCloseMin, 43);
  assert.equal(computeTurnCpm({ delays: { cabinClean: 7 } }).efDoorsCloseMin, 44);

  // Mean of the two slips (7.5 min) predicts neither outcome.
  const both = computeTurnCpm({ delays: { catering: 9, fuel: 6 } });
  assert.equal(both.efDoorsCloseMin, 49);
});

test('D71.4 (20 Aviation): holdover half-open expiry, re-spray penalty and moderate snow', () => {
  assert.equal(holdoverFloorMin({ fluidType: 'IV', oatC: -3, precip: 'light-snow' }), 35);
  assert.equal(holdoverFloorMin({ fluidType: 'IV', oatC: -3, precip: 'moderate-snow' }), 20);
  assert.equal(holdoverFloorMin({ fluidType: 'I', oatC: -3, precip: 'light-snow' }), 9);

  const dep = {
    fluidType: 'IV', oatC: -3, precip: 'light-snow',
    finalStepStartUtc: '2026-12-16T06:30:00Z', ctotUtc: '2026-12-16T07:05:00Z', etotUtc: '2026-12-16T07:02:00Z',
  };
  const ok = evaluateHoldover({ ...dep, queueMin: 0 });
  assert.equal(ok.elapsedMin, 32);
  assert.equal(ok.expired, false);

  const edge = evaluateHoldover({ ...dep, queueMin: 3 });
  assert.equal(hhmm(edge.etotUtc), '07:05');
  assert.equal(edge.elapsedMin, 35);
  assert.equal(edge.expired, false, 'elapsed equal to the floor is still protected');

  const late = evaluateHoldover({ ...dep, queueMin: 4 });
  assert.equal(late.elapsedMin, 36);
  assert.equal(late.expired, true);
  assert.equal(late.resprayMin, 18);
  assert.equal(hhmm(late.etotUtc), '07:24');
  assert.equal(late.ctotDeltaMin, 19);
  assert.equal(late.slotLost, true);

  const snow = evaluateHoldover({ ...dep, precip: 'moderate-snow', queueMin: 0 });
  assert.equal(snow.floorMin, 20);
  assert.equal(snow.expired, true);
  assert.equal(hhmm(snow.expiresAtUtc), '06:50');
});

test('D71.5 (20 Aviation): stand fit, MARS halves, silent pulse and zero passenger or crew PII', () => {
  const wb = { typeId: 'WB-E', spanM: 64.8 };
  const fit = Object.fromEntries(evaluateStandFit({ aircraft: wb, fromUtc: '2026-12-16T07:40:00Z', toUtc: '2026-12-16T09:10:00Z' }).map(s => [s.standId, s]));
  assert.equal(fit['G-A04'].status, 'Rejected');
  assert.match(fit['G-A04'].reason, /36\.0/);
  assert.equal(fit['G-B06'].status, 'Rejected');
  assert.match(fit['G-B06'].reason, /G-B06R/);
  assert.equal(fit['G-B05'].status, 'Fits');
  assert.deepEqual(Object.values(fit).filter(s => s.status === 'Fits').map(s => s.standId), ['G-B05']);

  const nb = Object.fromEntries(evaluateStandFit({ aircraft: { typeId: 'NB-C', spanM: 35.8 }, fromUtc: '2026-12-16T07:40:00Z', toUtc: '2026-12-16T09:10:00Z' }).map(s => [s.standId, s]));
  assert.equal(nb['G-B02'].status, 'Unknown', 'silent stand sensor is never offered');
  assert.equal(nb['G-A01'].status, 'Fits');

  const now = '2026-12-16T05:30:00Z';
  assert.equal(isSilentAsset({ lastPulseUtc: '2026-12-16T05:28:30Z', nowUtc: now }), false, 'exactly 90 s stays live');
  assert.equal(isSilentAsset({ lastPulseUtc: '2026-12-16T05:28:29Z', nowUtc: now }), true);
  const fuelBowser = AVIATION_SEED.assets.find(a => a.assetId === 'GSE-FUEL-07');
  assert.equal(fuelBowser.silentSec, 142);
  assert.equal(isSilentAsset({ silentSec: fuelBowser.silentSec }), true);

  const t438 = AVIATION_SEED.turns.find(t => t.turnId === 'T-438');
  assert.equal(turnTobtState(t438, new Set(['GSE-FUEL-07'])).state, 'Unknown');
  assert.equal(turnTobtState(t438, new Set()).state, 'Known');

  assert.equal(AVIATION_SEED.stands.length, 12);
  assert.equal(AVIATION_SEED.turns.length, 18);
  assert.equal(AVIATION_SEED.assets.length, 14);
  assert.doesNotMatch(J(AVIATION_SEED), /pnr|passport|passenger|crewId|crewName/i);
});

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
  constructor(tagName, ns = null, body = null) {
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
  get isConnected() { let cur = this; while (cur.parentNode) cur = cur.parentNode; return cur.tagName === 'BODY'; }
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
    for (const item of items) this.appendChild(typeof item === 'string' ? Object.assign(new FakeNode('#text'), { _text: item }) : item);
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
  click() { for (const fn of [...(this._listeners.click ?? [])]) fn({ target: this, preventDefault() {} }); }
  findAll(pred, out = []) {
    if (pred(this)) out.push(this);
    for (const c of this.childNodes) if (c.findAll) c.findAll(pred, out);
    return out;
  }
}

test('D71.6: 22-experience catalogue, briefs, palettes, bookplates, schemas, scenarios and workbenches', async () => {
  assert.equal(validateCatalogueRegistry(catalogue), 22);
  assert.deepEqual(catalogue.slice(18, 20).map(e => [e.id, e.slug, e.title, e.industry, Boolean(e.stream), e.ontology]), [
    ['19', 'reinsurance', 'Catastrophe Reinsurance Tower', 'Insurance and specialty risk', false, true],
    ['20', 'aviation', 'Airport Gate Turnaround & De-Icing Twin', 'Aviation and ground operations', true, true],
  ]);
  assert.deepEqual(catalogue.slice(18, 20).map(e => e.persona), ['Chief Underwriting Officer', 'Hub turnaround coordinator']);

  const lensCounts = Object.fromEntries(missionLenses.map(l => [l.id, catalogue.filter(l.match).length]));
  assert.deepEqual(lensCounts, { all: 22, streams: 7, ontology: 14, commercial: 6, critical: 9, rehearsal: 2 });
  assert.deepEqual(pageNames['19'], ['Layer Erosion', 'Bordereau Audit']);
  assert.deepEqual(pageNames['20'], ['Slot Risk', 'Stand & HOT Audit']);

  const tokens = readText('src/tokens.css');
  assert.match(tokens, /\[data-id="19"\] \{ --canvas: #F4F1EC; --surface: #FFFFFF; --ink: #1C2430; --action: #7A1F38; --comparison: #8B4513; \}/);
  assert.match(tokens, /\[data-theme="dark"\] \[data-id="19"\] \{ --canvas: #12161D; --surface: #1C222C; --ink: #F3EEE7; --action: #FFA3B5; --comparison: #F0B27A; \}/);
  assert.match(tokens, /\[data-id="20"\] \{ --canvas: #EEF3F9; --surface: #FFFFFF; --ink: #0E1D33; --action: #123FA0; --comparison: #865100; \}/);
  assert.match(tokens, /\[data-theme="dark"\] \[data-id="20"\] \{ --canvas: #070F1E; --surface: #0F1B31; --ink: #EAF2FF; --action: #5CE1F4; --comparison: #FFC247; \}/);

  for (const [id, slug] of [['19', 'reinsurance'], ['20', 'aviation']]) {
    const briefPath = `docs/experiences/${id}-${slug}.md`;
    assert.ok(existsSync(new URL(briefPath, rootUrl)), `Missing brief ${briefPath}`);
    assert.ok(!readText(briefPath).includes('\u2014'), `Em dash found in ${briefPath}`);
    assert.ok(existsSync(new URL(`src/photos/${id}.webp`, rootUrl)), `Missing WebP cover for ${id}`);

    const entry = catalogue.find(e => e.id === id);
    assert.match(guidePipelineSvg(entry), /<svg/);
    const conn = describeConnections(
      entry,
      'ws-test',
      { model: `m-${id}`, agent: `a-${id}`, mcp: `https://mcp/${id}`, ontology: `o-${id}`, ontologyMcp: `https://mcp/o-${id}` },
      { lakeOn: true },
    );
    assert.match(conn.ontologyMcp, /V2 Ontology MCP active/);
    assert.match(art(entry, { mode: 'thumb' }), /class="datum"/);
    assert.match(art(entry, { mode: 'full' }), /class="callout"/);

    assert.ok(schemas[id], `Missing lake schema for ${id}`);
    const fields = ['Ordinal', ...columns(id).map(c => c.name)];
    const table = {
      columns: fields.map(name => ({ name: `${schemas[id][0]}[${name}]` })),
      rows: samples[id].rows.map((r, idx) => [idx, ...r]),
    };
    assert.equal(decodeRows(id, table).length, schemas[id][2]);

    const [calc, ...controls] = scenario(id, recordsFor(id));
    assert.ok(controls.length >= 2);
    assert.ok(calc(controls.map(c => c.initial)).rows.length >= 3);
    assert.ok(relationships(id, recordsFor(id)).length >= 2);

    const model = await localIndustry(id);
    for (const view of ['report', 'detail']) {
      const defs = controlsFor(id, view, model);
      const res = await pages[id][view].run(model, defs.map(d => d.options[0]));
      assert.ok(res.finding.length > 20);
      assert.ok(res.rows.length >= 3);
      assert.match(res.svg, /<svg/);
    }
  }
});

test('D71.7: 3D twins 19 and 20 mount with companion desks and expose the signature levers', () => {
  const body = new FakeNode('body');
  const prev = { document: globalThis.document, window: globalThis.window };
  globalThis.document = {
    documentElement: new FakeNode('html'),
    createElement: tag => new FakeNode(tag),
    createElementNS: (ns, tag) => new FakeNode(tag, ns),
  };
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  const text = host => host.textContent;
  try {
    const host19 = new FakeNode('div');
    body.appendChild(host19);
    const dispose19 = mountSystemTwin(host19, '19', recordsFor('19'));
    assert.equal(host19.findAll(n => n.attributes['data-tw-dashboard'] === 'true').length, 1);
    assert.equal(host19.findAll(n => n.tagName === 'SVG' && n.classList.contains('tw-dash-svg')).length, 1);
    assert.equal(host19.findAll(n => n.attributes['data-reins-desk'] === 'tower').length, 1);
    assert.equal(host19.findAll(n => n.attributes['data-shader-mode']).length, 0);
    assert.match(text(host19), /Unknown/);
    assert.doesNotMatch(text(host19), /Exhausted/);
    const to72 = host19.findAll(n => n.attributes['data-reins-clause'] === '72')[0];
    assert.ok(to72, 'desk needs a 72 h clause toggle');
    to72.click();
    assert.match(text(host19), /Exhausted/, '72 h exhausts the L1 aggregate');
    assert.ok(host19.findAll(n => n.attributes['data-reins-stress']).length >= 3, 'desk needs 0/+10/+20% stress buttons');
    dispose19();

    const host20 = new FakeNode('div');
    body.appendChild(host20);
    const dispose20 = mountSystemTwin(host20, '20', recordsFor('20'));
    assert.equal(host20.findAll(n => n.attributes['data-aviation-desk'] === 'turnaround').length, 1);
    assert.match(text(host20), /TOBT/);
    assert.doesNotMatch(text(host20), /CTOT \+11/);
    const fuel6 = host20.findAll(n => n.attributes['data-av-preset'] === 'fuel+6')[0];
    assert.ok(fuel6, 'desk needs the fuel +6 lever');
    fuel6.click();
    assert.match(text(host20), /CTOT \+11/);
    assert.match(text(host20), /breach/i);
    dispose20();
  } finally {
    globalThis.window = prev.window;
    globalThis.document = prev.document;
  }
});
