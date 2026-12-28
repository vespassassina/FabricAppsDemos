// D76b validated scenario deep links: bounded parser, canonical serializer and a debounced replaceState writer.
// Nothing here touches the DOM. Rejected keys and values are counted, never echoed.

export const SCENARIO_QUERY_MAX_LEN = 128;
export const SCENARIO_QUERY_MAX_KEYS = 6;

const SAFE_VALUE = /^[A-Za-z0-9_.-]{1,24}$/;
const INTEGER = /^-?\d+$/;
const CONTROL_KEY = /^c([0-5])$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CANONICAL_KEYS = ['step', 'mode', 'stress', 'c0', 'c1', 'c2', 'c3', 'c4', 'c5'];

// A display option such as "All regions" becomes a URL-safe token, "All_regions".
const optionToken = value => String(value).trim().replace(/[^A-Za-z0-9_.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24);
const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);

function matchOption(options, value) {
  const exact = options.find(option => option === value);
  if (exact !== undefined) return exact;
  const tokened = options.find(option => optionToken(option) === value);
  if (tokened !== undefined) return tokened;
  return INTEGER.test(value) ? options[clamp(Number.parseInt(value, 10), 0, options.length - 1)] : undefined;
}

// Returns the accepted value for one explore key, or undefined when it must be dropped.
function exploreValue(key, value, schema) {
  if (key === 'step') {
    if (!INTEGER.test(value)) return undefined;
    const n = Number.parseInt(value, 10);
    return Number.isInteger(schema.stepsCount) && schema.stepsCount > 0 ? clamp(n, 0, schema.stepsCount - 1) : Math.max(0, n);
  }
  if (key === 'mode') {
    if (!Array.isArray(schema.modes) || !schema.modes.length) return value;
    return schema.modes.find(mode => mode === value || optionToken(mode) === value);
  }
  if (key === 'stress') {
    if (!INTEGER.test(value)) return undefined;
    const n = Number.parseInt(value, 10);
    const range = schema.stress;
    if (!range || typeof range !== 'object') return n;
    const { min, max } = range;
    const step = range.step > 0 ? range.step : 1;
    const snapped = min + Math.round((clamp(n, min, max) - min) / step) * step;
    return clamp(snapped, min, max);
  }
  return undefined;
}

function controlValue(key, value, schema) {
  const match = CONTROL_KEY.exec(key);
  if (!match) return undefined;
  if (!Array.isArray(schema.controls)) return INTEGER.test(value) ? Number.parseInt(value, 10) : value;
  const control = schema.controls[Number(match[1])];
  if (!control) return undefined;
  const options = Array.isArray(control) ? control : control.options;
  return Array.isArray(options) && options.length ? matchOption(options, value) : value;
}

export function parseScenarioQuery(rawQuery, schema = {}) {
  const params = Object.create(null);
  if (rawQuery === undefined || rawQuery === null || rawQuery === '') return { params, ignoredCount: 0 };
  if (typeof rawQuery !== 'string') return { params, ignoredCount: 1 };
  // Bound the work before splitting: count separators in at most 256 characters.
  if (rawQuery.length > SCENARIO_QUERY_MAX_LEN) {
    let separators = 0;
    for (let i = 0; i < Math.min(rawQuery.length, 256); i++) if (rawQuery[i] === '&') separators++;
    return { params, ignoredCount: separators + 1 };
  }
  const pairs = rawQuery.split('&');
  if (pairs.length > SCENARIO_QUERY_MAX_KEYS) return { params, ignoredCount: pairs.length };
  const surface = schema.surface ?? 'explore';
  const seen = new Set();
  let ignoredCount = 0;
  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    if (eq <= 0 || pair.indexOf('=', eq + 1) !== -1) { ignoredCount++; continue; }
    const key = pair.slice(0, eq);
    const value = pair.slice(eq + 1);
    if (FORBIDDEN_KEYS.has(key) || seen.has(key) || !SAFE_VALUE.test(value)) { ignoredCount++; continue; }
    seen.add(key);
    const accepted = surface === 'explore' ? exploreValue(key, value, schema)
      : surface === 'report' || surface === 'detail' ? controlValue(key, value, schema) : undefined;
    if (accepted === undefined) ignoredCount++;
    else params[key] = accepted;
  }
  return { params, ignoredCount };
}

// Canonical query for the non-default levers: at most 6 pairs, 128 characters, no leading "?".
export function serializeScenarioQuery(state, defaults = {}, schema = {}) {
  const pairs = [];
  let length = 0;
  for (const key of CANONICAL_KEYS) {
    const value = state?.[key];
    if (value === undefined || value === null || value === defaults?.[key]) continue;
    let token = typeof value === 'number' ? String(Math.trunc(value)) : SAFE_VALUE.test(String(value)) ? String(value) : optionToken(value);
    if (!SAFE_VALUE.test(token)) continue;
    const options = CONTROL_KEY.test(key) ? schema.controls?.[Number(key[1])]?.options : undefined;
    // Two options sharing a token would not round-trip, so fall back to the option index.
    if (Array.isArray(options) && options.filter(option => optionToken(option) === token).length > 1) token = String(options.indexOf(value));
    const pair = `${key}=${token}`;
    const added = pair.length + (pairs.length ? 1 : 0);
    if (pairs.length >= SCENARIO_QUERY_MAX_KEYS || length + added > SCENARIO_QUERY_MAX_LEN) continue;
    pairs.push(pair);
    length += added;
  }
  return pairs.join('&');
}

export function buildScenarioHash(slug, view, state = {}, defaults = {}, schema = {}) {
  const query = serializeScenarioQuery(state, defaults, schema);
  return `#/${slug}/${view}${query ? `?${query}` : ''}`;
}

export function formatIgnoredParamsNotice(ignoredCount) {
  return ignoredCount > 0 ? `Ignored ${ignoredCount} link parameter${ignoredCount === 1 ? '' : 's'}` : '';
}

// Coalesces rapid lever changes into one history.replaceState. Never pushState: Back must not walk through levers.
export function createScenarioUrlSync({ delayMs = 120, historyObj, locationObj } = {}) {
  let timer = null;
  let pending = null;
  const write = () => {
    timer = null;
    if (pending === null) return;
    const hash = pending;
    pending = null;
    const history = historyObj ?? globalThis.history;
    const location = locationObj ?? globalThis.location;
    // Keep history.state: the gallery uses it to restore visits on Back.
    history?.replaceState?.(history.state ?? null, '', `${location?.pathname ?? ''}${location?.search ?? ''}${hash}`);
  };
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    pending = null;
  };
  return {
    schedule(nextHash) {
      pending = String(nextHash);
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(write, delayMs);
    },
    flush() {
      if (timer !== null) clearTimeout(timer);
      write();
    },
    cancel,
    dispose: cancel,
  };
}
