export const facets = {
  industry: 'Industry', function: 'Function', useCase: 'Use case',
  persona: 'Persona', capability: 'Capability',
};

export function labels(entry, key) {
  if (key === 'function') return entry.functions;
  if (key === 'capability') return entry.capabilities;
  return [entry[key]];
}

const children = ['Food manufacturing', 'Chemicals and process manufacturing'];
export const searchLimit = 256;

// Short domain names for the Report and Detail links between Explore and Guide.
export const pageNames = {
  '01': ['Variance', 'Close'], '02': ['Movement', 'FTE and cost'], '03': ['Downtime', 'Timeline'],
  '04': ['OEE', 'Pace'], '05': ['Accuracy', 'Delays'], '06': ['Exposure', 'Shocks'],
  '07': ['Accuracy', 'Drift'], '08': ['Readiness', 'Exceptions'], '09': ['Vacant energy', 'Meters'],
  '10': ['Occupancy', 'Beds'], '11': ['Balances', 'Delays'], '12': ['Contribution', 'Margin'],
  '13': ['Conflicts', 'Notices'], '14': ['Cover', 'Shortfall'], '15': ['Throughput', 'Handover'],
  '16': ['Thermal MVA', 'Reserve Audit'], '17': ['Stability', 'Logger Audit'], '18': ['Slice Hop', 'Fault Isolation'],
  '19': ['Layer Erosion', 'Bordereau Audit'], '20': ['Slot Risk', 'Stand & HOT Audit'],
  '21': ['Margin Bridge', 'Ringfence & RFID Audit'], '22': ['Spillover & Carbon', 'KV-Cache & PDU Audit'],
};

export function filterCatalogue(entries, options = {}) {
  const search = options.search ?? '';
  if (typeof search !== 'string' || search.length > searchLimit) return [];
  const terms = search.toLowerCase().trim().split(/\s+/);
  const keys = Object.keys(facets);
  return entries.filter(entry => {
    const text = [entry.title, entry.question, ...keys.flatMap(key => labels(entry, key))]
      .join(' ').toLowerCase();
    return terms.every(term => text.includes(term)) && keys.every(key => {
      const selected = options[key];
      if (!selected?.length) return true;
      if (key === 'industry' && selected.includes('Manufacturing') && children.includes(entry.industry)) return true;
      return labels(entry, key).some(label => selected.includes(label));
    });
  });
}

export function renderExperienceHero(entry, view = 'explore', options = {}) {
  const { reportLabel = 'Report', detailLabel = 'Detail', question, includeSurfaces = true, stepperHtml = '' } = options;
  const surface = (name, label) =>
    `<a class="chip exp-surface-pill" href="#/${entry.slug}/${name}"${view === name ? ' aria-current="page"' : ''}>${label}</a>`;
  const surfacesHtml = includeSurfaces
    ? `<div class="exp-hero-surfaces" role="group" aria-label="Surface views">` +
      `${surface('explore', 'Explore')}${surface('report', reportLabel)}${surface('detail', detailLabel)}${surface('board', 'Board')}${surface('guide', 'Guide')}</div>`
    : '';
  return `<div class="exp-hero-bar">` +
    `<div class="exp-hero-meta"><span class="exp-id-badge">${entry.id}</span>` +
    `<span class="chip exp-meta-pill">${entry.persona}</span><span class="chip exp-meta-pill">${entry.industry}</span></div>` +
    `<div class="exp-hero-main"><h1>${entry.title}</h1><p class="exp-question">${question ?? entry.question}</p></div>` +
    surfacesHtml + stepperHtml +
    `</div>`;
}

// The scenario query (after the first "?") is returned raw; url-state.mjs validates it per surface.
export function resolveRoute(entries, hash) {
  if (hash === '' || hash === '#/') return { view: 'home' };
  if (typeof hash === 'string' && hash.length <= 2048) {
    const split = hash.indexOf('?');
    const path = split === -1 ? hash : hash.slice(0, split);
    if (path.length <= 128) {
      const match = /^#\/([a-z0-9-]+)\/(explore|guide|report|detail|board|ask|connections)$/.exec(path);
      const entry = match && entries.find(item => item.slug === match[1]);
      if (entry) return split === -1 ? { view: match[2], entry } : { view: match[2], entry, query: hash.slice(split + 1) };
    }
  }
  return { view: 'not-found' };
}

const SURFACE_ITEMS = [
  ['explore', 'Explore', ['explore', 'twin', 'scene']],
  ['report', null, ['report']],
  ['detail', null, ['detail']],
  ['board', 'Board', ['board', 'executive', 'brief', 'powerbi', 'pbir']],
  ['guide', 'Guide', ['guide']],
  ['ask', 'Ask', ['ask']],
  ['connections', 'Connections', ['connections', 'mcp', 'endpoints']],
];
const switcherTokens = text => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// Ranks Home, Experiences and Surfaces for the Quick Switcher: exact ID, then title prefix, then token match.
export function rankSwitcherItems(entries, query = '', context = {}) {
  const empty = { items: [], groups: [], emptyMessage: '' };
  if (typeof query !== 'string' || query.length > searchLimit || !Array.isArray(entries)) return empty;
  const text = query.trim();
  const lower = text.toLowerCase();
  const wanted = switcherTokens(lower);
  const matches = tokens => wanted.every(word => tokens.some(token => token === word || token.startsWith(word)));

  const home = [];
  if (!context.standalone && (!text || matches(['home', 'gallery', 'index', 'all', 'mosaic', 'overview']))) {
    home.push({ id: 'home', group: 'Home', label: 'Gallery Home', subtitle: '22 Fabric app demos · mosaic and filters', badges: [], href: '#/' });
  }

  const ranked = [];
  for (const entry of entries) {
    let tier = 2;
    if (text) {
      const id = entry.id.toLowerCase();
      if (id === lower || `#${id}` === lower) tier = 0;
      else if (entry.title.toLowerCase().startsWith(lower)) tier = 1;
      else {
        const tokens = switcherTokens([
          entry.id, entry.slug, entry.title, entry.industry, entry.persona, ...(entry.functions ?? []), ...(entry.capabilities ?? []),
          entry.stream ? 'stream live eventhouse' : '', entry.ontology ? 'ontology graph' : '', entry.rehearsal ? 'rehearsal writeback' : '',
          ...(pageNames[entry.id] ?? []),
        ].join(' '));
        if (!matches(tokens)) continue;
      }
    }
    ranked.push({ tier, entry });
  }
  ranked.sort((a, b) => a.tier - b.tier || a.entry.id.localeCompare(b.entry.id));
  const experiences = ranked.map(({ entry }) => ({
    id: `exp-${entry.id}`, group: 'Experiences', label: entry.title, subtitle: `${entry.industry} · ${entry.persona}`,
    badges: [entry.stream ? 'Stream' : null, entry.ontology ? 'Ontology' : null, entry.rehearsal ? 'Rehearsal' : null].filter(Boolean),
    href: `#/${entry.slug}/explore`, entry,
  }));

  const target = context.currentEntry ?? entries[0];
  const surfaces = [];
  if (target) {
    const names = pageNames[target.id] ?? ['Report', 'Detail'];
    for (const [key, fixed, words] of SURFACE_ITEMS) {
      const label = fixed ?? (key === 'report' ? names[0] : names[1]);
      const shown = text ? matches([...words, ...switcherTokens(label)]) : ['explore', 'report', 'detail', 'board'].includes(key);
      if (shown) surfaces.push({ id: `surface-${key}`, group: 'Surfaces', label: `${target.title}: ${label}`, subtitle: `Experience ${target.id} · ${key}`, badges: [], href: `#/${target.slug}/${key}`, entry: target, surface: key });
    }
  }

  // Experiences keep priority; surfaces take only the room left under the 24 item cap.
  const items = [...home, ...experiences.slice(0, 24 - home.length)];
  for (const surface of surfaces) if (items.length < 24) items.push(surface);
  const groups = ['Home', 'Experiences', 'Surfaces'].filter(group => items.some(item => item.group === group));
  const ordered = groups.flatMap(group => items.filter(item => item.group === group));
  return { items: ordered, groups, emptyMessage: ordered.length || !text ? '' : `No experience matches "${text}"` };
}

export function renderStepperRail(entries, entry, view = 'explore', options = {}) {
  if (options.standalone === true || !Array.isArray(entries) || !entry) return '';
  const index = entries.findIndex(item => item.id === entry.id);
  if (index === -1) return '';
  // Ask and Connections have no sibling equivalent, so the rail lands on Explore for them.
  const surface = ['explore', 'report', 'detail', 'board', 'guide'].includes(view) ? view : 'explore';
  const prev = entries[index - 1];
  const next = entries[index + 1];
  const prevHtml = prev
    ? `<a class="chip exp-step-btn" href="#/${prev.slug}/${surface}">← ${prev.id} Prev</a>`
    : `<span class="chip exp-step-btn is-disabled" aria-disabled="true">← Prev</span>`;
  const nextHtml = next
    ? `<a class="chip exp-step-btn" href="#/${next.slug}/${surface}">${next.id} Next →</a>`
    : `<span class="chip exp-step-btn is-disabled" aria-disabled="true">Next →</span>`;
  return `<nav class="exp-stepper-rail" aria-label="Experience sequence">${prevHtml}` +
    `<a class="chip exp-step-btn exp-step-home" href="#/">Home</a>${nextHtml}</nav>`;
}

export const guidedTours = [
  {
    id: 'executive-risk',
    title: 'Executive Close & Risk',
    summary: 'Boardroom close variance, privacy-guarded HR, commodity MTM exposure, retail margin, and catastrophe treaties.',
    stops: [
      { id: '01', slug: 'executive', surface: 'board', cue: 'Reconcile regional close variance and 3-page PBIR pack' },
      { id: '02', slug: 'hr', surface: 'explore', cue: 'Inspect k-anonymized (<5) workforce movements in 3D' },
      { id: '06', slug: 'mtm', surface: 'board', cue: 'Stress-test cocoa forward MTM exposure and physical cover' },
      { id: '12', slug: 'retail', surface: 'report', cue: 'Trace omnichannel return shock on contribution margin' },
      { id: '21', slug: 'markdown', surface: 'explore', cue: 'Compare -30% clearance vs 140-unit backroom reallocation' },
      { id: '19', slug: 'reinsurance', surface: 'explore', cue: 'Audit catastrophe treaty layer erosion while preserving Unknowns' },
    ],
  },
  {
    id: 'realtime-iot',
    title: 'Real-Time Operations & IoT',
    summary: 'Eventhouse telemetry, 3D spatial twins, grid MVA headroom, 5G slice p99 hops, and de-icing holdover.',
    stops: [
      { id: '04', slug: 'plant', surface: 'explore', cue: 'Replay 10-wave bottling line telemetry and OEE pace' },
      { id: '08', slug: 'cars', surface: 'explore', cue: 'Track EV depot charger exceptions and route readiness' },
      { id: '16', slug: 'grid', surface: 'board', cue: 'Inspect N-1 substation MVA headroom and silent RTUs' },
      { id: '18', slug: 'telecom', surface: 'explore', cue: 'Isolate 5G URLLC backhaul p99 latency hops' },
      { id: '20', slug: 'aviation', surface: 'board', cue: 'Monitor hub turnaround critical path and holdover margins' },
      { id: '22', slug: 'finops', surface: 'explore', cue: 'Shift batch GenAI tokens from Frankfurt KV-cache roof to Nordic hydro' },
    ],
  },
  {
    id: 'ontology-ai',
    title: 'Ontology Graph & Grounded AI',
    summary: 'V2 Ontology entity graphs, Fabric SQL dwell, clinical bed pathways, cold-chain stability, and MCP agents.',
    stops: [
      { id: '03', slug: 'investigator', surface: 'explore', cue: 'Traverse batch genealogy and unioned micro-stop root causes' },
      { id: '05', slug: 'logistics', surface: 'board', cue: 'Combine Fabric SQL corridor dwell with unestimated legs' },
      { id: '10', slug: 'hospital', surface: 'explore', cue: 'Balance staffed ward capacity across clinical pathways' },
      { id: '14', slug: 'spare-parts', surface: 'board', cue: 'Compare approved bearing stock vs unverified catalog quotes' },
      { id: '17', slug: 'pharma', surface: 'explore', cue: 'Verify Arrhenius MKT cold-chain excursions and logger gaps' },
    ],
  },
];

export const TOUR_STORAGE_KEY = 'fabric-demo-tour';

export function parseTourState(raw, tours = guidedTours) {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 256 || !Array.isArray(tours)) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const tour = tours.find(t => t.id === parsed.id);
    if (!tour || !Array.isArray(tour.stops) || !tour.stops.length) return null;
    const idx = Number.isInteger(parsed.index) ? Math.max(0, Math.min(tour.stops.length - 1, parsed.index)) : 0;
    return { id: tour.id, index: idx };
  } catch {
    return null;
  }
}

export function serializeTourState(activeTour, tours = guidedTours) {
  if (!activeTour || typeof activeTour !== 'object') return '';
  const tour = Array.isArray(tours) ? tours.find(t => t.id === activeTour.id) : null;
  if (!tour) return '';
  const idx = Number.isInteger(activeTour.index) ? Math.max(0, Math.min(tour.stops.length - 1, activeTour.index)) : 0;
  return JSON.stringify({ id: tour.id, index: idx });
}

export function renderTourHud(activeTour, tours = guidedTours) {
  if (!activeTour || !Array.isArray(tours)) return '';
  const tour = tours.find(t => t.id === activeTour.id);
  if (!tour || !Array.isArray(tour.stops) || !tour.stops.length) return '';
  const idx = Math.max(0, Math.min(tour.stops.length - 1, activeTour.index));
  const stop = tour.stops[idx];
  const prevDisabled = idx <= 0 ? ' disabled' : '';
  const nextDisabled = idx >= tour.stops.length - 1 ? ' disabled' : '';
  const stepsHtml = tour.stops.map((s, i) =>
    `<button type="button" class="chip tour-step-pill" data-tour-jump="${i}" aria-label="Stop ${i + 1}: ${escXml(s.id)} ${escXml(s.surface)}"${i === idx ? ' aria-current="step"' : ''}>${escXml(s.id)}</button>`
  ).join('');
  return `<aside class="tour-bar tour-hud" data-tour-bar="${escXml(tour.id)}" data-tour-hud="${escXml(tour.id)}" aria-label="Guided demo tour">` +
    `<span class="tour-badge">${escXml(tour.title)} · Stop ${idx + 1}/${tour.stops.length}</span>` +
    `<div class="tour-steps" role="group" aria-label="Tour stops">${stepsHtml}</div>` +
    `<span class="tour-note">${escXml(stop.cue)}</span>` +
    `<div class="tour-actions">` +
      `<button type="button" class="chip" data-tour-step="-1"${prevDisabled}>← Prev stop</button>` +
      `<button type="button" class="chip" data-tour-step="1"${nextDisabled}>Next stop →</button>` +
      `<button type="button" class="btn-ghost" data-tour-exit="true">Exit tour ×</button>` +
    `</div>` +
  `</aside>`;
}

// Validates registry entries so staging a new experience fails fast on duplicate IDs, slugs or missing contracts.
export function validateCatalogueRegistry(entries) {
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > 64) {
    throw new Error('Catalogue registry must be a non-empty array of at most 64 entries.');
  }
  const ids = new Set();
  const slugs = new Set();
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') throw new Error('Catalogue entry must be an object.');
    if (typeof entry.id !== 'string' || !/^\d{2}$/.test(entry.id) || entry.id === '00') {
      throw new Error(`Invalid experience id: ${String(entry.id)}`);
    }
    if (ids.has(entry.id)) throw new Error(`Duplicate experience id: ${entry.id}`);
    ids.add(entry.id);
    if (typeof entry.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug)) {
      throw new Error(`Invalid experience slug for ${entry.id}: ${String(entry.slug)}`);
    }
    if (slugs.has(entry.slug)) throw new Error(`Duplicate experience slug: ${entry.slug}`);
    slugs.add(entry.slug);
    for (const field of ['title', 'question', 'industry', 'useCase', 'persona']) {
      if (typeof entry[field] !== 'string' || !entry[field].trim()) {
        throw new Error(`Experience ${entry.id} is missing required text field ${field}.`);
      }
    }
    if (!Array.isArray(entry.functions) || entry.functions.length === 0) {
      throw new Error(`Experience ${entry.id} must declare at least one function.`);
    }
    if (!Array.isArray(entry.capabilities) || entry.capabilities.length === 0) {
      throw new Error(`Experience ${entry.id} must declare at least one capability.`);
    }
    if (typeof entry.ontology !== 'boolean') {
      throw new Error(`Experience ${entry.id} must declare boolean ontology.`);
    }
    if (!entry.guide || typeof entry.guide.decision !== 'string' || !Array.isArray(entry.guide.steps) || !Array.isArray(entry.guide.questions)) {
      throw new Error(`Experience ${entry.id} has an incomplete guide contract.`);
    }
  }
  return entries.length;
}

export const missionLenses = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'streams', label: 'Live Streams', match: e => Boolean(e.stream) },
  { id: 'ontology', label: 'Ontology Graph', match: e => Boolean(e.ontology) },
  { id: 'commercial', label: 'Finance & Commercial', match: e => ['01', '02', '06', '12', '19', '21'].includes(e.id) },
  { id: 'critical', label: 'Critical Infrastructure', match: e => ['09', '10', '11', '13', '16', '17', '18', '20', '22'].includes(e.id) },
  { id: 'rehearsal', label: 'Workflow Rehearsals', match: e => Boolean(e.rehearsal) },
];

const escXml = s => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

// Generates a secret-free VS Code .vscode/mcp.json snippet for a published Fabric Data Agent MCP endpoint.
export function buildMcpJsonConfig(entry, mcpUrl) {
  const key = `fabric-${String(entry?.id ?? '00')}-analyst`;
  return JSON.stringify({
    servers: {
      [key]: {
        type: 'http',
        url: String(mcpUrl ?? ''),
      },
    },
  }, null, 2);
}

// Generates a secret-free VS Code .vscode/mcp.json snippet for a Fabric Ontology Agent MCP endpoint.
export function buildOntologyMcpJsonConfig(entry, ontologyMcpUrl) {
  const key = `fabric-${String(entry?.id ?? '00')}-ontology`;
  return JSON.stringify({
    servers: {
      [key]: {
        type: 'http',
        url: String(ontologyMcpUrl ?? ''),
      },
    },
  }, null, 2);
}

// Generates a secret-free Copilot Studio MCP registration descriptor for a published Data Agent.
export function buildStudioConnectorConfig(entry, workspace, binding) {
  return JSON.stringify({
    name: `${String(entry?.id ?? '00')} Analyst`,
    experience: String(entry?.title ?? ''),
    transport: 'streamable-http',
    authentication: 'microsoft-entra-delegated',
    workspaceId: String(workspace ?? ''),
    dataAgentId: String(binding?.agent ?? ''),
    mcpUrl: String(binding?.mcp ?? ''),
  }, null, 2);
}

// Resolves all five Connections dialog channels without exposing credentials or pretending unbound items are live.
export function describeConnections(entry, workspace, binding, options = {}) {
  const lake = Boolean(options.lakeOn);
  const finance = Boolean(options.financeOn) && entry?.id === '01';
  if (!entry) {
    return {
      workspace: 'Unavailable',
      analyst: 'Unavailable',
      agentMcp: 'Unavailable',
      studio: 'Unavailable',
      ontologyMcp: 'Unavailable',
    };
  }
  const workspaceLabel = lake && binding?.model
    ? (entry.id === '05' ? `05 Fabric SQL · ${binding.model}` : `${entry.id} Measures Direct Lake · ${binding.model}`)
    : lake
      ? (entry.id === '05' ? 'Fabric SQL · journeys and history' : `F${entry.id}_Facts · ${entry.id} Measures Direct Lake`)
      : finance
        ? 'Finance close read after Fabric sign-in'
        : 'Unavailable';
  const analyst = lake && binding?.agent
    ? `${entry.id} Analyst · ${binding.mcp ? 'Published' : 'Draft'} · ${binding.agent}`
    : 'Unavailable';
  const agentMcp = lake && binding?.mcp ? binding.mcp : 'Unavailable';
  const studio = lake && binding?.mcp
    ? 'Streamable HTTP MCP · Microsoft Entra delegated auth (add published Data Agent or paste Agent MCP URL in Copilot Studio; workspace picker requires viewer access)'
    : 'Unavailable';
  const ontologyMcp = !entry.ontology
    ? 'Not applicable'
    : lake && binding?.ontology && binding?.ontologyMcp
      ? `F${entry.id}_Relationships · ${binding.ontology} · ${binding.ontologyStatus === 'empty-v2' ? 'V2 Ontology MCP active (entity bindings pending in Fabric V2 portal)' : 'V2 Ontology MCP active'} · ${binding.ontologyMcp}`
      : lake
        ? 'Model-backed relationship graph · V2 Ontology item not yet bound in Fabric'
        : 'Unavailable';
  return { workspace: workspaceLabel, analyst, agentMcp, studio, ontologyMcp };
}

export function connectionChannelState(value) {
  const v = String(value ?? '').trim();
  if (!v || v === 'Unavailable') return { code: 'offline', label: 'Offline' };
  if (v === 'Not applicable') return { code: 'na', label: 'N/A' };
  if (/not yet bound|after Fabric sign-in/i.test(v)) return { code: 'preview', label: 'Sign-in' };
  return { code: 'live', label: 'Bound' };
}

// Token-pure inline SVG architecture and data-lineage blueprint tailored to each experience's real Fabric stack.
export function guidePipelineSvg(entry) {
  const id = entry.id;
  const isStream = ['04', '08', '09', '16', '18', '20', '22'].includes(id);
  const isSql = id === '05';
  const isHr = id === '02';
  const isBitemporal = id === '13';
  const isRehearsal = Boolean(entry.rehearsal);
  const hasOntology = Boolean(entry.ontology);

  const stages = [
    isStream
      ? { k: '01 INGEST', title: 'PySpark Emitter', sub: '10 waves · 20 s cadence', tone: 'warn' }
      : isHr
        ? { k: '01 SEED', title: 'Workforce Seed', sub: '3,000 synthetic staff', tone: 'neutral' }
        : isBitemporal
          ? { k: '01 LOG', title: 'Desk Notice Feed', sub: '09:30 / 10:30 cutoffs', tone: 'neutral' }
          : { k: '01 SEED', title: `F${id} Synthetic Seed`, sub: 'Deterministic snapshot', tone: 'neutral' },
    isStream
      ? { k: '02 STREAM', title: 'Eventstream + KQL', sub: `F${id}_Events + OneLake`, tone: 'warn' }
      : isHr
        ? { k: '02 PRIVACY', title: 'Cohort < 5 Gate', sub: 'Privacy aggregate guard', tone: 'action' }
        : { k: '02 LAKEHOUSE', title: `F${id}_Facts Delta`, sub: 'OneLake tables', tone: 'neutral' },
    isSql
      ? { k: '03 COMPUTE', title: 'Fabric SQL + Model', sub: 'Delegated SQL read', tone: 'action' }
      : id === '01'
        ? { k: '03 MODEL', title: 'Signed Close + Model', sub: '01 Measures Direct Lake', tone: 'action' }
        : { k: '03 SEMANTIC', title: `${id} Measures`, sub: 'Direct Lake model', tone: 'action' },
    hasOntology
      ? { k: '04 GRAPH + AI', title: 'Ontology + Fabric IQ', sub: `${id} Context + Analyst MCP`, tone: 'action' }
      : { k: '04 GROUNDED AI', title: `Fabric IQ + ${id} Analyst`, sub: 'Model + Agent MCP', tone: 'neutral' },
    isRehearsal
      ? { k: '05 SURFACE', title: '3D Twin + Rehearsal', sub: 'Session-only · Zero write', tone: 'warn' }
      : { k: '05 SURFACE', title: '3D Twin + Workbench', sub: 'Read-only · Decision Brief', tone: 'action' },
  ];

  const boxW = 136;
  const boxH = 86;
  const gap = 15;
  const startX = 10;
  const topY = 32;

  const nodes = stages.map((st, idx) => {
    const x = startX + idx * (boxW + gap);
    const arrow = idx < stages.length - 1
      ? `<g class="gd-pipe-arrow" aria-hidden="true">` +
        `<line x1="${x + boxW + 1}" y1="${topY + boxH / 2}" x2="${x + boxW + gap - 3}" y2="${topY + boxH / 2}"/>` +
        `<polygon points="${x + boxW + gap - 1},${topY + boxH / 2} ${x + boxW + gap - 6},${topY + boxH / 2 - 3.5} ${x + boxW + gap - 6},${topY + boxH / 2 + 3.5}"/>` +
        `</g>`
      : '';
    return `<g class="gd-pipe-node gd-tone-${st.tone}" transform="translate(${x},${topY})">` +
      `<rect width="${boxW}" height="${boxH}" rx="8"/>` +
      `<text x="10" y="21" class="gd-pipe-step">${escXml(st.k)}</text>` +
      `<text x="10" y="45" class="gd-pipe-title">${escXml(st.title)}</text>` +
      `<text x="10" y="66" class="gd-pipe-sub">${escXml(st.sub)}</text>` +
      `</g>${arrow}`;
  }).join('');

  return `<svg viewBox="0 0 760 136" class="gd-pipeline-svg" data-guide-pipeline="${escXml(id)}" role="img" aria-label="${escXml(`Fabric architecture pipeline for ${entry.title}`)}">` +
    `<text x="10" y="18" class="gd-pipe-caption">${escXml(`EXP-${id} · End-to-end Microsoft Fabric architecture & governance lineage`)}</text>` +
    nodes +
    `</svg>`;
}

// Formats exact integer cents with typographic minus placed before the currency symbol.
export function formatMoney(cents, { currency = 'EUR' } = {}) {
  const n = Number(cents ?? 0);
  const sign = n < 0 ? '−' : '';
  const sym = currency === 'USD' ? '$' : '€';
  const abs = Math.abs(n) / 100;
  return `${sign}${sym}${abs.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Formats integer cents into compact KPI figures (M / k) with typographic minus before the currency symbol.
export function formatCompactMoney(cents, { currency = 'EUR', signed = false } = {}) {
  const n = Number(cents ?? 0);
  const sign = n < 0 ? '−' : (signed && n > 0 ? '+' : '');
  const sym = currency === 'USD' ? '$' : '€';
  const abs = Math.abs(n) / 100;
  if (abs >= 1_000_000) {
    return `${sign}${sym}${(abs / 1_000_000).toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} M`;
  }
  if (abs >= 1_000) {
    return `${sign}${sym}${(abs / 1_000).toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 1 })} k`;
  }
  return `${sign}${sym}${abs.toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

