// Local preview only. Builds the same model shape the Fabric reader returns from the packaged sample
// scenarios and a deterministic history that mirrors fabric/generators/history-data.mjs. It is never
// shipped in the Fabric package: production reads its models and has no sample fallback.
import samples from './sample-data.mjs';
import { history, periodLabels } from './history-schema.mjs';

const SOURCE = 'Local sample, not Fabric data';

function historyRows(id) {
  const [, , , , periods, categories, base, target, lowerIsBetter] = history[id];
  return periodLabels(id).flatMap((period, p) => categories.map((category, c) => {
    const trend = id === '07' ? 0.03 * p / periods : (lowerIsBetter ? -1 : 1) * 0.08 * p / periods;
    const season = Math.sin(2 * Math.PI * p / 12 + c) * (id === '07' ? 0.01 : 0.05);
    const offset = (c - (categories.length - 1) / 2) * (id === '07' ? 0.01 : 0.04);
    const adjust = 1 + ((p + c) % 3 - 1) * (id === '07' ? 0.01 : 0.02);
    const value = Math.max(0, Math.round(base * (1 + trend + season + offset)));
    return { period, category, value: id === '07' ? Math.min(9900, value) : value, target: Math.round(target * adjust) };
  }));
}

const FAMILIES = [['Income', 9000000], ['Fees', 4200000], ['Rebates', -1500000], ['Payroll', -3800000], ['Operating', -2600000], ['Costs', -3100000]];
const REGIONS = ['North', 'South', 'East', 'West'];

// Deterministic close: every family and region gets a small signed gap that changes by month.
function sampleClose(month, withCells) {
  const m = Number(month.slice(5)) + Number(month.slice(2, 4));
  const cells = FAMILIES.flatMap(([family, base], f) => REGIONS.map((region, r) => {
    const planCents = Math.round(base / 4 * (1 + r * 0.05));
    const actualCents = Math.round(planCents * (1 + (((m * 7 + f * 5 + r * 3) % 11) - 5) / 100));
    return { family, region, planCents, actualCents, gapCents: actualCents - planCents };
  }));
  const steps = FAMILIES.map(([family], i) => {
    const own = cells.filter(c => c.family === family);
    const total = key => own.reduce((a, c) => a + c[key], 0);
    return { family, actualCents: total('actualCents'), planCents: total('planCents'), gapCents: total('gapCents'), order: i };
  });
  const total = key => steps.reduce((a, s) => a + s[key], 0);
  const close = { month, runId: 'local-sample', actualCents: total('actualCents'), planCents: total('planCents'), gapCents: total('gapCents'), steps };
  return withCells ? { close, cells } : { close };
}

export async function localIndustry(id) {
  if (id === '01') return { source: SOURCE, month: async (month, withCells) => sampleClose(month, withCells) };
  const { fields, rows } = samples[id];
  return {
    source: SOURCE,
    rows: rows.map(row => Object.fromEntries(fields.map((f, i) => [f.name, row[i]]))),
    hist: history[id] ? historyRows(id) : null,
  };
}
