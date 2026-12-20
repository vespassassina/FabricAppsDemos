import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startBriefing } from '../src/briefing.mjs';

// src/briefing.mjs is exercised without a DOM. The render sink records every
// view state, and the client is a plain fake at the Fabric read boundary, so
// nothing reaches a cloud service or writes to disk.

const CLOSE_JAN = Object.freeze({ month: '2025-01', signed: true, revision: 1 });
const CLOSE_JAN_REVISED = Object.freeze({ month: '2025-01', signed: true, revision: 2 });
const CLOSE_FEB = Object.freeze({ month: '2025-02', signed: true, revision: 1 });
const RAW_MARKUP = '<img src=x onerror="alert(1)">';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function harness(readClose) {
  const renders = [];
  const client = {
    readCalls: [],
    disposeCount: 0,
    readClose(month) {
      client.readCalls.push(month);
      return readClose(month, client.readCalls.length);
    },
    dispose() {
      client.disposeCount += 1;
    },
  };
  const createClient = async () => client;
  const briefing = startBriefing(createClient, state => renders.push(state));
  return { briefing, renders, client };
}

// Lets every pending microtask and immediate callback settle before the
// assertion, so a stale render that would arrive late is visible.
const flush = () => new Promise(resolve => setImmediate(resolve));

test('load renders loading, then ready with the signed close for the month', async () => {
  const { briefing, renders, client } = harness(async () => CLOSE_JAN);

  await briefing.load('2025-01');

  assert.deepEqual(renders, [
    { state: 'loading', month: '2025-01' },
    { state: 'ready', month: '2025-01', close: CLOSE_JAN },
  ]);
  assert.deepEqual(client.readCalls, ['2025-01']);
  briefing.dispose();
  assert.equal(client.disposeCount, 1);
});

test('repeated load of the same month clears the ready view while the new read is in flight', async () => {
  const second = deferred();
  const { briefing, renders } = harness((month, call) =>
    call === 1 ? Promise.resolve(CLOSE_JAN) : second.promise);
  await briefing.load('2025-01');
  assert.deepEqual(renders.at(-1), { state: 'ready', month: '2025-01', close: CLOSE_JAN });

  const pending = briefing.load('2025-01');
  await flush();
  assert.deepEqual(renders.at(-1), { state: 'loading', month: '2025-01' },
    'the previous ready close must not stay on screen while the reload is pending');

  second.resolve(CLOSE_JAN_REVISED);
  await pending;
  assert.deepEqual(renders.at(-1), { state: 'ready', month: '2025-01', close: CLOSE_JAN_REVISED });
});

test('latest load wins when an earlier month resolves after a later one', async () => {
  const jan = deferred();
  const { briefing, renders } = harness(month =>
    month === '2025-01' ? jan.promise : Promise.resolve(CLOSE_FEB));

  const earlier = briefing.load('2025-01');
  const latest = briefing.load('2025-02');
  await latest;
  jan.resolve(CLOSE_JAN);
  await earlier;
  await flush();

  assert.deepEqual(renders.at(-1), { state: 'ready', month: '2025-02', close: CLOSE_FEB });
  assert.deepEqual(
    renders.filter(render => render.month === '2025-01' && render.state !== 'loading'),
    [],
    'a late close for a superseded month must not render',
  );
});

test('a failed read renders a safe error without raw markup, then retry recovers', async () => {
  const { briefing, renders, client } = harness(async (month, call) => {
    if (call === 1) throw new Error(RAW_MARKUP);
    return CLOSE_JAN;
  });

  await briefing.load('2025-01');

  const failed = renders.at(-1);
  assert.deepEqual(Object.keys(failed).sort(), ['message', 'month', 'state']);
  assert.equal(failed.state, 'error');
  assert.equal(failed.month, '2025-01');
  assert.equal(typeof failed.message, 'string');
  assert.ok(failed.message.length > 0, 'the error message must not be empty');
  assert.ok(!failed.message.includes(RAW_MARKUP), 'raw error text must not reach the view');
  assert.ok(!failed.message.includes('<'), 'the message must be plain text, not markup');

  await briefing.load('2025-01');

  assert.deepEqual(renders.slice(-2), [
    { state: 'loading', month: '2025-01' },
    { state: 'ready', month: '2025-01', close: CLOSE_JAN },
  ]);
  assert.deepEqual(client.readCalls, ['2025-01', '2025-01']);
});

test('dispose suppresses a late render and disposes the client', { timeout: 3000 }, async () => {
  const jan = deferred();
  const readStarted = deferred();
  const { briefing, renders, client } = harness(() => {
    readStarted.resolve();
    return jan.promise;
  });

  const pending = briefing.load('2025-01');
  await readStarted.promise;
  briefing.dispose();
  jan.resolve(CLOSE_JAN);
  await pending;
  await flush();

  assert.deepEqual(
    renders.filter(render => render.state !== 'loading'),
    [],
    'no ready or error render may happen after navigation disposal',
  );
  assert.equal(client.disposeCount, 1);
});
