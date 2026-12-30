// D95 v1.10.2 Photography-only Home gallery.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DASH = '\u2014';

test('D95.1: Home gallery removes the view-style switcher (3D Blueprints / Photography / Matrix) and renders Photography cards only', () => {
  const app = readFileSync(join(ROOT, 'src', 'app.mjs'), 'utf8');

  assert.ok(app.includes("let homeVisualMode = 'photo';"), 'Home visual mode remains fixed to photo');
  assert.doesNotMatch(app, /data-visual-mode=/, 'Home markup must not render [data-visual-mode] toggle buttons');
  assert.doesNotMatch(app, /class="surface-switch"/, 'Home markup must not render .surface-switch group');
  assert.doesNotMatch(app, /3D Blueprints/, 'Home markup must not offer 3D Blueprints switcher button');
  assert.doesNotMatch(app, /aria-label="Preview style"/, 'Home markup must not render Preview style switcher group');
  assert.doesNotMatch(app, /target\.matches\('\[data-visual-mode\]'\)/, 'Click listener must not switch Home visual mode');
  assert.doesNotMatch(app, /renderMatrixView/, 'Home must not switch #cards into renderMatrixView');

  // Photography card cover rendering and search/filter tools remain intact.
  assert.match(app, /\.\/photos\/\$\{entry\.id\}\.webp/, 'Home cards continue rendering Photography .webp covers');
  assert.match(app, /id="search"/, 'Home search input remains intact');
  assert.match(app, /data-home-filter-summary/, 'Home Filter drawer remains intact');
});

test('D95.2: Bundled package output omits view-selection switcher strings while preserving Photography covers and cache-busting', () => {
  const out = execFileSync(process.execPath, [join(ROOT, 'scripts', 'package.mjs'), '--bundle'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim();
  try {
    const bundleJs = readFileSync(join(out, 'site', 'app.bundle.mjs'), 'utf8');
    const html = readFileSync(join(out, 'site', 'index.html'), 'utf8');
    assert.doesNotMatch(bundleJs, /data-visual-mode/, 'Bundled app.bundle.mjs omits data-visual-mode');
    assert.doesNotMatch(bundleJs, /3D Blueprints/, 'Bundled app.bundle.mjs omits 3D Blueprints button label');
    assert.match(bundleJs, /\.\/photos\//, 'Bundled app.bundle.mjs retains Photography ./photos/ covers');
    assert.match(html, /data-asset-version="[0-9a-f]{12}"/, 'Bundled index.html retains cache-busting asset version');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('D95.3: visual-gate.mjs verifies Photography-only Home cards and absence of view switcher', () => {
  const gate = readFileSync(join(ROOT, 'scripts', 'visual-gate.mjs'), 'utf8');
  assert.doesNotMatch(gate, /const matrixBtn = document\.querySelector\('\[data-visual-mode="matrix"\]'\)/);
  assert.match(gate, /!document\.querySelector\('\[data-visual-mode\]'\)/);
  assert.match(gate, /#cards article\[data-id\] \.photo img/);
});

test('D95.4: D95 docs record Photography-only Home gallery with zero em dashes', () => {
  for (const rel of ['docs/DECISIONS.md', 'docs/DESIGN.md', 'docs/PLAN.md', 'docs/ROADMAP.md', 'docs/VERIFICATION.md']) {
    const text = readFileSync(join(ROOT, rel), 'utf8');
    assert.ok(text.includes('D95'), `${rel} records D95`);
    assert.ok(!text.includes(DASH), `${rel} contains zero em dashes`);
  }
});
