import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import * as esbuild from 'esbuild';

// Compiled readTelemetry for Building (09). The TypeScript source is bundled here with the Fabric SDK
// and the per-deployment bindings stubbed, and fetch is mocked at the network boundary.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'rayfin', 'functions', 'src', 'function_app.ts');

const WORKSPACE = '11111111-1111-4111-8111-111111111111';
const NOTEBOOK = '22222222-2222-4222-8222-222222222222';
const LAKE = '33333333-3333-4333-8333-333333333333';
const JOB = '44444444-4444-4444-8444-444444444444';
const RUN = 'S20261216T0930Z';

const stubs = {
  name: 'stubs',
  setup(build) {
    build.onResolve({ filter: /^@microsoft\/fabric-user-data-functions$/ }, () => ({ path: 'sdk', namespace: 'stub' }));
    build.onResolve({ filter: /^\.\/bindings\.js$/ }, () => ({ path: 'bindings', namespace: 'stub' }));
    build.onLoad({ filter: /^sdk$/, namespace: 'stub' }, () => ({ resolveDir: ROOT, contents: `
      export const AudienceType = { Fabric: 'Fabric', Storage: 'Storage' };
      export class UserDataFunctions { func(name, action) { globalThis.__udfFunctions[name] = action; } }` }));
    build.onLoad({ filter: /^bindings$/, namespace: 'stub' }, () => ({ resolveDir: ROOT, contents: `
      export const workspace = '${WORKSPACE}';
      export const sources = { '09': { domain: 'building', notebook: '${NOTEBOOK}', lake: '${LAKE}' } };` }));
  },
};

globalThis.__udfFunctions = {};
const built = await esbuild.build({ entryPoints: [SOURCE], bundle: true, write: false, format: 'esm',
  platform: 'node', logLevel: 'silent', plugins: [stubs] });
await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
const readTelemetry = globalThis.__udfFunctions.readTelemetry;

const ctx = { user: { id: 'user-1' }, Tokens: { Fabric: 'fabric-token', Storage: 'storage-token' } };

const ROOMS = [
  ['R101', 'Reception', 1, 4.5], ['R102', 'Studio', 1, 3.5], ['R103', 'Cafe', 1, 4.5],
  ['R201', 'Library', 2, 3.5], ['R202', 'Boardroom', 2, 2.5], ['R203', 'Workshop', 2, 2.5],
];
const METRICS = [['power_kw', 'kW'], ['heating', 'flag'], ['occupied', 'flag'], ['wifi', 'count'],
  ['motion', 'flag'], ['lights', 'flag']];

// Final-wave frame. Rooms are live at 08:33:00Z. R202 is silent since 08:31:40Z, 80 s earlier, when
// consistent. The `forge` hook edits one row to produce the defect under test.
function frame(forge = () => {}) {
  const rows = [];
  for (const [id, name, floor, open] of ROOMS) {
    const silent = id === 'R202';
    for (const [metric, unit] of METRICS) {
      const flag = unit === 'flag';
      rows.push({
        EntityId: id, Metric: metric, Value: metric === 'power_kw' ? 3.2 : flag ? 1 : 12,
        Unit: unit, Quality: 'ok',
        LastSeen: silent ? '2026-12-16T08:31:40Z' : '2026-12-16T08:33:00Z',
        Events: silent ? 6 : 10, SilentSec: silent ? 80 : 0, State: silent ? 'silent' : 'live',
        DeviceId: `${id}:${metric}`, RoomName: name, Floor: floor, AfterHours: false, ExpectedKW: open,
      });
    }
  }
  forge(rows.find(r => r.EntityId === 'R202' && r.Metric === 'occupied'));
  return { runId: RUN, domain: 'building', wave: 10, rows };
}

// Routes the two network calls: the job status and the OneLake wave frame.
function mockFetch(t, body) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push(String(url));
    if (String(url).includes('/gallery-signals/')) {
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({ id: JOB, status: 'Completed' }), { status: 200,
      headers: { 'content-type': 'application/json' } });
  });
  return calls;
}

test('building telemetry 1: a consistent final-wave frame with R202 silent at 80 s is read through readTelemetry', async t => {
  mockFetch(t, frame());
  const result = JSON.parse(await readTelemetry(ctx, '09', JOB, RUN, 10));
  assert.equal(result.status, 'Completed');
  assert.equal(result.frame.rows.length, 36);
});

test('building telemetry 2: a final-wave R202 occupied row that claims live with SilentSec 0 but LastSeen 80 s old is refused', async t => {
  mockFetch(t, frame(row => {
    row.Value = 1;
    row.Quality = 'ok';
    row.Events = 6;
    row.SilentSec = 0;
    row.State = 'live';
  }));
  await assert.rejects(readTelemetry(ctx, '09', JOB, RUN, 10), /Telemetry mismatch/);
});
