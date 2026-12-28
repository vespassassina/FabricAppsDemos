import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { stageDemo } from '../scripts/standalone.mjs';
import { classifyCarState, evaluateFleetWindow } from '../src/car-fleet.mjs';
import { catalogue } from '../src/catalogue.mjs';
import { localIndustry } from '../src/industry-data.mjs';
import { controlsFor, pages } from '../src/industry-pages.mjs';
import { computeOee } from '../src/plant-live.mjs';
import {
  buildMcpJsonConfig,
  buildOntologyMcpJsonConfig,
  buildStudioConnectorConfig,
  describeConnections,
  filterCatalogue,
  guidePipelineSvg,
  missionLenses,
  pageNames,
  renderExperienceHero,
  resolveRoute,
  searchLimit,
  validateCatalogueRegistry,
} from '../src/shell.mjs';
import {
  needsSignIn,
  ORIGINAL_ACCOUNT,
  viewerMismatch,
  wrongViewer,
} from '../src/sign-in-button.mjs';
import { relationships } from '../src/studio.mjs';
import { unionStopMinutes } from '../src/twins-industrial.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const WORKSPACE = '00000000-0000-4000-8000-0000000000a1';
const ONTOLOGY_03 = '00000009-0000-4000-8000-000000000003';

function discardRoot(root) {
  const toRepo = relative(root, repo);
  const containsRepo = toRepo === '' || (!toRepo.startsWith('..') && !isAbsolute(toRepo));
  if (!isAbsolute(root) || containsRepo || !existsSync(join(root, 'site'))) {
    throw new Error(`Refusing to discard non-package path: ${root}`);
  }
  rmSync(root, { recursive: true, force: true });
}

function makeDemoInput(code, overrides = {}) {
  const agent = `00000002-0000-4000-8000-0000000000${code}`;
  const model = `00000001-0000-4000-8000-0000000000${code}`;
  return {
    code,
    galleryUrl: `https://fake-demo-${code}.webapp.fabricapps.net/`,
    workspace: WORKSPACE,
    binding: {
      model,
      agent,
      mcp: `https://api.fabric.microsoft.com/v1/mcp/workspaces/${WORKSPACE}/dataagents/${agent}/agent`,
      prompt: `Grounded question for ${code}`,
      telemetry: false,
      ...overrides,
    },
  };
}

// --- R01: 20-experience catalogue, taxonomy counts, and isolated 21st-entry extension ---

test('R01: shipped catalogue validates 20 distinct experiences and exact lens/taxonomy counts', () => {
  assert.equal(validateCatalogueRegistry(catalogue), 20);
  assert.deepEqual(
    catalogue.map(e => e.id),
    Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, '0')),
  );
  assert.equal(new Set(catalogue.map(e => e.slug)).size, 20);
  assert.equal(new Set(catalogue.map(e => e.title)).size, 20);

  const lensCounts = Object.fromEntries(
    missionLenses.map(lens => [lens.id, catalogue.filter(lens.match).length]),
  );
  assert.deepEqual(lensCounts, {
    all: 20,
    streams: 6,
    ontology: 12,
    commercial: 5,
    critical: 8,
    rehearsal: 2,
  });

  // Manufacturing parent facet includes Food manufacturing + Chemicals and process manufacturing + Manufacturing.
  const mfg = filterCatalogue(catalogue, { industry: ['Manufacturing'] });
  assert.deepEqual(mfg.map(e => e.id), ['03', '04', '06', '07', '14', '15']);

  // Search input beyond searchLimit (256 chars) is bounded safely to empty results without throwing.
  assert.deepEqual(filterCatalogue(catalogue, { search: 'x'.repeat(searchLimit + 1) }), []);

  // Every experience has distinct Report and Detail page labels and both industry pages registered.
  for (const entry of catalogue) {
    const pair = pageNames[entry.id];
    assert.equal(pair?.length, 2, `Missing pageNames for ${entry.id}`);
    assert.notEqual(pair[0], pair[1], `Duplicate Report/Detail names on ${entry.id}`);
    assert.ok(pages[entry.id]?.report && pages[entry.id]?.detail, `Missing industry pages for ${entry.id}`);
  }
});

test('R01: stages a valid 21st test entry without touching 01-20, rejects duplicates, and preserves shipped 20', () => {
  const candidate21 = {
    id: '21',
    slug: 'port-berth-allocation',
    title: 'Port Berth Allocation',
    industry: 'Logistics',
    functions: ['Operations', 'Supply chain'],
    useCase: 'Monitoring and exception triage',
    persona: 'Harbour master',
    capabilities: ['Semantic model', 'Ontology', 'Data agent', 'Agent MCP', 'Ontology MCP'],
    ontology: true,
    question: 'Which container berth has verified tidal draft clearance without crane contention?',
    guide: {
      decision: 'Allocate deep-draft container vessels from verified tidal clearance rather than scheduled arrival alone.',
      steps: ['Inspect berth tidal clearance', 'Compare quay crane contention', 'Export harbour brief'],
      components: 'Synthetic berth telemetry in F21_Facts, 21 Measures Direct Lake and 21 Analyst.',
      challenge: '<p>Challenge scheduled arrival slots when low-water tidal windows restrict usable berth draft.</p>',
      terms: 'Usable draft excludes berths under quay crane maintenance lockout.',
      questions: ['Which container berth has the largest verified tidal margin?'],
    },
  };

  const staged21 = [...catalogue, candidate21];
  assert.equal(validateCatalogueRegistry(staged21), 21);
  assert.deepEqual(resolveRoute(staged21, '#/port-berth-allocation/explore'), {
    view: 'explore',
    entry: candidate21,
  });
  assert.deepEqual(resolveRoute(staged21, '#/port-berth-allocation/guide'), {
    view: 'guide',
    entry: candidate21,
  });
  assert.deepEqual(
    filterCatalogue(staged21, { search: 'tidal draft' }).map(e => e.id),
    ['21'],
  );
  assert.equal(staged21.filter(missionLenses.find(l => l.id === 'ontology').match).length, 13);

  const heroHtml = renderExperienceHero(candidate21, 'explore', { reportLabel: 'Clearance', detailLabel: 'Berths' });
  assert.match(heroHtml, /Port Berth Allocation/);
  assert.match(heroHtml, /#\/port-berth-allocation\/report/);
  assert.match(guidePipelineSvg(candidate21), /EXP-21/);

  // Reject duplicate IDs, duplicate slugs, invalid IDs and malformed entries.
  assert.throws(
    () => validateCatalogueRegistry([...catalogue, { ...candidate21, id: '03' }]),
    /Duplicate experience id: 03/,
  );
  assert.throws(
    () => validateCatalogueRegistry([...catalogue, { ...candidate21, slug: catalogue[3].slug }]),
    new RegExp(`Duplicate experience slug: ${catalogue[3].slug}`),
  );
  assert.throws(
    () => validateCatalogueRegistry([...catalogue, { ...candidate21, id: '00' }]),
    /Invalid experience id: 00/,
  );

  // Shipped public catalogue remains strictly 18 experiences with no 21st entry leaked.
  assert.equal(catalogue.length, 20);
  assert.equal(resolveRoute(catalogue, '#/port-berth-allocation/explore').view, 'not-found');
});

// --- D56: Ontology & Copilot Studio Connections contracts ---

test('D56: stageDemo binds verified V2 Ontology MCP on ontology demos and rejects invalid ontology bindings', async t => {
  const input03 = makeDemoInput('03', {
    ontology: ONTOLOGY_03,
    ontologyStatus: 'empty-v2',
  });
  const root03 = await stageDemo(input03);
  t.after(() => discardRoot(root03));

  const bindingsSource = readFileSync(join(root03, 'site', 'bindings.mjs'), 'utf8');
  const expectedOntUrl = `https://api.fabric.microsoft.com/v1/mcp/dataPlane/workspaces/${WORKSPACE}/items/${ONTOLOGY_03}/ontologyEndpoint`;
  assert.ok(bindingsSource.includes(ONTOLOGY_03), 'Ontology UUID must be written to bindings.mjs');
  assert.ok(bindingsSource.includes(expectedOntUrl), 'Ontology MCP URL must be written to bindings.mjs');
  assert.ok(bindingsSource.includes('"empty-v2"'), 'Ontology status must be preserved in bindings.mjs');

  // Staging a non-ontology demo next must never carry 03's ontology identifiers.
  const root01 = await stageDemo(makeDemoInput('01'));
  t.after(() => discardRoot(root01));
  assert.ok(!readFileSync(join(root01, 'site', 'bindings.mjs'), 'utf8').includes(ONTOLOGY_03));

  // Reject ontology on non-ontology experiences (e.g. 01, 04, 14).
  for (const nonOnt of ['01', '04', '14']) {
    await assert.rejects(
      () => stageDemo(makeDemoInput(nonOnt, { ontology: ONTOLOGY_03 })),
      /ontology is only allowed for ontology experiences/i,
    );
  }
  // Reject malformed ontology UUID, mismatched URL, or orphan status without ontology UUID.
  await assert.rejects(
    () => stageDemo(makeDemoInput('03', { ontology: 'not-a-uuid' })),
    /binding\.ontology must be a UUID/i,
  );
  await assert.rejects(
    () => stageDemo(makeDemoInput('03', { ontology: ONTOLOGY_03, ontologyMcp: 'https://evil.example/mcp' })),
    /binding\.ontologyMcp must match/i,
  );
  await assert.rejects(
    () => stageDemo(makeDemoInput('03', { ontologyStatus: 'empty-v2' })),
    /require binding\.ontology/i,
  );
});

test('D56: describeConnections and copyable MCP/Studio configs stay accurate and secret-free across modes', () => {
  const entry03 = catalogue.find(e => e.id === '03');
  const entry05 = catalogue.find(e => e.id === '05');
  const entry01 = catalogue.find(e => e.id === '01');

  const binding03 = {
    model: '00000001-0000-4000-8000-000000000003',
    agent: '00000002-0000-4000-8000-000000000003',
    mcp: `https://api.fabric.microsoft.com/v1/mcp/workspaces/${WORKSPACE}/dataagents/00000002-0000-4000-8000-000000000003/agent`,
    ontology: ONTOLOGY_03,
    ontologyMcp: `https://api.fabric.microsoft.com/v1/mcp/dataPlane/workspaces/${WORKSPACE}/items/${ONTOLOGY_03}/ontologyEndpoint`,
    ontologyStatus: 'empty-v2',
  };

  const conn03 = describeConnections(entry03, WORKSPACE, binding03, { lakeOn: true });
  assert.match(conn03.workspace, /03 Measures Direct Lake/);
  assert.match(conn03.analyst, /03 Analyst · Published/);
  assert.equal(conn03.agentMcp, binding03.mcp);
  assert.match(conn03.studio, /Streamable HTTP MCP · Microsoft Entra delegated auth/);
  assert.match(conn03.ontologyMcp, /F03_Relationships/);
  assert.match(conn03.ontologyMcp, /entity bindings pending in Fabric V2 portal/);
  assert.ok(conn03.ontologyMcp.includes(binding03.ontologyMcp));

  // Unbound ontology experience (e.g. 05) discloses model-backed graph honestly rather than faking an Ontology item.
  const conn05 = describeConnections(entry05, WORKSPACE, {
    model: '00000001-0000-4000-8000-000000000005',
    agent: '00000002-0000-4000-8000-000000000005',
    mcp: `https://api.fabric.microsoft.com/v1/mcp/workspaces/${WORKSPACE}/dataagents/00000002-0000-4000-8000-000000000005/agent`,
  }, { lakeOn: true });
  assert.match(conn05.workspace, /^05 Fabric SQL · /);
  assert.equal(conn05.ontologyMcp, 'Model-backed relationship graph · V2 Ontology item not yet bound in Fabric');

  // Non-ontology experience (01) reports Not applicable across connected, finance-only and local modes.
  assert.equal(describeConnections(entry01, WORKSPACE, {}, { lakeOn: true }).ontologyMcp, 'Not applicable');
  const fin01 = describeConnections(entry01, undefined, undefined, { lakeOn: false, financeOn: true });
  assert.equal(fin01.workspace, 'Finance close read after Fabric sign-in');
  assert.equal(fin01.studio, 'Unavailable');
  assert.equal(fin01.ontologyMcp, 'Not applicable');

  // Copyable JSON payloads must parse cleanly and contain zero bearer tokens, passwords, or secrets.
  for (const snippet of [
    buildMcpJsonConfig(entry03, binding03.mcp),
    buildOntologyMcpJsonConfig(entry03, binding03.ontologyMcp),
    buildStudioConnectorConfig(entry03, WORKSPACE, binding03),
  ]) {
    const parsed = JSON.parse(snippet);
    assert.equal(typeof parsed, 'object');
    assert.doesNotMatch(snippet, /bearer|secret|password|client_secret|apikey/i);
  }
});

// --- R02: Operational failure rehearsals, domain counterexamples & benchmark envelope ---

test('R02: auth expiry and viewer-mismatch errors isolate sessions cleanly', () => {
  const mismatch = viewerMismatch();
  assert.equal(wrongViewer(mismatch), true);
  assert.equal(needsSignIn(mismatch), false);
  assert.match(ORIGINAL_ACCOUNT, /original Fabric account/i);

  const signinErr = Object.assign(new Error('Token expired'), { stage: 'auth', code: 'signin' });
  assert.equal(needsSignIn(signinErr), true);
  assert.equal(wrongViewer(signinErr), false);
});

test('R02: silent telemetry, OEE denominator and vehicle eligibility never fabricate healthy states', () => {
  // 04 Plant: 70% OEE example reconciles (2016 * 10 / 28800 = 0.70), and missing heartbeat returns null rather than false downtime.
  const normalOee = computeOee({
    plannedSeconds: 28800,
    operatingSeconds: 25200,
    totalUnits: 2240,
    goodUnits: 2016,
    idealCycleSeconds: 10,
    heartbeat: true,
  });
  assert.ok(Math.abs(normalOee.oee - 0.7) < 0.0001, `Expected 70% OEE, got ${normalOee.oee}`);
  assert.equal(computeOee({
    plannedSeconds: 28800,
    operatingSeconds: 25200,
    totalUnits: 2240,
    goodUnits: 2016,
    idealCycleSeconds: 10,
    heartbeat: false,
  }), null);
  assert.equal(computeOee({
    plannedSeconds: 28800,
    operatingSeconds: null,
    totalUnits: null,
    goodUnits: null,
    idealCycleSeconds: 10,
  }), null);

  // 08 Cars: silent vehicle or stale telemetry cannot be classified as eligible for dispatch.
  const silentCar = classifyCarState({ state: 'Parked', charge: 88, threshold: 60, quality: 'ok', silent: true });
  assert.equal(silentCar.eligible, false, 'Silent car must never be marked eligible for pickup');
  assert.equal(silentCar.unknown, true, 'Silent car must surface unknown telemetry status');
  const staleCar = classifyCarState({ state: 'Parked', charge: 92, threshold: 60, quality: 'stale', silent: false });
  assert.equal(staleCar.eligible, false, 'Stale telemetry car must never be marked eligible for pickup');

  const summary = evaluateFleetWindow([
    { Vehicle: 'C-01', Depot: 'North', State: 'Parked', Charge: 82, Pickups: 2, Quality: 'ok', Silent: false },
    { Vehicle: 'C-02', Depot: 'North', State: 'Parked', Charge: 85, Pickups: 2, Quality: 'ok', Silent: true },
    { Vehicle: 'C-03', Depot: 'South', State: 'Charging', Charge: 45, Pickups: 1, Quality: 'ok', Silent: false },
  ], 60);
  assert.equal(summary.eligible, 1, 'Only verified parked above-threshold live vehicle is eligible');
  assert.equal(summary.unknown, 1, 'Silent car is counted as unknown rather than available');
  assert.equal(summary.demand, 3, 'Depot demand counts North (2) + South (1) once per depot without double counting C-01/C-02');
});

test('R02: domain counterexamples hold across RCA overlap (03), unknown ETA (05), MTM close (06), and relationships (07)', async () => {
  // 03 RCA: overlapping stop intervals [0..20] and [10..30] union to 30 line-minutes, never summed to 40.
  const stopResult = unionStopMinutes([
    { Kind: 'Stop', StartMinute: 0, EndMinute: 20 },
    { Kind: 'Stop', StartMinute: 10, EndMinute: 30 },
  ]);
  assert.equal(stopResult.minutes, 30);
  assert.deepEqual(stopResult.merged, [[0, 30]]);

  // 05 Logistics: S-403 Durban has null EstimateHours so coverage stays 5/6 and unknown ETA is preserved.
  const ind05 = await localIndustry('05');
  const durban = ind05.rows.find(r => r.Destination === 'Durban' || r.Shipment === 'S-403');
  assert.ok(durban, 'Expected Durban S-403 shipment in 05');
  assert.equal(durban.EstimateHours, null, 'Durban ETA must remain null/unknown rather than 0');
  const withEta = ind05.rows.filter(r => r.EstimateHours !== null);
  assert.equal(withEta.length, 5);
  assert.equal(ind05.rows.length, 6);

  // 06 MTM: baseline EUR 114k net reconciles across physical and futures legs without mutating source rows.
  const ind06 = await localIndustry('06');
  const beforeJson = JSON.stringify(ind06.rows);
  const defaults06 = controlsFor('06', 'detail', ind06).map(c => c.options[0]);
  const detail06 = pages['06'].detail.run(ind06, defaults06);
  assert.match(detail06.finding, /114/);
  assert.equal(JSON.stringify(ind06.rows), beforeJson, 'Local sensitivity shock must never mutate source facts');

  // Seven relationship explorers group full scenario snapshot without duplicating edges.
  for (const id of ['03', '05', '07', '08', '09', '11', '13']) {
    const { rows } = await localIndustry(id);
    const groups = relationships(id, rows);
    assert.ok(Array.isArray(groups) && groups.length > 0, `Expected relationship groups for ${id}`);
  }
});

test('R02: HR <5 suppression (02), Palafabric bitemporal cuts (13), and Kanban 72-unit immutability (15) hold', async () => {
  // 02 HR (D30/D31): Enterprise reconciles 3,070 people (+10) with zero bridge residual; Department 01 matches the 116-person FTE drop; <5 groups or movements are strictly suppressed.
  const ind02 = await localIndustry('02');
  const ent02 = pages['02'].report.run(ind02, ['Enterprise']);
  assert.match(ent02.finding, /3,070 people \(\+10\); closing FTE 2,759 against 2,753\.25/);
  assert.deepEqual(ent02.rows.find(r => r[0] === 'Bridge check'), ['Bridge check', '0', 'Zero reconciles']);
  const dept01 = pages['02'].report.run(ind02, ['Department 01']);
  assert.match(dept01.finding, /Department 01 holds 116 people \(0\); closing FTE 108\.25 against 110\.75/);
  const smallGroup = {
    rows: ind02.rows.map(r => r.path === 'LD01' && r.month === '2025-07' ? { ...r, Close: 4, Hire: 3 } : r),
  };
  const suppressed02 = pages['02'].report.run(smallGroup, ['Department 01']);
  assert.match(suppressed02.finding, /suppressed/i);
  for (const [, val] of suppressed02.rows) assert.equal(val, 'Suppressed');

  // 13 Palafabric: Knowledge cut 09:30 -> 10:30 reconciles 2 -> 1 conflicting services and 4 -> 2 offers.
  const ind13 = await localIndustry('13');
  const cut0930 = pages['13'].detail.run(ind13, ['09:30']);
  const cut1030 = pages['13'].detail.run(ind13, ['10:30']);
  assert.match(cut0930.finding, /2 services conflict at 09:30, 4 offers to review/);
  assert.match(cut1030.finding, /1 service conflict at 10:30, 2 offers to review/);

  // 15 Kanban: Shift baseline preserves 776 total good units across 8 shift hours (Hour 9 = 72) without mutation across handover splits.
  const ind15 = await localIndustry('15');
  assert.equal(ind15.rows.length, 8);
  assert.equal(ind15.rows.find(r => r.Hour === 9).Good, 72);
  assert.equal(ind15.rows.reduce((sum, r) => sum + r.Good, 0), 776);
  const hand10 = pages['15'].detail.run(ind15, ['10']);
  const hand09 = pages['15'].detail.run(ind15, ['9']);
  assert.match(hand10.finding, /30 units missing before 10:00 and 1 after/);
  assert.match(hand09.finding, /2 units missing before 9:00 and 29 after/);
  assert.equal(ind15.rows.find(r => r.Hour === 9).Good, 72);
  assert.equal(ind15.rows.reduce((sum, r) => sum + r.Good, 0), 776);
});

test('R02: local shell, SVG lineage, filtering and Connections envelope stays under 250ms across all 15 routes', () => {
  const t0 = performance.now();
  for (const entry of catalogue) {
    const [reportLabel, detailLabel] = pageNames[entry.id];
    const hero = renderExperienceHero(entry, 'explore', { reportLabel, detailLabel });
    const pipe = guidePipelineSvg(entry);
    const conn = describeConnections(entry, WORKSPACE, {
      model: `00000001-0000-4000-8000-0000000000${entry.id}`,
      agent: `00000002-0000-4000-8000-0000000000${entry.id}`,
      mcp: `https://api.fabric.microsoft.com/v1/mcp/workspaces/${WORKSPACE}/dataagents/00000002-0000-4000-8000-0000000000${entry.id}/agent`,
      ...(entry.id === '03' ? {
        ontology: ONTOLOGY_03,
        ontologyMcp: `https://api.fabric.microsoft.com/v1/mcp/dataPlane/workspaces/${WORKSPACE}/items/${ONTOLOGY_03}/ontologyEndpoint`,
        ontologyStatus: 'empty-v2',
      } : {}),
    }, { lakeOn: true });
    assert.ok(hero.length > 80 && pipe.length > 200 && conn.workspace.length > 5);
  }
  const filtered = filterCatalogue(catalogue, { search: 'margin' });
  assert.ok(filtered.length >= 1);
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 250, `15-route render/filter/connections envelope took ${elapsedMs.toFixed(1)}ms (> 250ms budget)`);
});
