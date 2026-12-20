# 05 Global Logistics

**DRAFT / pending user approval · Distribution · Logistics · Logistics controller**

Use case: Shipment exceptions. Capabilities: Spinning globe, route replay. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which shipments will arrive late?** Start with a rotating view of active corridors, stop on a delayed route and distinguish an overdue delivered order from an estimated delay. Inspect the missed transfer before calling the distribution team. The globe shows network relationships, not exact vessel tracks.

### Walkthrough

1. Let the globe turn, then pause and choose a destination from the route table. The same corridor lights up on the globe and flat map.
2. Select a high-delay shipment. Step through departure, transfer and arrival milestones. Compare its latest estimate with the original promise and check when the estimate was issued.
3. Ask “Which active shipments on this corridor are forecast late at the selected cutoff?” Inspect the cited shipment. Reset view clears the corridor. If rendering fails, use Map or Table; if estimates are missing, open Unknown instead of claiming on-time delivery.

### Components

Distribution analytics owns `05 Global Logistics`, **Batch + Graph**. Seed builds itineraries and successive event snapshots. Facts keeps the original promise and estimate history. Measures calculates shipment-level delay once. Context links Shipment → Leg → origin/destination Hub and Leg → Milestone. Analyst answers as-of questions over Measures. Agent MCP retrieves delayed IDs; ontology MCP reads the transfer hub of a selected leg. ETA means estimated arrival, not a confirmed arrival.

### Challenge

“Does a late berth mean a late delivery?” Follow the transfer to its onward cut-off. One shipment may have enough buffer while another misses the connection. Keep the destination estimate separate from the incoming leg's estimate.

## Data and model

[Port-call evidence](../RESEARCH.md#05-global-logistics--distribution--transport-coordinator) supports distinct estimates, plans and actuals. Add `Connection(shipmentId, ordinal, issuedUtc, revision)` with incoming ETA, outbound cutoff, transfer minutes and call ID. Show the last revision known by the selected instant in the itinerary rail with both local hub offset and Central European display. Slack in minutes = outbound cutoff less incoming ETA less required transfer minutes. A 40-minute interval with 60 minutes required gives −20 minutes slack, not a fabricated 20-minute delivery delay. Missing estimates mean unknown. The initial demo uses one itinerary per shipment, no split cargo.

- `Hub(hubId)` holds synthetic label, country, latitude, longitude and time-zone code. `Shipment(shipmentId)` has original origin/destination, dispatch UTC, promised UTC, mass kg and optional cancellation UTC. `Leg(shipmentId, ordinal)` holds from/to hubs, mode and planned UTC bounds. `Milestone(eventId)` contains shipment, leg, type, observed UTC and recorded UTC. `Estimate(shipmentId, issuedUtc, revision)` holds final ETA UTC and source status.
- Generate 90 days, 30 hubs, 4,000 shipments with one to four legs, hub concentration and weekly seasonality. Seed a missed connection, split time zones, antimeridian crossing, outdated ETA and cancelled shipment. Keep hub geometry synthetic and plausible, never attach tracking IDs. Propose hourly snapshot progression, not continuous GPS.
- At cutoff include records known then. Active = dispatched, not cancelled and no known final arrival. Use latest qualified estimate issued by cutoff; a missed expected update is unknown. Forecast delay hours = max(0, ETA − original promise) in elapsed hours. Late share = distinct late active shipments / active shipments with valid estimate. Show unknown count and coverage separately. Delivered on-time share uses actual arrival ≤ promise among delivered shipments only. Each corridor uses original endpoints; a leg or transfer filter includes each matching shipment once.

## Screen and behaviour

**Atlas**. Preview a static arc from the busiest corridor. Wide: globe or flat map at left, ranked corridor list at right and expandable itinerary rail below. Arc width = distinct shipment count, pattern = risk class with labelled counts. Draw geodesic schematic arcs, split map paths at the date line, label coordinates as illustrative. Rail x = elapsed hours from dispatch, y = successive legs, with promise marker. Zoom never changes totals.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#EFF5FC` / `#FFFFFF` / `#102D4D` / `#0058A0` / `#913F1E` |
| Dark | `#081629` / `#102642` / `#EEF7FF` / `#77D7FF` / `#FFA985` |

Default globe actually rotates at the shared orbit token when visible and motion permitted. Persistent Play/Pause; stop on focus, selection, drag or tab hiding. Resume only explicitly. Reduced motion starts static and suppresses automatic camera flights. Arrow keys rotate incrementally, buttons zoom and reset orientation. Table supports all actions without graphics. Compact defaults to ranked list with optional globe/map. Use approved geometry only; provider and rendering library are [pending](../LICENSING.md).

Cutoff, origin, destination, mode and status intersect. Corridor narrows the shipment list; selecting a shipment highlights all its legs without changing group totals. Settings: starting view, motion, display hours or days. Connections shows snapshot and geography versions. Analyst also answers “Where was its last recorded transfer?” Decline exact current location, invented ETAs or rerouting commands.

## Proof and failure modes

Show **Signed ETA variance** (ETA minus promise) alongside **Delay** on the itinerary and table. Three active shipments with signed variances +6 h, −2 h and unknown have delays 6 h, 0 h and unknown. That gives one late out of two known, 50%, coverage 2/3. A two-leg late shipment counts once. A revised ETA issued tomorrow cannot alter today's view. Test real rotation, pause, no-motion, date-line arc, graphics failure, table parity and [shared states](../DESIGN.md#state-and-accessibility-contract). A stale snapshot cannot read “current location”. Risk: animation obscuring exceptions.
