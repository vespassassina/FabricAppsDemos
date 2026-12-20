import { history, historyIds, periodLabels } from '../../src/history-schema.mjs';

// Deterministic: seasonal wave, slow improvement and a category offset. No random source.
function value(entry, period, category) {
  const [, , , , periods, categories, base, target, lowerIsBetter] = entry;
  const trend = (lowerIsBetter ? -1 : 1) * 0.08 * period / periods;
  const season = Math.sin((2 * Math.PI * period) / 12 + category) * 0.05;
  const offset = (category - (categories.length - 1) / 2) * 0.04;
  return Math.max(0, Math.round(base * (1 + trend + season + offset)));
}

export function historyTables(id) {
  const entry = history[id];
  const labels = periodLabels(id);
  const categories = entry[5];
  const facts = [];
  labels.forEach((_, p) => categories.forEach((_, c) => {
    const adjust = 1 + ((p + c) % 3 - 1) * 0.02;
    facts.push([facts.length, p + 1, c + 1, value(entry, p, c), Math.round(entry[7] * adjust)]);
  }));
  return {
    history: {fields: 'ordinal long, periodkey long, categorykey long, value long, target long', rows: facts},
    dimperiod: {fields: 'periodkey long, period string', rows: labels.map((l, i) => [i + 1, l])},
    dimcategory: {fields: 'categorykey long, category string', rows: categories.map((n, i) => [i + 1, n])},
  };
}

// Correction for 07 only. The first edition peaked above 10000 basis points. This fact is a new table
// (history_v2): slow gain of at most 3 percent, small season and offset, hard ceiling of 9900.
export function history07V2() {
  const entry = history['07'];
  const facts = [];
  periodLabels('07').forEach((_, p) => entry[5].forEach((_, c) => {
    const trend = 0.03 * p / entry[4];
    const season = Math.sin((2 * Math.PI * p) / 12 + c) * 0.01;
    const offset = (c - 1) * 0.01;
    const adjust = 1 + ((p + c) % 3 - 1) * 0.01;
    facts.push([facts.length, p + 1, c + 1, Math.min(9900, Math.round(entry[6] * (1 + trend + season + offset))),
      Math.round(entry[7] * adjust)]);
  }));
  return {history_v2: {fields: 'ordinal long, periodkey long, categorykey long, value long, target long', rows: facts}};
}

export function allHistory() {
  return Object.fromEntries(historyIds.map(id => [id, historyTables(id)]));
}
