import { readFileSync } from 'node:fs';
import { catalogue } from '../src/catalogue.mjs';

const names = [
  'index.html', 'favicon.svg', 'tokens.css', 'gallery.css', 'app.mjs', 'launch.mjs', 'catalogue.mjs', 'art.mjs', 'shell.mjs', 'url-state.mjs', 'offline-waves.mjs',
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
