// Finance briefing: a render-agnostic loader (startBriefing) and the DOM view
// (mountBriefing). The loader is tested without a DOM.
export { mountConnected } from './connected.mjs';
import { signInButton } from './sign-in-button.mjs';
import { mountExecutiveTwin } from './twins-enterprise.mjs';
export async function signIn() {
  return (await import('./finance-client.mjs')).signInToFabric();
}
export async function readLake(id, options) {
  const sdk = await import('./finance-client.mjs');
  return sdk.readLake(id, options);
}

// Models for the Report, Detail and Board pages. Everything comes from the existing Fabric models.
// 01 keeps its signed session open so each month read reuses it; the caller disposes the model.
export async function readIndustry(id, view) {
  const sdk = await import('./finance-client.mjs');
  // Reports and Board offer the expanded synthetic snapshot on demand; it opens its own short-lived session.
  const depth = (view === 'report' || view === 'board') ? () => sdk.readDecision(id) : undefined;
  if (id === '01') {
    const client = await sdk.createFinanceClient();
    return {
      depth,
      source: 'Fabric finance close · signed in',
      dispose: () => client.dispose(),
      async month(month, withCells) {
        const close = await client.readClose(month);
        if (!withCells) return { close };
        const cells = [];
        for (const step of close.steps) {
          const ledger = await client.readClose(month, { runId: close.runId, step });
          cells.push(...ledger.map(cell => ({ ...cell, family: step.family })));
        }
        return { close, cells };
      },
    };
  }
  // Reports read history; details read the scenario rows; board reads both. 02 has no history and 07 Detail uses both.
  const rows = view === 'detail' || view === 'board' || id === '02' ? await sdk.readLake(id, { logisticsSql: id === '05' }) : undefined;
  const hist = id !== '02' && (view === 'report' || view === 'board' || id === '07') ? await sdk.readHistory(id, { logisticsSql: id === '05' }) : undefined;
  return { source: id === '05' ? 'Fabric SQL' : 'Fabric model', rows, hist, depth };
}

export async function mountHistory(host, id) {
  const { readHistory } = await import('./finance-client.mjs');
  const { historyLabel } = await import('./history-schema.mjs');
  const rows = await readHistory(id, { logisticsSql: id === '05' });
  const label = historyLabel(id);
  if (!host.isConnected) return;
  const filter = el('select');
  filter.setAttribute('aria-label', 'History category');
  for (const name of new Set(rows.map(r => r.category))) filter.append(new Option(name, name));
  const chart = el('div', 'periods');
  const detail = el('output', 'period-detail');
  const formatter = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
  const fmt = n => formatter.format(n);
  const draw = () => {
    const series = rows.filter(r => r.category === filter.value).sort((a,b) => a.period.localeCompare(b.period));
    const floor = Math.min(0, ...series.flatMap(r => [r.value,r.target]));
    const ceiling = Math.max(0, ...series.flatMap(r => [r.value,r.target]));
    const y = n => `${100 * (n - floor) / (ceiling - floor || 1)}%`;
    const buttons = series.map(r => {
      const mark = el('button');
      const bar = el('span');
      const target = el('i');
      bar.style.bottom = y(Math.min(r.value,0));
      bar.style.height = `${100 * Math.abs(r.value) / (ceiling - floor || 1)}%`;
      target.style.bottom = y(r.target);
      mark.append(bar, target);
      mark.title = `${r.period}: ${fmt(r.value)} / target ${fmt(r.target)}`;
      mark.setAttribute('aria-label', mark.title);
      mark.onclick = () => {
        for (const b of buttons) b.setAttribute('aria-pressed', String(b === mark));
        detail.textContent = `${r.period} · ${filter.value} · ${fmt(r.value)} vs ${fmt(r.target)} target · Gap ${fmt(r.value-r.target)}`;
      };
      return mark;
    });
    chart.replaceChildren(...buttons);
    buttons.at(-1).click();
    chart.scrollLeft = chart.scrollWidth;
  };
  filter.onchange = draw;
  host.replaceChildren(el('h3','',label), filter, chart, detail);
  draw();
}

// Fixed text: SDK errors can carry tokens or tenant data and must not reach the view.
const FAILURE = 'The close could not be loaded. Check the Fabric sign-in, then retry.';
const SIGN_IN = 'Sign in to Fabric to load the signed close.';
const OPEN_MONTH = 'This month is not closed yet, so there is no signed close to show. Choose an earlier month.';

export function startBriefing(createClient, render) {
  let latest = 0;
  let latestDetail = 0;
  let disposed = false;
  let client;
  let pending;

  const release = target => {
    try {
      target.dispose();
    } catch {
      // Cleanup must not mask the load outcome.
    }
  };

  const acquire = () => {
    if (client) return Promise.resolve(client);
    pending ??= Promise.resolve().then(createClient).then(
      created => {
        pending = undefined;
        if (disposed) {
          release(created);
          throw new Error('disposed');
        }
        client = created;
        return created;
      },
      error => {
        pending = undefined;
        throw error;
      },
    );
    return pending;
  };

  return {
    async load(month) {
      if (disposed) return;
      const mine = ++latest;
      latestDetail++;
      render({ state: 'loading', month });
      try {
        const close = await (await acquire()).readClose(month);
        if (!disposed && mine === latest) render({ state: 'ready', month, close });
      } catch (error) {
        if (disposed || mine !== latest) return;
        // The reader's fixed text is the only error text that is matched; it is never shown.
        if (/the month is not closed/.test(String(error?.message))) {
          render({ state: 'error', month, message: OPEN_MONTH });
          return;
        }
        // A failed session is not reusable: drop it so retry signs in again.
        if (client) {
          release(client);
          client = undefined;
        }
        // A direct visit without a restored viewer is the one failure a Sign in click fixes.
        render(error?.stage === 'auth' && error.code === 'signin'
          ? { state: 'error', month, message: SIGN_IN, signin: true }
          : { state: 'error', month, message: FAILURE });
      }
    },
    async detail(month, runId, step) {
      const mine = ++latestDetail;
      // Only the session that loaded the close is used; a detail never signs in on its own.
      const target = client;
      if (disposed || !target) return { state: 'error' };
      try {
        const cells = await target.readClose(month, { runId, step });
        return disposed || mine !== latestDetail ? undefined : { state: 'ready', cells };
      } catch {
        return disposed || mine !== latestDetail ? undefined : { state: 'error' };
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (client) {
        release(client);
        client = undefined;
      }
    },
  };
}

const MONTHS = Array.from({ length: 24 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
const DEFAULT_MONTH = '2026-11';
const euro = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const money = cents => `${cents < 0 ? '−' : ''}${euro.format(Math.abs(cents) / 100)}`;
const signed = cents => `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${euro.format(Math.abs(cents) / 100)}`;
const compactEur = (cents, showPlus = false) => {
  const n = Number(cents ?? 0);
  const sign = n < 0 ? '−' : (showPlus && n > 0 ? '+' : '');
  const abs = Math.abs(n) / 100;
  if (abs >= 1_000_000) return `${sign}€${(abs / 1_000_000).toLocaleString('en-GB', { maximumFractionDigits: 2 })} M`;
  if (abs >= 1_000) return `${sign}€${(abs / 1_000).toLocaleString('en-GB', { maximumFractionDigits: 1 })} k`;
  return `${sign}€${abs.toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const CLOSE_GUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const cleanCloseMd = val => String(val ?? '')
  .replace(/\u2014/g, '-')
  .replace(CLOSE_GUID_RE, '<redacted-id>')
  .replace(/[\r\n|]+/g, ' ')
  .trim();

export function serializeCloseBriefingMarkdown(close, recoveryPct = 0) {
  if (!close || typeof close !== 'object') return '';
  const pct = Math.max(0, Math.min(100, Number(recoveryPct) || 0));
  const steps = Array.isArray(close.steps) ? close.steps : [];
  const adverseSum = steps.reduce((sum, s) => sum + Math.max(0, -(Number.isFinite(s?.gapCents) ? s.gapCents : 0)), 0);
  const uplift = Math.round(adverseSum * pct / 100);
  const actualStr = Number.isFinite(close.actualCents) ? `${cleanCloseMd(compactEur(close.actualCents))} | ${cleanCloseMd(money(close.actualCents))}` : 'Unknown | Unknown';
  const planStr = Number.isFinite(close.planCents) ? `${cleanCloseMd(compactEur(close.planCents))} | ${cleanCloseMd(money(close.planCents))}` : 'Unknown | Unknown';
  const gapStr = Number.isFinite(close.gapCents) ? `${cleanCloseMd(compactEur(close.gapCents, true))} | ${cleanCloseMd(signed(close.gapCents))}` : 'Unknown | Unknown';
  const recovStr = Number.isFinite(close.gapCents) ? `${cleanCloseMd(compactEur(uplift, true))} | ${cleanCloseMd(signed(close.gapCents + uplift))} scenario gap` : 'Unknown | Unknown';
  const lines = [
    `# 01 Executive Variance & Close - Signed Close Briefing (${cleanCloseMd(close.month || 'Unknown')})`,
    '',
    '- **Experience ID:** 01',
    `- **Signed Close Month:** ${cleanCloseMd(close.month || 'Unknown')}`,
    `- **Close Run Reference:** ${cleanCloseMd(close.runId ?? 'synthetic-close')}`,
    '- **Provenance:** Synthetic signed monthly close · Read-only executive briefing',
    '',
    '## Headline Close Figures',
    '',
    '| Measure | Compact | Exact EUR |',
    '| --- | --- | --- |',
    `| Actual | ${actualStr} |`,
    `| Plan | ${planStr} |`,
    `| Signed Gap | ${gapStr} |`,
    `| Rehearsal Recovery (${pct}%) | ${recovStr} |`,
    '',
    '## Account Family Bridge',
    '',
    '| Account Family | Actual | Plan | Variance Gap |',
    '| --- | --- | --- | --- |',
  ];
  for (const step of steps) {
    lines.push(`| ${cleanCloseMd(step.family)} | ${cleanCloseMd(money(step.actualCents))} | ${cleanCloseMd(money(step.planCents))} | ${cleanCloseMd(signed(step.gapCents))} |`);
  }
  lines.push(
    '',
    '## Governance & Provenance Guardrails',
    '',
    '- Signed close figures are read-only; recovery slider values remain session-only rehearsals.',
    '- Zero tenant identifiers, tokens, or credentials are included in this briefing.',
    '',
  );
  return lines.join('\n');
}

export function mountBriefing(panel) {
  panel.textContent = '';
  panel.classList.add('fb');
  const head = el('div', 'fb-head');
  const label = el('label', '', 'Month');
  const select = el('select');
  select.id = 'fb-month';
  label.htmlFor = select.id;
  for (const month of MONTHS) select.append(new Option(month, month));
  select.value = DEFAULT_MONTH;
  const refresh = el('button', 'fb-refresh', 'Refresh');
  refresh.type = 'button';
  const exportMd = el('button', 'chip fb-export-briefing', 'Export Briefing (.md)');
  exportMd.type = 'button';
  exportMd.setAttribute('data-export-briefing', '01');
  exportMd.disabled = true;
  head.append(label, select, refresh, exportMd);
  const status = el('p', 'fb-status');
  status.setAttribute('role', 'status');
  const body = el('div', 'fb-body');
  panel.append(head, status, body);

  let choice;
  let currentClose = null;
  let currentRecoveryPct = 0;
  exportMd.onclick = () => {
    if (!currentClose) return;
    const md = serializeCloseBriefingMarkdown(currentClose, currentRecoveryPct);
    if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function') {
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = `fabric-demo-01-close-${currentClose.month}.md`;
      a.rel = 'noopener';
      document.body?.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL?.(href), 0);
    }
    exportMd.textContent = 'Exported Briefing ✓';
  };
  let disposed = false;
  // Bumped whenever the explorer's context changes, so a late ledger read cannot draw.
  let exploreId = 0;

  const adverse = (a, b) => a.gapCents - b.gapCents || (a.name < b.name ? -1 : 1);
  const totalsOf = (cells, key) => {
    const groups = new Map();
    for (const cell of cells) {
      const name = key(cell);
      const g = groups.get(name) ?? { name, actualCents: 0, planCents: 0, gapCents: 0 };
      g.actualCents += cell.actualCents;
      g.planCents += cell.planCents;
      g.gapCents += cell.gapCents;
      groups.set(name, g);
    }
    return [...groups.values()].sort(adverse);
  };

  const pickers = (kind, label, items, selected, onPick) => {
    const wrap = el('div', 'fb-field');
    const caption = el('span', 'fb-cap', kind);
    caption.id = `fb-pick-${kind.toLowerCase()}`;
    const group = el('div', 'fb-pick');
    group.dataset.kind = kind;
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', caption.id);
    group.title = label;
    for (const item of items) {
      const button = el('button', `fb-chip ${item.gapCents < 0 ? 'fb-neg' : 'fb-pos'}`);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(item.name === selected));
      button.append(el('span', '', item.label ?? item.name), el('strong', '', signed(item.gapCents)));
      button.onclick = () => onPick(item.name);
      group.append(button);
    }
    wrap.append(caption, group);
    return wrap;
  };

  const figure = (name, value, cls = '') => {
    const cell = el('span', `fb-amount ${cls}`.trim());
    // A signed gap is a variance: render it as a tabular pill (sign and text carry meaning, not colour alone).
    cell.append(el('span', 'fb-cap', name), el('span', name === 'Gap' ? `variance-pill ${cls === 'fb-neg' ? 'is-down' : 'is-up'}` : '', value));
    return cell;
  };

  const drawExplorer = (host, cells) => {
    let region;
    let unit;
    const regions = totalsOf(cells, c => c.region);
    const paint = refocus => {
      const inRegion = cells.filter(c => c.region === region);
      const units = totalsOf(inRegion, c => c.unit).map(u => {
        const cell = inRegion.find(c => c.unit === u.name);
        return { ...u, label: `${u.name} · ${cell.channel}` };
      });
      if (!units.some(u => u.name === unit)) unit = units[0].name;
      const rows = inRegion.filter(c => c.unit === unit).sort((a, b) => (a.account < b.account ? -1 : 1));
      const list = el('ul', 'fb-ledger');
      for (const row of rows) {
        const item = el('li');
        const more = el('details');
        const summary = el('summary', 'fb-cell');
        summary.append(el('span', 'fb-name', `${row.account} ${row.label}`),
          figure('Actual', money(row.actualCents)), figure('Plan', money(row.planCents)),
          figure('Gap', signed(row.gapCents), row.gapCents < 0 ? 'fb-neg' : 'fb-pos'));
        const facts = el('dl', 'fb-facts');
        for (const [name, value] of [['Actual ref', row.actualRef], ['Plan ref', row.planRef], ['Budget', row.budget]]) {
          facts.append(el('dt', '', name), el('dd', '', value));
        }
        more.append(summary, facts);
        item.append(more);
        list.append(item);
      }
      host.replaceChildren(
        pickers('Region', 'Regions, most adverse first', regions, region, name => { region = name; unit = undefined; paint('Region'); }),
        pickers('Unit', 'Units in region, most adverse first', units, unit, name => { unit = name; paint('Unit'); }),
        list,
      );
      // Rebuilding the buttons drops focus, so return it to the pressed button of the group used.
      if (refocus) host.querySelector(`[data-kind="${refocus}"] [aria-pressed="true"]`)?.focus();
    };
    region = regions[0].name;
    paint();
  };

  const showDetail = (host, step, close) => {
    exploreId++;
    host.textContent = '';
    host.append(el('h3', '', step.family));
    const list = el('dl', 'fb-facts');
    for (const [name, value] of [['Actual', money(step.actualCents)], ['Plan', money(step.planCents)],
      ['Gap', signed(step.gapCents)], ['Run', close.runId], ['Month', `${close.month} · closed`]]) {
      list.append(el('dt', '', name), el('dd', '', value));
    }
    const explore = el('button', 'fb-explore', 'Explore units');
    explore.type = 'button';
    const out = el('div', 'fb-explorer');
    const note = el('p', 'fb-status');
    note.setAttribute('role', 'status');
    host.append(list, explore, note, out);
    explore.onclick = async () => {
      const mine = ++exploreId;
      explore.disabled = true;
      note.textContent = `Loading ${step.family} units…`;
      out.replaceChildren();
      const result = await briefing.detail(close.month, close.runId, step);
      if (disposed || mine !== exploreId || !result) return;
      explore.disabled = false;
      if (result.state === 'error') {
        note.textContent = 'The unit detail could not be loaded. The close above is unaffected. Retry.';
        return;
      }
      note.textContent = `${step.family} by region and unit. Synthetic data, EUR.`;
      drawExplorer(out, result.cells);
    };
  };

  const ready = close => {
    const totals = el('div', 'fb-totals');
    for (const [name, value, exact, cls] of [
      ['Actual', compactEur(close.actualCents), money(close.actualCents)],
      ['Plan', compactEur(close.planCents), money(close.planCents)],
      ['Gap', compactEur(close.gapCents, true), signed(close.gapCents), close.gapCents < 0 ? 'fb-neg' : 'fb-pos'],
    ]) {
      const cell = el('div', cls);
      cell.title = exact;
      cell.append(el('span', '', name), el('strong', '', value));
      totals.append(cell);
    }
    const peak = Math.max(1, ...close.steps.map(step => Math.abs(step.gapCents)));
    const chart = el('div', 'fb-bars');
    chart.setAttribute('role', 'group');
    chart.setAttribute('aria-label', 'Variance by account family, EUR');
    const detail = el('div', 'fb-detail');
    if (!close.steps.some(step => step.family === choice)) choice = close.steps[0].family;
    const rows = close.steps.map(step => {
      const row = el('button', 'fb-row');
      row.type = 'button';
      row.setAttribute('aria-pressed', String(step.family === choice));
      const bar = el('span', `fb-bar ${step.gapCents < 0 ? 'fb-neg' : 'fb-pos'}`);
      bar.style.setProperty('--span', String(Math.abs(step.gapCents) / peak * 50));
      const track = el('span', 'fb-track');
      track.append(bar);
      row.append(el('span', 'fb-name', step.family), track, el('span', 'fb-amount', signed(step.gapCents)));
      row.onclick = () => {
        choice = step.family;
        for (const other of rows) other.setAttribute('aria-pressed', String(other === row));
        showDetail(detail, step, close);
      };
      return row;
    });
    chart.append(...rows);
    showDetail(detail, close.steps.find(step => step.family === choice), close);
    const bridge = el('div', 'close-bridge');
    let cumulative = 0;
    const legs = close.steps.map(step => {
      const start = cumulative;
      cumulative += step.gapCents;
      return [start, cumulative];
    });
    const low = Math.min(...legs.flat());
    const range = Math.max(...legs.flat()) - low || 1;
    const summary = el('output', 'period-detail');
    const slider = el('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = '0';
    const recovery = el('label', 'row', 'What if we recovered part of the adverse variance?');
    recovery.append(slider);
    const simulate = () => {
      currentRecoveryPct = Number(slider.value) || 0;
      const adverse = close.steps.reduce((sum, s) => sum + Math.max(0, -s.gapCents), 0);
      const gain = Math.round(adverse * currentRecoveryPct / 100);
      summary.textContent = `${slider.value}% recovery · ${money(gain)} uplift · Scenario gap ${signed(close.gapCents + gain)}`;
    };
    slider.oninput = simulate;
    simulate();
    legs.forEach(([start,end],i) => {
      const step = close.steps[i];
      const mark = el('button');
      const bar = el('span');
      bar.style.bottom = `${100 * (Math.min(start,end)-low)/range}%`;
      bar.style.height = `${100 * Math.abs(end-start)/range}%`;
      if (end < start) bar.style.background = 'var(--comparison)';
      mark.title = `${step.family}: ${signed(step.gapCents)}. Cumulative ${signed(end)}`;
      mark.append(bar,el('b','',step.family));
      mark.onclick = () => { rows[i].click(); rows[i].focus(); };
      bridge.append(mark);
    });
    const twinHost = el('div', 'fb-twin-host');
    disposeTwin?.();
    disposeTwin = mountExecutiveTwin(twinHost, {
      close,
      onPickFamily: fam => {
        const idx = close.steps.findIndex(s => s.family === fam);
        if (idx >= 0 && rows[idx]) rows[idx].click();
      },
    });
    body.replaceChildren(twinHost, totals, el('h3','','From plan to actual · cumulative gap'), bridge,
      recovery, summary, chart, detail);
    // Grow bars from the zero line on the next frame.
    requestAnimationFrame(() => panel.classList.add('fb-grown'));
  };

  let disposeTwin;
  let signInControl;
  const draw = view => {
    exploreId++;
    disposeTwin?.();
    disposeTwin = undefined;
    panel.classList.remove('fb-grown');
    signInControl?.remove();
    signInControl = undefined;
    if (view.state === 'loading') {
      currentClose = null;
      exportMd.disabled = true;
      status.textContent = `Loading ${view.month}…`;
      body.replaceChildren();
    } else if (view.state === 'error') {
      currentClose = null;
      exportMd.disabled = true;
      status.textContent = view.message;
      body.replaceChildren();
      if (view.signin) {
        // The month selection is kept; the click only signs in, then the same month is read again.
        signInControl = signInButton(signIn, () => briefing.load(select.value));
        status.after(signInControl);
      }
    } else {
      currentClose = view.close;
      currentRecoveryPct = 0;
      exportMd.disabled = false;
      exportMd.textContent = 'Export Briefing (.md)';
      status.textContent = `${view.month} close loaded. Synthetic data, EUR.`;
      ready(view.close);
    }
  };

  const briefing = startBriefing(async () => {
    const { createFinanceClient } = await import('./finance-client.mjs');
    return createFinanceClient();
  }, draw);
  const load = () => briefing.load(select.value);
  select.onchange = load;
  refresh.onclick = load;
  load();
  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      exploreId++;
      disposeTwin?.();
      disposeTwin = undefined;
      select.onchange = refresh.onclick = null;
      briefing.dispose();
    },
  };
}
