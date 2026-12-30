// D76c Offline 10-wave telemetry replay. Pure deterministic frames for the six streaming experiences and a
// small control strip (Play, Step wave, Wave slider). No network, no clock, no randomness: the same
// (id, wave) always yields the same frame, and named silent assets stay silent or unknown in every wave.

export const STREAMING_EXPERIENCE_IDS = Object.freeze(['04', '08', '09', '16', '18', '20', '22']);
export const OFFLINE_WAVE_COUNT = 10;
export const OFFLINE_REPLAY_BADGE = 'Recorded replay (offline) · Synthetic · Not connected to Fabric';

export const isStreamingExperience = id => typeof id === 'string' && STREAMING_EXPERIENCE_IDS.includes(id);

const CADENCE_MS = 20000;
const iso = ms => new Date(ms).toISOString().replace('.000Z', 'Z');
// Small deterministic spread in [lo, hi] from a key and a wave.
const pick = (key, wave, lo, hi) => {
  let h = wave * 31;
  for (const ch of key) h = (h * 33 + ch.charCodeAt(0)) % 9973;
  return lo + (h % (hi - lo + 1));
};
const stamp = (start, wave) => Date.parse(start) + (wave - 1) * CADENCE_MS;
const row = (entity, metric, value, unit, seenMs, extra = {}) => ({
  EntityId: entity, Metric: metric, Value: value, Unit: unit, Quality: 'ok', LastSeen: iso(seenMs),
  Events: pick(`${entity}${metric}`, 1, 3, 9), SilentSec: 0, State: 'live', ...extra,
});
const silent = (entity, metric, seenMs, wave, secs, { unit, ...extra }) =>
  row(entity, metric, null, unit, seenMs - secs * 1000, { Quality: 'stale', SilentSec: secs, State: 'silent', ...extra, Events: 3 + (wave % 2) });

function plantFrame(wave) {
  const seen = stamp('2026-12-16T10:00:00Z', wave);
  const rows = [];
  for (const line of ['Line01', 'Line02', 'Line03', 'Line04']) {
    if (line === 'Line03') {
      // SignalLatest keeps the last reading of a silent line; the heartbeat is absent and the row is never live.
      const base = { Quality: 'stale', SilentSec: 95, State: 'silent', Events: 4 };
      const lastSeen = seen - 95000;
      rows.push(row(line, 'productive_s', 38, 's', lastSeen, base), row(line, 'rejects', 1, 'count', lastSeen, base),
        row(line, 'heartbeat', 0, 'flag', lastSeen, base));
      continue;
    }
    rows.push(row(line, 'productive_s', pick(line, wave, 46, 55), 's', seen, { SilentSec: 4 }),
      row(line, 'rejects', pick(`${line}r`, wave, 1, 4), 'count', seen, { SilentSec: 4 }),
      row(line, 'heartbeat', 1, 'flag', seen, { SilentSec: 4 }));
  }
  return { runId: 'S20261216T1000Z', domain: 'plant', wave, rows };
}

function carFrame(wave) {
  const seen = stamp('2026-12-16T10:00:00Z', wave);
  const rows = [];
  for (const [index, car] of ['Car01', 'Car02', 'Car03', 'Car04', 'Car05', 'Car06', 'Car07', 'Car08'].entries()) {
    const metrics = [['battery_pct', 'pct'], ['pickups', 'count'], ['state', 'code']];
    for (const [metric, unit] of metrics) {
      if (car === 'Car07') rows.push(silent(car, metric, seen, wave, 120, { unit }));
      else if (car === 'Car05') rows.push(silent(car, metric, seen, wave, 45, { unit, State: 'unknown' }));
      else {
        const value = metric === 'battery_pct' ? 92 - index * 6 - wave * 2 : metric === 'pickups' ? pick(car, wave, 0, 6) : pick(`${car}s`, wave, 0, 2);
        rows.push(row(car, metric, value, unit, seen));
      }
    }
  }
  return { runId: 'S20261216T1000Z', domain: 'cars', wave, rows };
}

const ROOMS = [['R101', 0.6], ['R102', 0.4], ['R103', 0.6], ['R201', 0.4], ['R202', 0.3], ['R203', 0.3]];
const ROOM_META = { R101: ['Reception', 1], R102: ['Studio', 1], R103: ['Cafe', 1], R201: ['Library', 2], R202: ['Boardroom', 2], R203: ['Workshop', 2] };
const ROOM_UNITS = { power_kw: 'kW', heating: 'flag', occupied: 'flag', wifi: 'count', motion: 'flag', lights: 'flag' };

// Evening frames (19:31 to 19:40 CET): every room is after hours, so ExpectedKW is the closed load.
function buildingFrame(wave) {
  const newest = stamp('2026-12-16T18:31:00Z', wave);
  const rows = [];
  for (const [room, closedKw] of ROOMS) {
    for (const metric of Object.keys(ROOM_UNITS)) {
      const workshop = room === 'R203';
      const unknownOccupancy = room === 'R202' && metric === 'occupied';
      const seenAt = workshop ? newest - 90000 : newest;
      const value = workshop || unknownOccupancy ? null
        : metric === 'power_kw' ? Number((closedKw + pick(room, wave, 0, 4) / 100).toFixed(2))
          : metric === 'wifi' ? pick(room, wave, 0, 3) : 0;
      const state = workshop ? 'silent' : value === null ? 'unknown' : 'live';
      rows.push({
        DeviceId: `${room}:${metric}`, EntityId: room, Metric: metric, Unit: ROOM_UNITS[metric], Quality: state === 'live' ? 'ok' : 'stale',
        Value: value, LastSeen: iso(seenAt), Events: 3 + (wave % 4), SilentSec: (newest - seenAt) / 1000, State: state,
        RoomName: ROOM_META[room][0], Floor: ROOM_META[room][1], AfterHours: true, ExpectedKW: closedKw,
      });
    }
  }
  return { runId: 'S20261216T1830Z', domain: 'building', wave, rows };
}

const WAVE_DOMAINS = {
  '16': { domain: 'grid', metric: 'load_pct', unit: 'pct', lo: 38, hi: 91, live: ['SUB-N', 'SUB-C', 'FDR-01', 'FDR-02', 'FDR-03', 'FDR-04', 'FDR-05', 'TX-N2'], silent: ['F-14', 'FDR-06'] },
  '18': { domain: 'telecom', metric: 'latency_ms', unit: 'ms', lo: 6, hi: 34, live: ['CORE-N', 'AGG-W', 'GNB-01', 'GNB-02', 'GNB-03', 'GNB-04', 'GNB-05', 'GNB-06', 'GNB-07', 'GNB-08'], silent: ['MW-409', 'GNB-09'] },
  '20': { domain: 'aviation', metric: 'turnaround_min', unit: 'min', lo: 18, hi: 47, live: ['G-A01', 'G-A02', 'G-A03', 'G-A04', 'G-A05', 'G-A06', 'G-B01', 'G-B02', 'G-B03', 'G-B04', 'G-B05', 'PAD-W1'], silent: ['GSE-FUEL-07'] },
  '22': { domain: 'finops', metric: 'kv_cache_pct', unit: 'pct', lo: 44, hi: 97, live: ['POD-DE01', 'POD-DE02', 'POD-SE03', 'COOL-DE1', 'COOL-SE1', 'PTU-DE', 'PTU-SE'], silent: ['PDU-SE04'] },
};

function waveFrame(id, wave) {
  const spec = WAVE_DOMAINS[id];
  const seen = stamp('2026-12-16T10:00:00Z', wave);
  // Silent assets come first so a reader scanning the frame meets the Unknown rows before any figure.
  const rows = [
    ...spec.silent.map(asset => silent(asset, spec.metric, seen, wave, 120, { unit: spec.unit })),
    ...spec.live.map(asset => row(asset, spec.metric, pick(asset, wave, spec.lo, spec.hi), spec.unit, seen, { SilentSec: pick(asset, 1, 0, 4) })),
  ];
  return { runId: 'S20261216T1000Z', domain: spec.domain, wave, rows };
}

export function getOfflineWaveFrame(id, wave) {
  if (!isStreamingExperience(id)) throw new Error(`Offline replay is not available for experience ${String(id)}`);
  if (!Number.isInteger(wave) || wave < 1 || wave > OFFLINE_WAVE_COUNT) throw new Error(`Offline wave must be an integer from 1 to ${OFFLINE_WAVE_COUNT}`);
  if (id === '04') return plantFrame(wave);
  if (id === '08') return carFrame(wave);
  if (id === '09') return buildingFrame(wave);
  return waveFrame(id, wave);
}

// One entity is silent when any of its rows is silent, unknown, stale or beyond 60 s.
const rowSilent = r => r.Value === null || r.State === 'silent' || r.State === 'unknown' || r.Quality === 'stale' || r.SilentSec > 60;

function summarise(frame) {
  const silentOf = new Map();
  let newest = 0;
  for (const r of frame.rows) {
    silentOf.set(r.EntityId, (silentOf.get(r.EntityId) ?? false) || rowSilent(r));
    newest = Math.max(newest, Date.parse(r.LastSeen));
  }
  const silentIds = [...silentOf].filter(([, s]) => s).map(([entity]) => entity);
  return { live: silentOf.size - silentIds.length, silentIds, newest: iso(newest) };
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const make = (tag, attrs = {}, text) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
};

// Mounts the strip into host. onWaveFrame(frame, wave) runs on every user-driven wave change, so the twin
// is only touched once the presenter acts. Returns a handle; dispose() stops playback and its timer.
export function mountOfflineReplay(host, options = {}) {
  const { id, connected = false, onWaveFrame, intervalMs = 1500 } = options;
  const noop = { getWave: () => 1, isPlaying: () => false, setWave() {}, step() {}, play() {}, pause() {}, dispose() {} };
  // A connected session owns the live strip; the two never render together.
  if (connected || !isStreamingExperience(id)) return noop;

  let wave = 1;
  let timer = null;
  let disposed = false;

  const root = make('div', { class: 'tw-stream tw-offline-replay', 'data-offline-replay': id, role: 'region', 'aria-label': 'Offline telemetry replay' });
  const badge = make('span', { class: 'tw-stream-badge is-snapshot', 'data-stream-state': 'snapshot' }, OFFLINE_REPLAY_BADGE);
  const pulse = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of Object.entries({ class: 'tw-wave-ticks', viewBox: '0 0 100 10', 'aria-hidden': 'true', focusable: 'false' })) pulse.setAttribute(key, value);
  const ticks = Array.from({ length: OFFLINE_WAVE_COUNT }, (_, i) => {
    const tick = document.createElementNS(SVG_NS, 'rect');
    for (const [key, value] of Object.entries({ class: 'tw-wave-tick', x: i * 10 + 1, y: 2, width: 8, height: 6 })) tick.setAttribute(key, String(value));
    pulse.append(tick);
    return tick;
  });
  const play = make('button', { type: 'button', class: 'chip tw-replay-btn', 'data-replay-play': 'true', 'aria-pressed': 'false' }, 'Play');
  const stepBtn = make('button', { type: 'button', class: 'chip tw-replay-btn', 'data-replay-step': 'true' }, 'Step wave');
  const range = make('input', { type: 'range', class: 'tw-replay-range', min: 1, max: OFFLINE_WAVE_COUNT, step: 1, value: 1, 'aria-label': 'Wave', 'data-replay-wave': 'true' });
  const waveText = make('span', { class: 'tw-replay-wave', 'aria-hidden': 'true' }, '');
  const slider = make('label', { class: 'tw-replay-slider' });
  slider.append(waveText, range);
  const readout = make('span', { class: 'tw-stream-counts tw-replay-readout' }, '');
  const announce = make('span', { class: 'tw-stream-announce visually-hidden', 'aria-live': 'polite' }, '');
  root.append(badge, pulse, play, stepBtn, slider, readout, announce);

  const stop = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
    play.textContent = 'Play';
    play.setAttribute('aria-pressed', 'false');
  };

  const paint = (frame, shouldAnnounce = false) => {
    const { live, silentIds, newest } = summarise(frame);
    ticks.forEach((tick, i) => tick.setAttribute('class', `tw-wave-tick${i < wave ? ' tw-wave-tick-done is-filled' : ''}`));
    range.value = String(wave);
    range.setAttribute('aria-valuemin', '1');
    range.setAttribute('aria-valuemax', String(OFFLINE_WAVE_COUNT));
    range.setAttribute('aria-valuenow', String(wave));
    range.setAttribute('aria-valuetext', `Wave ${wave} of ${OFFLINE_WAVE_COUNT}`);
    waveText.textContent = `Wave ${wave}/${OFFLINE_WAVE_COUNT}`;
    if (shouldAnnounce) announce.textContent = `Wave ${wave} of ${OFFLINE_WAVE_COUNT}`;
    const parts = [`Reporting ${live} · Silent ${silentIds.length}`];
    if (silentIds.length) parts.push(silentIds.map(entity => `${entity}: Unknown`).join(' · '));
    if (id === '18') parts.push('Stream alias: Docklands-09');
    parts.push(`Source ${newest}`);
    readout.textContent = parts.join(' · ');
    readout.setAttribute('title', parts.join(' · '));
  };

  const show = (next, notify, shouldAnnounce = notify) => {
    wave = Math.min(OFFLINE_WAVE_COUNT, Math.max(1, Math.trunc(Number(next)) || 1));
    const frame = getOfflineWaveFrame(id, wave);
    paint(frame, shouldAnnounce);
    if (notify) onWaveFrame?.(frame, wave);
  };

  const start = () => {
    if (timer !== null || disposed) return;
    if (wave >= OFFLINE_WAVE_COUNT) show(1, true, false);
    play.textContent = 'Pause';
    play.setAttribute('aria-pressed', 'true');
    announce.textContent = `Playing recorded replay from wave ${wave} of ${OFFLINE_WAVE_COUNT}`;
    timer = setInterval(() => {
      if (disposed) return stop();
      const last = wave + 1 >= OFFLINE_WAVE_COUNT;
      show(wave + 1, true, last);
      if (wave >= OFFLINE_WAVE_COUNT) stop();
    }, intervalMs);
  };

  play.addEventListener('click', () => (timer === null ? start() : stop()));
  stepBtn.addEventListener('click', () => {
    stop();
    show(wave >= OFFLINE_WAVE_COUNT ? 1 : wave + 1, true);
  });
  range.addEventListener('input', () => {
    stop();
    show(range.value, true);
  });

  show(1, false);
  host.append(root);

  return {
    getWave: () => wave,
    isPlaying: () => timer !== null,
    setWave(next) { stop(); show(next, true); },
    step() { stop(); show(wave >= OFFLINE_WAVE_COUNT ? 1 : wave + 1, true); },
    play: start,
    pause: stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
