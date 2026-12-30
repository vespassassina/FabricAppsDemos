// D76 Track C behavioural red tests: Quick Switcher and rail (D76a), validated URL scenario deep links (D76b),
// and the offline 10-wave telemetry replay (D76c). Stubs in src/ must fail these on behavioural assertions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalogue } from '../src/catalogue.mjs';
import { pageNames, resolveRoute, rankSwitcherItems, renderStepperRail } from '../src/shell.mjs';
import {
  SCENARIO_QUERY_MAX_LEN, SCENARIO_QUERY_MAX_KEYS, parseScenarioQuery, serializeScenarioQuery,
  buildScenarioHash, formatIgnoredParamsNotice, createScenarioUrlSync,
} from '../src/url-state.mjs';
import {
  STREAMING_EXPERIENCE_IDS, OFFLINE_REPLAY_BADGE, isStreamingExperience, getOfflineWaveFrame, mountOfflineReplay,
} from '../src/offline-waves.mjs';
import { validatePlantStream } from '../src/plant-live.mjs';
import { validateCarStream } from '../src/car-fleet.mjs';
import { validateStream } from '../src/building-twin.mjs';
import { validateWaveFrame } from '../src/twin-stage.mjs';
import { mountSystemTwin } from '../src/system-twins.mjs';
import { galleryAssets } from '../scripts/assets.mjs';
import samples from '../src/sample-data.mjs';
import { withDom, FakeEvent } from './dom-shim.mjs';

const recordsFor = id => {
  const { fields, rows } = samples[id] ?? { fields: [], rows: [] };
  return rows.map(row => Object.fromEntries(fields.map((f, i) => [f.name, row[i]])));
};
const entryOf = id => catalogue.find(e => e.id === id);
const at = index => catalogue[index];
const STREAM_IDS = ['04', '08', '09', '16', '18', '20', '22'];
const WAVES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SWITCHER_GROUPS = ['Home', 'Experiences', 'Surfaces'];

// Searchable text per DESIGN section 6: title, industry, persona, functions, capabilities, chips and surface names.
const tokenize = text => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const searchTokens = e => new Set(tokenize([
  e.title, e.industry, e.persona, ...e.functions, ...e.capabilities,
  e.stream ? 'Stream' : '', e.ontology ? 'Ontology' : '', e.rehearsal ? 'Rehearsal' : '',
  ...(pageNames[e.id] ?? []),
].join(' ')));
const expectedIdsForQuery = query => catalogue
  .filter(e => { const t = searchTokens(e); return tokenize(query).every(q => t.has(q)); })
  .map(e => e.id);

// Switcher item shape assumed for these tests: { group, entry? } with entry being a catalogue entry.
const experienceItems = res => res.items.filter(item => item.group === 'Experiences');
const experienceIds = res => experienceItems(res).map(item => item.entry?.id);

const EXPLORE_SCHEMA = { surface: 'explore', stepsCount: 4, modes: ['ops', 'audit'], stress: { min: -20, max: 30, step: 5 } };
const REPORT_SCHEMA = { surface: 'report', controls: [{ options: ['2026-Q3', '2026-Q4'] }, { options: ['All regions', 'North', 'South'] }] };
const DETAIL_SCHEMA = { ...REPORT_SCHEMA, surface: 'detail' };
const GUIDE_SCHEMA = { surface: 'guide' };

const plain = res => ({ ...res.params });

// ---------------------------------------------------------------------------
// D76a Quick Switcher and Experience sequence rail
// ---------------------------------------------------------------------------

test('D76a rankSwitcherItems on an empty query returns at most 24 non-empty grouped items', () => {
  const res = rankSwitcherItems(catalogue, '', { standalone: false });
  assert.ok(res.items.length > 0, 'empty query lists items');
  assert.ok(res.items.length <= 24, `items capped at 24, got ${res.items.length}`);
  for (const item of res.items) {
    assert.ok(SWITCHER_GROUPS.includes(item.group), `group ${item.group} is one of Home, Experiences, Surfaces`);
  }
  const present = new Set(res.items.map(item => item.group));
  assert.ok(present.has('Home'), 'Home group shown outside standalone');
  assert.ok(present.has('Experiences'), 'Experiences group shown');
  assert.ok(present.has('Surfaces'), 'Surfaces group shown');
});

test('D76a rankSwitcherItems omits the Home group when standalone is true', () => {
  const res = rankSwitcherItems(catalogue, '', { standalone: true });
  assert.ok(res.items.length > 0, 'standalone still lists experiences');
  assert.ok(!res.items.some(item => item.group === 'Home'), 'no Home group in standalone mode');
});

test('D76a exact experience ID ranks first', () => {
  assert.equal(experienceIds(rankSwitcherItems(catalogue, '04'))[0], '04');
  assert.equal(experienceIds(rankSwitcherItems(catalogue, '20'))[0], '20');
});

test('D76a title prefix ranks ahead of substring and token matches', () => {
  assert.equal(experienceIds(rankSwitcherItems(catalogue, 'Hospital'))[0], '10');
  assert.equal(experienceIds(rankSwitcherItems(catalogue, 'Executive'))[0], '01');
});

test('D76a token matching finds experiences by persona, capability and surface names', () => {
  for (const query of ['CFO', 'Ontology', 'Stream', 'Rehearsal', 'Thermal MVA']) {
    const expected = expectedIdsForQuery(query);
    assert.ok(expected.length > 0, `derivation check: "${query}" has catalogue matches`);
    const found = experienceIds(rankSwitcherItems(catalogue, query));
    for (const id of expected) {
      assert.ok(found.includes(id), `"${query}" finds experience ${id}`);
    }
  }
});

test('D76a oversize query is rejected as empty without throwing', () => {
  const res = rankSwitcherItems(catalogue, 'a'.repeat(300));
  assert.equal(res.items.length, 0, 'oversize query yields no items');
});

test('D76a non-matching query returns an empty result with the exact message', () => {
  const res = rankSwitcherItems(catalogue, 'zzznomatch999');
  assert.equal(res.items.length, 0);
  assert.equal(res.emptyMessage, 'No experience matches "zzznomatch999"');
});

test('D76a markup-like query keeps its literal characters in a plain-string empty message', () => {
  const query = '"><img src=x onerror=1>';
  const res = rankSwitcherItems(catalogue, query);
  assert.equal(res.items.length, 0);
  assert.equal(typeof res.emptyMessage, 'string');
  assert.equal(res.emptyMessage, `No experience matches "${query}"`);
});

test('D76a stepper rail renders the middle experience with Prev and Next links keeping the surface and no Home link (D89c)', () => {
  const prev = at(8);
  const next = at(10);
  const html = renderStepperRail(catalogue, at(9), 'report');
  assert.match(html, /^<nav class="exp-stepper-rail" aria-label="Experience sequence"[^>]*>[\s\S]*<\/nav>$/);
  assert.match(html, new RegExp(`<a [^>]*href="#/${prev.slug}/report"[^>]*>← ${prev.id} Prev</a>`));
  assert.ok(!/href="#\/"/.test(html), 'no duplicate Home link in the stepper rail (D89c single-bar navigation)');
  assert.match(html, new RegExp(`<a [^>]*href="#/${next.slug}/report"[^>]*>${next.id} Next →</a>`));
  assert.ok(!html.includes('?'), 'rail carries no query string');
});

test('D76a stepper rail normalises ask and connections to explore', () => {
  const prev = at(8);
  const html = renderStepperRail(catalogue, at(9), 'ask');
  assert.match(html, new RegExp(`href="#/${prev.slug}/explore"`));
  assert.ok(!html.includes('/ask'), 'ask surface is not carried into the rail');
});

test('D76a stepper rail renders Prev as aria-disabled text on experience 01, never a link or a wrap', () => {
  const html = renderStepperRail(catalogue, at(0), 'explore');
  assert.match(html, /<span [^>]*aria-disabled="true"[^>]*>← Prev<\/span>/);
  assert.ok(!/<a [^>]*>← Prev<\/a>/.test(html), 'Prev is not a link on 01');
  assert.ok(!html.includes(`#/${at(19).slug}/`), 'Prev does not wrap to 20');
  assert.match(html, new RegExp(`<a [^>]*href="#/${at(1).slug}/explore"[^>]*>02 Next →</a>`));
});

test('D76a stepper rail wraps Next on experience 22 to a 01 Start link, never a disabled Next (D89c)', () => {
  const html = renderStepperRail(catalogue, at(21), 'explore');
  const wrap = /<a [^>]*>01 Start →<\/a>/.exec(html)?.[0] ?? '';
  assert.ok(wrap, 'a "01 Start →" link ends the sequence on 22');
  assert.match(wrap, /exp-step-wrap/, 'the wrap link carries the exp-step-wrap class');
  assert.match(wrap, /href="#\/executive\/explore"/, 'the wrap link targets 01 on the same surface');
  assert.ok(!/aria-disabled="true"[^>]*>Next →/.test(html), 'Next is never disabled on 22');
  assert.match(html, new RegExp(`<a [^>]*href="#/${at(20).slug}/explore"[^>]*>← 21 Prev</a>`));
});

test('D76a stepper rail returns an empty string in standalone mode', () => {
  assert.equal(renderStepperRail(catalogue, at(9), 'report', { standalone: true }), '');
});

test('D76a index.html has the switcher trigger and the combobox dialog with no inline styles', async () => {
  const html = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
  const trigger = /<[^>]*data-open-switcher[^>]*>/.exec(html)?.[0] ?? '';
  assert.ok(trigger, 'trigger [data-open-switcher] exists');
  assert.match(trigger, /aria-label="Search experiences"/);
  const dialog = /<dialog id="quick-switcher"[\s\S]*?<\/dialog>/.exec(html)?.[0] ?? '';
  assert.ok(dialog, 'dialog#quick-switcher exists');
  assert.match(dialog, /role="combobox"[^>]*aria-controls="qs-listbox"|aria-controls="qs-listbox"[^>]*role="combobox"/);
  assert.match(dialog, /id="qs-listbox"[^>]*role="listbox"|role="listbox"[^>]*id="qs-listbox"/);
  assert.equal((dialog.match(/\sstyle=/g) ?? []).length, 0, 'no inline style attributes in the switcher');
});

test('D76a packaging lists url-state.mjs and offline-waves.mjs as gallery assets', () => {
  const names = galleryAssets().map(([name]) => name);
  assert.ok(names.includes('url-state.mjs'), 'url-state.mjs is packaged');
  assert.ok(names.includes('offline-waves.mjs'), 'offline-waves.mjs is packaged');
});

// ---------------------------------------------------------------------------
// D76b validated URL scenario deep links
// ---------------------------------------------------------------------------

test('D76b resolveRoute returns exactly home for empty and root hashes', () => {
  assert.deepEqual(resolveRoute(catalogue, ''), { view: 'home' });
  assert.deepEqual(resolveRoute(catalogue, '#/'), { view: 'home' });
});

test('D76b resolveRoute returns view and entry with no query key when the hash has no query', () => {
  assert.deepEqual(resolveRoute(catalogue, '#/executive/explore'), { view: 'explore', entry: entryOf('01') });
});

test('D76b resolveRoute keeps the scenario query for an explore deep link', () => {
  const grid = at(15);
  assert.equal(grid.id, '16', 'grid slug maps to experience 16');
  assert.deepEqual(
    resolveRoute(catalogue, `#/${grid.slug}/explore?step=2&stress=15`),
    { view: 'explore', entry: grid, query: 'step=2&stress=15' },
  );
});

test('D76b resolveRoute keeps the scenario query for a report deep link', () => {
  assert.deepEqual(
    resolveRoute(catalogue, '#/executive/report?c0=1'),
    { view: 'report', entry: entryOf('01'), query: 'c0=1' },
  );
});

test('D76b resolveRoute resolves an oversize query so the page can drop it and report the count', async () => {
  const query = 'c0=1&' + 'x=y&'.repeat(60) + 'x=y';
  const hash = `#/executive/report?${query}`;
  assert.ok(hash.length <= 2048, 'hash is within the bounded cap');
  assert.ok(query.length > SCENARIO_QUERY_MAX_LEN, 'query exceeds the 128 character cap');
  const res = resolveRoute(catalogue, hash);
  assert.deepEqual(res, { view: 'report', entry: entryOf('01'), query });
  const parsed = parseScenarioQuery(res.query, REPORT_SCHEMA);
  assert.equal(Object.keys(parsed.params).length, 0, 'oversize query yields no params');
  assert.ok(parsed.ignoredCount >= 1, 'oversize query is counted as ignored');
  assert.equal(formatIgnoredParamsNotice(parsed.ignoredCount), `Ignored ${parsed.ignoredCount} link parameters`);
});

test('D76b resolveRoute rejects an extra path segment as not-found', () => {
  assert.deepEqual(resolveRoute(catalogue, '#/executive/explore/extra?step=1'), { view: 'not-found' });
});

test('D76b parseScenarioQuery returns a null-prototype params object', () => {
  const res = parseScenarioQuery('step=1', EXPLORE_SCHEMA);
  assert.equal(Object.getPrototypeOf(res.params), null);
  assert.equal(res.params.step, 1);
});

test('D76b parseScenarioQuery rejects oversize queries of 129 and 5000 characters', () => {
  for (const raw of ['step=1&' + 'z'.repeat(122), 'step=1&' + 'z'.repeat(4993)]) {
    const res = parseScenarioQuery(raw, EXPLORE_SCHEMA);
    assert.equal(Object.keys(res.params).length, 0, `query of ${raw.length} chars yields no params`);
    assert.ok(res.ignoredCount >= 1, `query of ${raw.length} chars is counted`);
  }
});

test('D76b parseScenarioQuery drops everything when more than 6 keys are present', () => {
  const res = parseScenarioQuery('step=1&mode=a&stress=5&c0=0&c1=0&c2=0&c3=0', EXPLORE_SCHEMA);
  assert.equal(SCENARIO_QUERY_MAX_KEYS, 6);
  assert.equal(Object.keys(res.params).length, 0);
  assert.equal(res.ignoredCount, 7);
});

test('D76b parseScenarioQuery never assigns prototype-pollution keys', () => {
  const res = parseScenarioQuery('__proto__=polluted&constructor=bad&prototype=bad', EXPLORE_SCHEMA);
  assert.equal(Object.prototype.polluted, undefined, 'Object.prototype is not polluted');
  assert.equal(res.params.__proto__, undefined);
  assert.equal(res.params.constructor, undefined);
  assert.equal(res.params.prototype, undefined);
  assert.equal(res.ignoredCount, 3);
});

test('D76b parseScenarioQuery drops unknown keys, duplicates, empty values and over-long values with counts', () => {
  const unknown = parseScenarioQuery('foo=bar&evil=1', EXPLORE_SCHEMA);
  assert.deepEqual(plain(unknown), {});
  assert.equal(unknown.ignoredCount, 2);

  const duplicate = parseScenarioQuery('step=1&step=2', EXPLORE_SCHEMA);
  assert.equal(duplicate.params.step, 1, 'first occurrence is kept');
  assert.equal(duplicate.ignoredCount, 1, 'duplicate is counted');

  const empty = parseScenarioQuery('step=', EXPLORE_SCHEMA);
  assert.deepEqual(plain(empty), {});
  assert.equal(empty.ignoredCount, 1);

  const long = parseScenarioQuery(`mode=${'a'.repeat(25)}`, EXPLORE_SCHEMA);
  assert.deepEqual(plain(long), {});
  assert.equal(long.ignoredCount, 1);
});

test('D76b parseScenarioQuery drops every markup or encoded payload and counts each one', () => {
  for (const raw of ['mode=<script>', 'mode=%3Csvg%2Fonload%3D1%3E', 'mode=a%20b', 'mode="quote"']) {
    const res = parseScenarioQuery(raw, EXPLORE_SCHEMA);
    assert.deepEqual(plain(res), {}, `${raw} is dropped`);
    assert.equal(res.ignoredCount, 1, `${raw} is counted`);
  }
});

test('D76b parseScenarioQuery clamps and snaps explore numeric levers', () => {
  assert.equal(parseScenarioQuery('step=99', EXPLORE_SCHEMA).params.step, 3);
  assert.equal(parseScenarioQuery('step=-4', EXPLORE_SCHEMA).params.step, 0);
  const badStep = parseScenarioQuery('step=abc', EXPLORE_SCHEMA);
  assert.equal(Object.keys(badStep.params).length, 0);
  assert.equal(badStep.ignoredCount, 1);

  assert.equal(parseScenarioQuery('stress=95', EXPLORE_SCHEMA).params.stress, 30);
  assert.equal(parseScenarioQuery('stress=-50', EXPLORE_SCHEMA).params.stress, -20);
  assert.equal(parseScenarioQuery('stress=13', EXPLORE_SCHEMA).params.stress, 15);
  const badStress = parseScenarioQuery('stress=nan', EXPLORE_SCHEMA);
  assert.equal(Object.keys(badStress.params).length, 0);
  assert.equal(badStress.ignoredCount, 1);
});

test('D76b parseScenarioQuery accepts only known explore modes', () => {
  assert.equal(parseScenarioQuery('mode=audit', EXPLORE_SCHEMA).params.mode, 'audit');
  const unknown = parseScenarioQuery('mode=unknown', EXPLORE_SCHEMA);
  assert.equal(Object.keys(unknown.params).length, 0);
  assert.equal(unknown.ignoredCount, 1);
});

test('D76b parseScenarioQuery validates report controls by option token or index and clamps indexes', () => {
  assert.equal(parseScenarioQuery('c1=North', REPORT_SCHEMA).params.c1, 'North');
  assert.equal(parseScenarioQuery('c1=0', REPORT_SCHEMA).params.c1, 'All regions');
  assert.equal(parseScenarioQuery('c1=99', REPORT_SCHEMA).params.c1, 'South');
  assert.equal(parseScenarioQuery('c1=-3', REPORT_SCHEMA).params.c1, 'All regions');
  assert.equal(parseScenarioQuery('c0=-3', REPORT_SCHEMA).params.c0, '2026-Q3');
  const outOfRange = parseScenarioQuery('c2=0', REPORT_SCHEMA);
  assert.equal(Object.keys(outOfRange.params).length, 0);
  assert.equal(outOfRange.ignoredCount, 1);
});

test('D76b parseScenarioQuery validates detail controls with the same rules', () => {
  assert.equal(parseScenarioQuery('c1=South', DETAIL_SCHEMA).params.c1, 'South');
  assert.equal(parseScenarioQuery('c1=99', DETAIL_SCHEMA).params.c1, 'South');
});

test('D76b parseScenarioQuery drops every parameter on a guide surface and counts them', () => {
  const res = parseScenarioQuery('step=1&c0=0', GUIDE_SCHEMA);
  assert.deepEqual(plain(res), {});
  assert.equal(res.ignoredCount, 2);
});

test('D76b serializeScenarioQuery and buildScenarioHash omit defaults and produce a clean hash', () => {
  const defaults = { step: 0, mode: 'ops', stress: 0 };
  assert.equal(buildScenarioHash('building', 'explore', defaults, defaults), '#/building/explore');
  assert.equal(serializeScenarioQuery(defaults, defaults), '');
});

test('D76b explore scenario round-trips through serialize and parse within the length and key caps', () => {
  const defaults = { step: 0, mode: 'ops', stress: 0 };
  const state = { step: 2, mode: 'audit', stress: 15 };
  const query = serializeScenarioQuery(state, defaults);
  assert.ok(query.length <= SCENARIO_QUERY_MAX_LEN);
  assert.ok(query.split('&').length <= SCENARIO_QUERY_MAX_KEYS);
  assert.deepEqual(plain(parseScenarioQuery(query, EXPLORE_SCHEMA)), state);
  const hash = buildScenarioHash('building', 'explore', state, defaults);
  assert.ok(hash.startsWith('#/building/explore?'));
  assert.deepEqual(plain(parseScenarioQuery(hash.slice(hash.indexOf('?') + 1), EXPLORE_SCHEMA)), state);
});

test('D76b report scenario round-trips multi-word options through serialize and parse', () => {
  const defaults = { c0: '2026-Q3', c1: 'North' };
  const state = { c0: '2026-Q4', c1: 'All regions' };
  const query = serializeScenarioQuery(state, defaults);
  assert.ok(query.length <= SCENARIO_QUERY_MAX_LEN);
  assert.ok(query.split('&').length <= SCENARIO_QUERY_MAX_KEYS);
  assert.deepEqual(plain(parseScenarioQuery(query, REPORT_SCHEMA)), state);
});

test('D76b formatIgnoredParamsNotice reports counts without echoing rejected input', () => {
  assert.equal(formatIgnoredParamsNotice(0), '');
  assert.equal(formatIgnoredParamsNotice(3), 'Ignored 3 link parameters');
});

test('D76b createScenarioUrlSync coalesces rapid schedules into one replaceState and never pushState', async () => {
  const calls = { replace: [], push: [] };
  const historyObj = {
    replaceState: (...args) => calls.replace.push(args),
    pushState: (...args) => calls.push.push(args),
  };
  const locationObj = { pathname: '/', search: '', hash: '' };
  const sync = createScenarioUrlSync({ delayMs: 25, historyObj, locationObj });
  try {
    sync.schedule('#/executive/explore?step=1');
    sync.schedule('#/executive/explore?step=2');
    sync.schedule('#/executive/explore?step=3');
    await new Promise(resolve => setTimeout(resolve, 80));
    assert.equal(calls.replace.length, 1, 'one replaceState after the debounce window');
    assert.ok(calls.replace[0].some(arg => String(arg).endsWith('#/executive/explore?step=3')), 'last scheduled hash wins');
    assert.equal(calls.push.length, 0, 'pushState is never used');
  } finally {
    sync.dispose();
  }
});

test('D76b createScenarioUrlSync dispose cancels pending writes', async () => {
  const calls = { replace: [], push: [] };
  const historyObj = {
    replaceState: (...args) => calls.replace.push(args),
    pushState: (...args) => calls.push.push(args),
  };
  const locationObj = { pathname: '/', search: '', hash: '' };
  // Positive control: an undisposed instance must write, so the zero-write check below is meaningful.
  const control = createScenarioUrlSync({ delayMs: 25, historyObj, locationObj });
  try {
    control.schedule('#/executive/explore?step=4');
    await new Promise(resolve => setTimeout(resolve, 80));
    assert.equal(calls.replace.length, 1, 'control instance writes once after the debounce');
  } finally {
    control.dispose();
  }
  calls.replace.length = 0;
  const sync = createScenarioUrlSync({ delayMs: 25, historyObj, locationObj });
  sync.schedule('#/executive/explore?step=1');
  sync.dispose();
  await new Promise(resolve => setTimeout(resolve, 80));
  assert.equal(calls.replace.length, 0, 'no write after dispose');
  assert.equal(calls.push.length, 0);
});

test('D76b mountSystemTwin on grid applies initialScenario and reports lever changes', async () => {
  await withDom({}, async doc => {
    const root = doc.createElement('section');
    doc.body.appendChild(root);
    const changes = [];
    const dispose = mountSystemTwin(root, '16', recordsFor('16'), {
      initialScenario: { step: 2, stress: 15 },
      onScenarioChange: state => changes.push(state),
    });
    try {
      const slider = root.querySelector('.tw-slider');
      assert.ok(slider, 'step slider is rendered');
      assert.equal(slider.value, '2', 'step slider starts at the scenario step');
      const stress = root.querySelector('[data-stress-slider]');
      assert.ok(stress, 'stress slider is rendered');
      assert.equal(stress.value, '15', 'stress slider starts at the scenario stress');
      slider.value = '3';
      slider.dispatchEvent(new FakeEvent('input', { bubbles: true }));
      assert.ok(changes.length >= 1, 'onScenarioChange fires on a lever change');
      assert.equal(changes.at(-1).step, 3);
    } finally {
      dispose?.();
    }
  });
});

// ---------------------------------------------------------------------------
// D76c offline 10-wave telemetry replay
// ---------------------------------------------------------------------------

test('D76c isStreamingExperience is true only for the six streaming experiences', () => {
  const ids = catalogue.map(e => e.id).filter(id => isStreamingExperience(id));
  assert.deepEqual(ids, STREAM_IDS);
  assert.deepEqual([...STREAMING_EXPERIENCE_IDS], STREAM_IDS);
  for (const bad of [undefined, null, 4, '4', '21', '', 'aviation']) {
    assert.equal(isStreamingExperience(bad), false, `${String(bad)} is not streaming`);
  }
});

test('D76c getOfflineWaveFrame is deterministic and rejects out-of-range waves', () => {
  for (const id of STREAM_IDS) {
    for (const wave of WAVES) {
      const first = getOfflineWaveFrame(id, wave);
      assert.equal(typeof first, 'object');
      assert.notEqual(first, null, `${id} wave ${wave} is a frame`);
      assert.deepEqual(getOfflineWaveFrame(id, wave), first, `${id} wave ${wave} is deterministic`);
    }
    for (const bad of [0, 11, '1', NaN]) {
      assert.throws(() => getOfflineWaveFrame(id, bad), Error, `${id} rejects wave ${String(bad)}`);
    }
  }
});

test('D76c plant 04 frames pass validatePlantStream and Line03 is never reported live', () => {
  for (const wave of WAVES) {
    const frame = getOfflineWaveFrame('04', wave);
    assert.doesNotThrow(() => validatePlantStream(frame), `wave ${wave} is a valid plant stream`);
    const line03 = frame.rows.filter(row => row.EntityId === 'Line03');
    assert.ok(line03.length > 0, 'Line03 rows exist');
    for (const row of line03) {
      assert.notEqual(row.State, 'live', `wave ${wave} Line03 ${row.Metric} is not live`);
    }
  }
});

test('D76c car 08 frames pass validateCarStream with Car07 silent and Car05 unknown with null Value', () => {
  for (const wave of WAVES) {
    const frame = getOfflineWaveFrame('08', wave);
    assert.doesNotThrow(() => validateCarStream(frame), `wave ${wave} is a valid car stream`);
    const car07 = frame.rows.filter(row => row.EntityId === 'Car07');
    const car05 = frame.rows.filter(row => row.EntityId === 'Car05');
    assert.ok(car07.length > 0 && car05.length > 0, 'Car07 and Car05 rows exist');
    for (const row of car07) assert.equal(row.State, 'silent', `wave ${wave} Car07 is silent`);
    for (const row of car05) {
      assert.equal(row.State, 'unknown', `wave ${wave} Car05 is unknown`);
      assert.equal(row.Value, null, `wave ${wave} Car05 carries no zero`);
    }
  }
});

test('D76c building 09 frames pass validateStream with R203 silent and R202 occupancy unknown', () => {
  for (const wave of WAVES) {
    const frame = getOfflineWaveFrame('09', wave);
    assert.doesNotThrow(() => validateStream(frame), `wave ${wave} is a valid building stream`);
    const r203 = frame.rows.filter(row => row.EntityId === 'R203');
    assert.ok(r203.length > 0 && r203.every(row => row.State === 'silent' && row.SilentSec > 60), `wave ${wave} R203 is silent`);
    const r202Occupancy = frame.rows.find(row => row.EntityId === 'R202' && row.Metric === 'occupied');
    assert.ok(r202Occupancy, 'R202 occupancy row exists');
    assert.equal(r202Occupancy.State, 'unknown');
    assert.equal(r202Occupancy.Value, null);
  }
});

const WAVE_VALIDATED = [
  ['16', 'grid', ['F-14', 'FDR-06']],
  ['18', 'telecom', ['MW-409', 'GNB-09']],
  ['20', 'aviation', ['GSE-FUEL-07']],
];
for (const [id, domain, silentAssets] of WAVE_VALIDATED) {
  test(`D76c ${id} frames pass validateWaveFrame(${domain}) with silent assets carrying null Value`, () => {
    for (const wave of WAVES) {
      const frame = getOfflineWaveFrame(id, wave);
      assert.doesNotThrow(() => validateWaveFrame(frame, domain), `wave ${wave} is a valid ${domain} frame`);
      for (const asset of silentAssets) {
        const row = frame.rows.find(r => (r.EntityId ?? r.DeviceId) === asset);
        assert.ok(row, `wave ${wave} carries ${asset}`);
        assert.equal(row.Value, null, `wave ${wave} ${asset} carries no value`);
        assert.equal(row.State, 'silent', `wave ${wave} ${asset} is silent`);
      }
    }
  });
}

test('D76c mountOfflineReplay renders nothing when connected or for a non-streaming experience', async () => {
  await withDom({}, async doc => {
    const connected = doc.createElement('section');
    doc.body.appendChild(connected);
    const replayConnected = mountOfflineReplay(connected, { id: '16', connected: true });
    assert.ok(connected.querySelector('[data-offline-replay]') === null, 'connected renders nothing');
    replayConnected?.dispose?.();

    for (const id of ['01', '02', '19']) {
      const host = doc.createElement('section');
      doc.body.appendChild(host);
      const replay = mountOfflineReplay(host, { id, connected: false });
      assert.ok(host.querySelector('[data-offline-replay]') === null, `${id} renders nothing`);
      replay?.dispose?.();
    }
  });
});

test('D76c mountOfflineReplay renders the badge, controls, readout and no inline style or em dash', async () => {
  await withDom({}, async doc => {
    const host = doc.createElement('section');
    doc.body.appendChild(host);
    const replay = mountOfflineReplay(host, { id: '16', connected: false });
    try {
      const root = host.querySelector('[data-offline-replay="16"]');
      assert.ok(root, 'replay root carries data-offline-replay="16"');
      assert.equal(OFFLINE_REPLAY_BADGE, 'Recorded replay (offline) · Synthetic · Not connected to Fabric');
      assert.ok(root.textContent.includes(OFFLINE_REPLAY_BADGE), 'exact badge text is shown');
      assert.doesNotMatch(root.textContent.trim(), /^Live\b/);
      const play = root.querySelector('[data-replay-play]');
      assert.ok(play, 'Play button exists');
      assert.equal(play.getAttribute('aria-pressed'), 'false');
      assert.ok(root.querySelector('[data-replay-step]'), 'Step wave button exists');
      const range = root.querySelector('[data-replay-wave]');
      assert.ok(range, 'wave slider exists');
      assert.equal(range.getAttribute('type'), 'range');
      assert.equal(range.getAttribute('min'), '1');
      assert.equal(range.getAttribute('max'), '10');
      assert.equal(range.getAttribute('step'), '1');
      assert.equal(range.getAttribute('aria-valuetext'), 'Wave 1 of 10');
      assert.ok(root.textContent.includes('F-14: Unknown'), 'F-14 readout is Unknown');
      assert.ok(root.textContent.includes('FDR-06: Unknown'), 'FDR-06 readout is Unknown');
      assert.equal(root.querySelectorAll('[style]').length, 0, 'no inline style attributes');
      assert.ok(!root.textContent.includes('\u2014'), 'no em dash');
    } finally {
      replay.dispose();
    }
  });
});

test('D76c Step wave advances to wave 2 and calls onWaveFrame with the wave 2 frame', async () => {
  await withDom({}, async doc => {
    const host = doc.createElement('section');
    doc.body.appendChild(host);
    const frames = [];
    const replay = mountOfflineReplay(host, { id: '16', connected: false, onWaveFrame: (frame, wave) => frames.push([frame, wave]) });
    try {
      const root = host.querySelector('[data-offline-replay="16"]');
      root.querySelector('[data-replay-step]').click();
      assert.equal(root.querySelector('[data-replay-wave]').getAttribute('aria-valuetext'), 'Wave 2 of 10');
      assert.equal(frames.at(-1)[1], 2);
      assert.deepEqual(frames.at(-1)[0], getOfflineWaveFrame('16', 2));
    } finally {
      replay.dispose();
    }
  });
});

test('D76c scrubbing backwards from wave 5 to wave 2 on a mounted grid twin does not throw', async () => {
  await withDom({}, async doc => {
    const twinRoot = doc.createElement('section');
    doc.body.appendChild(twinRoot);
    const dispose = mountSystemTwin(twinRoot, '16', recordsFor('16'), { suppressLiveStrip: true });
    const host = doc.createElement('section');
    doc.body.appendChild(host);
    const replay = mountOfflineReplay(host, { id: '16', connected: false });
    try {
      // Identity check, not assert.equal: a failing DOM diff would inspect the whole cyclic shim document and stall.
      assert.ok(twinRoot.querySelector('[data-twin-stream]') === null, 'no live strip on the twin');
      assert.ok(host.querySelector('[data-offline-replay]'), 'replay is mounted beside the twin');
      const range = host.querySelector('[data-replay-wave]');
      const scrub = value => {
        range.value = String(value);
        range.dispatchEvent(new FakeEvent('input', { bubbles: true }));
      };
      scrub(5);
      assert.equal(range.getAttribute('aria-valuetext'), 'Wave 5 of 10');
      assert.doesNotThrow(() => scrub(2), 'backward seek does not throw Out-of-order telemetry wave');
      assert.equal(range.getAttribute('aria-valuetext'), 'Wave 2 of 10');
    } finally {
      replay.dispose();
      dispose?.();
    }
  });
});

test('D76c Play auto-advances to wave 10 and stops there', async () => {
  await withDom({}, async doc => {
    const host = doc.createElement('section');
    doc.body.appendChild(host);
    const replay = mountOfflineReplay(host, { id: '16', connected: false, intervalMs: 15 });
    try {
      const root = host.querySelector('[data-offline-replay="16"]');
      const play = root.querySelector('[data-replay-play]');
      play.click();
      assert.equal(play.textContent, 'Pause');
      assert.equal(play.getAttribute('aria-pressed'), 'true');
      for (let i = 0; i < 300 && replay.isPlaying(); i++) {
        await new Promise(resolve => setTimeout(resolve, 5));
      }
      assert.equal(replay.isPlaying(), false, 'playback stopped at the end');
      assert.equal(root.querySelector('[data-replay-wave]').getAttribute('aria-valuetext'), 'Wave 10 of 10');
      assert.equal(play.getAttribute('aria-pressed'), 'false');
      assert.equal(play.textContent, 'Play');
      await new Promise(resolve => setTimeout(resolve, 60));
      assert.equal(root.querySelector('[data-replay-wave]').getAttribute('aria-valuetext'), 'Wave 10 of 10', 'no wave past 10');
    } finally {
      replay.dispose();
    }
  });
});

test('D76c dispose while playing stops the timer so no further waves fire', async () => {
  await withDom({}, async doc => {
    const host = doc.createElement('section');
    doc.body.appendChild(host);
    const frames = [];
    const replay = mountOfflineReplay(host, { id: '16', connected: false, intervalMs: 15, onWaveFrame: (_f, wave) => frames.push(wave) });
    host.querySelector('[data-replay-play]').click();
    await new Promise(resolve => setTimeout(resolve, 40));
    replay.dispose();
    const countAtDispose = frames.length;
    assert.equal(replay.isPlaying(), false, 'not playing after dispose');
    await new Promise(resolve => setTimeout(resolve, 80));
    assert.equal(frames.length, countAtDispose, 'no wave fires after dispose');
  });
});

test('D76c stepping through all ten waves makes zero network calls', async () => {
  const saved = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = () => {
    calls += 1;
    throw new Error('Network forbidden');
  };
  try {
    await withDom({}, async doc => {
      const host = doc.createElement('section');
      doc.body.appendChild(host);
      const replay = mountOfflineReplay(host, { id: '16', connected: false });
      try {
        const root = host.querySelector('[data-offline-replay="16"]');
        for (let i = 0; i < 9; i++) root.querySelector('[data-replay-step]').click();
        assert.equal(root.querySelector('[data-replay-wave]').getAttribute('aria-valuetext'), 'Wave 10 of 10');
      } finally {
        replay.dispose();
      }
    });
    assert.equal(calls, 0, 'no fetch calls during the replay');
  } finally {
    globalThis.fetch = saved;
  }
});

test('D76c stepping offline replay waves 1..10 on 04 and 08 never claims Live or Eventhouse', async () => {
  for (const id of ['04', '08']) {
    await withDom({}, async doc => {
      const twinRoot = doc.createElement('section');
      doc.body.appendChild(twinRoot);
      const twin = mountSystemTwin(twinRoot, id, recordsFor(id), { suppressLiveStrip: true });
      const host = doc.createElement('section');
      doc.body.appendChild(host);
      const replay = mountOfflineReplay(host, {
        id,
        connected: false,
        onWaveFrame: frame => twin.onReplayFrame?.(frame),
      });
      try {
        await new Promise(resolve => setTimeout(resolve, 20));
        for (const wave of WAVES) {
          replay.setWave(wave);
          twin.onReplayFrame?.(getOfflineWaveFrame(id, wave));
          const text = twinRoot.textContent;
          assert.doesNotMatch(text, /\bLive\b/, `${id} wave ${wave} never claims Live`);
          assert.doesNotMatch(text, /Eventhouse/i, `${id} wave ${wave} never claims Eventhouse`);
          assert.match(text, /Recorded replay \(offline\)/, `${id} wave ${wave} identifies Recorded replay (offline)`);
        }
      } finally {
        replay.dispose();
        twin?.dispose?.();
      }
    });
  }
});

