import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { galleryAssets } from './assets.mjs';

// Stage a new project, never a previous operator's workspace binding or local files.
const assets = galleryAssets();
const lakes = process.argv.includes('--lakes');
if (lakes && !process.argv.includes('--finance')) throw Error('Use --lakes with --finance for the Fabric SDK.');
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

if (process.argv.includes('--finance')) await stageFinance();
console.log(root);
