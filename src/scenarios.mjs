const sum = values => values.reduce((a, b) => a + b, 0);
const pct = (n, d) => d ? `${+(100 * n / d).toFixed(1)}%` : 'Unknown';
const signed = n => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
const eur = cents => `${cents < 0 ? '−' : ''}€${Math.abs(cents / 100).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
const row = (name, value, detail, display = value, extra = {}) => ({ name, value, detail, display, ...extra });
const field = (name, options, initial = 0) => ({ name, options, initial });
const view = (title, metrics, rows, chart = 'bars', more = {}) => ({ title, metrics, rows, chart, ...more });

// 2026-11 group close in EUR k. Units sum to the producer walk: plan 4,820 (EUR 4.82M),
// income and fees net -117, payroll and operating net -89, signed actual 4,614 (EUR 4.61M), gap -206.
// The 50% recovery basis adds back half of the -115 Income step (+57) and is a scenario, never booked.
function ledger([unit, basis]) {
  const books = [
    ['Nordic', 2000, -60, -40, 30], ['Central', 1700, -35, -30, 17], ['West', 1120, -22, -19, 10],
  ].filter((_, i) => !unit || unit === i + 1);
  const total = col => sum(books.map(b => b[col]));
  const plan = total(1);
  const income = total(2) + basis * total(4);
  const costs = total(3);
  const actual = plan + income + costs;
  const scope = unit ? books[0][0] : 'Group';
  const headline = !unit && !basis ? ' · plan EUR 4.82M, signed actual EUR 4.61M, gap -EUR 206k' : basis ? ' · 50% recovery scenario, not booked' : '';
  return view(`${scope} 2026-11 close · EUR k${headline}`, [['Actual', actual], ['Gap', actual - plan], ['vs plan', pct(actual - plan, plan)]], [
    row('Plan', plan, `Approved plan EBITDA ${plan} EUR k.`),
    row('Income, fees, rebates', income, books.map(b => `${b[0]} · ${b[2] + basis * b[4]}`).join(' / ')),
    row('Payroll, operating, costs', costs, books.map(b => `${b[0]} · ${b[3]}`).join(' / ')),
    row('Actual', actual, `${plan} + (${income}) + (${costs}) = ${actual} EUR k.`),
  ], 'bridge');
}

function people([scope, month, measure], workforce, scopes, months) {
  const records = workforce.filter(r => r.path === scopes[scope].path);
  const current = records.find(r => r.month === months[month]);
  const format = (v, transform = n => n) => typeof v === 'number' ? transform(v) : v;
  const fte = v => format(v, n => n / 40);
  const cost = v => format(v, eur);
  const key = ['ClosingTicks', 'Close', 'Cost'][measure];
  // Each month drills into its change breakdown. Masked cells stay masked: no breakdown is derived.
  const flow = r => {
    const names = ['Opening', 'Hires', 'Exits', 'Transfers in', 'Transfers out', 'Closing'];
    const nums = [r.Open, r.Hire, -r.Exit, r.In, -r.Out, r.Close];
    if (!nums.every(Number.isFinite)) return { title: `${r.month} · people change`, note: 'Suppressed or missing cells. No breakdown shown.', rows: [] };
    const lows = nums.slice(0, 5).reduce((a, n) => [...a, a.at(-1) + n], [0]).slice(1);
    const floor = Math.max(0, Math.floor(Math.min(r.Open, r.Close, ...lows) * .95));
    const notes = ['People at the previous close.', 'Hire events in the month.', 'External exit events. Internal transfers are not exits.',
      'Transfers in across the selected boundary.', 'Transfers out across the selected boundary.'];
    return {
      title: `${r.month} · people change breakdown (axis from ${floor})`, chart: 'bridge', floor,
      rows: nums.map((n, i) => row(['Open', 'Hires', 'Exits', 'In', 'Out', 'Close'][i], n, i === 5
        ? `${r.Open} + ${r.Hire} − ${r.Exit} + ${r.In} − ${r.Out} = ${r.Close}. Transfers are not new hires.`
        : `${names[i]} · ${notes[i]}`, i === 0 || i === 5 ? n : signed(n))),
    };
  };
  // Trailing seven closes (six months back plus the selected one); the latest close 2026-12 is the default.
  const rows = records.slice(Math.max(0, month - 6), month + 1).map(r => {
    const amount = r[key];
    return row(r.month, typeof amount === 'number' ? amount : null,
      `Opening ${r.Open} · hires ${r.Hire} · exits ${r.Exit} · in ${r.In} · out ${r.Out} · closing ${r.Close}. Closing FTE ${fte(r.ClosingTicks)}. Base ${cost(r.Base)} · charges ${cost(r.Charges)} · overtime ${cost(r.Overtime)} · total ${cost(r.Cost)}.`,
      [fte, format, cost][measure](amount), { insight: flow(r) });
  });
  return view(`${current.label} · ${['Closing FTE', 'People', 'Employment cost'][measure]}`,
    [['People', current.Close], ['Closing FTE', fte(current.ClosingTicks)], ['Overtime', cost(current.Overtime)]], rows, 'trend');
}

function incidents([line, window], facts) {
  const group = facts.filter(r => r.Line === line);
  const stops = group.filter(r => r.Kind === 'Stop').map(r => [r.StartMinute,r.EndMinute]);
  const loss = new Set(stops.flatMap(([a, b]) => Array.from({ length: b - a }, (_, i) => a + i))).size;
  const observations = group.filter(r => r.Kind === 'Signal').map(r => [r.Event,r.StartMinute]);
  const events = observations.filter(([, t]) => t >= -[15, 5][window]);
  return view('Evidence around first stop · minutes', [['Line loss', `${loss} min`], ['Raw stops', `${sum(stops.map(([a,b]) => b-a))} min`], ['Precursors', events.length]],
    [...events.map(([name, t]) => row(name, t, `Sensor event ${-t} min before the first stop. Timing alone does not establish cause.`, `${t} min`, { end: t + 0.5 })),
      ...stops.map(([a,b], i) => row(`Stop ${i + 1}`, a, `Closed interval from +${a} to +${b} min. Overlapping minutes count once per line.`, `${b-a} min`, { end: b }))], 'timeline');
}

function plant([hour, mode], facts) {
  const lines = facts.filter(r => r.Hour === hour);
  const peak = Math.max(1, ...lines.map(r => r.Rejects));
  const rows = lines.map(r => {
    const {ProductiveSeconds:seconds, Rejects:rejects, PlannedSeconds:plan} = r;
    if (seconds === null) return row(r.Line, null, 'Heartbeat missing. Do not treat as a stop or include in the ranking.', 'No signal');
    return row(r.Line, mode ? rejects : seconds/plan, `${seconds} productive seconds / ${plan} planned. ${rejects} rejects · ${r.TemperatureC} °C · last pulse ${hour+1}:00 CET.`, mode ? rejects : pct(seconds,plan), { level: mode ? rejects/peak : seconds/plan });
  });
  const known = rows.filter(r => r.value !== null);
  const worst = known.reduce((a,b) => (mode ? a.value > b.value : a.value < b.value) ? a : b);
  worst.worst = true;
  return view(mode ? 'Rejected units' : 'Overall equipment effectiveness', [['Review', worst.name], ['Reading', worst.display], ['Coverage', `${known.length}/6`]], rows, 'grid');
}

const ports = {
  Rotterdam: [4,52], Singapore: [104,1], Dubai: [55,25], Durban: [31,-30], Santos: [-46,-24], Lagos: [3,6],
};
function freight([corridor, cut], facts) {
  const rows = facts.flatMap(r => {
    const {Origin:from,Destination:to,PromiseHours:promise,SlackHours:slack} = r;
    if (corridor && from !== corridor) return [];
    const estimate = cut ? r.RevisionHours : r.EstimateHours;
    const delay = estimate === null ? null : estimate - promise;
    return [row(`${from} → ${to}`, delay, `${r.Shipment} · promise +${promise} h · ETA ${estimate === null ? 'unknown' : `+${estimate} h`} · transfer slack ${slack} h.`, delay === null ? 'Unknown' : delay > 0 ? `+${delay} h late` : 'On time', { from: ports[from], to: ports[to] })];
  });
  const known = rows.filter(r => r.value !== null);
  return view('Destination forecast', [['Late', `${known.filter(r => r.value > 0).length}/${known.length} known`], ['Coverage', pct(known.length, rows.length)], ['Journeys', rows.length]], rows, 'globe');
}

function cocoa([book, shock, currency], facts) {
  const {OpeningTonnes:quantity,FixedUSD:fixed,PriorUSD:previous,MarkUSD:mark,ClosingTonnes:remaining,PriorFX:prior,ClosingFX:closeFX} = facts[book];
  const closing = (shift, rate) => {
    const price = mark + shift;
    return remaining * (price - fixed) * rate;
  };
  const price = mark + [0,100,-100][shock];
  const fx = [closeFX,90,100][currency];
  const open = quantity * (previous - fixed) * prior;
  const move = quantity * (price - previous) * prior;
  const exchange = quantity * (price - fixed) * (fx - prior);
  const volume = (remaining - quantity) * (price - fixed) * fx;
  const close = open + move + exchange + volume;
  const shift = [0,100,-100][shock];
  // Sensitivity: change in closing value if one driver moved from the current selection, others held.
  const tests = [['Price +$100', shift + 100, fx, `Mark $${mark + shift + 100}`], ['Price −$100', shift - 100, fx, `Mark $${mark + shift - 100}`],
    [`EUR/USD 0.90`, shift, 90, 'Rate 0.90'], [`EUR/USD 1.00`, shift, 100, 'Rate 1.00']]
    .map(([name, s, rate, basis]) => [name, closing(s, rate) - close, basis, s, rate]);
  const tornado = tests.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([name, delta, basis, s, rate]) =>
    row(name, delta, `${basis}: closing ${eur(closing(s, rate))} versus ${eur(close)} now (${delta >= 0 ? '+' : '−'}${eur(Math.abs(delta))}). One driver at a time.`, `${delta >= 0 ? '+' : '−'}${eur(Math.abs(delta))}`));
  return view('Long purchase · mark to market', [['Close', eur(close)], ['Daily change', eur(close - open)], ['Open volume', `${remaining} t`]],
    [row('Opening', open, `${quantity} t × ($${previous} − $${fixed}) × ${prior/100}`, eur(open)),
      row('Market price', move, `${quantity} t × ($${price} − $${previous}) × ${prior/100}`, eur(move)),
      row('FX', exchange, `${quantity} t × $${price-fixed} × (${fx/100} − ${prior/100})`, eur(exchange)),
      row('Quantity', volume, `${remaining-quantity} t × $${price-fixed} × ${fx/100}`, eur(volume)),
      row('Closing', close, `${remaining} t × ($${price} − $${fixed}) × ${fx/100}`, eur(close))], 'bridge',
    { insight: { title: 'Sensitivity · change in closing value', chart: 'diverge', rows: tornado } });
}

function models([version, grade], facts) {
  const {ReferencePercent:ref,ObservedPercent:now,Labels:labels,Due:due} = facts.find(r => r.Version===version && r.Grade===grade);
  const drift = Math.abs(now-ref)/100;
  const fleet = facts.map(r => {
    const d = Math.abs(r.ObservedPercent - r.ReferencePercent) / 100;
    return row(`${r.Version} · ${r.Grade === 'All grades' ? 'All' : r.Grade}`, d, `${r.ReferencePercent}% → ${r.ObservedPercent}% input shift · labels ${r.Labels}/${r.Due}. ${d >= 0.2 ? 'Review the mix.' : 'Within the 0.20 review line.'} Input shift is not proof of accuracy loss.`, d.toFixed(2));
  });
  return view('Input mix · reference vs current', [['Total variation', drift.toFixed(2)], ['Labels · model', `${labels}/${due}`], ['Review', drift >= 0.2 ? 'Drift' : 'Stable mix']],
    [ref,100-ref].map((prior,i) => {
      const current = i ? 100-now : now;
      return row(i ? 'High signal' : 'Low signal', current, `${prior}% → ${current}% · ${current-prior} percentage points. Input shift is not proof of accuracy loss.`, `${current}%`, { prior });
    }), 'compare', { insight: { title: 'Fleet drift comparison · total variation', chart: 'diverge', rows: fleet, marker: { value: .2, label: 'Review 0.20' } } });
}

function cars([depot, slot, limit], facts) {
  const threshold = [60,70,80][limit];
  const fleet = facts.filter(r => r.Depot===depot && r.Hour===slot);
  const rows = fleet.map(({Charge:charge, State:status, Vehicle}) => {
    const reason = status === 'Stale' ? 'Unknown' : status !== 'Parked' ? status : charge >= threshold ? 'Ready' : 'Low charge';
    return row(Vehicle, status === 'Stale' ? null : charge, `${status} · ${charge}% last report · threshold ${threshold}%. ${reason === 'Ready' ? 'Eligible for a new pickup.' : 'Excluded from available capacity.'}`, `${reason} · ${charge}%`, { ready: reason === 'Ready' });
  });
  const count = rows.filter(r => r.ready).length;
  const demand = fleet[0].Pickups;
  return view('Battery and dispatch status', [['Eligible', `${count}/${rows.length}`], ['Open pickups', demand], ['Gap', count-demand]], rows, 'charge',
    { marker: { value: threshold, label: `Min ${threshold}%` } });
}

function building([floor, time], facts) {
  const rows = facts.filter(r => r.Floor===floor && r.Hour===time).map(({Room:name,EnergyKWh:kwh,Occupancy:state,Meter}) => {
    return row(name, kwh, `F${floor} · ${name} · ${state} · meter ${Meter} · 15 minute interval.`, `${state} · ${kwh} kWh`, { state });
  });
  const energy = state => sum(rows.filter(r => r.state === state).map(r => r.value));
  const vacant = energy('Vacant');
  return view('Room energy · 15 min', [['Vacant', `${vacant} kWh`], ['Share of known', pct(vacant,vacant+energy('Occupied'))], ['Unknown', `${energy('Unknown')} kWh`]], rows, 'floor');
}

// Campus wards: East, West, North, South hold 83 staffed beds with 6 blocked at 09:00.
// North is Unknown at 09:00 (missing submission), never zero, so the campus total stays incomplete.
function wards([hour, denominator], facts) {
  const rows = facts.filter(r => r.Hour===hour).map(({Ward:name,Occupied:used,Staffed:staffed,Blocked:blocked}) => {
    if (used === null) return row(name,null,'Submission missing. Select 08:00 for the last complete census.', 'Missing');
    const usable = staffed-blocked;
    const base = denominator ? staffed : usable;
    return row(name, 100*used/base, `${used} occupied / ${staffed} staffed · ${blocked} blocked · ${usable-used} usable places left.`, pct(used,base), { spare: usable-used, used, staffed, blocked });
  });
  const known = rows.filter(r => r.value !== null).length;
  return view('Occupancy by ward', [['Available', known < rows.length ? 'Incomplete' : sum(rows.map(r => r.spare))], ['Census', `${known}/${rows.length} wards`], ['Basis', denominator ? 'Staffed' : 'Usable']], rows, 'beds');
}

function supplies([stock, schedule], facts) {
  const days = facts.filter(r => r.Item===stock);
  let balance = days[0].Opening;
  const rows = days.map(({Demand:used,Scheduled,Day}) => {
    const delivery = schedule ? 0 : Scheduled;
    const start = balance;
    balance += delivery-used;
    return row(`Day ${Day}`, balance, `Start ${start} + scheduled ${delivery} − demand ${used} = ${balance} units.`, balance);
  });
  return view('Accommodation supplies · projected close', [['End stock', balance], ['First shortage', rows.find(r => r.value < 0)?.name ?? 'None'], ['Due in', schedule ? 0 : sum(days.map(r=>r.Scheduled))]], rows, 'trend');
}

function retail([category, channel, promo], facts) {
  const sale = facts.find(r => r.Category===category && r.Channel===channel && r.Campaign===promo);
  const gross = sale.Gross;
  const deductions = [sale.Discount,sale.Refund,sale.ProductCost,sale.Service,sale.Fulfilment,sale.Handling];
  const net = gross-deductions[0]-deductions[1];
  const margin = gross-sum(deductions);
  const channels = [...new Set(facts.map(r => r.Channel))].map(name => {
    const s = facts.find(r => r.Category===category && r.Channel===name && r.Campaign===promo);
    const n = s.Gross-s.Discount-s.Refund;
    const m = n-s.ProductCost-s.Service-s.Fulfilment-s.Handling;
    return row(name, m, `${name} · net sales ${eur(n)} · contribution ${eur(m)} · margin ${pct(m,n)}. Same category and campaign.`, `${eur(m)} · ${pct(m,n)}`);
  });
  return view('Closed cohort · receipt', [['Net sales', eur(net)], ['Contribution', eur(margin)], ['Margin', pct(margin,net)]],
    [row('Gross sales',gross,'Sales before discounts and refunds.',eur(gross)),
      ...deductions.map((v,i) => row(['Discount','Refunds','Product cost','Shared service','Fulfilment','Handling'][i],-v,
        i === 3 ? `60% of ${eur(v*5/3)} allocated before channel filtering.` : `Deduct ${eur(v)} once from the sale cohort.`,eur(-v))),
      row('Contribution',margin,'After product and service costs, before corporate overhead.',eur(margin))], 'bridge',
    { insight: { title: 'Contribution by channel · same category and campaign', chart: 'diverge', rows: channels } });
}

import { computeApparentMva, computeUsableBessMwh, evaluateLotEligibility, evaluateSliceWindow } from './v11-data.mjs';
import { evaluateTower, computeTurnCpm, AVIATION_T417_TASKS } from './v12-data.mjs';
import { evaluateFinopsPlan, evaluateMarkdownPlan } from './v15-data.mjs';

// Display names for retail stores (v15-data RETAIL_STORES); the raw store IDs stay the join keys.
const STORE_LABELS = { 'STR-01': 'STR-01 Flagship-North', 'STR-02': 'STR-02 Hub-Central', 'STR-03': 'STR-03 Store-West', 'STR-04': 'STR-04 Store-Harbor' };
function retailMarkdown([moveIdx, surgeIdx]) {
  const isReallocate = moveIdx === 0;
  const markdownPct = moveIdx === 1 ? 30 : 0;
  const stressPct = [0, 10, 25][surgeIdx] ?? 0;
  const plan = evaluateMarkdownPlan({ markdownPct, reallocate: isReallocate, stressPct });
  const clearance30 = evaluateMarkdownPlan({ markdownPct: 30, reallocate: false, stressPct });
  const vsClearance30 = plan.displayedNetEur - clearance30.displayedNetEur;
  const rows = plan.stores.map(s => row(
    STORE_LABELS[s.storeId] ?? s.storeId,
    s.auditState === 'Unknown' ? null : s.usableExportable,
    s.auditState === 'Unknown'
      ? `${s.label} · RFID audit ${s.rfidAuditAgeDays} d (> 30 d limit). Withheld as Unknown; never exported.`
      : `${s.label} · on hand ${s.onHand}u · ringfence ${s.ringfenceTotal}u · exportable ${s.usableExportable}u.`,
    s.auditState === 'Unknown' ? 'Unknown' : `${s.usableExportable}u exportable`,
  ));
  return view('Seasonal cohort margin & ringfences', [
    ['Net margin', eur(plan.displayedNetEur)],
    ['vs -30% promo', `${vsClearance30 >= 0 ? '+' : '−'}${eur(Math.abs(vsClearance30))}`],
    ['Unknown stores', String(plan.unknownStoreCount)],
  ], rows, 'bars');
}

// Scope-2 attribution at 380 gCO2/kWh, PUE 1.34 in DE-West: POD-DE01 (Interactive PTU, 264.0 kW) is 134.4 kgCO2/h;
// POD-DE02 (Batch Spillover PAYG, 277.3 kW) is 141.2 kgCO2/h, the Pin DE-West batch baseline.
// The four-pod reporting estate totals 355.9 kgCO2/h in the Pin DE-West baseline while POD-SE04 stays Unknown (silent PDU), never 0.
function finopsQuota([policyIdx, stressIdx]) {
  const batchRouting = ['shift-se', 'pin-de', 'force-se'][policyIdx] ?? 'shift-se';
  const contextCeiling = ['32k', '64k', '16k'][stressIdx] ?? '32k';
  const stressPct = [0, 15, 30][stressIdx] ?? 0;
  const plan = evaluateFinopsPlan({ batchRouting, contextCeiling, stressPct });
  const rows = plan.pods.map(p => row(
    p.podId,
    p.status === 'Unknown' ? null : p.kvCachePct,
    p.status === 'Unknown'
      ? `${p.regionId} · ${p.sensorId ?? p.podId} silent (> 90 s). KV-cache and kW Unknown; never 0 kW.`
      : `${p.regionId} · KV-cache ${p.kvCachePct}% (${p.usedHbmGb}/80 GB) · SM ${p.smComputePct}% · ${p.scope2KgPerH} kgCO2/h.`,
    p.status === 'Unknown' ? 'Unknown' : `${p.kvCachePct}% KV · ${p.scope2KgPerH} kg/h`,
  ));
  return view('HBM KV-cache roof & Scope-2 routing', [
    ['Spillover', `${eur(plan.spilloverEurPerH)}/h`],
    ['Scope-2', `${plan.batchCarbonKgPerH} kgCO2/h`],
    ['p99 TTFT', `${plan.interactiveTtftMs} ms${plan.sloBreached ? ' breach' : ''}`],
  ], rows, 'charge', { marker: { value: 92, label: '92% KV eviction roof' } });
}

function reinsuranceTower([clause, stress]) {
  const clauseH = clause === '72 h' ? 72 : 168;
  const stressPct = [0, 10, 20][stress] ?? 0;
  const t = evaluateTower({ clauseH, stressPct });
  const rows = t.layers.map(l => row(l.id, l.status === 'Unknown' ? null : l.cededEurM,
    `${l.status} · attaches ${l.attachmentEurM} EUR m net per occurrence · aggregate left ${l.aggregateLeftEurM} EUR m` +
    (l.status === 'Unknown' ? ` · CZ-03 surge unmodelled, headroom ${l.headroomNetEurM} EUR m net` : ''),
    l.status === 'Unknown' ? 'Unknown' : `${l.cededEurM.toFixed(2)} EUR m · ${l.status}`, { state: l.status }));
  return view('Catastrophe tower erosion · EUR m', [['Ceded', `${t.totalCededEurM.toFixed(2)} EUR m`], ['Reinstatement premium', `${t.reinstatementPremEurM.toFixed(2)} EUR m`], ['Net benefit', `${t.netBenefitEurM.toFixed(2)} EUR m`]], rows, 'bars');
}

function aviationTurn([delay, filter]) {
  const delays = delay === 1 ? { catering: 9 } : delay === 2 ? { fuel: 6 } : {};
  const cpm = computeTurnCpm({ delays });
  const all = AVIATION_T417_TASKS.map(t => {
    const c = cpm.tasks[t.taskId];
    return row(t.taskId, c.slackMin, `T-417 · ${c.durationMin} min · ES ${c.esMin} EF ${c.efMin}${c.critical ? ' · critical path' : ''}.`, `${c.slackMin} min slack`, { state: c.critical ? 'Critical' : 'Float' });
  }).filter(r => !filter || r.state === 'Critical');
  const rows = [...all, row('T-438 fuel', null, 'GSE-FUEL-07 silent over 90 s. TOBT Unknown, never on time.', 'Unknown')];
  const delta = cpm.ctotDeltaMin;
  return view('Turnaround critical path · T-417', [['TOBT', cpm.tobtUtc.slice(11, 16) + 'Z'], ['CTOT', `${delta > 0 ? '+' : ''}${delta} min${cpm.compliant ? '' : ' breach'}`], ['Silent assets', 1]], rows, 'bars');
}

function notices([cut, status], facts) {
  const services = facts.filter(r => r.Cut===cut).map(r => [r.Service,r.Status,r.Evidence,r.Offers]);
  const unresolved = services.filter(r => r[1] === 'Conflicting');
  const rows = (status ? unresolved : services).map(([name,state,detail,n]) => row(name,n,detail,`${state} · ${n} offers`,{ state }));
  return view('Civil exercise · notice desk', [['Clarify', unresolved.length], ['Offers', sum(unresolved.map(r => r[3]))], ['Unreported', services.filter(r => r[1] === 'Unknown').length]], rows, 'chips');
}

function gridDispatch([cut, fcrMode], facts) {
  const slice = facts.filter(r => r.Cut === cut);
  const fcrFloorPct = fcrMode ? 40 : 20;
  const usable = computeUsableBessMwh({ soePct: slice[0]?.BessSOE ?? 62, capacityMwh: 20, fcrFloorPct, minHardwareSocPct: 12, dischargeEfficiency: 0.92 });
  const rows = slice.map(r => {
    if (r.ActiveKW === null || r.ReactiveKVAR === null) {
      return row(r.Feeder, null, `${r.Bus} · RTU silent over 5 minutes. Withheld from thermal headroom; never 0 MVA.`, 'Unknown');
    }
    const mva = computeApparentMva(r.ActiveKW / 1000, r.ReactiveKVAR / 1000);
    const rated = r.RatedKVA / 1000;
    const loadPct = Math.round((mva / rated) * 100);
    const orderNote = r.Order !== 'None' ? ` · curtailed ${(r.CurtailedKW / 1000).toFixed(1)} MW (${r.Order})` : '';
    return row(r.Feeder, loadPct, `${r.Bus} · ${(r.ActiveKW / 1000).toFixed(1)} MW active + ${(r.ReactiveKVAR / 1000).toFixed(1)} MVAr reactive = ${mva.toFixed(1)} / ${rated} MVA${orderNote}.`, `${loadPct}% · ${mva.toFixed(1)} MVA`);
  });
  const overloads = rows.filter(r => (r.value ?? 0) >= 100).length;
  return view('Feeder apparent MVA loading', [['Thermal overloads', overloads], ['Usable BESS', `${usable.toFixed(2)} MWh`], ['Silent RTUs', rows.filter(r => r.value === null).length]], rows, 'charge', { marker: { value: 100, label: '100% MVA limit' } });
}

function pharmaRelease([torCapIdx, filterIdx], facts) {
  const maxCumulativeTorHours = torCapIdx ? 16 : 24;
  const lotIds = [...new Set(facts.map(r => r.Lot))];
  const evals = lotIds.map(lotId => {
    const legs = facts.filter(r => r.Lot === lotId).map(r => ({
      legId: r.Leg,
      intervalHours: 1,
      tempsC: [...Array(r.HoursAt5C).fill(4.8), ...Array(r.HoursAt11C).fill(10.8), ...(r.MinDeciC !== null && r.MinDeciC < 20 ? [r.MinDeciC / 10] : [])],
      certValid: r.CertValid === 1,
      gapHours: r.GapMinutes / 60,
    }));
    return evaluateLotEligibility({ lotId, protocol: { minAllowedC: 2, maxAllowedC: 8, mktLimitC: 8, maxCumulativeTorHours, freezeFloorC: 0.5 }, legs });
  });
  const visible = filterIdx ? evals.filter(e => e.state !== 'Eligible') : evals;
  const rows = visible.map(e => row(e.lotId, e.torHours, `${e.state} · ${e.reason}`, e.torHours === null ? 'Unknown (Quarantined)' : `${e.state} · ${e.mktC.toFixed(1)} °C MKT`));
  return view('Biologics lot QP release review', [['Eligible', evals.filter(e => e.state === 'Eligible').length], ['Breaches', evals.filter(e => e.state === 'Breach').length], ['Quarantined', evals.filter(e => e.state.startsWith('Unknown')).length]], rows, 'bars', { marker: { value: maxCumulativeTorHours, label: `TOR cap ${maxCumulativeTorHours} h` } });
}

function telecomSlice([win, pathMode], facts) {
  const slice = facts.filter(r => r.Window === win);
  const spans = [...new Set(slice.map(r => r.Span))].map(id => {
    const sample = slice.find(r => r.Span === id);
    return { id, utilPct: pathMode && id === 'Span-N2' ? 54 : (sample?.SpanUtil ?? 50), queueDelayMs: pathMode && id === 'Span-N2' ? 1.2 : 9.2 };
  });
  const sectors = slice.map(r => ({
    id: r.Sector,
    name: r.Sector,
    spanId: pathMode && r.Span === 'Span-N2' ? 'Span-S1' : r.Span,
    sinrDb: r.SinrDeciDB === null ? null : r.SinrDeciDB / 10,
    prbPct: 60,
    telemetryState: r.SinrDeciDB === null ? 'silent' : 'live',
    maintenanceId: r.Maint === 'None' ? null : r.Maint,
    breachMinutes: r.BreachMin,
    bins: r.SinrDeciDB === null ? [] : pathMode && r.Span === 'Span-N2'
      ? [{ upperMs: 4, count: 400 }, { upperMs: 8, count: 98 }, { upperMs: 12, count: 2 }]
      : [{ upperMs: 4, count: r.Bin4ms }, { upperMs: 8, count: r.Bin8ms }, { upperMs: 16, count: r.Bin16ms }],
  }));
  const ev = evaluateSliceWindow({ slaP99Ms: 10, sectors, spans });
  const rows = ev.sectors.map(s => row(s.name, s.p99Ms, `${s.state} · ${s.faultDomain} · billable ${s.billableBreachMinutes ?? 'withheld'} min.`, s.p99Ms === null ? 'Unknown' : `${s.p99Ms} ms p99`));
  return view('URLLC slice tail latency & fault isolation', [['Pooled p99', ev.summary.networkPooledP99Ms === null ? 'Unknown' : `${ev.summary.networkPooledP99Ms} ms`], ['SLA breaches', ev.summary.slaBreachCount], ['Silent gNodeBs', ev.sectors.filter(s => s.state === 'Unknown').length]], rows, 'bars', { marker: { value: 10, label: '10 ms SLA' } });
}

export function scenario(id, facts = []) {
  const unique = key => [...new Set(facts.map(r => r[key]))];
  const from = (name,key,initial=0,format=String) => {
    const values = unique(key);
    return {...field(name,values.map(format),initial),values};
  };
  const hours = name => from(name,'Hour',0,h => `${String(h).padStart(2,'0')}:00`);
  const bind = (fn,...fields) => [indices => fn(indices.map((i,j) => fields[j].values?.[i] ?? i),facts),...fields];
  switch(id) {
    case '01': return bind(ledger, field('Unit',['All units','Nordic','Central','West'],0), field('Basis',['Signed 2026-11','50% recovery scenario']));
    case '02': {
      const months = unique('month');
      const scopes = facts.filter(r => r.month===months[0]);
      return bind(v => people(v,facts,scopes,months),field('Scope',scopes.map(r => r.label),scopes.findIndex(r => r.path === 'LD01')),field('Month',months,months.length - 1),field('Measure',['FTE','People','Cost']));
    }
    case '03': return bind(incidents,from('Line','Line'),field('Lookback',['15 minutes','5 minutes']));
    case '04': return bind(plant,hours('Replay · CET'),field('Rank by',['OEE','Rejects']));
    case '05': {
      const origins = unique('Origin');
      return bind(freight,{...field('Origin',['All hubs',...origins],1),values:['',...origins]},field('Forecast',['Morning','Evening']));
    }
    case '06': return bind(cocoa,field('Book',facts.map(r=>r.Book)),field('Price per tonne',['Closing mark','+$100','−$100']),field('EUR per USD',['Closing rate','0.90','1.00']));
    case '07': return bind(models,from('Deployment','Version'),from('Grade','Grade'));
    case '08': return bind(cars,from('Depot','Depot'),hours('Replay · CET'),field('Minimum charge',['60%','70%','80%']));
    case '09': return bind(building,from('Floor','Floor'),hours('Interval · CET'));
    case '10': return bind(wards,hours('Census · CET'),field('Capacity',['Usable','Staffed']));
    case '11': return bind(supplies,from('Stock','Item'),field('Shipment',['Include scheduled','Exclude scheduled']));
    case '12': return bind(retail,from('Category','Category'),from('Channel','Channel',1),from('Campaign','Campaign'));
    case '13': return bind(notices,from('Known at · CET','Cut'),field('Show',['All services','Needs clarification']));
    case '16': return bind(gridDispatch,from('SCADA cut · CET','Cut',1),field('FCR reserve floor',['20% baseline','40% winter rule']));
    case '17': return bind(pharmaRelease,field('Protocol TOR cap',['24 hours','16 hours']),field('View',['All lots','Exceptions only']));
    case '18': return bind(telecomSlice,from('TWAMP window · CET','Window',1),field('Metro ring',['Primary Span-N2','Reroute Span-S1']));
    case '19': return bind(reinsuranceTower,from('Hours clause','Clause'),field('Loss stress',['0%','+10%','+20%']));
    case '20': return bind(aviationTurn,field('Task delay',['None','Catering +9 min','Fuel +6 min']),field('Show',['All tasks','Zero-slack only']));
    case '21': return bind(retailMarkdown,field('Merchandising move',['Reallocate 140u','Clearance -30%','Hold full price']),field('BOPIS surge',['0%','+10%','+25%']));
    case '22': return bind(finopsQuota,field('Routing policy',['Shift Batch SE-Central','Pin All DE-West','Force All SE']),field('Context window',['32k baseline','+16k stress','64k roof']));
    default: throw Error('Unknown scenario');
  }
}
