import { mountRehearsal as mount } from '/rehearsal.mjs';
import samples from '/sample-data.mjs';

function mountRehearsal(root,id) {
  const {fields,rows} = samples[id];
  mount(root,id,rows.map(row=>Object.fromEntries(fields.map((f,i)=>[f.name,row[i]]))));
}

export async function verifyRehearsals() {
  const root = document.createElement('div');
  const key = id => `gallery.rehearsal.v1.${id}`;
  const original = ['14', '15'].map(id => [key(id), sessionStorage.getItem(key(id))]);
  const find = selector => root.querySelector(selector);
  const button = label => [...root.querySelectorAll('button')].find(b => b.textContent.startsWith(label));
  function check(ok, message) {
    if (!ok) throw Error(message);
  }
  function expect(text) {
    check(root.textContent.includes(text), `Expected ${text}`);
  }
  function click(...labels) {
    for (const label of labels) {
      const target = button(label);
      check(target && !target.disabled && !target.closest('[inert]'), `Cannot click ${label}`);
      target.click();
    }
  }
  function role(name) {
    const select = find('select');
    select.value = name;
    select.dispatchEvent(new Event('change'));
    check(find('select').value === name, `Cannot switch to ${name}`);
  }
  function input(el, value) {
    el.value = value;
    el.dispatchEvent(new Event('input'));
  }
  function reset() {
    click('Reset demo', 'Confirm reset');
    expect('History · 0 events');
  }
  function approve() {
    click('Save v1', 'Confirm 35', 'Select BR-351', 'Review proposal');
    expect('2 from stock + 2 to buy · €96.00 net');
    check(button('Approve v3').disabled, 'Requester could approve');
    role('Buyer');
    click('Approve v3');
  }

  document.body.append(root);
  try {
    for (const [name] of original) sessionStorage.removeItem(name);
    for (const raw of ['{', 'x'.repeat(24001), '{"role":"InvalidRole"}']) {
      sessionStorage.setItem(key('14'), raw);
      mountRehearsal(root, '14');
      expect('Saved progress unavailable or invalid');
      reset();
      expect('Draft v0');
    }
    role('Buyer');
    expect('Switch to Requester to start');
    check(!find('input'), 'Buyer can edit a request');
    role('Requester');
    approve();
    role('Requester');
    input(find('input'), '6');
    check(find('.rh-split section:last-child').inert, 'Dirty proposal still actionable');
    click('Save v4');
    expect('Approval cleared');
    expect('2 from stock + 4 to buy · €192.00 net');
    check(!button('Submit to demo SAP'), 'Old approval survived revision');
    reset();
    approve();
    click('Submit to demo SAP');
    mountRehearsal(root, '14');
    expect('Outcome unknown');
    check(button('Submit to demo SAP').disabled, 'Timeout allowed resubmission');
    click('Check SAP status');
    expect('DEMO-PR-450021');
    check(button('Submit to demo SAP').disabled && !button('Check SAP status'), 'Receipt is replayable');
    const history = [...root.querySelectorAll('li')].map(li => li.textContent);
    for (const event of ['Submitted DEMO-R104-V3', 'DEMO-PR-450021']) {
      check(history.filter(line => line.includes(event)).length === 1, `Expected one ${event}`);
    }

    mountRehearsal(root, '15');
    const totals = () => [...root.querySelectorAll('.rh-metrics strong')].map(el => el.textContent).join('/');
    check(totals() === '672/700/−28/96.0%', 'Initial totals');
    click('Explain gap', 'Create action');
    role('Shift A lead');
    click('Open K-104', 'Assign to Logistics', 'New ·', 'Q-17', 'Assign to Quality', 'Advance to 14:00');
    expect('Stale · 13:05');
    check(button('13:00').disabled && totals() === '672/700/−28/···', 'Missing hour counted');
    click('Review handover');
    check(button('Send handover').disabled, 'Incomplete handover could be sent');
    click('Cancel', 'Refresh feed');
    expect('Overdue');
    click('Review handover', 'Send handover', 'Review handover');
    check(button('Accept handover').disabled, 'Sending lead could accept');
    click('Cancel');
    role('Shift B lead');
    click('Review handover', 'Accept handover');
    role('Logistics');
    click('Open K-104', 'Request verification');
    role('Shift B lead');
    click('Open K-104', 'Verify K-104');
    mountRehearsal(root, '15');
    expect('Action board · 2 open');
    click('Open K-104');
    expect('Verified by Shift B lead');
    expect('09:00 · 72 good units of 100 planned');
    check(totals() === '776/800/−24/97.0%', 'Final totals');
    click('Cancel');
    reset();
    check(!button('Open K-104') && totals() === '672/700/−28/96.0%', 'Board reset');
    return 'Both rehearsals passed';
  } finally {
    root.remove();
    for (const [name, value] of original) {
      if (value === null) sessionStorage.removeItem(name);
      else sessionStorage.setItem(name, value);
    }
  }
}
