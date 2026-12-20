# Evidence for thirteen customer demonstrations

**Readers:** presenters, business owners, data modellers and reviewers. **Questions:** What decision changes? Which records explain it? What would disprove the story? **Claim:** these public practices support plausible fictional demonstrations, not a reconstruction of any organisation. **Acceptance:** a presenter can trace a result to its denominator, time cut and source records, show a counterexample and name the human decision still required. The original catalogue and MTM concept were approved; 13 is a requested addition. The conventions below are proposals for review.

## How to use this evidence

- **Facts** are limited to the specific claims in the source tables. All links were accessed or attempted on **2026-12-17**. Dates are publication or update dates unless labelled as a standard revision, effective date or observation. `n.d.` means no reliable page date established. High confidence means the cited text was read directly, not that it applies universally. Medium indicates a narrower practitioner convention or explicitly identified search excerpt. Excerpts are leads, not independent verification of a whole document.
- **Proposals:** all stories, formulas unless directly attributed, populations, time windows, anomalies and checks are synthetic design assumptions, not benchmarks, forecasts, service levels or capacity estimates. Generate correlated records with normal variation and exceptions, not unrelated random measures. Derive every reuse of a measure from the same records and definition. Do not copy source data, artwork, actual organisational structures or customer details. Public access does not grant redistribution rights. No market feed, map licence, package, service or paid standard is authorised here.
- **Demonstration test:** for each experience, use its own governed model or ontology and data agent, with the same scope, definitions and cut for the app and MCP/Copilot Studio answers. Ask for a number, supporting record keys and a caveat. Check agreement against synthetic records actually stored and queried in Fabric. For streams, verify arrival in Fabric, distinguish simulation time from wall time and identify replay explicitly. A disconnected stream is not live. Never substitute local fixtures. No tenant capability, integration, identifier or performance has been verified.
- **Common validity rules:** keep event time, ingestion time and corrections distinct; use UTC instants and named local calendars, including offset at display. Use half-open intervals unless otherwise stated. Preserve units and currencies, reject non-finite values, distinguish valid zero from no observations, show coverage for partial data and withhold ratios with undefined denominators. A flat signal can be genuine. Flag it for comparison, not automatic deletion. Treat the interactions as ways to investigate decisions, not claims of exclusive functionality versus Power BI.
- **Confirm** identifies policy decisions to settle with the relevant domain owner before treating a convention as their practice. Actions here are discussion prompts, not live orders, interventions or automated decisions.

## 01 Executive Briefing | Financial services | CFO

**Decision and story.** Should finance revise the outlook or investigate a temporary expense? A fictional payments business processes more value than planned but misses its profit target. Follow the gap to a lower-yield channel and a one-off service cost. Compare the last approved forecast with the current close. Ask the channel owner to validate the mix before changing the recurring assumption.

**Proposed evidence.** Use fiscal period, entity, channel, account, scenario and immutable version as the monthly management ledger key, in EUR. Keep processed payment value by period, entity, channel and version outside the ledger so it cannot repeat across accounts. Net fee revenue = fees less rebates; illustrative operating result = net fees less operating costs. Effective yield in basis points = net fees / processed value × 10,000. It is a blended ratio, not a contracted fee. Store costs as positive magnitudes and subtract them once. Difference = actual less comparator; higher cost has negative profit impact. Bridge contributions must sum to the result difference.

**Synthetic sample.** Three entities, four channels, 36 closed months plus the next 12 planned months. Concentrate volume in two channels, add year-end seasonality and a single delayed supplier charge. Freeze annual plan and successive forecasts by publication date. Compare matching fiscal months and closed year-to-date periods. Full-year outlook combines closed actuals and remaining months from one selected forecast, never both for a month.

**Explore and challenge.** Scrub the forecast vintage while keeping the fiscal period fixed; select a bridge contribution to see its account and channel. A larger processed amount is not revenue. A new channel with no prior volume has no comparable yield. A restated close must not overwrite what was known at briefing time. **Confirm:** fiscal year start, cost signs, rebates, close policy, allocations and definition of management result. No bank-specific ratios or statutory compliance claim.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [Adyen, H2 2024 results](https://www.adyen.com/press-and-media/adyen-publishes-h2-2024-financial-results), 2025-02-13 | Reports processed volume, net revenue and EBITDA margin separately for half and full year. | High for published measures, not a model of its internal P&L. |
| [IFRS Foundation, IAS 34](https://www.ifrs.org/issued-standards/list-of-standards/ias-34-interim-financial-reporting/), adopted 2001-04 | Interim statements use prior comparatives and consistent policies, with year-to-date measurement considerations. | High. Does not prescribe an internal monthly forecast or require all entities to publish interim reports. |

**Public fact check:** Adyen reports H2 EBITDA of EUR 569.2 million and net revenue of EUR 1,082.7 million. Dividing gives 52.57%, consistent with its rounded 53%. This checks the denominator, not a target for the demo.

## 02 HR Reporting | Cross-industry | Workforce planning

**Decision and story.** Does a team need recruitment or a review of working patterns? Headcount holds steady while capacity drops and overtime cost rises. Separate transfers and replacement hires from reduced hours. Ask workforce planning to review cover, not identify or score individuals.

**Proposed evidence.** Generate only aggregate cells keyed by month, organisational unit, employment type and hours band. Use one home unit per counted worker. Keep opening and closing headcount, contracted hours and full-time reference hours per homogeneous band; sum band-level hours / reference hours to get contracted FTE. A 20-hour contract against 40 hours gives 0.5 FTE, not half a person. Annual or quarterly views take the last complete snapshot, not a sum. Record hires, external exits and transfers as flows by effective month, with paired origin and destination for internal moves. Closing = opening + hires − exits + transfers in − transfers out, with explicit corrections. Exit effective date is first day out. Period turnover = external exits / mean of opening and closing headcount. Recalculate for the whole period, do not add monthly rates.

**Synthetic sample.** About 4,800 workers across 16 units and 24 months. Mix full-time and part-time bands unevenly, cluster seasonal hiring and include a reorganisation with no enterprise exits. Monthly EUR workforce cost includes base pay, employer charges and overtime once each. Keep cost flows separate from snapshot counts.

**Explore and challenge.** Follow the movement bridge between months, then switch between people, FTE and cost. A unit transfer can mimic attrition. A short-lived seasonal cohort can disappear from both endpoints, making average daily headcount preferable if available. Suppress small groups and complementary totals that allow reconstruction, including agent responses and repeated filters. **Confirm:** reference hours, leave, exit cut, contractor inclusion, turnover denominator and disclosure policy.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [Eurostat, FTE](https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Glossary:Full-time_equivalent_(FTE)), n.d. | FTE weights hours relative to full-time hours. | High. Its example uses hours worked; contracted FTE here is explicitly different. |
| [UK Cabinet Office, workforce methodology](https://www.gov.uk/government/statistics/civil-service-statistics-2026/quality-and-methodology-information-for-civil-service-statistics-2026), 2026-10-28 | Distinguishes reference-date employment from prior-period entrants and leavers. | High. Its reference-day leaver can also be in post, unlike the proposed cut. |
| [Cabinet Office, turnover guidance](https://www.gov.uk/government/publications/turnover-in-the-civil-service), 2019-12-24 | Linked guidance describes leavers over average staff, allowing endpoint or more frequent counts. | Medium. Landing page read, formula from indexed PDF excerpt; PDF not text-readable here. |

## 03 Root Cause Investigator | Manufacturing | Reliability lead

**Decision and story.** Which explanation for recurring packaging stops deserves investigation? Several incidents follow a temperature rise. Align the same product runs without stops and discover the rise also occurs normally. A shared upstream delay remains plausible, but one sensor has missing history. Request the missing record and a reliability review rather than announcing a cause.

**Proposed evidence.** One incident ID per interruption with start, end and affected line. Link assets by effective-dated relationships, observations by sensor ID, event instant and sequence, and work records by work ID and status history. Store temperature in °C and delay in seconds. Keep observations distinct from assertions: hypothesis ID, evidence ID, supports or contradicts, source time, review state and rationale. A fault tree expresses alternative or jointly required conditions, not inferred probabilities. Count distinct incidents and take the union of stopped intervals per line for lost minutes. Open intervals stop at the analysis cut and remain provisional.

**Synthetic sample.** Two lines, 30 assets and 45 incidents over 90 days. Mix many brief interruptions with a few long ones, duplicate alerts, a shared upstream dependency, a late work record and healthy matched runs. Include an incident that remains unexplained.

**Explore and challenge.** Align traces relative to each stop and pin a comparable normal run; follow a relationship to supporting and conflicting records. Clock skew can reverse the apparent order. A work order opened after an event cannot by itself establish a prior failure. **Confirm:** incident grouping, comparison cohort, clock tolerance and who can validate a finding. No automatic diagnosis or equipment commands.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [UK HSE, HSG245](https://www.hse.gov.uk/pubns/books/hsg245.htm), 2004 | Investigation separates information gathering, analysis, risk measures and action planning. | High for process stages. Safety guidance, not a reliability algorithm. |
| [NIST/SEMATECH, scatter plots](https://www.itl.nist.gov/div898/handbook/eda/section3/scatterp.htm), n.d. | Associations can suggest hypotheses but cannot prove causality. | High. No specific causal test or fault-tree structure follows. |

## 04 Plant Live | Manufacturing | Shift supervisor

**Decision and story.** Is the shift behind because of slow running, downtime or missing signals? A line loses output around a product change. Compare planned production with the stop interval and first-pass rejects. A second line appears idle only because telemetry stopped. Ask the supervisor to review the changeover and the data owner to check the missing stream separately.

**Proposed evidence.** Key scheduled runs by line, shift, product and run ID; effective-date ideal seconds per unit. Keep status intervals, cumulative counters with reset ID, inspection outcomes and sensor readings separate. Deduplicate on source and event ID, retain event and ingestion instants, order by event time then sequence, and revise affected windows on late corrections. Flag stale readings against the signal's expected cadence. Do not extend last known production indefinitely.

**Synthetic sample.** Four lines, three shifts per day, 14 days of history and a synthetic stream in Fabric. Vary cycle times by product, cluster rejects after changeovers, include overlapping stop codes, a counter reset, late events and silence. Remove scheduled breaks with no production intent from planned seconds. Retain changeovers during intended production as stop loss. Subtract the union of in-window stops once to obtain run seconds.

**Explore and challenge.** Replay the shift against its schedule; expand a loss into the event sequence and freshness record. Availability = run / planned seconds; performance = ideal seconds per unit × total units / run seconds; quality = first-pass good / total units. For mixed runs compute overall equipment effectiveness (OEE) as sum of good units × their ideal seconds per unit, divided by total planned seconds, not an average of percentages. With 3,600 planned seconds, 3,000 running, 450 units, 420 good and 6 seconds per unit, OEE is 70%. A known full stop can give zero OEE while performance is undefined. Missing counts are not zero. Performance over 100% calls for a rate or counter check, not clamping. **Confirm:** break calendar, thresholds, reject treatment, late correction and shift boundaries. Monitoring only.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [Vorne, Calculate OEE](https://www.oee.com/calculating-oee/), n.d. | Defines the three factors, first-pass quality, changeover losses and productive time ratio. | Medium. Practitioner convention, not a universal downtime policy. |
| [Microsoft, event ordering](https://learn.microsoft.com/en-us/azure/stream-analytics/event-ordering), 2026-08-28 | Event generation and arrival times differ; late and out-of-order handling affects results. | High for the distinction. Azure Stream Analytics settings do not establish Fabric behaviour. |

## 05 Global Logistics | Distribution | Transport coordinator

**Decision and story.** Which delivery promises need review after a berth delay? Follow the affected port call into outbound legs. One shipment has buffer, another risks its onward connection. Review the latter with the forwarder rather than declaring every shipment late.

**Proposed evidence.** Shipment ID and promised destination instant, leg ID and sequence, call ID and named milestone, and a shipment-to-leg bridge with allocated mass in kg. Preserve each estimate revision by milestone ID, issued-at instant and revision ID, plus event time and received time. Distinguish estimated, requested, confirmed planned and actual berth times. Compare the latest known destination ETA at the selected cut against the original promise in elapsed hours. Use actual delivery for realised lateness. Connection slack = onward cut-off less incoming ETA less required transfer duration. A berth ETA alone is not a delivery estimate.

**Synthetic sample.** Twelve ports, 24 lanes and 900 shipments over 60 days. Concentrate traffic on trunk lanes; mix direct and transhipment journeys with a long delay tail, a cancelled call, a date-line crossing and one missing onward estimate. Store instants in UTC and show each milestone's local zone and offset. Keep trade term, edition and named place as context where agreed.

**Explore and challenge.** Select an illustrative globe arc, move to the port map and replay estimate revisions with downstream slack. Count a multi-leg shipment once; never sum its full mass per leg as unique cargo. Avoid hindsight from later revisions, negative transit from local clocks and treating risk transfer as arrival. **Confirm:** promise basis, split-shipment rules, cut-offs and contractual responsibilities. No external tracking, navigational path, licensed map assumption or legal interpretation.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [DCSA, Port Call 2.0.0](https://reference.dcsa.org/content/standards/releases/port-call/v2/pc-v2-purpose-and-scope), n.d. | Port service timestamps distinguish estimates, requests, plans and actuals; negotiation can repeat. | High for port calls, not an end-to-end ETA algorithm. |
| [IANA, time zone database](https://www.iana.org/time-zones), n.d. | Location offsets and daylight-saving rules change over time. | High. Does not identify the correct zone for an invented milestone. |
| [ICC, Incoterms rules](https://iccwbo.org/business-solutions/incoterms-rules/), 2020 edition | Trade rules address buyer and seller costs, risks and responsibilities. | High for public overview only. Full rule text not used. |

## 06 Commodity Purchasing & MTM | Food manufacturing | Purchasing and finance

**Decision and story.** Is today's movement due to cocoa prices, currency or position changes? A buyer sees the reporting-currency mark weaken despite a higher market price. Hold the book constant, isolate FX, then find a partial delivery and an unpriced tenor. Ask finance to verify the missing quote and purchasing to reconcile open quantities. No trade recommendation.

**Proposed evidence.** Apply the approved idea of daily revaluation at current synthetic market prices to **open fixed-price commitments**. Show a management comparison to replacement price, not an accounting entry. Keep three scopes separate:

1. A purchase commitment has open tonnes, contract price and a matching current delivery-month price. The comparison below ignores discounting, optionality, fees and differences in quality, freight and location. Exclude mismatches rather than silently substituting spot.
2. If a futures comparison is shown, identify its separate book, contract multiplier and settlement series. A held long's daily price movement uses today's settlement less the previous settlement, not the original trade price every day. A short reverses the sign. Do not add daily settlements to cumulative marks, equate a futures position with inventory or imply a hedge designation.
3. Physical stock has quantities and carrying cost. A current price comparison is not automatically its book value. Keep it out of the commitment total. No assertion about recognition, own-use treatment, fair value, hedge effectiveness, realised profit or cash margin.

**Proposed daily calculation.** Position ID and delivery tranche identify commodity, grade, basis/location, side, contract currency, price per tonne, opening date and delivery month. Reconcile remaining positive quantity from amendments, deliveries and cancellations by effective cut. Convert kg to tonnes once. Key market prices by valuation date, matching specification, delivery month, currency, unit and quote version. Key FX by date, base, quote and version. Retain source timestamp, publication cut and calendar. Use one quote currency per matched pair.

- Let `q` be signed open tonnes, positive for purchase and negative for sale. Let `K` be fixed price and `M` the current matching price, both in quote currency per tonne. Local mark `L = q × (M − K)` is favourable to a buyer when replacement costs more. Market notional `q × M` is not the mark.
- Let `r` be **reporting currency per unit of quote currency**. Reporting mark `V = L × r`. If the synthetic table stores currency units per EUR, `r = units of reporting currency per EUR / units of quote currency per EUR`. Same currency gives one. Convert before aggregating, round for display after aggregation. Missing, non-positive or stale FX, closed markets and absent tenors require explicit status. Withhold the complete total and disclose unmatched tonnes by commodity; a labelled priced subset is not a complete book.
- For unchanged `q` and `K`, price effect `q × (M1 − M0) × r0` plus FX effect `L1 × (r1 − r0)` equals `V1 − V0`. This order assigns the interaction to FX. For changed positions compare an unchanged opening book at current prices and FX with the actual closing book; disclose the difference as quantity/contract changes, including new and closed tranches. If required comparison prices are missing, leave the bridge incomplete. Closing a mark is not proof of realised profit.

**Synthetic hand check.** Buy 20 t at USD 5,000/t. Market goes from 5,200 to 5,210 USD/t, with EUR per USD falling from 0.95 to 0.90. EUR mark goes from 3,800 to 3,780: price +190, FX −210, total −20. Reverse side and both signs reverse. These are invented observations, not exchange prices.

**Synthetic sample and exploration.** 600 tranches across cocoa and sugar, six delivery months and 90 business dates. Use related but non-identical tenor moves, uneven open volumes, different currency calendars, one missing quote and a partial receipt. Select a commodity and month to trace the mark into quantity, matched quote and FX. Switch reporting currency without changing the book; compare frozen-book and actual movement. **Confirm before sign-off:** valuation perimeter, side and basis, calendar, permitted price sources and rights, tenor matching, FX direction and cut, freshness, movement ordering, precision and accounting boundaries. No actual company formulas or market data.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [ICE, Cocoa Futures](https://www.ice.com/products/7/Cocoa-Futures), n.d. | This product specifies 10 metric tonnes, USD per tonne, listed contract months and physical delivery. | High for that product only. Not a generic multiplier or price licence. |
| [HMRC, CFM13160](https://www.gov.uk/hmrc-internal-manuals/corporate-finance-manual/cfm13160), n.d. | Contrasts daily futures settlement with forwards and describes standardised terms. | High for mechanics. Generic delivery cycles do not override ICE specifications. |
| [ECB, euro reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html), observation 2026-12-16 | EUR is the base, publication follows a working-day calendar, transaction use is discouraged. | High. Direction example, not the demo's data feed or valuation policy. |
| [IFRS Foundation, IAS 2](https://www.ifrs.org/issued-standards/list-of-standards/ias-2-inventories/), revised 2003-12 | General inventory measurement uses lower of cost and net realisable value. | High for summary, not a determination of scope or exceptions. |
| [IFRS Foundation, IFRS 9](https://www.ifrs.org/issued-standards/list-of-standards/ifrs-9-financial-instruments/), completed version 2014-07 | Some non-financial purchase and sale contracts fall within scope; hedge accounting has separate requirements. | High. A synthetic mark cannot settle classification or policy. |

## 07 ML Model Fleet Manager | Process manufacturing | Enterprise ML lead

**Decision and story.** Which alert warrants a model review? A quality predictor shows input drift after a product-mix change. Within each grade the labelled error is stable, but the newest batches lack lab results. A different deployment has rising timeouts. Route the service issue to operations and ask the model owner to revisit the first alert when comparable labels mature.

**Proposed evidence.** Keep registered model ID, immutable version, training run, target definition and owner distinct from deployment ID, environment, active interval and traffic share. Record the version actually serving each prediction ID, batch, site, grade and event time. Link a separate outcome by target, batch and observation horizon, retaining arrival and correction times. A moving alias is not a historical version. Store request outcomes and latency in milliseconds by request ID, including failures even when no prediction exists.

**Synthetic sample.** 24 models, 40 deployments, five sites and 90 days. Concentrate requests on a few services, mix batch and online workloads and include parallel versions. Delay quality labels by one to five days, make one site's reporting incomplete and introduce a unit change that looks like drift. No real company inventory or model execution is implied.

**Explore and challenge.** Follow a deployed version back to its training baseline and compare distributions for the same site, grade, units and season. Scrub the as-of cut to reveal arriving labels. For a proportion target expressed in percent, mean absolute error = mean absolute prediction difference in percentage points on matched labels. Show matched / eligible predictions, sample size and immature batches separately. Compare p95 successful request latency alongside failed / attempted requests, never average site percentiles. A different mix can shift the fleet distribution without worse predictions; selective labels can hide poor results. **Confirm:** cohort and baseline versions, minimum evidence, delay horizon and alert owners. No automatic promotion, retraining or rollback.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [MLflow, Model Registry](https://mlflow.org/docs/latest/ml/model-registry/), n.d. | Registry links versions to training runs, aliases and metadata. | High for concepts. Registration is not proof of live deployment or an integration requirement. |
| [Microsoft, production model monitoring](https://learn.microsoft.com/en-us/azure/machine-learning/concept-model-monitoring?view=azureml-api-2), 2026-10-19 | Distinguishes drift, data quality and performance, compares predictions to ground truth and supports offset windows. | High for monitoring principles, not evidence of native Fabric feature parity. |

## 08 Connected Car Fleet | Mobility | Fleet coordinator

**Decision and story.** Is a depot short of usable vehicles for the next booking window? Several vehicles appear parked. Separate active charging, reserved time and stale locations from genuinely idle capacity. Review a nearby pool's unused slots before requesting more vehicles.

**Proposed evidence.** Vehicle ID identifies a fictional asset, not a person. Separate trip ID with start, end and distance in km; reading ID with vehicle, event time, ingestion time, latitude and longitude in decimal degrees, odometer in km and state of charge in percent; charging session ID with connector and delivered kWh; and booking and service intervals. Count overlapping trip minutes once per vehicle. Utilisation = sum of in-window trip minutes across vehicles / scheduled vehicle-minutes. Report missing coverage. Availability for a booking requires fresh status, no conflicting booking, trip, charge or service hold, and sufficient confirmed charge under a stated policy.

**Synthetic sample.** 180 electric vehicles, four fictional depots, 28 days of trips and a synthetic telemetry stream. Cluster departures on weekday mornings, vary duty lengths, stagger charging, include an interrupted session, boundary jitter and a stale last fix. Generate abstract locations unrelated to actual homes, employees or customers.

**Explore and challenge.** Select a depot area to link the last trusted fix to a vehicle's trip and charging intervals; move the booking window to see conflicts. Evaluate geofence membership against a versioned boundary with dwell tolerance. A last fix is neither a current position nor proof of parking. A plugged-in vehicle may draw no energy. Validate battery percentages, odometer resets and overlapping trips. **Confirm:** freshness, charge and overlap rules, planned windows and geographic precision. No driver IDs, behaviour scoring, person tracking or dispatch.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [US DOE, fleet telematics guide](https://www.energy.gov/cmei/femp/telematics-federal-fleets-guide-efficient-fleet-management), n.d. | Describes odometer, EV charging and utilisation data for fleet reporting and pooling decisions. | High for use cases. Driver-related material is deliberately excluded. |
| [US DOE, vehicle allocation methodology](https://www.energy.gov/cmei/femp/federal-fleet-requirements-resource-center-general-services-administration-vehicle), n.d. | Fleet size and class should be assessed against operational needs. | High for rationale. US federal policy is not a commercial dispatch rule or charge threshold. |

## 09 Building Digital Twin | Property | Facilities manager

**Decision and story.** Why does a quiet floor still consume energy after hours? Follow the floor's meter to an air-handling unit that also serves an occupied zone elsewhere. Compare the schedule and fresh room counts. Ask facilities to review the shared schedule rather than attributing the whole load to an empty room.

**Proposed evidence.** Building, floor, room, HVAC zone, equipment, meter and point each have stable IDs. Effective-dated edges distinguish spatial containment, zone membership, equipment serving a zone, meter coverage and point attachment. A unit can be located on one floor and serve another. Key readings by point, event instant and sequence, with quality, ingestion time and unit. Use °C, instantaneous kW, cumulative kWh and aggregate occupancy counts. Interval kWh = successive valid meter differences across the same meter epoch. Compare like local weekdays and schedule windows. Show shared consumption as shared unless an explicit allocation exists.

**Synthetic sample.** Two buildings, eight floors total, 96 rooms, 12 air-handling units and 30 days of 15-minute observations. Vary loads by working hours and outdoor temperature, retain overnight base load and include a holiday exception, meter replacement and failed occupancy feed. Occupancy is group-level only, with small groups suppressed. No badge histories or individual paths.

**Explore and challenge.** Traverse from a floor to all spaces served by the selected asset; replay occupancy and interval energy against the schedule. Exclude overlapping parent and child meters from totals. A negative difference may be a reset, not generation. Missing counts do not mean zero occupancy. Gaps can preserve a cumulative difference while preventing its attribution to specific intervals. **Confirm:** topology, meter hierarchy, occupancy disclosure, calendars and schedule ownership. A Fabric relationship model does not require Azure Digital Twins by definition. No control writes, guaranteed savings or automatically inferred physical connections.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [Brick, Relationships](https://docs.brickschema.org/brick/relationships.html), n.d. | Distinguishes building composition, HVAC topology and telemetry points, including rooms, zones and equipment. | High for vocabulary. Not proof of conformance, geometry or actual wiring. |
| [Microsoft, Fabric IQ ontology](https://learn.microsoft.com/en-us/fabric/iq/ontology/overview), 2026-10-16 | The preview item defines business concepts, properties and relationships bound to data. | High for documentation status. Tenant availability and supported bindings remain unverified. |
| [Microsoft, Azure Digital Twins](https://learn.microsoft.com/en-us/azure/digital-twins/overview), 2026-12-16 | Describes a separate platform service for twin graphs and IoT integration. | High. No service provisioned, selected or assumed. |

## 10 Hospital Capacity | Healthcare | Operations manager

**Decision and story.** Why are apparently empty beds not available this shift? Begin with the gap between licensed and occupied beds. Remove unstaffed spaces, separate turnaround holds and compare equipment availability by ward. Ask operations to verify the delayed turnaround queue and equipment records. Do not recommend admissions, transfers or treatment.

**Proposed evidence.** Store only counts by facility, ward, bed class and census instant, with source update time and revision. Keep effective-dated licensed capacity separate. For the fictional scope, staffed capacity = occupied + unoccupied blocked + unoccupied ready. Ready beds are staffed, empty and unblocked. Snapshot occupancy = occupied / staffed. For a period, divide summed occupied bed-days by summed staffed bed-days using one agreed local census per complete day. Do not sum intraday snapshots as bed-days or average ward percentages. A missing census is not an empty ward. Equipment counts by ward, type, state and time have their own grain and must not multiply beds.

**Synthetic sample.** One fictional hospital, eight wards, 240 licensed beds, 30 days of hourly counts. Include weekday peaks, a temporary staffing reduction, clustered turnaround holds, a late ward update and an equipment pool shared across wards. Example: 30 licensed, 25 staffed, 20 occupied and three blocked gives two ready, not ten, and 80% staffed occupancy.

**Explore and challenge.** Step through the capacity reconciliation and move the census cut to see whether the bottleneck persists. Show the equipment pool alongside beds, not as automatically interchangeable capacity. A temporary surge can require a different licensed-capacity reconciliation. Stale or contradictory counts block claims of current availability. **Confirm:** local bed definitions, day boundary, overflow, blocked-bed inclusion, comparable ward scope and equipment constraints. No patient, staff or encounter records, clinical thresholds, advice or compliance claims.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [WHO Europe, acute care bed occupancy](https://gateway.euro.who.int/en/indicators/hfa_542-6210-bed-occupancy-rate-acute-care-hospitals-only/), 2026-10-23 | Indicator notes compare utilised and available bed-days for the calendar year. | High. Annual acute-care statistics are not a real-time ward measure or safe occupancy threshold. |
| [CDC NHSN, hospital bed capacity dictionary](https://www.cdc.gov/nhsn/bed-capacity/Connectivity-Initiative-Hospital-Bed-Capacity-Project-Data-Dictionary.xlsx), n.d. | Indexed definition distinguishes staffed from licensed beds and identifies unoccupied, unblocked staffed beds. | Medium. Workbook returned binary; search excerpt only. Local scope, exclusions and reporting definitions require confirmation. |

## 11 Defence Sustainment | Noncombat support | Stores and purchasing lead

**Decision and story.** Is a duplicate order needed for routine facilities support? A fictional stores team sees fewer bookable laundry carts despite apparently sufficient stock. Separate reserved carts, pending acceptance and an overdue order for ordinary replacement castors. Ask purchasing to reconcile the existing receipt before raising another request.

**Proposed evidence.** Use fictional depot codes only. Asset ID, status interval and reservation ID describe domestic support equipment. At a cut, define **ready** as accepted and serviceable, including reserved items; **available** is ready and not assigned or reserved. Divide each count by the same active inventory, showing unknown states separately. These are local administrative labels, not military readiness measures. Keep daily spare balances by depot, item and unit, reservations by request, order lines by order and line ID, and receipt events by line, receipt ID and acceptance state. Free stock = accepted usable on-hand less active reservations. Show negative balances as exceptions. Outstanding acceptance = ordered less cancelled less accepted units. Distinguish undelivered from received awaiting acceptance.

**Synthetic sample.** Three abstract stores, 120 domestic support assets, 40 ordinary supply items and 90 days of records. Mix frequently used consumables and intermittent orders, a split receipt, a unit-of-pack mismatch and a late acceptance. Record promised and actual dates separately; show overdue days on open lines, not completed lead times.

**Explore and challenge.** Follow a count from serviceable to bookable, then trace a reservation through receipt and acceptance history. Physical presence is not free stock. A partial receipt must not close an order or duplicate ordered quantity. **Confirm:** reporting population, status precedence, acceptance authority and units. No real sites, formations, operational geography, sensitive readiness figures, combat scenarios, weapons, targeting or order execution.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [UK National Audit Office, Defence inventory management](https://www.nao.org.uk/reports/defence-inventory-management/), 2023-09-13 | Public audit describes balancing supply shortfall risk against holding costs as needs change. | High for general inventory rationale only. No real stock levels or readiness rules reproduced. |
| [US Federal Acquisition Regulation 46.501](https://www.acquisition.gov/far/46.501), effective 2026-03-13 | Acceptance acknowledges conformity with contractual quality and quantity requirements, subject to exceptions. | High for the distinction. Not a universal receipt sequence or applicable procurement law for the fictional organisation. |

## 12 Retail Profitability | Retail | Commercial finance lead

**Decision and story.** Should a promotion be repeated? Online sales rise but contribution falls. Follow the promoted category into discounts, lagged returns and split-shipment costs. Compare equally mature order cohorts and ask commercial finance to review fulfilment economics before changing the campaign.

**Proposed evidence.** Order and line ID identify product, channel, synthetic customer segment, quantity, unit selling price before discount, discount, currency, unit cost and fulfilment date. Separate return ID and line with original line key, accepted quantity, refund excluding tax, recoverable cost and return posting date. Allocate order discounts once by eligible pre-discount value. Track parcel and channel cost pools by unique charge ID, period and currency. Link each parcel to lines by shipped quantity; allocate its cost by shipped mass, disclose missing weights and retain unallocated residuals. The sum of allocated and unallocated amounts must equal each pool. Never repeat the whole fee on each line.

**Proposed measures.** Net sales = fulfilled gross sales excluding tax − discounts − actual net refunds. Net cost of goods sold (COGS) = cost of fulfilled units − recoverable cost of accepted returns. Gross profit = net sales − net COGS. Contribution = gross profit − distinct attributable fulfilment, payment and return-handling costs not already in COGS. Contribution margin = total contribution / total net sales when net sales are positive. Use dated FX by posting event before combining currencies, withhold incomplete conversions and distinguish translation effects from trading performance. This is a realised management view, not statutory revenue recognition or a provision for expected returns.

**Synthetic sample.** 350 products, three channels, two currencies and 25,000 order lines over six months. Concentrate demand in a few products, cluster discounting around promotions and delay returns into later months. Include partial refunds, unsaleable returns, multiple parcels per order and a return-only period. Example in EUR: gross 100 less discount 10 and refund 18 gives 72; cost 55 less recovery 11 gives 44; gross profit 28 less service costs 12 leaves 16 contribution.

**Explore and challenge.** Select a product-channel cell to reconcile the margin bridge to line events. Switch between posting period and original sale cohort at a fixed returns horizon without counting both. Recent cohorts have less time to return goods. Never subtract a discount again from a net refund, restore cost on an unusable item automatically or interpret allocated overhead as avoidable savings. **Confirm:** recognition cut, tax, FX, return policy, shared cost drivers and residual treatment. No actual customer identities or payment details.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [IFRS Foundation, IFRS 15](https://www.ifrs.org/issued-standards/list-of-standards/ifrs-15-revenue-from-contracts-with-customers/), issued 2014-05 | Revenue reflects transfer and expected consideration, including estimates for variable amounts. | High. A realised refund bridge is not a complete financial reporting treatment. |
| [IFRS Foundation, IAS 2](https://www.ifrs.org/issued-standards/list-of-standards/ias-2-inventories/), revised 2003-12 | Carrying cost is expensed when related revenue is recognised; write-downs and losses matter. | High. Does not define commercial cost-to-serve allocations or automatic return recovery. |

## 13 Palafabric | Defence | Civil resilience

**Decision and story.** What can a fictional civil exercise chair responsibly say about a reported closure? A library bulletin, two copies and a contrary desk statement appear during a wartime tabletop. A wording correction was issued before the exercise cut but arrived later. Trace the correction and ask which services to discuss. A mistaken label is sufficient to explain the disagreement. Neither the scenario nor repetition establishes deliberate deception.

**Proposed evidence and sample.** In [13](experiences/13-palafabric.md) follow six fictional services and their twelve offers over seven days. Track notice versions by issuer, subject, effective interval, issue and recorded times; a relay references one frozen version. At fixed service time compare distinct services with conflicting or closure-only reports. In the three-service opening slice, two need clarification before the correction and one after. A silent third service is not evidence of normal operation. Twenty extra copies cannot outvote a contrary statement.

**Explore and challenge.** Revisit the earlier edition before accepting the correction. Check who issued each notice, not who caused the disruption. Let participants review both accounts and an uncertainty statement in a local brief. **Confirm:** fictional wording, exercise audience, version rules, coverage and review criteria. No source prescribes these categories, establishes real service status or supports an operational response.

| Source and date | Supported claim | Limit and confidence |
|---|---|---|
| [UK Cabinet Office, Preparation and planning for emergencies](https://www.gov.uk/guidance/preparation-and-planning-for-emergencies-the-capabilities-programme), updated 2018-05-30 | The warning and informing section notes that duplicate warnings can confuse audiences and recommends coordinating communication and exercising arrangements. | High for the published rationale. Not a current local mandate or a rule for weighing reports. |
| [UK Resilience Academy, Exercising Best Practice Guidance](https://www.gov.uk/government/publications/exercising-best-practice-guidance), published 2024-09-30, updated 2025-02-06 | The overview describes non-mandatory civil contingency exercises for individuals and teams. | High for exercise purpose only. Does not validate this scenario or its review process. |
| [WHO, Disinformation and public health](https://www.who.int/news-room/questions-and-answers/item/disinformation-and-public-health), 2024-02-06 | The distinction between misinformation and disinformation turns on knowledge and intent, not just false content. | High for the distinction, not an inference of intent from these fictional notices or a defence classification. |

## Review boundary

The thirteen cases above each identify a decision, evidence grain, synthetic population, counterexample, exploration and policy gate. Reference quality is narrower for the UK turnover formula and CDC dictionary because only indexed excerpts were readable for those claims. Recheck the originals before relying on them for a customer policy. Dates of standard revisions are not assertions about which version a customer adopted.

No personal, patient, payment, customer or sensitive operational records were consulted or supplied. The examples are arithmetic and domain checks, not tested data contracts. Before release, reconcile each example and its contrary case against actual Fabric outputs and the corresponding agent response. Confirm source rights, local policy, supported capabilities and representative scale separately. No platform probe, performance run, customer validation or approval of these detailed conventions is claimed.
