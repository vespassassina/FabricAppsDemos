import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localIndustry } from '../src/industry-data.mjs';
import { controlsFor } from '../src/industry-pages.mjs';
import { mountIndustry } from '../src/industry.mjs';

// The picker and Reset view belong to the local ledger. Connected pages keep their original chips.
const entry = { id: '01', industry: 'Financial services', persona: 'CFO', title: 'Executive Briefing' };

async function markup(model, view) {
  let html = '';
  globalThis.document = {
    createElement: () => ({
      dataset: {}, querySelector: () => ({ after() {} }), querySelectorAll: () => [],
      // Local pages now mount the scenario disclosure (D74b), which builds real nodes.
      append() {}, addEventListener() {},
      set innerHTML(value) { html = value; },
    }),
  };
  try {
    await mountIndustry({ replaceChildren() {} }, entry, view, model);
  } finally {
    delete globalThis.document;
  }
  return html;
}

test('connected executive report renders Month chips only, with no picker or reset', async () => {
  const local = await localIndustry('01');
  const connected = { month: local.month, source: 'Fabric' };
  const [month] = controlsFor('01', 'report', connected);
  assert.equal(month.picker, false);
  assert.deepEqual(month.options, ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
  const html = await markup(connected, 'report');
  assert.equal((html.match(/data-option=/g) ?? []).length, 6);
  assert.doesNotMatch(html, /data-reset|data-picker|data-step|<select/);
});

test('local executive report renders the picker and Reset view', async () => {
  const html = await markup(await localIndustry('01'), 'report');
  assert.match(html, /data-picker="0"/);
  assert.match(html, /data-reset/);
});

test('connected and local Detail keep chip groups without picker or reset', async () => {
  const local = await localIndustry('01');
  for (const model of [local, { month: local.month, source: 'Fabric' }]) {
    assert.doesNotMatch(await markup(model, 'detail'), /data-reset|data-picker|data-step|<select/);
  }
});
