// Related historical fact for demos 03-15. Synthetic whole numbers only. Fact rows join to two dimensions.
// Every entry: [fact measure label, unit, meaning, grain, periods, categories, base, target, lowerIsBetter]
const months = 24;
export const history = {
  '03': ['Stoppage', 'minutes', 'Minutes of unplanned stoppage per month and line', 'month', months, ['Filler', 'Packing', 'Palletiser'], 120, 90, true],
  '04': ['OEE', 'basis points', 'Overall equipment effectiveness per week and line, 10000 = 100 percent', 'week', 26, ['Line 01', 'Line 02', 'Line 03', 'Line 04'], 7800, 8500, false],
  '05': ['ETA error', 'hours', 'Mean absolute arrival estimate error per month and destination', 'month', months, ['Singapore', 'Dubai', 'Durban', 'Lagos'], 6, 4, true],
  '06': ['Exposure', 'EUR thousand', 'Mark-to-market exposure at month end per delivery book', 'month', months, ['Cocoa', 'Sugar', 'Butter'], 400, 450, false],
  '07': ['Accuracy', 'basis points', 'Model accuracy per month and deployment, 10000 = 100 percent', 'month', months, ['Sorter v3', 'Yield v5', 'Vision v2'], 9200, 9500, false],
  '08': ['Ready share', 'basis points', 'Vehicles ready at 60 percent charge per month and depot, 10000 = 100 percent', 'month', months, ['Central', 'Airport'], 8200, 9000, false],
  '09': ['Vacant energy', 'kWh', 'Energy used in vacant rooms per month and room type', 'month', months, ['Studio', 'Meeting', 'Lobby', 'Lab'], 300, 220, true],
  '10': ['Usable occupancy', 'basis points', 'Occupied beds over usable staffed beds per month and ward, 10000 = 100 percent', 'month', months, ['East', 'West', 'North', 'South'], 8400, 8500, false],
  '11': ['Net units', 'units', 'Net supply units at month end per item', 'month', months, ['Linen', 'Soap', 'Towels'], 20, 15, false],
  '12': ['Contribution', 'EUR thousand', 'Contribution after discount, refund and costs per month and category', 'month', months, ['Apparel', 'Home', 'Outdoor'], 250, 280, false],
  '13': ['Open conflicts', 'cases', 'Evidence conflicts still open at month end per service', 'month', months, ['Library', 'Reading room', 'Lab', 'Cafe'], 12, 5, true],
  '14': ['Seal cover', 'days', 'Days of seal stock cover at month end per seal type', 'month', months, ['Seal A', 'Seal B', 'Seal C'], 18, 20, false],
  '15': ['Good units', 'units per hour', 'Good units per shift hour per week and shift', 'week', 26, ['Shift A', 'Shift B', 'Shift C'], 940, 1000, false],
  '16': ['Peak loading', 'basis points', 'Peak feeder apparent MVA loading per month and feeder, 10000 = 100 percent', 'month', months, ['FDR-01', 'FDR-02', 'FDR-04', 'FDR-06'], 8200, 8000, true],
  '17': ['Excursion time', 'minutes', 'Cumulative cold-chain time out of refrigeration per month and lane', 'month', months, ['Zurich', 'Frankfurt', 'Dublin', 'Antwerp'], 95, 120, true],
  '18': ['Tail latency', 'milliseconds', 'Pooled URLLC 99th-percentile round-trip latency per month and transport span', 'month', months, ['Span-N2', 'Span-M1', 'Span-E4', 'Span-S1'], 9, 10, true],
  '19': ['Ceded loss', 'EUR thousand', 'Ceded treaty loss per month and layer', 'month', months, ['L1', 'L2', 'L3', 'L4'], 6000, 8000, true],
  '20': ['CTOT delay', 'minutes', 'Mean departure delay beyond calculated take-off time per month and apron', 'month', months, ['Pier A', 'Pier B', 'Pad W1', 'Pad W2'], 6, 5, true],
  '21': ['Realised margin', 'basis points', 'Realised net margin after markdowns, returns and transfers per month and store, 10000 = 100 percent', 'month', months, ['STR-01', 'STR-02', 'STR-03', 'STR-04'], 5200, 5600, false],
  '22': ['Carbon intensity', 'gCO2 per MTok', 'Scope-2 operational carbon per million served tokens per month and region', 'month', months, ['DE-West', 'SE-Central', 'NL-West', 'FI-South'], 180, 120, true],
};

export const historyIds = Object.keys(history);

function spec(id) {
  const entry = history[id];
  if (!entry) throw Error('No history for this experience');
  const [measure, unit, meaning, grain, periods, categories, base, target, lowerIsBetter] = entry;
  return {measure, unit, meaning, grain, periods, categories, base, target, lowerIsBetter};
}

export function periodLabels(id) {
  const {grain, periods} = spec(id);
  return Array.from({length: periods}, (_, i) => grain === 'week' ?
    `2026-W${String(i + 1).padStart(2, '0')}` : `${2025 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`);
}

export function historyRowCount(id) {
  const s = spec(id);
  return s.periods * s.categories.length;
}

export function historyLabel(id) {
  const s = spec(id);
  return `${s.meaning}. Unit: ${s.unit}. ${s.periods} ${s.grain}s, ${s.categories.length} categories. ` +
    `Target is ${s.lowerIsBetter ? 'a ceiling' : 'a floor'}. Measures are unweighted averages of the rows shown. Synthetic.`;
}

// Bounded: exactly one TOPN over the fact, dimension values through RELATED.
export function historyQuery(id) {
  const count = historyRowCount(id);
  return `EVALUATE TOPN(${count + 1}, SELECTCOLUMNS('History', "Ordinal", 'History'[Ordinal], ` +
    `"Period", RELATED('DimPeriod'[Period]), "Category", RELATED('DimCategory'[Category]), ` +
    `"Value", 'History'[Value], "Target", 'History'[Target]), [Ordinal], ASC) ORDER BY [Ordinal]`;
}

const fields = ['Ordinal', 'Period', 'Category', 'Value', 'Target'];

export function decodeHistory(id, table) {
  const s = spec(id);
  const count = historyRowCount(id);
  if (!Array.isArray(table?.columns) || table.columns.length !== fields.length ||
      !Array.isArray(table.rows) || table.rows.length !== count) throw Error('Incomplete history');
  const index = fields.map(f => table.columns.findIndex(c => c.name === `[${f}]` || c.name === f));
  if (index.includes(-1)) throw Error('Unexpected history columns');
  const periods = new Set(periodLabels(id));
  const categories = new Set(s.categories);
  const limit = s.unit === 'basis points' ? 10000 : 1e9;
  const seen = new Set();
  return table.rows.map((values, ordinal) => {
    if (!Array.isArray(values) || values.length !== fields.length) throw Error('Malformed history row');
    const [key, period, category, value, target] = index.map(i => values[i]);
    if (key !== ordinal || !periods.has(period) || !categories.has(category) ||
        !Number.isSafeInteger(value) || !Number.isSafeInteger(target) ||
        value < 0 || target < 0 || value > limit || target > limit) throw Error('Invalid history value');
    if (seen.has(`${period}|${category}`)) throw Error('Duplicate history period and category');
    seen.add(`${period}|${category}`);
    return {period, category, value, target};
  });
}
