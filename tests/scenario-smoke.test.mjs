import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scenario } from '../src/scenarios.mjs';
import { renderChart } from '../src/insights.mjs';
import samples from '../src/sample-data.mjs';
import { relationships } from '../src/studio.mjs';
import { catalogue } from '../src/catalogue.mjs';
import { controlsFor, pages } from '../src/industry-pages.mjs';
import { localIndustry } from '../src/industry-data.mjs';

// Chart kinds are the literals each scenario passes to view() in src/scenarios.mjs.
const kinds = {
  '01': 'bridge', '02': 'trend', '03': 'timeline', '04': 'grid', '05': 'globe', '06': 'bridge',
  '07': 'compare', '08': 'charge', '09': 'floor', '10': 'beds', '11': 'trend', '12': 'bridge', '13': 'chips',
};

// Row counts at the default selection, derived from the fixtures in src/sample-data.mjs. Scenario 01 is
// hard-coded in scenarios.mjs (four bridge steps); its facts are empty.
const rowCounts = {
  '01': 4, '02': 7, '03': 5, '04': 6, '05': 3, '08': 4, '09': 4, '10': 4, '11': 4, '12': 8, '13': 4,
};

function factsFor(id) {
  const sample = samples[id];
  if (!sample) return [];
  return sample.rows.map(row => Object.fromEntries(sample.fields.map((f, i) => [f.name, row[i]])));
}

function setup(id) {
  const [calculate, ...fields] = scenario(id, factsFor(id));
  return { calculate, fields, initial: fields.map(f => f.initial) };
}

test('relationship drills keep every observation under its own source, including unknown ETAs', () => {
  for (const {id} of catalogue.filter(entry => entry.ontology)) {
    const facts = factsFor(id);
    const groups = relationships(id, facts);
    assert.ok(groups.length > 1, id);
    assert.equal(groups.flatMap(g => g.evidence).length, facts.length);
    assert.ok(groups.every(g => !g.evidence.join('').includes('undefined')));
  }
  const routes = relationships('05', factsFor('05'));
  const durban = routes.find(g => g.source.endsWith('Durban'));
  assert.equal(durban.evidence.length, 1);
  assert.match(durban.evidence[0], /S-403.*ETA unknown/);
  assert.deepEqual(routes.find(g => g.source.endsWith('Dubai')).evidence.map(e => e.split(' ')[0]), ['S-402','S-406']);
});

test('shipment detail keeps the missing morning ETA separate from the evening revision', () => {
  const model = { rows: factsFor('05') };
  const durban = cut => pages['05'].detail.run(model, [cut]).rows.find(row => row[0] === 'S-403');
  assert.deepEqual(durban('Morning').slice(2, 5), ['44', 'Unknown', 'Unknown']);
  assert.deepEqual(durban('Evening').slice(2, 5), ['44', '47', '+3']);
});

test('finance close preserves cents when favourable and adverse movements offset', async () => {
  const model = { month: async () => ({ close: {
    runId: 'close-test', gapCents: -83712,
    steps: [{ family: 'Income', actualCents: 17438, planCents: 0, gapCents: 17438 },
      { family: 'Costs', actualCents: -101150, planCents: 0, gapCents: -101150 }],
  } }) };
  const result = await pages['01'].detail.run(model, ['2026-11']);
  assert.match(result.finding, /\+€174\.38.*−€1,011\.50?.*−€837\.12/);
});

// D41 executive detail. Money cells are formatted EUR; parsing them back to cents keeps every
// reconciliation exact without asserting the wording or layout of the cells.
const EUR = /^([+−-]?)€(\d{1,3}(?:,\d{3})*)\.(\d{2})$/;
function cents(text) {
  const m = EUR.exec(text);
  assert.ok(m, `not EUR-formatted: ${JSON.stringify(text)}`);
  const value = Number(m[2].replace(/,/g, '')) * 100 + Number(m[3]);
  return m[1] === '−' || m[1] === '-' ? -value : value;
}
const sumCol = (rows, i) => rows.reduce((a, r) => a + cents(r[i]), 0);

async function executive() {
  const model = await localIndustry('01');
  const controls = controlsFor('01', 'detail', model);
  const defaults = controls.map(c => c.options.at(-1));
  const { close } = await model.month(defaults[0], false);
  return { model, controls, defaults, families: close.steps.map(s => s.family) };
}
const runDetail = (model, selection) => pages['01'].detail.run(model, selection);

test('executive detail: Month first, Budget version defaults to Approved, Account family to All', async () => {
  const { controls, defaults } = await executive();
  assert.equal(controls.length, 3);
  assert.match(defaults[0], /^\d{4}-\d{2}$/);
  assert.deepEqual(controls[1].options, ['Original', 'Approved']);
  assert.equal(defaults[1], 'Approved');
  assert.equal(defaults[2], 'All');
});

test('executive detail: account family options are the close families', async () => {
  const { controls, families } = await executive();
  assert.deepEqual(controls[2].options.slice(0, -1).sort(), [...families].sort());
});

test('executive detail: approved default trail reconciles to the existing close in cents', async () => {
  const { model, defaults: [month, version, family] } = await executive();
  const { close } = await model.month(month, true);
  const result = await runDetail(model, [month, version, family]);
  assert.ok(result.rows.length > 0, 'trail must have rows');
  for (const row of result.rows) {
    assert.equal(row.length, 5, 'account, family, plan, actual, signed gap');
    assert.equal(typeof row[0], 'string');
    assert.equal(cents(row[4]), cents(row[3]) - cents(row[2]), `signed gap is actual minus plan: ${row[0]}`);
  }
  assert.equal(sumCol(result.rows, 2), close.planCents, 'plan column sums to the close plan');
  assert.equal(sumCol(result.rows, 3), close.actualCents, 'actual column sums to the close actual');
  assert.equal(sumCol(result.rows, 4), close.gapCents, 'signed gap column sums to the close gap');
});

test('executive detail: every account family has at least two accounts in the trail', async () => {
  const { model, defaults: [month, version, family], families } = await executive();
  const result = await runDetail(model, [month, version, family]);
  for (const f of families) {
    assert.ok(result.rows.filter(r => r[1] === f).length >= 2, `family ${f} needs two accounts`);
  }
});

test('executive detail: a family filter narrows only the trail and reconciles to that family step', async () => {
  const { model, defaults: [month, version], families } = await executive();
  const all = await runDetail(model, [month, version, 'All']);
  const { close: approved } = await model.month(month, true);
  for (const f of families) {
    const filtered = await runDetail(model, [month, version, f]);
    assert.equal(filtered.finding, all.finding, `${f}: finding unchanged`);
    assert.equal(filtered.period, all.period, `${f}: period unchanged`);
    assert.equal(filtered.svg, all.svg, `${f}: visual unchanged`);
    assert.ok(filtered.rows.length >= 2 && filtered.rows.length < all.rows.length, `${f}: trail narrowed`);
    assert.ok(filtered.rows.every(r => r[1] === f), `${f}: only ${f} accounts remain`);
    const step = approved.steps.find(s => s.family === f);
    assert.equal(sumCol(filtered.rows, 2), step.planCents, `${f}: plan sums to its step`);
    assert.equal(sumCol(filtered.rows, 3), step.actualCents, `${f}: actual sums to its step`);
    assert.equal(sumCol(filtered.rows, 4), step.gapCents, `${f}: gap sums to its step`);
  }
});

test('executive detail: resetting the family to All restores the full trail', async () => {
  const { model, defaults: [month, version, family], families } = await executive();
  const original = await runDetail(model, [month, version, family]);
  const filtered = await runDetail(model, [month, version, families[0]]);
  assert.notDeepEqual(filtered.rows, original.rows, 'the filter must narrow the trail before reset is meaningful');
  assert.deepEqual(await runDetail(model, [month, version, family]), original);
});

test('executive detail: the Original archive changes plan, never actual', async () => {
  const { model, defaults: [month, , family] } = await executive();
  const approved = await runDetail(model, [month, 'Approved', family]);
  const original = await runDetail(model, [month, 'Original', family]);
  assert.equal(original.rows.length, approved.rows.length);
  const actualByAccount = rows => new Map(rows.map(r => [r[0], r[3]]));
  assert.deepEqual(actualByAccount(original.rows), actualByAccount(approved.rows), 'actuals are fixed');
  assert.notEqual(sumCol(original.rows, 2), sumCol(approved.rows, 2), 'the archive plan differs');
});

test('executive detail: connected models keep only Month and never request a revision', async () => {
  const local = await localIndustry('01');
  const connected = { month: local.month };
  assert.deepEqual(controlsFor('01', 'detail', connected).map(c => c.label), ['Month']);
  const result = await runDetail(connected, ['2026-11']);
  assert.equal(result.rows.length, 6);
  assert.match(result.finding, /−€837\.12/);
});

test('executive detail: switching version or family leaves the local close unchanged', async () => {
  const { model, defaults: [month, , family], families } = await executive();
  const before = structuredClone(await model.month(month, true));
  const approved = await runDetail(model, [month, 'Approved', family]);
  const original = await runDetail(model, [month, 'Original', family]);
  assert.notEqual(sumCol(original.rows, 2), sumCol(approved.rows, 2), 'the Original selection must take effect');
  await runDetail(model, [month, 'Original', families[0]]);
  await runDetail(model, [month, 'Approved', families[1]]);
  assert.deepEqual(await model.month(month, true), before);
});

const render = (calculate, indices) => renderChart(calculate(indices), 0, 0);

// Each mark is `<g data-point="N">`; the index must match the row it was drawn from.
const markIndices = svg => [...svg.matchAll(/<g data-point="(\d+)"/g)].map(m => Number(m[1]));

for (const id of Object.keys(kinds)) {
  test(`scenario ${id}: default selection binds a ${kinds[id]} chart with one mark per row`, () => {
    const { calculate, initial } = setup(id);
    const data = calculate(initial);
    assert.equal(data.chart, kinds[id]);
    assert.ok(data.rows.length > 0, 'default selection must have rows');
    if (rowCounts[id] !== undefined) assert.equal(data.rows.length, rowCounts[id]);
    assert.deepEqual(markIndices(renderChart(data, 0, 0)), data.rows.map((_, i) => i));
  });

  test(`scenario ${id}: every selector option keeps one mark per row`, () => {
    const { calculate, fields, initial } = setup(id);
    fields.forEach((field, i) => field.options.forEach((option, j) => {
      const indices = [...initial];
      indices[i] = j;
      const data = calculate(indices);
      assert.deepEqual(markIndices(renderChart(data, 0, 0)), data.rows.map((_, k) => k),
        `${id} ${field.name} = ${option}`);
    }));
  });

  test(`scenario ${id}: every non-default selector option changes the rendered chart`, () => {
    const { calculate, fields, initial } = setup(id);
    const baseline = render(calculate, initial);
    fields.forEach((field, i) => field.options.forEach((option, j) => {
      if (j === initial[i]) return;
      const indices = [...initial];
      indices[i] = j;
      assert.notEqual(render(calculate, indices), baseline, `${id} ${field.name} = ${option} did not change the chart`);
    }));
  });
}

test('scenario: experiences 14 and 15 are not studio scenarios', () => {
  assert.throws(() => scenario('14', []), { message: 'Unknown scenario' });
  assert.throws(() => scenario('15', []), { message: 'Unknown scenario' });
  assert.throws(() => scenario('99', []), { message: 'Unknown scenario' });
});

test('renderChart: row names are escaped before reaching markup', () => {
  const svg = renderChart({
    chart: 'bars',
    rows: [{ name: '<img src=x onerror=alert(1)>', value: 1, detail: '', display: '1' }],
  }, 0, 0);
  assert.ok(!svg.includes('<img'));
  assert.ok(svg.includes('&lt;img'));
});

test('renderChart: 05 globe supports 3D camera {yaw, pitch, zoom} with continents and geodesic arcs', () => {
  const { calculate, initial } = setup('05');
  const data = calculate(initial);
  const base = renderChart(data, 0, { yaw: 0, pitch: 18, zoom: 1 });
  const tilted = renderChart(data, 0, { yaw: 42, pitch: -24, zoom: 1.5 });
  assert.notEqual(base, tilted, '3D yaw/pitch/zoom changes projected globe SVG');
  assert.deepEqual(markIndices(tilted), data.rows.map((_, i) => i), '3D globe keeps one data-point mark per row');
  assert.match(tilted, /globe-land/, '3D globe projects continent silhouettes');
  assert.match(tilted, /globe-arc/, '3D globe projects great-circle geodesic corridors');
});
