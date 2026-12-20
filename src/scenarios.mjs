const sum = values => values.reduce((a, b) => a + b, 0);
const pct = (n, d) => d ? `${+(100 * n / d).toFixed(1)}%` : 'Unknown';
const signed = n => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
const eur = cents => `€${(cents / 100).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
const row = (name, value, detail, display = value, extra = {}) => ({ name, value, detail, display, ...extra });
const field = (name, options, initial = 0) => ({ name, options, initial });
const view = (title, metrics, rows, chart = 'bars', more = {}) => ({ title, metrics, rows, chart, ...more });

function ledger([unit, period]) {
  const books = [
    ['Nordic', 100, 60, 110, 78], ['Central', 85, 44, 90, 45], ['West', 70, 52, 66, 54],
  ].filter((_, i) => !unit || unit === i + 1);
  const total = col => sum(books.map(b => b[col]));
  const plan = total(1) - total(2);
  const fees = total(3) - total(1) + period * books.length * 2;
  const costs = total(2) - total(4);
  const actual = plan + fees + costs;
  return view('Contribution bridge · €k', [['Actual', actual], ['Gap', actual - plan], ['vs plan', pct(actual - plan, plan)]], [
    row('Plan', plan, `Budget fees ${total(1)} less operating costs ${total(2)}.`),
    row('Fees', fees, books.map(b => `${b[0]} · ${b[1]} → ${b[3] + period * 2}`).join(' / ')),
    row('Operating costs', costs, books.map(b => `${b[0]} · ${b[2]} → ${b[4]}`).join(' / ')),
    row('Actual', actual, `${plan} + (${fees}) + (${costs}) = ${actual} €k.`),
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
  const rows = records.slice(Math.max(0, month - 11), month + 1).map(r => {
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
  const price = mark + [0,10,-10][shock];
  const fx = [closeFX,90,100][currency];
  const open = quantity * (previous - fixed) * prior;
  const move = quantity * (price - previous) * prior;
  const exchange = quantity * (price - fixed) * (fx - prior);
  const volume = (remaining - quantity) * (price - fixed) * fx;
  const close = open + move + exchange + volume;
  const shift = [0,10,-10][shock];
  // Sensitivity: change in closing value if one driver moved from the current selection, others held.
  const tests = [['Price +$10', shift + 10, fx, `Mark $${mark + shift + 10}`], ['Price −$10', shift - 10, fx, `Mark $${mark + shift - 10}`],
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

function notices([cut, status], facts) {
  const services = facts.filter(r => r.Cut===cut).map(r => [r.Service,r.Status,r.Evidence,r.Offers]);
  const unresolved = services.filter(r => r[1] === 'Conflicting');
  const rows = (status ? unresolved : services).map(([name,state,detail,n]) => row(name,n,detail,`${state} · ${n} offers`,{ state }));
  return view('Civil exercise · notice desk', [['Clarify', unresolved.length], ['Offers', sum(unresolved.map(r => r[3]))], ['Unreported', services.filter(r => r[1] === 'Unknown').length]], rows, 'chips');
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
    case '01': return bind(ledger, field('Unit',['All units','Nordic','Central','West'],1), field('Close',['May','June']));
    case '02': {
      const months = unique('month');
      const scopes = facts.filter(r => r.month===months[0]);
      return bind(v => people(v,facts,scopes,months),field('Scope',scopes.map(r => r.label),scopes.findIndex(r => r.path === 'LD01')),field('Month',months,months.indexOf('2025-07')),field('Measure',['FTE','People','Cost']));
    }
    case '03': return bind(incidents,from('Line','Line'),field('Lookback',['15 minutes','5 minutes']));
    case '04': return bind(plant,hours('Replay · CET'),field('Rank by',['OEE','Rejects']));
    case '05': {
      const origins = unique('Origin');
      return bind(freight,{...field('Origin',['All hubs',...origins],1),values:['',...origins]},field('Forecast',['Morning','Evening']));
    }
    case '06': return bind(cocoa,field('Book',facts.map(r=>r.Book)),field('Price per tonne',['Closing mark','+$10','−$10']),field('EUR per USD',['Closing rate','0.90','1.00']));
    case '07': return bind(models,from('Deployment','Version'),from('Grade','Grade'));
    case '08': return bind(cars,from('Depot','Depot'),hours('Replay · CET'),field('Minimum charge',['60%','70%','80%']));
    case '09': return bind(building,from('Floor','Floor'),hours('Interval · CET'));
    case '10': return bind(wards,hours('Census · CET'),field('Capacity',['Usable','Staffed']));
    case '11': return bind(supplies,from('Stock','Item'),field('Shipment',['Include scheduled','Exclude scheduled']));
    case '12': return bind(retail,from('Category','Category'),from('Channel','Channel',1),from('Campaign','Campaign'));
    case '13': return bind(notices,from('Known at · CET','Cut'),field('Show',['All services','Needs clarification']));
    default: throw Error('Unknown scenario');
  }
}
