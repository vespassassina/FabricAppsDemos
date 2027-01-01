// Mounts one industry page. The controls stay in place while the finding, visual and evidence are redrawn,
// so keyboard focus survives a change. Data comes from the model passed in; nothing is substituted here.
import { esc } from './insights.mjs';
import { isReportFolioSurface } from './catalogue.mjs';
import { formatFolioKpiValue } from './twin-stage.mjs';
import { getWorkflowDossier } from './workflow-workbench.mjs';
import { controlsFor, pages } from './industry-pages.mjs';
import { table } from './industry-visuals.mjs';
import {
  DECISION_QUERY,
  downloadSafeCsv,
  formatComparison,
  mountDepth,
  resolveView,
  serializeSafeCsv,
  validateDecisionRows,
} from './depth-view.mjs';
import { applySvgScaleFloor, bindEvent, createSpatialActions } from './cad3d.mjs';
import { pageNames, renderExperienceHero } from './shell.mjs';
import { parseScenarioQuery } from './url-state.mjs';

export { downloadSafeCsv, serializeSafeCsv };

const FINDING_LEAD_SPLIT_RE = /^([\s\S]{23,}?[.!?])(\s+)(?=[A-Z0-9\u20ac\u00a3$])([\s\S]+)$/;

// D99.3 two-tier editorial takeaway formatter: splits multi-sentence prose into a serif lead + sans supporting detail.
export function renderFinding(el, text, prefix = 'ip-finding') {
  if (!el || typeof el.replaceChildren !== 'function') return el;
  const raw = String(text ?? '');
  const doc = el.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  const mk = (tag, cls, body) => {
    if (doc && typeof doc.createElement === 'function') {
      const node = doc.createElement(tag);
      node.className = cls;
      node.textContent = body;
      return node;
    }
    return makeDomEl(tag, { class: cls }, body);
  };
  const match = FINDING_LEAD_SPLIT_RE.exec(raw);
  if (match) {
    el.replaceChildren(
      mk('strong', `${prefix}-lead`, match[1]),
      match[2],
      mk('span', `${prefix}-sub`, match[3]),
    );
  } else {
    el.replaceChildren(mk('strong', `${prefix}-lead`, raw));
  }
  return el;
}

const BRIEFING_GUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const cleanMdText = val => String(val ?? '')
  .replace(/\u2014/g, '-')
  .replace(BRIEFING_GUID_RE, '<redacted-id>')
  .replace(/[\r\n|]+/g, ' ')
  .trim();

// D80c pure executive briefing serializer: UTF-8 Markdown with provenance, KPIs, and Unknown-safe Decision rows.
export function serializeBriefingMarkdown({
  entry,
  surface = 'Executive Board',
  period = '',
  source = 'Synthetic snapshot',
  kpis = [],
  findings = [],
  decisionRows = [],
  guardrails = [],
} = {}) {
  const id = cleanMdText(entry?.id ?? '00');
  const title = cleanMdText(entry?.title ?? 'Fabric Experience');
  const lines = [
    `# ${id} ${title} - ${cleanMdText(surface)}`,
    '',
    `- **Experience ID:** ${id}`,
    `- **Industry & Persona:** ${cleanMdText(entry?.industry ?? 'Enterprise')} · ${cleanMdText(entry?.persona ?? 'Decision Owner')}`,
    `- **Period / Slice:** ${cleanMdText(period || 'Current snapshot')}`,
    `- **Provenance:** ${cleanMdText(source)}`,
    '- **Data Classification:** Synthetic data in Microsoft Fabric · Read-only executive briefing',
  ];

  if (Array.isArray(kpis) && kpis.length) {
    lines.push('', '## Summary KPIs', '', '| KPI | Value | Detail |', '| --- | --- | --- |');
    for (const kpi of kpis) {
      lines.push(`| ${cleanMdText(kpi.label)} | ${cleanMdText(kpi.value)} | ${cleanMdText(kpi.detail ?? '')} |`);
    }
  }

  if (Array.isArray(findings) && findings.length) {
    lines.push('', '## Key Analytical Findings', '');
    for (const f of findings) {
      if (f) lines.push(`- ${cleanMdText(f)}`);
    }
  }

  if (Array.isArray(decisionRows) && decisionRows.length) {
    lines.push(
      '',
      '## Ranked Scenario Variances',
      '',
      '| Period | Segment | Entity | Metric | Baseline | Scenario | Gap | Evidence |',
      '| --- | --- | --- | --- | --- | --- | --- | --- |',
    );
    for (const row of decisionRows.slice(0, 16)) {
      const cmp = formatComparison(row);
      lines.push(
        `| ${cleanMdText(row.period)} | ${cleanMdText(row.segment)} | ${cleanMdText(row.entity)} | ${cleanMdText(row.metric)} | ${cleanMdText(cmp.baseline)} | ${cleanMdText(cmp.scenario)} | ${cleanMdText(cmp.gap)} | ${cleanMdText(row.evidence)} |`,
      );
    }
  }

  const rules = Array.isArray(guardrails) && guardrails.length
    ? guardrails
    : [
      'Unknown, silent sensor, unverified, and <5 suppressed cells stay explicit and are never coerced to 0.',
      'Zero tenant identifiers, credentials, or operational writebacks are included in this briefing.',
    ];
  lines.push('', '## Governance & Provenance Guardrails', '');
  for (const r of rules) lines.push(`- ${cleanMdText(r)}`);
  lines.push('');
  return lines.join('\n');
}

export function downloadBriefingMarkdown(filename, markdown) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') {
    return false;
  }
  const safeName = String(filename ?? 'executive-briefing.md').replace(/[^A-Za-z0-9._-]+/g, '-');
  const blob = new Blob([String(markdown ?? '')], { type: 'text/markdown;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = safeName.endsWith('.md') ? safeName : `${safeName}.md`;
  a.rel = 'noopener';
  document.body?.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL?.(href), 0);
  return true;
}

function makeDomEl(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

const MISSING_CELL = /^(?:(?:unknown|withheld|suppressed|silent|missing|unestimated|blank|n\/a|none)\b|(?:···|—|–|-|\?)$|< ?5\b)/i;

// Unknown, suppressed (<5) and withheld cells stay distinct from 0 and always sort after known values.
export function parseEvidenceCell(rawValue) {
  const raw = typeof rawValue === 'object' && rawValue !== null && 'text' in rawValue
    ? String(rawValue.text ?? '')
    : String(rawValue ?? '');
  const text = raw.trim();
  if (!text || MISSING_CELL.test(text) || /\b(?:suppressed|withheld|no estimate|unknown)\b/i.test(text)) {
    return { missing: true, num: null, text };
  }
  if (/^\d{4}-\d{2}(?:-\d{2})?$/.test(text) || /^\d{2}:\d{2}(?::\d{2})?$/.test(text)) {
    return { missing: false, num: null, text };
  }
  const norm = text.replace(/\u2212/g, '-').replace(/,/g, '');
  const numMatch = /^([+-]?)\s*[€$£]?\s*(\d+(?:\.\d+)?)\s*(k|m|b|%|bps|bp|kw|mw|mwh|d|h|min|s|t|kg|pcs|units)?$/i.exec(norm);
  if (numMatch) {
    const sign = numMatch[1] === '-' ? -1 : 1;
    let val = Number(numMatch[2]) * sign;
    const unit = (numMatch[3] ?? '').toLowerCase();
    if (unit === 'k') val *= 1e3;
    else if (unit === 'm' && /[€$£]/.test(norm)) val *= 1e6;
    else if (unit === 'b' && /[€$£]/.test(norm)) val *= 1e9;
    if (Number.isFinite(val)) return { missing: false, num: val, text };
  }
  return { missing: false, num: null, text };
}

export function compareEvidenceRows(rowA, rowB, colIndex, direction = 'asc') {
  const a = parseEvidenceCell(rowA[colIndex]);
  const b = parseEvidenceCell(rowB[colIndex]);
  if (a.missing && b.missing) return a.text.localeCompare(b.text, 'en', { numeric: true, sensitivity: 'base' });
  if (a.missing) return 1;
  if (b.missing) return -1;
  const mult = direction === 'desc' ? -1 : 1;
  if (a.num !== null && b.num !== null && a.num !== b.num) {
    return (a.num < b.num ? -1 : 1) * mult;
  }
  return a.text.localeCompare(b.text, 'en', { numeric: true, sensitivity: 'base' }) * mult;
}

function cellLabel(v) {
  return typeof v === 'object' && v !== null && 'text' in v ? String(v.text ?? '') : String(v ?? '');
}

function buildGroundedQuery(entry, view, specName, stateLabels = []) {
  const scopeNote = stateLabels.filter(Boolean).join(' · ') || specName;
  if (entry.id === '05') {
    return [
      `-- 05 ${entry.title} · Fabric SQL Database (${view}: ${scopeNote})`,
      `SELECT TOP (25)`,
      `  corridor_id,`,
      `  leg_id,`,
      `  transport_mode,`,
      `  dwell_hours,`,
      `  COALESCE(CAST(eta_variance_hours AS VARCHAR(32)), 'Unestimated') AS eta_variance,`,
      `  snapshot_utc`,
      `FROM dbo.corridor_dwell_fact`,
      `ORDER BY dwell_hours DESC, leg_id ASC;`,
    ].join('\n');
  }
  if (entry.id === '01') {
    return [
      `-- 01 ${entry.title} · Direct Lake semantic model (${view}: ${scopeNote})`,
      `EVALUATE`,
      `SUMMARIZECOLUMNS(`,
      `  'CloseStep'[Period],`,
      `  'CloseStep'[Region],`,
      `  'CloseStep'[StepFamily],`,
      `  "ActualEUR", [Close Actual EUR],`,
      `  "PlanEUR", [Close Plan EUR],`,
      `  "GapEUR", [Close Variance EUR]`,
      `)`,
      `ORDER BY ABS([Close Variance EUR]) DESC`,
    ].join('\n');
  }
  const tableRef = view === 'board'
    ? 'Decision'
    : view === 'report' && entry.id !== '02'
      ? 'History'
      : entry.id === '02'
        ? 'Workforce'
        : 'Snapshot';
  return [
    `-- ${entry.id} ${entry.title} · Direct Lake (${entry.id} Measures → '${tableRef}' · ${scopeNote})`,
    view === 'board'
      ? DECISION_QUERY
      : `EVALUATE\nTOPN(25, '${tableRef}')`,
  ].join('\n');
}

function createQueryInspector(entry, view, specName, stateLabels = [], tag = 'workbench') {
  const dialect = entry.id === '05' ? 'T-SQL' : 'DAX';
  const details = makeDomEl('details', { class: 'ip-query-inspector', 'data-query-inspector': tag });
  details.append(makeDomEl('summary', {}, `Inspect grounded ${dialect} query`));
  const queryText = buildGroundedQuery(entry, view, specName, stateLabels);
  const pre = makeDomEl('pre', { class: 'ip-query-pre' }, queryText);
  const copyBtn = makeDomEl('button', { type: 'button', class: 'btn-ghost ip-query-copy' }, `Copy ${dialect}`);
  bindEvent(copyBtn, 'click', () => {
    globalThis.navigator?.clipboard?.writeText?.(queryText)?.catch?.(() => {});
    copyBtn.textContent = `Copied ${dialect} ✓`;
  });
  details.append(pre, copyBtn);
  return details;
}

function enhanceWorkbench(out, { entry, view, spec, state, model, result }) {
  if (typeof document === 'undefined' || typeof document.createElementNS !== 'function') return;
  if (typeof out?.querySelector !== 'function') return;
  const scroll = out.querySelector('.ip-scroll');
  const tbl = scroll?.querySelector('table');
  const tbody = tbl?.querySelector('tbody');
  const headCells = [...(tbl?.querySelectorAll('thead th') ?? [])];
  const bodyTrs = [...(tbody?.querySelectorAll('tr') ?? [])];
  if (!tbl || !tbody || !headCells.length) return;

  // Add native Power BI Report deep link in the finding bar when configured on connected apps.
  const finding = out.querySelector('.ip-finding');
  if (finding && typeof model.reportUrl === 'string' && /^https:\/\//.test(model.reportUrl)) {
    const pbi = makeDomEl('a', {
      href: model.reportUrl,
      class: 'chip ip-pbi-link',
      'data-pbi-report': entry.id,
      target: (() => { try { return globalThis.window && globalThis.window.top !== globalThis.window ? '_top' : '_blank'; } catch { return '_top'; } })(),
      rel: 'noopener noreferrer',
    }, 'Open Power BI Report ↗');
    finding.append(pbi);
  }

  const isBusinessFolio = isReportFolioSurface(entry.id, view);

  // Wrap the scroll region inside a dedicated right-hand workbench column on spatial pages,
  // or keep .ip-scroll + Export CSV directly in single-column .ip-out with secondary tools in a closed drawer on business folios.
  const bar = makeDomEl('div', { class: 'ip-evidence-bar', role: 'region', 'aria-label': 'Evidence table tools' });
  const filterInput = makeDomEl('input', {
    type: 'search',
    class: 'ip-filter',
    'data-evidence-filter': 'true',
    placeholder: 'Filter evidence rows…',
    'aria-label': 'Filter evidence rows',
    maxlength: '120',
  });
  const countBadge = makeDomEl('span', { class: 'ip-row-count', role: 'status' }, `${bodyTrs.length} ${bodyTrs.length === 1 ? 'row' : 'rows'}`);
  const clearFilterBtn = makeDomEl('button', { type: 'button', class: 'chip ip-filter-clear' }, 'Clear');
  clearFilterBtn.hidden = true;
  const exportCsvBtn = makeDomEl('button', {
    type: 'button',
    class: 'btn-ghost ip-export-btn',
    'data-export-csv': 'workbench',
  }, 'Export CSV');
  if (isBusinessFolio) {
    bar.append(filterInput, countBadge, clearFilterBtn);
  } else {
    bar.append(filterInput, countBadge, clearFilterBtn, exportCsvBtn);
  }

  const numericCols = new Set();
  headCells.forEach((th, colIdx) => {
    if (colIdx === 0) return;
    const vals = result.rows.map(r => r?.[colIdx]);
    const hasNum = vals.some(v => parseEvidenceCell(v).num !== null);
    const hasLongProse = vals.some(v => parseEvidenceCell(v).num === null && cellLabel(v).length > 26);
    if (hasNum && !hasLongProse) {
      numericCols.add(colIdx);
      th.setAttribute('data-num', 'true');
    }
  });

  // Pair each original row index with its DOM <tr> so sorting & filtering never mutate model data.
  const entries = bodyTrs.map((tr, idx) => {
    const rawRow = result.rows[idx] ?? [];
    const cells = [...(tr.querySelectorAll?.('th, td') ?? [])];
    cells.forEach((cell, colIdx) => {
      if (colIdx > 0 && cell.tagName === 'TD' && (numericCols.has(colIdx) || parseEvidenceCell(rawRow[colIdx]).num !== null)) {
        cell.setAttribute('data-num', 'true');
      }
    });
    return {
      idx,
      tr,
      raw: rawRow,
      searchText: rawRow.map(cellLabel).join(' ').toLowerCase(),
    };
  });

  let selectedIdx = 0;
  let sortCol = -1;
  let sortDir = 'none';

  const inspector = makeDomEl('section', {
    class: 'ip-inspector',
    'data-record-inspector': 'true',
    'aria-label': 'Selected evidence record',
    'aria-live': 'polite',
  });
  const inspHead = makeDomEl('div', { class: 'ip-insp-head' });
  const inspTitle = makeDomEl('h3', { class: 'ip-insp-title' }, '');
  const inspMeta = makeDomEl('small', { class: 'ip-insp-meta' }, `${model.source} · ${result.period}`);
  inspHead.append(inspTitle, inspMeta);
  const inspDl = makeDomEl('dl', { class: 'ip-insp-dl' });

  const spatialActions = createSpatialActions(makeDomEl, () => {
    const active = entries.find(e => e.idx === selectedIdx) ?? entries[0];
    if (!active) {
      return {
        id: entry.id,
        title: `${entry.title} · ${spec.name}`,
        nodeLabel: state.join(' · ') || spec.name,
        path: `${model.source} · ${result.period}`,
        delta: result.finding,
        guardrail: 'Read-only synthetic Fabric evidence; unknown and suppressed cells remain distinct from zero.',
      };
    }
    const pairs = result.head.map((h, i) => `${h}: ${cellLabel(active.raw[i])}`);
    const primary = cellLabel(active.raw[0]) || `Row ${active.idx + 1}`;
    return {
      id: entry.id,
      title: `${entry.title} · ${spec.name} (${view === 'report' ? 'Report' : 'Detail'})`,
      nodeLabel: `${primary} (${state.join(' · ') || result.period})`,
      path: `${model.source} → ${spec.name} [${result.period}]`,
      delta: pairs.slice(1).join(' · ') || result.finding,
      guardrail: entry.id === '02'
        ? 'Aggregate-only HR disclosure; cohorts < 5 remain suppressed and non-reconstructible.'
        : 'Read-only synthetic Fabric model read; zero operational writeback.',
      question: `In ${entry.title} (${spec.name}, ${result.period}), examine "${primary}" (${pairs.join(', ')}) and explain its variance drivers and data completeness in ${model.source}.`,
    };
  });

  inspector.append(inspHead, inspDl, spatialActions.el);

  function renderInspector() {
    const active = entries.find(e => e.idx === selectedIdx && !e.tr.hidden)
      ?? entries.find(e => !e.tr.hidden)
      ?? entries[0];
    if (active) selectedIdx = active.idx;
    for (const item of entries) {
      const isSel = Boolean(active && item.idx === active.idx);
      item.tr.setAttribute('aria-selected', String(isSel));
      item.tr.classList?.toggle?.('is-selected', isSel);
    }
    inspDl.replaceChildren();
    if (!active) {
      inspTitle.textContent = 'No matching evidence rows';
      return;
    }
    inspTitle.textContent = cellLabel(active.raw[0]) || `Record ${active.idx + 1}`;
    result.head.forEach((h, i) => {
      inspDl.append(
        makeDomEl('dt', {}, h),
        makeDomEl('dd', {}, cellLabel(active.raw[i]) || '—'),
      );
    });
    spatialActions.refresh();
  }

  for (const item of entries) {
    item.tr.setAttribute('tabindex', '0');
    bindEvent(item.tr, 'click', ev => {
      if (ev.target?.closest?.('button[data-drill-control]')) return;
      selectedIdx = item.idx;
      renderInspector();
    });
    bindEvent(item.tr, 'keydown', ev => {
      if (ev.target?.closest?.('button[data-drill-control]')) return;
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault?.();
        selectedIdx = item.idx;
        renderInspector();
      } else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        const visible = entries.filter(e => !e.tr.hidden);
        const pos = visible.findIndex(e => e.idx === item.idx);
        const next = visible[pos + (ev.key === 'ArrowDown' ? 1 : -1)];
        if (next) {
          ev.preventDefault?.();
          selectedIdx = next.idx;
          renderInspector();
          next.tr.focus?.();
        }
      }
    });
  }

  headCells.forEach((th, colIdx) => {
    const label = th.textContent.trim();
    th.setAttribute('aria-sort', 'none');
    th.textContent = '';
    const sortBtn = makeDomEl('button', {
      type: 'button',
      class: 'ip-sort-btn',
      'data-sort-col': String(colIdx),
      'aria-label': `Sort by ${label}`,
    });
    const textSpan = makeDomEl('span', {}, label);
    const arrowSpan = makeDomEl('i', { class: 'ip-sort-glyph', 'aria-hidden': 'true' }, '↕');
    sortBtn.append(textSpan, arrowSpan);
    th.append(sortBtn);

    bindEvent(sortBtn, 'click', ev => {
      ev.stopPropagation?.();
      if (sortCol !== colIdx) {
        sortCol = colIdx;
        sortDir = 'ascending';
      } else if (sortDir === 'ascending') {
        sortDir = 'descending';
      } else {
        sortCol = -1;
        sortDir = 'none';
      }
      headCells.forEach((cell, idx) => {
        const mode = idx === sortCol ? sortDir : 'none';
        cell.setAttribute('aria-sort', mode);
        const glyph = cell.querySelector('.ip-sort-glyph');
        if (glyph) glyph.textContent = mode === 'ascending' ? '↑' : mode === 'descending' ? '↓' : '↕';
      });
      const ordered = [...entries];
      if (sortCol >= 0 && sortDir !== 'none') {
        ordered.sort((a, b) => compareEvidenceRows(a.raw, b.raw, sortCol, sortDir === 'descending' ? 'desc' : 'asc') || (a.idx - b.idx));
      } else {
        ordered.sort((a, b) => a.idx - b.idx);
      }
      tbody.replaceChildren(...ordered.map(e => e.tr));
    });
  });

  function applyFilter() {
    const q = String(filterInput.value ?? '').trim().toLowerCase();
    clearFilterBtn.hidden = !q;
    let shown = 0;
    for (const item of entries) {
      const match = !q || item.searchText.includes(q);
      item.tr.hidden = !match;
      if (match) shown++;
    }
    countBadge.textContent = q
      ? `${shown} of ${entries.length} rows`
      : `${entries.length} ${entries.length === 1 ? 'row' : 'rows'}`;
    renderInspector();
  }

  bindEvent(filterInput, 'input', applyFilter);
  bindEvent(clearFilterBtn, 'click', () => {
    filterInput.value = '';
    applyFilter();
    filterInput.focus?.();
  });

  bindEvent(exportCsvBtn, 'click', () => {
    const visible = entries.filter(e => !e.tr.hidden);
    const csv = serializeSafeCsv(
      (result.head ?? []).map(cellLabel),
      visible.map(e => e.raw.map(cellLabel)),
    );
    downloadSafeCsv(`fabric-demo-${entry.id}-${view}.csv`, csv);
    exportCsvBtn.textContent = 'Exported CSV ✓';
  });

  const queryInspector = createQueryInspector(entry, view, spec.name, state, 'workbench');

  if (isBusinessFolio) {
    const exportRow = makeDomEl('div', { class: 'ip-export-row' });
    exportRow.append(exportCsvBtn);
    const drawer = makeDomEl('details', { class: 'ip-workbench-drawer' });
    const drawerBench = makeDomEl('div', { class: 'ip-workbench' });
    drawerBench.append(bar, inspector, queryInspector);
    drawer.append(
      makeDomEl('summary', { class: 'ip-workbench-summary' }, 'Evidence tools'),
      drawerBench,
    );
    if (typeof scroll.after === 'function') scroll.after(exportRow, drawer);
    else out.append(exportRow, drawer);
  } else {
    const workbench = makeDomEl('div', { class: 'ip-workbench' });
    if (typeof scroll.after === 'function') scroll.after(workbench);
    else out.append(workbench);
    workbench.append(bar, scroll, inspector, queryInspector);
  }
  renderInspector();
}

export async function mountIndustry(host, entry, view, model, options = {}) {
  model = await model;
  const spec = pages[entry.id][view];
  const controls = controlsFor(entry.id, view, model);
  // The last option is the default: periods end on the latest one.
  const state = controls.map(control => control.options.at(-1));
  // Deep link: validated against this page's own options; dropped parameters are counted, never echoed.
  const defaultState = Object.fromEntries(state.map((value, i) => [`c${i}`, value]));
  const scenarioSchema = { surface: view, controls };
  if (typeof options.rawQuery === 'string') {
    const parsed = parseScenarioQuery(options.rawQuery, scenarioSchema);
    for (const [key, value] of Object.entries(parsed.params)) state[Number(key.slice(1))] = value;
    options.onIgnoredParams?.(parsed.ignoredCount);
  }
  // Reset exists only where its controls do (the local ledger); connected pages keep their original chips.
  const resetIndices = model.ledger && spec.reset?.every(i => controls[i]) ? spec.reset : null;
  const root = document.createElement('section');
  root.dataset.industryPage = view;
  root.className = 'industry';
  root.innerHTML = `<header class="exp-hero-wrap">${renderExperienceHero(entry, view, { reportLabel: pageNames[entry.id]?.[0] ?? 'Report', detailLabel: pageNames[entry.id]?.[1] ?? 'Detail', includeSurfaces: false, stepperHtml: options.stepperHtml ?? '' })}
    <p class="ip-view">${esc(spec.name)} · <small>${view === 'report' ? 'Report' : 'Detail'}</small></p></header>
    <h2 class="ip-ask">${esc(spec.ask)}</h2>
    <div class="ip-ctls">${controls.map((control, i) => `<div class="ip-ctl" role="group" aria-label="${esc(control.label)}">
      <span>${esc(control.label)}</span>${control.picker
    ? `<button type="button" class="chip" data-control="${i}" data-step="-1" aria-label="Earlier ${esc(control.label.toLowerCase())}">‹ Earlier</button>
      <select data-picker="${i}" aria-label="${esc(control.label)}">${control.options.map(option => `<option value="${esc(option)}">${esc(option)}</option>`).join('')}</select>
      <button type="button" class="chip" data-control="${i}" data-step="1" aria-label="Later ${esc(control.label.toLowerCase())}">Later ›</button>`
    : control.options.map(option =>
      `<button type="button" class="chip" data-control="${i}" data-option="${esc(option)}"></button>`)      .join('')}</div>`).join('')}${resetIndices
    ? '<button type="button" class="chip" data-reset>Reset view</button>' : ''}</div>
    <div class="ip-out"></div>`;
  for (const button of root.querySelectorAll('button[data-option]')) {
    button.textContent = button.dataset.option;
  }
  const out = root.querySelector('.ip-out');
  // Connected Reports only: the expanded snapshot loads when the disclosure is opened.
  if (view === 'report' && typeof model.depth === 'function') root.querySelector('.ip-ask').after(mountDepth(entry, model.depth));
  let latest = 0;
  let firstPaint = true;
  const paint = async () => {
    const mine = ++latest;
    // Every repaint after the first follows a control change, so it rewrites the shareable link.
    if (!firstPaint) options.onScenarioChange?.(Object.fromEntries(state.map((value, i) => [`c${i}`, value])), defaultState, scenarioSchema);
    firstPaint = false;
    for (const button of root.querySelectorAll('button[data-option]')) {
      button.setAttribute('aria-pressed', String(state[button.dataset.control] === button.dataset.option));
    }
    for (const select of root.querySelectorAll('select[data-picker]')) {
      const options = controls[select.dataset.picker].options, at = options.indexOf(state[select.dataset.picker]);
      select.value = state[select.dataset.picker];
      root.querySelector(`[data-control="${select.dataset.picker}"][data-step="-1"]`).disabled = at <= 0;
      root.querySelector(`[data-control="${select.dataset.picker}"][data-step="1"]`).disabled = at >= options.length - 1;
    }
    let result;
    try {
      result = await spec.run(model, state);
    } catch {
      if (mine === latest) {
        out.innerHTML = `<p class="ip-hold" role="alert">This view could not be read from ${entry.id === '05' ? 'Fabric SQL' : 'the model'}. Check your Fabric sign-in and ${entry.id === '05' ? 'SQL' : 'model'} access, then choose it again.</p>`;
      }
      return;
    }
    if (mine !== latest) return;
    const exhibitKicker = `EXHIBIT 1 · ${String(spec.name ?? view).toUpperCase()}`;
    out.innerHTML = `<div class="ip-exhibit-head">
      <span class="ip-exhibit-kicker">${esc(exhibitKicker)}</span>
      <p class="ip-finding" role="status">${esc(result.finding)}</p>
    </div>
      <figure class="ip-fig">${result.svg}</figure>
      <div class="ip-scroll" role="region" tabindex="0" aria-label="Evidence table">${table(`${spec.name} · ${state.join(' · ')}`, result.head, result.rows)}</div>
      <footer class="ip-exhibit-foot">Source: ${esc(model.source)} · ${esc(result.period)}</footer>`;
    renderFinding(out.querySelector?.('.ip-finding'), result.finding, 'ip-finding');
    enhanceWorkbench(out, { entry, view, spec, state, model, result });
    applySvgScaleFloor(out);
  };
  await paint();
  // Controls persist across repaints. A drilled row is replaced with the table, so focus moves to its control.
  const focusOption = (index, option) => [...root.querySelectorAll(`button[data-control="${index}"]`)].find(b => b.dataset.option === option)?.focus();
  root.onclick = event => {
    const reset = event.target.closest('button[data-reset]');
    const drill = event.target.closest('button[data-drill-control]');
    const button = event.target.closest('button[data-control]');
    if (reset) {
      for (const i of resetIndices) state[i] = controls[i].options.at(-1);
      paint();
    } else if (drill) {
      state[drill.dataset.drillControl] = drill.dataset.drillOption;
      paint().then(() => focusOption(drill.dataset.drillControl, drill.dataset.drillOption));
    } else if (button?.dataset.step) {
      const i = button.dataset.control, options = controls[i].options;
      state[i] = options[Math.min(options.length - 1, Math.max(0, options.indexOf(state[i]) + Number(button.dataset.step)))];
      paint().then(() => { if (button.disabled) root.querySelector(`select[data-picker="${i}"]`).focus(); });
    } else if (button) {
      state[button.dataset.control] = button.dataset.option;
      paint();
    }
  };
  root.onchange = event => {
    const select = event.target.closest('select[data-picker]');
    if (!select) return;
    state[select.dataset.picker] = select.value;
    paint();
  };
  host.replaceChildren(root);
  applySvgScaleFloor(root);
}

// Executive Board surface: unifies Report + Detail SVGs, Decision variance ranker, and 3-page PBIR pack preview.
export async function mountBoard(host, entry, model, options = {}) {
  model = await model;
  const [reportName, detailName] = pageNames[entry.id] ?? ['Report', 'Detail'];
  const reportSpec = pages[entry.id].report;
  const detailSpec = pages[entry.id].detail;
  const reportControls = controlsFor(entry.id, 'report', model);
  const detailControls = controlsFor(entry.id, 'detail', model);
  const reportState = reportControls.map(c => c.options.at(-1));
  const detailState = detailControls.map(c => c.options.at(-1));

  const root = makeDomEl('section', { class: 'industry ip-board', 'data-industry-page': 'board' });
  const heroWrap = makeDomEl('header', { class: 'exp-hero-wrap' });
  heroWrap.innerHTML = `${renderExperienceHero(entry, 'board', {
    reportLabel: reportName,
    detailLabel: detailName,
    includeSurfaces: false,
    stepperHtml: options.stepperHtml ?? '',
  })}<p class="ip-view">Executive Board · <small>${esc(reportName)} · ${esc(detailName)}</small></p>`;
  root.append(heroWrap);

  let reportRes;
  let detailRes;
  let decisionRows = [];
  try {
    [reportRes, detailRes] = await Promise.all([
      reportSpec.run(model, reportState),
      detailSpec.run(model, detailState),
    ]);
    if (typeof model.depth === 'function') {
      const raw = await model.depth();
      if (Array.isArray(raw) && raw.length) decisionRows = validateDecisionRows(raw);
    }
  } catch {
    const hold = makeDomEl('p', { class: 'ip-hold', role: 'alert' },
      `Executive Board could not be read from ${entry.id === '05' ? 'Fabric SQL' : 'the model'}. Check your Fabric sign-in and ${entry.id === '05' ? 'SQL' : 'model'} access, then retry.`);
    root.append(hold);
    host.replaceChildren(root);
    return;
  }

  const metricSet = [...new Set(decisionRows.map(r => r.metric))];
  const periodSet = [...new Set(decisionRows.map(r => r.period))];
  const visualCount = entry.id === '01' ? 16 : 15;
  const kpiStrip = makeDomEl('div', { class: 'ip-board-kpis', role: 'region', 'aria-label': 'Board summary KPIs' });
  const dossier = getWorkflowDossier(entry.id);
  const focusEnt = dossier?.entities?.find(e => e.id === dossier.defaultEntity) ?? dossier?.entities?.[0];
  const leadDec = decisionRows[0];
  const preset0 = dossier?.decisions?.presets?.[0];
  const unknownCount = decisionRows.filter(r => r.baseline === null || r.scenario === null).length;
  // Executive cards stay in domain language; engineering terms are removed from any source text.
  const cleanBoardText = (s) => String(s ?? '')
    .replace(/Power BI PBIR|PBIR v4(\.0)?|PBIR Visuals|PBIR|Layout Canvas/gi, 'report pack')
    .replace(/Direct Lake/gi, 'Live workspace')
    .replace(/evidence rows/gi, 'tracked items')
    .replace(/Decision records/gi, 'scenarios');
  const isBusinessFolio = isReportFolioSurface(entry.id, 'board');
  const truncSub = (s, max = 64) => {
    const clean = cleanBoardText(s).replace(/\s+/g, ' ').trim();
    if (!clean) return 'Current snapshot';
    if (clean.length <= max) return clean;
    const cut = clean.slice(0, max - 1);
    const sp = cut.lastIndexOf(' ');
    return `${(sp >= 20 ? cut.slice(0, sp) : cut).replace(/[,:;·-]+$/, '').trim()}…`;
  };
  const compactBoardKpi = (rawLabel, rawVal, rawSub) => {
    const label = cleanBoardText(rawLabel);
    let val = cleanBoardText(rawVal).replace(/\s+/g, ' ').trim() || 'Current view';
    let sub = cleanBoardText(rawSub).replace(/\s+/g, ' ').trim();
    // D101.3: a period value carrying a qualifier keeps the period as the figure and moves the qualifier to the sub line.
    const periodSplit = /^(\d{4}-(?:Q\d|\d{2}))\s*·\s*([^·]+?)(?:\s*·.*)?$/.exec(val);
    if (periodSplit) {
      // The period echo in the old sub and the narrative tail of the value both drop; the qualifier is the sub line.
      val = periodSplit[1];
      sub = periodSplit[2];
    }
    if (val.length > 28 && val.includes('·')) {
      const parts = val.split(/\s*·\s*/).filter(Boolean);
      let acc = parts[0] ?? val;
      let kept = 1;
      while (kept < parts.length && `${acc} · ${parts[kept]}`.length <= 28) {
        acc = `${acc} · ${parts[kept]}`;
        kept += 1;
      }
      const rest = parts.slice(kept).join(' · ');
      val = acc;
      if (!isBusinessFolio && rest && !sub.includes(rest)) sub = sub ? `${rest} · ${sub}` : rest;
    }
    if (val.length > 28) {
      const parenIdx = val.indexOf('(');
      if (parenIdx > 4 && parenIdx <= 28) {
        const extra = val.slice(parenIdx).trim();
        val = val.slice(0, parenIdx).trim();
        if (!isBusinessFolio && extra && !sub.includes(extra)) sub = sub ? `${extra} · ${sub}` : extra;
      }
    }
    if (val.length > 28) {
      const full = val;
      const cut = val.slice(0, 27);
      const sp = cut.lastIndexOf(' ');
      val = `${(sp >= 12 ? cut.slice(0, sp) : cut).replace(/[,:;·-]+$/, '').trim()}…`;
      if (!isBusinessFolio && !sub.includes(full)) sub = sub ? `${full} · ${sub}` : full;
    }
    return [label, val, isBusinessFolio ? truncSub(sub, 64) : (sub || 'Current snapshot')];
  };
  const detailValue = (res) => res.period || `${res.rows.length} tracked items`;
  const reportSubFor = (res, st) => isBusinessFolio
    ? `${st.filter(Boolean).join(' · ') || 'Latest cut'} · ${res.rows.length} ${res.rows.length === 1 ? 'cohort' : 'cohorts'}`
    : res.finding;
  const detailSubFor = (res, st) => isBusinessFolio
    ? `${st.filter(Boolean).join(' · ') || 'Audit grain'} · ${res.rows.length} tracked items`
    : res.finding;
  const kpiSpecs = [
    [reportName, reportRes.period || reportRes.rows?.[0]?.[0] || 'Current view', reportSubFor(reportRes, reportState)],
    [detailName, detailValue(detailRes), detailSubFor(detailRes, detailState)],
    [
      focusEnt ? `Focus · ${focusEnt.label}` : 'Primary variance',
      focusEnt?.badge || (leadDec ? formatComparison(leadDec).gap : reportRes.period) || 'Current view',
      isBusinessFolio
        ? (focusEnt?.metric || (leadDec ? `${leadDec.metric} · ${leadDec.period}` : `${model.source}`))
        : (focusEnt?.metric || focusEnt?.summary || (leadDec?.evidence ?? detailRes.finding)),
    ],
    [
      'Governance & action',
      dossier?.decisions?.gateSummary ? 'Session rehearsal gated' : (preset0?.owner || `${unknownCount > 0 ? 'Unknowns preserved' : 'Verified snapshot'}`),
      isBusinessFolio
        ? (preset0?.label || 'Read-only synthetic snapshot · Zero writeback')
        : (preset0?.label || dossier?.mission || entry.question || 'Read-only review'),
    ],
  ].map(([label, val, sub]) => compactBoardKpi(label, val, sub));
  const kpiCards = [];
  // D100.3: folio KPI values render compact; the exact figure stays in title and in the Markdown export.
  const paintKpiVal = (card, raw) => {
    const shown = formatFolioKpiValue(raw);
    card.raw = raw;
    card.valEl.textContent = shown;
    // D101.3: phrase cells wrap at a smaller size; metric cells stay on one line.
    card.valEl.setAttribute('data-kpi-kind', /\s/.test(shown) || shown.length > 10 ? 'phrase' : 'metric');
    if (shown !== raw) card.valEl.setAttribute('title', raw);
    else card.valEl.removeAttribute?.('title');
  };
  for (const [label, val, sub] of kpiSpecs) {
    const valEl = makeDomEl('strong', { class: 'ip-board-kpi-val' });
    const subEl = makeDomEl('small', { class: 'ip-board-kpi-sub' }, sub);
    const card = makeDomEl('div', { class: 'ip-board-kpi' });
    const labelEl = makeDomEl('span', { class: 'ip-board-kpi-label' }, label);
    card.append(labelEl, valEl, subEl);
    const entryCard = { labelEl, valEl, subEl, raw: val };
    paintKpiVal(entryCard, val);
    kpiCards.push(entryCard);
    kpiStrip.append(card);
  }
  const boardToolbar = makeDomEl('div', { class: 'ip-board-toolbar chips', role: 'toolbar', 'aria-label': 'Executive briefing actions' });
  const exportMdBtn = makeDomEl('button', {
    type: 'button',
    class: 'chip ip-export-briefing-btn',
    'data-export-briefing': entry.id,
  }, 'Export Briefing (.md)');
  let latestReportRes = reportRes;
  let latestDetailRes = detailRes;
  bindEvent(exportMdBtn, 'click', () => {
    const md = serializeBriefingMarkdown({
      entry,
      surface: 'Executive Board',
      period: latestReportRes.period || reportState.join(' · '),
      source: model.source,
      kpis: [
        ...kpiCards.map(c => ({ label: c.labelEl.textContent, value: c.raw, detail: c.subEl.textContent })),
      ],
      findings: [latestReportRes.finding, latestDetailRes.finding],
      decisionRows,
    });
    downloadBriefingMarkdown(`fabric-demo-${entry.id}-executive-briefing.md`, md);
    exportMdBtn.textContent = 'Exported Briefing ✓';
  });
  boardToolbar.append(exportMdBtn);
  root.append(boardToolbar, kpiStrip);

  const grid = makeDomEl('div', { class: 'ip-board-grid' });
  const buildPanel = (kind, title, initialRes, href, spec, controls, state, kpiIdx) => {
    const panel = makeDomEl('article', { class: 'ip-board-panel', 'data-board-panel': kind });
    const head = makeDomEl('div', { class: 'ip-board-panel-head' });
    const titleStack = makeDomEl('div', { class: 'ip-board-title-stack' });
    titleStack.append(
      makeDomEl('span', { class: 'ip-exhibit-kicker' }, `EXHIBIT ${kind === 'report' ? '1 · REPORT' : '2 · DETAIL'}`),
      makeDomEl('h2', { class: 'ip-board-panel-title' }, title),
    );
    head.append(
      titleStack,
      makeDomEl('a', { class: 'chip', href }, `Open ${title} →`),
    );
    const slicerBar = makeDomEl('div', { class: 'ip-board-slicers', role: 'group', 'aria-label': `${title} slicers` });
    const finding = makeDomEl('p', { class: 'ip-board-finding' });
    renderFinding(finding, initialRes.finding, 'ip-board-finding');
    const fig = makeDomEl('figure', { class: 'ip-fig' });
    fig.innerHTML = initialRes.svg;
    const foot = makeDomEl('footer', { class: 'ip-exhibit-foot' }, `Source: ${model.source} · ${initialRes.period}`);

    let runSeq = 0;
    controls.forEach((ctl, idx) => {
      const wrap = makeDomEl('label', { class: 'ip-board-slicer-lbl' });
      wrap.append(makeDomEl('span', {}, ctl.label));
      const sel = makeDomEl('select', {
        'aria-label': `${title} ${ctl.label}`,
        'data-board-slicer': kind,
        'data-slicer-index': String(idx),
      });
      for (const opt of ctl.options) sel.append(new Option(opt, opt));
      sel.value = state[idx];
      bindEvent(sel, 'change', async () => {
        state[idx] = sel.value;
        const seq = ++runSeq;
        try {
          const nextRes = await spec.run(model, state);
          if (seq !== runSeq) return;
          renderFinding(finding, nextRes.finding, 'ip-board-finding');
          fig.innerHTML = nextRes.svg;
          foot.textContent = `Source: ${model.source} · ${nextRes.period}`;
          if (kpiIdx === 0) {
            latestReportRes = nextRes;
            const [, nextVal, nextSub] = compactBoardKpi(reportName, nextRes.period || 'Current view', reportSubFor(nextRes, state));
            paintKpiVal(kpiCards[0], nextVal);
            kpiCards[0].subEl.textContent = nextSub;
          } else if (kpiIdx === 1) {
            latestDetailRes = nextRes;
            const [, nextVal, nextSub] = compactBoardKpi(detailName, detailValue(nextRes), detailSubFor(nextRes, state));
            paintKpiVal(kpiCards[1], nextVal);
            kpiCards[1].subEl.textContent = nextSub;
          }
        } catch {
          // Preserve prior valid visual if an async refresh fails.
        }
      });
      wrap.append(sel);
      slicerBar.append(wrap);
    });

    panel.append(head, ...(controls.length ? [slicerBar] : []), finding, fig, foot);
    return panel;
  };
  grid.append(
    buildPanel('report', reportName, reportRes, `#/${entry.slug}/report`, reportSpec, reportControls, reportState, 0),
    buildPanel('detail', detailName, detailRes, `#/${entry.slug}/detail`, detailSpec, detailControls, detailState, 1),
  );
  root.append(grid);

  if (decisionRows.length) {
    const decSection = makeDomEl('section', { class: 'ip-board-decision', 'aria-label': 'Executive variance ranker' });
    let pick = {};
    let selectedOrdinal = decisionRows[0].ordinal;
    const decHead = makeDomEl('div', { class: 'ip-board-dec-head' });
    decHead.append(makeDomEl('h2', { class: 'ip-board-panel-title' }, 'Decision & Scenario Variance Ranker'));
    const decControls = makeDomEl('div', { class: 'ip-board-dec-ctls' });
    const decTableHost = makeDomEl('div', { class: 'ip-scroll', role: 'region', tabindex: '0', 'aria-label': 'Ranked scenario variances' });
    const decActionsHost = makeDomEl('div', { class: 'ip-board-dec-actions' });

    const paintDecision = () => {
      const view = resolveView(decisionRows, pick);
      pick = { metric: view.metric.key, period: view.period, segment: view.segment };
      const ranked = decisionRows
        .filter(r => `${r.metric}\u0000${r.unit}` === view.metric.key && r.period === view.period)
        .sort((a, b) => {
          const ga = a.baseline !== null && a.scenario !== null ? Math.abs(a.scenario - a.baseline) : -1;
          const gb = b.baseline !== null && b.scenario !== null ? Math.abs(b.scenario - b.baseline) : -1;
          return (gb - ga) || (a.ordinal - b.ordinal);
        });
      if (!ranked.some(r => r.ordinal === selectedOrdinal)) selectedOrdinal = ranked[0]?.ordinal ?? decisionRows[0].ordinal;

      decControls.replaceChildren();
      const metricSel = makeDomEl('select', { 'aria-label': 'Board scenario metric', 'data-board-slicer': 'metric' });
      for (const m of view.metrics) metricSel.append(new Option(m.label, m.key));
      metricSel.value = view.metric.key;
      bindEvent(metricSel, 'change', () => { pick = { metric: metricSel.value, period: pick.period }; paintDecision(); });

      const periodSel = makeDomEl('select', { 'aria-label': 'Board scenario period', 'data-board-slicer': 'period' });
      for (const p of view.periods) periodSel.append(new Option(p, p));
      periodSel.value = view.period;
      bindEvent(periodSel, 'change', () => { pick = { ...pick, period: periodSel.value }; paintDecision(); });

      const exportBtn = makeDomEl('button', {
        type: 'button',
        class: 'btn-ghost ip-export-btn',
        'data-export-csv': 'board',
      }, 'Export Board CSV');
      bindEvent(exportBtn, 'click', () => {
        const csv = serializeSafeCsv(
          ['Period', 'Segment', 'Entity', 'Metric', 'Unit', 'Baseline', 'Scenario', 'Gap', 'Evidence', 'SourceKey'],
          ranked.map(r => {
            const cmp = formatComparison(r);
            return [r.period, r.segment, r.entity, r.metric, r.unit, cmp.baseline, cmp.scenario, cmp.gap, r.evidence, r.sourcekey];
          }),
        );
        downloadSafeCsv(`fabric-demo-${entry.id}-board-${view.period}.csv`, csv);
        exportBtn.textContent = 'Exported CSV ✓';
      });
      decControls.append(metricSel, periodSel, exportBtn);

      const tbl = makeDomEl('table', { class: 'ip-table ip-board-table' });
      const thead = makeDomEl('thead');
      const hr = makeDomEl('tr');
      for (const col of ['Entity', 'Segment', 'Baseline', 'Scenario', 'Gap', 'Evidence']) {
        hr.append(makeDomEl('th', { scope: 'col' }, col));
      }
      thead.append(hr);
      const tbody = makeDomEl('tbody');
      for (const row of ranked) {
        const cmp = formatComparison(row);
        const active = row.ordinal === selectedOrdinal;
        const tr = makeDomEl('tr', {
          tabindex: '0',
          'data-selected': String(active),
          'data-ordinal': String(row.ordinal),
        });
        tr.append(
          makeDomEl('th', { scope: 'row' }, row.entity),
          makeDomEl('td', {}, row.segment),
          makeDomEl('td', { 'data-num': 'true' }, cmp.baseline),
          makeDomEl('td', { 'data-num': 'true' }, cmp.scenario),
          makeDomEl('td', { 'data-num': 'true' }, cmp.gap),
          makeDomEl('td', {}, row.evidence),
        );
        bindEvent(tr, 'click', () => { selectedOrdinal = row.ordinal; paintDecision(); });
        tbody.append(tr);
      }
      tbl.append(thead, tbody);
      decTableHost.replaceChildren(tbl);

      const chosen = ranked.find(r => r.ordinal === selectedOrdinal) ?? ranked[0];
      if (chosen) {
        const cmp = formatComparison(chosen);
        const actions = createSpatialActions(makeDomEl, () => ({
          id: entry.id,
          title: `${entry.title} · Executive Board`,
          nodeLabel: `${chosen.entity} (${chosen.period} · ${chosen.segment})`,
          path: `${entry.id} Measures → Decision [${chosen.sourcekey}]`,
          delta: `Baseline ${cmp.baseline} → Scenario ${cmp.scenario} (Gap ${cmp.gap})`,
          guardrail: 'Read-only synthetic Decision & Direct Lake board; Unknown cells stay distinct from zero.',
          question: `On the ${entry.title} Executive Board for ${chosen.period}, explain the variance on ${chosen.entity} [${chosen.sourcekey}] (Baseline ${cmp.baseline}, Scenario ${cmp.scenario}, Gap ${cmp.gap}) and recommend next actions.`,
        }));
        decActionsHost.replaceChildren(actions.el);
      }
    };
    paintDecision();
    decHead.append(decControls);
    decSection.append(decHead, decTableHost, decActionsHost);
    root.append(decSection);
  }

  // 3-page Power BI PBIR Report Pack preview
  const pbiSection = makeDomEl('section', { class: 'ip-pbi-preview', 'aria-label': 'Power BI PBIR 3-page report pack' });
  const pbiHead = makeDomEl('div', { class: 'ip-board-panel-head' });
  pbiHead.append(makeDomEl('h2', { class: 'ip-board-panel-title' }, `Power BI PBIR Report Pack · ${entry.id}_Report`));
  const resolvedReportUrl = options.reportUrl ?? model.reportUrl;
  if (typeof resolvedReportUrl === 'string' && /^https:\/\//.test(resolvedReportUrl)) {
    pbiHead.append(makeDomEl('a', {
      href: resolvedReportUrl,
      class: 'chip ip-pbi-link',
      target: '_blank',
      rel: 'noopener noreferrer',
      'data-open-pbi-report': entry.id,
    }, 'Open in Power BI ↗'));
  } else {
    pbiHead.append(
      makeDomEl('span', { class: 'chip' }, `PBIR v4.0 · 3 pages · ${visualCount} visuals`),
      makeDomEl('a', {
        href: `#/${entry.slug}/report`,
        class: 'chip ip-pbi-link',
        'data-open-pbi-report': entry.id,
      }, 'Open Report Surface →'),
    );
  }

  const pbiPages = [
    {
      page: '1',
      name: 'Page 1 · Executive Overview',
      summary: `${reportName} headline KPIs, period trajectory, and category comparison bound to '${entry.id} Measures'.`,
      visuals: [
        ['Card · Primary KPI', reportRes.period, reportRes.finding],
        ['Card · Active Scope', `${reportRes.rows.length} groups`, `${model.source}`],
        ['Card · Variance Guardrail', 'Explicit Unknowns', 'Zero hidden fallback'],
        [`Visual · ${reportName} Trend`, `${reportRes.head[0] ?? 'Entity'} × ${reportRes.head[1] ?? 'Metric'}`, `Top row: ${(reportRes.rows[0] ?? []).map(cellLabel).slice(0, 3).join(' · ')}`],
        ['Table · Executive Summary', `${reportRes.head.length} columns`, reportRes.head.map(cellLabel).join(' · ')],
      ],
    },
    {
      page: '2',
      name: 'Page 2 · Decision & Scenario Variance',
      summary: `Direct Lake 'Decision' baseline vs counterfactual scenario across ${metricSet.length || 3} metrics and ${periodSet.length || 2} periods.`,
      visuals: [
        ['Card · Scenario Records', `${decisionRows.length} rows`, `${metricSet.length || 3} metrics × ${periodSet.length || 2} periods`],
        ['Card · Primary Metric', metricSet[0] ?? 'Scenario Metric', periodSet.join(' → ') || reportRes.period],
        ['Card · Unknown Handling', `${decisionRows.filter(r => r.baseline === null || r.scenario === null).length} null-guarded`, 'Preserved as Unknown'],
        ['Clustered Bar · Entity Baseline vs Scenario', 'Decision[Entity] × Baseline / Scenario', decisionRows[0] ? `${decisionRows[0].entity}: ${formatComparison(decisionRows[0]).gap}` : reportRes.finding],
        ['Matrix · Period × Segment Evidence', 'Decision[Period], [Segment], [Evidence]', decisionRows[0]?.evidence ?? 'Audited synthetic provenance'],
      ],
    },
    {
      page: '3',
      name: 'Page 3 · Historical & Domain Audit',
      summary: `Granular ${detailName} audit ledger, lineage source keys, and anomaly drillthrough.`,
      visuals: [
        ['Card · Detail Grain', `${detailRes.rows.length} rows`, detailRes.period],
        ['Card · Evidence Columns', `${detailRes.head.length} fields`, detailRes.head.map(cellLabel).slice(0, 3).join(' · ')],
        ['Card · Semantic Binding', entry.id === '05' ? '05 Fabric SQL' : `${entry.id} Measures`, 'Read-only governed binding'],
        [`Visual · ${detailName} Breakdown`, detailRes.finding, `Lead record: ${(detailRes.rows[0] ?? []).map(cellLabel).slice(0, 3).join(' · ')}`],
        ['Audit Table · Source Lineage', 'Full row-level provenance', (detailRes.rows[1] ?? detailRes.rows[0] ?? []).map(cellLabel).slice(0, 3).join(' · ')],
      ],
    },
  ];

  let activePbiPage = '1';
  const tabBar = makeDomEl('div', { class: 'ip-pbi-tabs', role: 'group', 'aria-label': 'PBIR report pages' });
  const pbiStage = makeDomEl('div', { class: 'ip-pbi-stage', role: 'region', 'aria-label': 'Selected PBIR page specification', 'aria-live': 'polite' });
  const tabButtons = pbiPages.map(spec => {
    const btn = makeDomEl('button', {
      type: 'button',
      class: 'chip ip-pbi-tab',
      'data-pbi-page': spec.page,
      'aria-pressed': String(spec.page === activePbiPage),
    }, spec.name);
    bindEvent(btn, 'click', () => {
      activePbiPage = spec.page;
      for (const b of tabButtons) b.setAttribute('aria-pressed', String(b.getAttribute('data-pbi-page') === activePbiPage));
      paintPbiStage();
    });
    tabBar.append(btn);
    return btn;
  });

  function paintPbiStage() {
    const spec = pbiPages.find(p => p.page === activePbiPage) ?? pbiPages[0];
    const desc = makeDomEl('p', { class: 'ip-sub' }, spec.summary);
    const cards = makeDomEl('div', { class: 'ip-pbi-visuals' });
    for (const [vType, vVal, vNote] of spec.visuals) {
      const vc = makeDomEl('div', { class: 'ip-pbi-vcard' });
      vc.append(
        makeDomEl('span', { class: 'ip-board-kpi-label' }, vType),
        makeDomEl('strong', { class: 'ip-pbi-vval' }, vVal),
        makeDomEl('small', { class: 'ip-board-kpi-sub' }, vNote),
      );
      cards.append(vc);
    }
    pbiStage.replaceChildren(desc, cards);
  }
  paintPbiStage();
  const exportNote = makeDomEl('p', { class: 'ip-board-export-note', 'data-board-export-note': 'true' },
    `Export specification (${entry.id}_Report): 3 pages · ${visualCount} visuals · session-only executive pack`);
  pbiSection.append(pbiHead, tabBar, pbiStage, exportNote);
  if (isBusinessFolio) {
    const pbiDrawer = makeDomEl('details', { class: 'ip-pbi-drawer' });
    pbiDrawer.append(
      makeDomEl('summary', { class: 'ip-pbi-summary' }, 'Power BI report pack'),
      pbiSection,
    );
    root.append(pbiDrawer, createQueryInspector(entry, 'board', 'Executive Board', [reportRes.period], 'board'));
  } else {
    root.append(pbiSection, createQueryInspector(entry, 'board', 'Executive Board', [reportRes.period], 'board'));
  }

  host.replaceChildren(root);
}
