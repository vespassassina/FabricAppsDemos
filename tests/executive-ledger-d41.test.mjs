import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localIndustry } from '../src/industry-data.mjs';

// The expanded ledger must reproduce the D41 close for its six months, region by region and family by family.
const D41_MONTHS = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
const model = await localIndustry('01');

test('expanded ledger reconciles the D41 region and family cells exactly in six months', async () => {
  for (const month of D41_MONTHS) {
    const { cells } = await model.month(month, true);
    for (const region of model.regions) {
      const out = await model.ledger(month, region, 'All', 'Month');
      for (const family of model.families) {
        const cell = cells.find(c => c.region === region && c.family === family);
        const own = out.families.find(f => f.family === family);
        assert.equal(own.planCents, cell.planCents, `${month} ${region} ${family} plan`);
        assert.equal(own.actualCents, cell.actualCents, `${month} ${region} ${family} actual`);
      }
    }
  }
});

test('one-off service charge is -357.50 EUR in East Partner in November 2026 and explicitly zero elsewhere', async () => {
  const hit = await model.ledger('2026-11', 'East', 'Partner', 'Month');
  assert.equal(hit.accounts.find(a => a.code === '6490').actualCents, -35750);
  for (const [month, region, channel] of [['2026-11', 'East', 'Retail'], ['2026-11', 'West', 'Partner'], ['2026-10', 'East', 'Partner']]) {
    const out = await model.ledger(month, region, channel, 'Month');
    const charge = out.accounts.find(a => a.code === '6490');
    assert.deepEqual([charge.planCents, charge.actualCents], [0, 0], `${month} ${region}/${channel}`);
  }
});

test('year to date for December 2024 includes the January to November 2024 supporting history', async () => {
  const ytd = await model.ledger('2024-12', 'All', 'All', 'Year to date');
  assert.equal(ytd.months, 12);
  assert.ok(ytd.planCents > (await model.ledger('2024-12')).planCents);
});
