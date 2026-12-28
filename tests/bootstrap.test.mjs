import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const briefs = [
  '01-executive', '02-hr', '03-investigator', '04-plant', '05-logistics',
  '06-mtm', '07-ml', '08-cars', '09-building', '10-hospital',
  '11-sustainment', '12-retail', '13-palafabric', '14-spare-parts', '15-kanban',
  '16-grid', '17-pharma', '18-telecom', '19-reinsurance', '20-aviation',
  '21-retail', '22-finops',
];
const ids = briefs.map(name => name.slice(0, 2));
const paths = briefs.map(name => `docs/experiences/${name}.md`);
const local = ['.vscode/fabric-config.json', '.vscode/settings.json', '.env',
  '.env.local', '.env.prod', 'src/.env.local', '.config/local'];
const shared = ['README.md', 'docs/SPEC.md', 'docs/DESIGN.md', 'docs/PLAN.md',
  'tests/bootstrap.test.mjs', 'scripts/check.ps1', ...paths];

test('Git ignores private inputs but not shared sources', () => {
  for (const path of [...local, ...shared, 'tests/']) {
    const result = spawnSync('git', ['check-ignore', '--no-index', '--', path], { cwd: root });
    assert.equal(result.status, local.includes(path) ? 0 : 1, `${path}: ${result.stderr}`);
  }
  assert.match(read('.gitignore'), /\.env/);
  assert.match(read('.gitignore'), /fabric-config|\.vscode/);
});

test('the Git index includes the catalogue and no environment files', () => {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0');
  for (const path of shared) assert.ok(tracked.includes(path), path);
  for (const path of tracked) {
    assert.ok(!local.includes(path), path);
    assert.doesNotMatch(path, /(?:^|\/)(?:\.env[^/]*|fabric-config\.json)$/i);
  }
});

test('Home, coverage and Guide inventory agree in catalogue order', () => {
  const home = read('README.md');
  assert.match(home, /^# Fabric App Demos/m);
  const links = [...home.matchAll(/\[(\d+) [^\]]+\]\((docs\/experiences\/[^)]+)\)/g)];
  assert.deepEqual(links.map(m => m[1]), ids);
  assert.deepEqual(links.map(m => m[2]), paths);
  const spec = read('docs/SPEC.md');
  assert.match(spec, /^# Product specification/m);
  assert.match(spec, /^## Approved coverage/m);
  assert.deepEqual([...spec.matchAll(/^\| (\d+) \|/gm)].map(m => m[1]), ids);
  for (const path of shared.slice(0, 4)) assert.ok(read(path).trim().length > 10, path);
  assert.deepEqual(readdirSync(new URL('docs/experiences/', root)).filter(f => f.endsWith('.md')).sort(),
    briefs.map(name => `${name}.md`));
  for (const path of paths) {
    const guide = read(path).split(/^## Guide\r?$/m)[1]?.split(/^## /m)[0];
    assert.ok(guide?.trim().length > 20, path);
  }
});
