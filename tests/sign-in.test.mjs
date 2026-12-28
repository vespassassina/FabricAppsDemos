import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { needsSignIn } from '../src/sign-in-button.mjs';

// D45: the click-only sign-in. src/finance-client.mjs is bundled in memory with faked SDK imports, as in
// finance-client.test.mjs. Nothing reaches the network or a browser.
const SOURCE = fileURLToPath(new URL('../src/finance-client.mjs', import.meta.url));
const BUTTON = fileURLToPath(new URL('../src/sign-in-button.mjs', import.meta.url));
const KEY = '__signInTestHooks';
const hook = name => `globalThis[${JSON.stringify(KEY)}].${name}`;
const MOCK = {
  '@microsoft/rayfin-auth': `export const browserSession = () => ({});`,
  '@microsoft/rayfin-auth-provider-fabric': [
    `export const initEmbeddedAuth = (...a) => ${hook('handoff')}(...a);`,
    `export const ensureSignedInWithFabric = (...a) => ${hook('popup')}(...a);`,
  ].join('\n'),
  '@microsoft/rayfin-client': [
    `export const RayfinClient = { create: (...a) => ${hook('create')}(...a) };`,
    `export const resolveRayfinConfig = () => ${hook('config')}();`,
  ].join('\n'),
  '@microsoft/rayfin-connector-fabric-semanticmodel': `export const fabricSemanticModel = () => ({});`,
  '@microsoft/rayfin-connectors': `export const connectorsService = () => ({});`,
};
const mockSdk = {
  name: 'mock',
  setup(build) {
    build.onResolve({ filter: /^@microsoft\// }, args => args.path in MOCK
      ? { path: args.path, namespace: 'mock' }
      : { errors: [{ text: `No mock for ${args.path}` }] });
    build.onLoad({ filter: /.*/, namespace: 'mock' }, args => ({ contents: MOCK[args.path], loader: 'js' }));
  },
};

const WORKSPACE = '11111111-2222-4333-8444-555555555555';
const ITEM = '66666666-7777-4888-8999-aaaaaaaaaaaa';
const viewer = (id = 'viewer-one') => ({ isAuthenticated: true, isAnonymous: false, user: { id } });
const PARENT = { name: 'parent' };

let world;
let signInToFabric;
let createFinanceClient;
let createClient;
let signInButton;

const reset = () => {
  const runtimeConfig = {
    apiUrl: `https://x.pbidedicated.windows.net/v1/tenants/bbbbbbbb-cccc-4ddd-8eee-ffffffffffff/workspaces/${WORKSPACE}/appbackends/${ITEM}/BaaSService/`,
    publishableKey: 'k', workspaceId: WORKSPACE, itemId: ITEM, portalUrl: 'https://app.fabric.microsoft.com',
  };
  world = {
    session: { isAuthenticated: false },
    handoffCalls: 0,
    popupCalls: 0,
    creates: [],
    disposed: 0,
    popup: async () => { world.session = viewer(); return world.session; },
    handoff: async () => null,
    config: { baseUrl: runtimeConfig.apiUrl, publishableKey: 'k', runtimeConfig },
  };
};

const hooks = {
  config: async () => world.config,
  handoff: async () => { world.handoffCalls++; return world.handoff(); },
  popup: async () => { world.popupCalls++; return world.popup(); },
  create(options) {
    world.creates.push(options);
    return { auth: { getSession: () => world.session }, connectors: {}, dispose: () => { world.disposed++; } };
  },
};

const topLevel = () => { window.self = window; window.top = window; };
const embedded = () => { window.self = window; window.top = PARENT; };

before(async () => {
  globalThis[KEY] = hooks;
  const built = await esbuild.build({ entryPoints: [SOURCE], bundle: true, write: false, format: 'esm', platform: 'browser', logLevel: 'silent', plugins: [mockSdk] });
  ({ signInToFabric, createFinanceClient, createClient } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`));
  const button = await esbuild.build({ entryPoints: [BUTTON], bundle: true, write: false, format: 'esm', logLevel: 'silent' });
  ({ signInButton } = await import(`data:text/javascript;base64,${Buffer.from(button.outputFiles[0].text).toString('base64')}`));
});
beforeEach(() => { globalThis.window = { location: { origin: 'https://gallery.example.test' } }; reset(); });
afterEach(() => { delete globalThis.window; delete globalThis.document; });
after(() => { delete globalThis[KEY]; });

const OPTS = { timeout: 5000 };

test('a click sign-in at top level uses the popup once, creates no connector services and disposes its client', OPTS, async () => {
  topLevel();
  await signInToFabric();
  assert.equal(world.popupCalls, 1);
  assert.equal(world.handoffCalls, 0, 'the handoff is for embedded windows only');
  assert.equal(world.disposed, 1);
  assert.deepEqual(Object.keys(world.creates[0].services), [], 'auth needs no finance or other connector');
});

test('a click sign-in refuses a result that is not a named viewer, even when a viewer was already restored', OPTS, async t => {
  const cases = [
    ['anonymous', { isAuthenticated: true, isAnonymous: true, user: { id: 'viewer-one' } }],
    ['unauthenticated', { isAuthenticated: false }],
    ['null', null],
    ['undefined', undefined],
    ['blank id', { isAuthenticated: true, isAnonymous: false, user: { id: ' ' } }],
  ];
  for (const [label, result] of cases) {
    await t.test(label, async () => {
      reset();
      topLevel();
      const stale = viewer('stale-viewer');
      world.session = stale; // a viewer is already restored in storage
      world.popup = async () => result;
      await assert.rejects(signInToFabric(), Error);
      assert.equal(world.disposed, 1);
    });
  }
});

test('a click sign-in whose popup throws is refused without reusing the stored viewer', OPTS, async () => {
  topLevel();
  world.session = viewer('stale-viewer');
  world.popup = async () => { throw Error('blocked'); };
  await assert.rejects(signInToFabric(), Error);
  assert.equal(world.disposed, 1);
});

test('an embedded window refuses the click sign-in without a popup', OPTS, async () => {
  embedded();
  await assert.rejects(signInToFabric(), Error);
  assert.equal(world.popupCalls, 0);
  assert.equal(world.creates.length, 0);
});

test('a missing top or self is treated as embedded and refuses the click sign-in', OPTS, async () => {
  await assert.rejects(signInToFabric(), Error);
  assert.equal(world.popupCalls, 0);
});

test('a top-level read with no session asks for a click and never opens a popup', OPTS, async () => {
  topLevel();
  const error = await createFinanceClient().then(() => undefined, e => e);
  assert.equal(error?.stage, 'auth');
  assert.equal(error.code, 'signin');
  assert.equal(world.popupCalls, 0);
});

test('a non-null non-viewer handoff result at top level is not replaced by a stored viewer', OPTS, async () => {
  topLevel();
  world.session = viewer('stale-viewer');
  world.handoff = async () => ({ isAuthenticated: true, isAnonymous: true, user: { id: 'x' } });
  const error = await createFinanceClient().then(() => undefined, e => e);
  assert.ok(error instanceof Error);
  assert.notEqual(error.code, 'signin');
  assert.equal(world.popupCalls, 0);
});

// The SDK can report the placeholder ID 'unknown' for a session that has no real viewer. It is not a named viewer.
test("a direct silent restore refuses the SDK placeholder viewer id 'unknown' and asks for a click", OPTS, async () => {
  topLevel();
  world.session = viewer('unknown'); // the restored session the SDK keeps for this browser
  const error = await createFinanceClient().then(() => undefined, e => e);
  assert.equal(error?.stage, 'auth');
  assert.equal(error.code, 'signin');
  assert.equal(world.popupCalls, 0, 'a silent restore never opens a popup');
  assert.equal(world.disposed, 1);
});

test("a click sign-in refuses the SDK placeholder viewer id 'unknown' from both the popup and the session", OPTS, async () => {
  topLevel();
  world.popup = async () => { world.session = viewer('unknown'); return world.session; };
  const error = await signInToFabric().then(() => undefined, e => e);
  assert.equal(world.popupCalls, 1);
  assert.equal(error?.stage, 'auth');
  assert.equal(world.disposed, 1);
});

// A minimal element: enough for the shared button.
function fakeDocument() {
  const make = () => ({
    children: [], textContent: '', disabled: false, connected: true, attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
    append(...nodes) { this.children.push(...nodes); },
    get isConnected() { return this.connected; },
    focus() { this.focused = true; },
  });
  globalThis.document = { createElement: make };
}

test('the shared button starts nothing on creation, ignores a second click and runs onSignedIn once', OPTS, async () => {
  fakeDocument();
  const gate = Promise.withResolvers();
  let calls = 0;
  let signedIn = 0;
  const wrap = signInButton(() => { calls++; return gate.promise; }, () => { signedIn++; });
  const [button] = wrap.children;
  assert.equal(calls, 0, 'creating the control must not start a sign-in');
  const first = button.onclick();
  const second = button.onclick();
  assert.equal(calls, 1);
  assert.equal(button.disabled, true, 'progress state blocks repeat clicks');
  gate.resolve();
  await Promise.all([first, second]);
  assert.equal(signedIn, 1);
});

test('the shared button re-enables, refocuses and allows retry after a failure, and ignores a stale result', OPTS, async () => {
  fakeDocument();
  let fail = true;
  let signedIn = 0;
  const wrap = signInButton(async () => { if (fail) throw Error('secret detail'); }, () => { signedIn++; });
  const [button, status] = wrap.children;
  await button.onclick();
  assert.equal(button.disabled, false);
  assert.equal(button.focused, true);
  assert.ok(!status.textContent.includes('secret'), 'the SDK message must not be shown');
  fail = false;
  await button.onclick();
  assert.equal(signedIn, 1);

  button.connected = false; // the view was replaced while signing in
  button.disabled = false;
  await button.onclick();
  assert.equal(signedIn, 1, 'a detached button must not trigger a stale refresh');
});

// D46 extension client: the real createClient with an extension, the SDK mocked. The client exposes the viewer ID
// as an opaque string, and a lost session is a sign-in error before or after an extension call, never a result.
const extensionCalls = () => {
  const calls = [];
  const extension = {
    services: {},
    invoke: async (client, action) => {
      calls.push(action);
      return 'ok';
    },
  };
  return { calls, extension };
};

test('an extension client exposes the signed-in viewer ID as an opaque string', OPTS, async () => {
  topLevel();
  world.session = viewer('viewer-one');
  const { extension } = extensionCalls();
  const client = await createClient('assistant', extension);
  assert.equal(client.viewerId, 'viewer-one');
  assert.equal(typeof client.viewerId, 'string');
});

test('an extension client invoked after the session is lost calls nothing and throws a sign-in error', OPTS, async () => {
  topLevel();
  world.session = viewer('viewer-one');
  const { calls, extension } = extensionCalls();
  const client = await createClient('assistant', extension);
  world.session = { isAuthenticated: false };
  const error = await client.invoke('ask', {}).then(() => undefined, e => e);
  assert.equal(calls.length, 0, 'the extension is not called without a session');
  assert.equal(needsSignIn(error), true);
});

test('an extension client whose session is lost during an invoke discards the reply and throws a sign-in error', OPTS, async () => {
  topLevel();
  world.session = viewer('viewer-one');
  const calls = [];
  const client = await createClient('assistant', {
    services: {},
    invoke: async (c, action) => {
      calls.push(action);
      world.session = { isAuthenticated: false };
      return 'ok';
    },
  });
  const result = await client.invoke('ask', {}).then(value => value, e => e);
  assert.equal(calls.length, 1);
  assert.notEqual(result, 'ok', 'the reply that spans the loss is not returned');
  assert.equal(needsSignIn(result), true);
});

test('an extension client refuses a different viewer after reauth and calls nothing', OPTS, async () => {
  topLevel();
  world.session = viewer('viewer-one');
  const { calls, extension } = extensionCalls();
  const client = await createClient('assistant', extension);
  world.session = viewer('viewer-two');
  const error = await client.invoke('ask', {}).then(() => undefined, e => e);
  assert.equal(calls.length, 0);
  assert.ok(error instanceof Error);
  assert.doesNotMatch(error.message, /viewer-one|viewer-two/, 'the viewer ID is not shown');
});

test('an extension client invokes again after a same-viewer reauth', OPTS, async () => {
  topLevel();
  world.session = viewer('viewer-one');
  const { calls, extension } = extensionCalls();
  const client = await createClient('assistant', extension);
  world.session = { isAuthenticated: false };
  world.session = viewer('viewer-one');
  assert.equal(await client.invoke('ask', {}), 'ok');
  assert.equal(calls.length, 1);
});

test('an embedded extension client with no handoff offers no sign-in code and opens no popup', OPTS, async () => {
  embedded();
  const { calls, extension } = extensionCalls();
  const error = await createClient('assistant', extension).then(() => undefined, e => e);
  assert.equal(error?.stage, 'auth');
  assert.equal(needsSignIn(error), false);
  assert.equal(world.popupCalls, 0);
  assert.equal(calls.length, 0);
});
