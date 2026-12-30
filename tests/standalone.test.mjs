import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { catalogue } from '../src/catalogue.mjs';
import { stageDemo, stageGallery } from '../scripts/standalone.mjs';

// Fixtures are fake. Every demo gets values unique to its code, so a leak across packages is visible.
const repo = fileURLToPath(new URL('../', import.meta.url));
const CODES = Array.from({ length: 22 }, (_, i) => String(i + 1).padStart(2, '0'));
const WORKSPACE = '00000000-0000-4000-8000-0000000000a1';
const SQL = '00000000-0000-4000-8000-0000000000b5';
const DEMO_DATA_FILES = [
  'site/bindings.mjs', 'site/briefing.mjs', 'site/sample-data.mjs',
  'site/workforce.mjs', 'site/industry-data.mjs', 'site/decision-sample.mjs',
];
const BAD_GALLERY_URLS = [
  'http://fake-demo-05.webapp.fabricapps.net/',
  'https://fake-demo-05.webapp.fabricapps.net',
  'https://fake-demo-05.webapp.fabricapps.net.evil.example/',
  'https://evil.example/fake-demo-05.webapp.fabricapps.net/',
  'https://fake-demo-05.webapp.fabricapps.net/?x=1',
  'https://fake-demo-05.webapp.fabricapps.net/#fragment',
  'https://user@fake-demo-05.webapp.fabricapps.net/',
  'https://fake-demo-05.webapp.fabricapps.net:8443/',
  'https://fake.demo.webapp.fabricapps.net/',
  'https://-fake-.webapp.fabricapps.net/',
  'https://fake-demo-05.webapp.fabricapps.net/nested/',
  'javascript:alert(1)',
  '',
];

const galleryUrlFor = code => `https://fake-demo-${code}.webapp.fabricapps.net/`;
// Syntactically valid, unique per kind and code. Kind digit 1 model, 2 agent, 3 notebook, 4 lake.
const uuidFor = (kind, code) => {
  const index = { model: 1, agent: 2, notebook: 3, lake: 4 }[kind];
  return `0000000${index}-0000-4000-8000-0000000000${code}`;
};
const DOMAIN = { '04': 'plant', '08': 'cars', '09': 'building', '16': 'grid', '18': 'telecom', '20': 'aviation', '22': 'finops' };
const demoValues = code => {
  const agent = uuidFor('agent', code);
  return {
    model: uuidFor('model', code),
    agent,
    mcp: `https://api.fabric.microsoft.com/v1/mcp/workspaces/${WORKSPACE}/dataagents/${agent}/agent`,
    prompt: `Fake prompt ${code}`,
  };
};
const telemetryFor = code => ({
  domain: DOMAIN[code],
  notebook: uuidFor('notebook', code),
  lake: uuidFor('lake', code),
});

// Each demo binds its own model UUID. The connector name is derived in the manifest: finance for 01, demoXX otherwise.
function demoInput(code, { telemetry } = {}) {
  const input = {
    code,
    galleryUrl: galleryUrlFor(code),
    binding: { ...demoValues(code), telemetry: false },
    workspace: WORKSPACE,
  };
  if (code === '05') input.sql = SQL;
  if (telemetry) {
    input.telemetry = telemetry;
    input.binding.telemetry = true;
  }
  return input;
}

function galleryUrls(overrides = {}) {
  return Object.fromEntries(CODES.map(code => [code, overrides[code] ?? `https://fake-gallery-${code}.webapp.fabricapps.net/`]));
}

// Only remove a directory this test staged: it must have a site folder and must not contain the repository.
function discard(root) {
  const toRepo = relative(root, repo);
  const containsRepo = toRepo === '' || (!toRepo.startsWith('..') && !isAbsolute(toRepo));
  if (!isAbsolute(root) || containsRepo || !existsSync(join(root, 'site'))) {
    throw new Error(`Refusing to remove ${root}: not a staged package root.`);
  }
  rmSync(root, { recursive: true, force: true });
}

function track(t, root) {
  t.after(() => {
    if (typeof root === 'string' && isAbsolute(root) && existsSync(join(root, 'site'))) discard(root);
  });
}

function assertPackageRoot(root) {
  assert.equal(typeof root, 'string');
  assert.ok(isAbsolute(root), `package root must be absolute: ${root}`);
  assert.ok(existsSync(root) && statSync(root).isDirectory(), `package root must be an existing directory: ${root}`);
}

async function demo(t, input) {
  const root = await stageDemo(input);
  track(t, root);
  assertPackageRoot(root);
  return root;
}

async function gallery(t, input) {
  const root = await stageGallery(input);
  track(t, root);
  assertPackageRoot(root);
  return root;
}

function filesUnder(root) {
  return readdirSync(root, { recursive: true })
    .map(path => path.split(sep).join('/'))
    .filter(path => statSync(join(root, path)).isFile());
}

const text = (root, path) => readFileSync(join(root, path), 'utf8');

const quotedCodes = source => [...new Set([...source.matchAll(/(['"])(\d{2})\1/g)].map(m => m[2]))].sort();

async function launchOf(root) {
  const module = await import(pathToFileURL(join(root, 'site', 'launch.mjs')).href);
  return module.launch;
}

// A rejection must be an Error whose message names the failed field. A success creates a package, so discard it.
async function assertRejects(call, pattern, label) {
  let accepted;
  try {
    accepted = await call();
  } catch (error) {
    // A crash in the module is not a contract rejection.
    assert.ok(error instanceof Error, `${label}: rejection must be an Error`);
    assert.ok(!(error instanceof ReferenceError) && !(error instanceof TypeError), `${label}: module crashed: ${error.message}`);
    assert.match(error.message, pattern, `${label}: message must name the failed field`);
    return;
  }
  if (typeof accepted === 'string' && isAbsolute(accepted) && existsSync(join(accepted, 'site'))) discard(accepted);
  assert.fail(`${label}: accepted, expected a rejection`);
}

// Fixture check: the 20 codes and the producer's catalogue must agree before any gallery assertion.
test('fixtures match the 22 catalogue codes in order', () => {
  assert.deepEqual(catalogue.map(({ id }) => id), CODES);
  assert.equal(new Set(Object.values(galleryUrls())).size, 22);
});

test('stageDemo returns a fresh absolute package root on each call', async t => {
  const input = demoInput('05');
  const first = await demo(t, input);
  const second = await demo(t, input);
  assert.notEqual(first, second);
});

test('stageDemo 05 binds its own model, assistant, MCP, prompt, workspace and SQL only', async t => {
  const root = await demo(t, demoInput('05'));
  const bindings = text(root, 'site/bindings.mjs');
  for (const value of Object.values(demoValues('05'))) assert.ok(bindings.includes(value), `missing ${value}`);
  assert.ok(bindings.includes(WORKSPACE), 'workspace UUID must be bound');
  assert.ok(bindings.includes(SQL), 'SQL UUID must be bound for 05');
  assert.deepEqual(quotedCodes(bindings), ['05'], 'bindings must name exactly one demo code');
});

test('stageDemo 05 launch module exports exactly its code and gallery URL', async t => {
  const root = await demo(t, demoInput('05'));
  assert.deepEqual(await launchOf(root), { code: '05', galleryUrl: galleryUrlFor('05') });
});

test('stageDemo 05 ships no telemetry function sources', async t => {
  const root = await demo(t, demoInput('05'));
  for (const path of filesUnder(root).filter(path => path.startsWith('rayfin/'))) {
    assert.doesNotMatch(text(root, path), /startTelemetry|readTelemetry/, `${path} must not carry the telemetry function`);
  }
});

test('stageDemo 05 never carries telemetry identifiers staged earlier for 04', async t => {
  await demo(t, demoInput('04', { telemetry: telemetryFor('04') }));
  const root = await demo(t, demoInput('05'));
  // The domain name is skipped: the shared catalogue ships the 04 slug 'plant' in every package.
  const identifiers = [telemetryFor('04').notebook, telemetryFor('04').lake];
  for (const path of filesUnder(root)) {
    const source = text(root, path);
    for (const value of identifiers) assert.ok(!source.includes(value), `${path} leaked ${value} from 04`);
  }
});

for (const code of ['04', '08', '09', '16', '18', '20', '22']) {
  test(`stageDemo ${code} binds its telemetry triple and only its own code`, async t => {
    const root = await demo(t, demoInput(code, { telemetry: telemetryFor(code) }));
    await checkNotebookRequest(root, code);
    const bindings = text(root, 'site/bindings.mjs');
    for (const value of Object.values(telemetryFor(code))) assert.ok(bindings.includes(value), `missing ${value}`);
    assert.deepEqual(quotedCodes(bindings), [code]);
    assert.deepEqual(await launchOf(root), { code, galleryUrl: galleryUrlFor(code) });
  });
}

async function checkNotebookRequest(root, code) {
  const functions = {};
  let request, target;
  const source = text(root, 'rayfin/functions/dist/src/function_app.js');
  runInNewContext(source.replace(/^import .*;$/gm, ''), {
    UserDataFunctions: class { func(name, action) { functions[name] = action; } },
    workspace: WORKSPACE, sources: { [code]: telemetryFor(code) }, AbortSignal, URL, TextDecoder,
    async fetch(url, options) {
      if (!options.body) return Response.json({ value: [] });
      target = url;
      request = JSON.parse(options.body);
      return new Response(null, { status: 202, headers: { location: `${url.split('?')[0]}/${SQL}` } });
    },
  });
  const receipt = JSON.parse(await functions.startTelemetry({ user: { id: 'presenter' }, Tokens: {} }, code));
  assert.match(receipt.runId, /^S\d{8}T\d{4}Z$/);
  const base = `https://api.fabric.microsoft.com/v1/workspaces/${WORKSPACE}`;
  const id = telemetryFor(code).notebook;
  assert.equal(target, code === '09' ? `${base}/notebooks/${id}/jobs/execute/instances?beta=false`
    : `${base}/items/${id}/jobs/instances?jobType=RunNotebook`);
  assert.deepEqual(request, code === '09' ? { executionData: { compute: 'Spark' }, parameters: [
    { name: 'runId', type: 'Text', value: receipt.runId },
    { name: '_inlineInstallationEnabled', type: 'Boolean', value: true },
  ] } : { executionData: { parameters: { runId: { type: 'string', value: receipt.runId } } } });
}

test('stageDemo 01 binds its model UUID under the finance connector name', async t => {
  const root = await demo(t, demoInput('01'));
  const manifest = text(root, 'rayfin/rayfin.yml');
  assert.ok(manifest.includes(uuidFor('model', '01')), 'model UUID must be bound');
  assert.match(manifest, /^\s*-\s*name:\s*finance\s*$/m, 'connector name must be finance');
  assert.deepEqual(quotedCodes(text(root, 'site/bindings.mjs')), ['01']);
});

test('stageDemo rejects telemetry enabled without telemetry details', async t => {
  const input = demoInput('04');
  input.binding.telemetry = true;
  await assertRejects(() => stageDemo(input), /telemetry/i, 'telemetry true without details');
});

test('stageDemo rejects telemetry details on a demo whose telemetry is off', async t => {
  for (const code of ['04', '05']) {
    const input = demoInput(code);
    input.telemetry = telemetryFor(code);
    await assertRejects(() => stageDemo(input), /telemetry/i, `telemetry details with binding.telemetry false for ${code}`);
  }
});

test('stageDemo rejects telemetry for codes without a telemetry function', async t => {
  for (const code of ['01', '05', '17']) {
    const input = demoInput(code);
    input.telemetry = telemetryFor('04');
    input.binding.telemetry = true;
    await assertRejects(() => stageDemo(input), /telemetry/i, `telemetry enabled for ${code}`);
  }
});

test('stageDemo rejects a telemetry domain that does not match its code', async t => {
  const input = demoInput('04', { telemetry: telemetryFor('04') });
  input.telemetry.domain = DOMAIN['08'];
  await assertRejects(() => stageDemo(input), /domain|telemetry/i, '04 with cars domain');
});

test('stageDemo rejects SQL for any code other than 05', async t => {
  for (const code of ['01', '04', '08', '09']) {
    const input = demoInput(code);
    input.sql = SQL;
    await assertRejects(() => stageDemo(input), /\bsql\b/i, `SQL for ${code}`);
  }
});

test('stageDemo rejects a workspace that is not a UUID', async () => {
  const input = demoInput('05');
  input.workspace = 'not-a-uuid';
  await assertRejects(() => stageDemo(input), /workspace/i, 'bad workspace');
});

test('stageDemo rejects a SQL identifier that is not a UUID for 05', async () => {
  const input = demoInput('05');
  input.sql = 'fake-sql-endpoint';
  await assertRejects(() => stageDemo(input), /\bsql\b/i, 'bad SQL identifier');
});

test('stageDemo rejects codes outside 01 to 22', async () => {
  for (const code of ['00', '23', '5', 'all', '']) {
    await assertRejects(() => stageDemo(demoInput(code)), /code/i, `code ${JSON.stringify(code)}`);
  }
});

test('stageDemo rejects every malformed gallery URL after accepting the valid format', async t => {
  // Positive control: the same call with a valid URL must succeed, so each rejection below is about the URL.
  await demo(t, demoInput('05'));
  for (const url of BAD_GALLERY_URLS) {
    const input = demoInput('05');
    input.galleryUrl = url;
    await assertRejects(() => stageDemo(input), /galleryUrl|url/i, `galleryUrl ${JSON.stringify(url)}`);
  }
});

test('stageGallery returns a fresh root whose launch module lists all 20 URLs', async t => {
  const input = { urls: galleryUrls() };
  const first = await gallery(t, input);
  const second = await gallery(t, input);
  assert.notEqual(first, second);
  const launch = await launchOf(first);
  assert.deepEqual(Object.keys(launch.urls).sort(), CODES);
  assert.deepEqual(launch, { urls: galleryUrls() });
});

test('stageGallery ships no demo bindings, sample data or briefing bundle', async t => {
  const root = await gallery(t, { urls: galleryUrls() });
  for (const path of DEMO_DATA_FILES) {
    assert.ok(!existsSync(join(root, path)), `protected gallery must not contain ${path}`);
  }
});

test('stageGallery rejects missing, extra or unpadded codes', async () => {
  const missing = galleryUrls();
  delete missing['22'];
  const extra = { ...galleryUrls(), 23: 'https://fake-gallery-23.webapp.fabricapps.net/' };
  const unpadded = galleryUrls();
  delete unpadded['01'];
  unpadded['1'] = 'https://fake-gallery-1.webapp.fabricapps.net/';
  for (const [label, urls] of [['missing 22', missing], ['extra 23', extra], ['unpadded 1', unpadded]]) {
    await assertRejects(() => stageGallery({ urls }), /\b(urls|code)\b/i, label);
  }
});

test('stageGallery rejects two codes that share one URL', async () => {
  const urls = galleryUrls({ '02': galleryUrls()['01'] });
  await assertRejects(() => stageGallery({ urls }), /unique|duplicate|url/i, 'duplicate URL');
});

test('stageGallery rejects a malformed URL for any code', async () => {
  for (const url of BAD_GALLERY_URLS) {
    await assertRejects(() => stageGallery({ urls: galleryUrls({ '07': url }) }), /url/i, `code 07 URL ${JSON.stringify(url)}`);
  }
});

test('stageGallery rejects a non-object urls value', async () => {
  await assertRejects(() => stageGallery({ urls: null }), /urls/i, 'null urls');
});

test('stageGallery connected mode binds all 22 models, logisticssql, assistant and 7-domain telemetry functions', async t => {
  const bindings = Object.fromEntries(CODES.map(code => [code, {
    ...demoValues(code),
    telemetry: Boolean(DOMAIN[code]),
  }]));
  const telemetry = Object.fromEntries(Object.keys(DOMAIN).map(code => [code, telemetryFor(code)]));
  const root = await gallery(t, {
    urls: galleryUrls(),
    workspace: WORKSPACE,
    bindings,
    sql: SQL,
    telemetry,
  });
  const manifest = text(root, 'rayfin/rayfin.yml');
  assert.match(manifest, /^\s*-\s*name:\s*finance\s*$/m, '01 uses finance connector');
  assert.match(manifest, /^\s*-\s*name:\s*demo21\s*$/m, '21 uses demo21 connector');
  assert.match(manifest, /^\s*-\s*name:\s*demo22\s*$/m, '22 uses demo22 connector');
  assert.match(manifest, /^\s*-\s*name:\s*logisticssql\s*$/m, '05 SQL endpoint bound');
  assert.match(manifest, /^\s*-\s*name:\s*assistant\s*$/m, 'assistant MCP bound');
  assert.match(manifest, /^\s*functions:\n\s*enabled:\s*true/m, '7-domain telemetry UDF bound');
  assert.ok(existsSync(join(root, 'rayfin/functions/dist/src/function_app.js')), 'connected gallery stages compiled UDF');
  assert.ok(existsSync(join(root, 'site/bindings.mjs')), 'connected gallery ships bindings.mjs');
  assert.ok(existsSync(join(root, 'site/system-twins.mjs')), 'connected gallery ships bundled system-twins.mjs');
  const siteBundleText = readdirSync(join(root, 'site'))
    .filter(f => f.endsWith('.mjs'))
    .map(f => text(root, `site/${f}`))
    .join('\n');
  assert.match(siteBundleText, /fad\.rcaQueue\.v1/, 'connected gallery bundles rca-workbench');
  assert.deepEqual(quotedCodes(text(root, 'site/bindings.mjs')), CODES);
});
