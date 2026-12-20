# 03 Root Cause Investigator

**DRAFT / pending user approval · Manufacturing · Operations · Reliability engineer**

Use case: Incident investigation. Capabilities: Evidence graph, event timeline. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**What happened just before the stop?** Build a defensible investigation lead. Start with downtime, reconstruct the sequence across related assets and compare it with independent observations. Proximity is evidence to review, not proof of cause. The investigation does not control a machine or close an incident.

### Walkthrough

1. Choose a closed stop from the highest-downtime line. Pin the stop as minute zero. Scrub backwards to the first warning and inspect its source clock.
2. Expand one upstream neighbour, then select a related inspection. Compare the trace with the prior shift. Check whether the same warning also occurs without a stop.
3. Ask “Which recorded warnings preceded this stop on linked assets?” Inspect cited event IDs. Reset view to clear pins. If clocks disagree, return to the source list, show the uncertainty and retry the sealed run.

### Components

Reliability analytics owns `03 Root Cause Investigator`, **Batch + Graph**. Seed creates synthetic incident histories, signals and inspection evidence. Facts preserves timestamps and provenance. Measures computes line downtime and evidence counts. Context links Line → Asset, Asset → feeds → Asset, Incident → affects → Asset and Event → observed on → Asset. Analyst answers sequence questions. Agent MCP asks the same question; ontology MCP reads the selected asset's upstream neighbour. An incident is a time interval, an event is a point and an observation is a referenced record.

### Challenge

“What would contradict this explanation?” Pin a normal run of the same product and duration. If temperature rises in both, select the temperature hypothesis and open **Contradicts** to inspect its existing assessment. The evidence is read-only. A late inspection may describe the past but cannot change what was known at the stop.

## Data and model

**Knowledge cut.** The closed-incident queue uses the selected published review snapshot. The notebook offers **At stop** (`K` = stop UTC) and **At review** (`K` = selected snapshot knowledge time). In At stop, include only earlier observations and relationships recorded by the stop. The selected stop supplies the anchor only, not subsequent restart or outcome information. Apply [revision selection](../ARCHITECTURE.md#snapshot-and-historical-time) also to assets, edges, events, incident changes, shifts, production runs, inspections, links and assessments. Each inspection carries observed UTC and recorded UTC. Re-resolve the whole notebook, graph and Ask at the same cut; hide links to unavailable records. Show a labelled later review separately, never merge it into the original answer.

[Investigation evidence](../RESEARCH.md#03-root-cause-investigator--manufacturing--reliability-lead) motivates two-sided review. Add `ProductionRun(runKey)` with line, product, UTC bounds and nominal cycle phase; match controls on all four attributes except absolute date, using equal elapsed duration. Add `Assessment(hypothesisId, incidentId, eventId)` with supports/contradicts, recorded UTC, rationale and review state. Selecting a hypothesis partitions the notebook without changing the event count. Keep review states read-only. Test an unexplained stop and a routine temperature excursion on a normal run. A matched control is not proof of causality.

- `Asset(assetId)` holds site, line, type and active interval. `Edge(edgeId)` contains source, destination and valid interval. `Incident(incidentId)` holds primary asset, line, stop UTC, restart UTC or open, and severity. `Event(eventId)` has asset, UTC, source sequence, kind, value, unit and clock-quality flag. `Evidence(incidentId, eventId)` records explicit linkage and review state. `Shift(shiftId)` holds line and start/end UTC. `Inspection(inspectionId)` references asset, time, result and optional event.
- Seed 90 days, four lines, 80 assets, 120 incidents and about 60,000 events. Cluster some thermal warnings before stops, include routine warnings with no stops, overlapping incident tickets, an open incident, late observations and a cyclic material-return edge. No free-form customer notes.
- Closed downtime minutes = length of the union of closed intervals clipped to selected time per line, summed across lines as line-minutes. Show open intervals separately. Incident count = distinct IDs intersecting the window. Precursor count = distinct reliable events on the asset and selected valid neighbours in `[stop − lookback, stop)`. Linked evidence is a separate subset, not every precursor. Warning incidence = closed incidents with at least one qualifying warning / closed incidents with complete lookback coverage. Exclude gaps and show coverage. No eligible stop means unavailable.

## Screen and behaviour

**Investigation desk**. Preview event ticks around a stop. Wide: incident queue, centre node canvas with typed directed edges, right evidence notebook; shared timeline beneath with x = minutes relative to stop and y = asset lanes. Nodes are categorical, not sized by supposed probability. Select a timestamp to illuminate only links valid then. Expand one hop at a time with visited IDs and an approved node cap; cycles link back, never multiply rows.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F0F4F8` / `#FFFFFF` / `#1B2433` / `#284F9F` / `#934511` |
| Dark | `#101827` / `#192638` / `#EDF5FF` / `#A0C5FF` / `#FFBB74` |

Filter site → line → shift and severity. Selecting an incident locks its stop anchor; changing line clears the anchor. Timeline brushing narrows evidence, not incident statistics. Compare equal elapsed windows on the same line. Compact uses queue → timeline → linked record list, with graph optional. Arrow by lane and event, Enter pins, Escape unpins. Settings: 15/30/60 minute lookback, default 30; upstream or downstream; show uncertain events separately. Connections shows topology version and event cutoff.

Analyst also answers “Did this warning occur in the previous shift?” Cite intervals and clock quality. Refuse to assert causation, assign blame or instruct machine intervention.

## Proof and failure modes

An inspection observed at 09:50 before a 10:00 stop but recorded next day is absent At stop and in the first day's review. Select the next day's published review to see the late entry. Returning At stop must remove it from the list, relationships and answer. Inspecting Contradicts changes neither assessment nor counts.

Stops 10:00–10:20 and 10:10–10:30 on one line total 30 line-minutes, not 40. For the first stop, 09:30 qualifies at 30 minutes, 10:00 does not. Two paths to the same warning count once. An invalid edge at 09:30 must not attach it. An empty evidence list is not “no fault”; a failed graph keeps the timeline, and stale or disconnected sources disable current conclusions. Test [common states](../DESIGN.md#state-and-accessibility-contract). Risk: a persuasive graph overstating causality.
