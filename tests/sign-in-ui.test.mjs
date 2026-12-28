import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { needsSignIn } from '../src/sign-in-button.mjs';

// D45 UI wiring for the Finance briefing and the connected Ask and telemetry panels. The real views are
// bundled in memory. Their Fabric client module and the SDK packages are replaced by scripted fakes at
// that boundary, so nothing reaches the network, a browser or a cloud service. The fake errors copy the
// shape the real producers throw: an Error with a stage and, for a missing click, code 'signin'.
// The DOM is a minimal tree with the members these views use.

const BRIEFING = fileURLToPath(new URL('../src/briefing.mjs', import.meta.url));
const CONNECTED = fileURLToPath(new URL('../src/connected.mjs', import.meta.url));
const KEY = '__signInUiHooks';
const hook = name => `globalThis[${JSON.stringify(KEY)}].${name}`;
const FINANCE_STUB = [
  `export const createFinanceClient = (...a) => ${hook('createFinanceClient')}(...a);`,
  `export const createClient = (...a) => ${hook('createClient')}(...a);`,
  `export const readLake = (...a) => ${hook('readLake')}(...a);`,
  `export const readDecision = (...a) => ${hook('readDecision')}(...a);`,
  `export const signInToFabric = (...a) => ${hook('signInToFabric')}(...a);`,
].join('\n');
// The domain twins are recorders here. Their drawing and validation are covered by building-twin.test.mjs and plant-live.test.mjs.
const TWIN_STUB = `export const mountBuildingTwin = (...a) => ${hook('mountBuildingTwin')}(...a);`;
const CAR_STUB = `export const mountCarFleet = (...a) => ${hook('mountCarFleet')}(...a);`;
const PLANT_STUB = `export const mountPlantLive = (...a) => ${hook('mountPlantLive')}(...a);`;
const SDK_STUBS = {
  '@microsoft/rayfin-connectors': 'export const connectorsService = () => ({});',
  '@microsoft/rayfin-functions': 'export const functionsService = () => ({});',
  '@microsoft/rayfin-connector-fabric-iq-mcp': [
    'export const fabricIqMcp = () => ({});',
    'export const createFabricIqMcpConnectorClient = () => ({});',
  ].join('\n'),
};

// Only the named modules are replaced. A relative module that is not listed keeps its real source.
const stubBoundary = table => ({
  name: 'stub-boundary',
  setup(build) {
    build.onResolve({ filter: /^@microsoft\// }, args => (args.path in table
      ? { path: args.path, namespace: 'stub' }
      : { errors: [{ text: `No stub for ${args.path}` }] }));
    build.onResolve({ filter: /^\.\// }, args => (args.path in table
      ? { path: args.path, namespace: 'stub' }
      : undefined));
    build.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: table[args.path], loader: 'js' }));
  },
});

async function bundle(entry, table) {
  const built = await esbuild.build({
    entryPoints: [entry], bundle: true, write: false, format: 'esm', platform: 'browser', logLevel: 'silent',
    plugins: [stubBoundary(table)],
  });
  return import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
}

// Minimal DOM: parent links for isConnected, sibling insertion for after(), and textContent that
// includes descendants, as in a browser.
let docRoot;
const attached = node => {
  let top = node;
  while (top.parentNode) top = top.parentNode;
  return top === docRoot;
};
const detach = node => {
  if (!node.parentNode) return;
  node.parentNode.childNodes = node.parentNode.childNodes.filter(child => child !== node);
  node.parentNode = null;
};

class FakeNode {
  constructor(tag) {
    this.tag = tag;
    this.parentNode = null;
    this.childNodes = [];
    this.nodeText = '';
    this.attrs = {};
    this.className = '';
    this.disabled = false;
    this.focused = false;
    this.value = '';
    this.id = '';
    this.dataset = {};
    const style = { setProperty: (key, value) => { style[key] = value; } };
    this.style = style;
    this.classList = {
      add: name => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), name])].join(' '); },
      remove: name => { this.className = this.className.split(/\s+/).filter(c => c && c !== name).join(' '); },
    };
  }

  get textContent() {
    return this.nodeText + this.childNodes.map(child => child.textContent).join('');
  }

  set textContent(value) {
    this.replaceChildren();
    this.nodeText = String(value);
  }

  get parentElement() {
    return this.parentNode;
  }

  get isConnected() {
    return attached(this);
  }

  append(...nodes) {
    for (const node of nodes) {
      detach(node);
      node.parentNode = this;
      this.childNodes.push(node);
    }
  }

  replaceChildren(...nodes) {
    for (const child of this.childNodes) child.parentNode = null;
    this.childNodes = [];
    this.nodeText = '';
    this.append(...nodes);
  }

  after(node) {
    const siblings = this.parentNode.childNodes;
    detach(node);
    node.parentNode = this.parentNode;
    siblings.splice(siblings.indexOf(this) + 1, 0, node);
  }

  remove() {
    detach(this);
  }

  setAttribute(name, value) {
    this.attrs[name] = String(value);
  }

  focus() {
    this.focused = true;
  }

  querySelectorAll() {
    return [];
  }
}

class FakeOption extends FakeNode {
  constructor(text, value) {
    super('option');
    this.nodeText = text;
    this.value = value;
  }
}

const walk = (node, visit) => {
  visit(node);
  for (const child of node.childNodes) walk(child, visit);
};
const findAll = (root, predicate) => {
  const found = [];
  walk(root, node => { if (predicate(node)) found.push(node); });
  return found;
};
const hasClass = (node, name) => String(node.className).split(/\s+/).includes(name);
const signInButtons = root => findAll(root, node => node.tag === 'button' && node.textContent === 'Sign in to Fabric');
const statuses = root => findAll(root, node => node.attrs.role === 'status');
const settle = () => new Promise(resolve => setImmediate(resolve));

const signinError = () => Object.assign(
  new Error('Finance client unavailable: sign-in through Fabric did not complete. Check the Fabric deployment settings and reload.'),
  { stage: 'auth', code: 'signin' },
);

const CLOSE = month => ({
  month, runId: `run-${month}`, actualCents: 10000, planCents: 12000, gapCents: -2000,
  steps: [
    { family: 'Income', actualCents: 6000, planCents: 7000, gapCents: -1000 },
    { family: 'Costs', actualCents: 4000, planCents: 5000, gapCents: -1000 },
  ],
});
const CELLS = [
  { unit: 'U1', region: 'North', channel: 'Retail', account: '4000', label: 'Sales', actualCents: 6000, planCents: 7000,
    gapCents: -1000, actualRef: 'actual-2025-03-U1-4000', planRef: 'plan-2025-03-U1-4000', budget: 'B2025' },
  { unit: 'U1', region: 'North', channel: 'Retail', account: '4100', label: 'Returns', actualCents: 0, planCents: 0,
    gapCents: 0, actualRef: 'actual-2025-03-U1-4100', planRef: 'plan-2025-03-U1-4100', budget: 'B2025' },
];
const ASK_REPLY = {
  result: { content: [{ type: 'text', text: 'Line 2 stopped twice (synthetic).' }], isError: false },
  messages: [{ role: 'assistant', content: 'Line 2 stopped twice (synthetic).' }],
};

let world;
let briefingModule;
let connectedModule;
let mounted = [];

const reset = () => {
  world = {
    signedIn: false,
    viewerId: 'viewer-one',
    createError: undefined,
    readError: undefined,
    detailError: undefined,
    createCalls: 0,
    signInCalls: 0,
    signIn: async () => { world.signedIn = true; },
    reads: [],
    calls: [],
    twins: [],
    asks: [],
    handle: async action => (action === 'ask' ? ASK_REPLY : { status: 'busy' }),
  };
};

const hooks = {
  async createFinanceClient() {
    world.createCalls++;
    if (world.createError) throw world.createError;
    if (!world.signedIn) throw signinError();
    return {
      readClose(month, detail) {
        world.reads.push(detail ? `${month}:detail` : month);
        if (detail) {
          if (world.detailError) throw world.detailError;
          return CELLS;
        }
        if (world.readError) throw world.readError;
        return CLOSE(month);
      },
      dispose() {},
    };
  },
  async createClient() {
    world.createCalls++;
    if (world.createError) throw world.createError;
    if (!world.signedIn) throw signinError();
    return {
      // The opaque viewer ID is fixed when the client is created, as the real client captures it.
      viewerId: world.viewerId,
      invoke: async (action, params) => {
        // A lost session is a sign-in error before and after the call; the reply of a call that spans the loss is dropped.
        if (!world.signedIn) throw signinError();
        world.calls.push(action);
        if (action === 'ask') world.asks.push(params);
        const reply = await world.handle(action, params);
        if (!world.signedIn) throw signinError();
        return reply;
      },
      dispose() {},
    };
  },
  mountBuildingTwin(stage, options) {
    const twin = { stage, options, frames: [], statuses: [] };
    world.twins.push(twin);
    return { onFrame: frame => { twin.frames.push(frame); }, onStatus: text => { twin.statuses.push(text); } };
  },
  mountPlantLive(stage, options) {
    const twin = { stage, options, frames: [], statuses: [] };
    world.twins.push(twin);
    return { onFrame: frame => { twin.frames.push(frame); }, onStatus: text => { twin.statuses.push(text); } };
  },
  mountCarFleet(stage, options) {
    const twin = { stage, options, frames: [], statuses: [] };
    world.twins.push(twin);
    return { onFrame: frame => { twin.frames.push(frame); }, onStatus: text => { twin.statuses.push(text); } };
  },
  async readLake(id) {
    world.reads.push(`lake:${id}`);
    return [];
  },
  async readDecision(id) {
    world.reads.push(`decision:${id}`);
    return [];
  },
  async signInToFabric() {
    world.signInCalls++;
    await world.signIn();
  },
};

const OPTS = { timeout: 5000 };
const ENTRY = { id: '04', title: 'Plant Telemetry' };
const SIGN_IN = 'Sign in to Fabric to load the signed close.';
const FAILURE = 'The close could not be loaded. Check the Fabric sign-in, then retry.';
const OPEN_MONTH = 'This month is not closed yet, so there is no signed close to show. Choose an earlier month.';

before(async () => {
  globalThis[KEY] = hooks;
  briefingModule = await bundle(BRIEFING, {
    './finance-client.mjs': FINANCE_STUB,
    './connected.mjs': 'export const mountConnected = () => {};',
  });
  connectedModule = await bundle(CONNECTED, {
    './finance-client.mjs': FINANCE_STUB,
    './building-twin.mjs': TWIN_STUB,
    './car-fleet.mjs': CAR_STUB,
    './plant-live.mjs': PLANT_STUB,
    ...SDK_STUBS,
  });
});

beforeEach(() => {
  reset();
  docRoot = new FakeNode('body');
  mounted = [];
  globalThis.document = { createElement: tag => new FakeNode(tag) };
  globalThis.Option = FakeOption;
  globalThis.requestAnimationFrame = () => 0;
});

afterEach(() => {
  for (const dispose of mounted.splice(0)) dispose();
  delete globalThis.document;
  delete globalThis.Option;
  delete globalThis.requestAnimationFrame;
});

after(() => {
  delete globalThis[KEY];
});

function mountFinance() {
  const host = new FakeNode('main');
  docRoot.append(host);
  const panel = document.createElement('section');
  host.append(panel);
  const view = briefingModule.mountBriefing(panel);
  mounted.push(() => view.dispose());
  return {
    panel,
    select: findAll(panel, node => node.tag === 'select')[0],
    status: findAll(panel, node => hasClass(node, 'fb-status'))[0],
    body: findAll(panel, node => hasClass(node, 'fb-body'))[0],
  };
}

async function pickMonth(view, month) {
  view.select.value = month;
  await view.select.onchange();
}

function mountConnected(binding, entry = ENTRY) {
  const host = new FakeNode('main');
  docRoot.append(host);
  const root = document.createElement('section');
  host.append(root);
  const dispose = connectedModule.mountConnected(root, entry, binding);
  mounted.push(dispose);
  return {
    root,
    question: findAll(root, node => node.tag === 'input')[0],
    send: findAll(root, node => node.tag === 'button' && node.textContent === 'Ask')[0],
    form: findAll(root, node => node.tag === 'form')[0],
    start: findAll(root, node => node.tag === 'button' && node.textContent === 'Start telemetry')[0],
    // The telemetry status is appended before the Ask answer, so index 0 is telemetry when both exist.
    statusAt: index => statuses(root)[index],
  };
}

const submit = view => view.form.onsubmit({ preventDefault() {} });

test('a direct Finance read without a viewer offers one Sign in control and keeps the selected month', OPTS, async () => {
  const view = mountFinance();
  await pickMonth(view, '2025-03');

  assert.equal(view.status.textContent, SIGN_IN);
  assert.equal(signInButtons(view.panel).length, 1);
  assert.equal(view.body.childNodes.length, 0, 'no close is drawn without a viewer');
  assert.equal(view.select.value, '2025-03');
  assert.deepEqual(world.reads, [], 'no close is read before a click');
  assert.equal(world.signInCalls, 0, 'showing the prompt must not start sign-in');
});

test('a Sign in click reads the same selected month once and removes the prompt', OPTS, async () => {
  const view = mountFinance();
  await pickMonth(view, '2025-03');
  const [button] = signInButtons(view.panel);

  await button.onclick();
  await settle();

  assert.equal(world.signInCalls, 1);
  assert.equal(view.select.value, '2025-03', 'the selected month is kept');
  assert.deepEqual(world.reads, ['2025-03'], 'only the selected month is read after sign-in');
  assert.equal(view.status.textContent, '2025-03 close loaded. Synthetic data, EUR.');
  assert.equal(signInButtons(view.panel).length, 0);
  assert.equal(button.isConnected, false);
});

test('a failed Sign in keeps the control, re-enables it and reads nothing until a retry succeeds', OPTS, async () => {
  world.signIn = async () => { throw new Error('popup closed by user'); };
  const view = mountFinance();
  await pickMonth(view, '2025-03');
  const [button] = signInButtons(view.panel);

  await button.onclick();
  await settle();

  assert.equal(button.disabled, false, 'the control must be usable again');
  assert.equal(button.focused, true, 'focus returns to the control');
  assert.equal(signInButtons(view.panel).length, 1);
  assert.match(view.panel.textContent, /Fabric sign-in did not complete\. Allow the sign-in window, then retry\./);
  assert.doesNotMatch(view.panel.textContent, /popup closed/, 'the SDK message must not be shown');
  assert.equal(view.select.value, '2025-03');
  assert.deepEqual(world.reads, []);

  world.signIn = async () => { world.signedIn = true; };
  await button.onclick();
  await settle();

  assert.deepEqual(world.reads, ['2025-03']);
  assert.equal(view.status.textContent, '2025-03 close loaded. Synthetic data, EUR.');
  assert.equal(button.isConnected, false);
});

test('other Finance errors never show the Sign in control and keep the selected month', OPTS, async t => {
  const cases = [
    ['a query failure that carries the signin code', { read: Object.assign(new Error('Finance close read failed: query.'), { stage: 'query', code: 'signin' }) }, FAILURE],
    ['an auth failure with another code', { create: Object.assign(new Error('Finance client unavailable: other.'), { stage: 'auth', code: 'other' }) }, FAILURE],
    ['a raw error with markup', { read: new Error('<img src=x onerror="alert(1)">') }, FAILURE],
    ['a month that is not closed', { read: new Error('Finance close read failed: the month is not closed. Check the Fabric semantic model and retry.') }, OPEN_MONTH],
  ];
  for (const [label, failure, expected] of cases) {
    await t.test(label, async () => {
      reset();
      world.signedIn = true;
      world.createError = failure.create;
      world.readError = failure.read;
      const view = mountFinance();
      await pickMonth(view, '2025-03');

      assert.equal(view.status.textContent, expected);
      assert.equal(signInButtons(view.panel).length, 0, 'no Sign in control for this error');
      assert.doesNotMatch(view.panel.textContent, /<img/, 'raw markup must not reach the view');
      assert.equal(view.select.value, '2025-03');
      assert.equal(world.signInCalls, 0);
      view.panel.remove();
    });
  }
});

test('an Explore units failure keeps the close and retries the same unit detail on a second click', OPTS, async () => {
  world.signedIn = true;
  const view = mountFinance();
  await pickMonth(view, '2025-03');
  const explore = findAll(view.panel, node => hasClass(node, 'fb-explore'))[0];
  const note = () => explore.parentNode.childNodes.find(node => node.attrs.role === 'status');

  world.detailError = new Error('query failed with secret detail');
  await explore.onclick();

  assert.equal(note().textContent, 'The unit detail could not be loaded. The close above is unaffected. Retry.');
  assert.equal(explore.disabled, false, 'the control is usable for a retry');
  assert.equal(view.status.textContent, '2025-03 close loaded. Synthetic data, EUR.', 'the close is unaffected');
  assert.doesNotMatch(view.panel.textContent, /secret detail/);

  world.detailError = undefined;
  await explore.onclick();

  assert.equal(note().textContent, 'Income by region and unit. Synthetic data, EUR.');
  const ledger = findAll(view.panel, node => hasClass(node, 'fb-ledger'))[0];
  assert.equal(ledger.childNodes.length, 2, 'both ledger cells for the selected unit are drawn');
  assert.ok(findAll(view.panel, node => hasClass(node, 'fb-name') && node.textContent === '4000 Sales').length === 1);
  assert.deepEqual(world.reads.filter(read => read.endsWith(':detail')), ['2025-03:detail', '2025-03:detail']);
});

test('needsSignIn flags only the stage auth and code signin error', () => {
  assert.equal(needsSignIn(Object.assign(new Error('x'), { stage: 'auth', code: 'signin' })), true);
  assert.equal(needsSignIn(Object.assign(new Error('x'), { stage: 'auth', code: 'other' })), false);
  assert.equal(needsSignIn(Object.assign(new Error('x'), { stage: 'query', code: 'signin' })), false);
  assert.equal(needsSignIn(Object.assign(new Error('x'), { code: 'signin' })), false);
  assert.equal(needsSignIn(new Error('signin')), false);
  assert.equal(needsSignIn(null), false);
  assert.equal(needsSignIn(undefined), false);
  assert.equal(needsSignIn('signin'), false);
});

const DRAFT = 'Why did Line 2 stop at 09:30?';
const ASK_OFF = { model: 'demo04', telemetry: false, prompt: 'Which line is slowest?' };

test('an Ask that needs sign-in keeps the typed draft and submits nothing', OPTS, async () => {
  const view = mountConnected(ASK_OFF);
  view.question.value = DRAFT;

  await submit(view);

  const answer = view.statusAt(0);
  assert.ok(answer.textContent.startsWith('Sign in to Fabric to ask.'));
  assert.equal(signInButtons(view.root).length, 1);
  assert.equal(view.question.value, DRAFT, 'the draft must stay in the box');
  assert.deepEqual(world.calls, [], 'no ask is sent before a press of Ask');
  assert.equal(view.send.disabled, false);
  assert.equal(view.question.disabled, false);
});

test('a successful Sign in keeps the draft and sends nothing until Ask is pressed again', OPTS, async () => {
  const view = mountConnected(ASK_OFF);
  view.question.value = DRAFT;
  await submit(view);
  const [button] = signInButtons(view.root);

  await button.onclick();
  await settle();

  assert.equal(world.signInCalls, 1);
  assert.equal(view.statusAt(0).textContent, 'Signed in. Your question is kept. Press Ask to send it.');
  assert.equal(view.question.value, DRAFT);
  assert.equal(signInButtons(view.root).length, 0);
  assert.equal(view.send.disabled, false, 'Ask must be ready for the user to press');
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(world.calls, [], 'the sign-in success must not submit the question');
});

test('the kept draft is sent once, unchanged, when the user presses Ask', OPTS, async () => {
  const view = mountConnected(ASK_OFF);
  view.question.value = DRAFT;
  await submit(view);
  await signInButtons(view.root)[0].onclick();
  await settle();

  await submit(view);

  assert.deepEqual(world.calls, ['ask']);
  const [request] = world.asks;
  assert.ok(request.messages.at(-1).content.includes(DRAFT), 'the sent question is the kept draft');
  assert.equal(view.statusAt(0).textContent, ASK_REPLY.result.content[0].text);
  assert.equal(view.question.value, '', 'the box is cleared only after an answer');
});

test('a failed Sign in in Ask keeps the control, the draft and submits nothing', OPTS, async () => {
  world.signIn = async () => { throw new Error('token leaked in message'); };
  const view = mountConnected(ASK_OFF);
  view.question.value = DRAFT;
  await submit(view);
  const [button] = signInButtons(view.root);

  await button.onclick();
  await settle();

  assert.equal(button.disabled, false);
  assert.equal(signInButtons(view.root).length, 1);
  assert.match(view.root.textContent, /Fabric sign-in did not complete/);
  assert.doesNotMatch(view.root.textContent, /token leaked/);
  assert.equal(view.question.value, DRAFT);
  assert.deepEqual(world.calls, []);
});

test('other Ask errors are not flagged as sign-in and keep the draft', OPTS, async t => {
  const cases = [
    ['an ask failure that carries the signin code', async () => { throw Object.assign(new Error('x'), { stage: 'query', code: 'signin' }); }],
    ['an auth failure with another code', async () => { throw Object.assign(new Error('y'), { stage: 'auth', code: 'other' }); }],
    ['a plain ask failure', async () => { throw new Error('boom'); }],
  ];
  for (const [label, handle] of cases) {
    await t.test(label, async () => {
      reset();
      world.signedIn = true;
      world.handle = handle;
      const view = mountConnected(ASK_OFF);
      view.question.value = DRAFT;

      await submit(view);

      assert.equal(view.statusAt(0).textContent,
        'No answer. Check Fabric IQ availability, sign-in and model access before retrying.');
      assert.equal(signInButtons(view.root).length, 0);
      assert.equal(view.question.value, DRAFT);
      assert.equal(view.send.disabled, false);
    });
  }
});

const TELEMETRY_ON = { model: 'demo04', telemetry: true, prompt: 'Which line is slowest?' };
const TELEMETRY_STOPPED = 'Telemetry stopped. Check F04_Emitter jobs and app permissions in Fabric before retrying.';

test('Start telemetry without a viewer offers one sign-in click and starts no job', OPTS, async () => {
  const view = mountConnected(TELEMETRY_ON);

  const stageIdx = view.root.childNodes.indexOf(world.twins[0].stage);
  const streamSlotIdx = view.root.childNodes.findIndex(n => findAll(n, c => c === view.start).length > 0);
  assert.ok(streamSlotIdx >= 0 && streamSlotIdx < stageIdx, 'Spark notebook streaming toolbar mounts at the top above the twin stage');

  await view.start.onclick();

  const status = view.statusAt(0);
  assert.ok(status.textContent.startsWith('Sign in to Fabric to start telemetry.'));
  assert.equal(signInButtons(view.root).length, 1);
  assert.deepEqual(world.calls, [], 'no startTelemetry before a press of Start');
  assert.equal(view.start.disabled, false);
});

test('a telemetry sign-in click never starts a job and the next Start press does', OPTS, async () => {
  const view = mountConnected(TELEMETRY_ON);
  await view.start.onclick();
  const [button] = signInButtons(view.root);

  await button.onclick();
  await settle();

  assert.equal(world.signInCalls, 1);
  assert.equal(view.statusAt(0).textContent, 'Signed in. Press Start telemetry when ready. F04_Emitter · Synthetic');
  assert.equal(view.start.focused, true, 'focus returns to Start');
  assert.equal(signInButtons(view.root).length, 0);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(world.calls, [], 'the sign-in success must not start telemetry');

  await view.start.onclick();

  assert.deepEqual(world.calls, ['startTelemetry']);
  assert.equal(view.statusAt(0).textContent,
    'F04_Emitter is active or started recently. No new job submitted. Check Fabric job history before retrying.');
  assert.equal(view.start.disabled, false);
});

test('other telemetry errors are not flagged as sign-in and stop with no sign-in control', OPTS, async t => {
  const cases = [
    ['a config failure', { create: Object.assign(new Error('config'), { stage: 'config', code: 'key' }) }],
    ['a query failure that carries the signin code', { handle: async () => { throw Object.assign(new Error('x'), { stage: 'query', code: 'signin' }); } }],
  ];
  for (const [label, failure] of cases) {
    await t.test(label, async () => {
      reset();
      world.signedIn = true;
      world.createError = failure.create;
      if (failure.handle) world.handle = failure.handle;
      const view = mountConnected(TELEMETRY_ON);

      await view.start.onclick();

      assert.equal(view.statusAt(0).textContent, TELEMETRY_STOPPED);
      assert.equal(signInButtons(view.root).length, 0);
      assert.equal(view.start.disabled, false);
      assert.equal(world.signInCalls, 0);
    });
  }
});

// D46 telemetry recovery. A valid start receipt is kept, so a failed read offers Resume on the same control and
// reads the same job, run and wave. Fixtures copy the producer: runId is S<yyyymmdd>T<hhmm>Z and jobId is a GUID.
// The loop's own 1 s pause after each verified frame is the only real wait, so every test stays within about 3 s.
const JOB = '44444444-4444-4444-8444-444444444444';
const RUN = 'S20261221T1717Z';
const RESUME = 'Resume telemetry';
const RAW_TRANSPORT = 'socket hang up ECONNRESET Bearer eyJraw.transport.detail';
const RECEIPT = { runId: RUN, jobId: JOB };
const TELEMETRY_OPTS = { timeout: 10000 };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// Reply of readTelemetry: { status, frame }. The frame names the domain, run and wave it was read for.
const frameFor = (wave, overrides = {}) => ({
  status: 'InProgress',
  frame: {
    domain: 'plant', runId: RUN, wave,
    rows: [{ Metric: 'productive_s', EntityId: 'Line 2', Value: 1000 + 100 * wave, State: 'live',
      LastSeen: '2026-12-21T16:17:00Z', Events: 4, Quality: 'good' }],
    ...overrides,
  },
});

// Each read takes the next scripted reply. An Error entry rejects that read with a raw transport message.
function scriptTelemetry(replies, receipt = RECEIPT) {
  const reads = [];
  const starts = [];
  world.signedIn = true;
  world.handle = async (action, params) => {
    if (action === 'startTelemetry') {
      starts.push(params);
      return receipt;
    }
    reads.push({ code: params.code, jobId: params.jobId, runId: params.runId, wave: params.wave });
    if (!replies.length) throw new Error('unscripted read');
    const next = replies.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  return { reads, starts };
}

// Holds the first read open so a test can unmount while it is in flight, then settles that read.
function holdRead() {
  const reads = [];
  const starts = [];
  let reached;
  const arrived = new Promise(resolve => { reached = resolve; });
  let pending;
  world.signedIn = true;
  world.handle = async (action, params) => {
    if (action === 'startTelemetry') {
      starts.push(params);
      return RECEIPT;
    }
    reads.push(params.wave);
    reached();
    return new Promise((resolve, reject) => { pending = { resolve, reject }; });
  };
  return { reads, starts, arrived, settle: (ok, value) => (ok ? pending.resolve(value) : pending.reject(value)) };
}

// The fake select has no selection of its own; the view reads selectedOptions as a browser does.
function selectMetric(view, key) {
  const picker = findAll(view.root, node => node.tag === 'select')[0];
  picker.value = key;
  picker.selectedOptions = [picker.childNodes.find(option => option.value === key)];
}
const plotOf = view => findAll(view.root, node => hasClass(node, 'signal-grid'))[0];

test('a read rejection after a valid start receipt offers Resume on the same control and submits nothing', TELEMETRY_OPTS, async () => {
  const { reads, starts } = scriptTelemetry([new Error(RAW_TRANSPORT)]);
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');

  await view.start.onclick();

  assert.equal(starts.length, 1);
  assert.deepEqual(reads, [{ code: '04', jobId: JOB, runId: RUN, wave: 1 }]);
  assert.equal(view.start.textContent, RESUME, 'the Start control becomes Resume');
  assert.equal(findAll(view.root, node => node.tag === 'button' && node.textContent === RESUME)[0], view.start,
    'Resume is the same control, not a new button');
  assert.equal(view.start.disabled, false);
  assert.ok(view.statusAt(0).textContent.includes(RUN), 'the status names the run');
  assert.ok(view.statusAt(0).textContent.includes(RESUME), 'the status names the next action');
  assert.doesNotMatch(view.root.textContent, /ECONNRESET|Bearer|socket hang up/, 'the raw transport error is not shown');
  assert.equal(signInButtons(view.root).length, 0);
  assert.equal(plotOf(view).childNodes.length, 0, 'no frame was verified, so none is drawn');
  await pause(50);
  assert.equal(starts.length, 1, 'no automatic resubmission');
  assert.equal(reads.length, 1, 'no automatic read');
});

test('Resume keeps the last verified frame and reads the same job, run and next wave', TELEMETRY_OPTS, async () => {
  const { reads, starts } = scriptTelemetry([frameFor(1), new Error(RAW_TRANSPORT), frameFor(2), new Error(RAW_TRANSPORT)]);
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');

  // Wave 1 is verified, then the loop's 1 s pause, then the wave 2 read rejects.
  await view.start.onclick();

  assert.equal(view.start.textContent, RESUME);
  assert.equal(plotOf(view).childNodes.length, 1);
  assert.match(plotOf(view).textContent, /1,100/);

  // Resume reads wave 2 with the same job and run, then the 1 s pause, then wave 3 rejects.
  await view.start.onclick();

  assert.equal(starts.length, 1, 'Resume never calls startTelemetry again');
  assert.deepEqual(reads, [
    { code: '04', jobId: JOB, runId: RUN, wave: 1 },
    { code: '04', jobId: JOB, runId: RUN, wave: 2 },
    { code: '04', jobId: JOB, runId: RUN, wave: 2 },
    { code: '04', jobId: JOB, runId: RUN, wave: 3 },
  ]);
  assert.equal(view.start.textContent, RESUME);
  assert.match(plotOf(view).textContent, /1,200/, 'the verified wave 2 frame is drawn');
  assert.doesNotMatch(plotOf(view).textContent, /1,100/, 'wave 1 is not redrawn as the current frame');
});

test('a mismatched or malformed first frame is not drawn or retained, and Resume reads the same wave', TELEMETRY_OPTS, async t => {
  const cases = [
    ['a wrong wave', frameFor(3)],
    ['a wrong domain', frameFor(1, { domain: 'cars' })],
    ['a wrong run', frameFor(1, { runId: 'S20261221T1718Z' })],
    ['rows that are not an array', frameFor(1, { rows: 'Rejected Line' })],
    ['more than 200 rows', frameFor(1, { rows: Array.from({ length: 201 }, () => frameFor(1).frame.rows[0]) })],
    ['a frame that is not an object', { status: 'InProgress', frame: 'Rejected Line' }],
  ];
  for (const [label, bad] of cases) {
    await t.test(label, async () => {
      reset();
      const { reads, starts } = scriptTelemetry([bad, new Error(RAW_TRANSPORT)]);
      const view = mountConnected(TELEMETRY_ON);
      selectMetric(view, 'productive_s');

      await view.start.onclick();

      assert.equal(plotOf(view).childNodes.length, 0, 'the mismatched frame is not drawn');
      assert.doesNotMatch(view.statusAt(0).textContent, /Last snapshot retained/, 'the mismatched frame is not retained');
      assert.doesNotMatch(view.root.textContent, /Rejected Line/, 'no part of the mismatched frame is shown');
      assert.equal(view.start.textContent, RESUME);

      await view.start.onclick();

      assert.equal(starts.length, 1);
      assert.deepEqual(reads, [
        { code: '04', jobId: JOB, runId: RUN, wave: 1 },
        { code: '04', jobId: JOB, runId: RUN, wave: 1 },
      ], 'no wave was verified, so Resume re-reads wave 1');
    });
  }
});

test('a mismatched frame after a verified one is not drawn and Resume asks for the wave still missing', TELEMETRY_OPTS, async () => {
  const { reads, starts } = scriptTelemetry([frameFor(1), frameFor(3), new Error(RAW_TRANSPORT)]);
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');

  // Wave 1 is verified, then the wave 2 read returns a wave 3 frame and is refused.
  await view.start.onclick();

  assert.equal(view.start.textContent, RESUME);
  assert.equal(plotOf(view).childNodes.length, 1);
  assert.match(plotOf(view).textContent, /1,100/);
  assert.doesNotMatch(plotOf(view).textContent, /1,300/, 'the wave 3 frame is not drawn');
  assert.doesNotMatch(view.statusAt(0).textContent, /wave 3\/10/, 'the status does not name the refused wave');

  await view.start.onclick();

  assert.equal(starts.length, 1);
  assert.deepEqual(reads, [
    { code: '04', jobId: JOB, runId: RUN, wave: 1 },
    { code: '04', jobId: JOB, runId: RUN, wave: 2 },
    { code: '04', jobId: JOB, runId: RUN, wave: 2 },
  ]);
});

test('after unmount an in-flight telemetry read that succeeds draws nothing and starts no further read', TELEMETRY_OPTS, async () => {
  const held = holdRead();
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');
  const unmount = mounted.at(-1);

  const flow = view.start.onclick();
  await held.arrived;
  unmount();
  held.settle(true, frameFor(1));
  await flow;
  await pause(20);

  assert.deepEqual(held.reads, [1]);
  assert.equal(plotOf(view).childNodes.length, 0, 'a frame that arrives after unmount is not drawn');
});

test('after unmount an in-flight telemetry read that is rejected starts nothing and reads nothing further', TELEMETRY_OPTS, async () => {
  const held = holdRead();
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');
  const unmount = mounted.at(-1);

  const flow = view.start.onclick();
  await held.arrived;
  unmount();
  held.settle(false, new Error(RAW_TRANSPORT));
  await flow;
  await pause(20);

  assert.deepEqual(held.reads, [1]);
  assert.equal(plotOf(view).childNodes.length, 0);
});

test('an invalid start receipt shows the stop message, makes no read and keeps no raw IDs', TELEMETRY_OPTS, async t => {
  const cases = [
    ['a jobId that is not a GUID', { runId: RUN, jobId: 'job-not-a-guid' }],
    ['a runId in the wrong shape', { runId: 'run 2026-12-21 17:17', jobId: JOB }],
    ['a missing runId', { jobId: JOB }],
  ];
  for (const [label, receipt] of cases) {
    await t.test(label, async () => {
      reset();
      const { reads, starts } = scriptTelemetry([], receipt);
      const view = mountConnected(TELEMETRY_ON);
      selectMetric(view, 'productive_s');

      await view.start.onclick();

      assert.equal(starts.length, 1);
      assert.deepEqual(reads, [], 'no read is made for an invalid receipt');
      assert.equal(view.statusAt(0).textContent, TELEMETRY_STOPPED);
      assert.equal(view.start.textContent, 'Start telemetry', 'there is no receipt to Resume');
      assert.doesNotMatch(view.root.textContent, /job-not-a-guid|run 2026/, 'the invalid IDs are not shown');
      assert.equal(plotOf(view).childNodes.length, 0);
    });
  }
});

test('a pending reply that is Completed without a frame, or has a null frame, interrupts and is not polled', TELEMETRY_OPTS, async t => {
  const cases = [
    ['Completed without a frame', { status: 'Completed' }],
    ['a null frame', { status: 'InProgress', frame: null }],
  ];
  for (const [label, bad] of cases) {
    await t.test(label, async () => {
      reset();
      const { reads, starts } = scriptTelemetry([bad, frameFor(2)]);
      const view = mountConnected(TELEMETRY_ON);
      selectMetric(view, 'productive_s');

      await view.start.onclick();

      assert.equal(starts.length, 1);
      assert.deepEqual(reads, [{ code: '04', jobId: JOB, runId: RUN, wave: 1 }],
        'the invalid reply is not read again, so there is no silent polling');
      assert.equal(view.start.textContent, RESUME);
      assert.ok(view.statusAt(0).textContent.includes(RUN), 'the status names the run');
      assert.ok(view.statusAt(0).textContent.includes(RESUME), 'the status names the next action');
      assert.equal(plotOf(view).childNodes.length, 0, 'no frame is drawn from the invalid reply');
    });
  }
});

test('a second Start press while a read is pending starts and reads nothing more', TELEMETRY_OPTS, async () => {
  const held = holdRead();
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');

  const flow = view.start.onclick();
  await held.arrived;
  await view.start.onclick();
  await view.start.onclick();

  assert.equal(view.start.disabled, true, 'Start is disabled while the read is pending');
  assert.equal(held.starts.length, 1);
  assert.deepEqual(held.reads, [1], 'the repeated presses add no read');

  held.settle(false, new Error(RAW_TRANSPORT));
  await flow;

  assert.equal(held.starts.length, 1, 'the repeated presses never start a job');
  assert.deepEqual(held.reads, [1]);
  assert.equal(view.start.textContent, RESUME);
  assert.doesNotMatch(view.root.textContent, /ECONNRESET|Bearer/, 'the raw transport error is not shown');
});

test('Resume through the final wave returns the control to Start and submits no new job', TELEMETRY_OPTS, async () => {
  // The loop's 1 s and 8 s waits are shortened for this test only, so nine resumed waves stay well inside the timeout.
  const waves = [frameFor(1), new Error(RAW_TRANSPORT)];
  for (let wave = 2; wave <= 10; wave++) waves.push(frameFor(wave));
  const { reads, starts } = scriptTelemetry(waves);
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => realSetTimeout(fn, ms >= 1000 ? 0 : ms, ...rest);
  try {
    await view.start.onclick();
    assert.equal(view.start.textContent, RESUME);

    await view.start.onclick();
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }

  assert.deepEqual(reads.map(read => read.wave), [1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(reads.every(read => read.jobId === JOB && read.runId === RUN), 'every read uses the same job and run');
  assert.ok(view.statusAt(0).textContent.includes('Final snapshot'));
  assert.equal(view.start.textContent, 'Start telemetry', 'the control returns to Start after wave 10');
  assert.equal(view.start.disabled, false);
  await pause(20);
  assert.equal(starts.length, 1, 'no new job is submitted after wave 10');
});

// Session loss, reauth and viewer identity. The harness client reports viewerId and drops replies that span a loss.
test('a session lost between waves offers one sign-in click, keeps the verified frame and reads nothing more', TELEMETRY_OPTS, async () => {
  const reads = [];
  const starts = [];
  world.signedIn = true;
  world.handle = async (action, params) => {
    if (action === 'startTelemetry') {
      starts.push(params);
      return RECEIPT;
    }
    reads.push({ jobId: params.jobId, runId: params.runId, wave: params.wave });
    // The session ends during the loop's 1 s pause after wave 1, so the wave 2 read is never invoked.
    if (params.wave === 1) setTimeout(() => { world.signedIn = false; }, 500);
    return frameFor(params.wave);
  };
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');

  await view.start.onclick();

  assert.deepEqual(reads, [{ jobId: JOB, runId: RUN, wave: 1 }]);
  assert.equal(starts.length, 1);
  assert.equal(view.start.textContent, RESUME);
  assert.equal(signInButtons(view.root).length, 1);
  assert.ok(view.statusAt(0).textContent.includes(RUN));
  assert.match(plotOf(view).textContent, /1,100/, 'the verified wave 1 frame is kept');
  assert.equal(world.signInCalls, 0, 'the loss alone never opens sign-in');
});

test('a session lost while a wave read is in flight discards that reply and offers one sign-in click', TELEMETRY_OPTS, async () => {
  const reads = [];
  world.signedIn = true;
  world.handle = async (action, params) => {
    if (action === 'startTelemetry') return RECEIPT;
    reads.push(params.wave);
    if (params.wave === 2) world.signedIn = false;
    return frameFor(params.wave);
  };
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');

  await view.start.onclick();

  assert.deepEqual(reads, [1, 2]);
  assert.equal(view.start.textContent, RESUME);
  assert.equal(signInButtons(view.root).length, 1);
  assert.match(plotOf(view).textContent, /1,100/, 'the verified wave 1 frame is kept');
  assert.doesNotMatch(plotOf(view).textContent, /1,200/, 'the reply that spanned the loss is not drawn');
  assert.doesNotMatch(view.statusAt(0).textContent, /wave 2\/10/);
});

test('a same-viewer reauth reads the same job and wave only after an explicit Resume', TELEMETRY_OPTS, async () => {
  const { reads, starts } = scriptTelemetry([frameFor(1), signinError(), frameFor(2)]);
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');

  await view.start.onclick();
  assert.equal(signInButtons(view.root).length, 1);

  const [button] = signInButtons(view.root);
  await button.onclick();
  await settle();
  await pause(20);

  assert.equal(world.signInCalls, 1);
  assert.equal(reads.length, 2, 'the reauth itself submits no read');
  assert.equal(view.start.textContent, RESUME);

  await view.start.onclick();

  assert.equal(starts.length, 1, 'Resume never calls startTelemetry again');
  assert.deepEqual(reads.map(read => read.wave), [1, 2, 2, 3]);
  assert.ok(reads.every(read => read.jobId === JOB && read.runId === RUN), 'every read uses the same job and run');
  assert.match(plotOf(view).textContent, /1,200/);
});

test('a reauth as a different viewer blocks Resume: the job is not read and no viewer ID is shown', TELEMETRY_OPTS, async () => {
  const { reads, starts } = scriptTelemetry([frameFor(1), signinError()]);
  world.signIn = async () => { world.signedIn = true; world.viewerId = 'viewer-two'; };
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');

  await view.start.onclick();
  const readsBeforeReauth = reads.length;

  const [button] = signInButtons(view.root);
  await button.onclick();
  await settle();
  await view.start.onclick();

  assert.equal(starts.length, 1, 'no job is started for the other viewer');
  assert.equal(reads.length, readsBeforeReauth, 'the other viewer reads nothing from the job');
  assert.doesNotMatch(view.root.textContent, /viewer-one|viewer-two/, 'the viewer ID is never shown');
});

test('an embedded session loss after a receipt offers Resume and never a sign-in control or popup', TELEMETRY_OPTS, async () => {
  const embeddedLoss = Object.assign(new Error('embedded handoff ended'), { stage: 'auth' });
  const { reads, starts } = scriptTelemetry([frameFor(1), embeddedLoss]);
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');

  await view.start.onclick();

  assert.equal(view.start.textContent, RESUME);
  assert.equal(signInButtons(view.root).length, 0, 'an embedded window offers no sign-in control');
  assert.equal(world.signInCalls, 0, 'no popup-capable sign-in starts');
  assert.equal(starts.length, 1);
  assert.deepEqual(reads.map(read => read.wave), [1, 2]);
});

// The producer accepts only the four job statuses and at least one row. A reply outside that set is refused.
test('a framed reply with a status outside the producer set is refused and keeps the prior wave', TELEMETRY_OPTS, async t => {
  for (const status of ['Failed', 'Bogus']) {
    await t.test(status, async () => {
      reset();
      const { reads } = scriptTelemetry([frameFor(1), { ...frameFor(2), status }]);
      const view = mountConnected(TELEMETRY_ON);
      selectMetric(view, 'productive_s');

      await view.start.onclick();

      assert.deepEqual(reads.map(read => read.wave), [1, 2], 'the refused wave is not polled further');
      assert.equal(view.start.textContent, RESUME);
      assert.match(plotOf(view).textContent, /1,100/, 'the prior wave is retained');
      assert.doesNotMatch(plotOf(view).textContent, /1,200/, 'the refused frame is not drawn');
      assert.doesNotMatch(view.statusAt(0).textContent, /wave 2\/10/);
    });
  }
});

test('a framed reply with no rows is refused and keeps the prior wave', TELEMETRY_OPTS, async () => {
  const { reads } = scriptTelemetry([frameFor(1), frameFor(2, { rows: [] })]);
  const view = mountConnected(TELEMETRY_ON);
  selectMetric(view, 'productive_s');

  await view.start.onclick();

  assert.deepEqual(reads.map(read => read.wave), [1, 2], 'the refused wave is not polled further');
  assert.equal(view.start.textContent, RESUME);
  assert.match(plotOf(view).textContent, /1,100/, 'the prior wave is retained');
  assert.doesNotMatch(plotOf(view).textContent, /unavailable/, 'an empty frame is not drawn as an unavailable metric');
  assert.doesNotMatch(view.statusAt(0).textContent, /wave 2\/10/);
});

// D47 building telemetry (09). The twin is a recorder here; its drawing is covered by building-twin.test.mjs.
// Waves come from tests/fixtures/building-09-waves.json, which mirrors the signals_model and building.kql projection.
const BUILDING_FIXTURE = JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/building-09-waves.json', import.meta.url)), 'utf8'));
const BUILDING_WAVE = n => structuredClone(BUILDING_FIXTURE.waves[String(n)]);
const ENTRY_09 = { id: '09', title: 'Building Twin' };
const TELEMETRY_09 = { model: 'demo09', telemetry: true, prompt: 'Which room is using power after hours?' };
const BUILDING_STOPPED = 'Telemetry stopped. Check F09_BuildingSensors jobs and app permissions in Fabric before retrying.';
const NOT_LIVE = 'Retained data is not live.';
const building = (n, overrides = {}) => ({ status: 'InProgress', frame: { ...BUILDING_WAVE(n), ...overrides } });
const powerSeen = n => BUILDING_WAVE(n).rows.find(row => row.Metric === 'power_kw').LastSeen;
const twinOf = () => {
  assert.equal(world.twins.length, 1, 'one building twin is mounted per 09 view');
  return world.twins[0];
};
const lastTwinStatus = () => twinOf().statuses.at(-1) ?? '';

test('the 09 view names F09_BuildingSensors and offers its six device metrics', OPTS, () => {
  const view = mountConnected(TELEMETRY_09, ENTRY_09);

  assert.equal(view.statusAt(0).textContent, 'F09_BuildingSensors · 10 waves, 20 s apart · Synthetic');
  const metrics = findAll(view.root, node => node.tag === 'option').map(node => node.textContent);
  assert.deepEqual(metrics, ['Power kW', 'Heating', 'Occupancy', 'Wi-Fi devices', 'Motion', 'Lights']);
});

test('a 09 config failure stops with the 09 stop message and offers no sign-in control', OPTS, async () => {
  world.signedIn = true;
  world.createError = Object.assign(new Error('config'), { stage: 'config', code: 'key' });
  const view = mountConnected(TELEMETRY_09, ENTRY_09);

  await view.start.onclick();

  assert.equal(view.statusAt(0).textContent, BUILDING_STOPPED);
  assert.equal(signInButtons(view.root).length, 0);
  assert.equal(view.start.disabled, false);
  assert.equal(world.signInCalls, 0);
});

test('a 09 read rejection after wave 1 keeps wave 1, and Resume reads wave 2 of the same job', TELEMETRY_OPTS, async () => {
  const { reads, starts } = scriptTelemetry([building(1), new Error(RAW_TRANSPORT), building(2), new Error(RAW_TRANSPORT)], RECEIPT);
  const view = mountConnected(TELEMETRY_09, ENTRY_09);
  selectMetric(view, 'power_kw');

  await view.start.onclick();

  assert.equal(view.start.textContent, RESUME);
  assert.match(plotOf(view).textContent, new RegExp(powerSeen(1).replace(/[.]/g, '\\.')), 'wave 1 is drawn');

  await view.start.onclick();

  assert.equal(starts.length, 1, 'Resume never calls startTelemetry again');
  assert.deepEqual(reads.map(read => read.wave), [1, 2, 2, 3]);
  assert.ok(reads.every(read => read.code === '09' && read.jobId === JOB && read.runId === RUN), 'every read is 09 on the same job and run');
  assert.deepEqual(twinOf().frames.map(frame => frame.wave), [1, 2], 'the twin received the two verified waves in order');
  assert.match(plotOf(view).textContent, new RegExp(powerSeen(2).replace(/[.]/g, '\\.')), 'verified wave 2 is drawn');
});

// A malformed wave after a verified wave 1 is refused. It must not advance the wave, replace wave 1 on screen,
// reach the twin, or be read again without an explicit Resume. Resume then reads wave 2 of the same job.
test('a malformed 09 wave after wave 1 neither advances nor replaces it, and Resume reads wave 2', { timeout: 60000 }, async t => {
  const cases = [
    ['a wrong domain', building(2, { domain: 'plant' })],
    ['a wrong run', building(2, { runId: 'S20261221T1718Z' })],
    ['a wrong wave number', building(2, { wave: 3 })],
    ['empty rows', building(2, { rows: [] })],
    ['rows that are not an array', building(2, { rows: 'Rejected Line' })],
    ['a null row', building(2, { rows: [null, ...BUILDING_WAVE(2).rows.slice(1)] })],
    ['more than 200 rows', building(2, { rows: Array.from({ length: 201 }, () => BUILDING_WAVE(2).rows[0]) })],
    ['a null frame', { status: 'InProgress', frame: null }],
    ['a Failed status with a frame', { ...building(2), status: 'Failed' }],
  ];
  for (const [label, bad] of cases) {
    await t.test(label, async () => {
      reset();
      assert.notEqual(powerSeen(1), powerSeen(2), 'the two waves are distinguishable on screen');
      const { reads } = scriptTelemetry([building(1), bad, building(2), new Error(RAW_TRANSPORT)], RECEIPT);
      const view = mountConnected(TELEMETRY_09, ENTRY_09);
      selectMetric(view, 'power_kw');

      await view.start.onclick();

      assert.deepEqual(reads.map(read => read.wave), [1, 2], 'the malformed wave is not read past');
      assert.deepEqual(twinOf().frames.map(frame => frame.wave), [1], 'the twin never receives the malformed wave');
      assert.match(plotOf(view).textContent, new RegExp(powerSeen(1).replace(/[.]/g, '\\.')), 'wave 1 stays on screen');
      assert.doesNotMatch(plotOf(view).textContent, new RegExp(powerSeen(2).replace(/[.]/g, '\\.')), 'the malformed wave is not drawn');
      assert.doesNotMatch(view.statusAt(0).textContent, /wave 2\/10/, 'the status does not advance to the malformed wave');
      assert.equal(view.start.textContent, RESUME, 'Resume is offered');
      assert.ok(view.statusAt(0).textContent.includes(RUN));

      await view.start.onclick();

      assert.deepEqual(reads.map(read => read.wave), [1, 2, 2, 3], 'Resume reads wave 2 of the same job');
      assert.deepEqual(twinOf().frames.map(frame => frame.wave), [1, 2]);
      assert.match(plotOf(view).textContent, new RegExp(powerSeen(2).replace(/[.]/g, '\\.')));
    });
  }
});

// A sign-in interruption keeps the verified wave on screen, so the status must say it is retained and not live.
test('a sign-in interruption after wave 1 marks the retained wave not live, before and after the sign-in click', TELEMETRY_OPTS, async () => {
  const { reads, starts } = scriptTelemetry([building(1), signinError()], RECEIPT);
  const view = mountConnected(TELEMETRY_09, ENTRY_09);
  selectMetric(view, 'power_kw');

  await view.start.onclick();

  assert.deepEqual(reads.map(read => read.wave), [1, 2]);
  assert.equal(starts.length, 1);
  assert.equal(signInButtons(view.root).length, 1);
  assert.match(plotOf(view).textContent, new RegExp(powerSeen(1).replace(/[.]/g, '\\.')), 'wave 1 is kept on screen');
  assert.ok(view.statusAt(0).textContent.includes('Snapshot retained: wave 1/10.'), 'the status names the retained wave');
  assert.ok(view.statusAt(0).textContent.includes(NOT_LIVE), 'the status marks the retained wave not live');
  assert.ok(lastTwinStatus().includes(NOT_LIVE), 'the building view is told the retained wave is not live');

  const [button] = signInButtons(view.root);
  await button.onclick();
  await settle();

  assert.equal(world.signInCalls, 1);
  assert.equal(view.start.textContent, RESUME);
  assert.ok(view.statusAt(0).textContent.includes('Snapshot retained: wave 1/10.'), 'the status still names the retained wave');
  assert.ok(view.statusAt(0).textContent.includes(NOT_LIVE), 'the status still marks the retained wave not live');
  assert.deepEqual(reads.map(read => read.wave), [1, 2], 'the sign-in click reads nothing');
});

// A different viewer may not resume the job. The retained wave stays on screen and is marked not live, and no viewer ID is shown.
test('a wrong-viewer interruption after wave 1 marks the retained wave not live and shows no viewer ID', TELEMETRY_OPTS, async () => {
  const { reads, starts } = scriptTelemetry([building(1), signinError()], RECEIPT);
  world.signIn = async () => { world.signedIn = true; world.viewerId = 'viewer-two'; };
  const view = mountConnected(TELEMETRY_09, ENTRY_09);
  selectMetric(view, 'power_kw');

  await view.start.onclick();
  const [button] = signInButtons(view.root);
  await button.onclick();
  await settle();
  await view.start.onclick();

  assert.equal(starts.length, 1, 'no job is started for the other viewer');
  assert.deepEqual(reads.map(read => read.wave), [1, 2], 'the other viewer reads nothing from the job');
  assert.equal(view.start.textContent, RESUME);
  assert.match(view.statusAt(0).textContent, /Use the original Fabric account to continue\./);
  assert.ok(view.statusAt(0).textContent.includes('Snapshot retained: wave 1/10.'), 'the status names the retained wave');
  assert.ok(view.statusAt(0).textContent.includes(NOT_LIVE), 'the status marks the retained wave not live');
  assert.ok(lastTwinStatus().includes(NOT_LIVE), 'the building view is told the retained wave is not live');
  assert.match(plotOf(view).textContent, new RegExp(powerSeen(1).replace(/[.]/g, '\\.')), 'wave 1 is kept on screen');
  assert.doesNotMatch(view.root.textContent, /viewer-one|viewer-two/, 'the viewer ID is never shown');
});

// The fixture must match the producer shape: two waves, 36 device rows each, the 14 projected columns and the DeviceId key.
test('the 09 wave fixture has waves 1 and 2 with 36 rows of the 14 projected columns each', () => {
  const COLUMNS = ['AfterHours', 'DeviceId', 'EntityId', 'Events', 'ExpectedKW', 'Floor', 'LastSeen', 'Metric',
    'Quality', 'RoomName', 'SilentSec', 'State', 'Unit', 'Value'];
  assert.deepEqual(Object.keys(BUILDING_FIXTURE.waves), ['1', '2']);
  for (const n of [1, 2]) {
    const wave = BUILDING_FIXTURE.waves[String(n)];
    assert.equal(wave.domain, 'building');
    assert.equal(wave.runId, RUN);
    assert.equal(wave.wave, n);
    assert.equal(wave.rows.length, 36, `wave ${n} has one row per room and metric`);
    for (const row of wave.rows) {
      assert.deepEqual(Object.keys(row).sort(), COLUMNS);
      assert.equal(row.DeviceId, `${row.EntityId}:${row.Metric}`);
      assert.ok(['live', 'unknown'].includes(row.State), `state ${row.State} is a producer state`);
    }
  }
});

test('D58.0: Ask Fabric IQ unwraps AskPowerBI JSON envelopes (including >16KB QueriesRan) and strips internal Instructions/DAX', OPTS, async () => {
  world.signedIn = true;
  const largeQueries = Array.from({ length: 40 }, (_, i) => ({
    DataSourceId: `ds-${i}`,
    DaxQuery: `EVALUATE TOPN(25, SUMMARIZECOLUMNS('Fact'[Line_${i}], "Defects", ${'1 + '.repeat(90)}0))`,
  }));
  const envelope = JSON.stringify({
    Instructions: 'The following instructions **must** be followed when presenting the AskPowerBI tool result to the user.',
    QueriesRan: largeQueries,
    Answer: 'The linked asset **Packing** recorded two warnings in wave 4 (synthetic).',
    Status: 'completed',
    PatternWarnings: ['Avoid raw column references'],
  });
  assert.ok(envelope.length > 16000, 'test envelope exceeds legacy 16000-char limit');
  world.handle = async () => ({
    result: { content: [{ type: 'text', text: envelope }], isError: false },
  });

  const view = mountConnected(ASK_OFF);
  view.question.value = 'Which asset had warnings?';
  await submit(view);

  const rendered = view.statusAt(0).textContent;
  assert.equal(rendered, 'The linked asset Packing recorded two warnings in wave 4 (synthetic).');
  assert.doesNotMatch(rendered, /Instructions|QueriesRan|EVALUATE|PatternWarnings|\*\*/);
});

