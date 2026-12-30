const partsRoles = ['Requester', 'Buyer'];
const boardRoles = ['Operator', 'Shift A lead', 'Shift B lead', 'Logistics'];
const outcomes = ['Timeout after create', 'Confirmed', 'Rejected', 'Unresolved'];
const lanes = ['New', 'Assigned', 'Verify', 'Closed'];
const reasons = ['Material wait', 'Quality', 'Other'];
const sample = 'I need a replacement bearing for the Line 4 pump.';
const receipt = 'DEMO-PR-450021';
const signed = value => value > 0 ? `+${value}` : String(value).replace('-', '−');
const hour = index => `${String(index + 6).padStart(2, '0')}:00`;

function node(tag, cls, ...children) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.append(...children);
  return el;
}
const row = (...items) => node('div', 'rh-row', ...items);
const panel = (...items) => node('section', 'rh-panel', ...items);
const title = text => node('h3', '', text);
const text = value => node('p', '', value);
const alert = value => node('strong', 'rh-warning', value);

// Compact progress indicator replacing a duplicate multi-item stepper rail.
function stepper(label, stages, active, doneAll = false) {
  const clamped = Math.max(0, Math.min(stages.length - 1, active));
  const currentName = String(stages[clamped] ?? '').replace(/^\d+\.\s*/, '');
  const rail = node('div', 'rh-stepper rh-progress-compact',
    node('strong', 'rh-progress-step', doneAll ? `Completed ${stages.length} of ${stages.length}` : `Step ${clamped + 1} of ${stages.length}`),
    node('span', 'rh-progress-name', ` · ${currentName}`),
  );
  rail.setAttribute('role', 'status');
  rail.setAttribute('aria-label', label);
  rail.setAttribute('data-rh-progress', 'compact');
  return rail;
}

function stageToWorkflowQueue(expId, entry) {
  try {
    const qKey = `fad.wfQueue.v16.${expId}`;
    const raw = sessionStorage.getItem(qKey);
    const existing = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(existing) ? existing : [];
    const filtered = list.filter(item => item && item.uid !== entry.uid);
    sessionStorage.setItem(qKey, JSON.stringify([entry, ...filtered].slice(0, 24)));
  } catch {
    // Ignore storage quota / sandbox restrictions.
  }
}
const partsStages = ['1. Fault Spec', '2. Candidate Match', '3. Stock & Lead Check', '4. Dry-Run Diff', '5. Rehearsal Staged'];
const boardStages = ['1. Triage WIP Lanes', '2. Dry-Run Rebalance', '3. Handover Logged'];

function button(label, click, enabled = true, primary = false) {
  const el = node('button', primary ? 'rh-primary' : '', label);
  el.type = 'button';
  el.disabled = !enabled;
  el.onclick = click;
  return el;
}

function select(label, values, current, change) {
  const el = node('select');
  for (const value of values) el.append(new Option(value, value, false, current === value));
  el.onchange = () => {
    if (values.includes(el.value)) change(el.value);
  };
  return node('label', '', label, el);
}

function field(label, initial, save, maxLength = 120) {
  const input = node('input');
  input.maxLength = maxLength;
  input.value = initial;
  input.autocomplete = 'off';
  input.oninput = () => {
    input.setCustomValidity('');
    save(input.value.slice(0, maxLength));
  };
  return node('label', 'rh-field', label, input);
}

function invalid(label, message) {
  const input = label.querySelector('input');
  input.setCustomValidity(message);
  input.focus();
  input.reportValidity();
}

function initial(parts) {
  return parts ? {
    role: 'Requester', outcome: outcomes[0], request: sample, quantity: '4', saved: 0,
    version: 0, stage: 'Draft', confirmed: false, selected: false, history: [],
  } : {
    role: 'Operator', clock: 0, created: false, assigned: false, quality: false,
    sent: false, accepted: false, lane: 'New', category: 'All', reason: reasons[0],
    minutes: '15', note: 'Trays arrived late at the station.', result: 'Tray delivery confirmed',
    evidence: 'Next run supplied', history: [],
  };
}

// Only restore this fixture's bounded fields, never markup or executable commands.
function restore(raw, parts, available) {
  const seed = initial(parts);
  if (raw === null) return seed;
  if (raw.length > 24000) throw Error();
  const s = JSON.parse(raw);
  const valid = Object.keys(seed).every(key => typeof s[key] === typeof seed[key]
    && (typeof s[key] !== 'string' || s[key].length <= 120));
  if (!valid || !Array.isArray(s.history) || s.history.length > 64
      || !s.history.every(entry => typeof entry === 'string' && entry.length <= 300)) throw Error();
  if (parts) {
    if (!partsRoles.includes(s.role) || !outcomes.includes(s.outcome)
        || !Number.isInteger(s.version) || s.version < 0 || s.version > 64
        || !Number.isInteger(s.saved) || s.saved < 0 || s.saved > 99
        || !['Draft', 'Clarify', 'Evidence', 'Review', 'Approved', 'Outcome unknown',
          'Rejected', 'Confirmed', 'Stock proposal', 'Steward review'].includes(s.stage)
        || (s.stage !== 'Draft' && !s.saved)
        || (['Review', 'Approved', 'Outcome unknown', 'Confirmed'].includes(s.stage)
          && (!s.selected || !s.confirmed || s.version < 3 || s.saved <= available))) throw Error();
  } else if (!boardRoles.includes(s.role) || ![0, 1, 2].includes(s.clock)
      || !lanes.includes(s.lane) || !reasons.includes(s.reason)
      || !['All', 'Production', 'Quality', 'Logistics', 'Safety'].includes(s.category)
      || (s.assigned && !s.created) || (s.sent && (!s.assigned || !s.quality || s.clock !== 2))
      || (s.accepted && !s.sent) || (s.lane !== 'New' && !s.assigned)
      || (['Verify', 'Closed'].includes(s.lane) && !s.accepted)) throw Error();
  return Object.fromEntries(Object.keys(seed).map(key => [key, s[key]]));
}

export function mountRehearsal(root, id, facts, connected = false) {
  if (!['14', '15'].includes(id)) return;
  const parts = id === '14';
  const [approved, other] = facts;
  if (parts && (approved.Part !== 'BR-351' || approved.ShaftMM !== 35 || approved.Seal !== '2RS' ||
    approved.Approved !== 1 || other.Approved !== 0 || approved.OnHand < approved.Reserved ||
    approved.Reserved < 0 || approved.PriceCents <= 0)) throw Error('Invalid bearing quote');
  if (!parts && (facts.length !== 8 || facts.some((r,i) => r.Hour !== 6+i || r.Good < 0 || r.Planned <= 0))) {
    throw Error('Invalid shift');
  }
  const available = parts ? approved.OnHand-approved.Reserved : 0;
  const money = cents => `€${(cents/100).toFixed(2)}`;
  const price = quantity => money(Math.max(0,quantity-available)*approved.PriceCents);
  const hours = facts.map(r => r.Good);
  const key = connected ? `gallery.lake.${id}.${JSON.stringify(facts)}` : `gallery.rehearsal.v1.${id}`;
  let state, warning = '', selectedLane = 'New';
  const notice = node('p', 'rh-warning');
  notice.role = 'status';
  const status = node('p', 'rh-status');
  status.role = 'status';
  status.tabIndex = -1;
  const body = node('div', 'rh-body');
  root.replaceChildren(notice, status, body);
  try {
    state = restore(sessionStorage.getItem(key), parts, available);
  } catch {
    state = initial(parts);
    warning = 'Saved progress unavailable or invalid. Starting a fresh example.';
  }

  function save() {
    try {
      sessionStorage.setItem(key, JSON.stringify(state));
    } catch {
      warning = 'Tab storage unavailable. Progress will be lost on reload.';
    }
    notice.textContent = warning;
  }

  function commit(event, changes, focus) {
    const time = parts ? '10:00' : state.clock ? '14:00' : '13:10';
    if (event) state.history.push(`${time} · ${state.role} · ${event}`);
    Object.assign(state, changes);
    save();
    render();
    (focus ? body.querySelector(focus) : null)?.focus();
    if (!focus) status.focus();
  }

  function dialog(name, trigger, ...content) {
    const sheet = node('dialog', 'rh-sheet', title(name), ...content);
    sheet.setAttribute('aria-label', name);
    sheet.append(button('Cancel', () => (sheet.close ? sheet.close() : sheet.remove())));
    sheet.onclose = () => {
      sheet.remove();
      trigger.focus();
    };
    body.append(sheet);
    if (typeof sheet.showModal === 'function') sheet.showModal();
    else sheet.setAttribute('open', '');
  }

  function render() {
    const s = state;
    notice.textContent = warning;
    const controls = row(node('strong', '', connected ? 'Fabric data · Local demo actions' : 'Local demo · Scripted examples only'),
      select('Demo role', parts ? partsRoles : boardRoles, s.role, role => commit('', { role }, 'select')),
      button('Reset demo', e => dialog('Discard this tab’s progress?', e.currentTarget,
        button('Confirm reset', () => {
          state = initial(parts);
          warning = '';
          selectedLane = 'New';
          commit('', {});
        }, true, true))));
    body.replaceChildren(controls);
    if (parts) {
      const at = s.stage;
      const active = !s.version || at === 'Steward review' ? 0 : !s.confirmed ? 1 : !s.selected && at === 'Evidence' ? 2
        : ['Review', 'Stock proposal'].includes(at) ? 3 : at === 'Evidence' ? 2 : 4;
      body.append(stepper('Procurement workflow', partsStages, active, at === 'Confirmed'));
    } else {
      body.append(stepper('Shift handover workflow', boardStages, s.sent ? 2 : s.created ? 1 : 0, s.accepted));
    }
    if (s.history.length >= 64) {
      status.textContent = 'Replay limit reached. Reset the demo to continue.';
    } else if (parts) {
      partsDesk(s, controls);
    } else {
      board(s, controls);
    }
    body.append(node('details', '', node('summary', '', `History · ${s.history.length} events`),
      node('ol', '', ...s.history.map(entry => node('li', '', entry)))));
  }

  function partsDesk(s, controls) {
    const requester = s.role === 'Requester';
    const locked = ['Confirmed', 'Outcome unknown', 'Steward review'].includes(s.stage);
    const dirty = s.saved > 0 && s.quantity !== String(s.saved);
    const buy = Math.max(0, s.saved - available);
    const next = s.version + 1;
    const ref = `DEMO-R104-V${s.version}`;
    status.textContent = `Parts desk · NW01 / R-104 · ${s.stage} v${s.version}`;
    if (!locked) controls.append(select('Demo SAP', outcomes, s.outcome,
      outcome => commit('', { outcome }, 'label:nth-of-type(2) select')));
    const request = panel(title('Line 4 · Pump P-04'), text('Operator A · Due 2026-12-21'));
    const evidence = panel(title('Evidence · NW01'), text('2026-12-17 · 10:00 CET · Equipment list E-4'));
    const split = node('div', 'rh-split', request, evidence);
    body.append(split);
    if (!s.version) {
      if (requester) request.append(field('Request', s.request, request => { s.request = request; save(); }));
      else request.append(alert('Switch to Requester to start.'));
    } else request.append(text(s.request));
    if (!locked && requester) {
      const quantity = field('Quantity (EA)', s.quantity, value => {
        s.quantity = value;
        save();
        update.disabled = value === String(s.saved);
        evidence.inert = s.version > 0 && value !== String(s.saved);
        hint.hidden = !evidence.inert;
      }, 2);
      const hint = alert('Save changes before review. Any approval will be cleared.');
      hint.hidden = !dirty;
      const update = button(`Save v${next}`, () => {
        if (!s.request.trim()) return invalid(request.querySelector('label'), 'Enter the sample request.');
        if (!/^[1-9]\d?$/.test(s.quantity)) return invalid(quantity, 'Enter 1 to 99 EA.');
        const match = /bearing/i.test(s.request) && /line\s*4\b/i.test(s.request) && /pump/i.test(s.request);
        const stage = !match ? 'Steward review' : s.confirmed ? 'Evidence' : 'Clarify';
        commit(`Saved v${next} · ${s.quantity} EA${s.stage === 'Approved' ? ' · Approval cleared' : ''}`,
          { stage, saved: Number(s.quantity), version: next, selected: false });
      }, !s.version || dirty, !s.version || dirty);
      request.append(quantity, update);
      if (s.version) {
        request.append(hint);
        evidence.inert = dirty;
      }
    } else request.append(text(`${s.saved} EA`));
    if (!s.version) {
      evidence.append(text('Save the sample request to compare two bearings. No supplier or ERP connection.'));
      return;
    }
    if (s.stage === 'Steward review') {
      evidence.append(alert('No safe match. Material steward review only. No PR.'));
      return;
    }
    evidence.append(text('BR-351 · 35 mm · 2RS · Approved for P-04'),
      s.confirmed ? alert(`${other.Part} excluded · ${other.Seal} seal, not 2RS · ${money(other.PriceCents)} EA`)
        : text(`${other.Part} · ${other.ShaftMM} mm · ${other.Seal} · ${money(other.PriceCents)} EA · No approved link`));
    if (!s.confirmed) {
      evidence.append(title('Confirm the shaft and seal'), text('Sample nameplate · 35 mm / 2RS'),
        button(`Confirm 35 mm / 2RS · Save v${next}`, () => commit(`Confirmed nameplate v${next}`,
          { stage: 'Evidence', confirmed: true, version: next }), requester, true));
      if (!requester) evidence.append(alert('Switch to Requester to confirm.'));
      return;
    }
    request.append(text('Requester confirmed · 35 mm / 2RS'));
    evidence.append(text(`S-21 · ${approved.OnHand} on hand − ${approved.Reserved} reserved = ${available} available`),
      text(`Westfield Supply · C-41 · ${money(approved.PriceCents)} EA · Valid to 2026-12-31`),
      text('Delivery 2026-12-21 · 2 business days · H-08 prior €46.00 only'),
      title(`${s.saved - buy} from stock + ${buy} to buy · ${price(s.saved)} net`));
    if (s.stage === 'Evidence') {
      const version = s.version === 2 ? next : s.version;
      evidence.append(button(s.selected ? 'BR-351 selected' : 'Select BR-351',
        () => commit('', { selected: true }), requester && !s.selected),
      button(buy ? 'Review proposal' : 'Use local stock', () => {
        stageToWorkflowQueue('14', {
          uid: 'DEC-14-R104',
          timestamp: '2026-12-17 10:00 CET',
          entityId: 'BR-351',
          entityLabel: 'BR-351 · Approved bearing (35 mm · 2RS)',
          actionLabel: buy ? `Stage purchase requisition (${buy} EA to buy · ${price(s.saved)})` : `Issue ${s.saved} EA from S-21 local stock`,
          kind: 'rehearsal',
          owner: s.role,
          note: `NW01 / R-104 v${version} · Line 4 Pump P-04`,
          status: 'Staged',
        });
        commit(`Proposed v${version} · BR-351 · ${buy} to buy · ${price(s.saved)}`,
          { version, stage: buy ? 'Review' : 'Stock proposal' });
      }, requester && s.selected, true));
      if (!requester) evidence.append(alert('Switch to Requester to choose a part.'));
    } else if (s.stage === 'Stock proposal') {
      evidence.append(text('Stock proposal only. Nothing reserved. No PR.'));
    } else if (dirty) {
      evidence.append(alert('Requester must save or restore the edited quantity first.'));
    } else if (s.stage === 'Review') {
      evidence.append(title(`Buyer review · v${s.version}`), text('Operator A requested. Buyer approval required.'),
        button(`Approve v${s.version}`, () => commit(`Approved v${s.version} · ${s.saved} EA · ${price(s.saved)}`,
          { stage: 'Approved' }), !requester, true));
      if (requester) evidence.append(alert('Switch to Buyer to approve.'));
    } else if (s.stage === 'Rejected') {
      evidence.append(alert('Demo SAP rejected this version. Revise the quantity as Requester.'));
    } else {
      evidence.append(text(`Reference · ${ref}`), button('Submit to demo SAP', () => {
        const stage = ['Confirmed', 'Rejected'].includes(s.outcome) ? s.outcome : 'Outcome unknown';
        commit(`Submitted ${ref} · ${stage}${stage === 'Confirmed' ? ` · ${receipt}` : ''}`, { stage });
      }, !requester && s.stage === 'Approved', s.stage === 'Approved'));
      if (s.stage === 'Outcome unknown') {
        evidence.append(alert('Do not submit again. Look up the existing reference.'),
          button('Check SAP status', () => s.outcome === 'Unresolved'
            ? commit('No receipt found. Buyer review remains open.', {})
            : commit(`Confirmed · ${receipt}`, { stage: 'Confirmed' }), !requester, true));
        if (s.history.at(-1)?.includes('No receipt')) evidence.append(text('No receipt found. Buyer review remains open.'));
      }
      if (s.stage === 'Confirmed') evidence.append(title(receipt), text('1 submission · 1 receipt for this reference'));
    }
  }

  function board(s, controls) {
    const final = s.clock === 2;
    const counts = hours.slice(0, final ? 8 : 7);
    const good = counts.reduce((sum, value) => sum + value, 0);
    const plan = facts.slice(0,counts.length).reduce((n,r) => n+r.Planned,0);
    const clock = s.clock ? '14:00' : '13:10';
    const cards = [
      ['P-12', 'Label stock', 'Logistics', 'Assigned', 'Logistics · 13:45 · Confirm label stock'],
      ['Q-17', 'Edge marks', 'Quality', s.quality ? 'Assigned' : 'New',
        s.quality ? 'Quality · 14:30 · Review edge sample' : 'Unassigned · Due 14:30'],
      ['S-08', 'Safety brief', 'Safety', 'Closed', 'Briefing recorded'],
    ];
    if (s.created) cards.splice(1, 0, ['K-104', s.reason, 'Production', s.lane,
      s.assigned ? 'Logistics · 14:15 · Confirm tray delivery for the next run.' : 'Unassigned']);
    const open = cards.filter(card => card[3] !== 'Closed');
    const filtered = cards.filter(card => s.category === 'All' || card[2] === s.category);
    status.textContent = `North Works / Line 04 · Shift A · 2026-12-17 · ${clock} CET · Late trays`;
    if (!final) controls.append(button(s.clock ? 'Refresh feed' : 'Advance to 14:00',
      () => commit('', { clock: s.clock + 1 })));
    const metrics = node('div', 'rh-metrics');
    for (const [name, value] of [['Good units', good], ['Plan', plan], ['Gap', signed(good - plan)],
      ['Attainment', s.clock === 1 ? '···' : `${(100 * good / plan).toFixed(1)}%`]]) {
      metrics.append(node('div', '', name, node('strong', name === 'Gap' ? 'rh-warning' : '', value)));
    }
    const strip = node('div', 'rh-hours');
    hours.forEach((value, i) => {
      const active = i < counts.length;
      const cell = button(hour(i), event => inspect(event.currentTarget, i), active);
      cell.append(node('strong', '', active ? value : '···'),
        active && value <= facts[i].Planned*.9 ? alert(`! ${signed(value - facts[i].Planned)}`) : active ? signed(value - facts[i].Planned) : s.clock ? 'Missing' : 'In progress');
      strip.append(cell);
    });
    body.append(metrics, row(title(`Good units per hour · Target ${facts.every(r=>r.Planned===facts[0].Planned) ? facts[0].Planned : 'by hour'}`),
      s.clock === 1 ? alert('Stale · 13:05 · Incomplete at 13:00. Refresh feed.') : text(`As of ${final ? '14:00' : '13:05'}`)),
      strip, row(alert(`09:00 · ${signed(hours[3]-facts[3].Planned)} vs plan`), text(s.created ? s.reason : 'Reason not recorded'),
        button(s.created ? 'Open K-104' : 'Explain gap', e => inspect(e.currentTarget, 3), true, true)),
      row(title(`Action board · ${open.length} open`),
        select('Category', ['All', 'Production', 'Quality', 'Logistics', 'Safety'], s.category,
          category => commit('', { category })), text(`${filtered.length} of ${cards.length} cards`),
        button('Review handover', e => handover(e.currentTarget))));
    const grid = node('div', 'rh-lanes');
    const tabs = node('div', 'rh-tabs');
    for (const lane of lanes) {
      const items = filtered.filter(card => card[3] === lane);
      const name = `${lane} · ${items.length}`;
      const tab = button(name, () => {
        selectedLane = lane;
        render();
        body.querySelector('.rh-tabs [aria-pressed=true]').focus();
      });
      tab.setAttribute('aria-pressed', lane === selectedLane);
      tabs.append(tab);
      const column = panel(node('div', 'rh-lane-head', title(name), node('span', 'kanban-count', String(items.length))));
      if (lane === selectedLane) column.classList.add('rh-active');
      if (!items.length) column.append(text('No items'));
      for (const card of items) {
        const item = button(`${card[0]} · ${card[1]}`, e => inspect(e.currentTarget, card));
        item.append(text(card[4]));
        if (s.clock && card[0] === 'P-12') item.append(alert('Overdue'));
        if (s.accepted && card[0] !== 'S-08') item.append(text('From shift A'));
        column.append(item);
      }
      grid.append(column);
    }
    body.append(tabs, grid);
    if (s.sent) body.append(text(`H-104 · ${s.accepted ? 'Accepted by Shift B' : 'Sent to Shift B'} · P-12 / K-104 / Q-17`));

    function move(event, changes, lane) {
      selectedLane = lane;
      commit(event, { ...changes, category: 'All' });
    }

    function inspect(trigger, source) {
      const card = source === 3 ? cards.find(item => item[0] === 'K-104') : Array.isArray(source) ? source : null;
      const index = card?.[0] === 'K-104' ? 3 : source;
      const content = [text(`Shift A · Line 04 · Demo role: ${s.role}`)];
      const name = card ? `${card[0]} · ${card[3]}` : `${hour(index)}–${hour(index + 1)}`;
      if (typeof index === 'number') {
        content.push(title(`${hour(index)} · ${hours[index]} good units of ${facts[index].Planned} planned`));
      }
      if (card) content.push(text(card[4]));
      if (index === 3) {
        content.push(text('Packaging delay · 15 min · Observation only, not proof of cause.'));
        if (!s.created) {
          const minutes = field('Minutes (optional)', s.minutes, value => { s.minutes = value; save(); }, 2);
          const note = field('Note', s.note, value => { s.note = value; save(); });
          content.push(select('What happened?', reasons, s.reason, reason => { s.reason = reason; save(); }),
            minutes, note, button('Create action', () => {
              if (!/^(?:[0-9]|[1-5][0-9]|60)?$/.test(s.minutes)) return invalid(minutes, 'Enter 0 to 60 minutes.');
              if (s.reason === 'Other' && !s.note.trim()) return invalid(note, 'Enter a reason.');
              stageToWorkflowQueue('15', {
                uid: 'DEC-15-K104',
                timestamp: '2026-12-17 13:10 CET',
                entityId: 'K-104',
                entityLabel: `K-104 · 09:00 Packaging gap (${s.reason})`,
                actionLabel: 'Create & stage K-104 containment card for Shift B handover',
                kind: 'operational',
                owner: s.role,
                note: `${s.reason}${s.minutes ? ` (${s.minutes} min)` : ''} · ${s.note}`,
                status: 'Staged',
              });
              move(`K-104 created · ${s.reason} · ${s.note}`, { created: true }, 'New');
            }, s.role === 'Operator', true));
          if (s.role !== 'Operator') content.push(alert('Switch to Operator to create.'));
        } else {
          content.push(text(`${s.reason}${s.minutes ? ` · ${s.minutes} min` : ''} · ${s.note}`));
        }
      }
      if (card?.[3] === 'New') {
        const k = index === 3;
        const assignment = k ? 'Logistics · 14:15 · Confirm tray delivery for the next run.' : 'Quality · 14:30 · Review edge sample';
        content.push(text(assignment), button(k ? 'Assign to Logistics' : 'Assign to Quality',
          () => move(`${card[0]} assigned · ${assignment}`, k ? { assigned: true, lane: 'Assigned' } : { quality: true }, 'Assigned'),
          s.role === 'Shift A lead', true));
        if (s.role !== 'Shift A lead') content.push(alert('Switch to Shift A lead to assign.'));
      }
      if (index === 3 && s.assigned) {
        if (!s.accepted) content.push(text('Send and accept H-104 before recording the Shift B result.'));
        else if (s.lane === 'Assigned') {
          if (s.role === 'Logistics') {
            const result = field('Result', s.result, value => { s.result = value; save(); });
            content.push(result, button('Request verification', () => s.result.trim()
              ? move(`K-104 result · ${s.result}`, { lane: 'Verify' }, 'Verify')
              : invalid(result, 'Enter the result.'), true, true));
          } else content.push(alert('Switch to Logistics to record the result.'));
        } else {
          content.push(text(`Result · ${s.result}`));
          if (s.lane === 'Closed') content.push(title(`Verified by Shift B lead · ${s.evidence}`));
          else if (s.role === 'Shift B lead') {
            const evidence = field('Evidence or return reason', s.evidence, value => { s.evidence = value; save(); });
            const decide = lane => s.evidence.trim()
              ? move(`K-104 ${lane === 'Closed' ? 'verified' : 'returned'} · ${s.evidence}`, { lane }, lane)
              : invalid(evidence, 'Enter evidence or a reason.');
            content.push(evidence, button('Verify K-104', () => decide('Closed'), true, true),
              button('Return to Assigned', () => decide('Assigned')));
          } else content.push(alert('Switch to Shift B lead to verify.'));
        }
      }
      dialog(name, trigger, ...content);
    }

    function handover(trigger) {
      const content = [title(final ? `${good} of ${plan} · ${signed(good-plan)} · ${(100*good/plan).toFixed(1)}%` : 'Final totals pending')];
      for (const [id, , , , assignment] of s.sent ? cards.slice(0, 3) : open) {
        content.push(button(`${id} · ${assignment}`, event => inspect(event.currentTarget, cards.find(card => card[0] === id))));
      }
      if (s.clock) content.splice(1, 0, alert('P-12 overdue'));
      if (!s.sent) {
        if (!final) content.push(text('Advance to 14:00 and refresh the feed.'));
        if (!s.assigned || !s.quality) content.push(alert('Assign K-104 and Q-17 before sending.'));
        content.push(button('Send handover to Shift B', () => commit('Sent H-104 · P-12 / K-104 / Q-17', { sent: true }),
          final && s.assigned && s.quality && s.role === 'Shift A lead', true));
        if (s.role !== 'Shift A lead') content.push(text('Shift A lead sends the handover.'));
      } else if (!s.accepted) {
        content.push(text('Sent · Shift B lead must accept.'), button('Accept handover',
          () => commit('Accepted H-104', { accepted: true }), s.role === 'Shift B lead', true));
      } else content.push(text('Accepted by Shift B lead · Original open items above.'));
      dialog('H-104 · Shift A to Shift B', trigger, ...content);
    }
  }
  render();
}
