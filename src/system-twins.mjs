// Unified 3D CAD system twin router for all 15 Fabric App Demos experiences.
// On live Fabric (lakeOn), 04/08/09 mount via connected.mjs; in local preview they mount here too.

import { mountExecutiveTwin, mountHrTwin, mountMtmTwin, mountRetailTwin } from './twins-enterprise.mjs';
import { mountRcaTwin, mountPartsTwin, mountKanbanTwin } from './twins-industrial.mjs';
import {
  mountLogisticsPortTwin,
  mountMlTwin,
  mountHospitalTwin,
  mountSustainmentTwin,
  mountPalafabricTwin,
} from './twins-operations.mjs';
import { mountPlantLive } from './plant-live.mjs';
import { mountCarFleet } from './car-fleet.mjs';
import { mountBuildingTwin } from './building-twin.mjs';
import { mountGridTwin, mountPharmaTwin, mountTelecomTwin } from './twins-v11.mjs';
import { mountReinsuranceTwin, mountAviationTwin } from './twins-v12.mjs';
import { mountMarkdownTwin, mountFinopsTwin } from './twins-v15.mjs';
import { DASHBOARD_IDS, SPATIAL_3D_IDS } from './catalogue.mjs';
import { withTwinOptions } from './twin-stage.mjs';

export { DASHBOARD_IDS, SPATIAL_3D_IDS };

const ROOMS_09 = ['R101', 'R102', 'R103', 'R201', 'R202', 'R203'];

function localBuildingDay() {
  return {
    domain: 'building',
    day: '2026-12-16',
    offset: '+01:00',
    intervalMinutes: 15,
    frames: Array.from({ length: 96 }, (_, slot) => {
      const working = slot >= 32 && slot <= 75;
      const evening = slot >= 76 && slot <= 88;
      return {
        slot,
        rooms: ROOMS_09.map((id, index) => ({
          id,
          power_kw: Number((0.35 + index * 0.14 + (working ? 1.85 : evening && (id === 'R102' || id === 'R203') ? 1.65 : 0)).toFixed(2)),
          heating: (slot >= 26 && slot <= 34) || (evening && id === 'R203') ? 1 : 0,
          occupied: id === 'R202' && slot >= 40 && slot < 48 ? null : working ? 1 : 0,
          wifi: working ? 10 + index * 3 : 0,
          motion: working && (slot + index) % 2 === 0 ? 1 : 0,
          lights: working || (evening && id === 'R102') ? 1 : 0,
        })),
      };
    }),
  };
}

const DIRECT_TWINS = {
  '02': mountHrTwin,
  '03': mountRcaTwin,
  '05': mountLogisticsPortTwin,
  '06': mountMtmTwin,
  '07': mountMlTwin,
  '10': mountHospitalTwin,
  '11': mountSustainmentTwin,
  '12': mountRetailTwin,
  '13': mountPalafabricTwin,
  '14': mountPartsTwin,
  '15': mountKanbanTwin,
  '16': mountGridTwin,
  '17': mountPharmaTwin,
  '18': mountTelecomTwin,
  '19': mountReinsuranceTwin,
  '20': mountAviationTwin,
  '21': mountMarkdownTwin,
  '22': mountFinopsTwin,
};

const ALL_TWIN_IDS = new Set([...DASHBOARD_IDS, ...SPATIAL_3D_IDS]);

export function hasSystemTwin(id) {
  return ALL_TWIN_IDS.has(String(id));
}

function withDispose(fn, inner) {
  fn.dispose = fn;
  // Stream twins expose frame hooks on the workbench cleanup; keep them reachable through the wrapper.
  if (typeof inner?.onFrame === 'function') fn.onFrame = inner.onFrame;
  if (typeof inner?.onStatus === 'function') fn.onStatus = inner.onStatus;
  if (typeof (inner?.onReplayFrame ?? inner?.onFrame) === 'function') fn.onReplayFrame = inner.onReplayFrame ?? inner.onFrame;
  return fn;
}

export function mountSystemTwin(root, id, facts = [], options = {}) {
  return withTwinOptions(options, () => mountSystemTwinScoped(root, id, facts, options));
}

function mountSystemTwinScoped(root, id, facts, options) {
  const controller = new AbortController();
  const signal = options.signal ?? controller.signal;

  if (id === '01') {
    const off = mountExecutiveTwin(root, { ...options, signal });
    return withDispose(() => { controller.abort(); off?.(); });
  }

  if (id === '04') {
    const production = facts.map((r, Ordinal) => ({ Ordinal, ...r }));
    const sub = mountPlantLive(root, { signal, loadShift: async () => ({ production, decision: null }) });
    return withDispose(() => { controller.abort(); sub?.dispose?.(); }, sub);
  }

  if (id === '08') {
    const vehicles = facts.map((r, Ordinal) => ({ Ordinal, ...r }));
    const sub = mountCarFleet(root, { signal, loadFleet: async () => ({ vehicles, decision: null }) });
    return withDispose(() => { controller.abort(); sub?.dispose?.(); }, sub);
  }

  if (id === '09') {
    const sub = mountBuildingTwin(root, { signal, loadDay: async () => localBuildingDay() });
    return withDispose(() => { controller.abort(); sub?.dispose?.(); }, sub);
  }

  const mountFn = DIRECT_TWINS[id];
  if (!mountFn) return withDispose(() => {});
  const off = mountFn(root, facts, { ...options, signal });
  return withDispose(() => { controller.abort(); off?.(); }, off);
}
