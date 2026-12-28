// Mounts one industry page. The controls stay in place while the finding, visual and evidence are redrawn,
// so keyboard focus survives a change. Data comes from the model passed in; nothing is substituted here.
import { esc } from './insights.mjs';
import { controlsFor, pages } from './industry-pages.mjs';
import { table } from './industry-visuals.mjs';
import { mountDepth } from './depth-view.mjs';
import { applySvgScaleFloor, bindEvent, createSpatialActions } from './cad3d.mjs';
import { pageNames, renderExperienceHero } from './shell.mjs';
import { parseScenarioQuery } from './url-state.mjs';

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

  // Wrap the scroll region inside a dedicated right-hand workbench column alongside toolbar + inspector.
  const workbench = makeDomEl('div', { class: 'ip-workbench' });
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
  bar.append(filterInput, countBadge, clearFilterBtn);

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
        ? 'D30 aggregate-only HR disclosure; cohorts < 5 remain suppressed and non-reconstructible.'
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

  // Replace scroll in out with the composite workbench container (bar + scroll + inspector).
  scroll.after(workbench);
  workbench.append(bar, scroll, inspector);
  renderInspector();
}

export async function mountIndustry(host, entry, view, model, options = {}) {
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
    out.innerHTML = `<p class="ip-finding" role="status"><strong>${esc(result.finding)}</strong>
      <small>${esc(model.source)} · ${esc(result.period)}</small></p>
      <figure class="ip-fig">${result.svg}</figure>
      <div class="ip-scroll" role="region" tabindex="0" aria-label="Evidence table">${table(`${spec.name} · ${state.join(' · ')}`, result.head, result.rows)}</div>`;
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
