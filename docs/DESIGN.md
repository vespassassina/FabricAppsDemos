# Home and shared interaction design

## Industry pages | D37

Use short domain names between Explore and Guide. Give the active link an underline and `aria-current`. Wrap navigation on narrow screens. Keep the experience palette and shared typography, spacing and focus tokens. Use a compact heading in place of the large cover on report pages. Lead with a question and a measured finding in business units, then the industry visual, then the supporting figures. Place source and period next to the finding.

Make the first control a keyboard-operable change of period, comparison, selection or scenario that updates both the visual and the evidence table. Preserve focus. Use labels, shapes and signed amounts, not colour alone. Provide a text equivalent for charts and keep wide tables inside their own scroll regions. Distinguish scenarios from recorded values. Show unknowns rather than zeros. Never claim a live feed from history.

**DRAFT / pending user approval · 2026-12-17 · proposed design system**

For presenters, visitors and implementers. Can a visitor recognise a useful question, launch it and explain a number without navigating a portal? Verify with [real flows](VERIFICATION.md) in both themes. The [briefs](../README.md#pick-a-demo) define each experience's composition, not fifteen skins on one dashboard.

## Home: a working index

```text
Fabric App Demos                                  Synthetic data   Appearance
What would you like to explore?                   Search experiences
Industry   Function   Use case   Persona   Capability       15 results   Clear
┌ 01 Executive Briefing ──────────────────┐ ┌ 02 HR Reporting ┐ ┌ 03 RCA ───────┐
│ signed bridge preview and question      │ │ movement ribbon │ │ event trail   │
│ Finance · CFO · …   Updated …   Open    │ │ tags and status │ │ tags/status   │
└─────────────────────────────────────────┘ └─────────────────┘ └───────────────┘
│ 04 Plant Live       │ 05 Global Logistics (wide)        │ 06 Purchasing …    │
│ 07 ML Fleet         │ 08 Cars      │ 09 Building Digital Twin (wide)         │
│ 10 Hospital         │ 11 Sustainment │ 12 Retail        │ 13 Palafabric       │
│ 14 Spare Parts      │ 15 Kanban      │                   │                     │
```

Use four equal tracks at wide, two at medium and one at compact. Full catalogue features 01, 05 and 09 across two wide tracks; remaining cards use one. Fifteen cards fill five wide rows, eight medium rows or fifteen compact rows. Final row aligns left. Medium and filtered results use equal single-track cards, no holes or reordered DOM. Allow vertical scrolling, wrapping titles and variable height. Preserve catalogue order. Each card shows the full title, question from the index, experience-specific preview, industry, function, use case, persona, capability chips, source state and explicit **Open** link. A separate **Guide** link opens its guide. No nested click targets or autoplay. Cards use their own token sets against neutral gutters.

## Manufacturing rehearsals

Use explicit fixed examples from the supplied 2026-12-17 briefs, not a substitute for Fabric data. Show Demo roles, scripted actions and reset separately from work. No real submissions. In 14, place the request beside the evidence (40:60), with a visible summary, numbered revision and separate buyer actions. Stack below 900 px. Light ink/action/warning: `#102C3D`, `#2D519B`, `#90360E`; dark uses high-contrast pale blue and amber. In 15, prioritise the eight hours, signed gap and four text-labelled lanes. Use 48 px targets, 18 px labels, 40 px totals and 8 px rhythm. Below 900 px use two rows of hours and selectable lanes. Light ink/action/warning: `#102C3D`, `#0B685E`, `#9C351D`; dark uses mint and peach. Use a 420 px drawer or full tablet width. Preserve drafts and focus. Production counts never become editable.

## Illustrated visual language

2026-12-18: use a GTA VI-inspired editorial style across the gallery, apps, dashboards and reports. Create original scenes, not game assets. Use a cinematic crop, bold ink contours, warm and cool rim light, angular framing, a numbered corner tab and heavy, tightly spaced display titles. Keep the centre readable in a narrow crop. Use the same scene from Home through the route masthead. Keep the Guide's diagram in Under the surface. The artwork is decorative, never a data source. Preserve the compact cards, industry, persona, Tags, Open and Guide actions and existing hit targets.

Use each brief's own light and dark tokens. Pair action and comparison colours in a diagonal cut at the masthead edge, not a universal pink and cyan skin. Choose compositions by subject:

| Experience | Visual signature | Dashboard or report composition |
|---|---|---|
| 01 Executive | Gold skyline, navy suit-line shadows | Ledger folio and signed bridge |
| 02 HR | Warm portraits, plum and teal | Opening and closing stacks with direction-labelled ribbons |
| 03 RCA | Steel blue macro, inspection light | Aligned evidence lanes and linked paths |
| 04 Plant | Welding flare, dark teal machinery | Line wall with a separate confirmed shift strip |
| 05 Logistics | Ocean blue, sunset cranes | Globe and shipment register |
| 06 MTM | Cocoa brown, green canopy | Valuation book with dated fixing tabs |
| 07 ML | Violet server corridor, cool reflections | Deployment matrix and matched histograms |
| 08 Cars | Turquoise fleet, lime and blue accents | Depot board and charge traces |
| 09 Twin | Amber glass against cyan wireframe | Exploded floors and occupancy timeline |
| 10 Hospital | Daylight blue and mint | Quiet census grid and denominator bridge |
| 11 Sustainment | Olive freight and ochre dust | Supply ladder and separate scenario column |
| 12 Retail | Coral shopfront, petrol accents | Category grid and itemised receipt |
| 13 Palafabric | Sunlit paper, green and terracotta | Notice trail and fixed-time comparison |
| 14 Parts | Cobalt steel and amber shelves | Request beside the evidence file |
| 15 Kanban | Furnace orange, deep teal line | Hour strip above the action lanes |

Use the full scene on report covers, a slim crop on working dashboards and just the title and accent rule on dense subsequent pages. Keep plot areas, tables and forms flat. Never put text or data over artwork. Preserve accurate axes, tabular figures, explicit units, source time, status text and accessible focus. Do not use decorative colour as an alert or add a fake HUD. Keep print understandable without backgrounds.

Connected previews are bounded, permission-checked summaries of the chart named in each brief. Request visible cards first, isolate failures, and provide a short equivalent text value. No static fake numbers, third-party imagery or fifteen mounted dashboards. A missing preview leaves title, question and permitted navigation. Never imply a healthy agent from a healthy preview.

Search ignores case and leading/trailing spaces; all whitespace-separated terms must match title, question or labels as substrings. Within a facet combine choices by OR, across facets and search by AND. Use [approved coverage](SPEC.md#approved-coverage) and the briefs' use-case and capability labels. Selecting Manufacturing includes the two specialised children. Chips filter rather than launch. Show applied choices, removable chips and count in a polite live region. Clear restores catalogue order. Zero results offers **Clear filters**, not a connectivity retry. Back restores text, filters, position and focused link; if removed, focus results heading. No unauthorised entries or counts.

## Shared frame

```text
Home / Experience title    Explore | Guide       Synthetic · Source state · As of
Active slice and drill breadcrumb                 Reset view   Ask   Settings
Task-specific workspace                          [one optional side sheet]
Source / definition / coverage                       Last checked   Refresh
```

In compact view group actions in a labelled menu, retain Guide, provenance and Back. Each route owns its slice, drill path, visual selection and preferences in memory for that session. Deep links resolve only registered slugs and safe view names. Never encode question text, identifiers requiring access or records in a URL. Default to the latest **complete** period or sealed stream window unless specified. Never advance a historical selection on refresh. If a selection disappears, explain and offer reset. Filter changes clear invalid descendants and any answer for the old context. Back removes one drill before leaving. Reset restores default filters, clock mode and selection, not theme, source or shared data.

**Snapshot controls.** Follow latest advances all confirmed panels together to the next published revision in the same run; show a correction notice even at an unchanged event cutoff. Pause, historical selection and evidence drill pin the [snapshot and trace offset](ARCHITECTURE.md#snapshot-and-historical-time). Show pending updates without replacing pinned evidence. Back restores the originating mode. Resume latest resolves a new complete tuple, drops old cursors and answers and refreshes atomically. Reconnect rechecks authority, preserves a pinned view or resumes the previous following mode. An expired snapshot requires an explicit reload, not silent substitution. Show both event and knowledge times in the evidence drawer.

**Ask** suggests both questions from the brief, shows the exact period and active scope, and sends only on explicit action. No automatic external transfer on opening. Label generated text, cite the measure and evidence keys, provide a route back to the matching slice. Capture the snapshot, filters and typed scenario parameters when sending. Invalidate pending and visible answers on any context change, including a new snapshot revision at the same cutoff. Offer Pause for a stable stream question. On timeout, unsupported query or missing authority give a reason and next step, never manufacture an answer. Only validated model parameters supported end to end can be answered. Otherwise decline and offer an explicit return to the baseline, never substitute it automatically.

**Settings** has View and Connections. View contains the brief's controls, light/dark/system and reduced motion. Connections renders [registry fields](ARCHITECTURE.md#registry-and-integration-proof) grouped as workspace and items, data agent MCP, Studio and optional ontology MCP. Show identity mode, required rights, client compatibility, last verified instant and channel-specific status. Authorised readers can copy each verified value, copy safe configuration or export a secret-free client file after explicit action, and open the approved Studio destination. If clipboard access fails, show selectable authorised text, never a false success. Disabled on unavailable or unverified bindings. Denied readers see no sensitive fields. **Not applicable** only for intentionally absent ontology. No editable URLs, credential fields or portal hunt.

## Guide content contract

Guide is a separate, keyboard-reachable page for each entry, not a popover or generated response. It ships with the app, usable when a source fails. Compose each page from its brief's **Guide** text, task-specific **Walkthrough**, **Components** inventory, measure definitions, agent examples, limitations and recovery instructions. Use the headings **Decision**, **Try it**, **Under the surface**, **Ask and connect**, **Terms and limits**. Link each component to its authorised details in Settings; do not hardcode IDs. Show run, seed version, source cutoff and definition version when available. Mark absent metadata unavailable. Include these shared explanations, specialised with that entry's actual item names:

- “Seed creates repeatable synthetic records. Facts stores the rows. Measures defines the totals and filters. Select a number to see its definition and source.” Stream entries add: “Emitter produces events, Feed carries them and Events serves short windows. Confirmed totals can trail the newest point.”
- “Analyst answers questions about this experience. Studio connects the published agent. Agent MCP lets a compatible signed-in client ask it directly. Copying the address does not grant access.” Graph entries add: “Context relates these objects. Ontology MCP explores links, not the agent's answers.” Other entries explain that relationships are in Measures.
- “Return to Explore keeps your place. Start walkthrough resets this view only. If data stops, check the last source time, retry and ask the operator to check the run. Do not present old results as current.” Confirm before discarding an active local scenario. A presenter can step through named cues without automatically sending a question.

Include each brief's **Challenge** as a presenter cue to test an alternative explanation. Guide anchors restore the originating control. Do not publish internal customer inspiration, research notes, test fixtures, unresolved design proposals or private evidence in Guide. Its acceptance test is a second presenter completing the brief unaided, then recovering a failed source and resuming the original selection.

## State and accessibility contract

| State | Behaviour |
|---|---|
| Loading | Reserve chart geometry, mark busy, announce once. No placeholder values. Indicate that an earlier slice is being replaced. |
| Empty | Name the active period and limiting filter. Offer removal or reset. Distinguish a valid zero from no observations. |
| Error | Isolate failed component, name the failed operation and safe reason, show Retry and correlation reference. Never replace a failure with sample data. |
| Disconnected | Stop live animation and polling on explicit disconnect. Show last authorised same-slice result only within retention, flagged with time. Offer Reconnect. Purge on denial or sign-out. |
| Stale / unknown | Show watermark and missed expectation or unknown policy. Disable current-state conclusions. Refresh rechecks source, not just browser time. |
| Current / replay | Synthetic badge always present. Use **Live** only when actual ingestion and query health meet stream policy. Otherwise show **Snapshot**, **Replaying**, **Delayed**, **Unavailable** or **Checking** as appropriate. |

Keyboard order follows reading order. Provide skip link, named landmarks and visible focus. Enter activates links, Space toggles controls, arrows move within composite controls, Escape closes a sheet and returns focus. No hover-, drag-, map- or colour-only actions. Pair each chart with a sortable accessible table and text summary using identical filters, units, ordering and totals. Use labels, line styles and patterns for series. Keep axes and legends readable at 200% zoom; confine horizontal scrolling to labelled tables. Announce changed summaries, not every sensor point. Respect OS reduced motion as a ceiling and allow a stricter session setting. No required animation, flashing or forced focus on refresh.

## Token dictionary

Token values below and brief palette tables are the only permitted literal design values. Resolve by semantic role in implementation. Use system UI fonts (`Segoe UI`, then system sans-serif); tabular numerals for metrics and system monospace for IDs. One proposed icon family: Fluent UI System Icons with text labels and accessible names, subject to [approval](LICENSING.md).

| Role | Tokens |
|---|---|
| Type, size/line in CSS px | caption 12/16, label 14/20, body 16/24, section 20/28, title 28/36, figure 36/44; regular 400, emphasis 600, display 700 |
| Space and radius in CSS px | space none 0, xs 4, sm 8, md 12, lg 16, xl 24, xxl 32, hero 48; radius none 0, tight 4, card 12, pill 999 |
| Layout | compact below 720 CSS px, medium 720 to 1199, wide from 1200; page maximum 1600, control target 44, focus ring 3 with gap 2, sheet 400, preview height 144 CSS px |
| Motion | quiet 0, quick 120, settle 220 ms; globe orbit 90 s per turn; no motion when reduced |
| Default rhythm | page padding xl (compact lg), gap lg, card padding lg, field gap sm, card radius card; dense evidence tables use sm padding and tight radius |

| Semantic colour | Light | Dark |
|---|---|---|
| canvas / surface | `#F2F5F8` / `#FFFFFF` | `#101720` / `#192431` |
| ink / secondary text | `#142238` / `#42536A` | `#F3F7FC` / `#B7C7DA` |
| action / comparison | `#005A70` / `#784188` | `#68DFEE` / `#E6ACFA` |
| focus / strong border | `#174FC2` / `#65768A` | `#FFDA69` / `#94A9BD` |
| positive / caution / critical | `#11623D` / `#824500` / `#A01D37` | `#79E4AA` / `#FFD27A` / `#FFA1B5` |

Every brief overrides **canvas, surface, ink, action, comparison** in that order. Inherit remaining tokens. Action and comparison are chart strokes and labelled foregrounds on surfaces, not text on each other. Use surface-coloured text on action fills only after checking. Proposed target WCAG 2.2 AA: verify normal text at least 4.5:1, large text and essential graphical controls 3:1, including focus, hover, charts and both themes. No contrast or usability result asserted.
