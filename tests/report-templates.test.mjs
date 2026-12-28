import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const root = join(repo, 'reports');

const NUMBERS = Array.from({ length: 22 }, (_, i) => String(i + 1).padStart(2, '0'));
const EXPECTED_PAGES = 66;
const EXPECTED_VISUALS = 331;
const ROLES = { barChart: ['Category', 'Y'], clusteredBarChart: ['Category', 'Y'], lineChart: ['Category', 'Y'], clusteredColumnChart: ['Category', 'Y'], slicer: ['Values'], tableEx: ['Values'] };
const TABLE_TYPES = new Set(['tableEx', 'pivotTable']);
const TEXT_FILE = /\.(json|pbip|pbir|platform|md|txt)$/i;
// Microsoft bundled themes are restored separately, so they are neither required nor scanned.
const BUNDLED_THEMES = join('StaticResources', 'SharedResources', 'BaseThemes') + sep;
const LIVE_PATTERNS = [
  ['GUID', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i],
  ['tenant or service host', /powerbi\.com|fabric\.microsoft\.com|onelake|windows\.net|onmicrosoft|sharepoint\.com/i],
  ['live connection', /byConnection|connectionString|Data Source=|Initial Catalog=/i],
  ['tenant or item identifier key', /"(tenantId|workspaceId|semanticModelId|datasetId|itemId|connectionId)"/i],
  ['URL other than the PBIR schema host', /https?:\/\/(?!developer\.microsoft\.com\/json-schemas\/)/i],
];

const rel = file => relative(root, file).split(sep).join('/');

function requireRoot() {
  assert.ok(existsSync(root), `reports root missing: ${root}. Deliver reports\\01 to reports\\22 from the sanitized templates.`);
}

function readJson(file) {
  assert.ok(existsSync(file), `missing ${rel(file)}`);
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    assert.fail(`${rel(file)} is not valid JSON: ${error.message}`);
  }
}

function folderOf(nn) {
  const dir = join(root, nn);
  assert.ok(existsSync(dir), `missing report folder ${nn}`);
  const entries = readdirSync(dir, { withFileTypes: true });
  return {
    dir,
    pbip: entries.filter(e => e.isFile() && e.name.endsWith('.pbip')).map(e => e.name),
    reports: entries.filter(e => e.isDirectory() && e.name.endsWith('.Report')).map(e => e.name),
  };
}

function layout(nn) {
  const { dir, pbip, reports } = folderOf(nn);
  assert.equal(pbip.length, 1, `${nn}: expected one .pbip, found ${pbip.length}`);
  assert.equal(reports.length, 1, `${nn}: expected one .Report folder, found ${reports.length}`);
  const base = pbip[0].slice(0, -'.pbip'.length);
  assert.equal(reports[0], `${base}.Report`, `${nn}: .pbip "${pbip[0]}" and folder "${reports[0]}" do not share a name`);
  assert.match(base, new RegExp(`^${nn} `), `${nn}: name must start with "${nn} "`);
  return { dir, pbip: pbip[0], report: reports[0], reportDir: join(dir, reports[0]) };
}

function pagesOf(layoutOf) {
  const pagesRoot = join(layoutOf.reportDir, 'definition', 'pages');
  const index = readJson(join(pagesRoot, 'pages.json'));
  assert.ok(Array.isArray(index.pageOrder) && index.pageOrder.length > 0, `${rel(join(pagesRoot, 'pages.json'))}: pageOrder must list at least one page`);
  assert.equal(new Set(index.pageOrder).size, index.pageOrder.length, 'pageOrder repeats a page');
  assert.ok(index.pageOrder.includes(index.activePageName), `activePageName "${index.activePageName}" is not in pageOrder`);
  const folders = readdirSync(pagesRoot, { withFileTypes: true })
    .filter(e => e.isDirectory()).map(e => e.name).sort();
  assert.deepEqual(folders, [...index.pageOrder].sort(), 'page folders must match pageOrder exactly');
  for (const page of index.pageOrder) {
    const pageJson = readJson(join(pagesRoot, page, 'page.json'));
    assert.equal(pageJson.name, page, `page folder ${page} has page.json name ${pageJson.name}`);
  }
  return index.pageOrder.map(page => ({ page, dir: join(pagesRoot, page) }));
}

function visualsOf(layoutOf) {
  return pagesOf(layoutOf).flatMap(({ page, dir }) => {
    const visualsRoot = join(dir, 'visuals');
    if (!existsSync(visualsRoot)) return [];
    return readdirSync(visualsRoot, { withFileTypes: true })
      .filter(e => e.isDirectory()).map(e => e.name).sort()
      .map(folder => {
        const file = join(visualsRoot, folder, 'visual.json');
        return { page, folder, file, json: readJson(file) };
      });
  });
}

function listFiles(dir) {
  return readdirSync(dir, { recursive: true }).map(String)
    .filter(path => !path.startsWith(BUNDLED_THEMES))
    .filter(path => statSync(join(dir, path)).isFile());
}

function assertDataRoles(visual) {
  const label = `${rel(visual.file)} (${visual.json.visual?.visualType})`;
  assert.equal(typeof visual.json.visual?.visualType, 'string', `${label}: visualType missing`);
  if (visual.json.visual.visualType === 'textbox') return;
  const roles = Object.entries(visual.json.visual.query?.queryState ?? {});
  assert.deepEqual(roles.map(([name]) => name).sort(), ROLES[visual.json.visual.visualType], label);
  assert.ok(roles.length > 0, `${label}: no data roles`);
  for (const [role, state] of roles) {
    assert.ok(Array.isArray(state.projections) && state.projections.length > 0, `${label}: role ${role} has no projections`);
    for (const projection of state.projections) {
      assert.equal(typeof projection.queryRef, 'string', `${label}: role ${role} projection has no queryRef`);
      assert.ok(projection.field && typeof projection.field === 'object', `${label}: role ${role} projection has no field`);
    }
  }
}

function assertTotalsOff(visual) {
  if (!TABLE_TYPES.has(visual.json.visual?.visualType)) return;
  const label = `${rel(visual.file)} (${visual.json.visual.visualType})`;
  const total = visual.json.visual.objects?.total;
  // Totals default to on, so a missing object is a failure, not a pass.
  assert.ok(Array.isArray(total) && total.length > 0, `${label}: total object missing, so totals default to on`);
  const settings = total.flatMap(entry => Object.entries(entry.properties ?? {}));
  assert.ok(settings.length > 0, `${label}: no total settings`);
  for (const [key, setting] of settings) {
    assert.equal(setting?.expr?.Literal?.Value, 'false', `${label}: total setting ${key} is not off`);
  }
}

test('reports root contains exactly the 22 numbered folders', () => {
  requireRoot();
  const dirs = readdirSync(root, { withFileTypes: true })
    .filter(e => e.isDirectory()).map(e => e.name).sort();
  assert.deepEqual(dirs, NUMBERS);
});

test('the 22 templates hold 66 pages and 331 visuals in total', () => {
  requireRoot();
  const totalPages = NUMBERS.reduce((sum, nn) => {
    const pages = pagesOf(layout(nn));
    assert.equal(pages.length, 3, `${nn}: expected 3 pages, found ${pages.length}`);
    return sum + pages.length;
  }, 0);
  const totalVisuals = NUMBERS.reduce((sum, nn) => sum + visualsOf(layout(nn)).length, 0);
  assert.equal(totalPages, EXPECTED_PAGES);
  assert.equal(totalVisuals, EXPECTED_VISUALS);
});

for (const nn of NUMBERS) {
  test(`${nn}: one .pbip and one .Report folder with matching names`, () => {
    requireRoot();
    layout(nn);
  });

  test(`${nn}: .pbip artifact points at its .Report folder`, () => {
    requireRoot();
    const l = layout(nn);
    assert.deepEqual(readJson(join(l.dir, l.pbip)).artifacts, [{ report: { path: l.report } }]);
  });

  test(`${nn}: definition.pbir binds only by relative path to its ${nn} semantic model`, () => {
    requireRoot();
    const pbir = readJson(join(layout(nn).reportDir, 'definition.pbir'));
    assert.ok(pbir.datasetReference && typeof pbir.datasetReference === 'object', `${nn}: datasetReference missing`);
    assert.deepEqual(Object.keys(pbir.datasetReference), ['byPath'], `${nn}: datasetReference must use only byPath`);
    assert.deepEqual(pbir.datasetReference.byPath, { path: `../${nn} Measures Direct Lake.SemanticModel` });
  });

  test(`${nn}: no tenant, workspace or live connection identifiers in template files`, () => {
    requireRoot();
    const l = layout(nn);
    const files = [join(l.dir, l.pbip), ...listFiles(l.reportDir).map(path => join(l.reportDir, path))]
      .filter(file => TEXT_FILE.test(file));
    const violations = [];
    for (const file of files) {
      let text = readFileSync(file, 'utf8');
      if (file === join(l.reportDir, '.platform')) {
        const platform = JSON.parse(text);
        assert.deepEqual(platform.metadata, { type: 'Report', displayName: l.report.slice(0, -7) });
        // Only the URL-derived template identity is allowed, never an actual Fabric item ID.
        const hash = createHash('sha1').update(Buffer.from('6ba7b8119dad11d180b400c04fd430c8', 'hex'))
          .update(`https://github.com/vespassassina/FabricAppsDemos/reports/${nn}`).digest();
        hash[6] = (hash[6] & 15) | 80;
        hash[8] = (hash[8] & 63) | 128;
        assert.equal(platform.config.logicalId.replaceAll('-', ''), hash.subarray(0, 16).toString('hex'));
        text = text.replace(platform.config.logicalId, '');
      }
      for (const [label, pattern] of LIVE_PATTERNS) {
        if (pattern.test(text)) violations.push(`${rel(file)}: ${label}`);
      }
    }
    assert.deepEqual(violations, []);
  });

  test(`${nn}: report.json exists and pages reference existing page folders`, () => {
    requireRoot();
    const l = layout(nn);
    readJson(join(l.reportDir, '.platform'));
    readJson(join(l.reportDir, 'definition', 'report.json'));
    pagesOf(l);
  });

  test(`${nn}: visual IDs are distinct and match their folder names`, () => {
    requireRoot();
    const visuals = visualsOf(layout(nn));
    for (const visual of visuals) {
      assert.equal(visual.json.name, visual.folder, `${rel(visual.file)}: name ${visual.json.name} differs from folder`);
    }
    const ids = visuals.map(visual => visual.json.name);
    assert.equal(new Set(ids).size, ids.length, `${nn}: duplicate visual IDs`);
  });

  test(`${nn}: every data-bound visual has data roles with projections`, () => {
    requireRoot();
    for (const visual of visualsOf(layout(nn))) assertDataRoles(visual);
  });

  test(`${nn}: table and matrix totals are off`, () => {
    requireRoot();
    for (const visual of visualsOf(layout(nn))) assertTotalsOff(visual);
  });
}
