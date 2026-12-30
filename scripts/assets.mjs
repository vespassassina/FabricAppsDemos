import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { catalogue } from '../src/catalogue.mjs';

const REVALIDATE_FILES = new Set([
  '',
  'index.html',
  'launch.mjs',
  'bindings.mjs',
  'sw.mjs',
  'NOTICE.txt',
]);

export function assetCacheHeaders(name, bytes) {
  const clean = String(name ?? '').replace(/^\/+/, '');
  const leaf = clean.split('/').pop() ?? '';
  const revalidate = REVALIDATE_FILES.has(leaf) || clean.startsWith('tests/');
  const digest = createHash('sha1').update(bytes).digest('hex');
  return {
    etag: `"${digest}"`,
    cacheControl: revalidate ? 'no-cache' : 'public, max-age=3600, must-revalidate',
  };
}

export function ifNoneMatchHit(headerValue, etag) {
  if (!headerValue || !etag) return false;
  const trimmed = String(headerValue).trim();
  if (trimmed === '*') return true;
  const norm = tag => tag.trim().replace(/^W\//i, '');
  const target = norm(etag);
  return trimmed.split(',').some(candidate => norm(candidate) === target);
}

const names = [
  'index.html', 'favicon.svg', 'sw.mjs', 'tokens.css', 'gallery.css', 'app.mjs', 'launch.mjs', 'catalogue.mjs', 'art.mjs', 'shell.mjs', 'url-state.mjs', 'offline-waves.mjs',
  'rehearsal.mjs', 'rehearsal.css', 'sign-in-button.mjs', 'agent-playground.mjs',
  'studio.mjs', 'ontology-graph.mjs', 'scenarios.mjs', 'workforce.mjs', 'studio.css',
  'sample-data.mjs', 'lake-schema.mjs', 'insights.mjs', 'label-layout.mjs', 'globe.mjs',
  'cad3d.mjs', 'twin-stage.mjs', 'rca-workbench.mjs', 'twins-enterprise.mjs', 'twins-industrial.mjs', 'twins-operations.mjs', 'v11-data.mjs', 'twins-v11.mjs', 'v12-data.mjs', 'twins-v12.mjs', 'v15-data.mjs', 'twins-v15.mjs', 'system-twins.mjs',
  'workflow-dossiers-a.mjs', 'workflow-dossiers-b.mjs', 'workflow-dossiers-c.mjs', 'workflow-dossiers-d.mjs', 'workflow-workbench.mjs',
  'plant-live.mjs', 'car-fleet.mjs', 'building-twin.mjs',
  'industry.mjs', 'industry-pages.mjs', 'industry-visuals.mjs', 'industry-data.mjs', 'decision-sample.mjs', 'history-schema.mjs', 'depth-view.mjs', 'industry.css',
  ...catalogue.map(entry => `photos/${entry.id}.webp`),
];

export function galleryAssets() {
  return names.map(name => [name, readFileSync(new URL(`../src/${name}`, import.meta.url))]);
}
