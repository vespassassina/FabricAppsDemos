import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

// D43: readDecision against a deterministic mock connector. src/finance-client.mjs is bundled in memory
// with every SDK import faked, as in finance-client.test.mjs. Nothing reaches the network.
const SOURCE = fileURLToPath(new URL('../src/finance-client.mjs', import.meta.url));
const HOOK_KEY = '__depthConnectorTestHooks';
const hook = name => `globalThis[${JSON.stringify(HOOK_KEY)}].${name}`;
const MOCK_SOURCE = {
  '@microsoft/rayfin-auth': 'export const browserSession = () => ({});',
  '@microsoft/rayfin-auth-provider-fabric': `export const initEmbeddedAuth = (...a) => ${hook('initEmbeddedAuth')}(...a);
export const ensureSignedInWithFabric = () => { throw Error('unexpected popup'); };`,
  '@microsoft/rayfin-client': `export const RayfinClient = { create: (...a) => ${hook('create')}(...a) };
export const resolveRayfinConfig = () => ${hook('config')}();`,
  '@microsoft/rayfin-connector-fabric-semanticmodel': 'export const fabricSemanticModel = () => ({});',
  '@microsoft/rayfin-connectors': `export const connectorsService = (...a) => ${hook('connectorsService')}(...a);`,
};
const mockSdk = {
  name: 'mock-rayfin-sdk',
  setup(build) {
    build.onResolve({ filter: /^@microsoft\// }, args => args.path in MOCK_SOURCE
      ? { path: args.path, namespace: 'rayfin-mock' }
      : { errors: [{ text: `No mock for SDK import ${args.path}.` }] });
    build.onLoad({ filter: /.*/, namespace: 'rayfin-mock' }, args => ({ contents: MOCK_SOURCE[args.path], loader: 'js' }));
  },
};

const WORKSPACE = '11111111-2222-4333-8444-555555555555';
const ITEM = '66666666-7777-4888-8999-aaaaaaaaaaaa';
const FIELDS = ['ordinal', 'period', 'segment', 'entity', 'metric', 'unit', 'baseline', 'scenario', 'evidence', 'sourcekey'];
const rowOf = n => [n, '2026-11', 'All', `Entity ${n}`, 'Cost', 'EUR', n === 2 ? null : 0, n * 1.5, 'Synthetic evidence', `K-${n}`];
const tableOf = (count = 6, names = FIELDS.map(f => `Decision[${f}]`)) => ({
  columns: names.map(name => ({ name })),
  rows: Array.from({ length: count }, (_, i) => rowOf(i + 1)),
});

let world;
let readDecision;
const hooks = {
  config: () => ({
    baseUrl: '/', publishableKey: 'test-key',
    runtimeConfig: { workspaceId: WORKSPACE, itemId: ITEM, portalUrl: 'https://app.fabric.microsoft.com' },
  }),
  connectorsService(options) {
    world.connectors.push(Object.keys(options.configs));
    return Object.fromEntries(Object.keys(options.configs).map(name => [name, {
      executeQuery: async input => { world.queries.push(input); return world.query(input); },
    }]));
  },
  create: options => ({
    auth: { getSession: () => world.session },
    connectors: options.services.connectors,
    dispose: () => { world.disposed += 1; },
  }),
  initEmbeddedAuth: async () => world.session,
};
const reset = () => {
  world = {
    connectors: [], queries: [], disposed: 0,
    session: { isAuthenticated: true, isAnonymous: false, user: { id: 'viewer' } },
    query: () => ({ status: 'success', table: tableOf() }),
  };
};

before(async () => {
  globalThis[HOOK_KEY] = hooks;
  const built = await esbuild.build({
    entryPoints: [SOURCE], bundle: true, write: false, format: 'esm', platform: 'browser', logLevel: 'silent', plugins: [mockSdk],
  });
  ({ readDecision } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`));
});
beforeEach(() => {
  globalThis.window = { location: { origin: 'https://gallery.example.test' } };
  reset();
});
afterEach(() => { delete globalThis.window; });
after(() => { delete globalThis[HOOK_KEY]; });

const IDS = Array.from({ length: 22 }, (_, i) => String(i + 1).padStart(2, '0'));

test('depth connector: each of the 22 experiences reads its own semantic connector, bounded', async () => {
  for (const id of IDS) {
    reset();
    const rows = await readDecision(id);
    assert.equal(rows.length, 6, id);
    assert.deepEqual(world.connectors, [[id === '01' ? 'finance' : `demo${id}`]], `connector for ${id}`);
    assert.equal(world.queries.length, 1);
    assert.match(world.queries[0].query, /TOPN\(501, 'Decision', 'Decision'\[ordinal\], ASC\)/);
    assert.equal(world.queries[0].resultSetRowCountLimit, 501);
    assert.equal(world.disposed, 1, 'session disposed');
  }
});

test('depth connector: nulls are preserved and zero stays zero', async () => {
  const rows = await readDecision('03');
  assert.equal(rows[1].baseline, null);
  assert.equal(rows[0].baseline, 0);
});

test('depth connector: column order does not matter, names must match', async () => {
  world.query = () => {
    const names = [...FIELDS].reverse();
    const table = tableOf(6, names.map(f => `Decision[${f}]`));
    table.rows = table.rows.map(row => [...row].reverse());
    return { status: 'success', table };
  };
  assert.equal((await readDecision('02'))[0].sourcekey, 'K-1');
  world.query = () => ({ status: 'success', table: tableOf(6, FIELDS.map(f => `Decision[${f === 'unit' ? 'units' : f}]`)) });
  await assert.rejects(readDecision('02'), error => error.stage === 'decode');
});

test('depth connector: live PascalCase column names decode to lowercase row keys', async () => {
  const pascal = f => f === 'sourcekey' ? 'SourceKey' : f[0].toUpperCase() + f.slice(1);
  world.query = () => ({ status: 'success', table: tableOf(6, FIELDS.map(f => `Decision[${pascal(f)}]`)) });
  const rows = await readDecision('07');
  assert.deepEqual(Object.keys(rows[0]), FIELDS);
  assert.equal(rows[0].sourcekey, 'K-1');
  assert.equal(rows[1].baseline, null);
  // Two columns that differ only by case are ambiguous and refused.
  world.query = () => ({ status: 'success', table: tableOf(6, FIELDS.map((f, i) => `Decision[${i === 9 ? 'Ordinal' : pascal(f)}]`)) });
  await assert.rejects(readDecision('07'), error => error.stage === 'decode');
});

test('depth connector: invalid ids never reach a connector', async () => {
  for (const id of ['00', '23', '1', 1, null, undefined, '../x', 'demo03', '03 ']) {
    await assert.rejects(readDecision(id), Error, String(id));
  }
  assert.equal(world.connectors.length, 0);
});

test('depth connector: 501 rows, too few rows, an unsuccessful status and a thrown query all fail visibly with no fallback', async () => {
  const cases = {
    surplus: () => ({ status: 'success', table: tableOf(501) }),
    short: () => ({ status: 'success', table: tableOf(5) }),
    unsuccessful: () => ({ status: 'error' }),
    thrown: () => { throw Object.assign(new Error('secret token leaked'), { status: 500 }); },
  };
  for (const [name, query] of Object.entries(cases)) {
    reset();
    world.query = query;
    const error = await readDecision('05').then(() => null, caught => caught);
    assert.ok(error instanceof Error, name);
    assert.ok(['query', 'decode'].includes(error.stage), name);
    assert.ok(!/secret|token/.test(error.message), `${name}: message must be fixed text`);
    assert.equal(world.disposed, 1, `${name}: disposed`);
  }
});

test('depth connector: a signed-out session is refused before querying', async () => {
  world.session = { isAuthenticated: false };
  await assert.rejects(readDecision('04'), Error);
  assert.equal(world.queries.length, 0);
});
