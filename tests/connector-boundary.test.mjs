import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { inspect } from 'node:util';
import * as esbuild from 'esbuild';

// Red coverage for the connector boundary of src/finance-client.mjs. The SDK is bundled
// in memory with fakes: no network, no Fabric, no disk writes.
//
// Routing: the SDK-resolved config.baseUrl must reach RayfinClient.create for the model
// and SQL reads and for the finance client. A same-origin base stays valid. An unrelated
// remote origin or a wrong workspace is refused before any client or sign-in starts.
//
// Diagnostics: each real SQL, semantic-model and finance connector failure logs exactly
// one console.error call with a safe diagnostic. The diagnostic must name the HTTP status,
// connector and stage, carry a valid UUID request ID when the SDK supplies one, and carry
// the known backend message. It must never carry raw credentials, unknown messages or data.
// The diagnostic's object shape is not prescribed; assertions read the logged arguments as text.
const SOURCE = fileURLToPath(new URL('../src/finance-client.mjs', import.meta.url));
const HOOK_KEY = '__connectorBoundaryTestHooks';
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

// Synthetic values only. The backend host is the realistic Fabric pattern; every identifier is invented.
const ORIGIN = 'https://gallery.example.test';
const PORTAL = 'https://app.fabric.microsoft.com';
const KEY = 'test-publishable-key-0006';
const WORKSPACE = '11111111-2222-4333-8444-555555555555';
const OTHER_WORKSPACE = '22222222-3333-4444-8555-666666666666';
const ITEM = '66666666-7777-4888-8999-aaaaaaaaaaaa';
const TENANT = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
const REQUEST_ID = '77777777-7777-4777-8777-777777777777';
const KNOWN_MESSAGE = 'An unexpected error occurred.';
const BROWSER_SESSION = { kind: 'browser-session' };
const FABRIC_MODEL = { kind: 'fabric-semantic-model' };
const OPT_IN = { logisticsSql: true };
const TEST_OPTS = { timeout: 5000 };

const backendBase = (workspace = WORKSPACE) =>
  `https://swedencentral.pbidedicated.windows.net/v1/tenants/${TENANT}/workspaces/${workspace}/appbackends/${ITEM}/BaaSService/`;
const UNRELATED_BASE = `https://unrelated.example.test/v1/tenants/${TENANT}/workspaces/${WORKSPACE}/appbackends/${ITEM}/BaaSService/`;

// Hostile SDK failure: unknown message with a bearer token, config values, an invalid request ID and rows.
const RAW_MESSAGE = 'RAW-UNKNOWN-SDK-MESSAGE-7c21';
const SECRET = 'SECRET-BEARER-TOKEN-4d9e';
const DATA_VALUE = 'DATA-ROW-SH-9001';
const BAD_REQUEST_ID = 'req-SECRET-b7';

const viewerSession = (id = 'viewer-one') => ({ isAuthenticated: true, isAnonymous: false, user: { id } });

// Mirrors resolveRayfinConfig: the top-level baseUrl and runtimeConfig.apiUrl are the same SDK-resolved base.
function resolved(baseUrl = backendBase()) {
  return {
    baseUrl,
    publishableKey: KEY,
    runtimeConfig: {
      apiUrl: baseUrl, publishableKey: KEY, workspaceId: WORKSPACE, itemId: ITEM, portalUrl: PORTAL, tenantId: TENANT,
    },
  };
}

let world;
let createFinanceClient;
let readLake;
let readHistory;

function resetWorld(baseUrl) {
  world = {
    config: resolved(baseUrl),
    handoffCalls: [],
    session: { isAuthenticated: false },
    auth: { getSession: () => world.session },
    clientCreates: [],
    connectorsOptions: [],
    // Set by a diagnostic test: every SQL or semantic-model read rejects with this error.
    error: null,
  };
}

// Every connector accepts the SQL chain and executeQuery. Reads reject with world.error when set.
function failOrEmpty() {
  return Promise.reject(world.error ?? new Error('fake read not configured'));
}

function connectorFor() {
  const link = { select: () => link, orderBy: () => link, first: () => link, execute: failOrEmpty };
  return new Proxy({}, {
    get(_target, key) {
      if (typeof key !== 'string') return undefined;
      if (key === 'executeQuery') return failOrEmpty;
      return link;
    },
  });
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
    return Object.fromEntries(Object.keys(options.configs).map(name => [name, connectorFor()]));
  },
  createRayfinClient(options) {
    world.clientCreates.push(options);
    return { auth: world.auth, connectors: options.services.connectors, dispose() {} };
  },
  initEmbeddedAuth(_auth, options) {
    world.handoffCalls.push(options);
    world.session = viewerSession();
    return world.session;
  },
};

const settle = promise => promise.then(value => ({ value }), error => ({ error }));

const PATHS = [
  ['model readLake', () => readLake('05')],
  ['model readHistory', () => readHistory('05')],
  ['SQL readLake', () => readLake('05', OPT_IN)],
  ['SQL readHistory', () => readHistory('05', OPT_IN)],
  ['finance client', () => createFinanceClient()],
];

// A refusal is only meaningful if the same path succeeds with the bound base first.
async function assertRefusedBeforeClient(label, run, baseUrl) {
  resetWorld(backendBase());
  await settle(run());
  assert.equal(world.clientCreates.length, 1, `control: ${label} must create one client for the bound backend base first`);

  resetWorld(baseUrl);
  const outcome = await settle(run());
  assert.equal(outcome.value, undefined, `${label} must reject; it resolved`);
  assert.ok(outcome.error instanceof Error, `${label} must reject with an Error`);
  assert.equal(world.clientCreates.length, 0, `${label} must not create an SDK client for this backend base`);
  assert.equal(world.handoffCalls.length, 0, `${label} must not start sign-in for this backend base`);
  assert.ok(!outcome.error.message.includes(baseUrl), `${label} error must not echo the refused base`);
}

for (const [label, run] of PATHS) {
  test(`${label} routes through the SDK-resolved backend base`, TEST_OPTS, async () => {
    resetWorld(backendBase());
    await settle(run());
    assert.equal(world.clientCreates.length, 1, `${label} must create exactly one SDK client`);
    assert.equal(world.clientCreates[0].baseUrl, backendBase(),
      `${label} must pass the SDK-resolved backend base, not a hard-coded same-origin value`);
  });

  test(`${label} keeps an equivalent same-origin base when the SDK config is same origin`, TEST_OPTS, async () => {
    resetWorld(ORIGIN);
    await settle(run());
    assert.equal(world.clientCreates.length, 1, `${label} must create exactly one SDK client`);
    assert.equal(new URL(world.clientCreates[0].baseUrl || ORIGIN).origin, ORIGIN,
      `${label} same-origin routing must stay on the gallery origin`);
  });

  test(`${label} refuses an unrelated remote origin before any client or sign-in`, TEST_OPTS, async () => {
    await assertRefusedBeforeClient(label, run, UNRELATED_BASE);
  });

  test(`${label} refuses a backend base for another workspace before any client or sign-in`, TEST_OPTS, async () => {
    await assertRefusedBeforeClient(label, run, backendBase(OTHER_WORKSPACE));
  });
}

// Diagnostics: one console.error per failure, safe content only.

let originalError;
let logged;

// Every logged argument as text, including Error stacks and own properties.
const logText = () => inspect(logged, { depth: 10, showHidden: true, getters: true, breakLength: Infinity });

function assertSafe(text) {
  const forbidden = [RAW_MESSAGE, SECRET, DATA_VALUE, BAD_REQUEST_ID, KEY, WORKSPACE, ITEM, TENANT, PORTAL, ORIGIN, backendBase()];
  for (const token of forbidden) {
    assert.ok(!text.includes(token), `diagnostic must not contain ${JSON.stringify(token)}`);
  }
}

function assertRejectedOnce(outcome, label) {
  assert.equal(outcome.value, undefined, `${label} must reject; it resolved`);
  assert.ok(outcome.error instanceof Error, `${label} must reject with an Error`);
  assert.equal(logged.length, 1, `${label} must log exactly one console.error diagnostic; logged ${logged.length}`);
}

function hostileError() {
  return Object.assign(
    new Error(`${RAW_MESSAGE} Bearer ${SECRET} key=${KEY} workspace=${WORKSPACE} item=${ITEM} tenant=${TENANT} base=${backendBase()}`),
    { status: 500, requestId: BAD_REQUEST_ID, rows: [[DATA_VALUE]], table: { rows: [[DATA_VALUE]] } },
  );
}

const SCENARIOS = [
  ['SQL readLake', () => readLake('05', OPT_IN), 'logisticssql'],
  ['SQL readHistory', () => readHistory('05', OPT_IN), 'logisticssql'],
  ['semantic readLake', () => readLake('05'), 'demo05'],
  ['semantic readHistory', () => readHistory('05'), 'demo05'],
  ['finance readClose', async () => (await createFinanceClient()).readClose('2025-01'), 'finance'],
];

for (const [label, run, connector] of SCENARIOS) {
  test(`${label} failure logs one diagnostic with HTTP status, connector, stage, request ID and known message`, TEST_OPTS, async () => {
    resetWorld(backendBase());
    world.error = Object.assign(new Error(KNOWN_MESSAGE), { status: 500, requestId: REQUEST_ID });
    const outcome = await settle(run());
    assertRejectedOnce(outcome, label);
    const text = logText();
    assert.match(text, /\b500\b/, `${label} diagnostic must carry HTTP status 500`);
    assert.ok(text.includes(connector), `${label} diagnostic must name connector ${connector}`);
    assert.match(text, /query/, `${label} diagnostic must name the query stage`);
    assert.ok(text.includes(REQUEST_ID), `${label} diagnostic must carry the SDK request ID`);
    assert.ok(text.includes(KNOWN_MESSAGE), `${label} diagnostic must carry the known backend message`);
    assertSafe(text);
  });

  test(`${label} failure never logs raw credentials, unknown messages or data`, TEST_OPTS, async () => {
    resetWorld(backendBase());
    world.error = hostileError();
    const outcome = await settle(run());
    assertRejectedOnce(outcome, label);
    const text = logText();
    assert.match(text, /\b500\b/, `${label} diagnostic must still carry HTTP status 500`);
    assert.ok(text.includes(connector), `${label} diagnostic must still name connector ${connector}`);
    assertSafe(text);
    assert.ok(!text.includes(RAW_MESSAGE), `${label} diagnostic must not log the unknown SDK message`);
  });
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
  ({ createFinanceClient, readLake, readHistory } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`));
});

beforeEach(() => {
  globalThis.window = { location: { origin: ORIGIN } };
  resetWorld(backendBase());
  originalError = console.error;
  logged = [];
  console.error = (...args) => {
    logged.push(args);
  };
});

afterEach(() => {
  console.error = originalError;
  delete globalThis.window;
});

after(() => {
  delete globalThis[HOOK_KEY];
});
