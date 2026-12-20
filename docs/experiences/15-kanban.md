# 15 Manufacturing Kanban

Manufacturing / Operations / Shift lead. Based on the supplied Manufacturing Kanban v1.0 brief, 2026-12-17, pp. 1–4. [Home](../../README.md#pick-a-demo)

## Guide

**Who will follow up on the 28 missing units?** Run the four-minute Late trays exercise at fictional North Works, finishing Line 04. The fixed clock uses Europe/Brussels on 2026-12-17. The presenter advances it deliberately.

1. At 13:10, the 13:05 feed shows 100, 102, 98, 72, 100, 101 and 99 completed units by hour from 06:00. Against 100 per hour the total is 672 of 700, gap -28 and attainment 96.0%. The eighth hour is still in progress.
2. Select 09:00. Choose Material wait, 15 minutes, and record that trays arrived late. Create K-104. New rises to two and open work to three. A duration alone does not explain every lost unit.
3. Shift A assigns K-104 to Logistics for 14:15 to confirm trays for the next run. Assign Q-17 to Quality to review the edge sample by 14:30. P-12 already needs a label stock check by 13:45. S-08 is closed.
4. Advance to 14:00. Add 104 final units to reach 776 of 800, gap -24 and 97.0%. Review overdue P-12 first and send all three open actions. Shift B accepts once.
5. Logistics confirms delivery and requests verification. Shift B verifies the next run was supplied. Return to the original hour: 72 is unchanged, the handover still has three IDs, and two actions remain open. Ask Analyst which action was already overdue.

## Connected contract and release tests

`15 Manufacturing Kanban` owns Seed, Facts, Measures and Analyst. Lakehouse HourFact key: site, line, shift date and UTC hour start within run. Select the highest known revision and expose plan, good, final and as-of time. Count completed hours only. Flag a shortfall of at least 10%. Missing is not zero: show the hour and suppress the ratio. Zero plan is not scheduled. Round the ratio of totals once.

Target React, TypeScript and Rayfin with Fabric SSO. App SQL owns versioned Action with source values, category, reason, optional 0–60 minutes, note, team, due time and next step. Handover freezes totals, IDs and versions at send. Event records actor, time, transitions and notes. Server functions validate run, plant, caller, role, command ID and expected version; commit event and state together. Only the assigned team may request verification with a result. Lead closure needs evidence; return needs a reason. Other requires a note.

Verify double tap creates one action, conflicting saves retain drafts, category filters never change totals, and missing owners or next steps prevent send. More than 15 minutes without a feed is stale. Block incomplete or stale final handovers. Sending never closes work. Test once-only acceptance, reload, fresh isolated reset and keyboard focus. No machine commands, personnel data or formal incident reporting. Session rehearsal does not prove multi-user storage or authorisation.
