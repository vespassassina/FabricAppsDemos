// Local preview only. A deterministic Decision projection for each of the 20 experiences, so the
// scenario disclosure works offline. It mirrors the connected Decision table shape (ten fields) and is
// never shipped in the Fabric package: production reads Decision from the model and has no fallback.
// Unknown stays null in every experience; it is never coerced to zero.

// Each entry: metric, unit, period, two segments, a shared evidence note, the note for an Unknown row,
// and eight rows of [segment index, entity, baseline, scenario].
const SPECS = {
  '01': ['revenue_vs_plan', 'EUR m', '2026-Q4', ['Retail & Corporate', 'Online & Partner'], 'Booked revenue against plan in the synthetic regional close.', 'Close adjustment not yet posted, so the scenario is Unknown.',
    [[0, 'North', 4.12, 4.18], [0, 'South', 3.45, 3.51], [0, 'East', 2.88, 2.74], [0, 'West', 2.64, 2.64],
     [1, 'North', 2.95, 3.08], [1, 'South', 2.41, 2.49], [1, 'East', 1.92, 1.71], [1, 'West', 1.84, null]]],
  '02': ['attrition_rate', '%', '2026-Q4', ['Enterprise & Division', 'Departments & Cohorts'], 'Annualised leaver rate per governed cohort in the synthetic HR snapshot.', 'Cohort below five people is suppressed, so the value is Unknown.',
    [[0, 'Enterprise', 8.4, 8.2], [0, 'Division 1', 7.9, 7.6], [0, 'Division 2', 8.8, 9.1], [0, 'Division 3', 8.1, 8.1],
     [1, 'Department 01', 9.6, 10.8], [1, 'Department 02', 7.4, 7.1], [1, 'Department 03', 8.2, 7.9], [1, 'Sub-team (<5)', 4.0, null]]],
  '03': ['stop_duration', 'min', '2026-12', ['Filler line', 'Packing line'], 'Unplanned stop minutes around the recorded stop window.', 'Sensor offline before the stop, so the value is Unknown.',
    [[0, 'Filler', 30, 20], [0, 'Heat spike', 14, 10], [0, 'Pressure drop', 4, 4], [0, 'Interlock', 0, 2],
     [1, 'Packing', 22, 12], [1, 'Switch chatter', 9, 6], [1, 'Guard open', 2, null], [1, 'Conveyor', 8, 5]]],
  '04': ['good_output', 'units/h', '2026-12', ['Primary lines', 'Secondary lines'], 'Confirmed good units per hour against schedule, sealed intervals only.', 'Heartbeat missing on Line 03 at 10:00, so output is Unknown and not downtime.',
    [[0, 'Line 01', 1180, 1120], [0, 'Line 02', 1240, 1262], [0, 'Line 03', 960, null], [0, 'Line 01 buffer', 0, 40],
     [1, 'Line 04', 1010, 1035], [1, 'Line 05', 1290, 1305], [1, 'Line 06', 720, 688], [1, 'Line 05 buffer', 60, 60]]],
  '05': ['arrival_delay', 'h', '2026-12', ['Rotterdam hub', 'Santos hub'], 'Forecast arrival delay per synthetic sea corridor.', 'Position signal lost on S-403, so the delay is Unknown.',
    [[0, 'Rotterdam → Singapore', 5, -1], [0, 'Rotterdam → Dubai', -2, 1], [0, 'Rotterdam → Durban', 3, null], [0, 'Rotterdam feeder', 0, 0],
     [1, 'Santos → Rotterdam', 7, 6], [1, 'Santos → Lagos', -2, -2], [1, 'Santos → Dubai', -3, -4], [1, 'Santos coastal', 2, 1]]],
  '06': ['mtm_revaluation', 'EUR k', '2026-12', ['Softs book', 'Dairy & sweetener'], 'Mark-to-market revaluation split from price and EUR/USD in the physical forward book.', 'Closing curve fix withheld for audit check, so the revaluation is Unknown.',
    [[0, 'Cocoa · Mar', 114.0, 142.5], [0, 'Cocoa · May', 48.0, 56.0], [0, 'Cocoa FX leg', -6.0, 0], [0, 'Cocoa · Sep', 32.0, null],
     [1, 'Sugar · May', 28.5, -28.5], [1, 'Butter · Jul', 76.0, 114.0], [1, 'Sugar · Oct', 19.0, 19.0], [1, 'Butter · Oct', 41.0, 34.0]]],
  '07': ['feature_drift', 'TV', '2026-12', ['Grade A & All grades', 'Grade B cohort'], 'Total variation drift per deployed vision and grading model.', 'Outcome labels still inside maturity window, so drift review is Unknown.',
    [[0, 'Sorter v3', 0.30, 0.24], [0, 'Yield v5', 0.03, 0.03], [0, 'Vision v2', 0.23, 0.18], [0, 'Sorter v3 · Grade A', 0.02, 0],
     [1, 'Sorter v3 · Grade B', 0.02, 0.04], [1, 'Yield v5 · Grade B', 0.01, 0.01], [1, 'Vision v2 · Grade B', 0.14, null], [1, 'Vision v2 · Holdout', 0.08, 0.06]]],
  '08': ['state_of_charge', '%', '2026-12', ['Central depot', 'Airport depot'], 'Battery state of charge per connected vehicle at the selected replay cut.', 'Telemetry stale on EV-102 at 09:00, so charge eligibility is Unknown.',
    [[0, 'EV-101', 60, 60], [0, 'EV-102', 90, null], [0, 'EV-103', 82, 82], [0, 'EV-104', 43, 68],
     [1, 'EV-201', 88, 88], [1, 'EV-202', 68, 68], [1, 'EV-203', 59, 84], [1, 'EV-204', 0, 75]]],
  '09': ['vacant_energy', 'kWh', '2026-12', ['Floor 1', 'Floor 2'], 'Directly metered energy measured in confirmed vacant intervals per zone.', 'Occupancy sensor unconfirmed in Lobby, so vacant energy is Unknown and not zero.',
    [[0, 'Studio', 4.0, 2.5], [0, 'Meeting', 1.0, 1.0], [0, 'Lobby', 2.0, null], [0, 'Lab', 2.0, 1.5],
     [1, 'Studio · F2', 4.0, 3.0], [1, 'Meeting · F2', 2.0, 2.0], [1, 'Lobby · F2', 0, 1.0], [1, 'Lab · F2', 3.0, 2.0]]],
  '10': ['spare_beds', 'beds', '2026-12', ['Acute wards', 'General wards'], 'Usable staffed spare beds per ward after temporary closures.', '09:00 census not yet filed by North ward, so spare beds are Unknown.',
    [[0, 'East', 2, 1], [0, 'West', 6, 6], [0, 'North', 1, null], [0, 'Acute overflow', 0, 2],
     [1, 'South', 4, 3], [1, 'East step-down', 3, 4], [1, 'West step-down', 5, 5], [1, 'South observation', 2, 1]]],
  '11': ['closing_stock', 'units', '2026-12', ['Confirmed receipts', 'Unconfirmed dock'], 'Projected Day-4 depot stock in commercial housekeeping units.', 'Demand plan incomplete on Towel reserve line, so projected stock is Unknown.',
    [[0, 'Linen', 200, -500], [0, 'Soap', 300, 300], [0, 'Towels', -100, -100], [0, 'Pillowcases', 400, 350],
     [1, 'Laundry carts', 0, 0], [1, 'Blankets', 600, 450], [1, 'Hygiene kits', 250, 200], [1, 'Towel reserve', 300, null]]],
  '12': ['contribution_after_fulfilment', 'EUR k', '2026-Q4', ['Delivery & Collection', 'Store channel'], 'Cohort contribution in EUR thousand after discount, returns, fulfilment and handling.', 'Returns window still open on Seasonal bundle, so contribution is Unknown.',
    [[0, 'Apparel · Delivery', 3.0, -13.0], [0, 'Home · Delivery', 2.0, -14.0], [0, 'Outdoor · Delivery', 11.0, -5.0], [0, 'Apparel · Collection', 19.0, 3.0],
     [1, 'Apparel · Store', 22.0, 6.0], [1, 'Home · Store', 21.0, 5.0], [1, 'Outdoor · Store', 30.0, 14.0], [1, 'Seasonal bundle', 8.0, null]]],
  '13': ['offers_to_review', 'offers', '2026-12', ['09:30 cut', '10:30 cut'], 'Service offers with unresolved conflicting notices at the selected knowledge cut.', 'Archives has no current notice, so status stays Unknown rather than Open.',
    [[0, 'Library', 2, 2], [0, 'Reading room', 2, 0], [0, 'Archives', 0, null], [0, 'Bookmobile', 0, 0],
     [1, 'Library · Study seats', 2, 2], [1, 'Reading room · Returns', 2, 0], [1, 'Family assistance', 1, 0], [1, 'Water relay', 1, 1]]],
  '14': ['net_buy_qty', 'units', '2026-12', ['Matched bearings', 'Alternate seals'], 'Net purchase quantity after subtracting unreserved approved stock.', 'Warehouse cycle count pending on housing assembly, so available stock is Unknown.',
    [[0, 'BR-351 (2RS)', 2, 3], [0, 'P-04 Pump kit', 1, 1], [0, 'S-21 Stock pool', 2, 2], [0, 'Housing seal kit', 4, null],
     [1, 'BR-352 (ZZ excluded)', 0, 0], [1, 'C-41 Contract lot', 2, 3], [1, 'Shaft sleeve 35mm', 1, 2], [1, 'Lubricant pack', 6, 6]]],
  '15': ['shortfall_units', 'units', '2026-12', ['Shift A hours', 'Handover actions'], 'Confirmed hourly shortfall and open follow-up actions on North Works Line 04.', '14:00 hour still running at 13:10 snapshot, so unconfirmed count is Unknown.',
    [[0, 'Hour 09:00', 28, 28], [0, 'Hour 08:00', 2, 2], [0, 'Hour 06:00', 0, 0], [0, 'Hour 13:00', 0, null],
     [1, 'K-104 Material wait', 28, 0], [1, 'Q-17 Label skew', 6, 6], [1, 'P-12 Guard check', 4, 4], [1, 'Line 04 total', 24, 24]]],
  '16': ['feeder_loading', 'MW', '2026-12', ['Substation North', 'Substation South'], 'Feeder loading against the battery reserve in the synthetic grid.', 'Feeder FDR-06 is silent, so loading is Unknown and not zero.',
    [[0, 'FDR-01', 14.2, 16.8], [0, 'FDR-02', 7.5, 6.9], [0, 'FDR-03', 11.0, 13.4], [0, 'FDR-06', 9.1, null],
     [1, 'FDR-04', 12.6, 12.6], [1, 'FDR-05', 8.3, 10.2], [1, 'F-14', 5.7, 4.1], [1, 'FDR-07', 0, 3.8]]],
  '17': ['excursion_minutes', 'min', '2026-12', ['Lots A', 'Lots B'], 'Minutes above the cold-chain limit per biologics lot.', 'Logger gap, so the excursion is Unknown and the lot stays on hold.',
    [[0, 'Lot BX-101', 0, 14], [0, 'Lot BX-102', 22, 18], [0, 'Lot BX-103', 6, 6], [0, 'Lot BX-104', 31, null],
     [1, 'Lot BY-201', 3, 9], [1, 'Lot BY-202', 0, 0], [1, 'Lot BY-203', 17, 11], [1, 'Lot BY-204', 8, 12]]],
  '18': ['prb_utilisation', '%', '2026-12', ['Harbor', 'Ring road'], 'Radio resource utilisation per gNodeB and microwave link.', 'Site GNB-09 is silent, so utilisation is Unknown and not zero.',
    [[0, 'GNB-01', 62, 71], [0, 'GNB-02', 54, 51], [0, 'GNB-03', 78, 86], [0, 'GNB-09', 66, null],
     [1, 'GNB-04', 49, 52], [1, 'GNB-05', 83, 79], [1, 'MW-409', 71, 88], [1, 'GNB-06', 0, 24]]],
  '19': ['layer_loss', 'EUR m', '2026-12', ['Property cat', 'Marine'], 'Modelled loss to each treaty layer after hours-clause aggregation.', 'Claim layer pending, so the loss is Unknown.',
    [[0, 'Layer 1', 18.0, 24.5], [0, 'Layer 2', 6.4, 12.9], [0, 'Layer 3', 0, 3.1], [0, 'Layer 4', 0, null],
     [1, 'Layer 1', 9.2, 8.7], [1, 'Layer 2', 2.3, 4.6], [1, 'Layer 3', 0, 0.9], [1, 'Layer 4', 0, 0]]],
  '20': ['turnaround_delay', 'min', '2026-12', ['Pier A', 'Pier B'], 'Departure delay against slot tolerance per gate turnaround.', 'Ground support unit GSE-FUEL-07 is silent, so delay is Unknown.',
    [[0, 'Gate A1', 6, 11], [0, 'Gate A2', 14, 9], [0, 'Gate A3', 0, 4], [0, 'GSE-FUEL-07', 8, null],
     [1, 'Gate B1', 3, 3], [1, 'Gate B2', 17, 22], [1, 'Gate B3', 9, 5], [1, 'Gate B4', 12, 15]]],
  '21': ['realised_margin', 'EUR', '2026-12', ['Flagships', 'Suburban'], 'Realised seasonal cohort net margin after cannibalisation, return surge and transfer logistics.', 'Store STR-04 RFID cycle count is 47 days old, so exportable margin is Unknown.',
    [[0, 'STR-01', 3840, 3640], [0, 'STR-04', 1120, null], [0, 'SKU-8840', 2480, 3190], [0, 'SKU-8842', 1680, 1680],
     [1, 'STR-02', 1920, 4200], [1, 'STR-03', 1432, 3032], [1, 'BOPIS-Pool', 960, 960], [1, 'Lane-North', 0, -588]]],
  '22': ['spillover_cost', 'EUR/h', '2026-12', ['DE-West', 'SE-Central'], 'Hourly PAYG token spillover above reserved PTU envelopes per liquid-cooled GPU pod.', 'Rack meter PDU-SE04 is silent over 90 s, so POD-SE04 telemetry is Unknown.',
    [[0, 'POD-DE01', 1120, 216], [0, 'POD-DE02', 644, 120], [0, 'WL-COPILOT', 410, 216], [0, 'WL-RAG', 710, 120],
     [1, 'POD-SE03', 0, 0], [1, 'POD-SE04', 0, null], [1, 'WL-BATCH', 520, 0], [1, 'WL-EVAL', 124, 0]]],
};

// Each entry: primary [metric, unit, currentPeriod, priorPeriod], two segments, shared evidence note,
// Unknown note, eight primary rows of [segment index, entity, baseline, scenario], and two secondary
// [metric, unit, note, [[segmentIdx, entity, baseline, scenario], ...]] slices.
const EXTRA_METRICS = {
  '01': ['2026-Q3',
    ['net_fee_yield', 'bps', 'Net fee yield after rebates across regional books.', [[0, 'North', 48.2, 49.0], [0, 'East', 41.6, 39.4], [1, 'South', 44.8, 45.2], [1, 'West', 43.0, null]]],
    ['unreconciled_close', 'EUR m', 'Unreconciled inter-region close adjustments at cutoff.', [[0, 'South', 0.4, 0], [0, 'West', 0, 0], [1, 'East', 0.9, 0.2], [1, 'North', 0.3, 0]]]],
  '02': ['2026-Q3',
    ['overtime_share', '%', 'Overtime ticks as share of scheduled FTE capacity in the governed HR cohort.', [[0, 'Enterprise', 6.4, 6.1], [0, 'Division 1', 7.2, 6.8], [1, 'Department 01', 9.8, 10.4], [1, 'Sub-team (<5)', 2.0, null]]],
    ['open_req_age', 'days', 'Median open requisition age for approved backfill roles.', [[0, 'Division 2', 38, 31], [0, 'Division 3', 42, 42], [1, 'Department 02', 0, 0], [1, 'Department 03', 35, 29]]]],
  '03': ['2026-11',
    ['precursor_lead', 'min', 'Minutes between precursor sensor anomaly and primary line stop.', [[0, 'Heat spike', 14, 14], [0, 'Pressure drop', 4, 4], [1, 'Switch chatter', 9, 9], [1, 'Guard open', 2, null]]],
    ['reject_packs', 'packs', 'Rejected packs quarantined during pre-stop transients.', [[0, 'Filler', 48, 36], [0, 'Interlock', 0, 6], [1, 'Packing', 35, 22], [1, 'Conveyor', 19, 15]]]],
  '04': ['2026-11',
    ['oee_availability', '%', 'Sealed shift availability across active PLC intervals.', [[0, 'Line 01', 77.5, 86.1], [0, 'Line 03', 80.3, null], [1, 'Line 04', 83.6, 86.1], [1, 'Line 06', 76.7, 63.9]]],
    ['reject_count', 'units', 'Confirmed line rejects per replay hour.', [[0, 'Line 02', 6, 9], [1, 'Line 05', 4, 7], [0, 'Line 01 buffer', 0, 2], [1, 'Line 05 buffer', 3, 3]]]],
  '05': ['2026-11',
    ['transfer_slack', 'h', 'Remaining hub connection slack before missed feeder departure.', [[0, 'Rotterdam → Singapore', 3, 4], [0, 'Rotterdam → Durban', -2, null], [1, 'Santos → Rotterdam', -3, -2], [1, 'Santos → Lagos', 4, 4]]],
    ['promise_window', 'h', 'Contracted corridor transit promise window.', [[0, 'Rotterdam → Dubai', 28, 28], [0, 'Rotterdam feeder', 0, 12], [1, 'Santos → Dubai', 55, 55], [1, 'Santos coastal', 18, 18]]]],
  '06': ['2026-11',
    ['open_tonnage', 't', 'Remaining open physical forward tonnage at close.', [[0, 'Cocoa · Mar', 300, 300], [0, 'Cocoa · Sep', 200, null], [1, 'Sugar · May', 600, 600], [1, 'Butter · Jul', 400, 400]]],
    ['fx_bridge_impact', 'EUR k', 'EUR/USD translation impact isolated from commodity curve moves.', [[0, 'Cocoa · Mar', 6.0, 12.0], [0, 'Cocoa FX leg', 0, 0], [1, 'Sugar · May', 3.0, 1.5], [1, 'Butter · Jul', 4.0, 8.0]]]],
  '07': ['2026-11',
    ['label_coverage', '%', 'Share of due predictions with observed ground-truth labels.', [[0, 'Sorter v3', 80.0, 80.0], [0, 'Yield v5', 90.0, 90.0], [0, 'Vision v2', 57.1, 64.3], [1, 'Vision v2 · Grade B', 57.1, null]]],
    ['observed_grade_share', '%', 'Observed share of batches falling into the monitored grade bin.', [[0, 'Sorter v3 · Grade A', 88.0, 90.0], [1, 'Sorter v3 · Grade B', 28.0, 30.0], [1, 'Yield v5 · Grade B', 29.0, 29.0], [1, 'Vision v2 · Holdout', 0, 16.0]]]],
  '08': ['2026-11',
    ['ready_at_60', 'cars', 'Parked vehicles at or above 60% SoC with fresh telemetry.', [[0, 'EV-101', 1, 1], [0, 'EV-102', 0, null], [1, 'EV-201', 1, 1], [1, 'EV-203', 0, 1]]],
    ['depot_demand', 'bookings', 'Unassigned morning wave reservations per depot.', [[0, 'EV-103', 2, 3], [0, 'EV-104', 2, 3], [1, 'EV-202', 2, 3], [1, 'EV-204', 0, 3]]]],
  '09': ['2026-11',
    ['interval_intensity', 'kWh', 'Quarter-hour meter delta per room and active meter link.', [[0, 'Studio', 2.0, 2.0], [0, 'Lobby', 1.0, null], [1, 'Studio · F2', 2.0, 2.0], [1, 'Lab · F2', 3.0, 2.0]]],
    ['occupied_baseline', 'kWh', 'Energy measured during confirmed occupied comparison intervals.', [[0, 'Meeting', 1.0, 1.0], [0, 'Lab', 2.0, 0], [1, 'Meeting · F2', 2.0, 2.0], [1, 'Lobby · F2', 0, 0]]]],
  '10': ['2026-11',
    ['blocked_beds', 'beds', 'Temporary turnaround and isolation blocks deducted from staffed beds.', [[0, 'East', 3, 3], [0, 'North', 2, null], [0, 'West', 1, 1], [1, 'South', 0, 0]]],
    ['usable_occupancy', '%', 'Occupied share of usable staffed beds at the census cut.', [[0, 'East', 90.9, 95.5], [0, 'West', 73.9, 73.9], [1, 'South', 75.0, 81.3], [1, 'East step-down', 78.0, 74.0]]]],
  '11': ['2026-11',
    ['scheduled_receipt', 'units', 'Confirmed Day-2 inbound replenishment tranche in commercial units.', [[0, 'Linen', 700, 0], [0, 'Soap', 0, 0], [0, 'Towels', 0, 0], [1, 'Towel reserve', 200, null]]],
    ['four_day_demand', 'units', 'Total four-day housekeeping draw across the depot horizon.', [[0, 'Linen', 1500, 1500], [0, 'Soap', 1500, 1500], [0, 'Towels', 1500, 1500], [1, 'Laundry carts', 600, 600]]]],
  '12': ['2026-Q3',
    ['refund_drag', 'EUR k', 'Cohort return and refund cost deducted from gross revenue.', [[0, 'Apparel · Delivery', 12.0, 12.0], [0, 'Outdoor · Delivery', 21.0, 21.0], [1, 'Home · Store', 6.0, 6.0], [1, 'Seasonal bundle', 9.0, null]]],
    ['fulfilment_handling', 'EUR k', 'Combined pick, pack, delivery and return handling cost.', [[0, 'Apparel · Delivery', 24.0, 24.0], [0, 'Apparel · Collection', 8.0, 8.0], [1, 'Apparel · Store', 5.0, 5.0], [1, 'Outdoor · Store', 0, 5.0]]]],
  '13': ['2026-11',
    ['conflicting_services', 'services', 'Services with unwithdrawn contradicting notices at the cut.', [[0, 'Library', 1, 1], [0, 'Reading room', 1, 0], [0, 'Archives', 0, null], [0, 'Bookmobile', 0, 0]]],
    ['corroborated_notices', 'notices', 'Independent non-copy desk statements linked to the service.', [[0, 'Library', 2, 2], [0, 'Reading room', 2, 2], [1, 'Family assistance', 1, 1], [1, 'Water relay', 2, 2]]]],
  '14': ['2026-11',
    ['approved_unreserved_stock', 'units', 'Approved stock S-21 on hand minus active maintenance reservations.', [[0, 'BR-351 (2RS)', 2, 2], [0, 'Housing seal kit', 3, null], [1, 'BR-352 (ZZ excluded)', 0, 0], [1, 'Lubricant pack', 6, 6]]],
    ['contract_net_value', 'EUR', 'Net purchase value under active contract C-41 at EUR 48 per unit.', [[0, 'BR-351 (2RS)', 96, 144], [0, 'P-04 Pump kit', 48, 48], [1, 'C-41 Contract lot', 96, 144], [1, 'Shaft sleeve 35mm', 32, 64]]]],
  '15': ['2026-11',
    ['shift_attainment', '%', 'Confirmed good units divided by planned shift output.', [[0, 'Hour 09:00', 72.0, 72.0], [0, 'Hour 08:00', 98.0, 98.0], [0, 'Hour 13:00', 99.0, null], [1, 'Line 04 total', 96.0, 97.0]]],
    ['overdue_actions', 'cards', 'Open kanban follow-up cards past their target check time.', [[1, 'K-104 Material wait', 0, 0], [1, 'Q-17 Label skew', 0, 0], [1, 'P-12 Guard check', 1, 1], [0, 'Hour 06:00', 0, 0]]]],
  '16': ['2026-11',
    ['reactive_margin', 'MVAr', 'Inductive reactive power margin before tap-changer saturation.', [[0, 'FDR-01', 4.8, 3.9], [0, 'FDR-06', 3.2, null], [1, 'FDR-04', 1.4, 4.2], [1, 'FDR-07', 6.0, 5.1]]],
    ['bess_usable_reserve', 'MWh', 'Dispatchable BESS energy net of 20% FCR floor and inverter losses.', [[0, 'FDR-02', 6.4, 5.1], [0, 'FDR-03', 4.9, 3.6], [1, 'FDR-05', 5.8, 4.2], [1, 'F-14', 3.1, 3.1]]]],
  '17': ['2026-11',
    ['kelvin_mkt', 'degC', 'Arrhenius kinetic mean temperature across validated custody loggers.', [[0, 'Lot BX-101', 4.9, 5.4], [0, 'Lot BX-104', 6.8, null], [1, 'Lot BY-201', 5.1, 5.3], [1, 'Lot BY-203', 6.2, 5.6]]],
    ['release_eligible_vials', 'vials', 'GMP vials cleared for Qualified Person disposition.', [[0, 'Lot BX-102', 4200, 4200], [0, 'Lot BX-103', 3800, 3800], [1, 'Lot BY-202', 0, 2600], [1, 'Lot BY-204', 5100, 4800]]]],
  '18': ['2026-11',
    ['pooled_p99_latency', 'ms', 'Nearest-rank pooled TWAMP histogram p99 slice latency.', [[0, 'GNB-01', 8.4, 7.6], [0, 'GNB-09', 9.1, null], [1, 'GNB-04', 7.2, 7.4], [1, 'MW-409', 14.8, 8.9]]],
    ['optical_span_headroom', 'dB', 'DWDM transport optical power budget margin above FEC threshold.', [[0, 'GNB-02', 6.2, 6.5], [0, 'GNB-03', 3.8, 5.4], [1, 'GNB-05', 4.1, 5.9], [1, 'GNB-06', 7.0, 6.8]]]],
  '19': ['2026-11',
    ['reinstatement_premium', 'EUR m', 'Pro-rata 100% reinstatement premium triggered by ceded layer erosion.', [[0, 'Layer 1', 5.4, 6.0], [0, 'Layer 4', 0, null], [1, 'Layer 1', 2.8, 2.6], [1, 'Layer 2', 0.7, 1.4]]],
    ['aggregate_headroom', 'EUR m', 'Remaining annual aggregate treaty limit after inuring quota share.', [[0, 'Layer 2', 63.6, 57.1], [0, 'Layer 3', 90.0, 86.9], [1, 'Layer 3', 90.0, 89.1], [1, 'Layer 4', 120.0, 120.0]]]],
  '20': ['2026-11',
    ['holdover_margin', 'min', 'Remaining SAE Type IV de-icing holdover buffer at runway threshold.', [[0, 'Gate A1', 14, 9], [0, 'GSE-FUEL-07', 11, null], [1, 'Gate B1', 19, 19], [1, 'Gate B2', 4, -1]]],
    ['critical_path_slack', 'min', 'CPM turnaround task float before TOBT target off-block breach.', [[0, 'Gate A2', 2, 7], [0, 'Gate A3', 8, 5], [1, 'Gate B3', 5, 9], [1, 'Gate B4', 0, 3]]]],
  '21': ['2026-11',
    ['exportable_units', 'units', 'Backroom stock eligible for inter-store transfer above BOPIS and display ringfences.', [[0, 'STR-01', 190, 50], [0, 'STR-04', 9, null], [1, 'STR-02', 6, 86], [1, 'STR-03', 0, 59]]],
    ['cannibalisation_drag', 'EUR', 'Full-price margin lost on sibling SKU-8842 during promotional markdowns.', [[0, 'STR-01', 0, 820], [0, 'SKU-8842', 0, 1680], [1, 'STR-02', 0, 460], [1, 'STR-03', 0, 400]]]],
  '22': ['2026-11',
    ['kv_cache_occupancy', '%', 'Peak HBM3e KV-cache memory watermark across active context windows.', [[0, 'POD-DE01', 96, 68], [0, 'POD-DE02', 88, 54], [1, 'POD-SE03', 42, 79], [1, 'POD-SE04', 51, null]]],
    ['scope2_carbon_rate', 'kgCO2/h', 'PUE-adjusted regional Scope-2 operational carbon emission rate.', [[0, 'POD-DE01', 81.7, 69.1], [0, 'POD-DE02', 79.8, 57.4], [1, 'POD-SE03', 3.7, 5.1], [1, 'WL-BATCH', 46.2, 5.1]]]],
};

function priorShift(val, idx) {
  if (val === null || val === 0) return val;
  const delta = ((idx % 3) - 1) * 0.08 + 0.04;
  return Math.round(val * (1 - delta) * 100) / 100;
}

export function decisionSample(id) {
  const spec = SPECS[id];
  if (!spec) throw Error(`No decision sample for experience "${id}"`);
  const [metric, unit, period, segments, note, unknownNote, rows] = spec;
  const [priorPeriod, m2, m3] = EXTRA_METRICS[id];
  const out = [];
  const pushRow = (per, segIdx, entity, met, u, base, scen, baseNote) => {
    const ordinal = out.length + 1;
    out.push({
      ordinal,
      period: per,
      segment: segments[segIdx],
      entity,
      metric: met,
      unit: u,
      baseline: base,
      scenario: scen,
      evidence: base === null || scen === null ? `${baseNote} ${unknownNote}` : baseNote,
      sourcekey: `DEC-${id}-${String(ordinal).padStart(2, '0')}`,
    });
  };
  for (const [seg, entity, base, scen] of rows) pushRow(period, seg, entity, metric, unit, base, scen, note);
  rows.forEach(([seg, entity, base, scen], idx) => {
    pushRow(priorPeriod, seg, entity, metric, unit, priorShift(base, idx), priorShift(scen, idx + 1), `${note} Prior comparative window (${priorPeriod}).`);
  });
  for (const [met, u, metNote, metRows] of [m2, m3]) {
    for (const [seg, entity, base, scen] of metRows) pushRow(period, seg, entity, met, u, base, scen, metNote);
  }
  return out;
}
