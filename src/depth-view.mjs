// D43 expanded decision view. The rows are the bounded Decision projection of one experience's
// expanded synthetic snapshot. Nothing here substitutes data: a failed read is shown and stays failed.
// Every value reaches the page through textContent, never markup.

import { createSpatialActions } from './cad3d.mjs';

export const DECISION_FIELDS = ['ordinal', 'period', 'segment', 'entity', 'metric', 'unit', 'baseline', 'scenario', 'evidence', 'sourcekey'];
const TEXT_FIELDS = ['period', 'segment', 'entity', 'metric', 'unit', 'evidence', 'sourcekey'];
const VALUE_FIELDS = ['baseline', 'scenario'];
const MIN_ROWS = 6;
export const MAX_ROWS = 500;
const MAX_TEXT = 512;

// One more than the maximum, so a surplus is refused instead of silently cut.
export const DECISION_QUERY = `EVALUATE TOPN(${MAX_ROWS + 1}, 'Decision', 'Decision'[ordinal], ASC) ORDER BY 'Decision'[ordinal]`;
export const DECISION_ROW_LIMIT = MAX_ROWS + 1;

const isPlain = value => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

// Returns the rows unchanged or throws. Unknown values stay null; zero is a value.
export function validateDecisionRows(rows) {
  if (!Array.isArray(rows)) throw Error('Decision rows must be an array');
  if (rows.length < MIN_ROWS || rows.length > MAX_ROWS) throw Error(`Decision rows must number ${MIN_ROWS} to ${MAX_ROWS}`);
  const ordinals = new Set();
  for (const row of rows) {
    if (!isPlain(row)) throw Error('Decision row is not a plain object');
    const keys = Object.keys(row);
    if (keys.length !== DECISION_FIELDS.length || !DECISION_FIELDS.every(key => Object.hasOwn(row, key))) {
      throw Error('Decision row must have exactly the ten decision fields');
    }
    if (!Number.isSafeInteger(row.ordinal) || row.ordinal < 1) throw Error('Decision ordinal must be a positive integer');
    if (ordinals.has(row.ordinal)) throw Error('Decision ordinal is duplicated');
    ordinals.add(row.ordinal);
    for (const field of TEXT_FIELDS) {
      const value = row[field];
      if (typeof value !== 'string' || !value.trim() || value.length > MAX_TEXT) throw Error(`Decision ${field} must be 1 to ${MAX_TEXT} characters`);
    }
    for (const field of VALUE_FIELDS) {
      const value = row[field];
      if (value !== null && !(typeof value === 'number' && Number.isFinite(value))) throw Error(`Decision ${field} must be a finite number or null`);
    }
  }
  return rows;
}

// Connector result: columns named Decision[field], in any order. Nulls are kept.
export function decodeDecision(table) {
  if (!Array.isArray(table?.columns) || table.columns.length !== DECISION_FIELDS.length ||
      !Array.isArray(table.rows) || table.rows.length > DECISION_ROW_LIMIT) throw Error('Incomplete decision table');
  // The live model names columns in PascalCase (Decision[SourceKey]); row keys stay lowercase.
  // Ten columns and ten distinct matches mean no column is ambiguous or extra.
  const names = table.columns.map(column => typeof column?.name === 'string' ? column.name.toLowerCase() : '');
  const indices = DECISION_FIELDS.map(field => names.indexOf(`decision[${field}]`));
  if (indices.includes(-1) || new Set(indices).size !== DECISION_FIELDS.length) throw Error('Unexpected decision columns');
  return validateDecisionRows(table.rows.map(values => {
    if (!Array.isArray(values) || values.length !== DECISION_FIELDS.length) throw Error('Malformed decision row');
    return Object.fromEntries(DECISION_FIELDS.map((field, i) => [field, values[indices[i]]]));
  }));
}

const unique = values => [...new Set(values)];

// Resolves a possibly stale selection to a valid metric, period and segment, and ranks the group.
// Metrics are keyed with their unit so unlike units are never compared.
export function resolveView(rows, pick = {}) {
  const metricKey = row => `${row.metric}\u0000${row.unit}`;
  const keys = unique(rows.map(metricKey));
  const metrics = keys.map(key => {
    const row = rows.find(candidate => metricKey(candidate) === key);
    const shared = unique(rows.filter(candidate => candidate.metric === row.metric).map(candidate => candidate.unit)).length > 1;
    return { key, label: shared ? `${friendly(row.metric)} (${row.unit})` : friendly(row.metric), metric: row.metric, unit: row.unit };
  });
  const metric = metrics.find(item => item.key === pick.metric) ?? metrics[0];
  const ofMetric = rows.filter(row => metricKey(row) === metric.key);
  const periods = unique(ofMetric.map(row => row.period));
  const period = periods.includes(pick.period) ? pick.period : periods[0];
  const ofPeriod = ofMetric.filter(row => row.period === period);
  const segments = unique(ofPeriod.map(row => row.segment));
  const segment = segments.includes(pick.segment) ? pick.segment : segments[0];
  const group = ofPeriod.filter(row => row.segment === segment).map(row => ({
    ...row, gap: row.baseline === null || row.scenario === null ? null : row.scenario - row.baseline,
  })).sort((a, b) => (a.gap === null) - (b.gap === null) || Math.abs(b.gap ?? 0) - Math.abs(a.gap ?? 0) || a.ordinal - b.ordinal);
  return { metrics, metric, periods, period, segments, segment, group };
}

const MAX_DECIMALS = 8;
const formatters = new Map();
const formatterFor = digits => {
  if (!formatters.has(digits)) formatters.set(digits, new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits }));
  return formatters.get(digits);
};

// Money (a bare currency code) keeps two decimals. Every other unit shows two significant digits of the
// smallest nonzero figure among baseline, scenario and gap, so a real movement never reads as +0 or −0.
export function formatComparison(row) {
  const money = /^[A-Z]{3}$/.test(row.unit);
  const gap = row.baseline === null || row.scenario === null ? null : row.scenario - row.baseline;
  const smallest = Math.min(...[row.baseline, row.scenario, gap].filter(n => n !== null && n !== 0).map(Math.abs));
  const digits = money ? 2 : Number.isFinite(smallest) ? Math.min(MAX_DECIMALS, Math.max(2, 1 - Math.floor(Math.log10(smallest)))) : 2;
  const number = n => formatterFor(digits).format(Math.abs(n));
  const tiny = n => n !== 0 && Number(Math.abs(n).toFixed(digits)) === 0;
  const text = n => n === null ? 'Unknown' : tiny(n) ? `${n < 0 ? '-' : ''}<${formatterFor(digits).format(10 ** -digits)} ${row.unit}` : `${n < 0 ? '-' : ''}${number(n)} ${row.unit}`;
  const delta = n => n === null ? 'Unknown' : tiny(n) ? `${n < 0 ? '−' : '+'}<${formatterFor(digits).format(10 ** -digits)} ${row.unit}` : `${n > 0 ? '+' : n < 0 ? '−' : ''}${number(n)} ${row.unit}`;
  return { baseline: text(row.baseline), scenario: text(row.scenario), gap: delta(gap) };
}

// Underscored model keys read as plain words. Casing and acronyms are kept.
export const friendly = text => text.replaceAll('_', ' ');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Strict CSP forbids inline styles, so the track is an SVG whose geometry lives in attributes.
// Unknown (null) draws no bar; a known zero draws a hairline at the shared zero axis.
const SVG_NS = 'http://www.w3.org/2000/svg';
const TRACK_W = 240;
const HAIRLINE = 0.75;
const round2 = n => Number(n.toFixed(2));

function svgNode(tag, className, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  if (className) node.setAttribute('class', className);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function svgTrack(row, showScenario, low, span) {
  const x = n => Math.min(TRACK_W, Math.max(0, ((n - low) / span) * TRACK_W));
  const zeroX = round2(x(0));
  const track = svgNode('svg', 'dp-track', { viewBox: `0 0 ${TRACK_W} 20`, preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
  track.append(svgNode('line', 'dp-zero', { x1: zeroX, y1: 1, x2: zeroX, y2: 19 }));
  const bar = (kind, n, y) => {
    if (n === null) return;
    const from = x(Math.min(0, n));
    const width = n === 0 ? HAIRLINE : Math.max(HAIRLINE, x(Math.max(0, n)) - from);
    track.append(svgNode('rect', `dp-bar dp-${kind}`, { x: n === 0 ? zeroX : round2(from), y, width: round2(width), height: 6 }));
  };
  bar('base', row.baseline, 3);
  if (showScenario)   bar('scn', row.scenario, 11);
  return track;
}

function field(label, options, selected, onchange) {
  const wrap = el('label', 'dp-field');
  const select = el('select');
  for (const option of options) select.append(new Option(option.label ?? option, option.key ?? option));
  select.value = selected;
  select.onchange = () => onchange(select.value);
  wrap.append(el('span', '', label), select);
  return wrap;
}

// RFC-4180 CSV serializer with OWASP formula-injection neutralization (=, +, -, @, tab, CR),
// while preserving plain negative numbers (/^-?\d+(?:\.\d+)?$/) as numeric cells (D80a).
const PLAIN_CSV_NUMBER_RE = /^-?\d+(?:\.\d+)?$/;
export function serializeSafeCsv(headers = [], rows = []) {
  const escCell = raw => {
    const str = raw === null || raw === undefined ? '' : String(raw);
    const needsPrefix = !PLAIN_CSV_NUMBER_RE.test(str) && /^[=+\-@\t\r]/.test(str);
    const safe = needsPrefix ? `'${str}` : str;
    if (safe !== str || /[",\r\n]/.test(safe)) {
      return `"${safe.replaceAll('"', '""')}"`;
    }
    return safe;
  };
  return [headers.map(escCell).join(','), ...rows.map(r => r.map(escCell).join(','))].join('\r\n');
}

export function downloadSafeCsv(filename, csvText) {
  if (typeof Blob !== 'function' || typeof URL?.createObjectURL !== 'function' || typeof document === 'undefined') {
    return false;
  }
  const blob = new Blob([`\uFEFF${csvText}`], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', href);
  link.setAttribute('download', filename);
  link.hidden = true;
  document.body?.appendChild?.(link);
  try { link.click?.(); } finally {
    link.remove?.();
    setTimeout(() => URL.revokeObjectURL(href), 0);
  }
  return true;
}

// Builds the closed disclosure and loads on first open. `load` resolves to the decoded Decision rows.
// Also accepts an existing <details class="ip-depth"> element for direct hydration in tests/embeds.
export function mountDepth(entryOrDetails, load, options = {}) {
  const isExistingDetails = Boolean(
    entryOrDetails &&
    typeof entryOrDetails === 'object' &&
    typeof entryOrDetails.querySelector === 'function',
  );
  const entry = isExistingDetails
    ? { id: options.experienceId ?? entryOrDetails.dataset?.depth ?? '00', title: options.title ?? `Experience ${options.experienceId ?? entryOrDetails.dataset?.depth ?? '00'}` }
    : entryOrDetails;
  const details = isExistingDetails ? entryOrDetails : el('details', 'ip-depth');
  if (!isExistingDetails) details.dataset.depth = entry.id;
  let summaryEl = details.querySelector?.('summary');
  if (!summaryEl) {
    summaryEl = el('summary', '', 'Explore scenario');
    details.append(summaryEl);
  }
  let body = details.querySelector?.('.ip-depth-body');
  if (!body) {
    body = el('div', 'ip-depth-body');
    details.append(body);
  }
  let state = 'idle';
  let rows;
  let pick = {};
  let selected;
  let showScenario = true;

  const failed = () => {
    state = 'idle';
    const retry = el('button', 'chip', 'Retry');
    retry.type = 'button';
    retry.onclick = start;
    body.replaceChildren(el('p', 'ip-hold', 'The expanded synthetic snapshot could not be read from Fabric. No other data is shown. Check your Fabric sign-in and model access, then retry.'), retry);
    body.firstChild.setAttribute('role', 'alert');
  };

  async function start() {
    if (state === 'loading') return;
    state = 'loading';
    const wait = el('p', 'ip-sub', 'Reading the expanded synthetic snapshot…');
    wait.setAttribute('role', 'status');
    body.replaceChildren(wait);
    try {
      rows = validateDecisionRows(await load());
    } catch {
      if (details.isConnected) failed();
      return;
    }
    state = 'ready';
    draw();
  }

  function draw() {
    const view = resolveView(rows, pick);
    pick = { metric: view.metric.key, period: view.period, segment: view.segment };
    if (!view.group.some(row => row.ordinal === selected)) selected = view.group[0].ordinal;
    const unit = view.metric.unit;
    const totalPeriods = unique(rows.map(r => r.period)).length;
    summaryEl.textContent = `Explore scenario · ${view.metrics.length} metrics · ${totalPeriods} periods · ${rows.length} records`;
    const controls = el('div', 'dp-ctls');
    controls.append(
      field('Metric', view.metrics.map(m => ({ key: m.key, label: m.label })), view.metric.key, key => { pick = { metric: key }; selected = undefined; draw(); focusAfter('Metric'); }),
      field('Period', view.periods, view.period, period => { pick = { ...pick, period, segment: undefined }; selected = undefined; draw(); focusAfter('Period'); }),
      field('Segment', view.segments, view.segment, segment => { pick = { ...pick, segment }; selected = undefined; draw(); focusAfter('Segment'); }),
    );
    const toggle = el('label', 'dp-toggle');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = showScenario;
    box.onchange = () => { showScenario = box.checked; draw(); body.querySelector('.dp-toggle input').focus(); };
    toggle.append(box, el('span', '', 'Show scenario'));
    const reset = el('button', 'chip', 'Reset');
    reset.type = 'button';
    reset.onclick = () => { pick = {}; selected = undefined; showScenario = true; draw(); body.querySelector('.dp-ctls select').focus(); };
    const exportBtn = el('button', 'btn-ghost dp-export-btn', 'Export CSV');
    exportBtn.type = 'button';
    exportBtn.setAttribute('data-export-csv', 'decision');
    exportBtn.onclick = () => {
      const headers = ['Ordinal', 'Period', 'Segment', 'Entity', 'Metric', 'Unit', 'Baseline', ...(showScenario ? ['Scenario', 'Gap'] : []), 'Evidence', 'SourceKey'];
      const csvRows = view.group.map(r => {
        const shown = formatComparison(r);
        return [
          r.ordinal, r.period, r.segment, r.entity, r.metric, r.unit,
          r.baseline === null ? 'Unknown' : r.baseline,
          ...(showScenario ? [r.scenario === null ? 'Unknown' : r.scenario, shown.gap] : []),
          r.evidence, r.sourcekey,
        ];
      });
      const csv = serializeSafeCsv(headers, csvRows);
      downloadSafeCsv(`fabric-demo-${entry.id}-decision-${view.period}.csv`, csv);
      exportBtn.textContent = 'Exported CSV ✓';
    };
    controls.append(toggle, reset, exportBtn);

    const lead = el('p', 'dp-lead');
    lead.append(el('strong', '', `${friendly(view.metric.metric)} · ${view.period} · ${unit}`), el('small', '', `${view.segment} · Expanded synthetic snapshot · ${rows.length} records · Not live`));

    // One zero axis for the whole group; unknown values draw no mark.
    const known = view.group.flatMap(row => [row.baseline, showScenario ? row.scenario : null]).filter(n => n !== null);
    const low = Math.min(0, ...known), span = (Math.max(0, ...known) - low) || 1;
    const list = el('ol', 'dp-list');
    list.setAttribute('aria-label', `${friendly(view.metric.metric)} by entity, ranked by gap`);
    const evidence = el('section', 'dp-evidence');
    evidence.setAttribute('aria-live', 'polite');
    evidence.setAttribute('aria-label', 'Selected record');
    const makeDepthEl = (tag, attrs = {}, text = '') => {
      const node = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
      if (text) node.textContent = text;
      return node;
    };
    const paintEvidence = () => {
      const row = view.group.find(candidate => candidate.ordinal === selected);
      const facts = el('dl');
      const add = (term, text) => facts.append(el('dt', '', term), el('dd', '', text));
      add('Entity', row.entity);
      const shown = formatComparison(row);
      add('Baseline', shown.baseline);
      if (showScenario) { add('Scenario', shown.scenario); add('Gap', shown.gap); }
      add('Evidence', row.evidence);
      add('Source key', row.sourcekey);
      const actions = createSpatialActions(makeDepthEl, () => ({
        id: entry.id,
        title: `${entry.title} · Scenario (${friendly(view.metric.metric)})`,
        nodeLabel: `${row.entity} (${view.period} · ${view.segment})`,
        path: `${entry.id} Measures → Decision [${row.sourcekey}]`,
        delta: showScenario
          ? `Baseline ${shown.baseline} → Scenario ${shown.scenario} (Gap ${shown.gap})`
          : `Baseline ${shown.baseline} (scenario hidden)`,
        guardrail: 'Expanded synthetic snapshot (Decision table); read-only projection, not live.',
        question: `In ${entry.title} for ${view.period} (${view.segment}), inspect ${row.entity} [${row.sourcekey}] on ${friendly(view.metric.metric)} (Baseline ${shown.baseline}${showScenario ? `, Scenario ${shown.scenario}, Gap ${shown.gap}` : ''}) and explain the underlying drivers in the semantic model.`,
      }));
      evidence.replaceChildren(el('h3', '', row.entity), facts, actions.el);
      for (const button of list.querySelectorAll('button')) button.setAttribute('aria-pressed', String(Number(button.dataset.ordinal) === selected));
    };
    for (const row of view.group) {
      const item = el('li');
      const button = el('button', 'dp-row');
      button.type = 'button';
      button.dataset.ordinal = row.ordinal;
      const track = svgTrack(row, showScenario, low, span);
      const shown = formatComparison(row);
      const numbers = `Baseline ${shown.baseline}${showScenario ? ` · Scenario ${shown.scenario} · Gap ${shown.gap}` : ''}`;
      button.append(el('span', 'dp-name', row.entity), track, el('span', 'dp-num', numbers));
      button.onclick = () => { selected = row.ordinal; paintEvidence(); };
      button.onkeydown = event => {
        const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!move) return;
        event.preventDefault();
        item[move > 0 ? 'nextElementSibling' : 'previousElementSibling']?.firstChild.focus();
      };
      item.append(button);
      list.append(item);
    }
    paintEvidence();
    const key = el('p', 'ip-sub', showScenario ? 'Dashed outline: baseline. Solid bar: scenario. Zero axis is shared.' : 'Dashed outline: baseline. Zero axis is shared.');
    const mainGrid = el('div', 'dp-main');
    mainGrid.append(list, evidence);

    const queryBox = el('details', 'ip-query-inspector');
    queryBox.setAttribute('data-query-inspector', 'decision');
    queryBox.append(el('summary', '', 'Inspect Direct Lake DAX query'));
    const safeMetric = view.metric.metric.replaceAll('"', '""');
    const safePeriod = view.period.replaceAll('"', '""');
    const safeSegment = view.segment.replaceAll('"', '""');
    const daxText = [
      `-- ${entry.id} Measures · Direct Lake Decision projection (read-only)`,
      DECISION_QUERY,
      ``,
      `-- Filtered slice (${view.period} · ${view.segment} · ${view.metric.unit})`,
      `EVALUATE`,
      `CALCULATETABLE(`,
      `  'Decision',`,
      `  'Decision'[Metric] = "${safeMetric}",`,
      `  'Decision'[Period] = "${safePeriod}",`,
      `  'Decision'[Segment] = "${safeSegment}"`,
      `)`,
      `ORDER BY ABS('Decision'[Scenario] - 'Decision'[Baseline]) DESC, 'Decision'[Ordinal] ASC`,
    ].join('\n');
    const pre = el('pre', 'ip-query-pre', daxText);
    const copyQueryBtn = el('button', 'btn-ghost ip-query-copy', 'Copy DAX');
    copyQueryBtn.type = 'button';
    copyQueryBtn.onclick = () => {
      globalThis.navigator?.clipboard?.writeText?.(daxText)?.catch?.(() => {});
      copyQueryBtn.textContent = 'Copied DAX ✓';
    };
    queryBox.append(pre, copyQueryBtn);

    body.replaceChildren(lead, controls, key, mainGrid, queryBox);
  }

  // The selects are rebuilt with the view, so focus returns to the one that was used.
  const focusAfter = label => {
    for (const wrap of body.querySelectorAll('.dp-field')) if (wrap.firstChild.textContent === label) wrap.lastChild.focus();
  };

  details.addEventListener('toggle', () => { if (details.open && state === 'idle') start(); });
  return details;
}
