// D68 v1.1 domain physics & deterministic datasets for 16 Grid, 17 Pharma, and 18 Telecom.
// Pure zero-dependency functions preserving strict Unknown-versus-zero invariants.

export const HAYNES_DELTA_H_J_PER_MOL = 83144;
export const GAS_CONSTANT_R = 8.314462618;

export function computeApparentMva(activeMw, reactiveMvar) {
  if (activeMw === null || activeMw === undefined || reactiveMvar === null || reactiveMvar === undefined) {
    return null;
  }
  const p = Number(activeMw);
  const q = Number(reactiveMvar);
  if (!Number.isFinite(p) || !Number.isFinite(q)) return null;
  return Math.round(Math.hypot(p, q) * 1000) / 1000;
}

export function computeUsableBessMwh({
  soePct,
  capacityMwh,
  fcrFloorPct = 20,
  minHardwareSocPct = 10,
  dischargeEfficiency = 0.92,
} = {}) {
  if (soePct === null || soePct === undefined || capacityMwh === null || capacityMwh === undefined) {
    return null;
  }
  const reservePct = Number(fcrFloorPct) + Number(minHardwareSocPct);
  const dispatchablePct = Math.max(0, Number(soePct) - reservePct);
  const usable = (dispatchablePct / 100) * Number(capacityMwh) * Number(dischargeEfficiency);
  return Math.round(usable * 1e6) / 1e6;
}

export function evaluateGridWindow({ feeders = [], bess = [] } = {}) {
  const evaluatedFeeders = feeders.map(f => {
    const silent = f.rtuState === 'silent' || f.activeMw === null || f.reactiveMvar === null;
    if (silent) {
      return {
        ...f,
        apparentMva: null,
        loadingPct: null,
        activePct: null,
        powerFactor: null,
        curtailedMw: 0,
        unexplainedLossMw: null,
        attribution: 'Silent RTU telemetry withheld (never 0 MVA)',
        state: 'Unknown',
      };
    }
    const apparentMva = computeApparentMva(f.activeMw, f.reactiveMvar);
    const loadingPct = Math.round((apparentMva / f.ratedMva) * 1000) / 10;
    const activePct = Math.round((Math.abs(f.activeMw) / f.ratedMva) * 1000) / 10;
    const powerFactor = apparentMva > 0 ? Math.round((Math.abs(f.activeMw) / apparentMva) * 1000) / 1000 : 1;
    const curtailedMw = Number(f.curtailmentMw ?? 0);
    const hasOrder = Boolean(f.curtailmentOrderId);
    const unexplainedLossMw = hasOrder ? 0 : curtailedMw;
    const attribution = hasOrder
      ? `Contracted market curtailment ${f.curtailmentOrderId}`
      : curtailedMw > 0
        ? 'Unexplained export drop'
        : 'Nominal SCADA dispatch';
    const state = loadingPct >= 100
      ? 'Thermal overload'
      : loadingPct >= 88
        ? 'Thermal watch'
        : curtailedMw > 0 && hasOrder
          ? 'Curtailed (order)'
          : 'Within rating';
    return {
      ...f,
      apparentMva,
      loadingPct,
      activePct,
      powerFactor,
      curtailedMw,
      unexplainedLossMw,
      attribution,
      state,
    };
  });

  const evaluatedBess = bess.map(b => {
    const usableMwh = computeUsableBessMwh(b);
    return {
      ...b,
      usableMwh,
      sustainedHoursAtMax: b.maxMw > 0 && usableMwh !== null ? Math.round((usableMwh / b.maxMw) * 100) / 100 : null,
    };
  });

  const knownFeeders = evaluatedFeeders.filter(f => f.apparentMva !== null);
  const overloadCount = knownFeeders.filter(f => f.loadingPct >= 100).length;
  const totalUsableMwh = evaluatedBess.reduce((s, b) => s + (b.usableMwh ?? 0), 0);

  return {
    feeders: evaluatedFeeders,
    bess: evaluatedBess,
    summary: {
      reportingFeeders: knownFeeders.length,
      totalFeeders: evaluatedFeeders.length,
      overloadCount,
      totalUsableMwh: Math.round(totalUsableMwh * 100) / 100,
    },
  };
}

export function computeHaynesMktC(tempsC, { activationEnergyJPerMol = HAYNES_DELTA_H_J_PER_MOL, weights = null } = {}) {
  if (!Array.isArray(tempsC) || tempsC.length === 0) return null;
  const deltaHOverR = activationEnergyJPerMol / GAS_CONSTANT_R;
  const exponents = [];
  const wList = [];
  let totalW = 0;
  for (let i = 0; i < tempsC.length; i++) {
    const tC = tempsC[i];
    if (tC === null || tC === undefined || !Number.isFinite(Number(tC))) return null;
    const tK = Number(tC) + 273.15;
    if (tK <= 0) return null;
    const w = weights ? Number(weights[i] ?? 1) : 1;
    if (w <= 0) continue;
    exponents.push(-deltaHOverR / tK);
    wList.push(w);
    totalW += w;
  }
  if (!exponents.length || totalW <= 0) return null;
  const maxExp = Math.max(...exponents);
  let weightedSum = 0;
  for (let i = 0; i < exponents.length; i++) {
    weightedSum += wList[i] * Math.exp(exponents[i] - maxExp);
  }
  const logMean = maxExp + Math.log(weightedSum / totalW);
  const mktK = -deltaHOverR / logMean;
  return Math.round((mktK - 273.15) * 1000) / 1000;
}

export function evaluateLotEligibility({ lotId, protocol = {}, legs = [] } = {}) {
  const {
    maxAllowedC = 8.0,
    mktLimitC = 8.0,
    maxCumulativeTorHours = 24.0,
    freezeFloorC = 0.5,
    activationEnergyJPerMol = HAYNES_DELTA_H_J_PER_MOL,
  } = protocol;

  if (!Array.isArray(legs) || legs.length === 0) {
    return {
      lotId,
      state: 'Unknown (Quarantined)',
      mktC: null,
      torHours: null,
      minTempC: null,
      maxTempC: null,
      reason: 'Missing custody logger chain',
    };
  }

  for (const leg of legs) {
    if (!leg.certValid || Number(leg.gapHours ?? 0) > 0 || !Array.isArray(leg.tempsC) || leg.tempsC.length === 0) {
      return {
        lotId,
        state: 'Unknown (Quarantined)',
        mktC: null,
        torHours: null,
        minTempC: null,
        maxTempC: null,
        reason: !leg.certValid
          ? 'Expired NIST logger calibration certificate'
          : 'Unmonitored custody gap exceeds telemetry continuity rule',
      };
    }
  }

  const allTemps = [];
  const allWeights = [];
  let torHours = 0;
  let minTempC = Infinity;
  let maxTempC = -Infinity;

  for (const leg of legs) {
    const dt = Number(leg.intervalHours ?? 1);
    for (const rawT of leg.tempsC) {
      const t = Number(rawT);
      allTemps.push(t);
      allWeights.push(dt);
      if (t > maxAllowedC) torHours += dt;
      if (t < minTempC) minTempC = t;
      if (t > maxTempC) maxTempC = t;
    }
  }

  const mktC = computeHaynesMktC(allTemps, { activationEnergyJPerMol, weights: allWeights });
  const roundedTor = Math.round(torHours * 100) / 100;

  if (minTempC <= freezeFloorC) {
    return {
      lotId,
      state: 'Breach',
      mktC,
      torHours: roundedTor,
      minTempC,
      maxTempC,
      reason: `Freeze floor breach (${minTempC.toFixed(1)} °C <= ${freezeFloorC.toFixed(1)} °C protein denaturation limit)`,
    };
  }
  if (mktC > mktLimitC) {
    return {
      lotId,
      state: 'Breach',
      mktC,
      torHours: roundedTor,
      minTempC,
      maxTempC,
      reason: `Arrhenius MKT breach (${mktC.toFixed(2)} °C > ${mktLimitC.toFixed(1)} °C stability limit)`,
    };
  }
  if (roundedTor > maxCumulativeTorHours) {
    return {
      lotId,
      state: 'Breach',
      mktC,
      torHours: roundedTor,
      minTempC,
      maxTempC,
      reason: `Cumulative TOR breach across custody legs (${roundedTor.toFixed(1)} h > ${maxCumulativeTorHours.toFixed(1)} h cap)`,
    };
  }

  return {
    lotId,
    state: 'Eligible',
    mktC,
    torHours: roundedTor,
    minTempC,
    maxTempC,
    reason: 'Eligible under Kelvin MKT, cumulative TOR, freeze floor, and valid NIST calibration',
  };
}

export function computePooledHistogramP99(histogramList = [], { minPackets = 100 } = {}) {
  if (!Array.isArray(histogramList) || histogramList.length === 0) return null;
  const pooled = new Map();
  let total = 0;
  for (const bins of histogramList) {
    if (!Array.isArray(bins)) continue;
    for (const b of bins) {
      const upper = Number(b.upperMs);
      const count = Number(b.count ?? 0);
      if (!Number.isFinite(upper) || count <= 0) continue;
      pooled.set(upper, (pooled.get(upper) ?? 0) + count);
      total += count;
    }
  }
  if (total < minPackets) return null;
  const rank = Math.ceil(0.99 * total);
  const sorted = [...pooled.entries()].sort((a, b) => a[0] - b[0]);
  let cum = 0;
  for (const [upperMs, count] of sorted) {
    cum += count;
    if (cum >= rank) return upperMs;
  }
  return sorted[sorted.length - 1]?.[0] ?? null;
}

export function evaluateSliceWindow({ slaP99Ms = 10.0, sectors = [], spans = [] } = {}) {
  const spanMap = new Map(spans.map(sp => [sp.id, sp]));
  const prelim = sectors.map(sec => {
    if (sec.telemetryState === 'silent' || !Array.isArray(sec.bins) || sec.bins.length === 0) {
      return { ...sec, p99Ms: null };
    }
    return { ...sec, p99Ms: computePooledHistogramP99([sec.bins]) };
  });

  const evaluatedSectors = prelim.map(sec => {
    if (sec.telemetryState === 'silent' || sec.p99Ms === null) {
      return {
        ...sec,
        p99Ms: null,
        billableBreachMinutes: null,
        faultDomain: 'Silent TWAMP collector (withheld)',
        state: 'Unknown',
      };
    }
    const span = spanMap.get(sec.spanId);
    const breaching = sec.p99Ms > slaP99Ms;
    const inMaintenance = Boolean(sec.maintenanceId);
    const billableBreachMinutes = breaching && !inMaintenance ? Number(sec.breachMinutes ?? 0) : 0;

    let faultDomain = 'Within URLLC slice budget';
    if (breaching) {
      if (inMaintenance) {
        faultDomain = `Planned maintenance window (${sec.maintenanceId})`;
      } else if ((span?.utilPct ?? 0) >= 85 && Number(sec.sinrDb ?? 20) >= 10) {
        faultDomain = `Shared transport congestion (${sec.spanId})`;
      } else if (Number(sec.sinrDb ?? 20) < 10) {
        faultDomain = 'Radio RF interference (low SINR)';
      } else {
        faultDomain = 'Combined radio / transport contention';
      }
    }

    const state = inMaintenance && breaching
      ? 'Maintenance window'
      : breaching
        ? 'SLA breach'
        : 'Healthy';

    return {
      ...sec,
      billableBreachMinutes,
      spanUtilPct: span?.utilPct ?? null,
      queueDelayMs: span?.queueDelayMs ?? null,
      faultDomain,
      state,
    };
  });

  const activeBins = prelim.filter(s => s.p99Ms !== null && !s.maintenanceId).map(s => s.bins);
  const networkPooledP99Ms = computePooledHistogramP99(activeBins);

  return {
    sectors: evaluatedSectors,
    spans,
    summary: {
      networkPooledP99Ms,
      slaBreachCount: evaluatedSectors.filter(s => s.state === 'SLA breach').length,
      reportingSectors: evaluatedSectors.filter(s => s.state !== 'Unknown').length,
      totalSectors: evaluatedSectors.length,
    },
  };
}

export const GRID_TWIN_STEPS = [
  {
    label: '17:30 CET · Pre-ramp baseline',
    bessSoePct: 72,
    feeders: [
      { id: 'FDR-01', name: 'Civic Hospital Ring', zone: 'Bus-A', ratedMva: 18, activeMw: 10.4, reactiveMvar: 3.1, rtuState: 'live', curtailmentMw: 0 },
      { id: 'FDR-02', name: 'Solar Park West', zone: 'Bus-A', ratedMva: 18, activeMw: 9.2, reactiveMvar: 2.1, rtuState: 'live', curtailmentMw: 1.5, curtailmentOrderId: 'ORD-19' },
      { id: 'FDR-04', name: 'North Industrial', zone: 'Bus-B', ratedMva: 20, activeMw: 13.8, reactiveMvar: 8.6, rtuState: 'live', curtailmentMw: 0 },
      { id: 'FDR-06', name: 'East Harbor', zone: 'Bus-B', ratedMva: 15, activeMw: 9.1, reactiveMvar: 3.4, rtuState: 'live', curtailmentMw: 0 },
    ],
  },
  {
    label: '18:00 CET · Inductive ramp',
    bessSoePct: 66,
    feeders: [
      { id: 'FDR-01', name: 'Civic Hospital Ring', zone: 'Bus-A', ratedMva: 18, activeMw: 11.8, reactiveMvar: 3.6, rtuState: 'live', curtailmentMw: 0 },
      { id: 'FDR-02', name: 'Solar Park West', zone: 'Bus-A', ratedMva: 18, activeMw: 7.8, reactiveMvar: 2.0, rtuState: 'live', curtailmentMw: 3.0, curtailmentOrderId: 'ORD-19' },
      { id: 'FDR-04', name: 'North Industrial', zone: 'Bus-B', ratedMva: 20, activeMw: 15.2, reactiveMvar: 10.8, rtuState: 'live', curtailmentMw: 0 },
      { id: 'FDR-06', name: 'East Harbor', zone: 'Bus-B', ratedMva: 15, activeMw: null, reactiveMvar: null, rtuState: 'silent', curtailmentMw: 0 },
    ],
  },
  {
    label: '18:15 CET · Reactive thermal peak',
    bessSoePct: 62,
    feeders: [
      { id: 'FDR-01', name: 'Civic Hospital Ring', zone: 'Bus-A', ratedMva: 18, activeMw: 12.2, reactiveMvar: 3.8, rtuState: 'live', curtailmentMw: 0 },
      { id: 'FDR-02', name: 'Solar Park West', zone: 'Bus-A', ratedMva: 18, activeMw: 7.5, reactiveMvar: 2.0, rtuState: 'live', curtailmentMw: 3.0, curtailmentOrderId: 'ORD-19' },
      { id: 'FDR-04', name: 'North Industrial', zone: 'Bus-B', ratedMva: 20, activeMw: 16.0, reactiveMvar: 12.0, rtuState: 'live', curtailmentMw: 0 },
      { id: 'FDR-06', name: 'East Harbor', zone: 'Bus-B', ratedMva: 15, activeMw: null, reactiveMvar: null, rtuState: 'silent', curtailmentMw: 0 },
    ],
  },
  {
    label: '18:45 CET · BESS peak-shave window',
    bessSoePct: 48,
    feeders: [
      { id: 'FDR-01', name: 'Civic Hospital Ring', zone: 'Bus-A', ratedMva: 18, activeMw: 11.6, reactiveMvar: 3.5, rtuState: 'live', curtailmentMw: 0 },
      { id: 'FDR-02', name: 'Solar Park West', zone: 'Bus-A', ratedMva: 18, activeMw: 6.4, reactiveMvar: 1.8, rtuState: 'live', curtailmentMw: 2.0, curtailmentOrderId: 'ORD-19' },
      { id: 'FDR-04', name: 'North Industrial', zone: 'Bus-B', ratedMva: 20, activeMw: 14.1, reactiveMvar: 9.2, rtuState: 'live', curtailmentMw: 0 },
      { id: 'FDR-06', name: 'East Harbor', zone: 'Bus-B', ratedMva: 15, activeMw: 10.2, reactiveMvar: 3.9, rtuState: 'live', curtailmentMw: 0 },
    ],
  },
];

export const PHARMA_TWIN_LOTS = [
  {
    lotId: 'LOT-B201',
    product: 'mAb-740 Oncology',
    lane: 'Zurich → Basel Vault',
    vaultPos: [48, 0.42],
    legs: [
      { legId: 'Fill-Finish', intervalHours: 1, tempsC: Array(20).fill(4.6), certValid: true, gapHours: 0 },
      { legId: 'Tarmac-Transfer', intervalHours: 0.25, tempsC: [6.2, 9.4, 11.2, 10.1, 6.8], certValid: true, gapHours: 0 },
      { legId: 'Basel-Vault', intervalHours: 1, tempsC: Array(16).fill(4.9), certValid: true, gapHours: 0 },
    ],
  },
  {
    lotId: 'LOT-B204',
    product: 'mAb-740 Oncology',
    lane: 'Frankfurt → Basel Airlock',
    vaultPos: [182, 0.42],
    legs: [
      { legId: 'FRA-Tarmac', intervalHours: 1, tempsC: [...Array(18).fill(5.1), ...Array(14).fill(10.8)], certValid: true, gapHours: 0 },
      { legId: 'BSL-Airlock', intervalHours: 1, tempsC: [...Array(24).fill(5.0), ...Array(11).fill(10.4)], certValid: true, gapHours: 0 },
    ],
  },
  {
    lotId: 'LOT-B206',
    product: 'Cell-Vec-19',
    lane: 'Dublin → Basel Vault',
    vaultPos: [316, 0.42],
    legs: [
      { legId: 'DUB-CryoPack', intervalHours: 0.5, tempsC: [...Array(40).fill(4.5), -0.4, 0.2, 3.8, 4.4], certValid: true, gapHours: 0 },
    ],
  },
  {
    lotId: 'LOT-B205',
    product: 'Enzyme-K12',
    lane: 'Antwerp → Quarantine Cage',
    vaultPos: [446, 0.42],
    legs: [
      { legId: 'ANR-Road', intervalHours: 1, tempsC: Array(24).fill(5.1), certValid: false, gapHours: 1.5 },
    ],
  },
];

export const TELECOM_TWIN_STEPS = [
  {
    label: '09:05 CET · Nominal URLLC baseline',
    spans: [
      { id: 'Span-N2', utilPct: 58, queueDelayMs: 1.4 },
      { id: 'Span-M1', utilPct: 39, queueDelayMs: 0.7 },
      { id: 'Span-E4', utilPct: 48, queueDelayMs: 1.0 },
      { id: 'Span-S1', utilPct: 34, queueDelayMs: 0.6 },
    ],
    sectors: [
      { id: 'SEC-HA', name: 'Harbor-Alpha', spanId: 'Span-N2', sinrDb: 19.8, prbPct: 54, telemetryState: 'live', maintenanceId: null, breachMinutes: 0, bins: [{ upperMs: 4, count: 390 }, { upperMs: 8, count: 108 }, { upperMs: 12, count: 2 }] },
      { id: 'SEC-HB', name: 'Harbor-Beta', spanId: 'Span-N2', sinrDb: 19.1, prbPct: 51, telemetryState: 'live', maintenanceId: null, breachMinutes: 0, bins: [{ upperMs: 4, count: 402 }, { upperMs: 8, count: 96 }, { upperMs: 12, count: 2 }] },
      { id: 'SEC-MA', name: 'Midtown-Alpha', spanId: 'Span-M1', sinrDb: 16.4, prbPct: 61, telemetryState: 'live', maintenanceId: null, breachMinutes: 0, bins: [{ upperMs: 4, count: 375 }, { upperMs: 8, count: 122 }, { upperMs: 14, count: 3 }] },
      { id: 'SEC-EA', name: 'East-Port', spanId: 'Span-E4', sinrDb: 17.5, prbPct: 50, telemetryState: 'live', maintenanceId: 'MW-409', breachMinutes: 5, bins: [{ upperMs: 4, count: 340 }, { upperMs: 8, count: 130 }, { upperMs: 14, count: 30 }] },
      { id: 'GNB-09', name: 'Docklands-09', spanId: 'Span-N2', sinrDb: null, prbPct: null, telemetryState: 'silent', maintenanceId: null, breachMinutes: 0, bins: [] },
    ],
  },
  {
    label: '09:20 CET · Span-N2 DWDM micro-burst',
    spans: [
      { id: 'Span-N2', utilPct: 96, queueDelayMs: 9.2 },
      { id: 'Span-M1', utilPct: 41, queueDelayMs: 0.8 },
      { id: 'Span-E4', utilPct: 52, queueDelayMs: 1.1 },
      { id: 'Span-S1', utilPct: 38, queueDelayMs: 0.8 },
    ],
    sectors: [
      { id: 'SEC-HA', name: 'Harbor-Alpha', spanId: 'Span-N2', sinrDb: 19.4, prbPct: 62, telemetryState: 'live', maintenanceId: null, breachMinutes: 15, bins: [{ upperMs: 4, count: 320 }, { upperMs: 8, count: 140 }, { upperMs: 16, count: 40 }] },
      { id: 'SEC-HB', name: 'Harbor-Beta', spanId: 'Span-N2', sinrDb: 18.8, prbPct: 58, telemetryState: 'live', maintenanceId: null, breachMinutes: 15, bins: [{ upperMs: 4, count: 330 }, { upperMs: 8, count: 135 }, { upperMs: 16, count: 35 }] },
      { id: 'SEC-MA', name: 'Midtown-Alpha', spanId: 'Span-M1', sinrDb: 4.2, prbPct: 89, telemetryState: 'live', maintenanceId: null, breachMinutes: 15, bins: [{ upperMs: 4, count: 290 }, { upperMs: 8, count: 160 }, { upperMs: 18, count: 50 }] },
      { id: 'SEC-EA', name: 'East-Port', spanId: 'Span-E4', sinrDb: 17.5, prbPct: 54, telemetryState: 'live', maintenanceId: 'MW-409', breachMinutes: 15, bins: [{ upperMs: 4, count: 300 }, { upperMs: 8, count: 150 }, { upperMs: 14, count: 50 }] },
      { id: 'GNB-09', name: 'Docklands-09', spanId: 'Span-N2', sinrDb: null, prbPct: null, telemetryState: 'silent', maintenanceId: null, breachMinutes: 0, bins: [] },
    ],
  },
  {
    label: '09:30 CET · Post-burst recovery audit',
    spans: [
      { id: 'Span-N2', utilPct: 74, queueDelayMs: 2.6 },
      { id: 'Span-M1', utilPct: 40, queueDelayMs: 0.8 },
      { id: 'Span-E4', utilPct: 49, queueDelayMs: 1.0 },
      { id: 'Span-S1', utilPct: 42, queueDelayMs: 0.9 },
    ],
    sectors: [
      { id: 'SEC-HA', name: 'Harbor-Alpha', spanId: 'Span-N2', sinrDb: 19.6, prbPct: 57, telemetryState: 'live', maintenanceId: null, breachMinutes: 0, bins: [{ upperMs: 4, count: 385 }, { upperMs: 8, count: 112 }, { upperMs: 12, count: 3 }] },
      { id: 'SEC-HB', name: 'Harbor-Beta', spanId: 'Span-N2', sinrDb: 19.0, prbPct: 55, telemetryState: 'live', maintenanceId: null, breachMinutes: 0, bins: [{ upperMs: 4, count: 392 }, { upperMs: 8, count: 105 }, { upperMs: 12, count: 3 }] },
      { id: 'SEC-MA', name: 'Midtown-Alpha', spanId: 'Span-M1', sinrDb: 6.1, prbPct: 86, telemetryState: 'live', maintenanceId: null, breachMinutes: 10, bins: [{ upperMs: 4, count: 310 }, { upperMs: 8, count: 155 }, { upperMs: 16, count: 35 }] },
      { id: 'SEC-EA', name: 'East-Port', spanId: 'Span-E4', sinrDb: 18.1, prbPct: 51, telemetryState: 'live', maintenanceId: null, breachMinutes: 0, bins: [{ upperMs: 4, count: 395 }, { upperMs: 8, count: 102 }, { upperMs: 12, count: 3 }] },
      { id: 'GNB-09', name: 'Docklands-09', spanId: 'Span-N2', sinrDb: 17.9, prbPct: 49, telemetryState: 'live', maintenanceId: null, breachMinutes: 0, bins: [{ upperMs: 4, count: 405 }, { upperMs: 8, count: 93 }, { upperMs: 12, count: 2 }] },
    ],
  },
];

