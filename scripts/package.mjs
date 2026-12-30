import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { galleryAssets } from './assets.mjs';

// Stage a new project, never a previous operator's workspace binding or local files.
const assets = galleryAssets();
const finance = process.argv.includes('--finance');
const lakes = process.argv.includes('--lakes');
const bundle = finance || process.argv.includes('--bundle');
if (lakes && !finance) throw Error('Use --lakes with --finance for the Fabric SDK.');
const config = readFileSync(new URL('../rayfin/rayfin.yml', import.meta.url));
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
mkdirSync(dist, { recursive: true });
const root = mkdtempSync(join(dist, 'gallery-'));
mkdirSync(join(root, 'rayfin'));
mkdirSync(join(root, 'site', 'photos'), { recursive: true });
writeFileSync(join(root, 'rayfin', 'rayfin.yml'), config, { flag: 'wx' });
for (const [name, bytes] of assets) {
  if (lakes && ['sample-data.mjs','workforce.mjs','industry-data.mjs','decision-sample.mjs'].includes(name)) continue;
  writeFileSync(join(root, 'site', name), bytes, { flag: 'wx' });
}
const ISC = `Copyright (c) John Chadwick

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.`;

// Opt-in package: a self-contained briefing bundle, the finance switch and the
// licence notices for every package root that went into the bundle.
async function stageFinance() {
  const base = fileURLToPath(new URL('../', import.meta.url));
  const { build } = await import('esbuild');
  const built = await build({
    absWorkingDir: base,
    entryPoints: ['src/briefing.mjs'],
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    legalComments: 'inline',
    metafile: true,
    logLevel: 'silent',
  });
  writeFileSync(join(root, 'site', 'briefing.mjs'), built.outputFiles[0].text, { flag: 'wx' });

  const html = join(root, 'site', 'index.html');
  const source = readFileSync(html, 'utf8');
  if (!source.includes('data-finance="off"')) throw new Error('index.html has no data-finance="off" to switch on.');
  writeFileSync(html, source.replace('data-finance="off"', lakes ? 'data-finance="on" data-lakes="on"' : 'data-finance="on"'));

  const roots = new Set();
  for (const input of Object.keys(built.metafile.inputs)) {
    const parts = input.split('/');
    const at = parts.lastIndexOf('node_modules');
    if (at < 0) continue;
    const scoped = parts[at + 1].startsWith('@');
    roots.add(parts.slice(0, at + (scoped ? 3 : 2)).join('/'));
  }
  const sections = [];
  for (const dir of [...roots].sort()) {
    const folder = join(base, dir);
    const meta = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
    const texts = readdirSync(folder).filter(file => /^(LICENSE|LICENCE|NOTICE)(\.|$)/i.test(file))
      .sort().map(file => readFileSync(join(folder, file), 'utf8').trim());
    if (meta.name === '@microsoft/fabric-embedded-host') {
      // The package ships its MIT terms in the README rather than a licence file.
      const readme = readFileSync(join(folder, 'README.md'), 'utf8');
      const at = readme.search(/^## License\s*$/m);
      if (at < 0) throw new Error('fabric-embedded-host README has no License section.');
      texts.push(readme.slice(at).replace(/^## License\s*/, '').trim());
    } else if (meta.name === 'lz4js') {
      texts.push(ISC);
    }
    if (!texts.length) throw new Error(`No licence text found for bundled package ${meta.name}.`);
    sections.push(`${meta.name} ${meta.version} (${meta.license ?? 'see text'})\n\n${texts.join('\n\n')}`);
  }
  const rule = `\n\n${'='.repeat(72)}\n\n`;
  writeFileSync(join(root, 'site', 'NOTICE.txt'),
    `Third-party software bundled into briefing.mjs\n${rule}${sections.join(rule)}\n`, { flag: 'wx' });
}

async function bundleSite() {
  const base = fileURLToPath(new URL('../', import.meta.url));
  const siteDir = join(root, 'site');
  const { build, transform } = await import('esbuild');
  const cssOrder = ['tokens.css', 'gallery.css', 'rehearsal.css', 'studio.css', 'industry.css'];
  const combinedCss = cssOrder.map(file => readFileSync(join(base, 'src', file), 'utf8')).join('\n');
  const minCss = await transform(combinedCss, {
    loader: 'css',
    minify: true,
    target: ['chrome120', 'edge120', 'firefox120', 'safari17.4'],
  });
  writeFileSync(join(siteDir, 'app.bundle.css'), minCss.code, { flag: 'wx' });

  const htmlFile = join(siteDir, 'index.html');
  const rawHtml = readFileSync(htmlFile, 'utf8');
  const updatedHtml = rawHtml
    .replace(
      /(?:\s*<link\s+rel="stylesheet"\s+href="\.\/(?:tokens|gallery|rehearsal|studio|industry)\.css">)+/,
      '\n  <link rel="stylesheet" href="./app.bundle.css">',
    )
    .replace(
      '<script type="module" src="./app.mjs"></script>',
      '<script type="module" src="./app.bundle.mjs"></script>',
    );
  writeFileSync(htmlFile, updatedHtml);

  const built = await build({
    absWorkingDir: base,
    entryPoints: [
      { in: 'src/app.mjs', out: 'app.bundle' },
      { in: 'src/system-twins.mjs', out: 'system-twins' },
      { in: 'src/workflow-workbench.mjs', out: 'workflow-workbench' },
      { in: 'src/studio.mjs', out: 'studio' },
      { in: 'src/ontology-graph.mjs', out: 'ontology-graph' },
      { in: 'src/rehearsal.mjs', out: 'rehearsal' },
      { in: 'src/industry.mjs', out: 'industry' },
      ...(lakes ? [] : [
        { in: 'src/sample-data.mjs', out: 'sample-data' },
        { in: 'src/workforce.mjs', out: 'workforce' },
        { in: 'src/industry-data.mjs', out: 'industry-data' },
        { in: 'src/decision-sample.mjs', out: 'decision-sample' },
      ]),
    ],
    outdir: siteDir,
    entryNames: '[name]',
    chunkNames: 'chunk-[hash]',
    outExtension: { '.js': '.mjs' },
    bundle: true,
    splitting: true,
    minify: true,
    metafile: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    external: [
      './launch.mjs',
      './bindings.mjs',
      './briefing.mjs',
      ...(lakes ? [
        './sample-data.mjs',
        './workforce.mjs',
        './industry-data.mjs',
        './decision-sample.mjs',
      ] : []),
    ],
    logLevel: 'silent',
  });

  const keepAssets = new Set([
    'app.bundle.css',
    'launch.mjs',
    'sw.mjs',
    ...Object.keys(built.metafile.outputs).map(p => basename(p)),
  ]);
  for (const name of readdirSync(siteDir)) {
    if ((name.endsWith('.css') || name.endsWith('.mjs')) && !keepAssets.has(name)) {
      rmSync(join(siteDir, name));
    }
  }
}

async function stampCacheBust() {
  const siteDir = join(root, 'site');
  const { transform } = await import('esbuild');
  const skipHash = new Set(['sw.mjs', 'launch.mjs', 'bindings.mjs']);
  const hash = createHash('sha256');
  const names = readdirSync(siteDir)
    .filter(name => (name.endsWith('.css') || name.endsWith('.mjs')) && !skipHash.has(name))
    .sort();
  for (const name of names) {
    hash.update(`${name}\0`);
    hash.update(readFileSync(join(siteDir, name)));
  }
  const buildHash = hash.digest('hex').slice(0, 12);

  const htmlFile = join(siteDir, 'index.html');
  const html = readFileSync(htmlFile, 'utf8')
    .replace(/<html\b/, `<html data-asset-version="${buildHash}"`)
    .replace('href="./app.bundle.css"', `href="./app.bundle.css?v=${buildHash}"`)
    .replace('src="./app.bundle.mjs"', `src="./app.bundle.mjs?v=${buildHash}"`);
  writeFileSync(htmlFile, html);

  const swFile = join(siteDir, 'sw.mjs');
  const bundledSw = readFileSync(swFile, 'utf8')
    .replace(
      /const CACHE_NAME\s*=\s*['"][^'"]+['"];/,
      `const CACHE_NAME = 'fabric-demos-static-${buildHash}';`,
    )
    .replace(
      /const PRECACHE_URLS\s*=\s*\[[\s\S]*?\];/,
      `const PRECACHE_URLS = ['./app.bundle.css?v=${buildHash}', './favicon.svg', './app.bundle.mjs?v=${buildHash}'];`,
    );
  const minSw = await transform(bundledSw, { loader: 'js', minify: true, target: 'es2022' });
  writeFileSync(swFile, minSw.code);
}

if (bundle) await bundleSite();
if (finance) await stageFinance();
if (bundle) await stampCacheBust();
console.log(root);
