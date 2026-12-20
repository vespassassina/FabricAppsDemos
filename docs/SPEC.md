# Product specification

## Industry pages

For each existing persona, `#/<slug>/report` identifies a priority and `#/<slug>/detail` investigates a business case. Both work as direct links. Each provides an interactive visual and a numerical evidence table from the same selection. Reuse the scoped Fabric model in the protected app. Never substitute local samples on a read failure. Label local previews explicitly.

| Demo | Report | Detail |
|---|---|---|
| 01 Executive | Regional variance waterfall | Monthly close and offsetting movements |
| 02 HR | Workforce movement bridge | FTE and cost comparison respecting suppression |
| 03 Investigator | Downtime Pareto | Pre-stop event timeline, not causal attribution |
| 04 Plant | Weekly OEE heatmap | Pace versus missing signals |
| 05 Logistics | Arrival accuracy by destination | Shipment delays and ETA revisions, including unknowns |
| 06 MTM | Commodity exposure curves | Price and currency shock matrix |
| 07 ML | Deployment accuracy trends | Drift versus measured error, distinguishing coverage from error |
| 08 Cars | Depot readiness calendar | Pickup and charging exceptions |
| 09 Building | Vacant energy by room type | Floor and room meter drill |
| 10 Hospital | Ward occupancy trends | Staffed, blocked and usable beds |
| 11 Sustainment | Stock balances by item | Delivery-delay scenarios |
| 12 Retail | Category contribution trends | Channel margin waterfall |
| 13 Palafabric | Service conflict timeline | Notice sources and corrections |
| 14 Parts | Seal stock cover | Bearing fit and purchase shortfall |
| 15 Kanban | Shift throughput comparison | Hourly shortfall and handover |

## V1 scenario map

The [development map](DEVELOPMENT-MAP.md) pairs these scenarios with their historical measure, visual and runtime. For 03-15, history is a separate synthetic fact, not a reconstruction of the short scenario. History measures are unweighted averages at the selected grain. For 04, 08 and 09, a bounded Spark job feeds the telemetry panel, never the sealed replay. Fabric IQ uses the signed-in viewer's semantic model; it is not the published Analyst or a source for telemetry.

For presenters and builders. These are the interactive slices, not claims that all backend services exist. Use the corresponding numbered experience brief for the full story. Each row describes the inputs, the visual and the action that should change the answer.

| Route | Grain and measures | Presenter action and expected result |
|---|---|---|
| 01 Executive | Unit, month, budget and actual fees and costs in EUR thousands | Drill the signed Fabric close or explicitly choose the sample waterfall. Nordic goes from 40 to 32. |
| 02 HR | Monthly approved scope, people, 1/40 FTE ticks and EUR cents | Compare Department 01 in June and July 2025. The line drops from 110.75 to 108.25 FTE at 116 people. |
| 03 Investigator | Line, observation offsets and closed stop intervals | Narrow the evidence window, select a precursor and compare 40 raw minutes with 30 distinct minutes. |
| 04 Plant | Line-hour productive seconds, rejects and heartbeat | Advance replay to 10:00. Line 03 drops out of ranking, not to zero. |
| 05 Logistics | Journey endpoints, promised and estimated hours, transfer slack | Rotate the globe, select an arc and switch forecast. Rotterdam initially has one late of two known. |
| 06 MTM | Book, tonnes, USD marks and EUR conversion | Change FX and inspect each bridge leg. Baseline cocoa closes at EUR 114. |
| 07 ML | Deployment and grade, two-bin shares and labelled outcomes | Select grade A to separate mix from within-grade drift. |
| 08 Cars | Depot-hour vehicle state, battery and pickups | Raise minimum charge to remove a 60% car; stale readings remain unknown. |
| 09 Building | Floor, room, quarter-hour kWh and occupancy state | Select a room in the cutaway. Unknown usage stays outside the vacancy denominator. |
| 10 Hospital | Ward-hour occupied, staffed and blocked beds | Change denominator and then advance the census. Incomplete coverage blocks total availability. |
| 11 Sustainment | Item-day opening, due quantities and usage | Exclude the scheduled shipment and trace linen from +2 to -5 closing units. |
| 12 Retail | Category, channel, sales, refunds and allocated costs in cents | Switch to promotion and inspect contribution after fulfilment. |
| 13 Palafabric | Service and notice version at a known time | Advance the correction desk to 10:30. Two disputed services become one. |
| 14 Parts | Request revision, equipment, stock, contract and receipt | Confirm the seal, inspect the EUR 96 proposal and switch buyer for fictional approval. |
| 15 Kanban | Shift-hour plan, actual and action history | Explain the 28-unit gap, create K-104 and hand over without changing the count. |

**Planning baseline · 2026-12-17 · gallery build and platform probes under [D22](DECISIONS.md)**

For the owner, presenters, builders and reviewers. Can a presenter demonstrate a governed answer, show how it was produced and hand it off without searching Fabric? Accept only a witnessed run of every [brief](../README.md#pick-a-demo) against its real Fabric items. [Decisions](DECISIONS.md) distinguish commitments from proposals. All details not explicitly confirmed are proposed.

## Outcomes

| ID | Observable contract |
|---|---|
| G1 Discover | Open Home, narrow by industry, use case, persona and capability, inspect a meaningful preview and launch the chosen experience. Back restores the result set, scroll and focus. A failed experience does not hide others. |
| G2 Explore | Each experience has a distinct task, theme, layout and settings. Start at its named question, change a filter, drill to evidence, inspect a measure definition and return without losing context. No write to an operational record. |
| G3 Trust | Synthetic provenance remains visible even when live. Show source time, last query time, run and freshness separately. A changed Fabric row or event must be observable through the real query path. Replay is labelled. A successful render or polling clock is not evidence of live data. |
| G4 Govern | One workspace, one dedicated folder per experience, its own governed semantic model and/or small ontology and its own Fabric data agent. Proposed: model for all, additional ontology for 03, 05, 07, 08, 09, 11 and 13. Never borrow another experience's agent. Inventory and prove bindings. |
| G5 Converse | Ask a scoped question of the named agent, check its answer against the same model slice, follow evidence and demonstrate a refusal. Prove a connected agent in Copilot Studio and a direct agent MCP client call for each experience. Also prove ontology MCP for the seven proposed ontologies. |
| G6 Connect | From Settings inspect actual identifiers, permissions needed, endpoint, client configuration, validation time and state. Copy one field or safe configuration without opening Fabric. No secrets, fake addresses or implicit access grants. |
| G7 Extend | Add a sixteenth entry in a controlled test without changing shell routes, filters or existing briefs. Incomplete or duplicate registrations cannot displace valid entries. |
| G8 Release | Fifteen distinct working routes, real sources, agents, integrations and witnessed accessible journeys. Internal increments are not customer releases. Failure of one required path blocks release. |
| G9 Guide | Open each in-app Guide without leaving the route family. Explain the business decision, how the data flows, each component and limitation, and how to demonstrate and recover. Resume the exact prior slice or explicitly reset. Guide remains usable without data or AI. |

## Boundaries and acceptance

- **Confirmed:** presenter-led demos with exploration, native Fabric, synthetic data processed in Fabric, the original twelve topics plus Palafabric and both manufacturing workflow briefs, distinct experiences and direct integration details. The executive story reflects prior interest in custom reporting over governed shared measures. The remaining narratives are proposals, not verified customer requirements. No customer, staff or contact data.
- **Proposed:** read-only exploration with in-memory session preferences, not a transactional system, alert dispatcher, production digital twin, audited filing or autonomous decision maker. No real customer onboarding, cross-tenant federation, general query console or operational AI tools. No production suitability claim for previews.
- **Identity:** a CEO, engineer or presenter is a story lens, not a permission. An authorised viewer may explore; an authorised integration reader may additionally see allowed metadata; an operator separately manages synthetic runs. Permission tests use real distinct identities, not persona switches. A presenter may lack any of these rights.
- **External demonstration:** for each entry, a permitted user follows the published agent handoff from the app, asks the brief's first question in Studio and matches a cited model answer. Separately, an approved Fabric-auth-capable MCP client uses the copied safe configuration, lists tools and asks the same question of that published agent. For physical ontologies also read the brief's named relationship through the distinct ontology service. Show denial without authority. [Architecture](ARCHITECTURE.md) defines verification and blockers.
- **In-app AI:** propose a scoped Ask panel using a supported authenticated agent call. If unsupported, show unavailable, not generated imitation. A link-only handoff would require explicit scope review. Model answers and primary exploration must remain usable when AI fails.

## Approved coverage

The user approved 01–12 and subsequently requested 13 through 15 on 2026-12-17, not the detailed scenarios. Numbers map to the [catalogue](../README.md#pick-a-demo). These industry and function labels are also the initial Home taxonomy.

| ID | Industry | Functions | Primary persona |
|---|---|---|---|
| 01 | Financial services | Finance | CFO |
| 02 | Cross-industry | HR | HR director |
| 03 | Manufacturing | Operations | Reliability engineer |
| 04 | Manufacturing | Operations | Plant manager |
| 05 | Distribution | Logistics | Logistics controller |
| 06 | Food manufacturing | Purchasing, Finance | Commodity buyer |
| 07 | Chemicals and process manufacturing | MLOps, Operations | ML platform lead |
| 08 | Mobility | Logistics, Operations | Fleet manager |
| 09 | Property | Facilities, Operations | Facilities manager |
| 10 | Healthcare | Operations | Hospital operations director |
| 11 | Defence | Logistics, Purchasing | Support coordinator |
| 12 | Retail | Commercial, Finance | Commercial director |
| 13 | Defence | Civil resilience | Tabletop coordinator |
| 14 | Manufacturing | Purchasing | Buyer |
| 15 | Manufacturing | Operations | Shift lead |

Manufacturing includes food and chemicals when browsing the parent industry. Healthcare concerns aggregate capacity only. Defence covers fictional non-combat supply support (11) and civil resilience (13). In [Palafabric](experiences/13-palafabric.md), war and hybrid disruption are exercise context only. Investigate contradictory public-service notices and review a session-only tabletop response brief. No real monitoring, operational intelligence or response, attribution, detection methods, cyber techniques, infrastructure vulnerabilities or external action. No clinical advice, personal records, weapons, targeting, investment advice, trading or remote control. Customer inspirations are internal provenance only, not screen copy. See [D13–D15 and D19–D20](DECISIONS.md).

## Scenario contract

Each [brief](../README.md#pick-a-demo) supplies catalogue labels, data, business rules, narrative and decisive checks. All inherit [data and access rules](ARCHITECTURE.md), [interaction states](DESIGN.md) and [evidence requirements](VERIFICATION.md). [Domain research](RESEARCH.md) informs realism, not customer-specific policies. Proposed sizes and distributions are seed targets for probes, not performance guarantees or observed customer figures. Example numbers are hand-calculation oracles, never display fixtures for live mode. The design differentiator is a coherent, stateful task with linked evidence and integration controls, not a claim that another BI product cannot draw a particular chart. Release requires approval of the plan and separate authority for every external step.
