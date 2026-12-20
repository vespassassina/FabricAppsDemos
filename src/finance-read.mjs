const FAMILIES = ['Costs', 'Fees', 'Income', 'Operating', 'Payroll', 'Rebates'];
const FIELDS = ['Account[family]', '[Run]', '[Closed]', '[Actual]', '[Plan]', '[Gap]', '[Order]'];
const MONTH = /^(2025|2026)-(0[1-9]|1[0-2])$/;
const RUN_ID = /^[0-9a-f]{16}$/;

// Messages are fixed text: backend errors may carry tenant or token details.
function fail(reason) {
  return new Error(`Finance close read failed: ${reason}. Check the Fabric semantic model and retry.`);
}

function buildQuery(month) {
  return [
    'EVALUATE',
    'CALCULATETABLE(',
    "  ADDCOLUMNS(DISTINCT('Account'[family]),",
    "    \"Run\", SELECTEDVALUE('Period'[run_id]),",
    "    \"Closed\", SELECTEDVALUE('Period'[closed]),",
    '    "Actual", [Actual cents],',
    '    "Plan", [Plan cents],',
    '    "Gap", [Gap cents],',
    "    \"Order\", CALCULATE(MIN('Account'[bridge_order]))),",
    `  TREATAS({"${month}"}, 'Period'[month]))`,
  ].join('\n');
}

const isCents = v => Number.isSafeInteger(v);

function parse(response, month) {
  if (!response || response.status !== 'success') throw fail('the model returned an error');
  const table = response.table;
  if (!table || !Array.isArray(table.columns) || !Array.isArray(table.rows)) throw fail('the result has no table');
  if (table.rows.length !== FAMILIES.length || table.columns.length !== FIELDS.length) {
    throw fail('the result shape is not six families by seven columns');
  }
  const index = FIELDS.map(name => table.columns.findIndex(c => c && c.name === name));
  if (index.some(i => i < 0)) throw fail('a required column is missing');

  const seen = new Set();
  const orders = new Set();
  const steps = [];
  let runId;
  let actualCents = 0;
  let planCents = 0;
  for (const row of table.rows) {
    if (!Array.isArray(row) || row.length !== FIELDS.length) throw fail('a row is malformed');
    const [family, run, closed, actual, plan, gap, order] = index.map(i => row[i]);
    if (!FAMILIES.includes(family) || seen.has(family)) throw fail('account families are not the six expected');
    seen.add(family);
    if (typeof run !== 'string' || !RUN_ID.test(run) || (runId !== undefined && run !== runId)) {
      throw fail('the run id is invalid or mixed');
    }
    runId = run;
    if (closed !== true) throw fail('the month is not closed');
    if (![actual, plan, gap].every(isCents) || gap !== actual - plan) throw fail('cents values are invalid');
    if (!isCents(order) || order < 0 || orders.has(order)) throw fail('bridge order is invalid');
    orders.add(order);
    actualCents += actual;
    planCents += plan;
    if (!isCents(actualCents) || !isCents(planCents)) throw fail('totals are not safe integers');
    steps.push({ family, actualCents: actual, planCents: plan, gapCents: gap, order });
  }
  const gapCents = actualCents - planCents;
  if (!isCents(gapCents)) throw fail('totals are not safe integers');
  steps.sort((a, b) => a.order - b.order);
  return { month, runId, actualCents, planCents, gapCents, steps };
}

// Generator order: six sequential accounts per family (ACC01..36), 4 regions x 4 channels.
const FAMILY_ORDER = ['Income', 'Fees', 'Rebates', 'Payroll', 'Operating', 'Costs'];
const REGIONS = ['North', 'South', 'East', 'West'];
const CHANNELS = ['Retail', 'Corporate', 'Online', 'Partner'];
const UNIT = /^U(0[1-9]|1[0-6])$/;
const ACCOUNT = /^ACC(0[1-9]|[1-2]\d|3[0-6])$/;
const LEDGER_COLUMNS = ['[Month]', '[Run]', '[Family]', '[Unit]', '[Region]', '[Channel]', '[Account]',
  '[Label]', '[Actual]', '[Plan]', '[ActualRef]', '[PlanRef]', '[Budget]'];
const LEDGER_ROWS = 96;

// Month and family are validated against fixed lists before they reach the query text.
function buildLedgerQuery(month, family) {
  const ref = scenario => `CALCULATE(SELECTEDVALUE('LedgerSlot'[source_ref]), 'LedgerSlot'[scenario] = "${scenario}")`;
  return [
    'EVALUATE',
    'SELECTCOLUMNS(',
    '  FILTER(',
    '    SUMMARIZECOLUMNS(',
    "      'Unit'[unit_id], 'Unit'[region], 'Unit'[channel], 'Account'[account_id], 'Account'[label],",
    `      TREATAS({"${month}"}, 'Period'[month]),`,
    `      TREATAS({"${family}"}, 'Account'[family]),`,
    '      "Actual", [Actual cents],',
    '      "Plan", [Plan cents],',
    `      "ActualRef", ${ref('Actual')},`,
    `      "PlanRef", ${ref('Plan')},`,
    "      \"Budget\", SELECTEDVALUE('Period'[budget_version]),",
    "      \"Run\", SELECTEDVALUE('Period'[run_id]),",
    "      \"Month\", SELECTEDVALUE('Period'[month]),",
    "      \"Family\", SELECTEDVALUE('Account'[family])),",
    "    NOT ISBLANK('Unit'[unit_id]) && NOT ISBLANK('Account'[account_id]) && NOT ISBLANK([Actual]) && NOT ISBLANK([Plan])),",
    '  "Month", [Month], "Run", [Run], "Family", [Family],',
    "  \"Unit\", 'Unit'[unit_id], \"Region\", 'Unit'[region], \"Channel\", 'Unit'[channel],",
    "  \"Account\", 'Account'[account_id], \"Label\", 'Account'[label],",
    '  "Actual", [Actual], "Plan", [Plan], "ActualRef", [ActualRef], "PlanRef", [PlanRef], "Budget", [Budget])',
  ].join('\n');
}

const text = v => typeof v === 'string' && v.trim() !== '';
// Length is capped before trimming so padding cannot hide an oversized label.
const label128 = v => typeof v === 'string' && v.length <= 128 && v.trim() !== '';

function ledgerFail(reason) {
  return new Error(`Finance ledger read failed: ${reason}. Check the Fabric semantic model and retry.`);
}

function parseLedger(response, month, runId, step) {
  if (!response || response.status !== 'success') throw ledgerFail('the model returned an error');
  const table = response.table;
  if (!table || !Array.isArray(table.columns) || !Array.isArray(table.rows)) throw ledgerFail('the result has no table');
  if (table.rows.length !== LEDGER_ROWS || table.columns.length !== LEDGER_COLUMNS.length) {
    throw ledgerFail('the result shape is not 96 rows by 13 columns');
  }
  const index = LEDGER_COLUMNS.map(name => table.columns.findIndex(c => c && c.name === name));
  if (index.some(i => i < 0)) throw ledgerFail('a required column is missing');

  const firstAccount = FAMILY_ORDER.indexOf(step.family) * 6 + 1;
  const cells = new Set();
  const units = new Map();
  const slots = new Set();
  const out = [];
  const labels = new Map();
  // Generator signs: Income and Fees are nonnegative, the other families nonpositive.
  const positive = step.family === 'Income' || step.family === 'Fees';
  const budget = `FY${month.slice(0, 4)}-Budget-v1`;
  let actualSum = 0;
  let planSum = 0;
  for (const row of table.rows) {
    if (!Array.isArray(row) || row.length !== LEDGER_COLUMNS.length) throw ledgerFail('a row is malformed');
    const [m, run, family, unit, region, channel, account, label, actual, plan, actualRef, planRef, bud] =
      index.map(i => row[i]);
    if (m !== month || run !== runId || family !== step.family) throw ledgerFail('a row is outside the requested month, run or family');
    if (typeof unit !== 'string' || !UNIT.test(unit) || typeof account !== 'string' || !ACCOUNT.test(account)) {
      throw ledgerFail('a unit or account id is invalid');
    }
    const n = Number(account.slice(3));
    if (n < firstAccount || n >= firstAccount + 6) throw ledgerFail('an account does not belong to the family');
    if (!REGIONS.includes(region) || !CHANNELS.includes(channel) || !label128(label)) throw ledgerFail('unit attributes are invalid');
    const slot = `${region}/${channel}`;
    if (units.has(unit) ? units.get(unit) !== slot : slots.has(slot)) throw ledgerFail('unit attributes are inconsistent');
    units.set(unit, slot);
    slots.add(slot);
    const cell = `${unit}|${account}`;
    if (cells.has(cell)) throw ledgerFail('a unit and account cell is duplicated');
    cells.add(cell);
    if (labels.has(account) && labels.get(account) !== label) throw ledgerFail('an account label differs between units');
    labels.set(account, label);
    if (![actual, plan].every(isCents) || !isCents(actual - plan)) throw ledgerFail('cents values are invalid');
    if (positive ? actual < 0 || plan < 0 : actual > 0 || plan > 0) throw ledgerFail('a cents value has the wrong sign for the family');
    if (actualRef !== `actual-${month}-${unit}-${account}` || planRef !== `plan-${month}-${unit}-${account}`) {
      throw ledgerFail('source references do not match the cell');
    }
    if (bud !== budget) throw ledgerFail('the budget version is not the approved one for the year');
    actualSum += actual;
    planSum += plan;
    if (!isCents(actualSum) || !isCents(planSum)) throw ledgerFail('totals are not safe integers');
    out.push({ unit, region, channel, account, label, actualCents: actual, planCents: plan, gapCents: actual - plan,
      actualRef, planRef, budget: bud });
  }
  if (units.size !== 16 || slots.size !== 16 || cells.size !== LEDGER_ROWS) throw ledgerFail('the cells are not 16 units by 6 accounts');
  if (actualSum !== step.actualCents || planSum !== step.planCents || actualSum - planSum !== step.gapCents) {
    throw ledgerFail('the cells do not reconcile to the family total');
  }
  return out.sort((a, b) => (`${a.unit}|${a.account}` < `${b.unit}|${b.account}` ? -1 : 1));
}

export async function readFamilyLedger(connector, month, runId, step) {
  if (typeof month !== 'string' || !MONTH.test(month)) {
    throw new Error('Finance month must be YYYY-MM between 2025-01 and 2026-12.');
  }
  if (typeof runId !== 'string' || !RUN_ID.test(runId)) throw ledgerFail('the run id is invalid');
  if (!step || !FAMILIES.includes(step.family) || ![step.actualCents, step.planCents, step.gapCents].every(isCents)) {
    throw ledgerFail('the family step is invalid');
  }
  let response;
  try {
    response = await connector.executeQuery({ query: buildLedgerQuery(month, step.family), resultSetRowCountLimit: LEDGER_ROWS + 1 });
  } catch {
    throw ledgerFail('the connector call failed');
  }
  return parseLedger(response, month, runId, step);
}

export async function readFinanceClose(connector, month) {
  if (typeof month !== 'string' || !MONTH.test(month)) {
    throw new Error('Finance month must be YYYY-MM between 2025-01 and 2026-12.');
  }
  let response;
  try {
    response = await connector.executeQuery({ query: buildQuery(month), resultSetRowCountLimit: FAMILIES.length + 1 });
  } catch {
    throw fail('the connector call failed');
  }
  return parse(response, month);
}
