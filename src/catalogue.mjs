/**
 * @typedef {{decision: string, steps: string[], components: string,
 * challenge: string, terms: string, questions: string[]}} Guide
 * @typedef {{id: string, slug: string, title: string, question: string,
 * industry: string, functions: string[], persona: string, useCase: string,
 * capabilities: string[], ontology: boolean, stream?: boolean, guide: Guide}} Experience
 */

export const DASHBOARD_IDS = Object.freeze([
  '01', '02', '06', '07', '10', '11', '12', '13', '15', '19', '21',
]);

export const SPATIAL_3D_IDS = Object.freeze([
  '03', '04', '05', '08', '09', '14', '16', '17', '18', '20', '22',
]);

// D93: one visual archetype per experience; 'technical' keeps the pre-v1.10.0 chrome.
export const ARCHETYPE_BY_ID = Object.freeze({
  '01': 'executive', '02': 'executive', '06': 'executive', '19': 'executive',
  '12': 'commercial', '21': 'commercial',
  '10': 'institutional', '11': 'institutional', '13': 'institutional',
  '03': 'technical', '04': 'technical', '05': 'technical', '07': 'technical', '08': 'technical',
  '09': 'technical', '14': 'technical', '15': 'technical', '16': 'technical', '17': 'technical',
  '18': 'technical', '20': 'technical', '22': 'technical',
});

export function archetypeFor(id) {
  if (!Object.hasOwn(ARCHETYPE_BY_ID, id)) throw new Error(`Unknown experience id: ${String(id)}`);
  return ARCHETYPE_BY_ID[id];
}

// D98: the 9 non-technical business folio experiences (executive, commercial, institutional).
export const BUSINESS_FOLIO_IDS = Object.freeze(
  Object.keys(ARCHETYPE_BY_ID).filter(id => ARCHETYPE_BY_ID[id] !== 'technical'),
);

// D100: the 11 dashboard experiences render the paper folio on every view.
export const FOLIO_DASHBOARD_IDS = Object.freeze([...DASHBOARD_IDS]);

// D100.0: Report, Detail and Board are folio on all 22; Explore and Guide only on dashboards.
export function isReportFolioSurface(id, view) {
  return DASHBOARD_IDS.includes(id) || view === 'report' || view === 'detail' || view === 'board';
}

/** @type {Experience[]} */
export const catalogue = [
  {
    id: '01', slug: 'executive', title: 'Executive Briefing', question: 'Where did we miss plan?',
    industry: 'Financial services', functions: ['Finance'], persona: 'CFO',
    useCase: 'Management reporting', capabilities: ['Variance bridge', 'governed drill'], ontology: false,
    guide: {
      decision: 'Decide which business unit to ask about a shortfall. A regional total can hide higher fees offset by rising operating costs.',
      steps: [
        'Choose the last closed month and its approved budget. Read actual and planned contribution, then select the largest negative step in the bridge.',
        'Pick a region, open a unit and follow the account to its source line and close stamp. Pin the region to compare monthly and year-to-date results separately.',
        'Check the cited account against the same budget version. Clear the pin. If the plan is missing, retry a closed period, never a zero budget.',
      ],
      components: 'Seed builds signed monthly balances and a frozen budget. Facts records the close status. Measures connects each balance to its period, account, unit and region.',
      challenge: 'More payments, less profit? Compare channel mix and net fee yield, then check costs. A shift in mix can lower average yield without a fee change.',
      terms: 'Variance is actual contribution minus plan. Fee yield divides net fees by processed value. Customer payments are not revenue. This is management reporting, not a filing or forecast.',
      questions: ['Which unit contributed most to this month’s shortfall?', 'How did fee income offset costs year to date?'],
    },
  },
  {
    id: '02', slug: 'hr', title: 'HR Reporting', question: 'Which teams grew despite high turnover?',
    industry: 'Cross-industry', functions: ['HR'], persona: 'HR director',
    useCase: 'Workforce reporting', capabilities: ['Cohort flows', 'headcount reconciliation'], ontology: false,
    guide: {
      decision: 'Before discussing recruitment, check whether growth reflects hiring or transfers. A team can grow while losing experienced people.',
      steps: [
        'In the last closed month, follow opening to closing headcount. Select Transfers in and check the originating departments.',
        'Switch business unit. Compare people with full-time equivalents (FTE), inspect the cost per FTE denominator and look for seasonal intake in the trend.',
        'Verify the movement bridge. If a cohort is suppressed, widen to the division. Never subtract subtotals to infer hidden counts.',
      ],
      components: 'Seed creates anonymous employment spells. Facts keeps person keys out of view. Measures links divisions and departments to snapshots and tracks both sides of each move.',
      challenge: 'Same people, fewer hours? A part-time contract counts as one person but only a fraction of an FTE. Compare overtime before proposing hires.',
      terms: 'Headcount counts people. FTE compares contracted hours with full-time hours. Exits exclude internal transfers. Only approved groups are visible, never individual pay or performance.',
      questions: ['Which departments grew despite external exits this month?', 'Why does closing FTE differ from people?'],
    },
  },
  {
    id: '03', slug: 'investigator', title: 'Root Cause Investigator', question: 'What happened just before the stop?',
    industry: 'Manufacturing', functions: ['Operations'], persona: 'Reliability engineer',
    useCase: 'Incident investigation', capabilities: ['Evidence graph', 'event timeline'], ontology: true,
    guide: {
      decision: 'Choose an investigation lead by comparing the sequence around a stop with independent observations. Timing alone does not prove cause.',
      steps: [
        'Choose a closed stop on the line with most downtime. Pin the stop at minute zero. Step back to the first warning and inspect its source clock.',
        'Follow one upstream asset to an inspection. Compare At stop with At review to reveal evidence recorded later, then compare the previous shift.',
        'Verify cited event IDs. If clocks disagree, show the uncertainty in the source list and retry the sealed run.',
      ],
      components: 'Seed builds incidents, signals and inspections. Facts stores observation and recording times. Measures counts line downtime and distinct evidence. Context links incidents and events to assets and upstream neighbours.',
      challenge: 'What would contradict the lead? Pin a normal run of the same product and duration. If temperature rises in both, inspect Contradicts before drawing conclusions.',
      terms: 'An incident spans time; an event marks a point. Overlapping stops on a line count once. Later inspections cannot change what was known at the stop. No blame or machine intervention.',
      questions: ['Which recorded warnings preceded this stop on linked assets?', 'Did this warning occur in the previous shift?'],
    },
  },
  {
    id: '04', slug: 'plant', title: 'Plant Live', question: 'Which line needs attention now?',
    industry: 'Manufacturing', functions: ['Operations'], persona: 'Plant manager',
    useCase: 'Shift monitoring', capabilities: ['Event streaming', 'synchronised traces'], ontology: false, stream: true,
    guide: {
      decision: 'Distinguish a production slowdown from missing signals before bringing a line to the shift review. Device silence is not downtime.',
      steps: [
        'Check synthetic origin separately from source health. Compare device times with the last confirmed total and select a line below scheduled pace.',
        'Pause the view, not the producer. Align a dip with the stop and rejects. Open Maintenance to check whether a review already exists.',
        'Compare the raw trace with the sealed interval before quoting output. After a disconnect, check the watermark and wait for advancing device times.',
      ],
      components: 'Emitter generates counts and states. LinePulse and StateWindow read bounded windows from Events. Facts keeps validated intervals, schedules and maintenance history. Measures links site, line and shift to interruptions and reviews.',
      challenge: 'Did the line stop, slow down or reject units? Compare planned time, running time and first-pass output. A scheduled break differs from a changeover inside production time.',
      terms: 'Good output excludes rejects. Yield compares good units with total units. Sealed intervals have passed a lateness check. Analyst excludes provisional points, predictions and control actions.',
      questions: ['Which line is furthest below scheduled good output in the confirmed shift?', 'What was yield before the break?'],
    },
  },
  {
    id: '05', slug: 'logistics', title: 'Global Logistics', question: 'Which shipments will arrive late?',
    industry: 'Distribution', functions: ['Logistics'], persona: 'Logistics controller',
    useCase: 'Shipment exceptions', capabilities: ['Spinning globe', 'route replay'], ontology: true,
    guide: {
      decision: 'Choose which delay to raise with distribution. Distinguish a forecast miss from a delivered order that arrived after its promise.',
      steps: [
        'Pause the globe and choose a destination from the route table. Find the same corridor on the flat map or stay with the table.',
        'Select a shipment and step through departure, transfer and arrival. Compare the latest estimate with the original promise and check its issue time.',
        'Verify the cited shipment at the cutoff. If an estimate is missing, inspect Unknown rather than counting it as on time.',
      ],
      components: 'Seed builds itineraries and event snapshots. Facts keeps promises and estimate history. Measures counts delay once per shipment. Context connects legs to milestones and transfer hubs.',
      challenge: 'Does a late berth mean late delivery? Compare transfer slack with the onward cutoff. The inbound estimate and final destination estimate can tell different stories.',
      terms: 'ETA is an estimated arrival, not a completed delivery. The globe shows network links, not exact vessel tracks. No rerouting commands or invented estimates.',
      questions: ['Which active shipments on this corridor are forecast late at the selected cutoff?', 'Where was its last recorded transfer?'],
    },
  },
  {
    id: '06', slug: 'mtm', title: 'Commodity Purchasing & MTM', question: "How much of today's revaluation came from prices versus FX?",
    industry: 'Food manufacturing', functions: ['Purchasing', 'Finance'], persona: 'Commodity buyer',
    useCase: 'Daily position revaluation', capabilities: ['Valuation bridge', 'currency translation', 'linked report pages'], ontology: false,
    guide: {
      decision: 'Explain the daily change in open commitments. Compare fixed prices with matching market marks, then separate currency effects from position changes.',
      steps: [
        'Choose the last completed close in EUR. Check Coverage, select a commodity and a quarter of delivery months, then compare net value with gross gains and losses.',
        'In Movement, follow price, foreign exchange (FX) and position changes. Select a price contributor and drill from delivery month to position.',
        'Inspect side, tonnes, fixed price, curve point and both FX fixings. Switch to USD. Values and bridge must recalculate while tonnes stay unchanged.',
        'In Supply cover compare remaining needs with confirmed inbound tonnes due. Return to Coverage for missing rates: isolate the book and wait for a valid run, never reuse an old rate.',
      ],
      components: 'Seed creates commitments, curves, rates and delivery schedules. Facts freezes closing positions and observations. Measures links book, contract and commodity to dated marks and FX, then values and attributes the movement.',
      challenge: 'Can a higher price still reduce the reporting mark? Hold the book constant and inspect the effect of a stronger reporting currency.',
      terms: 'Mark-to-market (MTM) is the signed difference from a matching mark on open volume, translated to reporting currency. A vintage freezes what was known at close. A positive value is not cash, trading advice or accounting certification.',
      questions: ['How much of the selected book’s daily MTM change came from commodity prices and how much from FX?', 'Which missing fixes prevent a total?'],
    },
  },
  {
    id: '07', slug: 'ml', title: 'ML Model Fleet Manager', question: 'Which deployed model versions are drifting?',
    industry: 'Chemicals and process manufacturing', functions: ['MLOps', 'Operations'], persona: 'ML platform lead',
    useCase: 'Model oversight', capabilities: ['Version lineage', 'distribution comparison'], ontology: true,
    guide: {
      decision: 'Decide which deployment merits investigation. Seasonal changes can shift inputs without degrading predictions, and outcomes often arrive late.',
      steps: [
        'Select a site with a distribution warning, then follow one version to its approved reference window.',
        'Align feature histograms, inspect label delays and compare error only for the same target and prediction horizon.',
        'Verify sample size and cutoff. If labels are late, use an older mature window and leave current error unreported.',
      ],
      components: 'Seed creates scored batches, version histories and delayed outcomes. Facts preserves reference bins and evaluation windows. Measures computes drift, coverage and error. Context traces a site deployment through its version to its reference.',
      challenge: 'Model or workload? Narrow to one product grade, then advance the label cutoff. Check failed requests separately: timeouts can leave no prediction to evaluate.',
      terms: 'Drift measures a distribution difference. Coverage counts due predictions with observed outcomes relative to all due predictions. Do not extrapolate missing labels or request retraining or deployment changes.',
      questions: ['Which deployments exceed the selected feature’s drift threshold with enough samples?', 'What fraction of due predictions has outcomes?'],
    },
  },
  {
    id: '08', slug: 'cars', title: 'Connected Car Fleet', question: 'Which cars are available and sufficiently charged?',
    industry: 'Mobility', functions: ['Logistics', 'Operations'], persona: 'Fleet manager',
    useCase: 'Fleet availability', capabilities: ['IoT telemetry', 'depot replay'], ontology: true, stream: true,
    guide: {
      decision: 'Check whether eligible cars can cover upcoming reservations. A parked car may already be booked, charging or out of contact.',
      steps: [
        'Choose morning demand and a depot with a shortfall (Central EV-101, EV-102, EV-103, EV-104; Airport EV-201, EV-202, EV-203, EV-204). Read eligible, excluded and unknown counts before comparing unassigned bookings.',
        'Select an excluded car and trace arrival through charging. Compare its latest charge with the threshold and check the age of the reading.',
        'Check the confirmed cutoff. Return to latest and wait for fresh readings after reconnecting. Do not carry parked status forward indefinitely.',
      ],
      components: 'Emitter produces vehicle observations. DepotNow and VehicleTrace read windows from Events. Facts holds sealed state and reservations. Measures compares eligibility with demand. Context links vehicles to depots and charging sessions to chargers.',
      challenge: 'Idle or between bookings? Change the horizon and compare trip time with scheduled time. A plug does not prove power draw, but an open charging session excludes the car.',
      terms: 'State of charge is a battery percentage, not guaranteed range. Stale telemetry cannot establish eligibility. No driver identification, dispatch or remote actions.',
      questions: ['Which depots have fewer confirmed eligible cars than unassigned reservations?', 'Which vehicles were excluded for stale telemetry?'],
    },
  },
  {
    id: '09', slug: 'building', title: 'Building Digital Twin', question: 'Where is energy being used in empty rooms?',
    industry: 'Property', functions: ['Facilities', 'Operations'], persona: 'Facilities manager',
    useCase: 'Building performance', capabilities: ['Exploded floors', 'spatial relationships'], ontology: true, stream: true,
    guide: {
      decision: 'Choose a room for facilities review. Separate normal consumption on a large floor from energy use during confirmed vacancy.',
      steps: [
        'Separate the floors, select the highest after-hours intensity and open the room plan (Floor 1: R101 Reception, R102 Studio, R103 Cafe; Floor 2: R201 Library, R202 Boardroom, R203 Workshop). Use the floor tree if geometry is unavailable.',
        'Step through evening intervals. Compare measured energy across occupied, vacant and unknown periods, then follow the active meter link.',
        'Check direct metering and occupancy coverage before ranking rooms. Move missing occupancy to Unknown, not vacant.',
      ],
      components: 'Seed builds fictional floors and quarter-hour readings. Facts stores geometry, occupancy and meter deltas. Measures aligns energy and intensity. Context connects rooms to sensors and meters through dated service links.',
      challenge: 'Does the whole load belong here? Follow a shared air-handling unit to an occupied zone on another floor. Check the schedule before assigning consumption.',
      terms: 'Intensity compares energy per unit of area. Vacant share uses eligible intervals, not unknown readings. Shared loads are not direct room readings. No individual tracking, control changes or guaranteed savings.',
      questions: ['Which rooms used the most directly metered energy in confirmed vacant intervals?', 'Which readings are shared or missing?'],
    },
  },
  {
    id: '10', slug: 'hospital', title: 'Hospital Capacity', question: 'Which wards have usable spare capacity?',
    industry: 'Healthcare', functions: ['Operations'], persona: 'Hospital operations director',
    useCase: 'Capacity planning', capabilities: ['Occupancy calendar', 'capacity reconciliation'], ontology: false,
    guide: {
      decision: 'Identify where to request a capacity review before the next shift. An empty physical bed is not necessarily available.',
      steps: [
        'At the last complete hourly census, compare physical, staffed, blocked and available places. Select sustained high occupancy rather than a single peak.',
        'Open the weekly calendar and compare the same hour on nearby weekdays. Inspect closure categories alongside the capacity bridge.',
        'Check that all wards use the same cutoff. Mark a late ward missing and return to the last complete hour for a campus comparison.',
      ],
      components: 'Seed creates aggregate inventories and hourly counts. Facts contains no patient or clinician identifiers. Measures links campuses and wards to hourly censuses and closure categories.',
      challenge: 'Which denominator changed? Compare occupied places against staffed and usable inventory. A turnaround block reduces only the latter. Never add equipment counts to beds.',
      terms: 'Usable places are staffed places less temporary blocks. Available places are usable and unoccupied. A census is a point in time. No clinical advice, triage or individual placement.',
      questions: ['Which wards have the fewest available staffed places at the selected census?', 'Did usable capacity fall while occupancy stayed flat?'],
    },
  },
  {
    id: '11', slug: 'sustainment', title: 'Defence Sustainment', question: 'Which support depots lack everyday supplies?',
    industry: 'Defence', functions: ['Logistics', 'Purchasing'], persona: 'Support coordinator',
    useCase: 'Non-combat support readiness', capabilities: ['Stock projection', 'supply relationships'], ontology: true,
    guide: {
      decision: 'Review housekeeping orders for fictional accommodation services. Compare confirmed linen and cleaning supplies with expected use.',
      steps: [
        'Choose a projected shortage in the support calendar. Identify the first affected item and date, not just the closing balance.',
        'Follow the stock ladder to a purchase line. Check confirmed quantity, balance and revised due date. Hide a receipt locally, compare and discard the scenario.',
        'Verify the baseline against dated evidence. If opening stock is missing, return to a reconciled stocktake instead of assuming zero.',
      ],
      components: 'Seed creates fictional housekeeping stocktakes, needs and schedules. Facts stores base units. Measures computes dated balances. Context connects items to categories and purchase lines to scheduled receipts and depots.',
      challenge: 'Is another order needed? Compare accepted, serviceable laundry carts with those still bookable after reservations. Arrival alone is not acceptance.',
      terms: 'Projected balance starts with stock, adds eligible receipts and subtracts expected use. A negative balance is not an executed order. No real readiness claims or purchasing actions.',
      questions: ['Which ordinary supply items fall below zero within the next seven days on confirmed receipts?', 'Which confirmed delivery changes the baseline?'],
    },
  },
  {
    id: '12', slug: 'retail', title: 'Retail Profitability', question: 'Which channels lose margin after fulfilment?',
    industry: 'Retail', functions: ['Commercial', 'Finance'], persona: 'Commercial director',
    useCase: 'Channel profitability', capabilities: ['Margin map', 'cost decomposition'], ontology: false,
    guide: {
      decision: 'Decide whether to review an offer. Strong sales can hide weak contribution after discounts, returns, delivery and handling.',
      steps: [
        'Choose a mature sales cohort. Pin a high-revenue, low-margin category and compare store, delivery and collection.',
        'Open the gross-to-contribution receipt. Inspect returns and follow fulfilment to an order line. Check that charges were allocated only once across all lines.',
        'Check the margin denominator. If the returns window is incomplete, choose a closed cohort before quoting a ranking.',
      ],
      components: 'Seed creates baskets, returns and costs. Facts preserves sale cohorts and cost links. Measures connects product and category to sale lines, returns and order channels.',
      challenge: 'Repeat the promotion? Compare equally mature cohorts. Split deliveries can add charges and unsaleable returns may have no recoverable cost.',
      terms: 'Cohorts follow original sale dates, even for later returns. Contribution excludes unallocated corporate overhead. It is not audited profit or a guarantee of future returns.',
      questions: ['Which channel has the lowest contribution after fulfilment in this cohort?', 'How much of that category’s cost came from returns handling?'],
    },
  },
  {
    id: '13', slug: 'palafabric', title: 'Civic Notice & Evidence Audit', question: 'Which reported service closures still need clarification?',
    industry: 'Public sector', functions: ['Civil resilience'], persona: 'Tabletop coordinator',
    useCase: 'Service notice review', capabilities: ['Temporal ontology', 'service effects'], ontology: true,
    guide: {
      decision: 'In a fictional civil resilience tabletop, decide what the chair can responsibly say about conflicting library notices. These are reported effects, not observed conditions.',
      steps: [
        'Open Library morning in Original. Expand Book returns and Study seats under Library. Compare them with the separate Reading room service.',
        'Trace notices. Follow the copies to one original bulletin. Compare it with the independent desk statement, checking who issued each and when it became available.',
        'Keep service time fixed and switch to Corrected. Follow Corrects to the earlier wording. The closure referred to the reading room, not the whole library.',
        'In Build brief, review the evidence and caveat together. Choose a question about scope or clarification before marking it reviewed. Nothing is sent. Confirm discard to replay Original.',
        'For Family assistance, trace repeated registration reports to one bulletin. After its withdrawal, discuss whether a translation pause covers both offers. Leave benefits advice unknown. If an edition is missing, retry that edition, not today’s view.',
      ],
      components: 'Seed invents desk statements, copies and corrections. Facts keeps arrival times and versions. Measures counts distinct services. Context connects a copy to the exact statement, issuer and service.',
      challenge: 'Why not take a majority vote? Repeated pages share one origin. A correction can narrow a claim without explaining why it was wrong.',
      terms: 'Service time is the moment described. The knowledge cut limits which reports were available. Offers belong to services but do not automatically inherit every claim. Discussion only: no attribution, real monitoring or external action.',
      questions: ['Which services have conflicting notices at this cut?', 'Which offers belong to services needing clarification?'],
    },
  },
  {
    id: '14', slug: 'spare-parts', title: 'Spare Parts Assistant', question: 'Which bearing fits, and how many should we buy?',
    industry: 'Manufacturing', functions: ['Purchasing'], persona: 'Buyer',
    useCase: 'Guided sourcing', capabilities: ['Part matching', 'Requisition recovery'], ontology: false,
    rehearsal: true,
    guide: {
      decision: 'A requester needs four bearings for the Line 4 pump at North Works. Use the equipment list, reserved stock and current contract to decide what a different buyer can approve.',
      steps: [
        'Start R-104 with four units due 21 December. Preserve the original words. Confirm the P-04 shaft diameter of 35 mm and the 2RS seal.',
        'Compare BR-351 with BR-352. The cheaper ZZ seal does not match. Stock S-21 has five on hand but three are reserved, so only two are available.',
        'Review revision 3. Buy the remaining two at EUR 48 each under C-41. The previous EUR 46 price is history, not a quote.',
        'As buyer, approve the exact revision. Submit separately to demo SAP using the timeout-after-create scenario. When the outcome is unknown, check the existing reference instead of submitting again.',
        'Find DEMO-PR-450021 once. Replay with five units before submission: three to buy, EUR 144 net, new review required.',
      ],
      components: 'The target read model links equipment, materials, stock, contracts and history. The review store owns revisions, decisions and submission intent. Only the simulated adapter issues a receipt.',
      challenge: 'If the contract expires, request a quotation. If no approved match exists, preserve the request for the material steward. Neither path creates a requisition.',
      terms: 'EA means individual units. A stock proposal is not a reservation. The scripted assistant cannot approve a purchase. No real SAP calls, supplier messages or master data changes.',
      questions: ['Why was the cheaper part excluded?', 'How many units are short after reservations?'],
    },
  },
  {
    id: '15', slug: 'kanban', title: 'Manufacturing Kanban', question: 'Who will follow up on the 28 missing units?',
    industry: 'Manufacturing', functions: ['Operations'], persona: 'Shift lead',
    useCase: 'Shift handover', capabilities: ['Hourly attainment', 'Action verification'], ontology: false,
    rehearsal: true,
    guide: {
      decision: 'On North Works Line 04, turn a missed hour into an owned action for the next crew. The production count is evidence, not an editable target.',
      steps: [
        'At 13:10, Shift A has 672 good units against 700 planned. Select 09:00. Only 72 of 100 units were confirmed.',
        'Record Material wait, 15 minutes, and note that trays arrived late. Create K-104 once. The board now has three open actions.',
        'Assign K-104 to Logistics for 14:15 with a tray delivery check. Assign Q-17 to Quality for 14:30. Check that P-12 has a next step.',
        'Advance the demo to 14:00. The final 104 units bring the shift to 776 of 800, or 97.0%. P-12 is overdue. Send the three open actions to Shift B.',
        'Accept the handover as Shift B. Logistics confirms delivery and requests verification. Verify the next run was supplied. Two actions remain open. Revisit the original 72 and the handover snapshot.',
      ],
      components: 'HourFact owns revised production counts. The target workflow keeps versioned actions, a frozen handover and an append-only event history. The presenter advances a fixed Brussels clock.',
      challenge: 'A delay of 15 minutes is an observation, not proof it caused all 28 lost units. Closing a card must not change production history.',
      terms: 'Attainment compares completed hours only. Missing is not zero. Never hand over stale or incomplete totals. This exercise has no machine controls or formal incident reporting.',
      questions: ['Which hour missed target by at least ten percent?', 'Which handover action was already overdue?'],
    },
  },
  {
    id: '16', slug: 'grid', title: 'Grid & BESS Dispatch', question: 'Which substation feeder will overload before the battery reserve clears?',
    industry: 'Energy and utilities', functions: ['Grid operations', 'Trading'], persona: 'Grid dispatcher',
    useCase: 'Substation congestion & storage dispatch', capabilities: ['Substation 3D twin', 'SCADA telemetry', 'Reactive MVA physics'],
    stream: true, ontology: true,
    guide: {
      decision: 'At Northport 110/20 kV switchyard, decide which distribution feeder will breach its apparent thermal rating during the evening ramp and how much battery energy remains usable above frequency-containment reserve.',
      steps: [
        'Open the 18:15 ramp window. Inspect Feeder FDR-04: active power is 16.0 MW against a 20.0 MVA thermal limit, yet 12.0 MVAr of inductive industrial load raises apparent loading to 20.0 MVA (100%).',
        'Select BESS-A (10 MW / 20 MWh). At 55% State of Energy (11.0 MWh), subtracting the mandatory 20% FCR floor (4.0 MWh) and 92% inverter efficiency leaves 6.44 MWh usable for peak shaving.',
        'Switch the mode chip to 40% FCR reserve or adjust reactive power factor compensation to rehearse feeder relief without mutating SCADA state.',
        'Compare Feeder FDR-02 under market curtailment order ORD-19 (0.0 MW export capped intentionally) against Feeder FDR-06, whose RTU has been silent for 6 minutes and remains hatched Unknown.',
        'Open Thermal MVA and Reserve Audit to review the apparent-versus-active gap and export a read-only Decision Brief.',
      ],
      components: 'Seed generates 5-minute feeder SCADA frames, BESS state-of-energy envelopes and curtailment notices. Facts stores scaled integer kW/kVAr telemetry. Measures computes vector apparent MVA and usable MWh. Context links Transformer, Busbar, Feeder, BESSUnit and MarketCurtailmentOrder.',
      challenge: 'Why does active MW understate thermal risk? Conductor heating depends on total current (apparent MVA = sqrt(MW^2 + MVAr^2)), and silent RTUs or FCR-locked megawatt-hours cannot be counted as free headroom.',
      terms: 'Apparent power is measured in MVA, active in MW and reactive in MVAr. Usable peak-shaving energy excludes contracted FCR floors. Synthetic grid topology only; no SCADA breaker actuation or market bidding.',
      questions: ['Which feeder reaches 100% apparent MVA while active MW stays at 80%?', 'How much usable MWh remains in BESS-A above its 20% FCR floor?'],
    },
  },
  {
    id: '17', slug: 'pharma', title: 'Pharma Cold-Chain Release', question: 'Which excursion-exposed biologics lots remain eligible for QP release?',
    industry: 'Life sciences', functions: ['Quality assurance', 'Supply chain'], persona: 'Qualified Person (QP)',
    useCase: 'Biologics temperature excursion & lot release review', capabilities: ['Cryo-vault 3D twin', 'Kinetic stability', 'Lot genealogy'],
    ontology: true,
    guide: {
      decision: 'Review incoming monoclonal antibody lots after cold-chain custody handovers and separate kinetic stability compliance from cumulative Time Out of Refrigeration breaches, sub-zero freeze events and unverified logger certificates.',
      steps: [
        'Open the Cryo-Vault & Receiving Airlock twin. Select LOT-B201: a brief warm ramp across Origin Vault and Basel Airlock         leaves Arrhenius MKT at 4.9 °C and cumulative TOR at 0.75 h, well inside the 8.0 °C / 24.0 h stability budget.',
                'Select LOT-B204 across Frankfurt tarmac (14.0 h above 8 °C) and Basel receiving airlock (11.0 h above 8 °C). MKT is 7.6 °C. Neither leg breaches 24.0 h alone, but lifetime cumulative TOR is 25.0 h, triggering Quarantine.',
                'Inspect LOT-B206: MKT stays low at 4.3 °C, yet a -0.4 °C Dublin CryoPack contact dip crosses the +0.5 °C protein-denaturation freeze floor and forces Reject review.',
        'Inspect LOT-B205: Antwerp Road has a 120-minute missing telemetry gap and an unvalidated logger certificate, keeping eligibility Unknown rather than Compliant.',
        'Switch between Standard 2-8 °C and Accelerated protocol envelopes or open Stability & Logger Audit to verify custody genealogy.',
      ],
      components: 'Seed generates multi-leg thermal traces, calibration certificates and vial-lot genealogy. Facts stores milli-degree readings and half-hour excursion ticks. Measures computes Kelvin Arrhenius MKT and lifetime TOR. Context links DrugSubstanceBatch, VialLot, CryoShipper, CustodyLeg, ThermalLogger and StabilityProtocol.',
      challenge: 'Why is arithmetic mean temperature unsafe for biologics? Degradation accelerates exponentially with temperature under Arrhenius kinetics, while protein freezing and expired calibration invalidate calm averages.',
      terms: 'MKT is evaluated in Kelvin (Ea = 83.144 kJ/mol) before converting to °C. TOR accumulates across every custody leg for a lot. Fictional GxP rehearsal only; no batch disposition write, electronic signature or clinical advice.',
      questions: ['Which biologics lot breached cumulative TOR across two custody legs?', 'Why is LOT-B205 quarantined despite calm temperature readings?'],
    },
  },
  {
    id: '18', slug: 'telecom', title: '5G RAN & Fiber Slice Twin', question: 'Which enterprise 5G slices are breaching SLA from backhaul contention rather than radio fade?',
    industry: 'Telecoms', functions: ['Network operations', 'Enterprise SLA'], persona: 'RAN performance lead',
    useCase: 'Enterprise 5G slice SLA & transport fault isolation', capabilities: ['5G sector & ring 3D twin', 'Packet telemetry', 'Slice lineage'],
    stream: true, ontology: true,
    guide: {
      decision: 'Isolate enterprise URLLC 5G network slice latency breaches between rooftop Massive-MIMO radio interference and shared DWDM metro fiber ring congestion before dispatching field crews.',
      steps: [
        'Open the Rooftop Massive-MIMO & Metro Ring twin at the 09:20 micro-burst peak. Harbor-Alpha and Harbor-Beta both breach the 10.0 ms URLLC p99 SLA while radio SINR stays clean above 18 dB.',
        'Trace Ontology lineage from both sectors into shared metro transport span Span-N2 (96% utilization, 9.2 ms queue delay), proving backhaul contention rather than air-interface fade.',
        'Compare Midtown-Alpha on uncongested Span-M1 (41% utilization): its p99 spike coincides with 3.8 dB SINR interference on the radio hop, isolating an RF domain issue.',
        'Check East-Port under approved change window MW-409 (observed p99 remains visible while billable SLA breach minutes equal zero) and Docklands GNB-09 (silent TWAMP collector, hatched Unknown).',
        'Toggle Reroute Span-N2 to Span-S1 to rehearse ring protection switching without touching live router or gNodeB configurations.',
      ],
      components: 'Seed generates latency histogram buckets, radio SINR/PRB counters, DWDM span utilization and maintenance windows. Facts stores tenths-of-ms p99 and tenths-of-dB SINR integers. Measures pools histogram bins for true tail p99. Context links gNodeBSector, DistributedUnit, FiberRingSpan, UPFCore, NetworkSlice and EnterpriseSLA.',
      challenge: 'Why never average sector p99 values? Averaging tail percentiles hides bursty slices; true p99 must be derived from pooled latency histogram counts across active windows.',
      terms: 'URLLC slice budget is p99 at or below 10.0 ms. SINR measures radio signal-to-interference-plus-noise in dB. Synthetic network telemetry only; zero IMSI/SUPI/IMEI subscriber identifiers and zero network element writes.',
      questions: ['Which two 5G sectors share fiber span Span-N2 during the URLLC breach?', 'Which sector has radio interference rather than transport congestion?'],
    },
  },
  {
    id: '19', slug: 'reinsurance', title: 'Catastrophe Reinsurance Tower', question: 'Which treaty layers attach after hours-clause aggregation and reinstatement erosion?',
    industry: 'Insurance and specialty risk', functions: ['Underwriting', 'Reinsurance'], persona: 'Chief Underwriting Officer',
    useCase: 'Cat XL treaty attachment and reinstatement erosion', capabilities: ['Treaty layer stack', 'Peril footprint', 'Bordereau lineage'],
    ontology: true,
    guide: {
      decision: 'Decide which Cat XL layers a windstorm really reaches once ground-up losses are split into contractual occurrences, netted for inuring quota share and charged for reinstatement premium.',
      steps: [
        'Open the CAT XL Treaty Layer Stack & Hours Clause Dashboard. Inspect retention RET and layers L1 to L4 alongside CRESTA wind-field and flood-basin zones CZ-01 to CZ-08.',
        'Select windstorm WS-EIRA with the 168 h clause. Four loss notice clusters total 540 EUR m gross ground-up loss. The notice at +171 h falls outside the window, so the event becomes two occurrences (420 and 120 EUR m), each facing a fresh 50 EUR m retention.',
        'Toggle the clause to 72 h. The event splits into three occurrences and Layer 1 exhausts its aggregate limit (100/100 EUR m). Inspect hatched zone CZ-03, whose storm-surge sub-peril is unmodelled (Unknown).',
        'Raise the loss stress to +20% to see Layer 4 attach for the first time (2.80 EUR m), then read the net treaty benefit after reinstatement premium in the layer ledger.',
        'Open Layer Erosion and Bordereau Audit to review the per-occurrence waterfall and every Unknown row that blocks net sign-off.',
      ],
      components: 'Seed generates synthetic treaty terms, loss notices, 1,200 bordereau risks and a treaty-year history. Facts stores layers, inuring cessions, occurrences and zones. Measures applies the hours clause, inuring quota share, the per-occurrence tower and reinstatement premium. Context links Treaty, Layer, Occurrence, LossNotice, CrestaZone and BordereauRisk.',
      challenge: 'Why does the cat model summary show Layer 4 at 140 EUR m ceded when the treaty desk shows 0 EUR m? The summary applied the tower to the whole-event gross total. Split by hours clause first, net the inuring 30% quota share second, then test attachment per occurrence: occurrence 1 nets to 294 EUR m, below Layer 4 attachment 350 EUR m.',
      terms: 'GUL is gross ground-up loss. Amounts are EUR millions. Synthetic cedant, treaty and loss data only; zero policyholder names, addresses or policy numbers, no pricing advice for a real cedant and zero writes to any treaty, claims or accounting system.',
      questions: ['Which layers attach under the 168 h windstorm clause?', 'How much Layer 1 aggregate remains after WS-EIRA under each clause?'],
    },
  },
  {
    id: '20', slug: 'aviation', title: 'Airport Gate Turnaround & De-Icing Twin', question: 'Which departures will miss slot tolerance from critical-path turnaround or de-icing holdover expiry?',
    industry: 'Aviation and ground operations', functions: ['Ground operations', 'Slot management'], persona: 'Hub turnaround coordinator',
    useCase: 'Departure slot risk from critical-path turnaround and de-icing holdover', capabilities: ['Terminal pier and de-icing pad 3D twin', 'Surface telemetry stream', 'Turnaround lineage'],
    stream: true, ontology: true,
    guide: {
      decision: 'Find the departures whose ready time moves because a zero-slack ground task slipped, or whose anti-icing protection expires in the taxi queue, before reassigning stands or calling a re-spray.',
      steps: [
        'Open the 3D Terminal Pier & Remote De-Icing Apron Cutaway. Inspect contact stands G-A01 to G-A06 and G-B01 to G-B06, boarding bridges, ground service equipment and remote de-icing pad PAD-W1.',
        'Select turn T-417 on G-A03. The Critical-Path & Holdover Desk draws the task Gantt: deboard, fuel, board and doorsClose have 0 min slack, catering has 14 min. Add +9 min to catering (no change), then +6 min to fuel: take-off moves to CTOT +11 min, outside the [-5, +10] min tolerance.',
        'Select DEP-522 at PAD-W1 (Type IV, -3 °C, light snow, holdover floor 35 min). Add a +4 min taxi queue: elapsed holdover reaches 36 min, the aircraft must return for a re-spray and the slot is lost.',
        'Fit the delayed widebody ARR-731: only G-B05 accepts a 64.8 m span, G-B06 is blocked by its occupied MARS half and silent stand G-B02 is never offered.',
        'Open Slot Risk and Stand & HOT Audit to review departures by cause and every silent asset row.',
      ],
      components: 'Seed generates 10-second surface heartbeats, turn milestones, stands, flights and holdover tables. Facts stores turns, tasks, dependencies, slot windows and de-icing applications. Measures runs the critical path and holdover rule. Context links Flight, Turn, TurnTask, GseAsset, Stand, SlotWindow and DeiceApplication.',
      challenge: 'Catering is the latest task on T-417 by 9 min, so why is the flight still on time while a 6 min fuel delay breaks the slot? Ready time is the longest dependency path, not the sum, average or largest of task delays. Catering has 14 min slack; fuel has none.',
      terms: 'CTOT is the calculated take-off time; the slot tolerance is -5 to +10 min. TOBT is the target off-block time. Holdover floors are illustrative synthetic figures, never operational guidance. Synthetic hub data only; zero passenger or crew identifiers and zero writes to any airport, airline or air traffic system.',
      questions: ['Which departures breach slot tolerance from critical-path slips or holdover expiry?', 'Which open stands can take ARR-731 at 07:40Z?'],
    },
  },
  {
    id: '21', slug: 'markdown', title: 'Retail Omni-Channel Markdown & Inventory Twin', question: 'Should we run a -30% chain markdown or reallocate 140 units from surplus stores once BOPIS ringfences, sibling cannibalisation, and stale RFID counts are priced?',
    industry: 'Retail', functions: ['Merchandising', 'Supply chain'], persona: 'VP Merchandising',
    useCase: 'Omni-channel markdown vs store-to-store reallocation', capabilities: ['Markdown margin bridge', 'Cannibalisation physics', 'RFID & BOPIS lineage'],
    ontology: true,
    guide: {
      decision: 'Choose between holding full price, running a -30% chain-wide clearance, or reallocating 140 surplus units from flagship backrooms to high-velocity suburban stores once BOPIS ringfences, display minimums, sibling cannibalisation, and RFID audit staleness are accounted for.',
      steps: [
        'Open the Omni-Channel Markdown Ladder & BOPIS Allocation Dashboard. Inspect STR-01 Flagship-North (220 units on hand, 18 BOPIS reserved, 12 display minimum, leaving 190 exportable units).',
                'Inspect STR-03 Store-West (9 on hand less 6 BOPIS and 4 display minimum leaves 0 exportable units) and hatched STR-04 Store-Harbor (RFID audit age 47 days exceeds the 30-day policy, keeping exportable stock Unknown).',
        'Toggle Clearance -30%: naive uplift appears to reach 11,312 EUR, yet sibling cannibalisation (-1,680 EUR on SKU-8842 Core) and promo return surge (-944 EUR) pull true net margin down to 8,688 EUR.',
        'Toggle Reallocate 140u: transferring 80 units to STR-02 Hub-Central and 60 units to STR-03 Store-West costs 588 EUR in pick-pack and freight but captures 92% full-price sell-through for 10,872 EUR net margin (+2,184 EUR over -30% clearance and +3,680 EUR over Hold).',
        'Open Margin Bridge and Ringfence & RFID Audit to verify every deduction and confirm STR-04 is excluded from automatic transfer picks.',
      ],
      components: 'Seed generates seasonal SKU cohorts, store on-hand and BOPIS ringfences, RFID audit timestamps, transfer lanes and cross-SKU elasticity matrices. Facts stores store-SKU balances and markdown scenarios. Measures computes true net margin after cannibalisation, return surge and transfer logistics. Context links StyleSKU, SiblingSKU, StoreLocation, BOPISPool, RFIDAudit and TransferLane.',
      challenge: 'Why does a -30% chain markdown underperform a targeted 140-unit store-to-store transfer despite higher unit volume? Discounting erodes full-price demand in high-velocity stores, cannibalises full-margin sibling SKU-8842, and doubles return handling, whereas backroom reallocation preserves full ticket where sell-through is still strong.',
      terms: 'Exportable units equal max(0, onHand - bopisReserved - displayMin) only when RFID audit age is within 30 days; stale audits remain Unknown. Synthetic merchandising data only; zero shopper PII and zero POS or ERP write-backs.',
      questions: ['Why does Reallocate 140u beat Clearance -30% by 2,184 EUR net margin?', 'Which store is withheld as Unknown from transfer export because its RFID cycle count is stale?'],
    },
  },
  {
    id: '22', slug: 'finops', title: 'AI FinOps, GPU Quota & Carbon Twin', question: 'Which GenAI workloads are bottlenecked by HBM KV-cache rather than compute, and can we shift batch inference to low-carbon Sweden without breaching TTFT SLOs?',
    industry: 'Technology and cloud', functions: ['AI platform', 'FinOps'], persona: 'VP AI Platform',
    useCase: 'GPU KV-cache roof, PTU spillover, and Scope-2 carbon routing', capabilities: ['Liquid-cooled GPU hall 3D twin', 'PDU & KV-cache stream', 'PTU & carbon lineage'],
    stream: true, ontology: true,
    guide: {
      decision: 'Identify which GenAI clusters are hitting the 80 GB HBM KV-cache roof while SM compute looks idle, and decide how much batch traffic can shift from high-carbon Frankfurt PAYG spillover to reserved Nordic hydro capacity without breaching latency SLOs.',
      steps: [
        'Open the 3D Liquid-Cooled GPU Hall, Coolant Manifold & Carbon Routing Twin. Select POD-DE01 in Frankfurt DE-West: SM compute sits at 54%, yet 32k-context RAG holds HBM KV-cache at 96% (76.8 / 80 GB), triggering batch eviction and 1,764 EUR/h PAYG spillover.',
        'Inspect grid carbon intensity: DE-West runs at 380 gCO2/kWh (PUE 1.34). POD-DE01 (Interactive PTU, 264.0 kW) emits 134.4 kgCO2/h. POD-DE02 (Batch Spillover PAYG, 277.3 kW) emits 141.2 kgCO2/h. The reporting estate of four pods totals 355.9 kgCO2/h with POD-SE04 Unknown. Sweden SE-Central hydro runs at 28 gCO2/kWh (PUE 1.12).',
        'Toggle Shift Batch SE-Central: async batch summarization moves to reserved SE-Central pods while interactive Copilot stays local in DE-West at 285 ms TTFT (inside the 350 ms SLO), cutting spillover to 336 EUR/h (-1,428 EUR/h) and Scope-2 carbon to 15.4 kgCO2/h (-89.1%).',
        'Toggle Force All SE or 64k context stress to observe cross-region WAN RTT pushing interactive TTFT to 368 ms (SLO breach) or 64k KV-cache saturation pushing TTFT to 610 ms.',
        'Inspect POD-SE04, whose rack telemetry unit PDU-SE04 has been silent for 118 seconds: power, KV-cache and carbon remain Unknown rather than 0 kW.',
      ],
      components: 'Seed generates 10-second rack PDU telemetry, HBM KV-cache watermarks, PTU reservation commitments, token spillover ledgers and regional grid carbon intensities. Facts stores pod utilization, spillover cost and Scope-2 factors. Measures computes PUE-adjusted kgCO2/h, PAYG spillover EUR/h and tail TTFT. Context links CloudRegion, GpuPod, RackPDU, PtuReservation, ModelDeployment and TenantWorkload.',
      challenge: 'Why is POD-DE01 spilling over to costly PAYG tokens when GPU SM compute is only 54%? Long-context 32k prompts exhaust 80 GB HBM3e KV-cache memory long before tensor cores saturate, queueing prefill requests until batch traffic is routed to spare HBM capacity.',
      terms: 'TTFT is p95 time-to-first-token in ms; PTU is Provisioned Throughput Units; Scope-2 carbon equals IT kW x PUE x grid gCO2/kWh / 1000. Synthetic AI infrastructure telemetry only; zero customer prompts or tenant secrets and zero live scheduler mutations.',
      questions: ['Why does POD-DE01 spill over to PAYG when SM compute is only 54%?', 'How much hourly PAYG spillover and Scope-2 kgCO2/h does Shift Batch SE-Central save without breaching the 350 ms TTFT SLO?'],
    },
  },
];
