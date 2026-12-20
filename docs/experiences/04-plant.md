# 04 Plant Live

**DRAFT / pending user approval · Manufacturing · Operations · Plant manager**

Use case: Shift monitoring. Capabilities: Event streaming, synchronised traces. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which line needs attention now?** Separate a genuine production slowdown from a missing signal. Compare good output with scheduled pace, inspect a shift interruption and decide which line merits an operations discussion. Alerts are observations, not control commands.

### Walkthrough

1. Confirm Synthetic and Live independently. Read the latest device times and the last confirmed total. Select the lagging line in the shift ribbon.
2. Pause the viewport, not the producer. Align a pace dip with a stop and inspect a quality rejection. Select the interruption and open **Maintenance**. Is a review already open, completed or not recorded? Check with the maintenance coordinator before requesting another review. Compare the raw trace with the sealed interval before quoting a figure.
3. Ask “Which line is furthest below scheduled good output in the confirmed shift?” Resume at latest. Reset view clears the cursor. On disconnect, show the last watermark, reconnect and wait for an advancing source before calling it live.

### Components

Plant analytics owns `04 Plant Live`, **Stream**, model relationships only. Emitter generates incremental production counts and machine states. Feed delivers them to Events. Saved queries `LinePulse` and `StateWindow` accept run, line, UTC bounds and pinned source offset. Facts stores validated intervals, shift schedules and maintenance status history. Measures joins Site → Line → Shift, Line → Interval and Interruption → Maintenance review. Analyst, Studio and agent MCP explain sealed output, never a provisional point. A sealed interval has passed the lateness check; a stale signal is not a stopped line.

### Challenge

“Did output fall because the line stopped, ran slowly or rejected units?” Open Losses and inspect planned time, actual running time and first-pass output together. A scheduled break is outside production intent; a changeover inside planned production is lost time. A silent device answers none of these questions.

## Data and model

[OEE evidence](../RESEARCH.md#04-plant-live--manufacturing--shift-supervisor) informs a secondary Losses drawer, not a universal standard. Add product and effective ideal seconds per unit to each plan segment. Use first-pass counts and incremental pulses instead of cumulative counters. Running seconds = planned seconds less the union of in-plan stop intervals. Availability = running/planned seconds, performance = summed ideal seconds for all units / running seconds. Flag performance over 100% for review, do not cap it. Overall equipment effectiveness (OEE) = sum across products of first-pass good units × applicable ideal seconds/unit / total planned seconds. Exclude break pulses from scheduled-performance metrics and disclose unexpected break production. Display a time-loss stack in seconds beside yield. Test 3,600 planned seconds, 3,000 running, 450 total and 420 good at 6 seconds/unit: OEE 70%, performance 90%. A known complete stop gives zero OEE but undefined performance.

- `Line(lineId)` has site, product class and rated units/min. `Shift(shiftId)` holds line and scheduled UTC bounds. `PlanSegment(shiftId, startUtc)` holds product, exclusive end, target good units/min, ideal seconds/unit and planned-break flag. `Pulse(deviceId, sequence)` contains line, start/end UTC, ingestion UTC, good and rejected incremental counts, state and temperature °C. One authoritative counter per line; no overlapping intervals. `Exception(exceptionId)` records line, category, start/end and evidence device plus sequence.
- `MaintenanceStatus(reviewId, effectiveUtc)` references the interruption by exception ID and holds open, completed or cancelled status. Facts stores history; Measures resolves the last effective status per review by event cutoff, as known at the [pinned revision](../ARCHITECTURE.md#snapshot-and-historical-time). The read-only Maintenance drawer lists linked review IDs and status times, not a line-wide inferred cause. No matching record means “No linked review recorded” only with complete coverage. Missing feed means “Unknown”. No ticket creation or equipment intervention. Never join review rows into production sums.
- Seed three shifts per day, six lines, seven historical days plus proposed ten-second pulses. Include normal pace variation, product changeover, reduced yield, a stopped line emitting zeros, a disconnected device, repeated delivery and out-of-order recovery. Generate replay and live separately. Verify event volume and lateness budget before adopting cadence.
- Confirmed good = sum of good increments within complete shift segments to the sealed cutoff. Align segments to interval boundaries. Scheduled quantity = sum of eligible elapsed segment minutes × target rate excluding planned breaks. Attainment = confirmed good / scheduled quantity; gap = good minus scheduled. Yield = good / (good + rejected). No production makes yield unavailable; a valid stop with planned production yields zero attainment. Missing intervals block ranking, show received / expected coverage. Current status uses newest valid event, not arrival order.

## Screen and behaviour

**Shift wall**. Preview one line's state ribbon and last event. Wide: six horizontal lanes with line, labelled state spans, pace sparkline and gap figure. Below the selected lane, align good units/min and temperature °C on two panels with the same UTC-derived time axis. A vertical cursor reveals event sequence and confirmed cutoff. No blinking alerts. Compact gives one lane card per line, followed by a selected-line trace table.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#EDF5F3` / `#FFFFFF` / `#112E2B` / `#006052` / `#824009` |
| Dark | `#091D20` / `#112B2C` / `#E8FFFA` / `#61F2C4` / `#FFCA7F` |

Site and shift restrict lanes; product applies to matching segments. Selection reveals exceptions without filtering other lines. Historical shift suspends follow mode. Left/right steps intervals, up/down changes lane, Pause freezes refresh presentation and reports unseen observations. Settings: 15/60 minute trace, follow latest, quiet announcements. Connections shows event database, saved query names, identity mode and model watermark. Analyst also answers “What was yield before the break?” Decline live predictions, control actions and unsealed comparisons.

## Proof and failure modes

Seed two stops on one line and two reviews linked only to the first. A completed review for that stop is not evidence of coverage for the second. A later status change leaves the paused drawer unchanged. Pause a sealed snapshot showing 90 good units. A conflicting repeat of the same pulse revision is quarantined. An authorised next pulse revision adding two good units publishes a new snapshot at the same cutoff. Still read 90 while paused, 92 after Resume latest; discard a late answer of 90 and retain the original 90 in historical playback.

Ten scheduled minutes at 10 good units/min, 90 good and 10 rejected give target 100, gap −10, attainment and yield 90%. Duplicate pulse changes neither. Losing one pulse makes coverage incomplete, not 90% certainty. A corrected older pulse must not replace the latest state. Demonstrate an actual new Fabric event, pause/resume, delayed model and [shared recovery](../DESIGN.md#state-and-accessibility-contract). Empty schedule differs from failed feed. Risk: application-identity visibility and confusing stale with idle.
