import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogue } from '../src/catalogue.mjs';

// Stage one protected app per demo and one link directory. Each root comes from the
// unchanged package.mjs, so it is fresh and never carries another package's values.
const repo = fileURLToPath(new URL('../', import.meta.url));
const CODES = Array.from({ length: 22 }, (_, i) => String(i + 1).padStart(2, '0'));
const DOMAINS = { '04': 'plant', '08': 'cars', '09': 'building', '16': 'grid', '18': 'telecom', '20': 'aviation', '22': 'finops' };
const ONTOLOGY_CODES = new Set(catalogue.filter(entry => entry.ontology).map(entry => entry.id));
const ONTOLOGY_STATUSES = new Set(['active', 'empty-v2']);
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const URL_FORMAT = /^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.webapp\.fabricapps\.net\/$/;
const GALLERY_ONLY_FILES = ['sample-data.mjs', 'workforce.mjs', 'industry-data.mjs', 'decision-sample.mjs'];

function text(value, field) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048 || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new Error(`${field} must be 1 to 2048 printable characters.`);
  }
  return value;
}

function uuid(value, field) {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Error(`${field} must be a UUID.`);
  return value;
}

function url(value, field) {
  if (typeof value !== 'string' || value.length > 253 || !URL_FORMAT.test(value)) {
    throw new Error(`${field} must be https://<slug>.webapp.fabricapps.net/ with one lowercase label.`);
  }
  return value;
}

function plain(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${field} must be an object.`);
  return value;
}

// package.mjs prints the new root on its last stdout line.
function build(...flags) {
  const out = execFileSync(process.execPath, [join(repo, 'scripts', 'package.mjs'), ...flags],
    { encoding: 'utf8', cwd: repo, stdio: ['ignore', 'pipe', 'inherit'] });
  return out.trim().split(/\r?\n/).at(-1);
}

const launchSource = launch => `export const launch = ${JSON.stringify(launch)};\n`;

function manifest(root, appMeta, boundMap, workspace, sql, hasTelemetry) {
  const file = join(root, 'rayfin', 'rayfin.yml');
  let yml = readFileSync(file, 'utf8');
  yml = yml.replace(/^id: .*$/m, `id: ${appMeta.id}`).replace(/^name: .*$/m, `name: ${appMeta.name}`);
  if (!yml.endsWith('\n')) yml += '\n';
  const connector = (n, type, config, operation) => `  - name: ${n}
    config: ${config}
    auth:
      type: delegated
    version: "1"
    operations:
      - name: ${operation}
    type: ${type}
`;
  const q = JSON.stringify;
  yml += '  storage:\n    enabled: false\n';
  if (hasTelemetry) yml += '  functions:\n    enabled: true\n    buildCommand: npm run build\n    auth:\n      type: application\n';
  yml += '  telemetry:\n    enabled: true\nconnectors:\n';
  for (const [code, b] of Object.entries(boundMap)) {
    const name = code === '01' ? 'finance' : `demo${code}`;
    yml += connector(name, 'fabric-semanticmodel', `\n      workspaceId: ${q(workspace)}\n      itemId: ${q(b.model)}`, 'executeQuery');
  }
  yml += `  - name: assistant\n    version: "1"\n    operations:\n      - name: executeQuery\n    auth:\n      type: delegated\n    config: {}\n    type: fabriciqmcp\n`;
  if (sql) yml += connector('logisticssql', 'fabric-sqlanalytics', `\n      workspaceId: ${q(workspace)}\n      itemId: ${q(sql)}`, 'read');
  writeFileSync(file, yml);
}

// The connector's GraphQL import is type-only. The operator supplies the pinned package in the
// staged node_modules before compiling or deploying; staging itself needs no network or sibling project.
function stageSql(root) {
  cpSync(join(repo, 'rayfin', 'connectors', 'logisticssql'), join(root, 'rayfin', 'connectors', 'logisticssql'), { recursive: true });
  cpSync(join(repo, 'rayfin', 'connectors', 'tsconfig.json'), join(root, 'rayfin', 'tsconfig.json'));
  writeFileSync(join(root, 'package.json'), `${JSON.stringify({
    private: true,
    type: 'module',
    devDependencies: { '@microsoft/rayfin-connector-fabric-graphql': '2.1.0' },
  }, null, 2)}\n`);
}

function stageNoopTsconfig(root) {
  writeFileSync(join(root, 'rayfin', 'noop.ts'), 'export {};\n');
  writeFileSync(join(root, 'rayfin', 'tsconfig.json'), `${JSON.stringify({
    files: ['noop.ts'],
    compilerOptions: { target: 'ES2022', outDir: '.temp/compiled' },
  }, null, 2)}\n`);
}

function stageFunctions(root, workspace, sourcesMap, withSql = false) {
  const source = join(repo, 'rayfin', 'functions');
  const target = join(root, 'rayfin', 'functions');
  const modules = join(source, 'node_modules');
  if (!existsSync(join(modules, 'typescript', 'bin', 'tsc'))) {
    throw new Error('rayfin/functions/node_modules is missing. Install the locked Functions packages first.');
  }
  mkdirSync(join(target, 'src'), { recursive: true });
  for (const file of ['package.json', 'package-lock.json', 'host.json', 'tsconfig.json']) cpSync(join(source, file), join(target, file));
  cpSync(join(source, 'src', 'function_app.ts'), join(target, 'src', 'function_app.ts'));
  if (withSql) {
    const sqlTsconfig = JSON.parse(readFileSync(join(repo, 'rayfin', 'connectors', 'tsconfig.json'), 'utf8'));
    sqlTsconfig.references = [{ path: './functions' }];
    writeFileSync(join(root, 'rayfin', 'tsconfig.json'), `${JSON.stringify(sqlTsconfig, null, 2)}\n`);
  } else {
    cpSync(join(repo, 'rayfin', 'tsconfig.json'), join(root, 'rayfin', 'tsconfig.json'));
  }
  cpSync(modules, join(target, 'node_modules'), { recursive: true });
  writeFileSync(join(target, 'src', 'bindings.ts'),
    `export const workspace = ${JSON.stringify(workspace)};\n` +
    'export const sources: Record<string, { domain: string; notebook: string; lake: string }> = ' +
    `${JSON.stringify(sourcesMap)};\n`);
  execFileSync(process.execPath, [join(target, 'node_modules', 'typescript', 'bin', 'tsc'), '--build', target],
    { stdio: ['ignore', 'ignore', 'inherit'] });
}

function validateDemoBinding(code, workspace, rawBinding, rawTelemetry) {
  plain(rawBinding, 'binding');
  const model = uuid(rawBinding.model, 'binding.model');
  const agent = uuid(rawBinding.agent, 'binding.agent');
  const mcp = `https://api.fabric.microsoft.com/v1/mcp/workspaces/${workspace}/dataagents/${agent}/agent`;
  if (rawBinding.mcp !== mcp) throw new Error('binding.mcp must be the Fabric MCP URL of this workspace and agent.');
  const connector = code === '01' ? 'finance' : `demo${code}`;
  if (rawBinding.connector !== undefined && rawBinding.connector !== connector) throw new Error(`binding.connector must be ${connector} for demo ${code}.`);
  const values = { model, agent, mcp, prompt: text(rawBinding.prompt, 'binding.prompt') };
  if (rawBinding.report !== undefined) values.report = uuid(rawBinding.report, 'binding.report');
  if (rawBinding.ontology !== undefined) {
    if (!ONTOLOGY_CODES.has(code)) throw new Error(`ontology is only allowed for ontology experiences, not demo ${code}.`);
    const ontology = uuid(rawBinding.ontology, 'binding.ontology');
    const ontologyMcp = `https://api.fabric.microsoft.com/v1/mcp/dataPlane/workspaces/${workspace}/items/${ontology}/ontologyEndpoint`;
    if (rawBinding.ontologyMcp !== undefined && rawBinding.ontologyMcp !== ontologyMcp) {
      throw new Error('binding.ontologyMcp must match the Fabric Ontology MCP URL of this workspace and ontology.');
    }
    values.ontology = ontology;
    values.ontologyMcp = ontologyMcp;
    if (rawBinding.ontologyStatus !== undefined) {
      if (!ONTOLOGY_STATUSES.has(rawBinding.ontologyStatus)) throw new Error('binding.ontologyStatus must be active or empty-v2.');
      values.ontologyStatus = rawBinding.ontologyStatus;
    }
  } else if (rawBinding.ontologyMcp !== undefined || rawBinding.ontologyStatus !== undefined) {
    throw new Error('binding.ontologyMcp and binding.ontologyStatus require binding.ontology.');
  }
  if (typeof rawBinding.telemetry !== 'boolean') throw new Error('binding.telemetry must be true or false.');
  let source;
  if (rawBinding.telemetry) {
    if (!(code in DOMAINS)) throw new Error('telemetry is only allowed for demos 04, 08, 09, 16, 18, 20 and 22.');
    plain(rawTelemetry, 'telemetry');
    if (rawTelemetry.domain !== DOMAINS[code]) throw new Error(`telemetry.domain must be ${DOMAINS[code]} for demo ${code}.`);
    source = { domain: rawTelemetry.domain, notebook: uuid(rawTelemetry.notebook, 'telemetry.notebook'),
      lake: uuid(rawTelemetry.lake, 'telemetry.lake') };
  } else if (rawTelemetry !== undefined) {
    throw new Error('telemetry details need binding.telemetry true.');
  }
  return { bound: { ...values, connector, telemetry: rawBinding.telemetry }, source };
}

export async function stageDemo(input) {
  const { code, galleryUrl, binding, workspace, sql, telemetry } = plain(input, 'input');
  if (!CODES.includes(code)) throw new Error('code must be 01 to 22.');
  url(galleryUrl, 'galleryUrl');
  uuid(workspace, 'workspace');
  if (code === '05') uuid(sql, 'sql');
  else if (sql !== undefined) throw new Error('sql is only allowed for demo 05.');
  const { bound: singleBound, source } = validateDemoBinding(code, workspace, binding, telemetry);
  const root = build('--finance', '--lakes');
  const site = join(root, 'site');
  writeFileSync(join(site, 'launch.mjs'), launchSource({ code, galleryUrl }));
  const bound = { [code]: singleBound };
  const sourcesMap = source ? { [code]: source } : undefined;
  writeFileSync(join(site, 'bindings.mjs'),
    `export const workspace = ${JSON.stringify(workspace)};\n` +
    (sql ? `export const sql = ${JSON.stringify(sql)};\n` : '') +
    `export const bindings = ${JSON.stringify(bound)};\n` +
    (sourcesMap ? `export const sources = ${JSON.stringify(sourcesMap)};\n` : ''));
  manifest(root, { id: `fabric-demo-${code}`, name: `Fabric Demo ${code}` }, bound, workspace, sql, Boolean(sourcesMap));
  if (code === '05') stageSql(root);
  if (sourcesMap) stageFunctions(root, workspace, sourcesMap, code === '05');
  if (code !== '05' && !sourcesMap) stageNoopTsconfig(root);
  return root;
}

export async function stageGallery(input) {
  const parsed = plain(input, 'input');
  const urls = plain(parsed.urls, 'urls');
  const keys = Object.keys(urls);
  if (keys.length !== 22 || !CODES.every(code => keys.includes(code))) throw new Error('urls must have exactly the codes 01 to 22.');
  const ordered = Object.fromEntries(CODES.map(code => [code, url(urls[code], `url for ${code}`)]));
  if (new Set(Object.values(ordered)).size !== 22) throw new Error('urls must be unique per code.');
  if (parsed.bindings === undefined) {
    const root = build();
    for (const name of GALLERY_ONLY_FILES) rmSync(join(root, 'site', name), { force: true });
    rmSync(join(root, 'site', 'briefing.mjs'), { force: true });
    rmSync(join(root, 'site', 'bindings.mjs'), { force: true });
    writeFileSync(join(root, 'site', 'launch.mjs'), launchSource({ urls: ordered }));
    return root;
  }
  const workspace = uuid(parsed.workspace, 'workspace');
  const sql = parsed.sql !== undefined ? uuid(parsed.sql, 'sql') : undefined;
  const rawBindings = plain(parsed.bindings, 'bindings');
  const bKeys = Object.keys(rawBindings);
  if (bKeys.length !== 22 || !CODES.every(code => bKeys.includes(code))) {
    throw new Error('bindings must have exactly the codes 01 to 22.');
  }
  const rawTelMap = parsed.telemetry !== undefined ? plain(parsed.telemetry, 'telemetry') : {};
  const boundMap = {};
  const sourcesMap = {};
  for (const code of CODES) {
    const { bound, source } = validateDemoBinding(code, workspace, rawBindings[code], rawTelMap[code]);
    boundMap[code] = bound;
    if (source) sourcesMap[code] = source;
  }
  const hasSources = Object.keys(sourcesMap).length > 0;
  const root = build('--finance', '--lakes');
  const site = join(root, 'site');
  writeFileSync(join(site, 'launch.mjs'), launchSource({ urls: ordered }));
  writeFileSync(join(site, 'bindings.mjs'),
    `export const workspace = ${JSON.stringify(workspace)};\n` +
    (sql ? `export const sql = ${JSON.stringify(sql)};\n` : '') +
    `export const bindings = ${JSON.stringify(boundMap)};\n` +
    (hasSources ? `export const sources = ${JSON.stringify(sourcesMap)};\n` : ''));
  manifest(root, { id: 'fabric-app-demos-gallery', name: 'Fabric App Demos Gallery' }, boundMap, workspace, sql, hasSources);
  if (sql) stageSql(root);
  if (hasSources) stageFunctions(root, workspace, sourcesMap, Boolean(sql));
  if (!sql && !hasSources) stageNoopTsconfig(root);
  return root;
}
