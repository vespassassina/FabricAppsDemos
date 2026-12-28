// Local preview only. A deterministic Decision projection for each of the 20 experiences, so the
// scenario disclosure works offline. It mirrors the connected Decision table shape (ten fields) and is
// never shipped in the Fabric package: production reads Decision from the model and has no fallback.
// Unknown stays null in every experience; it is never coerced to zero.

// Each entry: metric, unit, period, two segments, a shared evidence note, the note for an Unknown row,
// and eight rows of [segment index, entity, baseline, scenario].
const SPECS = {
  '01': ['revenue_vs_plan', 'EUR m', '2026-Q4', ['EMEA', 'Americas'], 'Booked revenue against plan in the synthetic close.', 'Close adjustment not yet posted, so the scenario is Unknown.',
    [[0, 'Industrial', 412.5, 398.2], [0, 'Services', 188.4, 201.9], [0, 'Software', 96.0, 104.3], [0, 'Licensing', 41.2, 41.2],
     [1, 'Industrial', 355.8, 331.0], [1, 'Services', 143.6, 150.2], [1, 'Software', 120.4, 131.7], [1, 'Licensing', 52.9, null]]],
  '02': ['attrition_rate', '%', '2026-Q4', ['Engineering', 'Operations'], 'Annualised leaver rate per team in the synthetic HR snapshot.', 'Cohort below five people is suppressed, so the value is Unknown.',
    [[0, 'Platform', 9.4, 11.2], [0, 'Data', 7.8, 7.1], [0, 'Security', 6.2, 6.9], [0, 'Research', 4.0, null],
     [1, 'Plant crew', 14.6, 12.3], [1, 'Logistics', 12.1, 13.8], [1, 'Quality', 8.3, 8.3], [1, 'Maintenance', 10.7, 9.4]]],
  '03': ['stop_duration', 'min', '2026-12', ['Line A', 'Line B'], 'Unplanned stop minutes before the recorded stop event.', 'Sensor offline before the stop, so the value is Unknown.',
    [[0, 'Filler', 42, 31], [0, 'Capper', 18, 22], [0, 'Labeller', 27, 27], [0, 'Palletiser', 0, 9],
     [1, 'Filler', 36, 40], [1, 'Capper', 12, 8], [1, 'Labeller', 51, null], [1, 'Palletiser', 15, 11]]],
  '04': ['good_output', 'units/h', '2026-12', ['Packaging', 'Assembly'], 'Confirmed good units per hour against schedule, sealed intervals only.', 'Device silent, so output is Unknown and not downtime.',
    [[0, 'Line 1', 1180, 1120], [0, 'Line 2', 1240, 1262], [0, 'Line 3', 960, 985], [0, 'Line 4', 1010, null],
     [1, 'Line 5', 720, 688], [1, 'Line 6', 745, 760], [1, 'Line 7', 810, 802], [1, 'Line 8', 690, 705]]],
  '05': ['arrival_delay', 'h', '2026-12', ['Sea', 'Air'], 'Forecast arrival delay per synthetic lane.', 'Position signal lost, so the delay is Unknown.',
    [[0, 'Rotterdam to Singapore', 18, 30], [0, 'Hamburg to Santos', 9, 7], [0, 'Antwerp to Durban', 24, 24], [0, 'Valencia to Haifa', 5, null],
     [1, 'Frankfurt to Chicago', 3, 6], [1, 'Amsterdam to Dubai', 4, 2], [1, 'Paris to Montreal', 0, 5], [1, 'Vienna to Tokyo', 7, 9]]],
  '06': ['mtm_revaluation', 'EUR m', '2026-12', ['Metals', 'Energy'], 'Mark-to-market change split from price and FX in the synthetic book.', 'No price fix received, so the revaluation is Unknown.',
    [[0, 'Copper', 3.8, 5.1], [0, 'Aluminium', -1.2, -2.6], [0, 'Nickel', 0.9, 0.4], [0, 'Zinc', 0.6, null],
     [1, 'Brent', 2.4, -1.8], [1, 'TTF gas', -3.1, -4.4], [1, 'Power base', 1.1, 1.9], [1, 'EUA carbon', 0.7, 0.7]]],
  '07': ['feature_drift', 'PSI', '2026-12', ['Production', 'Staging'], 'Population stability index per deployed model version.', 'Monitoring job did not run, so drift is Unknown.',
    [[0, 'churn-v4', 0.08, 0.14], [0, 'fraud-v7', 0.21, 0.19], [0, 'demand-v3', 0.05, 0.05], [0, 'vision-v2', 0.12, null],
     [1, 'churn-v5', 0.04, 0.06], [1, 'fraud-v8', 0.09, 0.03], [1, 'demand-v4', 0.11, 0.17], [1, 'vision-v3', 0.02, 0.02]]],
  '08': ['state_of_charge', '%', '2026-12', ['Berlin', 'Munich'], 'Median battery charge of available cars per depot.', 'Telemetry silent, so charge is Unknown.',
    [[0, 'Depot Mitte', 74, 68], [0, 'Depot Ost', 61, 66], [0, 'Depot Nord', 82, 80], [0, 'Depot Sued', 55, null],
     [1, 'Depot Altstadt', 69, 72], [1, 'Depot Messe', 48, 41], [1, 'Depot Flughafen', 77, 77], [1, 'Depot Pasing', 0, 18]]],
  '09': ['vacant_energy', 'kWh', '2026-12', ['Floor 1', 'Floor 2'], 'Energy measured in confirmed vacant intervals per room.', 'Occupancy unknown, so vacant energy is Unknown and not zero.',
    [[0, 'Room 1.01', 38.4, 31.0], [0, 'Room 1.02', 22.1, 24.5], [0, 'Room 1.03', 15.0, 15.0], [0, 'Room 1.04', 9.6, null],
     [1, 'Room 2.01', 44.2, 36.8], [1, 'Room 2.02', 27.5, 29.9], [1, 'Room 2.03', 0, 6.3], [1, 'Room 2.04', 18.8, 17.1]]],
  '10': ['spare_beds', 'beds', '2026-12', ['Medical', 'Surgical'], 'Usable spare beds per ward after staffing.', 'Census not yet reported, so spare beds are Unknown.',
    [[0, 'Ward 3A', 4, 2], [0, 'Ward 3B', 6, 7], [0, 'Ward 4A', 1, 0], [0, 'Ward 4B', 3, null],
     [1, 'Ward 5A', 5, 3], [1, 'Ward 5B', 2, 4], [1, 'Ward 6A', 7, 7], [1, 'Ward 6B', 0, 1]]],
  '11': ['stock_cover', 'days', '2026-12', ['North depots', 'South depots'], 'Days of everyday supplies on hand per support depot.', 'Stock count pending, so cover is Unknown.',
    [[0, 'Depot Alder', 21, 16], [0, 'Depot Birch', 14, 15], [0, 'Depot Cedar', 9, 6], [0, 'Depot Dune', 18, null],
     [1, 'Depot Elm', 26, 24], [1, 'Depot Fir', 11, 13], [1, 'Depot Gorse', 7, 7], [1, 'Depot Heath', 30, 27]]],
  '12': ['margin_after_fulfilment', '%', '2026-Q4', ['Online', 'Stores'], 'Margin after pick, pack and delivery cost per channel and category.', 'Fulfilment cost not allocated, so margin is Unknown.',
    [[0, 'Apparel', 18.2, 15.9], [0, 'Home', 12.4, 13.1], [0, 'Electronics', 6.8, 4.2], [0, 'Grocery', 3.1, null],
     [1, 'Apparel', 24.6, 25.0], [1, 'Home', 16.3, 14.8], [1, 'Electronics', 9.9, 9.9], [1, 'Grocery', 5.4, 6.2]]],
  '13': ['open_closure_reports', 'reports', '2026-12', ['Urban', 'Rural'], 'Reported service closures still needing clarification.', 'Report could not be matched to a service, so the count is Unknown.',
    [[0, 'Clinics', 6, 3], [0, 'Libraries', 4, 4], [0, 'Bus routes', 9, 12], [0, 'Post offices', 2, null],
     [1, 'Clinics', 11, 8], [1, 'Libraries', 3, 5], [1, 'Bus routes', 14, 10], [1, 'Post offices', 0, 2]]],
  '14': ['stock_on_hand', 'pcs', '2026-12', ['Bearings', 'Seals'], 'Spare parts on hand against the recommended buy.', 'Warehouse count pending, so stock is Unknown.',
    [[0, '6204-2RS', 120, 90], [0, '6205-2RS', 64, 80], [0, '6306-C3', 35, 35], [0, '22210-E', 12, null],
     [1, 'Seal 35x52x7', 200, 150], [1, 'Seal 40x62x8', 88, 96], [1, 'O-ring 90x3', 310, 300], [1, 'V-ring 45', 0, 25]]],
  '15': ['missing_units', 'units', '2026-12', ['Cell 1', 'Cell 2'], 'Units missing against the kanban card quantity.', 'Card not scanned, so the quantity is Unknown.',
    [[0, 'Housing', 8, 5], [0, 'Shaft', 4, 4], [0, 'Gasket', 11, 14], [0, 'Fastener kit', 5, null],
     [1, 'Housing', 3, 1], [1, 'Shaft', 0, 2], [1, 'Gasket', 7, 6], [1, 'Fastener kit', 9, 9]]],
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
    ['operating_margin', '%', 'Operating contribution margin against approved budget.', [[0, 'Industrial', 14.8, 13.9], [0, 'Software', 28.4, 30.1], [1, 'Industrial', 13.2, 11.8], [1, 'Licensing', 44.0, null]]],
    ['unreconciled_ic', 'EUR m', 'Unreconciled intercompany elimination balance at close cutoff.', [[0, 'Services', 1.4, 0], [0, 'Licensing', 0, 0], [1, 'Services', 2.1, 0.4], [1, 'Software', 0.8, 0]]]],
  '02': ['2026-Q3',
    ['overtime_share', '%', 'Overtime ticks as share of scheduled capacity in the governed HR cohort.', [[0, 'Platform', 6.4, 8.1], [0, 'Research', 2.0, null], [1, 'Plant crew', 11.8, 9.5], [1, 'Logistics', 9.2, 10.6]]],
    ['open_req_age', 'days', 'Median open requisition age for approved backfill roles.', [[0, 'Data', 38, 31], [0, 'Security', 46, 52], [1, 'Quality', 0, 0], [1, 'Maintenance', 41, 34]]]],
  '03': ['2026-11',
    ['mtbf_window', 'min', 'Mean operating minutes between micro-stops before the primary interlock trip.', [[0, 'Filler', 118, 164], [0, 'Palletiser', 210, 185], [1, 'Filler', 132, 121], [1, 'Labeller', 94, null]]],
    ['reject_packs', 'packs', 'Rejected packs quarantined during pre-stop pressure and heat transients.', [[0, 'Capper', 48, 62], [0, 'Labeller', 0, 14], [1, 'Capper', 35, 22], [1, 'Palletiser', 19, 15]]]],
  '04': ['2026-11',
    ['oee_availability', '%', 'Sealed shift availability across active PLC intervals.', [[0, 'Line 1', 91.2, 87.4], [0, 'Line 4', 88.5, null], [1, 'Line 5', 84.0, 81.2], [1, 'Line 7', 93.1, 92.6]]],
    ['cycle_jitter', 'ms', '95th-percentile station cycle-time jitter from edge telemetry.', [[0, 'Line 2', 42, 36], [0, 'Line 3', 0, 12], [1, 'Line 6', 55, 49], [1, 'Line 8', 74, 66]]]],
  '05': ['2026-11',
    ['customs_dwell', 'h', 'Port and airside customs clearance dwell per corridor.', [[0, 'Rotterdam to Singapore', 14, 21], [0, 'Valencia to Haifa', 11, null], [1, 'Frankfurt to Chicago', 6, 9], [1, 'Paris to Montreal', 0, 4]]],
    ['reefer_fuel_burn', 'kg/teu', 'Auxiliary power and bunker intensity along rerouted corridors.', [[0, 'Hamburg to Santos', 84, 79], [0, 'Antwerp to Durban', 96, 96], [1, 'Amsterdam to Dubai', 310, 298], [1, 'Vienna to Tokyo', 342, 356]]]],
  '06': ['2026-11',
    ['hedge_cover_ratio', '%', 'Net physical forward requirement covered by priced futures.', [[0, 'Copper', 78, 85], [0, 'Zinc', 64, null], [1, 'Brent', 72, 68], [1, 'TTF gas', 81, 88]]],
    ['fx_basis_impact', 'EUR m', 'EUR/USD translation bridge isolated from commodity curve moves.', [[0, 'Aluminium', -0.4, -0.9], [0, 'Nickel', 0.2, 0.0], [1, 'Power base', 0.5, 0.8], [1, 'EUA carbon', 0.1, 0.1]]]],
  '07': ['2026-11',
    ['calibration_ece', 'ECE', 'Expected calibration error on delayed labelled validation cohorts.', [[0, 'churn-v4', 0.031, 0.048], [0, 'vision-v2', 0.027, null], [1, 'churn-v5', 0, 0.022], [1, 'demand-v4', 0.035, 0.051]]],
    ['label_coverage', '%', 'Share of scored inferences with confirmed ground-truth outcomes.', [[0, 'fraud-v7', 82.0, 79.5], [0, 'demand-v3', 94.0, 94.0], [1, 'fraud-v8', 91.2, 93.8], [1, 'vision-v3', 88.4, 89.0]]]],
  '08': ['2026-11',
    ['dispatch_ready_share', '%', 'Vehicles parked above 60% SoC with fresh inverter telemetry.', [[0, 'Depot Mitte', 81, 74], [0, 'Depot Sued', 63, null], [1, 'Depot Messe', 52, 44], [1, 'Depot Flughafen', 88, 88]]],
    ['fast_charge_queue', 'min', 'Average DC fast-charger stall wait during morning wave.', [[0, 'Depot Ost', 12, 9], [0, 'Depot Nord', 4, 6], [1, 'Depot Altstadt', 8, 5], [1, 'Depot Pasing', 0, 14]]]],
  '09': ['2026-11',
    ['ventilation_excess', 'm3/h', 'Outdoor air volume supplied above CO2 setpoint in vacant zones.', [[0, 'Room 1.01', 620, 410], [0, 'Room 1.04', 280, null], [1, 'Room 2.01', 740, 520], [1, 'Room 2.03', 0, 190]]],
    ['chiller_cop', 'COP', 'Measured heat-pump and chiller coefficient of performance.', [[0, 'Room 1.02', 3.8, 4.1], [0, 'Room 1.03', 4.0, 4.0], [1, 'Room 2.02', 3.5, 3.9], [1, 'Room 2.04', 3.7, 3.8]]]],
  '10': ['2026-11',
    ['boarding_wait', 'min', 'Emergency admissions waiting over 60 minutes for staffed ward transfer.', [[0, 'Ward 3A', 46, 68], [0, 'Ward 4B', 38, null], [1, 'Ward 5A', 29, 44], [1, 'Ward 6B', 0, 18]]],
    ['blocked_bed_hours', 'bed-h', 'Delayed-discharge blocked bed hours across the 24-hour census.', [[0, 'Ward 3B', 18, 12], [0, 'Ward 4A', 36, 42], [1, 'Ward 5B', 24, 16], [1, 'Ward 6A', 12, 12]]]],
  '11': ['2026-11',
    ['inbound_convoy_eta', 'h', 'Scheduled resupply convoy arrival lead time to depot dock.', [[0, 'Depot Alder', 18, 26], [0, 'Depot Dune', 22, null], [1, 'Depot Elm', 12, 14], [1, 'Depot Gorse', 30, 30]]],
    ['emergency_draw_rate', 'units/d', 'Daily critical-item burn rate under surge demand.', [[0, 'Depot Birch', 44, 41], [0, 'Depot Cedar', 68, 82], [1, 'Depot Fir', 39, 35], [1, 'Depot Heath', 0, 12]]]],
  '12': ['2026-Q3',
    ['return_rate', '%', 'Customer return and refund incidence as share of gross sales.', [[0, 'Apparel', 22.4, 24.8], [0, 'Grocery', 1.8, null], [1, 'Apparel', 9.1, 8.7], [1, 'Electronics', 0, 2.4]]],
    ['pick_pack_cost', 'EUR/order', 'Variable warehouse pick, pack and last-mile handling per order.', [[0, 'Home', 7.8, 7.2], [0, 'Electronics', 6.4, 7.9], [1, 'Home', 2.1, 2.4], [1, 'Grocery', 3.6, 3.2]]]],
  '13': ['2026-11',
    ['median_verification_lag', 'min', 'Elapsed minutes from citizen notice intake to corroborated status.', [[0, 'Clinics', 34, 19], [0, 'Post offices', 52, null], [1, 'Clinics', 48, 29], [1, 'Bus routes', 41, 27]]],
    ['conflicting_sources', 'pairs', 'Active contradiction pairs awaiting authoritative supersession.', [[0, 'Libraries', 2, 2], [0, 'Bus routes', 5, 7], [1, 'Libraries', 1, 3], [1, 'Post offices', 0, 1]]]],
  '14': ['2026-11',
    ['lead_time_quote', 'days', 'Qualified supplier delivery lead time for equivalent fitment.', [[0, '6204-2RS', 7, 5], [0, '22210-E', 21, null], [1, 'Seal 35x52x7', 6, 4], [1, 'V-ring 45', 14, 9]]],
    ['unit_contract_price', 'EUR', 'Tiered framework unit price at proposed replenishment volume.', [[0, '6205-2RS', 18.5, 16.2], [0, '6306-C3', 34.0, 34.0], [1, 'Seal 40x62x8', 9.4, 8.8], [1, 'O-ring 90x3', 2.6, 2.4]]]],
  '15': ['2026-11',
    ['kanban_loop_turn', 'h', 'Round-trip container replenishment cycle from line consumption to supermarket.', [[0, 'Housing', 4.2, 3.4], [0, 'Fastener kit', 2.8, null], [1, 'Housing', 3.6, 3.1], [1, 'Shaft', 2.5, 2.9]]],
    ['wip_cap_headroom', 'cards', 'Remaining unallocated kanban cards below cell loop ceiling.', [[0, 'Shaft', 3, 3], [0, 'Gasket', 1, 0], [1, 'Gasket', 2, 3], [1, 'Fastener kit', 4, 4]]]],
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
