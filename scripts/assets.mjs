import { readFileSync } from 'node:fs';
import { catalogue } from '../src/catalogue.mjs';

const names = [
  'index.html', 'tokens.css', 'gallery.css', 'app.mjs', 'catalogue.mjs', 'art.mjs', 'shell.mjs',
  'rehearsal.mjs', 'rehearsal.css',
  'studio.mjs', 'scenarios.mjs', 'workforce.mjs', 'studio.css',
  'sample-data.mjs', 'lake-schema.mjs', 'insights.mjs',
  'industry.mjs', 'industry-pages.mjs', 'industry-visuals.mjs', 'industry-data.mjs', 'history-schema.mjs', 'industry.css',
  ...catalogue.map(entry => `photos/${entry.id}.webp`),
];

export function galleryAssets() {
  return names.map(name => [name, readFileSync(new URL(`../src/${name}`, import.meta.url))]);
}
