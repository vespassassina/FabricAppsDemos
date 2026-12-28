import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { formatComparison, friendly, resolveView } from '../src/depth-view.mjs';

const row = (overrides = {}) => ({
  ordinal: 1, period: 'p', segment: 's', entity: 'e', metric: 'm', unit: 'units',
  baseline: 1, scenario: 2, evidence: 'x', sourcekey: 'k', ...overrides,
});

test('depth format: underscores become spaces, casing and acronyms stay, keys stay', () => {
  assert.equal(friendly('occupancy_change_pts_vs_cut_a'), 'occupancy change pts vs cut a');
  assert.equal(friendly('missed_connections'), 'missed connections');
  assert.equal(friendly('OEE'), 'OEE');
  assert.equal(friendly('Gross missed units'), 'Gross missed units');
  const rows = ['a_b', 'c_d', 'e_f', 'g_h', 'i_j', 'k_l'].map((metric, i) => row({ ordinal: i + 1, metric }));
  const view = resolveView(rows, { metric: 'c_d\u0000units' });
  assert.deepEqual(view.metrics.map(m => m.label), ['a b', 'c d', 'e f', 'g h', 'i j', 'k l']);
  assert.equal(view.metric.metric, 'c_d', 'the key is unchanged');
  assert.equal(view.metrics[1].key, 'c_d\u0000units');
});

test('depth format: money keeps two decimals and grouping', () => {
  const shown = formatComparison(row({ unit: 'EUR', baseline: 1234.567, scenario: 2000, }));
  assert.deepEqual(shown, { baseline: '1,234.57 EUR', scenario: '2,000 EUR', gap: '+765.43 EUR' });
  assert.equal(formatComparison(row({ unit: 'EUR', baseline: -50, scenario: -20 })).baseline, '-50 EUR');
});

test('depth format: small ratio and psi movements are not shown as zero', () => {
  const ratio = formatComparison(row({ unit: 'ratio', baseline: 0.10138236690761357, scenario: 0.10476166250337265 }));
  assert.deepEqual(ratio, { baseline: '0.1014 ratio', scenario: '0.1048 ratio', gap: '+0.0034 ratio' });
  const psi = formatComparison(row({ unit: 'psi', baseline: 4.016158700950732e-05, scenario: 4.420775678540401e-05 }));
  assert.notEqual(psi.baseline, psi.scenario);
  assert.ok(!/^[+−]0 /.test(psi.gap), psi.gap);
  const down = formatComparison(row({ unit: 'ratio', baseline: 0.5, scenario: 0.4995 }));
  assert.match(down.gap, /^−0\.0005 ratio$/);
});

test('depth format: ordinary values keep two decimals, zero stays zero, unknown stays unknown', () => {
  assert.deepEqual(formatComparison(row({ unit: 'minutes', baseline: 7.786872776504895, scenario: 8.903603360877716 })),
    { baseline: '7.79 minutes', scenario: '8.9 minutes', gap: '+1.12 minutes' });
  assert.deepEqual(formatComparison(row({ baseline: 3, scenario: 3 })), { baseline: '3 units', scenario: '3 units', gap: '0 units' });
  assert.deepEqual(formatComparison(row({ baseline: null, scenario: 0.0001 })), { baseline: 'Unknown', scenario: '0.0001 units', gap: 'Unknown' });
  assert.equal(formatComparison(row({ baseline: 0, scenario: 5 })).baseline, '0 units');
});

test('depth format: a movement below the precision cap says so instead of +0', () => {
  const shown = formatComparison(row({ unit: 'ratio', baseline: 0.5, scenario: 0.5 + 1e-10 }));
  assert.match(shown.gap, /^\+<0\.00000001 ratio$/);
  const money = formatComparison(row({ unit: 'EUR', baseline: 10, scenario: 10.001 }));
  assert.equal(money.gap, '+<0.01 EUR');
});

// Every generated 07 decision, read straight from the generator.
test('depth format: all 07 generated decisions show real movement, never +0 or identical values', t => {
  const generators = fileURLToPath(new URL('../fabric/generators', import.meta.url));
  const script = 'import sys,json;sys.path.insert(0,sys.argv[1]);import depth_07 as d;print(json.dumps(list(d.generate()["decision"][1])))';
  const run = spawnSync('python', ['-c', script, generators], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (run.error) return t.skip(`python is unavailable: ${run.error.code}`);
  assert.equal(run.status, 0, run.stderr);
  const fields = ['ordinal', 'period', 'segment', 'entity', 'metric', 'unit', 'baseline', 'scenario', 'evidence', 'sourcekey'];
  const rows = JSON.parse(run.stdout).map(values => Object.fromEntries(fields.map((f, i) => [f, values[i]])));
  assert.equal(rows.length, 105);
  let changed = 0;
  for (const made of rows) {
    if (made.baseline === null || made.scenario === null || made.baseline === made.scenario) continue;
    changed += 1;
    const shown = formatComparison(made);
    assert.notEqual(shown.baseline, shown.scenario, `${made.ordinal}: ${shown.baseline} equals ${shown.scenario}`);
    assert.ok(!/^[+−]?0 /.test(shown.gap), `${made.ordinal}: gap ${shown.gap}`);
    assert.equal(shown.gap[0], made.scenario > made.baseline ? '+' : '−', `${made.ordinal}: sign`);
  }
  assert.equal(changed, 105 - 3, 'only the three unknown-reference rows are excluded');
});
