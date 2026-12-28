import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localIndustry } from '../src/industry-data.mjs';
import { controlsFor, pages } from '../src/industry-pages.mjs';

// D42 contract (docs/experiences/01-executive.md, fabric/generators/executive.py):
// local report controls Month (24 closed months, Dec 2024 to Nov 2026), Region, Channel and Period.
// model.ledger(month, region, channel, period) returns cents, volume and yield for one selection.
// Units are region x channel (16); accounts are aggregated by code (36). Gap = actual minus plan.

const CLOSED_MONTHS = [
  '2024-12',
  '2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06',
  '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12',
  '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06',
  '2026-07', '2026-08', '2026-09', '2026-10', '2026-11',
];
const YTD_2026 = CLOSED_MONTHS.filter(m => m.startsWith('2026-'));
const REGIONS = ['North', 'South', 'East', 'West'];
const CHANNELS = ['Retail', 'Corporate', 'Online', 'Partner'];
const CENTS_FIELDS = ['planCents', 'actualCents', 'gapCents'];
const VOLUME_FIELDS = ['planVolumeCents', 'actualVolumeCents'];
// Yield is net fees over processed EUR in bps. Rounding is not in the contract, so the test allows 0.5 bps.
const YIELD_TOLERANCE_BPS = 0.5;

const model = await localIndustry('01');

function ledgerOf(month, region = 'All', channel = 'All', period = 'Month') {
  assert.equal(typeof model.ledger, 'function',
    'localIndustry("01") must expose ledger(month, region, channel, period)');
  return model.ledger(month, region, channel, period);
}

const sumOf = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

// Every level must satisfy gap = actual - plan, and units and accounts must each sum to the selection total.
function assertReconciles(out, label) {
  for (const key of [...CENTS_FIELDS, ...VOLUME_FIELDS]) {
    assert.ok(Number.isSafeInteger(out[key]), `${label}: ${key} must be a safe integer`);
  }
  assert.equal(out.gapCents, out.actualCents - out.planCents, `${label}: total gap`);
  assert.ok(out.units.length > 0, `${label}: units must not be empty`);
  assert.ok(out.accounts.length > 0, `${label}: accounts must not be empty`);
  for (const unit of out.units) {
    assert.equal(unit.gapCents, unit.actualCents - unit.planCents, `${label}: unit ${unit.region}/${unit.channel} gap`);
  }
  for (const account of out.accounts) {
    assert.equal(account.gapCents, account.actualCents - account.planCents, `${label}: account ${account.code} gap`);
  }
  for (const key of CENTS_FIELDS) {
    assert.equal(sumOf(out.units, key), out[key], `${label}: units sum ${key}`);
    assert.equal(sumOf(out.accounts, key), out[key], `${label}: accounts sum ${key}`);
  }
  for (const key of VOLUME_FIELDS) {
    assert.equal(sumOf(out.units, key), out[key], `${label}: units sum ${key}`);
  }
}

async function assertRejectsInput(args, field) {
  assert.equal(typeof model.ledger, 'function',
    'localIndustry("01") must expose ledger(month, region, channel, period)');
  await assert.rejects(async () => model.ledger(...args), err => {
    assert.ok(err instanceof Error, 'invalid input must reject with an Error');
    assert.notEqual(err.name, 'TypeError', 'rejection must come from the input check, not a missing property');
    assert.match(err.message, new RegExp(field, 'i'), `error must name the ${field} that failed`);
    return true;
  }, `${JSON.stringify(args)} must be rejected`);
}

// Report controls are the page's input contract. Labels, order, options and the default (last option) are fixed.
test('executive report controls: Month, Region, Channel and Period in that order, each defaulting to its last option', async () => {
  const controls = controlsFor('01', 'report', model);
  assert.deepEqual(controls.map(c => c.label), ['Month', 'Region', 'Channel', 'Period']);
  const [month, region, channel, period] = controls;
  assert.deepEqual(month.options, CLOSED_MONTHS, 'Month lists 24 closed months, Dec 2024 to Nov 2026');
  assert.deepEqual(region.options, [...REGIONS, 'All']);
  assert.deepEqual(channel.options, [...CHANNELS, 'All']);
  assert.deepEqual(period.options, ['Year to date', 'Month']);
  assert.deepEqual(controls.map(c => c.options.at(-1)), ['2026-11', 'All', 'All', 'Month']);
});

// Connected reports keep the approved close and the Month control only. This guard passes today and must keep passing.
test('connected executive report keeps Month as its only control', () => {
  const connected = { month: model.month };
  assert.deepEqual(controlsFor('01', 'report', connected).map(c => c.label), ['Month']);
});

test('ledger November 2026 whole-company close: actual 2281288 cents, gap -83712 cents, plan derived as 2365000', async () => {
  const out = await ledgerOf('2026-11');
  assert.equal(out.actualCents, 2281288);
  assert.equal(out.gapCents, -83712);
  assert.equal(out.planCents, 2365000);
});

test('ledger shape: 16 region-channel units and 36 accounts aggregated by unique code', async () => {
  const out = await ledgerOf('2026-11');
  assert.equal(out.units.length, 16);
  assert.equal(out.accounts.length, 36);
  assert.equal(new Set(out.accounts.map(a => a.code)).size, 36, 'account codes must be unique');
  const pairs = new Set(out.units.map(u => `${u.region}/${u.channel}`));
  assert.equal(pairs.size, 16);
  for (const region of REGIONS) for (const channel of CHANNELS) {
    assert.ok(pairs.has(`${region}/${channel}`), `missing unit ${region}/${channel}`);
  }
  for (const account of out.accounts) {
    assert.match(account.family, /\S/);
  }
});

test('ledger reconciles units and accounts in every closed month for Month and Year to date', async () => {
  for (const month of CLOSED_MONTHS) {
    for (const period of ['Month', 'Year to date']) {
      assertReconciles(await ledgerOf(month, 'All', 'All', period), `${month} ${period}`);
    }
  }
});

test('ledger November 2026: more processed volume comes with a lower blended net fee yield', async () => {
  const out = await ledgerOf('2026-11');
  assert.ok(out.actualVolumeCents > out.planVolumeCents, 'actual processed value must exceed plan');
  assert.ok(out.actualYieldBps < out.planYieldBps, 'actual blended yield must fall below plan');
  // Whole-company November, one decimal: EUR m volume (cents / 1e8) and bps. Doubling actual volume breaks this.
  const oneDecimal = x => Math.round(x * 10) / 10;
  assert.deepEqual([
    oneDecimal(out.planVolumeCents / 1e8), oneDecimal(out.actualVolumeCents / 1e8),
    oneDecimal(out.planYieldBps), oneDecimal(out.actualYieldBps),
  ], [10.8, 11.3, 26.9, 25.6], 'November plan and actual volume (EUR m) and yield (bps) must match the reviewed figures');
  for (const [side, volume, yieldBps] of [
    ['plan', out.planVolumeCents, out.planYieldBps],
    ['actual', out.actualVolumeCents, out.actualYieldBps],
  ]) {
    const netFees = out.accounts
      .filter(a => a.family === 'Fees' || a.family === 'Rebates')
      .reduce((total, a) => total + a[`${side}Cents`], 0);
    const derived = netFees * 10000 / volume;
    assert.ok(Math.abs(yieldBps - derived) <= YIELD_TOLERANCE_BPS,
      `${side} yield ${yieldBps} bps must equal net fees over processed value (${derived.toFixed(2)} bps)`);
  }
});

test('ledger scope: one region and channel returns exactly that unit, and scopes partition the total', async () => {
  const scoped = await ledgerOf('2026-11', 'North', 'Retail', 'Month');
  assert.equal(scoped.units.length, 1);
  assert.equal(scoped.units[0].region, 'North');
  assert.equal(scoped.units[0].channel, 'Retail');
  assertReconciles(scoped, 'North/Retail');
  assert.equal(scoped.actualCents, scoped.units[0].actualCents);

  const whole = await ledgerOf('2026-11');
  const byRegion = await Promise.all(REGIONS.map(r => ledgerOf('2026-11', r, 'All', 'Month')));
  const byChannel = await Promise.all(CHANNELS.map(c => ledgerOf('2026-11', 'All', c, 'Month')));
  for (const key of [...CENTS_FIELDS, ...VOLUME_FIELDS]) {
    assert.equal(sumOf(byRegion, key), whole[key], `four regions sum ${key}`);
    assert.equal(sumOf(byChannel, key), whole[key], `four channels sum ${key}`);
  }
  for (const r of byRegion) assert.ok(r.units.every(u => u.region === r.units[0].region));
});

test('ledger Year to date: January to November 2026 equals the sum of those monthly results', async () => {
  const ytd = await ledgerOf('2026-11', 'All', 'All', 'Year to date');
  const months = await Promise.all(YTD_2026.map(m => ledgerOf(m)));
  for (const key of [...CENTS_FIELDS, ...VOLUME_FIELDS]) {
    assert.equal(ytd[key], sumOf(months, key), `YTD ${key}`);
  }
  assert.equal(ytd.accounts.length, 36);
  assert.equal(ytd.units.length, 16);
});

test('ledger rejects a month outside the 24 closed months, including the open December 2026', async () => {
  for (const month of ['2026-12', '2024-11', '2027-01', '2026-13', 'Nov 2026', '2026-1', '']) {
    await assertRejectsInput([month, 'All', 'All', 'Month'], 'month');
  }
});

test('ledger rejects an unknown region, lower-case All, or a business line used as a region', async () => {
  for (const region of ['Central', 'all', 'Direct']) {
    await assertRejectsInput(['2026-11', region, 'All', 'Month'], 'region');
  }
});

test('ledger rejects a business line or unknown name in the channel field', async () => {
  for (const channel of ['Direct', 'Wholesale', 'retail', 'Store']) {
    await assertRejectsInput(['2026-11', 'All', channel, 'Month'], 'channel');
  }
});

test('ledger rejects an unknown period name', async () => {
  for (const period of ['Quarter', 'month', 'YTD', 'Year']) {
    await assertRejectsInput(['2026-11', 'All', 'All', period], 'period');
  }
});
