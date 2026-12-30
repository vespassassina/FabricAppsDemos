import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync, rmdirSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { catalogue } from '../src/catalogue.mjs';

test('a fresh Rayfin package contains only the shell, rehearsal, 22 photos and unbound configuration', t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const project = execFileSync(process.execPath, ['scripts/package.mjs'], {
    cwd: root, encoding: 'utf8', timeout: 10000,
  }).trim();
  assert.equal(dirname(project), join(root, 'dist'));
  assert.match(relative(join(root, 'dist'), project), /^gallery-[a-zA-Z0-9]{6}$/);
  const photos = Array.from({ length: 22 }, (_, i) => `site/photos/${String(i + 1).padStart(2, '0')}.webp`);
  const files = [
    'rayfin/rayfin.yml', 'site/index.html', 'site/favicon.svg', 'site/sw.mjs', 'site/gallery.css', 'site/tokens.css',
    'site/app.mjs', 'site/launch.mjs', 'site/art.mjs', 'site/catalogue.mjs', 'site/shell.mjs',
    'site/rehearsal.mjs', 'site/rehearsal.css', 'site/sign-in-button.mjs', 'site/studio.mjs', 'site/ontology-graph.mjs', 'site/agent-playground.mjs', 'site/url-state.mjs', 'site/offline-waves.mjs', 'site/scenarios.mjs',
    'site/industry.mjs', 'site/industry-pages.mjs', 'site/industry-visuals.mjs',
    'site/industry-data.mjs', 'site/decision-sample.mjs', 'site/history-schema.mjs', 'site/depth-view.mjs', 'site/industry.css',
    'site/workforce.mjs', 'site/studio.css', 'site/sample-data.mjs', 'site/lake-schema.mjs', 'site/insights.mjs', 'site/label-layout.mjs', 'site/globe.mjs',
    'site/cad3d.mjs', 'site/twin-stage.mjs', 'site/rca-workbench.mjs', 'site/twins-enterprise.mjs', 'site/twins-industrial.mjs', 'site/twins-operations.mjs', 'site/twins-v11.mjs', 'site/v11-data.mjs', 'site/twins-v12.mjs', 'site/v12-data.mjs', 'site/twins-v15.mjs', 'site/v15-data.mjs', 'site/system-twins.mjs',
    'site/workflow-dossiers-a.mjs', 'site/workflow-dossiers-b.mjs', 'site/workflow-dossiers-c.mjs', 'site/workflow-dossiers-d.mjs', 'site/workflow-workbench.mjs',
    'site/plant-live.mjs', 'site/car-fleet.mjs', 'site/building-twin.mjs', ...photos,
  ];
  t.after(() => {
    for (const file of files) rmSync(join(project, file), { force: true });
    for (const folder of ['site/photos', 'site', 'rayfin', '']) rmdirSync(join(project, folder));
  });
  const entries = readdirSync(project, { recursive: true }).map(path => path.split(sep).join('/'));
  assert.deepEqual(entries.sort(), [...files, 'site', 'site/photos', 'rayfin'].sort());
  assert.deepEqual(catalogue.map(({ id }) => `site/photos/${id}.webp`), photos);
  for (const file of files) {
    const bytes = readFileSync(join(project, file));
    assert.deepEqual(bytes, readFileSync(join(root, file.replace(/^site\//, 'src/'))));
    if (file.endsWith('.webp')) assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
});

test('--finance stages an embedded finance package with notices and an unbound rayfin.yml', t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const dist = join(root, 'dist');
  // Bundling the briefing module takes longer than the unbound package step.
  const project = execFileSync(process.execPath, ['scripts/package.mjs', '--finance'], {
    cwd: root, encoding: 'utf8', timeout: 30000,
  }).trim();
  t.after(() => {
    // Remove only the gallery-* directory this run printed, never a sibling in dist.
    if (dirname(project) === dist && /^gallery-[a-zA-Z0-9]{6}$/.test(relative(dist, project))) {
      rmSync(project, { recursive: true, force: true });
    }
  });
  assert.equal(dirname(project), dist);
  assert.match(relative(dist, project), /^gallery-[a-zA-Z0-9]{6}$/);
  const read = name => readFileSync(join(project, name), 'utf8');

  // src/index.html ships data-finance="off"; the finance package must switch it on.
  const html = read('site/index.html');
  assert.match(html, /<html[^>]*\sdata-finance="on"/);
  assert.doesNotMatch(html, /data-finance="off"/);

  // The bundle must inline every SDK import. A bare @microsoft/* specifier would fail in the browser.
  const briefing = read('site/briefing.mjs');
  assert.match(briefing, /\bmountConnected\b/);
  assert.match(briefing, /\bmountHistory\b/);
  assert.match(briefing, /\breadLake\b/);
  assert.doesNotMatch(briefing, /(?:\bimport|\bfrom|\brequire)\s*\(?\s*["']@microsoft\//);
  for (const token of ['EVALUATE', 'CALCULATETABLE(', "SELECTEDVALUE('Period'[run_id])"]) {
    assert.ok(briefing.includes(token), `bundled briefing must contain the finance DAX token ${token}`);
  }

  const notice = read('site/NOTICE.txt');
  for (const name of ['fabric-embedded-host', 'apache-arrow', 'lz4js']) {
    assert.ok(notice.includes(name), `NOTICE.txt must name ${name}`);
  }

  // The staged config is a fresh template. The existing deployment supplies the binding.
  const config = read('rayfin/rayfin.yml');
  assert.doesNotMatch(config, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  assert.doesNotMatch(config, /^\s*[\w-]*(?:workspace|item)[\w-]*\s*:/im);
});

test('every relative import in the shipped site files resolves to a shipped file', t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const dist = join(root, 'dist');
  const project = execFileSync(process.execPath, ['scripts/package.mjs', '--finance', '--lakes'], {
    cwd: root, encoding: 'utf8', timeout: 30000,
  }).trim();
  t.after(() => {
    if (dirname(project) === dist && /^gallery-[a-zA-Z0-9]{6}$/.test(relative(dist, project))) {
      rmSync(project, { recursive: true, force: true });
    }
  });
  const site = join(project, 'site');
  const shipped = new Set(readdirSync(site));
  // bindings.mjs is written per deployment by the stage script. The other three are local-edition files
  // that lake packages omit on purpose and never reach.
  const staged = new Set(['bindings.mjs', 'industry-data.mjs', 'decision-sample.mjs', 'sample-data.mjs', 'workforce.mjs']);
  for (const name of shipped) {
    if (!name.endsWith('.mjs')) continue;
    const source = readFileSync(join(site, name), 'utf8');
    for (const [, target] of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)["']\.\/([\w.-]+\.mjs)["']/g)) {
      assert.ok(shipped.has(target) || staged.has(target), `${name} imports ./${target}, which is not shipped`);
    }
  }
  // The SDK is reachable only through the bundle, never through the unbundled source module.
  assert.ok(!shipped.has('finance-client.mjs'));
  assert.ok(shipped.has('app.bundle.css'), 'bundled package must ship app.bundle.css');
  assert.ok(shipped.has('app.bundle.mjs'), 'bundled package must ship app.bundle.mjs');
  for (const pruned of ['tokens.css', 'gallery.css', 'rehearsal.css', 'studio.css', 'industry.css', 'app.mjs', 'shell.mjs', 'twin-stage.mjs', 'cad3d.mjs']) {
    assert.ok(!shipped.has(pruned), `bundled package must prune redundant source file ${pruned}`);
  }
  assert.match(readFileSync(join(site, 'briefing.mjs'), 'utf8'), /\bsignIn\b/);
});
