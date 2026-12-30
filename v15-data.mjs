// D81 synthetic domain engines for 21 Retail Omni-Channel Markdown & Inventory Twin
// and 22 AI FinOps, GPU Quota & Carbon Twin.
// Pure functions, zero dependencies, zero operational writeback, zero customer/tenant PII.

// ---------------------------------------------------------------------------
// 21 RETAIL OMNI-CHANNEL MARKDOWN & INVENTORY TWIN
// ---------------------------------------------------------------------------

export const RETAIL_STYLES = [
  {
    styleId: 'STYLE-401',
    name: 'Linen Overshirt',
    role: 'Hero seasonal capsule',
    priceEur: 78,
    cogsEur: 31,
    unitMarginEur: 47,
    ownElasticity: -1.8,
    returnCostEur: 6.5,
    baseReturnRate: 0.08,
  },
  {
    styleId: 'STYLE-402',
    name: 'Core Overshirt',
    role: 'Year-round sibling staple',
    priceEur: 84,
    cogsEur: 33,
    unitMarginEur: 51,
    crossElasticityFrom401: -0.35,
    returnCostEur: 5.5,
    baseReturnRate: 0.06,
  },
];

export const RETAIL_STORES = [
  {
    storeId: 'STR-01',
    name: 'Flagship-North',
    region: 'DE-North',
    onHand: 220,
    bopisRingfence: 18,
    displayMin: 12,
    weeksOfSupply: 14.2,
    rfidAuditAgeDays: 6,
    unmetDemandUnits: 0,
  },
  {
    storeId: 'STR-02',
    name: 'Hub-Central',
    region: 'NL-West',
    onHand: 24,
    bopisRingfence: 10,
    displayMin: 8,
    weeksOfSupply: 1.6,
    rfidAuditAgeDays: 4,
    unmetDemandUnits: 140,
  },
  {
    storeId: 'STR-03',
    name: 'Store-West',
    region: 'BE-Central',
    onHand: 9,
    bopisRingfence: 6,
    displayMin: 4,
    weeksOfSupply: 2.1,
    rfidAuditAgeDays: 9,
    unmetDemandUnits: 12,
  },
  {
    storeId: 'STR-04',
    name: 'Store-Harbor',
    region: 'DK-East',
    onHand: 68,
    bopisRingfence: 8,
    displayMin: 8,
    weeksOfSupply: null,
    rfidAuditAgeDays: 47,
    unmetDemandUnits: null,
  },
];

export const RFID_AUDIT_CEILING_DAYS = 30;
export const TRANSFER_UNIT_COST_EUR = 2.4;

export function computeExportableUnits({
  onHand,
  bopisRingfence,
  displayMin,
  rfidAuditAgeDays,
  maxAuditAgeDays = RFID_AUDIT_CEILING_DAYS,
}) {
  if (
    rfidAuditAgeDays === null ||
    rfidAuditAgeDays === undefined ||
    !Number.isFinite(rfidAuditAgeDays) ||
    rfidAuditAgeDays > maxAuditAgeDays
  ) {
    return {
      usableExportable: null,
      ringfenceTotal: bopisRingfence + displayMin,
      auditState: 'Unknown',
      reason: `RFID audit overdue (${rfidAuditAgeDays ?? '?'} d > ${maxAuditAgeDays} d ceiling)`,
    };
  }
  const ringfenceTotal = bopisRingfence + displayMin;
  const usableExportable = Math.max(0, onHand - ringfenceTotal);
  return {
    usableExportable,
    ringfenceTotal,
    auditState: 'Verified',
    reason: usableExportable === 0
      ? `Blocked by BOPIS (${bopisRingfence}) + display (${displayMin}) ringfence`
      : `${usableExportable} u exportable above ${ringfenceTotal} u ringfence`,
  };
}

export function evaluateStoreRingfences(stores = RETAIL_STORES) {
  return stores.map(store => ({
    ...store,
    ...computeExportableUnits(store),
  }));
}

// Evaluates seasonal markdown vs inter-store reallocation on verified stores (STR-01..03)
// while keeping STR-04 explicitly quarantined as Unknown.
export function evaluateMarkdownPlan({
  markdownPct = 0,
  reallocate = false,
  transferUnits = 140,
  cannibalisationHalo = 'included',
  stressPct = 0,
} = {}) {
  const pct = [0, 20, 30].includes(Number(markdownPct)) ? Number(markdownPct) : 0;
  const d = pct / 100;
  const stores = evaluateStoreRingfences(RETAIL_STORES);
  const donor = stores.find(s => s.storeId === 'STR-01');
  const receiver = stores.find(s => s.storeId === 'STR-02');
  const maxTransfer = donor?.usableExportable ?? 0;
  const movedUnits = reallocate ? Math.max(0, Math.min(Number(transferUnits) || 0, maxTransfer)) : 0;
  const transferCostEur = Math.round(movedUnits * TRANSFER_UNIT_COST_EUR);

  // Verified chain baseline (Hold = 7,192 EUR net after 448 EUR base return handling).
  const baseReturnDragEur = 448;
  const promoLiftByTier = { 0: 0, 20: 2928, 30: 4120 };
  const promoReturnSurgeByTier = { 0: 0, 20: 584, 30: 944 };
  const cannibalisedByTier = { 0: 0, 20: 1120, 30: 1680 };

  const stressReturnFactor = Math.max(0.5, 1 + Number(stressPct || 0) * 0.01);
  const promoLiftEur = promoLiftByTier[pct];
  const promoReturnDragEur = Math.round(promoReturnSurgeByTier[pct] * stressReturnFactor);
  const totalReturnDragEur = Math.round(baseReturnDragEur * (pct === 0 ? stressReturnFactor : 1)) + promoReturnDragEur;
  const cannibalisedEur = cannibalisedByTier[pct];

  // Moving 140 units from Flagship-North salvage pool to Hub-Central full-price unmet demand
  // earns +4,016 EUR gross margin lift (28.6857 EUR/u) at 0% markdown, less 336 EUR transfer cost = +3,680 EUR net.
  const perTransferredGrossLift = pct === 0 ? (4016 / 140) : pct === 20 ? (2520 / 140) : (1680 / 140);
  const transferGrossLiftEur = Math.round(movedUnits * perTransferredGrossLift);

  const grossOwnContributionEur = 7640 + promoLiftEur + transferGrossLiftEur;
  const naiveNetEur = grossOwnContributionEur - baseReturnDragEur - transferCostEur;
  const verifiedNetEur = grossOwnContributionEur - totalReturnDragEur - cannibalisedEur - transferCostEur;
  const displayedNetEur = cannibalisationHalo === 'naive' ? naiveNetEur : verifiedNetEur;

  const storeLedger = stores.map(s => {
    if (s.auditState === 'Unknown') {
      return {
        ...s,
        transferDelta: null,
        projectedStock: null,
        netContributionEur: null,
        status: 'Unknown (RFID > 30 d)',
      };
    }
    const delta = s.storeId === donor.storeId ? -movedUnits : s.storeId === receiver.storeId ? movedUnits : 0;
    const baseStoreNet = s.storeId === 'STR-01' ? 4310 : s.storeId === 'STR-02' ? 2180 : 702;
    const share = s.storeId === 'STR-01' ? 0.56 : s.storeId === 'STR-02' ? 0.34 : 0.10;
    const storePromoDelta = Math.round((displayedNetEur - 7192 - (transferGrossLiftEur - transferCostEur)) * share);
    const storeTransferDelta = s.storeId === 'STR-01'
      ? -Math.round(movedUnits * 8.4)
      : s.storeId === 'STR-02'
        ? transferGrossLiftEur - transferCostEur + Math.round(movedUnits * 8.4)
        : 0;
    return {
      ...s,
      transferDelta: delta,
      projectedStock: s.onHand + delta,
      netContributionEur: baseStoreNet + storePromoDelta + storeTransferDelta,
      status: s.usableExportable === 0 ? 'Ringfence floor' : delta < 0 ? `Donor (−${ Math.abs(delta) } u)` : delta > 0 ? `Receiver (+${delta} u)` : 'Verified',
    };
  });

  return {
    markdownPct: pct,
    reallocate: Boolean(reallocate),
    movedUnits,
    cannibalisationHalo,
    stressPct: Number(stressPct || 0),
    grossOwnContributionEur,
    baseReturnDragEur,
    promoReturnDragEur,
    totalReturnDragEur,
    cannibalisedEur,
    transferCostEur,
    naiveNetEur,
    verifiedNetEur,
    displayedNetEur,
    liftVsHoldEur: displayedNetEur - 7192,
    unknownStoreCount: stores.filter(s => s.auditState === 'Unknown').length,
    stores: storeLedger,
  };
}

// ---------------------------------------------------------------------------
// 22 AI FINOPS, GPU QUOTA & CARBON TWIN
// ---------------------------------------------------------------------------

export const FINOPS_SLO_TTFT_MS = 350;
export const PAYG_SPILLOVER_EUR_PER_1M = 4.2;

export const FINOPS_REGIONS = [
  { regionId: 'DE-West', label: 'Frankfurt Metro', carbonGPerKWh: 380, annualAvgGPerKWh: 210, pue: 1.34, rttToEuMs: 4 },
  { regionId: 'SE-Central', label: 'Nordic Hydro', carbonGPerKWh: 28, annualAvgGPerKWh: 210, pue: 1.12, rttToEuMs: 87 },
  { regionId: 'NL-West', label: 'Amsterdam Edge', carbonGPerKWh: 290, annualAvgGPerKWh: 210, pue: 1.22, rttToEuMs: 9 },
  { regionId: 'IE-North', label: 'Dublin Campus', carbonGPerKWh: 245, annualAvgGPerKWh: 210, pue: 1.18, rttToEuMs: 18 },
];

export const FINOPS_PODS = [
  {
    podId: 'POD-DE01',
    regionId: 'DE-West',
    workloadId: 'Pool-Interactive-EU',
    tier: 'Interactive PTU',
    smComputePct: 54,
    hbmCapacityGb: 80,
    kvGbByContext: { '16k': 54.4, '32k': 76.8, '64k': 83.2 },
    activeTokM: 310,
    reservedCapTokM: 310,
    powerKw: 264.0,
    telemetry: 'live',
  },
  {
    podId: 'POD-DE02',
    regionId: 'DE-West',
    workloadId: 'Pool-Batch-Embed',
    tier: 'Spillover PAYG',
    smComputePct: 78,
    hbmCapacityGb: 80,
    kvGbByContext: { '16k': 48.0, '32k': 62.4, '64k': 73.6 },
    activeTokM: 420,
    reservedCapTokM: 0,
    powerKw: 277.3,
    telemetry: 'live',
  },
  {
    podId: 'POD-SE01',
    regionId: 'SE-Central',
    workloadId: 'Pool-Batch-Hydro',
    tier: 'Reserved PTU',
    smComputePct: 31,
    hbmCapacityGb: 80,
    kvGbByContext: { '16k': 36.0, '32k': 49.6, '64k': 68.8 },
    activeTokM: 180,
    reservedCapTokM: 520,
    powerKw: 192.0,
    telemetry: 'live',
  },
  {
    podId: 'POD-NL01',
    regionId: 'NL-West',
    workloadId: 'Pool-RAG-EU',
    tier: 'Reserved PTU',
    smComputePct: 61,
    hbmCapacityGb: 80,
    kvGbByContext: { '16k': 46.4, '32k': 57.6, '64k': 75.2 },
    activeTokM: 240,
    reservedCapTokM: 260,
    powerKw: 210.0,
    telemetry: 'live',
  },
  {
    podId: 'POD-SE04',
    regionId: 'SE-Central',
    workloadId: 'Pool-Reserve-SE',
    tier: 'Reserved PTU',
    smComputePct: null,
    hbmCapacityGb: 80,
    kvGbByContext: { '16k': null, '32k': null, '64k': null },
    activeTokM: 0,
    reservedCapTokM: 240,
    powerKw: null,
    telemetry: 'silent',
    sensorId: 'PDU-SE04',
  },
];

export function computeScope2KgPerH({ powerKw, pue, carbonGPerKWh }) {
  if (powerKw === null || powerKw === undefined || !Number.isFinite(powerKw)) return null;
  return Math.round(powerKw * pue * carbonGPerKWh) / 1000;
}

export function evaluateFinopsPlan({
  batchRouting = 'pin-de',
  contextCeiling = '32k',
  carbonBasis = 'hourly',
  stressPct = 0,
  waveFrame = null,
} = {}) {
  const ctx = ['16k', '32k', '64k'].includes(contextCeiling) ? contextCeiling : '32k';
  const route = ['pin-de', 'shift-se', 'force-se'].includes(batchRouting) ? batchRouting : 'pin-de';
  const basis = carbonBasis === 'naive-annual' ? 'naive-annual' : 'hourly';
  const regionMap = new Map(FINOPS_REGIONS.map(r => [r.regionId, r]));

  // Live/replay wave overrides when present
  const waveByEntity = new Map();
  if (waveFrame && Array.isArray(waveFrame.rows)) {
    for (const row of waveFrame.rows) {
      const id = row.EntityId ?? row.DeviceId;
      if (id) waveByEntity.set(id, row);
    }
  }

  const shiftedBatchTokM = route === 'shift-se' ? 340 : route === 'force-se' ? 420 : 0;
  const remainingDeBatchTokM = 420 - shiftedBatchTokM;
  const spilloverTokM = Math.max(0, Math.round(remainingDeBatchTokM * (1 + Number(stressPct || 0) * 0.005)));
  const spilloverEurPerH = Math.round(spilloverTokM * PAYG_SPILLOVER_EUR_PER_1M * 100) / 100;
  const baselineSpilloverEurPerH = Math.round(420 * PAYG_SPILLOVER_EUR_PER_1M * 100) / 100;
  const savingsEurPerH = Math.round((baselineSpilloverEurPerH - spilloverEurPerH) * 100) / 100;

  // Interactive P99 TTFT physics: KV-cache saturation above 92% triggers preemption stall;
  // forcing interactive traffic cross-region to SE-Central adds +83 ms WAN + ingress RTT.
  const baseTtftByCtx = { '16k': 212, '32k': 285, '64k': 610 };
  const stressTtftDelta = Number(stressPct || 0) > 0 ? Math.round(Number(stressPct) * 2.4) : Math.round(Number(stressPct || 0) * 1.1);
  const wanPenaltyMs = route === 'force-se' ? 83 : 0;
  const interactiveTtftMs = Math.max(140, baseTtftByCtx[ctx] + wanPenaltyMs + stressTtftDelta);
  const sloBreached = interactiveTtftMs > FINOPS_SLO_TTFT_MS;

  // Batch scope-2 carbon physics (hourly location-based vs naive flat annual average)
  let batchCarbonKgPerH;
  if (basis === 'hourly') {
    batchCarbonKgPerH = route === 'pin-de' ? 141.2 : route === 'shift-se' ? 15.4 : 9.2;
  } else {
    // Naive annual average hides the 380 vs 28 gCO2/kWh regional spread
    batchCarbonKgPerH = route === 'pin-de' ? 78.0 : route === 'shift-se' ? 54.6 : 49.8;
  }
  const baselineBatchCarbonKg = basis === 'hourly' ? 141.2 : 78.0;
  const carbonReductionPct = Math.round(((baselineBatchCarbonKg - batchCarbonKgPerH) / baselineBatchCarbonKg) * 1000) / 10;

  const pods = FINOPS_PODS.map(pod => {
    const reg = regionMap.get(pod.regionId);
    const waveRow = waveByEntity.get(pod.podId) ?? (pod.sensorId ? waveByEntity.get(pod.sensorId) : null);
    const waveSilent = waveRow && (waveRow.Value === null || waveRow.State === 'silent' || Number(waveRow.SilentSec) > 60);
    const waveStale = waveRow && String(waveRow.Quality).toLowerCase() === 'stale';

    if (pod.telemetry === 'silent' || waveSilent) {
      return {
        ...pod,
        regionLabel: reg.label,
        pue: reg.pue,
        carbonGPerKWh: basis === 'hourly' ? reg.carbonGPerKWh : reg.annualAvgGPerKWh,
        usedHbmGb: null,
        kvCachePct: null,
        effectivePowerKw: null,
        scope2KgPerH: null,
        ttftMs: null,
        status: 'Unknown',
        reason: `${pod.sensorId ?? pod.podId} Redfish/DCIM silent (> 90 s) · excluded from placement`,
      };
    }

    let usedHbmGb = pod.kvGbByContext[ctx];
    if (pod.podId === 'POD-SE01' && shiftedBatchTokM > 0) usedHbmGb = Math.min(73.6, usedHbmGb + 14.4);
    if (pod.podId === 'POD-DE02' && shiftedBatchTokM > 0) usedHbmGb = Math.max(18.0, usedHbmGb - 34.0);
    if (waveRow && typeof waveRow.Value === 'number' && waveRow.Metric === 'kv_cache_pct' && ctx === '32k' && route === 'pin-de') {
      usedHbmGb = Math.round((waveRow.Value / 100) * pod.hbmCapacityGb * 10) / 10;
    }

    const rawKvPct = Math.round((usedHbmGb / pod.hbmCapacityGb) * 1000) / 10;
    const kvCachePct = Math.min(100, rawKvPct);
    const effectivePowerKw = pod.podId === 'POD-DE02'
      ? (route === 'pin-de' ? 277.3 : route === 'shift-se' ? 68.4 : 24.0)
      : pod.podId === 'POD-SE01'
        ? (route === 'pin-de' ? 192.0 : route === 'shift-se' ? 248.0 : 268.0)
        : pod.powerKw;
    const gPerKwh = basis === 'hourly' ? reg.carbonGPerKWh : reg.annualAvgGPerKWh;
    const scope2KgPerH = Math.round(((effectivePowerKw * reg.pue * gPerKwh) / 1000) * 10) / 10;
    const podTtftMs = pod.podId === 'POD-DE01' ? interactiveTtftMs : rawKvPct > 92 ? 410 : 195;

    let status = 'Healthy';
    if (waveStale) status = 'Stale telemetry';
    else if (pod.podId === 'POD-DE01' && sloBreached) status = 'SLO breach';
    else if (rawKvPct >= 95) status = 'KV-cache wall';
    else if (pod.podId === 'POD-DE02' && spilloverTokM > 0) status = 'Spillover PAYG';

    return {
      ...pod,
      regionLabel: reg.label,
      pue: reg.pue,
      carbonGPerKWh: gPerKwh,
      usedHbmGb,
      rawKvPct,
      kvCachePct,
      effectivePowerKw,
      scope2KgPerH,
      ttftMs: podTtftMs,
      activeTokM: pod.podId === 'POD-DE02' ? remainingDeBatchTokM : pod.podId === 'POD-SE01' ? 180 + shiftedBatchTokM : pod.activeTokM,
      status,
      reason: status === 'KV-cache wall'
        ? `${kvCachePct}% HBM (${usedHbmGb} / ${pod.hbmCapacityGb} GB) despite ${pod.smComputePct}% SM compute`
        : status === 'SLO breach'
          ? `TTFT ${podTtftMs} ms > ${FINOPS_SLO_TTFT_MS} ms SLO`
          : status === 'Spillover PAYG'
            ? `${spilloverTokM}M tok/h spilling at €${PAYG_SPILLOVER_EUR_PER_1M.toFixed(2)}/1M`
            : `${kvCachePct}% HBM · reserved PTU headroom`,
    };
  });

  const knownKw = pods.filter(p => p.effectivePowerKw !== null).reduce((acc, p) => acc + p.effectivePowerKw, 0);
  const unknownPods = pods.filter(p => p.status === 'Unknown');

  return {
    batchRouting: route,
    contextCeiling: ctx,
    carbonBasis: basis,
    stressPct: Number(stressPct || 0),
    shiftedBatchTokM,
    spilloverTokM,
    spilloverEurPerH,
    savingsEurPerH,
    interactiveTtftMs,
    sloBreached,
    batchCarbonKgPerH,
    carbonReductionPct,
    knownFleetKw: Math.round(knownKw * 10) / 10,
    unknownPodCount: unknownPods.length,
    pods,
  };
}
