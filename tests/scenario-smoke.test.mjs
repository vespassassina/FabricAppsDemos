import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scenario } from '../src/scenarios.mjs';
import { renderChart } from '../src/insights.mjs';
import samples from '../src/sample-data.mjs';
import { relationships } from '../src/studio.mjs';
import { catalogue } from '../src/catalogue.mjs';
import { pages } from '../src/industry-pages.mjs';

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
