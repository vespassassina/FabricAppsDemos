# 13 Palafabric

**DRAFT / pending user approval · Defence · Civil resilience · Tabletop coordinator**

Use case: Service notice review. Capabilities: Temporal ontology, service effects. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which reported service closures still need clarification?** In a fictional wartime civil resilience exercise, a bulletin says the library is closed. Two more notices repeat it. The library desk says it is open. Can the exercise chair brief the group without turning a repeated claim into a fact? Track what changed, separate services from their individual offers and agree what still needs discussion. Hybrid disruption is the scenario, not a conclusion about anyone's intent.

### Walkthrough

1. Open **Library morning** in **Original**. Select **Library** in Service effects. Expand **Book returns** and **Study seats**, then compare the separate **Reading room** service. Read the heading aloud: these are reported effects, not observed conditions.
2. Open **Trace notices**. Expand **Copies** on the closure bulletin and follow both back to one original. Select the separate desk notice. Read the opposite claims, their issuers and when each became available. Ask “Which services have conflicting notices at this cut?” Compare the cited originals with the drawer.
3. Choose **Corrected** without moving service time. Follow **Corrects** to the earlier wording. The closure concerned the reading room, not the library. Book returns now has agreement. Select **Reading room** to see why its own closure report still matters.
4. Open **Build brief**. Read the included evidence and caveat with a second participant. Choose **Discuss scope** or **Request clarification** as a tabletop question, then **Mark reviewed** only after checking the sources. Nothing is sent. Return to Original and confirm discard to show why the later explanation could not have been given earlier.
5. If a cut is unavailable, check the edition in Settings and retry that edition. Never substitute today's view. **Reset view** returns to the opening exercise after confirming disposal of a local brief. Guide and Back preserve the pinned context.

### Components

Civil exercise design owns `13 Palafabric`, **Batch + Graph**. Seed invents desk statements, copies and corrections. Facts keeps the versions and their arrival times. Measures counts services once and names disagreements. Context is this experience's own Fabric ontology: follow a copy to the exact statement, its issuer and the service it describes. Analyst is its own Fabric data agent. Ask, Studio and agent MCP check the same model answer. Ontology MCP reads relationships separately. The brief is a local discussion aid, not an official notice or a task assignment.

### Challenge

“Three closed, one open. Why not call it closed?” Count statements with separate origins, not pages. Even agreement on the library says nothing about every offer. A correction can narrow a report without establishing why it was wrong.

### Second exercise: displaced families

Choose **Family assistance** in Settings. A fictional wartime relief bulletin reports that registration has stopped. A radio summary and a community bulletin repeat it, while the assistance desk reports that registration is open. A separate translation desk reports a pause. The benefits advice desk has issued no update. Ask the group: “What can we responsibly say to families, and what do we still need to confirm?”

1. Pin the service time. In **Trace notices**, follow the two relays back to the same bulletin. Compare the original wording with the assistance desk's statement. The graph shows conflicting reports, not proof of deliberate disinformation.
2. Step forward one evidence edition. The bulletin issuer withdraws the registration claim. Translation is still reported closed. Expand its two offers, **Form translation** and **Interpreter appointments**. Neither registration nor benefits advice inherits that closure.
3. Open **Build brief** for translation. Review the cited notice and choose **Request clarification**. The chair's question is whether both offers are affected. Leave benefits advice explicitly unknown. Return to the original edition to replay the uncertainty.

## Data and model

[Civil emergency evidence](../RESEARCH.md#13-palafabric--defence--civil-resilience) supports rehearsing communication, not the proposed classification rules. Use no score. Seed a seven-day fictional exercise with six services, two offers each and 60 original notices across the week. Use four fictional desks for Library morning and five for Family assistance. Namespace all example IDs by exercise. Mix ordinary updates with repeated copies, overlapping disagreements, a withdrawal, silence and late corrections. Reserve both walkthrough slices below. No people, locations, surveillance, external feeds or real incident records.

- Inherit run, revision, operation, snapshot and time rules. `Service(serviceId)` has label. `Offer(offerId)` has parent service and label. `Desk(deskId)` has label. Keep dimensions fixed per run. `Notice(noticeId, revision)` is one desk's version of one statement about **one service**: desk, service, assertion (`open` or `closed`), effective interval, issued UTC, recorded UTC and short synthetic wording. Revisions after the first name the immediately preceding version and a reason. Keep issuer, service and interval fixed. A withdrawal removes the lineage from current claims; a different subject requires a separate notice.
- `Copy(copyId)` names exactly one original `(noticeId, revision)`, relaying desk and issue/record times. It reproduces that version, never another copy. No inferred matching by text. Immutable copies of superseded versions remain historical only. Require issue no later than recording, relay no earlier than original issue and successive revisions in issue and recording order. Identical retries count once. Reject broken references, conflicting same-key payloads and skipped versions; flag partial coverage and block affected conclusions and review.
- At service instant `C`, include versions and copies issued and recorded by `K`, choosing the latest known revision per lineage before removing withdrawals and testing `start ≤ C < end`. Retain earlier known versions only in provenance. A copy never contributes a claim. Per service take the set of active assertions: both = **Conflict**, closed alone = **Closure reported**, open alone = **Open reported**, neither = **Unknown**. None means no statement, not missing ingestion. **Needs clarification** counts distinct services with Conflict or Closure reported; show Unknown separately. Denominator is selected services, including silent ones. No majority, truth label or inference from related offers.
- Each selected offer displays its parent service's report state, not a separate assertion. Count distinct offers under services needing clarification as **Offers to discuss**, not confirmed losses. Service and state filters restrict the service population after classification. Selecting an offer drills only. Showing copies or hiding history never changes the counts.
- Bind a physical `13 Context` with edition-scoped keys and typed edges `Copy → repeats → NoticeVersion`, `NoticeVersion → corrects → NoticeVersion` (withdrawals use **withdraws**), `Desk → issued → NoticeVersion`, `NoticeVersion → concerns → Service`, `Service → includes → Offer`. Only known nodes and links at that edition, with current versus historical labels. `13 Measures` owns the service classification and totals, not path counts. Prove a real graph read; a rendered diagram alone fails.

## Screen and behaviour

**The correction desk.** Preview a divided service strip with labelled conflict and closure counts. Wide: two aligned columns of service rows under **Original** and **Corrected**, with one active edition, changed wording underlined and unavailable comparisons blank until explicitly requested. Expand a row into its offers. Beside it a time-ordered relationship view lays out desk, version cards, service and offers in fixed lanes. Version cards show issue and receipt times; solid labelled lines connect subjects, dashed lines return to copied versions and a hooked **Corrects** line connects revisions. Step by archived cut, never interpolate. Only show later evidence when that edition is active. Return to Original hides later nodes, counts and change markers.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F6F3E9` / `#FFFDF7` / `#202A32` / `#175447` / `#813C18` |
| Dark | `#121D20` / `#1D2B30` / `#FFF7E4` / `#87E3C1` / `#FFBB89` |

Use shared typography, spacing, focus and icons. Pair every state with text and pattern. Medium stacks effects and trace; compact defaults to a labelled before/after list and ordered relationship table (from, relation, to, version, times, status). Offer both alternatives at every size with identical selection, filters and keyboard drill. Enter follows a link, Back restores the originating row, edition changes announce the changed service summary. Settings: exercise slice, edition, show copies and list/diagram preference. Connections shows authorised folder, Seed, Facts, model, ontology, agent, edition bindings, Studio and both independently verified MCP configurations under the [shared rules](../DESIGN.md#shared-frame).

**Build brief** pins the selected service, cut, state, offers, current citations, correction trail and fixed uncertainty wording. Include both sides of any conflict. Require the presenter to inspect each current citation and choose a discussion question before marking reviewed. Example for **Discuss scope**: “Tabletop only. Reading room: closure reported by R1. Reading seats and Periodicals are in scope. Actual availability is unverified. Does this wording distinguish the room from the library?” **Request clarification** asks “Which statement still needs clarification from the exercise chair?” Unknown, partial, stale, denied or unavailable evidence cannot be marked reviewed. Recheck eligibility on every change; never carry review to another cut or slice. Confirm before discarding on scope change or reset, cancel keeps the prior view. Purge on lost authority or session end. No free text, persistence, sharing, dispatch or action integration.

`13 Analyst` also answers “Which offers belong to services needing clarification?” Cite IDs, service time and the active knowledge cut, and the reported-only limitation. Compare editions only when explicitly requested from Corrected. Verify `B2 → corrects → B1` via ontology MCP only at the corrected cut of Library morning. Refuse attribution, intent, surveillance, operational or military advice and requests to contact anyone. No external action from this exercise.

## Proof and failure modes

Opening slice: 2026-12-15, all times +01:00, `C` 09:00, Original `K` 09:05, Corrected `K` 09:30. Exercise selects Library (Book returns, Study seats), Reading room (Reading seats, Periodicals) and Advice desk (Forms, Appointments). **Reading room** in the walkthrough is a separate service, not an offer. All claims cover [08:30, 10:00). Each row below is issued and recorded at the indicated time except B2.

| ID | Time | Evidence |
|---|---|---|
| B1 | 08:32 | Bulletin desk, notice B revision 1: Library closed |
| X, Y | 08:36, 08:38 | Two relays of B1 by two other desks |
| L1 | 08:42 | Library desk: Library open |
| R1 | 08:46 | Bulletin desk: Reading room closed |
| B2 | 08:55 | Bulletin desk, B revision 2: Library open, earlier wording confused it with Reading room. Recorded only at 09:20. |

Original: Library has two originals in conflict, not four votes. Reading room has one closure report. Advice desk is Unknown. **2 of 3** services need clarification, **4** offers to discuss. Corrected: B2 replaces B1, both library statements now say open. Only Reading room remains, **1 of 3**, **2** offers. Advice desk is still Unknown. At 09:19 B2 is not known; at 09:20 it is. At 10:00 with no new notices and complete coverage all three are Unknown, not open.

Counterexample: add 20 distinct relays of B1 after the correction. Neither edition's totals change. Withdraw L1 instead of correcting B in a separate run: Library becomes Closure reported, not proven closed. Verify the same results via list, model and agent, a denied graph read, blocked review with a missing citation, cancelled reset, no outgoing brief and [shared failure states](../DESIGN.md#state-and-accessibility-contract).

For **Family assistance**, use the other three services on 2026-12-16 with the same local times, interval and offset. Map B1, X, Y and L1 to Registration (Initial registration, Record updates), R1 to Translation, and silence to Benefits advice (Eligibility questions, Application help). Replace B2 with a withdrawal issued at 09:10 and recorded at 09:20. The corrected graph must show **withdraws**, not **corrects**. Registration changes from Conflict to Open reported on one remaining statement, not two agreeing statements. Translation alone needs clarification. An agent answer claiming deliberate deception or confirmed availability fails the exercise.
