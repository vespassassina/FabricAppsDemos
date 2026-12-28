import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

// src/finance-client.mjs is bundled in memory with every @microsoft/* SDK import
// replaced by a fake. The fakes call hooks that this file sets per test, so the
// production code is not injected and nothing is written to disk or sent to a
// cloud service. An SDK import without a mock fails the build instead of loading
// the real package.
const SOURCE = fileURLToPath(new URL('../src/finance-client.mjs', import.meta.url));
const HOOK_KEY = '__financeClientTestHooks';
const hook = name => `globalThis[${JSON.stringify(HOOK_KEY)}].${name}`;
const MOCK_SOURCE = {
  '@microsoft/rayfin-auth': `export const browserSession = (...args) => ${hook('browserSession')}(...args);`,
  '@microsoft/rayfin-auth-provider-fabric': [
    `export const initEmbeddedAuth = (...args) => ${hook('initEmbeddedAuth')}(...args);`,
    `export const ensureSignedInWithFabric = (...args) => ${hook('ensureSignedInWithFabric')}(...args);`,
  ].join('\n'),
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

// Synthetic values only. No live Fabric identifiers, keys or tenants appear here.
const ORIGIN = 'https://gallery.example.test';
const PORTAL = 'https://app.fabric.microsoft.com';
const KEY = 'test-publishable-key-0001';
const WORKSPACE = '11111111-2222-4333-8444-555555555555';
const ITEM = '66666666-7777-4888-8999-aaaaaaaaaaaa';
const TENANT = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
const RUN = 'a1b2c3d4e5f60718';
const BROWSER_SESSION = { kind: 'browser-session' };
const FABRIC_MODEL = { kind: 'fabric-semantic-model' };
const TEST_OPTS = { timeout: 5000 };
// Stands in for a parent frame's WindowProxy: any object that is not the window itself.
const PARENT_WINDOW = { name: 'parent-frame' };

// Matches the signed-in OpaqueSession shape: isAnonymous and user.id are present.
const viewerSession = (id = 'viewer-one') => ({ isAuthenticated: true, isAnonymous: false, user: { id } });

// Six families, seven columns, one closed run. Matches the shape finance-read accepts.
const COLUMNS = ['Account[family]', '[Run]', '[Closed]', '[Actual]', '[Plan]', '[Gap]', '[Order]'];
const ROWS = [
  ['Costs', RUN, true, 1000, 1200, -200, 3],
  ['Fees', RUN, true, 500, 450, 50, 1],
  ['Income', RUN, true, 9000, 8800, 200, 2],
  ['Operating', RUN, true, 300, 300, 0, 4],
  ['Payroll', RUN, true, 2500, 2600, -100, 5],
  ['Rebates', RUN, true, 75, 60, 15, 6],
];

function validResponse() {
  return {
    status: 'success',
    table: { columns: COLUMNS.map(name => ({ name })), rows: ROWS.map(row => [...row]) },
    requestId: 'req-1',
  };
}

// Mirrors the shape of resolveRayfinConfig: top-level key and baseUrl, plus runtimeConfig.
function resolved(overrides = {}) {
  const runtimeConfig = {
    apiUrl: `https://swedencentral.pbidedicated.windows.net/v1/tenants/${TENANT}/workspaces/${WORKSPACE}/appbackends/${ITEM}/BaaSService/`,
    publishableKey: KEY,
    workspaceId: WORKSPACE,
    itemId: ITEM,
    portalUrl: PORTAL,
    tenantId: TENANT,
    ...overrides,
  };
  return { baseUrl: runtimeConfig.apiUrl, publishableKey: runtimeConfig.publishableKey, runtimeConfig };
}

let world;
let createFinanceClient;
let readLake;

function resetWorld(configOverrides = {}) {
  world = {
    config: resolved(configOverrides),
    resolveError: null,
    resolveArgs: [],
    handoffCalls: [],
    popupCalls: [],
    handoff: async () => {
      world.session = viewerSession();
      return world.session;
    },
    session: { isAuthenticated: false },
    auth: { getSession: () => world.session },
    clientCreates: [],
    createError: null,
    lastClient: null,
    disposeCount: 0,
    disposeError: null,
    connectorsOptions: [],
    connectorQueries: [],
    query: () => validResponse(),
  };
}

const hooks = {
  async resolveRayfinConfig(...args) {
    world.resolveArgs.push(args);
    if (world.resolveError) throw world.resolveError;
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
    const executeQuery = async input => {
      world.connectorQueries.push(input);
      return world.query(input);
    };
    // One entry per configured connector: finance, or demo05 for readLake('05').
    return Object.fromEntries(Object.keys(options.configs).map(name => [name, { executeQuery }]));
  },
  createRayfinClient(options) {
    if (world.createError) throw world.createError;
    world.clientCreates.push(options);
    const client = {
      auth: world.auth,
      connectors: options.services.connectors,
      dispose: () => {
        world.disposeCount += 1;
        if (world.disposeError) throw world.disposeError;
      },
    };
    world.lastClient = client;
    return client;
  },
  initEmbeddedAuth(auth, options) {
    world.handoffCalls.push({ auth, options });
    return world.handoff(auth, options);
  },
  // The user-gesture popup login. Recorded, never expected on page load: any call is an automatic popup.
  ensureSignedInWithFabric(auth, options) {
    world.popupCalls.push({ auth, options });
    return Promise.resolve(null);
  },
};

// The window mock from beforeEach has no top or self. These helpers set the two frame relationships explicitly.
function setTopLevelWindow() {
  window.self = window;
  window.top = window;
}

function setEmbeddedWindow() {
  window.self = window;
  window.top = PARENT_WINDOW;
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// Lets pending microtasks and immediate callbacks run without relying on timers.
const flush = () => new Promise(resolve => setImmediate(resolve));
async function settle() {
  for (let i = 0; i < 10; i += 1) await flush();
}

// A refusal is only meaningful if the same harness succeeds with valid values first.
// Otherwise a function that always throws would pass.
async function assertRefused(configOverrides) {
  resetWorld();
  await assert.doesNotReject(createFinanceClient());
  resetWorld(configOverrides);
  await assert.rejects(createFinanceClient(), Error);
  assert.equal(world.handoffCalls.length, 0, 'sign-in must not start with invalid configuration');
  assert.equal(world.clientCreates.length, 0, 'no client may be built with invalid configuration');
}

async function assertReadRefused(client) {
  const outcome = await client.readClose('2025-01').then(value => ({ value }), error => ({ error }));
  assert.ok(outcome.error instanceof Error, `readClose must reject; it resolved with ${JSON.stringify(outcome.value)}`);
  assert.equal(world.connectorQueries.length, 0, 'the connector must not be called');
}

function assertNoLeak(error, forbidden) {
  assert.ok(error instanceof Error, 'failure must reject with an Error');
  const text = `${error.name} ${error.message} ${String(error)} ${error.stack ?? ''}`;
  for (const token of forbidden) {
    assert.ok(!text.includes(token), `error text must not echo: ${token}`);
  }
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
  ({ createFinanceClient, readLake } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`));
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

test('createFinanceClient returns only after the embedded handoff authenticates the session', TEST_OPTS, async () => {
  resetWorld();
  const gate = deferred();
  world.handoff = async () => {
    await gate.promise;
    world.session = viewerSession();
    return world.session;
  };
  let settled = false;
  const pending = createFinanceClient().then(client => {
    settled = true;
    return client;
  });
  await settle();
  assert.equal(world.handoffCalls.length, 1, 'the embedded handoff must start during creation');
  assert.equal(settled, false, 'the client must not return before the handoff completes');

  gate.resolve();
  const client = await pending;
  assert.deepEqual(Object.keys(client).sort(), ['dispose', 'readClose', 'readDecision']);
  assert.deepEqual(world.resolveArgs, [[{}]], 'deployment values come from resolveRayfinConfig({})');
  // Supersedes the earlier same-origin-only expectation: the client uses the SDK-resolved backend base.
  assert.equal(world.clientCreates[0].baseUrl, world.config.baseUrl, 'the client must use the SDK-resolved backend base');
  assert.equal(world.clientCreates[0].publishableKey, KEY);
  assert.equal(world.clientCreates[0].auth, BROWSER_SESSION);
  assert.deepEqual(world.connectorsOptions[0].configs, { finance: { connector: 'fabric-semanticmodel' } });
  assert.equal(world.connectorsOptions[0].runtime.finance, FABRIC_MODEL);
  assert.equal(world.handoffCalls[0].auth, world.lastClient.auth, 'handoff must use the client auth');
  assert.deepEqual(world.handoffCalls[0].options, {
    workspaceId: WORKSPACE,
    projectId: ITEM,
    fabricPortalUrl: PORTAL,
    tenantId: TENANT,
    returnOrigin: ORIGIN,
  });
});

test('createFinanceClient refuses missing deployment values or publishable key before sign-in', TEST_OPTS, async t => {
  const cases = [
    ['workspace missing', { workspaceId: undefined }],
    ['workspace blank', { workspaceId: '' }],
    ['item missing', { itemId: undefined }],
    ['portal missing', { portalUrl: undefined }],
    ['key missing', { publishableKey: undefined }],
    ['key blank', { publishableKey: '   ' }],
  ];
  for (const [label, overrides] of cases) {
    await t.test(label, () => assertRefused(overrides));
  }
});

test('createFinanceClient refuses malformed workspace or item UUIDs before sign-in', TEST_OPTS, async t => {
  const cases = [
    ['workspace not a UUID', { workspaceId: 'not-a-uuid' }],
    ['workspace one digit short', { workspaceId: '11111111-2222-4333-8444-55555555555' }],
    ['workspace non-hex', { workspaceId: 'GGGGGGGG-2222-4333-8444-555555555555' }],
    ['item not a UUID', { itemId: 'not-a-uuid' }],
    ['item one digit long', { itemId: '66666666-7777-4888-8999-aaaaaaaaaaaaa' }],
  ];
  for (const [label, overrides] of cases) {
    await t.test(label, () => assertRefused(overrides));
  }
});

test('createFinanceClient accepts only the Fabric portal URL with an optional trailing slash', TEST_OPTS, async t => {
  for (const portalUrl of [PORTAL, `${PORTAL}/`]) {
    await t.test(`accepts ${portalUrl}`, async () => {
      resetWorld({ portalUrl });
      const client = await createFinanceClient();
      assert.equal(world.handoffCalls[0].options.fabricPortalUrl, portalUrl, 'the portal must pass through unchanged');
      client.dispose();
    });
  }
  const foreign = [
    'https://example.test',
    'http://app.fabric.microsoft.com',
    'https://app.fabric.microsoft.com.evil.test',
    'https://app.fabric.microsoft.com//',
    'https://app.fabric.microsoft.com/groups',
    'https://app.fabric.microsoft.com:8443',
    'app.fabric.microsoft.com',
  ];
  for (const portalUrl of foreign) {
    await t.test(`refuses ${portalUrl}`, () => assertRefused({ portalUrl }));
  }
});

test('createFinanceClient disposes the client and returns nothing when the handoff yields no session', TEST_OPTS, async t => {
  const failures = [
    ['null session', async () => null],
    ['unauthenticated session', async () => ({ isAuthenticated: false })],
    ['undefined session', async () => undefined],
    ['rejected handoff', async () => { throw new Error('handoff rejected'); }],
  ];
  for (const [label, handoff] of failures) {
    await t.test(label, async () => {
      resetWorld();
      await assert.doesNotReject(createFinanceClient());
      resetWorld();
      world.handoff = handoff;
      await assert.rejects(createFinanceClient(), Error);
      assert.equal(world.disposeCount, 1, 'a failed sign-in must dispose the client exactly once');
    });
  }
});

test('createFinanceClient errors never echo the underlying error, configuration or invalid value', TEST_OPTS, async t => {
  const secretHandoff = 'raw handoff SECRET-HANDOFF-5d1e token=SECRET-TOKEN-8a';
  const cases = [
    {
      label: 'handoff error',
      configOverrides: {},
      prepare: () => {
        world.handoff = async () => {
          throw new Error(secretHandoff);
        };
      },
      extra: ['SECRET-HANDOFF-5d1e', 'SECRET-TOKEN-8a'],
    },
    {
      label: 'configuration load error',
      configOverrides: {},
      prepare: () => {
        world.resolveError = new Error('raw config SECRET-CONFIG-3c');
      },
      extra: ['SECRET-CONFIG-3c'],
    },
    {
      label: 'invalid workspace value',
      configOverrides: { workspaceId: 'SECRET-BAD-ID-44' },
      prepare: () => {},
      extra: ['SECRET-BAD-ID-44'],
    },
  ];
  for (const { label, configOverrides, prepare, extra } of cases) {
    await t.test(label, async () => {
      resetWorld();
      await assert.doesNotReject(createFinanceClient());
      resetWorld(configOverrides);
      prepare();
      const forbidden = [KEY, WORKSPACE, ITEM, TENANT, PORTAL, ORIGIN, ...extra];
      const error = await createFinanceClient().then(
        () => assert.fail('creation must reject'),
        reason => reason,
      );
      assertNoLeak(error, forbidden);
    });
  }
});

test('a failed sign-in reports the sign-in failure when the SDK dispose throws', TEST_OPTS, async t => {
  const sentinel = 'raw dispose SECRET-DISPOSE-7f token=SECRET-TOKEN-9b';
  const cases = [
    ['rejected handoff', async () => { throw new Error('handoff rejected'); }, 'sign-in through Fabric failed'],
    ['null session', async () => null, 'sign-in through Fabric did not complete'],
  ];
  for (const [label, handoff, failure] of cases) {
    await t.test(label, async () => {
      resetWorld();
      await assert.doesNotReject(createFinanceClient());
      resetWorld();
      world.handoff = handoff;
      world.disposeError = new Error(sentinel);
      const error = await createFinanceClient().then(
        () => assert.fail('creation must reject'),
        reason => reason,
      );
      assert.equal(
        error.message,
        `Finance client unavailable: ${failure}. Check the Fabric deployment settings and reload.`,
        'the sign-in failure must win over the SDK dispose error',
      );
      assert.equal(error.cause, undefined, 'the failure must not expose a cause');
      assertNoLeak(error, [KEY, WORKSPACE, ITEM, TENANT, PORTAL, ORIGIN, 'SECRET-DISPOSE-7f', 'SECRET-TOKEN-9b']);
      assert.equal(world.disposeCount, 1, 'disposal must be attempted exactly once');
      assert.equal(world.connectorQueries.length, 0, 'no connector read may occur after a failed sign-in');
    });
  }
});

test('explicit dispose reports an actionable sanitized failure when the SDK dispose throws', TEST_OPTS, async () => {
  const sentinel = 'raw dispose SECRET-DISPOSE-7f token=SECRET-TOKEN-9b';
  resetWorld();
  const client = await createFinanceClient();
  world.disposeError = new Error(sentinel);
  let thrown;
  try {
    client.dispose();
  } catch (error) {
    thrown = error;
  }
  assert.ok(thrown instanceof Error, 'dispose must throw an Error when the SDK dispose throws');
  assert.match(
    thrown.message,
    /^Finance client unavailable: .+\. Check the Fabric deployment settings and reload\.$/,
    'the failure must be actionable and use the client failure format',
  );
  assert.equal(thrown.cause, undefined, 'the failure must not expose a cause');
  assertNoLeak(thrown, [KEY, WORKSPACE, ITEM, TENANT, PORTAL, ORIGIN, 'SECRET-DISPOSE-7f', 'SECRET-TOKEN-9b']);
  assert.equal(world.disposeCount, 1, 'disposal must be attempted exactly once');
  await assertReadRefused(client);
});

test('readClose refuses after the session is lost or the client is disposed', TEST_OPTS, async t => {
  await t.test('session lost', async () => {
    resetWorld();
    const client = await createFinanceClient();
    world.session = { isAuthenticated: false };
    await assertReadRefused(client);
  });
  await t.test('client disposed while still authenticated', async () => {
    resetWorld();
    const client = await createFinanceClient();
    client.dispose();
    await assertReadRefused(client);
  });
});

test('readClose after dispose never returns a result that was already in flight', TEST_OPTS, async () => {
  resetWorld();
  const gate = deferred();
  world.query = () => gate.promise;
  const client = await createFinanceClient();
  const outcome = client.readClose('2025-01').then(value => ({ value }), error => ({ error }));
  await settle();
  assert.equal(world.connectorQueries.length, 1, 'the read must be in flight before dispose');

  client.dispose();
  gate.resolve(validResponse());
  const result = await outcome;
  assert.ok(result.error instanceof Error, 'a read in flight at dispose must reject, not return stale data');
  assert.equal(world.disposeCount, 1);
});

test('createFinanceClient refuses an authenticated anonymous handoff and disposes the client', TEST_OPTS, async () => {
  resetWorld();
  await assert.doesNotReject(createFinanceClient());
  resetWorld();
  world.handoff = async () => {
    world.session = { isAuthenticated: true, isAnonymous: true, user: { id: 'viewer-one' } };
    return world.session;
  };
  await assert.rejects(createFinanceClient(), Error);
  assert.equal(world.disposeCount, 1, 'an anonymous session must dispose the client exactly once');
});

test('createFinanceClient refuses an authenticated session with a null user and disposes the client', TEST_OPTS, async () => {
  resetWorld();
  await assert.doesNotReject(createFinanceClient());
  resetWorld();
  world.handoff = async () => {
    world.session = { isAuthenticated: true, isAnonymous: false, user: null };
    return world.session;
  };
  await assert.rejects(createFinanceClient(), Error);
  assert.equal(world.disposeCount, 1, 'a session without a user must dispose the client exactly once');
});

// Top-level window (window.self === window.top === window, no embed flags). The SDK's initEmbeddedAuth
// returns null here, so a restored session from auth.getSession() is the only sign-in source.
const nullHandoff = async () => null;

test('createFinanceClient accepts a restored named viewer in a top-level window when the handoff returns null', TEST_OPTS, async () => {
  resetWorld();
  setTopLevelWindow();
  world.handoff = nullHandoff;
  world.session = viewerSession('viewer-one');
  const client = await createFinanceClient();
  await client.readClose('2025-01');
  assert.equal(world.connectorQueries.length, 1, 'the read must reach the connector after the pre and post viewer checks pass');
  assert.equal(world.disposeCount, 0, 'a successful top-level sign-in must keep the client open');
  assert.equal(world.popupCalls.length, 0, 'no popup or user-gesture login may start on page load');
});

test('top-level readClose refuses when the identity changes to viewer-two before dispatch', TEST_OPTS, async () => {
  resetWorld();
  setTopLevelWindow();
  world.handoff = nullHandoff;
  world.session = viewerSession('viewer-one');
  const client = await createFinanceClient();
  world.session = viewerSession('viewer-two');
  await assertReadRefused(client);
  assert.equal(world.popupCalls.length, 0, 'no popup or user-gesture login may start after an identity change');
});

test('top-level readClose rejects a result that resolves after the identity changes to viewer-two', TEST_OPTS, async () => {
  resetWorld();
  setTopLevelWindow();
  world.handoff = nullHandoff;
  world.session = viewerSession('viewer-one');
  const gate = deferred();
  world.query = () => gate.promise;
  const client = await createFinanceClient();
  const outcome = client.readClose('2025-01').then(value => ({ value }), error => ({ error }));
  await settle();
  assert.equal(world.connectorQueries.length, 1, 'the read must be dispatched before the identity changes');

  world.session = viewerSession('viewer-two');
  gate.resolve(validResponse());
  const result = await outcome;
  assert.ok(result.error instanceof Error, `a top-level result from viewer-one must not reach viewer-two; it resolved with ${JSON.stringify(result.value)}`);
  assert.equal(world.popupCalls.length, 0, 'no popup or user-gesture login may start after an identity change');
});

test('top-level sign-in refuses every restored session that is not a named signed-in viewer', TEST_OPTS, async t => {
  const cases = [
    ['no session', { isAuthenticated: false }],
    ['undefined session', undefined],
    ['anonymous viewer', { isAuthenticated: true, isAnonymous: true, user: { id: 'viewer-one' } }],
    ['null user', { isAuthenticated: true, isAnonymous: false, user: null }],
    ['blank user id', { isAuthenticated: true, isAnonymous: false, user: { id: '   ' } }],
  ];
  for (const [label, restored] of cases) {
    await t.test(label, async () => {
      // Control: the same top-level harness succeeds with a named viewer, so a refusal is not a broken harness.
      resetWorld();
      setTopLevelWindow();
      world.handoff = nullHandoff;
      world.session = viewerSession('viewer-one');
      await assert.doesNotReject(createFinanceClient());

      resetWorld();
      setTopLevelWindow();
      world.handoff = nullHandoff;
      world.session = restored;
      await assert.rejects(createFinanceClient(), Error);
      assert.equal(world.disposeCount, 1, 'a refused top-level sign-in must dispose the client exactly once');
      assert.equal(world.popupCalls.length, 0, 'no automatic popup may start for a refused top-level sign-in');
      assert.equal(world.connectorQueries.length, 0, 'no connector read may occur after a refused sign-in');
    });
  }
});

test('an embedded window with a null handoff fails closed even when a stale named viewer exists', TEST_OPTS, async () => {
  // Control: the embedded handoff that authenticates the viewer succeeds.
  resetWorld();
  setEmbeddedWindow();
  await assert.doesNotReject(createFinanceClient());

  resetWorld();
  setEmbeddedWindow();
  world.handoff = nullHandoff;
  world.session = viewerSession('viewer-one');
  await assert.rejects(createFinanceClient(), Error);
  assert.equal(world.disposeCount, 1, 'a null embedded handoff must dispose the client exactly once');
  assert.equal(world.popupCalls.length, 0, 'no automatic popup may start in an embedded window');
  assert.equal(world.connectorQueries.length, 0, 'no connector read may occur after a refused sign-in');
});

test('a window without top or self is treated as embedded and fails closed on a null handoff', TEST_OPTS, async () => {
  // Control: the unchanged mock window (no top or self) succeeds with an authenticating handoff.
  resetWorld();
  await assert.doesNotReject(createFinanceClient());

  resetWorld();
  world.handoff = nullHandoff;
  world.session = viewerSession('viewer-one');
  await assert.rejects(createFinanceClient(), Error);
  assert.equal(world.disposeCount, 1, 'a null handoff without top or self must dispose the client exactly once');
  assert.equal(world.popupCalls.length, 0, 'no automatic popup may start without top or self');
});

test('readClose refuses when the identity changes to viewer-two before dispatch', TEST_OPTS, async () => {
  resetWorld();
  const client = await createFinanceClient();
  world.session = viewerSession('viewer-two');
  await assertReadRefused(client);
});

test('readClose rejects a result that resolves after the identity changes to viewer-two', TEST_OPTS, async () => {
  resetWorld();
  const gate = deferred();
  world.query = () => gate.promise;
  const client = await createFinanceClient();
  const outcome = client.readClose('2025-01').then(value => ({ value }), error => ({ error }));
  await settle();
  assert.equal(world.connectorQueries.length, 1, 'the read must be dispatched before the identity changes');

  world.session = viewerSession('viewer-two');
  gate.resolve(validResponse());
  const result = await outcome;
  assert.ok(result.error instanceof Error, `a result from viewer-one must not reach viewer-two; it resolved with ${JSON.stringify(result.value)}`);
});

test('readLake("05") reads six journeys through the demo05 connector', TEST_OPTS, async () => {
  resetDemoWorld();
  const rows = await readLake('05');
  assert.equal(rows.length, 6);
  assert.equal(rows[0].Ordinal, 0);
  assert.equal(rows[5].Shipment, 'SHP-1006');
  assert.equal(rows[1].EstimateHours, null, 'a nullable estimate must decode as null');
  assert.equal(world.connectorQueries.length, 1);
  assert.equal(world.connectorQueries[0].resultSetRowCountLimit, 7, 'six journeys plus one overflow row');
  assert.equal(world.disposeCount, 1, 'a successful read must dispose the client once');
});

// readLake('05') failures must carry one fixed safe stage and never the raw cause,
// configuration, identifiers or data value.
const DEMO_SECRET = 'SECRET-DEMO05-4e token=SECRET-DEMO05-TOKEN-6c';
const DEMO_COLUMNS = [
  'Journeys[Ordinal]', 'Journeys[Shipment]', 'Journeys[Origin]', 'Journeys[Destination]',
  'Journeys[PromiseHours]', 'Journeys[EstimateHours]', 'Journeys[SlackHours]', 'Journeys[RevisionHours]',
];
const DEMO_ROWS = [
  [0, 'SHP-1001', 'Leeds', 'Bristol', 48, 36, 12, 0],
  [1, 'SHP-1002', 'Leeds', 'Cardiff', 24, null, 6, 1],
  [2, 'SHP-1003', 'Manchester', 'Bristol', 72, 60, 12, 0],
  [3, 'SHP-1004', 'Sheffield', 'Exeter', 36, 30, 6, 2],
  [4, 'SHP-1005', 'Newcastle', 'Bristol', 60, null, 18, 0],
  [5, 'SHP-1006', 'Leeds', 'Plymouth', 48, 40, 8, 1],
];

function demoResponse(rows = DEMO_ROWS) {
  return {
    status: 'success',
    table: { columns: DEMO_COLUMNS.map(name => ({ name })), rows: rows.map(row => [...row]) },
    requestId: 'req-demo-05',
  };
}

function resetDemoWorld(configOverrides = {}) {
  resetWorld(configOverrides);
  world.query = () => demoResponse();
}

const DEMO_CASES = [
  {
    label: 'config: deployment settings fail to load', stage: 'config', code: 'load', queries: 0, disposes: 0,
    prepare: () => { world.resolveError = new Error(`raw config ${DEMO_SECRET}`); },
  },
  {
    label: 'config: workspace ID is invalid', stage: 'config', code: 'ids', queries: 0, disposes: 0,
    configOverrides: { workspaceId: 'SECRET-BAD-ID-44' }, extra: ['SECRET-BAD-ID-44'],
  },
  {
    label: 'config: publishable key is missing', stage: 'config', code: 'key', queries: 0, disposes: 0,
    configOverrides: { publishableKey: '' },
  },
  {
    label: 'config: portal URL is invalid', stage: 'config', code: 'portal', queries: 0, disposes: 0,
    configOverrides: { portalUrl: 'https://SECRET-PORTAL-77.example.test' }, extra: ['SECRET-PORTAL-77'],
  },
  {
    label: 'config: item ID is missing', stage: 'config', code: 'ids', queries: 0, disposes: 0,
    configOverrides: { itemId: undefined },
  },
  {
    label: 'query: connector throws with a numeric HTTP status', stage: 'query', httpStatus: 503, queries: 1, disposes: 1,
    prepare: () => { world.query = () => { throw Object.assign(new Error(`raw ${DEMO_SECRET}`), { status: 503 }); }; },
  },
  {
    label: 'query: a non-numeric status is never reported', stage: 'query', queries: 1, disposes: 1,
    prepare: () => { world.query = () => { throw Object.assign(new Error('x'), { status: `SECRET-DEMO05-4e` }); }; },
  },
  {
    label: 'client: SDK client cannot be created', stage: 'client', queries: 0, disposes: 0,
    prepare: () => { world.createError = new Error(`raw create ${DEMO_SECRET}`); },
  },
  {
    label: 'auth: sign-in handoff rejects', stage: 'auth', queries: 0, disposes: 1,
    prepare: () => { world.handoff = async () => { throw new Error(`raw handoff ${DEMO_SECRET}`); }; },
  },
  {
    label: 'auth: handoff yields no session', stage: 'auth', queries: 0, disposes: 1,
    prepare: () => { world.handoff = async () => null; },
  },
  {
    label: 'query: connector call throws', stage: 'query', queries: 1, disposes: 1,
    prepare: () => { world.query = () => { throw new Error(`raw query ${DEMO_SECRET}`); }; },
  },
  {
    label: 'query: service returns a non-success status', stage: 'query', queries: 1, disposes: 1,
    prepare: () => { world.query = () => ({ status: 'error', detail: DEMO_SECRET }); },
  },
  {
    label: 'decode: a shipment value is malformed', stage: 'decode', queries: 1, disposes: 1,
    prepare: () => {
      world.query = () => demoResponse(DEMO_ROWS.map((row, i) => (i === 2 ? [row[0], `SHP <${DEMO_SECRET}`, ...row.slice(2)] : row)));
    },
  },
  {
    label: 'auth: session changes during the read', stage: 'auth', queries: 1, disposes: 1,
    prepare: () => {
      world.query = () => {
        world.session = viewerSession('viewer-two');
        return demoResponse();
      };
    },
  },
  {
    label: 'dispose: SDK dispose throws after a complete read', stage: 'dispose', queries: 1, disposes: 1,
    prepare: () => { world.disposeError = new Error(`raw dispose ${DEMO_SECRET}`); },
  },
  {
    // Assumption: a failed read keeps its own stage when cleanup also fails, as createClient does.
    label: 'query: a failed read keeps its stage when dispose also throws', stage: 'query', queries: 1, disposes: 1,
    prepare: () => {
      world.query = () => { throw new Error(`raw query ${DEMO_SECRET}`); };
      world.disposeError = new Error(`raw dispose ${DEMO_SECRET}`);
    },
  },
];

test('readLake("05") failures map to one fixed safe stage and never leak the raw cause', TEST_OPTS, async t => {
  for (const c of DEMO_CASES) {
    await t.test(c.label, async () => {
      resetDemoWorld();
      const baseline = await readLake('05');
      assert.equal(baseline.length, 6, 'the valid harness must read six journeys before a failure is injected');
      assert.equal(world.disposeCount, 1);

      resetDemoWorld(c.configOverrides);
      c.prepare?.();
      const outcome = await readLake('05').then(value => ({ value }), error => ({ error }));
      assert.ok(outcome.error instanceof Error, `readLake must reject; it resolved with ${JSON.stringify(outcome.value)}`);
      assertNoLeak(outcome.error, [
        KEY, WORKSPACE, ITEM, TENANT, PORTAL, ORIGIN, DEMO_SECRET, 'SECRET-DEMO05-TOKEN-6c', ...(c.extra ?? []),
      ]);
      assert.equal(outcome.error.stage, c.stage, `error.stage must be the fixed code "${c.stage}"`);
      assert.equal(outcome.error.cause, undefined, 'the failure must not expose a cause');
      assert.equal(outcome.error.code, c.code, 'error.code must be the fixed config code or absent');
      assert.equal(outcome.error.httpStatus, c.httpStatus, 'error.httpStatus must be a safe number or absent');
      assert.equal(world.connectorQueries.length, c.queries, 'connector query count');
      assert.equal(world.disposeCount, c.disposes, 'dispose attempts');
    });
  }
});

// Bounded Demo05 diagnostic: only after HTTP 500, only when the caller opts in.
const PROBE = 'EVALUATE ROW("Probe",1)';
const fiveHundred = (extra = {}) => Object.assign(new Error(`raw ${DEMO_SECRET}`), { status: 500, ...extra });
const optioned = input => input.resultSetRowCountLimit !== undefined;

test('readLake("05") without the diagnose option never probes after HTTP 500', TEST_OPTS, async () => {
  resetDemoWorld();
  world.query = () => { throw fiveHundred(); };
  const error = await readLake('05').catch(e => e);
  assert.equal(error.stage, 'query');
  assert.equal(error.httpStatus, 500);
  assert.equal(error.diagnostic, undefined);
  assert.equal(world.connectorQueries.length, 1);
});

test('readLake("05", diagnose) on HTTP 500 probes once, then retries the same query without the limit', TEST_OPTS, async () => {
  resetDemoWorld();
  world.query = input => { if (optioned(input)) throw fiveHundred(); return demoResponse(); };
  const rows = await readLake('05', { diagnose: true });
  assert.equal(rows.length, 6);
  assert.match(rows.notice, /without the row limit/i);
  const [first, probe, retry] = world.connectorQueries;
  assert.equal(world.connectorQueries.length, 3);
  assert.equal(probe.query, PROBE);
  assert.equal(probe.resultSetRowCountLimit, undefined);
  assert.equal(retry.query, first.query);
  assert.equal(retry.resultSetRowCountLimit, undefined);
  assert.equal(world.disposeCount, 1);
  assert.equal(world.clientCreates.length, 1, 'same client');
});

test('readLake("05", diagnose) reports a failed probe and never runs the model query again', TEST_OPTS, async () => {
  resetDemoWorld();
  world.query = () => { throw fiveHundred({ serverErrorCode: 'Forbidden' }); };
  const error = await readLake('05', { diagnose: true }).catch(e => e);
  assert.equal(error.stage, 'query');
  assert.equal(error.httpStatus, 500);
  assert.equal(error.diagnostic, 'probe-failed');
  assert.equal(error.serverCode, 'Forbidden');
  assert.equal(world.connectorQueries.length, 2);
  assert.equal(world.disposeCount, 1);
  assertNoLeak(error, [DEMO_SECRET, KEY, WORKSPACE]);
});

test('readLake("05", diagnose) reports a failed unlimited retry with only an allowlisted server code', TEST_OPTS, async () => {
  resetDemoWorld();
  world.query = input => {
    if (input.query === PROBE) return { status: 'success', table: { columns: [], rows: [] } };
    throw fiveHundred({ serverErrorCode: DEMO_SECRET });
  };
  const error = await readLake('05', { diagnose: true }).catch(e => e);
  assert.equal(error.diagnostic, 'unlimited-failed');
  assert.equal(error.serverCode, undefined);
  assert.equal(world.connectorQueries.length, 3);
  assertNoLeak(error, [DEMO_SECRET]);
});

test('readLake("05", diagnose) reports a decode failure of the unlimited retry', TEST_OPTS, async () => {
  resetDemoWorld();
  world.query = input => {
    if (optioned(input)) throw fiveHundred();
    if (input.query === PROBE) return { status: 'success', table: { columns: [], rows: [] } };
    return demoResponse(DEMO_ROWS.map((row, i) => (i === 2 ? [row[0], `SHP <${DEMO_SECRET}`, ...row.slice(2)] : row)));
  };
  const error = await readLake('05', { diagnose: true }).catch(e => e);
  assert.equal(error.diagnostic, 'unlimited-decode');
  assertNoLeak(error, [DEMO_SECRET]);
});

test('readLake("05", diagnose) does not diagnose other statuses', TEST_OPTS, async () => {
  resetDemoWorld();
  world.query = () => { throw Object.assign(new Error('x'), { status: 503 }); };
  const error = await readLake('05', { diagnose: true }).catch(e => e);
  assert.equal(error.httpStatus, 503);
  assert.equal(error.diagnostic, undefined);
  assert.equal(world.connectorQueries.length, 1);
});

test('readLake("05", diagnose) does not diagnose when the viewer changes before the probe', TEST_OPTS, async () => {
  resetDemoWorld();
  world.query = () => { world.session = viewerSession('viewer-two'); throw fiveHundred(); };
  const error = await readLake('05', { diagnose: true }).catch(e => e);
  assert.equal(world.connectorQueries.length, 1);
  assert.equal(error.diagnostic, undefined);
});
