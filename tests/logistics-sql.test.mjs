import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

// Red tests for the approved Demo 05 repair. Journeys and History are read through
// the opt-in logisticsSql option, which routes to the discovered connector
// `logisticssql` and runs select([...]).orderBy(...).first(n).execute() on the
// lower-case SQL entities. Without the option, the current semantic-model route is
// unchanged. Nothing reaches Fabric; the SDK is replaced by hook-based fakes.
const SOURCE = fileURLToPath(new URL('../src/finance-client.mjs', import.meta.url));
const APP = fileURLToPath(new URL('../src/app.mjs', import.meta.url));
const BRIEFING = fileURLToPath(new URL('../src/briefing.mjs', import.meta.url));
const METADATA = fileURLToPath(new URL('./fixtures/logistics-sql-metadata.json', import.meta.url));
const HOOK_KEY = '__logisticsSqlTestHooks';
const hook = name => `globalThis[${JSON.stringify(HOOK_KEY)}].${name}`;
const MOCK_SOURCE = {
  '@microsoft/rayfin-auth': `export const browserSession = (...args) => ${hook('browserSession')}(...args);`,
  '@microsoft/rayfin-auth-provider-fabric': `export const initEmbeddedAuth = (...args) => ${hook('initEmbeddedAuth')}(...args);
export const ensureSignedInWithFabric = () => { throw Error('unexpected popup'); };`,
  '@microsoft/rayfin-client': [
    `export const RayfinClient = { create: (...args) => ${hook('createRayfinClient')}(...args) };`,
    `export const resolveRayfinConfig = (...args) => ${hook('resolveRayfinConfig')}(...args);`,
  ].join('\n'),
  '@microsoft/rayfin-connector-fabric-semanticmodel': `export const fabricSemanticModel = (...args) => ${hook('fabricSemanticModel')}(...args);`,
  '@microsoft/rayfin-connectors': `export const connectorsService = (...args) => ${hook('connectorsService')}(...args);`,
};

const mockSdk = {
  name: 'mock-rayfin-sdk',
  setup(build) {
    build.onResolve({ filter: /^@microsoft\// }, args => {
      if (!(args.path in MOCK_SOURCE)) {
        return { errors: [{ text: `No mock for SDK import ${args.path}. Add a fake before testing it.` }] };
      }
      return { path: args.path, namespace: 'rayfin-mock' };
    });
    build.onLoad({ filter: /.*/, namespace: 'rayfin-mock' }, args => ({
      contents: MOCK_SOURCE[args.path],
      loader: 'js',
    }));
  },
};

// Synthetic values only. No live Fabric identifiers, keys, hosts or tenants appear here.
const ORIGIN = 'https://gallery.example.test';
const PORTAL = 'https://app.fabric.microsoft.com';
const KEY = 'test-publishable-key-0005';
const WORKSPACE = '11111111-2222-4333-8444-555555555555';
const ITEM = '66666666-7777-4888-8999-aaaaaaaaaaaa';
const TENANT = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
const BACKEND_BASE = `https://swedencentral.pbidedicated.windows.net/v1/tenants/${TENANT}/workspaces/${WORKSPACE}/appbackends/${ITEM}/BaaSService/`;
const BROWSER_SESSION = { kind: 'browser-session' };
const FABRIC_MODEL = { kind: 'fabric-semantic-model' };
const LOGISTICS = 'logisticssql';
const OPT_IN = { logisticsSql: true };
const TEST_OPTS = { timeout: 5000 };
const IDENTIFIER = /^[a-z][a-z0-9]*$/;

const viewerSession = (id = 'viewer-one') => ({ isAuthenticated: true, isAnonymous: false, user: { id } });

// Synthetic SQL tables, shaped like the discovered metadata: lower-case names, bigint numbers,
// varchar text, every column nullable, no keys. Journeys has six rows; EstimateHours is the
// nullable journey value in the current decoder and is null in one row.
const JOURNEY_ROWS = [
  ['SH-1001', 'Singapore', 'Dubai', 72, 70, 4, 3],
  ['SH-1002', 'Dubai', 'Durban', 96, null, 0, 1],
  ['SH-1003', 'Durban', 'Lagos', 120, 118, -2, 5],
  ['SH-1004', 'Lagos', 'Singapore', 48, 50, 0, 0],
  ['SH-1005', 'Singapore', 'Lagos', 200, 199, 1, 2],
  ['SH-1006', 'Dubai', 'Singapore', 24, 26, -1, 4],
];
const JOURNEY_GOLDEN = JOURNEY_ROWS.map((row, ordinal) => ({
  Ordinal: ordinal,
  Shipment: row[0],
  Origin: row[1],
  Destination: row[2],
  PromiseHours: row[3],
  EstimateHours: row[4],
  SlackHours: row[5],
  RevisionHours: row[6],
}));

// History: 24 periods x 4 categories = 96 rows. Keys point into dimperiod and dimcategory.
const CATEGORIES = ['Singapore', 'Dubai', 'Durban', 'Lagos'];
const HISTORY_COUNT = 96;
const periodLabel = index => `${2025 + Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`;

const journeyRows = () => JOURNEY_ROWS.map((row, ordinal) => [ordinal, ...row]);
const historyRows = () => Array.from({ length: HISTORY_COUNT }, (_, o) => [o, Math.floor(o / 4) + 1, o % 4 + 1, (o * 7) % 9 + 1, 4]);
const periodRows = () => Array.from({ length: 24 }, (_, i) => [i + 1, periodLabel(i)]);
const categoryRows = () => CATEGORIES.map((name, i) => [i + 1, name]);

// Fresh copies per test. Column names are the discovered metadata names.
const freshTables = () => ({
  journeys: {
    columns: ['ordinal', 'shipment', 'origin', 'destination', 'promisehours', 'estimatehours', 'slackhours', 'revisionhours'],
    rows: journeyRows(),
  },
  history: { columns: ['ordinal', 'periodkey', 'categorykey', 'value', 'target'], rows: historyRows() },
  dimperiod: { columns: ['periodkey', 'period'], rows: periodRows() },
  dimcategory: { columns: ['categorykey', 'category'], rows: categoryRows() },
});

let world;
let readLake;
let readHistory;

function resetWorld() {
  world = {
    config: {
      baseUrl: BACKEND_BASE,
      publishableKey: KEY,
      runtimeConfig: {
        apiUrl: BACKEND_BASE, publishableKey: KEY, workspaceId: WORKSPACE,
        itemId: ITEM, portalUrl: PORTAL, tenantId: TENANT,
      },
    },
    handoffCalls: [],
    session: { isAuthenticated: false },
    auth: { getSession: () => world.session },
    clientCreates: [],
    connectorsOptions: [],
    // Every call on any connector, in order: { connector, entity, op, select, orderBy, first }.
    operations: [],
    onOperation: null,
    tables: freshTables(),
    logisticsError: null,
  };
}

const hooks = {
  async resolveRayfinConfig() {
    return world.config;
  },
  browserSession() {
    return BROWSER_SESSION;
  },
  fabricSemanticModel() {
    return FABRIC_MODEL;
  },
  connectorsService(options) {
    world.connectorsOptions.push(options);
    return Object.fromEntries(Object.keys(options.configs).map(name => [name, connectorFor(name)]));
  },
  createRayfinClient(options) {
    world.clientCreates.push(options);
    return {
      auth: world.auth,
      connectors: options.services.connectors,
      dispose() {},
    };
  },
  initEmbeddedAuth(_auth, options) {
    world.handoffCalls.push(options);
    world.session = viewerSession();
    return world.session;
  },
};

// A connector exposes one builder per entity. Only the select/orderBy/first/execute chain
// is a read. Any executeQuery access is recorded and refused.
function connectorFor(name) {
  return new Proxy({}, {
    get(_target, entity) {
      if (typeof entity !== 'string') return undefined;
      if (entity === 'executeQuery') {
        return () => {
          world.operations.push({ connector: name, entity, op: 'executeQuery' });
          return Promise.reject(new Error('executeQuery is not permitted for this read'));
        };
      }
      return queryFrom(name, entity);
    },
  });
}

function queryFrom(connector, entity) {
  const state = { steps: [], select: undefined, orderBy: undefined, first: undefined };
  const chain = {
    select(columns) {
      state.steps.push('select');
      state.select = columns;
      return chain;
    },
    orderBy(...keys) {
      state.steps.push('orderBy');
      state.orderBy = keys;
      return chain;
    },
    first(n) {
      state.steps.push('first');
      state.first = n;
      return chain;
    },
    execute() {
      state.steps.push('execute');
      return runChain(connector, entity, state);
    },
  };
  return chain;
}

// Honours select and first(n) as a SQL engine would, so a read capped at count+1 returns the extra row.
async function runChain(connector, entity, state) {
  world.operations.push({
    connector, entity, op: [entity, ...state.steps].join('.'), select: state.select, orderBy: state.orderBy, first: state.first,
  });
  if (world.onOperation) world.onOperation(connector, entity);
  if (connector === LOGISTICS && world.logisticsError) throw world.logisticsError;
  const table = world.tables[entity];
  if (!table) throw new Error(`fake SQL has no table ${entity}`);
  const names = Array.isArray(state.select) ? state.select : table.columns;
  const indexes = names.map(name => {
    const index = table.columns.indexOf(name);
    if (index < 0) throw new Error(`fake SQL has no column ${name}`);
    return index;
  });
  const limit = Number.isSafeInteger(state.first) ? state.first : table.rows.length;
  // The SDK's execute() resolves to a plain array of projected row objects, keyed by field name.
  return table.rows.slice(0, limit).map(row => Object.fromEntries(names.map((name, k) => [name, row[indexes[k]]])));
}

const sqlReads = () => world.operations.filter(o => o.connector === LOGISTICS && o.op.endsWith('.execute'));
const readEntities = () => [...new Set(sqlReads().map(o => o.entity))].sort();
const executeQueryCalls = () => world.operations.filter(o => o.op.includes('executeQuery'));

// The opted-in read may only use the SQL connector. Checked before the outcome, so a
// missing route is the first red reason reported.
function assertSqlOnly() {
  assert.ok(sqlReads().length >= 1,
    `Demo 05 must read through connector ${LOGISTICS}; saw connectors ${JSON.stringify(world.operations.map(o => o.connector))}`);
  assert.deepEqual(executeQueryCalls().map(o => o.connector), [],
    'Demo 05 must never call executeQuery on any connector, and must not fall back to it');
}

function assertReadsOnly(entities) {
  assertSqlOnly();
  assert.deepEqual(readEntities(), [...entities].sort(),
    `Demo 05 must read exactly these SQL entities: ${JSON.stringify(entities)}; saw ${JSON.stringify(readEntities())}`);
}

const settle = promise => promise.then(value => ({ value }), error => ({ error }));

// A rejection must be the deliberate refusal from the client, not a stray crash.
function assertRefused(outcome, label) {
  assert.equal(outcome.value, undefined,
    `${label} must reject; it resolved with ${Array.isArray(outcome.value) ? `${outcome.value.length} rows` : typeof outcome.value}`);
  assert.ok(outcome.error instanceof Error, `${label} must reject with an Error`);
  assert.match(outcome.error.message, /^Finance client unavailable: /, `${label} must refuse with the client's fixed message`);
}

before(async () => {
  globalThis[HOOK_KEY] = hooks;
  const built = await esbuild.build({
    entryPoints: [SOURCE],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    logLevel: 'silent',
    plugins: [mockSdk],
  });
  const code = built.outputFiles[0].text;
  ({ readLake, readHistory } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`));
});

beforeEach(() => {
  globalThis.window = { location: { origin: ORIGIN } };
  resetWorld();
});

afterEach(() => {
  delete globalThis.window;
});

after(() => {
  delete globalThis[HOOK_KEY];
});

// Opt-in routing and decoded shapes.

test('readLake("05", { logisticsSql: true }) configures the logisticssql connector under the browser session', TEST_OPTS, async () => {
  await settle(readLake('05', OPT_IN));
  assert.equal(world.connectorsOptions.length, 1, 'one connectorsService must be built for the read');
  assert.ok(Object.hasOwn(world.connectorsOptions[0].configs, LOGISTICS),
    `connectorsService must configure ${LOGISTICS}; configured: ${JSON.stringify(Object.keys(world.connectorsOptions[0].configs))}`);
  assert.equal(world.clientCreates[0].auth, BROWSER_SESSION, 'the read must run under the delegated browser session');
});

test('readLake("05", { logisticsSql: true }) reads only the journeys entity through the SQL chain', TEST_OPTS, async () => {
  await readLake('05', OPT_IN);
  assertReadsOnly(['journeys']);
});

test('readLake("05", { logisticsSql: true }) returns the six golden journey rows', TEST_OPTS, async () => {
  const rows = await readLake('05', OPT_IN);
  assertReadsOnly(['journeys']);
  assert.deepEqual(rows, JOURNEY_GOLDEN);
});

test('the journey chain selects the lower-case columns in order, orders by ordinal and caps first(n)', TEST_OPTS, async () => {
  await readLake('05', OPT_IN);
  assertSqlOnly();
  const read = sqlReads().find(o => o.entity === 'journeys');
  assert.ok(read, 'a journeys read must run');
  assert.equal(read.op, 'journeys.select.orderBy.first.execute', 'the chain must be select, orderBy, first, execute');
  assert.deepEqual(read.select, world.tables.journeys.columns, 'select must name the eight lower-case journey columns in order');
  assert.deepEqual(read.orderBy, [{ ordinal: 'asc' }], 'orderBy must be the SDK object { ordinal: "asc" }');
  assert.ok(Number.isSafeInteger(read.first) && read.first >= 6 && read.first <= 1000,
    `first(n) must be a bounded count of at least six rows; saw ${read.first}`);
});

test('every SQL select identifier is lower-case and unbracketed', TEST_OPTS, async () => {
  await readLake('05', OPT_IN);
  assertSqlOnly();
  for (const read of sqlReads()) {
    for (const name of read.select ?? []) {
      assert.match(name, IDENTIFIER, `select name ${JSON.stringify(name)} on ${read.entity} must be a lower-case identifier`);
    }
  }
});

test('readHistory("05", { logisticsSql: true }) reads only history and its two dimensions through the SQL chain', TEST_OPTS, async () => {
  await readHistory('05', OPT_IN);
  assertReadsOnly(['history', 'dimperiod', 'dimcategory']);
});

test('readHistory("05", { logisticsSql: true }) returns the 96 golden history rows with text period and category', TEST_OPTS, async () => {
  const rows = await readHistory('05', OPT_IN);
  assertReadsOnly(['history', 'dimperiod', 'dimcategory']);
  assert.equal(rows.length, HISTORY_COUNT);
  assert.deepEqual(rows[0], { period: '2025-01', category: 'Singapore', value: 1, target: 4 });
  assert.deepEqual(rows[95], { period: '2026-12', category: 'Lagos', value: 9, target: 4 });
  assert.equal(rows.reduce((sum, row) => sum + row.value, 0), 480);
});

// Without the option the current semantic-model route is unchanged.

test('readLake("05") without the option does not configure or read logisticssql', TEST_OPTS, async () => {
  await settle(readLake('05'));
  for (const options of world.connectorsOptions) {
    assert.equal(Object.hasOwn(options.configs, LOGISTICS), false, 'the opt-in connector must not be configured by default');
  }
  assert.equal(sqlReads().length, 0, 'the default read must not reach the SQL connector');
});

test('readHistory("05") without the option does not configure or read logisticssql', TEST_OPTS, async () => {
  await settle(readHistory('05'));
  for (const options of world.connectorsOptions) {
    assert.equal(Object.hasOwn(options.configs, LOGISTICS), false, 'the opt-in connector must not be configured by default');
  }
  assert.equal(sqlReads().length, 0, 'the default history read must not reach the SQL connector');
});

// No fallback: a failed SQL read must reject without any executeQuery retry or probe.

test('readLake("05", { logisticsSql: true }) rejects when the SQL read fails and does not fall back', TEST_OPTS, async () => {
  world.logisticsError = Object.assign(new Error('Fabric HTTP 500'), { status: 500 });
  const outcome = await settle(readLake('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'readLake("05") with logisticsSql');
});

test('readHistory("05", { logisticsSql: true }) rejects when the SQL read fails and does not fall back', TEST_OPTS, async () => {
  world.logisticsError = Object.assign(new Error('Fabric HTTP 500'), { status: 500 });
  const outcome = await settle(readHistory('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'readHistory("05") with logisticsSql');
});

test('readLake("05", { logisticsSql: true, diagnose: true }) runs no executeQuery probe after a SQL failure', TEST_OPTS, async () => {
  world.logisticsError = Object.assign(new Error('Fabric HTTP 500'), { status: 500 });
  const outcome = await settle(readLake('05', { ...OPT_IN, diagnose: true }));
  assertSqlOnly();
  assertRefused(outcome, 'readLake("05") with logisticsSql and diagnose');
});

// Journey decoder refusals on the SQL table. Each must reject and return no rows.

test('readLake("05", { logisticsSql: true }) rejects an incomplete journey table of five rows', TEST_OPTS, async () => {
  world.tables.journeys.rows = world.tables.journeys.rows.slice(0, 5);
  const outcome = await settle(readLake('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'five-row journey table');
});

test('readLake("05", { logisticsSql: true }) rejects an oversized journey table with one extra row', TEST_OPTS, async () => {
  world.tables.journeys.rows.push([6, 'SH-1007', 'Lagos', 'Dubai', 60, 58, 2, 1]);
  const outcome = await settle(readLake('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'seven-row journey table');
});

test('readLake("05", { logisticsSql: true }) rejects a shipment text value over 500 characters', TEST_OPTS, async () => {
  world.tables.journeys.rows[0][1] = 'S'.repeat(501);
  const outcome = await settle(readLake('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'oversized shipment text');
});

test('readLake("05", { logisticsSql: true }) rejects markup characters in a text value', TEST_OPTS, async () => {
  world.tables.journeys.rows[2][2] = '<script>';
  const outcome = await settle(readLake('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'markup origin');
});

test('readLake("05", { logisticsSql: true }) rejects a duplicate ordinal', TEST_OPTS, async () => {
  world.tables.journeys.rows[3][0] = 2;
  const outcome = await settle(readLake('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'duplicate ordinal');
});

test('readLake("05", { logisticsSql: true }) rejects a numeric hours value sent as a string', TEST_OPTS, async () => {
  world.tables.journeys.rows[0][4] = '72';
  const outcome = await settle(readLake('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'string hours');
});

test('readLake("05", { logisticsSql: true }) rejects a non-finite promise value', TEST_OPTS, async () => {
  world.tables.journeys.rows[2][4] = Infinity;
  const outcome = await settle(readLake('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'infinite promise hours');
});

test('readLake("05", { logisticsSql: true }) rejects null in a non-nullable slack value', TEST_OPTS, async () => {
  world.tables.journeys.rows[1][6] = null;
  const outcome = await settle(readLake('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'null slack hours');
});

// History decoder and join refusals.

test('readHistory("05", { logisticsSql: true }) rejects an incomplete history table of 95 rows', TEST_OPTS, async () => {
  world.tables.history.rows = world.tables.history.rows.slice(0, 95);
  const outcome = await settle(readHistory('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, '95-row history table');
});

test('readHistory("05", { logisticsSql: true }) rejects an oversized history table of 97 rows', TEST_OPTS, async () => {
  world.tables.history.rows.push([96, 1, 1, 1, 4]);
  const outcome = await settle(readHistory('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, '97-row history table');
});

test('readHistory("05", { logisticsSql: true }) rejects a history row whose period key is not in dimperiod', TEST_OPTS, async () => {
  world.tables.history.rows[5][1] = 25;
  const outcome = await settle(readHistory('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'unmatched period key');
});

test('readHistory("05", { logisticsSql: true }) rejects a duplicate period and category pair', TEST_OPTS, async () => {
  world.tables.history.rows[1][2] = 1;
  const outcome = await settle(readHistory('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'duplicate history period and category');
});

test('readHistory("05", { logisticsSql: true }) rejects a fractional history value', TEST_OPTS, async () => {
  world.tables.history.rows[0][3] = 1.5;
  const outcome = await settle(readHistory('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'fractional history value');
});

// The viewer changing during the read must reject the read, not return rows.

test('readLake("05", { logisticsSql: true }) rejects when the viewer changes during the SQL read', TEST_OPTS, async () => {
  world.onOperation = () => {
    world.session = viewerSession('viewer-two');
  };
  const outcome = await settle(readLake('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'readLake("05") after a session change');
});

test('readHistory("05", { logisticsSql: true }) rejects when the viewer changes during the SQL read', TEST_OPTS, async () => {
  world.onOperation = () => {
    world.session = viewerSession('viewer-two');
  };
  const outcome = await settle(readHistory('05', OPT_IN));
  assertSqlOnly();
  assertRefused(outcome, 'readHistory("05") after a session change');
});

// Production callers must enable the option for Demo 05. Source checks, because the
// callers are DOM-bound; the reviewer must confirm each call is limited to id '05'.

test('app.mjs reads the entry through one route that passes logisticsSql only for Demo 05', () => {
  const source = readFileSync(APP, 'utf8');
  const calls = source.match(/readLake\(entry\.id[^;]*\)/g) ?? [];
  assert.equal(calls.length, 1, 'app.mjs must read the entry through a single readLake route');
  assert.match(calls[0], /\{\s*logisticsSql:\s*entry\.id === '05'\s*\}/,
    `app.mjs call ${calls[0]} must pass logisticsSql: entry.id === '05'`);
  assert.doesNotMatch(source, /diagnose\s*:\s*true/, 'app.mjs must not keep a diagnostic retry on the Demo 05 route');
});

test('briefing.mjs passes logisticsSql to every Demo 05 readLake and readHistory call site', () => {
  const source = readFileSync(BRIEFING, 'utf8');
  const calls = source.match(/(?:readLake|readHistory)\(id[^;]*\)/g) ?? [];
  const sites = calls.filter(call => !/options/.test(call));
  assert.equal(sites.length, 3, 'briefing.mjs must keep its three id-based call sites');
  for (const call of sites) {
    assert.match(call, /logisticsSql/, `briefing.mjs call ${call} must pass the logisticsSql option for Demo 05`);
  }
});

// Metadata confirmation: the fixture matches the discovered SQL metadata.

test('discovered metadata is lower-case, bigint for numbers, varchar for text and keyless with nullable columns', () => {
  const metadata = JSON.parse(readFileSync(METADATA, 'utf8'));
  const tables = metadata.schemas.flatMap(schema => schema.tables);
  assert.deepEqual(tables.map(table => table.tableName).sort(), ['dimcategory', 'dimperiod', 'history', 'journeys']);
  for (const table of tables) {
    assert.match(table.tableName, IDENTIFIER, `table ${table.tableName} must be lower-case`);
    assert.equal(Object.keys(table).some(key => /key/i.test(key) && key !== 'tableName'), false, `table ${table.tableName} must not declare a key`);
    for (const column of table.columns) {
      assert.match(column.columnName, IDENTIFIER, `column ${column.columnName} must be lower-case`);
      assert.ok(['bigint', 'varchar'].includes(column.dataType), `column ${column.columnName} must be bigint or varchar, not ${column.dataType}`);
      assert.equal(column.isNullable, true, `column ${column.columnName} must be nullable`);
      assert.equal(Object.keys(column).some(key => /key|primary/i.test(key) && key !== 'columnName' && key !== 'dataType'), false, `column ${column.columnName} must not be a key`);
    }
  }
});

test('fake SQL tables use exactly the discovered column names', () => {
  const metadata = JSON.parse(readFileSync(METADATA, 'utf8'));
  const byName = Object.fromEntries(metadata.schemas[0].tables.map(table => [table.tableName, table.columns.map(c => c.columnName)]));
  const fixtures = freshTables();
  for (const name of Object.keys(fixtures)) {
    assert.deepEqual(fixtures[name].columns, byName[name], `fixture ${name} must match the discovered columns`);
  }
});
