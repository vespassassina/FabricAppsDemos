# Home and shared interaction design

## D102 | v1.15.1 Connected `01`, `Ask Fabric IQ` and Rehearsal Disclosure Polish on Folio Sheets

Approved 2026-12-31 ([D102](DECISIONS.md), `f64_state=resume_active`, `next_scope=polish_connected_iq_chrome`, branch `feat/d102-folio-connected-chrome`, target `v1.15.1`). On hosted and `--finance --lakes` builds, folio sheets render connected surfaces (`Ask Fabric IQ` `details.history-panel`, `01` `Analyst & MCP Rehearsal` `details.ap-disclosure`, Connected `01` `div.rehearsal.fb`, folio `15` `.rehearsal`, `signInButton`, and `.data-source-row`). Prior to `D102`, `gallery.css` and `rehearsal.css` painted `1px` rounded boxes on `details.history-panel` and `details.ap-disclosure`, indented their inner padding off the shared sheet margin, and filled Connected `01` pressed ledger rows (`.rehearsal [aria-pressed="true"]`) solid blue with white text. `D102` brings every connected and rehearsal disclosure on `main[data-report-surface="folio"]` onto the `D101` white briefing sheet while keeping all `11` spatial 3D twins untouched. Readers: `coder`, `tester`, `reviewer` and `qa`.

### D102.1 Shared margin, lower-appendix `Ask Fabric IQ` placement and unboxed hairline disclosures

- **Shared inner margin.** On `:root main[data-report-surface="folio"]`, `.history-panel`, `.explore-playground-host`, `details.ap-disclosure`, `.ap-root`, and `.rehearsal` compute `padding-inline: 0`, `margin-inline: 0`, `max-width: none`, `background: transparent`, `border: 0`, `border-radius: 0`, and `box-shadow: none`, aligning flush (`<= 2px`) with the masthead `h1`, KPIs, and Exhibits.
- **Appendix placement on folio `/explore`.** In `src/app.mjs`, `const toolsInAppendix = isFolioSurface && rawView !== 'ask'` appends `tools` (`Ask Fabric IQ`) below `panel` on Connected `01` and below `addScenario()` on folio `/explore` routes (`02, 06, 07, 10, 11, 12, 13, 15, 19, 21`) so KPIs and Exhibit 1 stay above the `620px`/`600px` fold on connected builds. Navigating directly to `#/<slug>/ask` (`rawView === 'ask'`) or any spatial `/explore` twin (`03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22`, including streaming telemetry) keeps `tools` at the top above the stage.
- **Hairline disclosures.** On folio sheets, `details.history-panel`, `.period-detail`, and `details.ap-disclosure` render with `border: 0`, `border-block-start: 1px solid var(--border-subtle)`, `border-radius: 0`, and `background: transparent`. Closed disclosures (`:not([open]) > :not(summary)`) compute `display: none`. Summaries use quiet `var(--secondary)` sans type (`min-height: var(--target)`) with a subtle `▸`/`▾` marker.

### D102.2 Connected `01` `.fb`, `Analyst & MCP Rehearsal` and folio `15` `.rehearsal` overrides

- **Cascade resolution without `!important`.** `src/index.html` loads `rehearsal.css` before `industry.css`. Scoping `:root main[data-report-surface="folio"]` rules in `src/industry.css` outranks `.rehearsal :is(.rh-primary, [aria-pressed="true"])` cleanly:
  - `.fb .fb-row[aria-pressed="true"]`: `background: color-mix(in srgb, var(--ink) 4.5%, var(--surface))`, `color: var(--ink)`, `border-color: var(--border-subtle)` (never solid `var(--action)` with inverted white text).
  - `.fb .fb-chip`, `.ap-mode-btn`, `.ap-prompt-chip`, `.rehearsal button:not(.rh-primary)`: square `border-radius: 0`, `background: transparent`; active `.fb-chip[aria-pressed="true"]` and `.ap-mode-btn[aria-selected="true"]` draw `box-shadow: inset 0 -2px 0 var(--ink)`.
  - Primary commit / query / auth actions on folio sheets (`.iq-ask-btn`, `.ap-send`, `.rehearsal .rh-primary`, `.fabric-signin-btn`): crisp `border-radius: 0`, `background: var(--ink)`, `color: var(--surface)`, `min-height: var(--target)`; secondary cancel / retry actions (`.iq-cancel-btn`, `.data-source-row button`) render as quiet text links (`color: var(--action)`, `background: transparent`, `border: 0`).
  - Open `.ap-transcript`, `.ap-card`, `.ap-tool-trace`, `.rehearsal .rh-grid > *`, `.rehearsal .rh-note`, and `.rehearsal .rh-queue` use top hairlines and booktabs rules instead of nested bordered cards.

### D102.3 Non-breaking semantic hooks and cache ledger

- `src/connected.mjs`: `details.history-panel.iq-disclosure`, `summary.iq-summary`, `button.iq-ask-btn`, `button.iq-cancel-btn`, `p.iq-answer` (all legacy classes and `role="status"` preserved).
- `src/sign-in-button.mjs`: `div.fabric-signin` wrapper and `button.fabric-signin-btn` (preserves all `D45`/`D46` focus and click contracts).
- `src/app.mjs`: `p.row.data-source-row` on the snapshot status/refresh row.
- `src/sw.mjs`: fallback `CACHE_NAME = 'fabric-demos-static-v1.15.1'` (updating the pinned fallback cache regex in `tests/d98-business-folio.test.mjs`, `tests/d99-editorial-folio.test.mjs`, `tests/d100-executive-report.test.mjs`, and `tests/d101-mckinsey-polish.test.mjs`). `.github/skills/executive-report/SKILL.md` retains byte-for-byte SHA-256 parity with the global copy.

## D101 | v1.15.0 McKinsey Publication Polish: Unified Briefing Sheet, Clean Chrome and Focal Exhibits

Approved 2026-12-31 ([D101](DECISIONS.md), `approvals=true`, `sheet_style=unified_white_sheet`, branch `feat/d101-mckinsey-polish`, target `v1.15.0`). Owner feedback on `v1.14.0` live: "much better actually but can be polished more. another pass of polish to make it even more McKinsey style. update the skill, make it look sexy and clean". `D101` is a polish pass on the `D100` folio: one white briefing sheet with one shared margin, razor-sharp underline controls, less chrome, compact figures in headline prose, collision-free Board KPIs, and focal-only colour in exhibits. Readers: `coder`, `tester`, `reviewer` and `qa`.

**Class-name reconciliation.** The owner brief named some classes that do not exist in `src/`. The contract below uses the real identifiers (verified by `grep` on 2026-12-31). Where this table maps a brief name, the right-hand column is authoritative.

| Brief name | Real identifier in `src/` |
|---|---|
| `.tw-dash-legend`, `.tw-dash-swatch` | `div.tw-legend` with `span.tw-leg.tw-leg-<tone>` and its `::before` swatch (`src/twin-stage.mjs` `legendRow`, `src/gallery.css` `.tw-leg::before`) |
| `.wf-rail-focus` | `.wf-rail-meta .wf-focus-chip` (`[data-wf-focus-chip="true"]`) |
| `.wf-card-kicker` | `.wf-section-kicker` |
| `.wf-rehearsal-banner` | `.wf-rehearse-lead` |
| `.wf-ledger-tab` | `.wf-dossier-tab` |
| `.wf-focus-strip` | `.wf-entity-strip` (Focus triage selector) |
| `[data-wf-stage-submit]` | `.wf-submit-btn` |
| `.tw-desk-pill` | `.tw-desk-chip-row > button` and `.tw-desk-toolbar button` |
| `header.bar #open-palette`, `#open-settings` | `header #switcher-btn`, `header #settings` (`src/index.html`) |
| `<rect class="tw-svg-cell">`, `.tw-svg-cell.is-suppressed` | Stage 2 `rect.wf-svg-cell` and `rect.wf-svg-unknown-bar` filled by `url(#wf-hatch-<id>)`, whose pattern children are `rect.wf-hatch-bg` and `line.wf-hatch-line` (`src/workflow-workbench.mjs` `renderAnalyticalSvg`) |
| `.is-mono` numeric cells | `td[data-num="true"]`, `th[data-num="true"]` and `.tw-desk-ledger .is-num` |
| `.ip-table tbody tr[data-selected="true"]` | `.ip-scroll tbody tr:is([aria-selected="true"], .is-selected)` (`src/industry.mjs` sets both) |
| `--surface-subtle` | not a token; use `color-mix(in srgb, var(--secondary) 8%, var(--surface))` (zero new tokens) |

### D101.0 Scope and narrow supersessions

**Unchanged.** Surface routing (`FOLIO_DASHBOARD_IDS`, `isReportFolioSurface`, `main.dataset.reportSurface = 'folio' | 'spatial'`), `appearance()` paper-first light default and explicit dark midnight slate (`#0B1220` / `#111A2B`), and every other `D100.0` to `D100.6` clause stay in force. Spatial `/explore` and `/guide` routes on `03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22` render identically to `v1.14.0` apart from the cache version. `ARCHETYPE_BY_ID`, `archetypeFor`, `BUSINESS_FOLIO_IDS` unchanged.

**Narrow supersessions** (everything else in `D100`, `D99`, `D98`, `D97`, `D93` stays):

| # | Superseded clause | Replaced by |
|---|---|---|
| 1 | `D98.4` / `D99.1` / `D100.0` `commercial` (`12`, `21`) Exhibit top rule `2px solid var(--action)` on `.tw-dash-surface`, `.tw-companion > :first-child`, `.wf-shell[data-folio-mode="business"] :is(.wf-card, .wf-entity-strip)` and `.ip-board-panel` | One `2px solid var(--ink)` Exhibit top rule on every `main[data-report-surface="folio"]` Exhibit, all archetypes. The `:not([data-archetype="commercial"])` guard and the commercial action rules are removed. The commercial active-tab indicator (`inset 0 -3px 0 var(--action)`, `D93.5`) stays as its domain accent |
| 2 | `D99.1` separate padded `.tw-dash-surface` / `.tw-desk-card` islands on raw `--canvas`; `D98.4` institutional masthead spine `inset 4px 0 0 var(--action)` plus `padding-inline-start: var(--md)` on `.cover-compact` | `D101.1` one `--surface` briefing sheet with one shared inner margin. The institutional masthead spine is withdrawn on folio routes because it indents the `h1` by `12px` and breaks the shared margin. Institutional identity keeps mono references and the `.ip-finding` spine (unchanged) |
| 3 | `D98.2` / `D99.3` / `D100.3` raw `.00` currency in Exhibit action titles; `D100.2` "`h2.tw-dash-title` text is the section `summary`" verbatim; `D100.3` strict parser that leaves `+`, ungrouped and currency-code KPIs raw (`278.00 EUR m`, `+€186,000.00`, `3020.3`) | `D101.3` expanded `formatFolioKpiValue` and new `compactFolioProseFigures`; `h2.tw-dash-title` text is `compactFolioProseFigures(summary)` |
| 4 | `D98.2c` / `D97.5` `rx="1"` bar corners on folio charts | `D101.4` `rx="0"` sharp corners on folio charts (non-folio Stage 2 keeps `rx="4"`) |
| 5 | `D100` fallback `CACHE_NAME = 'fabric-demos-static-v1.14.0'` | `'fabric-demos-static-v1.15.0'` (`src/sw.mjs`) |
| 6 | `D99` / `D100` `visual-gate.mjs` fold caps `.tw-dash-surface` top `<= 580px` (`1440x900`) and `<= 560px` (`1366x768`) | `<= 620px` and `<= 600px` (`D101.1`), to absorb the sheet margin and padding |

### D101.1 Unified white editorial briefing sheet

**The sheet.** On `main[data-report-surface="folio"]`, `main#main` is one continuous `--surface` sheet (`#FFFFFF` light, `#111A2B` dark) on the `--canvas` desk (`#F7F6F2` light, `#0B1220` dark):

| Property | `>= 900px` | `< 900px` |
|---|---|---|
| `max-width` | `74rem` (`1184px`, unchanged from `D99.1`) | `74rem` |
| `margin-inline` | `auto` | `auto` |
| `margin-block` | `var(--xl) var(--xxl)` (`24px` / `32px`) | `0` |
| `padding` | `clamp(24px, 3vw, 44px) clamp(20px, 4vw, 56px)` | same |
| `border` | `1px solid color-mix(in srgb, var(--ink) 8%, transparent)` | `0` |
| `box-shadow` (light) | `0 12px 32px -16px color-mix(in srgb, var(--ink) 12%, transparent)` | `none` |
| `box-shadow` (dark) | `none` | `none` |
| `background` | `var(--surface)` | `var(--surface)` |

The perimeter edge is the physical page on the desk; it is the one permitted outer box. Interior card boxes stay at `0` (`D99.1` rule budget).

**One shared inner margin.** Inside `main[data-report-surface="folio"]`, these containers use `padding-inline: 0`, `max-width: none`, `background: transparent`, `box-shadow: none`: `.exp-hero-wrap`, `.cover-compact`, `.wf-rail`, `.tw-root`, `.tw-dash-surface`, `[data-tw-companion="true"]`, `.tw-desk-card`, `.tw-companion-card`, `.wf-card`, `.industry`, `.ip-out`, `.ip-board-panel`, `.ip-board-decision`, `.ip-pbi-drawer`, `.wf-entity-strip`, `.wf-tech-drawer`, `.fb`. Exhibit top rules (`D101.0` row 1) and booktabs rules are borders, not shadows, so they survive. The selector must out-rank the institutional `.cover-compact` spine rule (`main[data-archetype="institutional"] .cover-compact`, specificity `(0,2,1)`), or that rule is scoped to non-folio routes; either way the computed `box-shadow` on folio `.cover-compact` is `none` and `padding-inline-start` is `0`.

**Alignment.** At `1440x900` and `1366x768`, light and dark, on all 11 `FOLIO_DASHBOARD_IDS`, the left edges of the masthead `h1`, `.tw-kpis`, `.tw-dash-surface h2.tw-dash-title` and `[data-tw-companion="true"]` agree within `<= 2px`. On `/report`, `/detail`, `/board` the masthead `h1`, `span.ip-exhibit-kicker` and `.ip-board-kpis` agree within `<= 2px`.

**Fold.** `.tw-dash-surface` top `<= 620px` at `1440x900` and `<= 600px` at `1366x768` on all 11 `FOLIO_DASHBOARD_IDS`, light and dark. If a route cannot meet it without hiding a required control, the implementer reports the route and the measured top; no silent waiver.

### D101.2 Razor-sharp underline controls and de-cluttered chrome

**Square underline controls.** On `main[data-report-surface="folio"]`: `.wf-stage-tab`, `.wf-mode-btn`, `.tw-dash-tab`, `.tw-mode-btn`, `.tw-desk-chip-row > button`, `.tw-desk-toolbar button`, `.ip-ctls .chip`, `.ip-pbi-tab`, `.wf-entity-pill`, `.wf-dossier-tab`, `.wf-filter-btn` compute `border-radius: 0`, `border-width: 0` and a transparent background at rest. The active indicator keeps its existing width and colour (`D93.5`, `D98.4`, `D99.2`) and is drawn as `border-block-end` or `box-shadow: inset 0 -2px 0 ...` / `inset 0 -3px 0 ...`, so it renders as a straight rule with zero curved ends. Overrides are additive, folio-scoped rules: the `D93.5` archetype chrome declarations (`border-radius: 2px` / `4px`) stay in the file for non-folio surfaces. Hit targets stay `>= 44x44 px` with visible `:focus-visible` (`D99` invariant).

**Closed `Compare scenarios` disclosure.** `.tw-compare-camera:not([open]) > :not(summary)` computes `display: none` on every route (fixes the leaked buttons in `src/twin-stage.mjs`, `src/building-twin.mjs`, `src/plant-live.mjs`, `src/car-fleet.mjs` disclosures). `details[data-tw-compare-camera="true"]` stays inside `.tw-command-deck` (`d89`, `d92` hooks). On folio routes its `summary` matches `details.tw-playback-drawer` (quiet borderless text, chevron, `min-height: var(--target)`), and the open `.tw-compare-camera-body` computes `border: 0`, `border-block-start: 1px solid var(--border-subtle)`, `border-radius: 0`, `box-shadow: none`.

**Single-row Stage rail.** On folio routes `.wf-rail-meta .wf-persona-pill` and `.wf-rail-meta .wf-focus-chip` compute `display: none` (both stay in the DOM; the focus state is still announced by `.wf-entity-strip`). `.wf-mode-btn` (`All stages`) stays visible. Stage 1 to 4 tabs never overlap or truncate at `1366x768`.

**Quiet global header.** On `body:has(main[data-report-surface="folio"])`, `header :is(#switcher-btn, #settings)` compute `background: transparent`, `border-radius: 4px`, `border-color: color-mix(in srgb, var(--border) 35%, transparent)`; text keeps `>= 4.5:1` contrast and focus ring. Home and spatial routes unchanged.

**Unboxed appendices.** On folio routes:

- `.wf-entity-strip`, `details.wf-tech-drawer`, `summary.wf-tech-drawer-summary`: `border: 0`, `border-block-start: 1px solid var(--border-subtle)`, `border-radius: 0`, `background: transparent`, `padding-inline: 0`.
- `.wf-next-btn` (for example `Inspect chart & dossier →`, `Proceed to Decision Queue →`): `background: transparent`, `border: 0`, `color: var(--action)`, `padding-inline: 0`, hit target `>= 44px` tall. The Stage 4 `.wf-submit-btn` (`Stage in session queue`) is the only solid primary button in the workbench.
- In a `.wf-card` that renders `.wf-exhibit-kicker`, every `.wf-section-kicker` in that card computes `display: none`, so two uppercase kickers never stack. Stage 3 `.wf-rehearse-lead`: `border: 0`, `background: transparent`, `padding-inline: 0`. Stage 2 `.wf-dossier-tab` and `.wf-filter-btn` follow the square underline rule above.

### D101.3 Compact figures, clean headline prose and collision-free Board KPIs

**`formatFolioKpiValue(raw)` (`src/twin-stage.mjs`, exported).** Pure, deterministic, no `Intl` compact output. It matches the **whole** trimmed string or returns `raw` unchanged (so `'200 units'`, `'-500 units'`, `'BR-351 (2RS)'`, `'6 / 6 (100.0%)'`, `'Withheld (3/4 wards)'` stay raw). Magnitude rules are `D100.3` (3 significant digits, `k` / `M` / `B`, round half away from zero, `−` U+2212 for negatives, values `< 10,000` rounded to an integer and comma-grouped).

| Input | Output | Rule |
|---|---|---|
| `€30,124,266.40` | `€30.1M` | `D100.3` (kept) |
| `−€206,000.00` | `−€206k` | `D100.3` (kept) |
| `-503.5`, `−503.5` | `−504` | `D100.3` (kept) |
| `12,480` | `12.5k` | `D100.3` (kept) |
| `9,870` | `9,870` | `D100.3` (kept) |
| `96.0%`, `672 / 700` | unchanged | `D100.3` (kept) |
| `+€186,000.00` | `+€186k` | new: leading `+` preserved |
| `+12,480` | `+12.5k` | new: leading `+` preserved |
| `3020.3` | `3,020` | new: ungrouped numeral, integer part of `4+` digits |
| `14500` | `14.5k` | new: ungrouped numeral |
| `2026`, `1999` | unchanged | new: a bare 4-digit integer `1900..2099` is a year |
| `278.00 EUR m` | `€278M` | new: currency code suffix with scale |
| `16.76 EUR m` | `€16.8M` | new |
| `261.24 EUR m` | `€261M` | new |
| `−115 EUR k` | `−€115k` | new |
| `EUR 114,000` | `€114k` | new: currency code prefix |
| `−115 EUR k vs plan` | `−€115k vs plan` | new: trailing qualifier kept |

Grammar of the new forms: optional sign `[+−-]`; then either symbol form `[€£$]?<num>` or code form `<num>\s*(EUR|USD|GBP)(\s*[kKmMbB])?` or `(EUR|USD|GBP)\s*<num>(\s*[kKmMbB])?`, where `<num>` is `\d{1,3}(,\d{3})*(\.\d+)?` or `\d+(\.\d+)?`; then an optional qualifier `\s+(vs|versus)\s+[A-Za-z][A-Za-z ]{0,23}`. Codes map `EUR` to `€`, `USD` to `$`, `GBP` to `£`; scales `k` = `10^3`, `m` / `M` = `10^6`, `b` / `B` = `10^9`. Output places the sign before the symbol (`−€115k`, `+€186k`). Any other code, unit or suffix returns `raw`. The exact raw string stays in `title`, every table and every CSV / Markdown export (byte-identical exports).

**`compactFolioProseFigures(text)` (`src/twin-stage.mjs`, new pure export).** Rewrites only inline currency figures in prose, through `formatFolioKpiValue`:

- Symbol figures with comma groups: `(?<=^|[\s(])[+−-]?[€£$]\d{1,3}(?:,\d{3})+(?:\.\d+)?`, and a sign-less form of the same after any other character (so a range like `€1,000-€2,000` never turns its hyphen into a minus).
- Code figures with scale: `(?<=^|[\s(])[+−-]?\d+(?:\.\d+)?\s*(?:EUR|USD|GBP)\s*[kmbKMB]\b`.
- Everything else, including figures without comma groups (`€950.00`), stays byte-identical.

Example: `MTM walks €99,000.00 to €218,500.00 through Price +€171,000.00, FX +€15,000.00 and Volume −€66,500.00` becomes `MTM walks €99.0k to €219k through Price +€171k, FX +€15.0k and Volume −€66.5k`; `261.24 EUR m` becomes `€261M`. Folio `h2.tw-dash-title` text is `compactFolioProseFigures(summary)`, still `<= 120` characters, no trailing full stop, sentence case, zero invented numbers. The compacted title is the `actionTitle` mirrored into `svg.tw-dash-svg` `aria-label` (so `d100` "aria-label includes `h2` text" keeps holding). Section `summary` data is not edited.

**Collision-free Board KPIs (`src/industry.mjs`, `src/industry.css`, `src/gallery.css`).**

- `.tw-kpi` and `.ip-board-kpi` declare `min-width: 0`.
- `compactBoardKpi`: a value matching `^(\d{4}-(?:Q\d|\d{2}))\s*·\s*(.+)$` returns `val = $1` (for example `2026-11`) and prepends `$2` (for example `approved plan`) to `sub` unless `sub` already contains it, then `truncSub(sub, 64)` on folio (`D99.4b`). Runs before the existing `<= 28` split.
- `paintKpiVal` sets `data-kpi-kind="phrase"` on `.ip-board-kpi-val` when the displayed text contains whitespace or is longer than `10` characters (`2026-11 close`, `Unknowns preserved`, `−€115k vs plan`), otherwise `data-kpi-kind="metric"`. It re-runs on every slicer update (lines calling `paintKpiVal` after `compactBoardKpi`).
- CSS: `.ip-board-kpi-val[data-kpi-kind="phrase"]` `font-size: clamp(1.125rem, 1.35vw, 1.35rem)`, `line-height: 1.25`, `white-space: normal`, `overflow-wrap: anywhere`; `[data-kpi-kind="metric"]` keeps `clamp(1.75rem, 2.3vw, 2.2rem)` and `white-space: nowrap`.
- `scripts/visual-gate.mjs`: zero horizontal bounding-box intersection between adjacent `.ip-board-kpi-val` elements on every `/board` route at `1440x900`, `1366x768`, `390x844`.

### D101.4 Exhibit 1 and Exhibit 2 craft

**Legend above `Source:`.** On folio dashboards, `src/twin-stage.mjs` appends `div.tw-legend` inside `.tw-dash-surface` between `panel` and `p.tw-dash-foot` (`dashSurface.replaceChildren(head, tablist, panel, legendRow, foot)`), not after the stage card. `p.tw-dash-foot` is the last element child of `.tw-dash-surface`. On folio routes `.tw-leg::before` swatches are `9px x 9px`, `border-radius: 0`, `border: 0`; `.tw-leg-muted::before` keeps `1px dashed var(--border)` as the hatch cue. Spatial routes keep the legend under the stage.

**Exhibit 2 titles.** On the 11 `FOLIO_DASHBOARD_IDS`, every Exhibit 2 title (`[data-tw-companion="true"] :is(.tw-companion-head h3, .tw-companion-head strong, .tw-desk-title)`) is a concise consulting exhibit title, not a tool label: zero matches for `/\bDesk\b/i`. Pattern: `<subject>: <what the exhibit shows>` or a short takeaway, sentence case, `<= 72` characters, no invented figures; live state in a title (for example the `13` active cut time) is kept. Illustrative rewrites: `Hedge Book & Forward Shock Desk` to `Hedge book: price, FX and volume attribution under a forward shock`; `Mobility & Privacy Gate Desk` to `Workforce mobility: FTE shift vs headcount, small cohorts masked`; `Treaty Aggregation & Reinstatement Desk` to `Treaty layers: aggregation and reinstatement by event`. The coder lists every rewritten string, its file and its ID in the handoff. Spatial IDs (`03`, `14`, `20`, `22` and others) are not in scope. `d64` checks only `[data-palafabric-desk]` / `[data-rca-desk]` hooks and `d65` only `[data-exec-desk]` style hooks, not title text; those attributes stay.

**Quiet metadata.** `.tw-desk-rehearsal-badge` stays in the DOM with text `Rehearsal · session only` (`REHEARSAL_BADGE`, `d75` order) and on folio routes computes `border: 0`, `background: transparent`, `padding: 0`, `border-radius: 0`, `color: var(--secondary)`. `.tw-desk-unknown` on folio routes computes `border: 0`, `background: transparent`, `padding: 0`, `font-weight: 600`, `color: var(--secondary)`; the text (`Unknown`, `Suppressed`, `Missing census`) is unchanged.

**No black hatch (root cause found).** Stage 2 hatch pattern children `rect.wf-hatch-bg` and `line.wf-hatch-line` have no CSS paint, so the pattern tile paints the SVG default black fill and every suppressed or unknown cell renders solid black. Fix in `src/gallery.css` (all routes, it is a defect): `.wf-hatch-bg { fill: color-mix(in srgb, var(--secondary) 8%, var(--surface)); }`, `.wf-hatch-line { stroke: var(--border); stroke-width: 1; }`, `.wf-svg-unknown-bar { stroke: var(--border); stroke-dasharray: 3 2; }`. On folio routes `.wf-svg-cell` refines to `fill: color-mix(in srgb, var(--action) 14%, var(--surface)); stroke: color-mix(in srgb, var(--action) 35%, transparent);` (`is-warn` / `is-alert` keep the comparison pair). Gate: computed `fill` of every `rect.wf-hatch-bg` is not `rgb(0, 0, 0)` in either theme.

**Chart geometry.**

- `rx="0"` on folio chart marks: `renderDashBarsSvg`, `renderDashColumnsSvg`, `renderDashBridgeSvg` and `.tw-dash-track` / `.tw-hatch-veil` in `src/twin-stage.mjs`; Stage 2 `rectRx` becomes `'0'` for `FOLIO_DASHBOARD_IDS` (non-folio stays `'4'`). Plus a folio CSS rule `main[data-report-surface="folio"] :is(svg.ip-svg, svg.tw-desk-svg) :is(rect.bar-a, rect.bar-c, rect.bar-n, rect[class*="bar"]) { rx: 0; ry: 0; }` for renderers that set `rx` per call; pins, badges and the `.tw-sheet-border` frame are not bar marks and keep theirs.
- `renderDashColumnsSvg` column width: `Math.max(24, Math.min(56, slotW * 0.56))` (was `64`). `renderDashBridgeSvg` is unchanged, protecting the `D97` broken-axis geometry.
- Numeric and delta cells (`td[data-num="true"]`, `th[data-num="true"]`, `.tw-desk-ledger .is-num`) on folio routes with archetype `executive` or `commercial` (and `technical` folio routes) compute `font-family: var(--sans)` and `font-variant-numeric: tabular-nums`. `institutional` keeps `var(--mono)` on reference-code columns (`D98.4`).
- Selected rows on folio routes (`.tw-dash-row.is-selected`, `tr.tw-dash-row[aria-selected="true"]`, `.tw-node-row.is-selected`, `.tw-node-row[aria-selected="true"]`, `.ip-scroll tbody tr:is([aria-selected="true"], .is-selected)`) compute `background: color-mix(in srgb, var(--ink) 4.5%, var(--surface))` and `box-shadow: none`. No `3px` left stripe; selection state stays in `aria-selected`.

### D101.5 Clean Report and Detail hierarchy, focal-only outlier bars

On `main[data-report-surface="folio"]` `/report` and `/detail` (`src/industry.mjs`, `src/industry.css`, `src/industry-visuals.mjs`, `src/industry-pages.mjs`):

- `p.ip-view` stays in the DOM (`d89` hook) and computes `display: none`; it no longer repeats `span.ip-exhibit-kicker`.
- `h2.ip-ask` stays immediately before `.ip-depth` (`d96`, `d99`, `depth-view.browser.mjs`). Style: `font-family: var(--sans)`, `font-size: 0.9375rem`, `font-weight: 400`, `color: var(--secondary)`, `line-height: 1.5`. It reads as the analytical question, not a second display headline.
- `.ip-sort-glyph`: `opacity: 0` when its `th` has `aria-sort="none"` (or no `aria-sort`); `opacity: 1` on `th:hover`, `th:focus-within`, and when `aria-sort` is `ascending` or `descending`. Glyph text and `aria-hidden="true"` unchanged; sorting behaviour unchanged (`decision-workbench.test.mjs`).
- **Focal-only outlier bars.** In `hbars()` and `vbars()` (`src/industry-visuals.mjs`): when at least `3` numeric rows exist and every numeric row carries the same focal class (all `bar-c`, or all `bar-a`), keep that class on exactly one row and set the others to `bar-n`. The kept row has the largest `row.mark != null ? Math.abs(row.value - row.mark) : Math.abs(row.value)`; ties go to the first such row in input order. Hatched rows and mixed-class charts are untouched. Example: `05` Report keeps Lagos (`6.0`) as the one vermilion bar; peer ports render in quiet slate.
- **Per-bar text.** In `barReport()` (`src/industry-pages.mjs`) per-bar text becomes the value only (`fmtValue(s.value)`), and only the `top` row (furthest from target, already computed) reads `<value> · off target` when `adverse(top) > 0`. The `▲` glyph and `✓` suffix are dropped. The table `Status` column (`Off target` / `On target`), the finding text and the SVG `aria-label` are unchanged, so adverse status never relies on colour alone. `grep` on 2026-12-31: no test asserts `off target`, `▲` in `hbars` output, or `bar-c` counts (`d96-d97` asserts only no `▼▲` in waterfalls).

### D101.6 Skill and cache version

- `.github/skills/executive-report/SKILL.md` and `references/exhibit-patterns.md` gain the `D101` craft rules in project-neutral wording (one white sheet on a warm desk, one shared margin, square underline controls, closed disclosures, quiet header, prose figure compaction, phrase vs metric KPI cells, legend above `Source:`, exhibit-style companion titles, explicit hatch paint, sharp marks, no selected-row stripes, focal-only colour, quiet sort glyphs). Copies in `~/.copilot/skills/executive-report/` are byte-identical (SHA-256 per file, `D100.6` test unchanged).
- `src/sw.mjs` fallback `CACHE_NAME = 'fabric-demos-static-v1.15.0'`.

### Hard invariants

- All `D100` hard invariants, except where `D101.0` supersedes them.
- Zero new `--*` custom properties; raw colours only in `src/tokens.css`; zero inline `style`, `style.setProperty`, `!important`; zero em dashes; zero new dependencies; zero operational writes.
- Every hook named above stays in the DOM: `.ip-view`, `h2.ip-ask` before `.ip-depth`, `.tw-desk-rehearsal-badge`, `details[data-tw-compare-camera="true"]` in `.tw-command-deck`, `.wf-persona-pill`, `.wf-focus-chip`, `.wf-section-kicker`, `.tw-stress-bar` reachable through `deck.querySelector`.
- Controls `>= 44x44 px` with visible focus; Stage 1 primary visible controls `<= 32`.

### Acceptance checks

- `powershell.exe -NoProfile -File .\scripts\check.ps1` green with new `tests/d101-mckinsey-polish.test.mjs` covering: every `formatFolioKpiValue` row in the `D101.3` table plus the rejected strings listed there; `compactFolioProseFigures` on the `06` example, the `EUR m` example, a range `€1,000-€2,000` and a figure-free string (unchanged); folio `h2.tw-dash-title` on all tabs of the 11 dashboards contains no `\.00\b` currency figure and `svg.tw-dash-svg` `aria-label` includes it; `compactBoardKpi` period split and `data-kpi-kind` on a Board; `.tw-legend` inside `.tw-dash-surface` and `p.tw-dash-foot` as last element child on all 11; zero `/\bDesk\b/i` Exhibit 2 titles on all 11; `.wf-hatch-bg` and `.wf-hatch-line` paint rules exist; `rx="0"` on dashboard bars and folio Stage 2 rects, `rx="4"` on a spatial Stage 2 (`03`); `hbars` demotion (all `bar-c` input of `4` rows yields exactly one `bar-c`) and mixed input unchanged; `05` Report bar text has no `▲`; CSS rules for the sheet, the shared margin reset, square controls, `.tw-compare-camera:not([open]) > :not(summary)`, quiet header, selected rows without `box-shadow` stripe, `.ip-view` hidden, `.ip-sort-glyph` opacity; Exhibit top rule `2px solid var(--ink)` with no commercial `var(--action)` top rule; `CACHE_NAME` `v1.15.0`.
- `scripts/visual-gate.mjs`: fold caps `620` / `600` (lines with `foldCap` and the `D99` `<= 580` loop); left-edge alignment `<= 2px` (`D101.1`, replacing the `companionStacked` `<= 24` left tolerance on folio routes); computed `border-radius: 0px` on active folio tabs; closed compare-camera body not rendered; no black hatch fill; `.ip-board-kpi-val` no horizontal intersection; existing SVG text collision and contrast checks; all at `1440x900`, `1366x768`, `390x844`, light and dark.
- `qa` on `01`, `02`, `06`, `12`, `19` Explore Stages 1 to 4; `05` and `21` Report; `02` and `14` Board; `03` Explore (spatial unchanged); both themes.

**Existing assertions that encode a superseded clause** (developer-approved 2026-12-31; each is replaced by an assertion of its `D101` value, never deleted or weakened; line numbers at time of approval, the selector or identifier is authoritative):

| # | File, line | Old assertion | New assertion (`D101` source) |
|---|---|---|---|
| 1 | `tests/d98-business-folio.test.mjs:284` | `CACHE_NAME` matches `fabric-demos-static-v1\.14\.0` | matches `fabric-demos-static-v1\.15\.0`, message `(D101)` (`D101.6`) |
| 2 | `tests/d99-editorial-folio.test.mjs:353` | `CACHE_NAME` matches `fabric-demos-static-v1\.14\.0` | matches `fabric-demos-static-v1\.15\.0`, message `(D101)` (`D101.6`) |
| 3 | `tests/d100-executive-report.test.mjs:589-590` | test `D100.6: src/sw.mjs fallback CACHE_NAME is fabric-demos-static-v1.14.0` and its regex | test name and regex use `v1.15.0` (`D101.6`) |
| 4 | `tests/d93-visual-archetypes.test.mjs:103` | `hasDecl(g, '[data-archetype="commercial"] .tw-dash-surface', /border-block-start:\s*2px solid var\(--action\)/)` | no rule whose selector contains `[data-archetype="commercial"]` and `.tw-dash-surface` declares `border-block-start` with `var(--action)`; and `hasDecl(g, 'main[data-report-surface="folio"]', ... .tw-dash-surface ..., /border-block-start:\s*2px solid var\(--ink\)/)` with no `:not([data-archetype="commercial"])` guard (`D101.0` row 1) |
| 5 | `tests/d93-visual-archetypes.test.mjs:104` | `hasDecl(i, '[data-archetype="commercial"] .ip-board-panel', /border-block-start:\s*2px solid var\(--action\)/)` | no commercial `.ip-board-panel` `var(--action)` top rule; the `.ip-board-panel` `2px solid var(--ink)` assertion at line 88 now covers commercial too (`D101.0` row 1) |
| 6 | `tests/d93-visual-archetypes.test.mjs:116` | `hasDecl(g, '[data-archetype="institutional"] .cover-compact', /inset 4px 0 0 var\(--action\)/)` | a `main[data-report-surface="folio"]` rule covering `.cover-compact` declares `box-shadow: none` and `padding-inline: 0` and out-ranks the institutional rule (or the institutional rule is scoped to non-folio routes and the test asserts that scope) (`D101.0` row 2, `D101.1`) |
| 7 | `tests/d98-business-folio.test.mjs:196, 205` | test name `... emit rx="1" crisp corners`; `renderDashBarsSvg` bars `rx === '1'` | test name `... emit rx="0" sharp corners (D101.4)`; `rx === '0'` |
| 8 | `tests/d98-business-folio.test.mjs:214` | `renderDashColumnsSvg` columns `rx === '1'` | `rx === '0'` (`D101.4`) |
| 9 | `tests/d98-business-folio.test.mjs:217, 226` | Stage 2 rects on `01, 02, 19, 21` `rx === '1'` | `rx === '0'` (`D101.4`) |
| 10 | `tests/system-twins.test.mjs:244` | `assert.equal(kpis['Enterprise FTE'], '2709.0')` (`02` at `2025-01`) | `assert.equal(kpis['Enterprise FTE'], '2,709')`; underlying FTE sum `2709` unchanged (`D101.3`, ungrouped 4-digit numeral row `3020.3` -> `3,020`; developer-approved 2026-12-31 during implementation) |

Checked and still valid (no change): `d93:105`, `d93:106` commercial active-tab `inset 0 -3px 0 var(--action)` (domain accent kept); `d93:108`, `d93:153`, `d93:162` archetype chrome `border-radius` declarations (folio overrides are additive); `d93:115` institutional `.ip-finding` spine and `d93:117` Home `.card-body` spine (not touched); `d99:358-359` `max-width: 74rem` (kept on the sheet); `d100:354` `aria-label` includes `h2` text (kept by mirroring the compacted title); `d100` `FORMAT_CASES` (all outputs preserved); `system-twins.test.mjs:279, 298, 303, 342, 344, 359, 380, 389, 392` KPI text (whole-string parsing leaves them as asserted); `d65-brief-polish.test.mjs:287, 295` (`^−€`, `^\+€` prefixes preserved); `d75-track-b.test.mjs:53` companion child order; `d89:837` `.ip-view` presence; `d96-d97:61` no `▼▲` in waterfalls; `d96-d97:119`, `d99:252` `.ip-ask` next sibling. `grep` found no test asserting `.tw-dash-legend`, `.tw-legend` position, `inset 3px` selected rows, `off target`, `.ip-sort-glyph` visibility or Exhibit 2 title text. Any further conflict found during implementation is listed to the developer before it is edited.

## D100 | v1.14.0 Executive Report Standard: Paper-First House Style on Every Report Surface

Approved 2026-12-31 ([D100](DECISIONS.md), `paper_and_chrome=paper_first_distilled`, `target_reports=all_report_surfaces_keep_3d_tech`, `skill_location=global_and_repo`, branch `feat/d100-executive-report-skill`, target `v1.14.0`). Owner feedback on `v1.13.0`: "better, but not good enough. make a skill out of this and then apply to the other reports." `D100` codifies the `D99` folio as a reusable `executive-report` skill, tightens it into one paper-first house style (one palette, true action titles, compact figures, quieter chrome, collision-free labels) and applies it to every report surface while the 3D twins keep their technical `/explore` chrome. Readers: `coder`, `tester`, `reviewer` and `qa`.

### D100.0 Scope, routing and supersession

**Two surface kinds.** Every experience route resolves to exactly one report surface:

| Route | Surface | IDs |
|---|---|---|
| `/explore`, `/guide` on a dashboard experience | `folio` | `DASHBOARD_IDS` (11): `01, 02, 06, 07, 10, 11, 12, 13, 15, 19, 21` |
| `/report`, `/detail`, `/board` on any experience | `folio` | all 22 |
| `/explore`, `/guide` on a 3D twin | `spatial` (unchanged `technical` 3D twin telemetry chrome) | `SPATIAL_3D_IDS` (11): `03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22` |
| Home | none (`data-report-surface` absent) | not applicable |

**Routing contract (`src/catalogue.mjs`, `src/app.mjs`).**

- `ARCHETYPE_BY_ID`, `archetypeFor` and `BUSINESS_FOLIO_IDS` stay byte-identical (`D93`, `D98.0`). `07` and `15` stay archetype `technical`.
- New frozen export `FOLIO_DASHBOARD_IDS` equal to `DASHBOARD_IDS` (same 11 IDs, same order).
- New export `isReportFolioSurface(id, view)` returns `true` iff `DASHBOARD_IDS.includes(id) || view === 'report' || view === 'detail' || view === 'board'`, otherwise `false`. Pure, no DOM access.
- On every experience route `src/app.mjs` sets `main.dataset.reportSurface = isReportFolioSurface(id, view) ? 'folio' : 'spatial'`, beside the existing `main.dataset.id` and `main.dataset.archetype`. On Home it runs `delete main.dataset.reportSurface`. `appearance()` runs after the attribute is set (see `D100.1`).

**Selector contract.** Shared folio grammar (every `D99.1` to `D99.4` rule, plus `D100.1` to `D100.5`) is keyed on `main[data-report-surface="folio"]` and, for page canvas outside `main`, `body:has(main[data-report-surface="folio"])`. Archetype selectors keep only domain accents (`commercial` action-coloured rules, `institutional` spine and mono references, `D98.4`). Zero CSS references `data-archetype="technical"`; `[data-archetype=...]` rules in `src/tokens.css` keep only `--card`, `--ctl-radius` and `--tight`. A `technical`-archetype folio route (`07`, `15`, and Report/Detail/Board of the 3D IDs) therefore renders the shared grammar with the default ink accent.

**JS branches.** Every `BUSINESS_FOLIO_IDS.includes(...)` branch that drives folio rendering switches as follows; `BUSINESS_FOLIO_IDS` itself is not edited.

| File | Today | `D100` |
|---|---|---|
| `src/twin-stage.mjs` (`data-folio-mode="business"`, scope drawer, dateline, empty SVG headers, playback drawer) | `BUSINESS_FOLIO_IDS.includes(id)` | `FOLIO_DASHBOARD_IDS.includes(id)` |
| `src/workflow-workbench.mjs` (`data-folio-mode`, `rectRx`, Exhibit 2-4 kickers) | `BUSINESS_FOLIO_IDS.includes(id)` | `FOLIO_DASHBOARD_IDS.includes(id)` |
| `src/industry.mjs` (Report, Detail, Board single-column stack, workbench drawer, Board context phrases) | `BUSINESS_FOLIO_IDS.includes(entry.id)` | `isReportFolioSurface(entry.id, view)` (always `true` on these views, so all 22) |
| `scripts/visual-gate.mjs` Pass 10 (`companionStacked` vs `companionSideBySide`) and its business loop | `BUSINESS_FOLIO_IDS` | `FOLIO_DASHBOARD_IDS` |

**Narrow supersessions** (everything else in `D99`, `D98`, `D97`, `D93` and `D89b` stays):

| Superseded clause | Replaced by |
|---|---|
| `D98` and `D99` folio scope "the 9 `BUSINESS_FOLIO_IDS`"; `D99` "technical `07`, `15` render identically to `v1.12.0`" | `D100.0`: `folio` on the 11 `DASHBOARD_IDS` (all views) and on `/report`, `/detail`, `/board` of all 22; `spatial` only on `/explore` and `/guide` of the 11 `SPATIAL_3D_IDS` |
| `D99.4` "Technical IDs keep the `D97.3` two-column `.ip-out` and `.ip-workbench` column" | All 22 Report and Detail views use the `D99.4` single-column stack and `details.ip-workbench-drawer` |
| `D98.4` per-archetype folio colours taken from per-ID `[data-id]` palettes; per-ID dark tints | `D100.1` one paper-first house palette on `folio` surfaces |
| `D98.2` / `D99.3` `.tw-dash-title` as a descriptive chart name (`h3`) with a separate `.tw-dash-takeaway`; `.tw-dash-provenance` in `.tw-dash-head` | `D100.2` `h2.tw-dash-title` action title, takeaway suppressed, provenance in the `Source:` footnote |
| `D99` hard invariant `CACHE_NAME = 'fabric-demos-static-v1.13.0'` | `src/sw.mjs` fallback `CACHE_NAME = 'fabric-demos-static-v1.14.0'` |

### D100.1 Paper-first house palette and theme resolution

**Palette.** Defined once in `src/tokens.css` as reassignments of existing tokens (zero new `--*` properties). Selectors must out-rank the per-ID rules: `[data-id="NN"]` is `(0,1,0)` and `[data-theme="dark"] [data-id="NN"]` is `(0,2,0)`, so use `:root:not([data-theme="dark"]) main[data-report-surface="folio"]` (light) and `:root[data-theme="dark"] main[data-report-surface="folio"]` (dark), each `(0,3,1)`, plus the matching `body:has(...)` pair for the page canvas.

| Token | Light (paper) | Dark (midnight slate) | Role |
|---|---|---|---|
| `--canvas` | `#F7F6F2` warm ivory | `#0B1220` | page |
| `--surface` | `#FFFFFF` sheet | `#111A2B` | exhibit sheet |
| `--ink` | `#051C2C` deep navy | `#E8EDF4` | text, folio rules, totals |
| `--secondary` | `#4A5B6D` slate | `#A3B1C2` | metadata, subs, context |
| `--action` | `#005EB8` cobalt | `#6CA8F0` | the one focal series per exhibit |
| `--comparison` | `#B42318` vermilion | `#F2836B` | adverse variance and `.is-alert` only |
| `--border` | `#7C8A9A` | `#66768A` | derived `--border-subtle` / `--border-strong` |

`--focus` keeps its base theme value. Contrast targets, checked in both themes on all `visual-gate.mjs` folio routes: `--ink`, `--secondary`, `--action`, `--comparison` text `>= 4.5:1` on `--canvas` and `--surface`; `--border` `>= 3:1` on `--surface`. Any failure is reported, never silently substituted. Per-ID novelty tints (plum, brown, green dark canvases; pink and peach bars) no longer reach any folio surface. `spatial` routes and Home keep the per-ID palettes unchanged.

**Colour semantics in exhibits.** One focal series in `var(--action)`; adverse variance in `var(--comparison)` with a text label or sign (never colour alone); totals in `var(--ink)`; every other series is a quiet context series (`D100.5`). No other hues.

**Theme resolution (`src/app.mjs` `appearance()`).**

- `#theme` = `'system'` and `main.dataset.reportSurface === 'folio'`: `document.documentElement.dataset.theme = 'light'` (paper first).
- `#theme` = `'system'` otherwise (Home, `spatial`): unchanged, follows `prefers-color-scheme`.
- `#theme` = `'light'` or `'dark'`: set directly on every route (preserves `tests/industry-pages.browser.mjs` `setTheme`). Explicit dark on a folio surface uses the midnight-slate column above.
- `appearance()` re-runs after each route render sets `reportSurface`, and on `systemDark` change. No stored preference is rewritten.

### D100.2 Exhibit header: McKinsey action title, Source footnote

On folio dashboards (`src/twin-stage.mjs`, the `.tw-dash-head` block):

1. Kicker `span.tw-dash-kicker`: `Exhibit <n> · <descriptive chart name>` (the former `cadTitle`), `12px` tracked caps per `D99.3`.
2. `h2.tw-dash-title` (was `h3`): the **action title**, one sentence in sentence case stating the takeaway finding (what happened, direction and magnitude, so what), in the pattern `<Driver> explains most of the <figure> gap to plan` (illustrative pattern only; real text comes from the snapshot). Its text is the active section's existing `summary` string. Acronym and capitalisation rules follow `D98.2a`. `<= 120` characters; no trailing full stop; figures only from the snapshot, never invented. Where a section's `summary` reads as a label rather than a finding, the implementer rewrites that copy in the section data and lists every rewritten string in the handoff.
3. `.tw-dash-sub` keeps the one-line qualifier (`D99.3`).
4. `p.tw-dash-takeaway` is not emitted when its text is promoted to `h2.tw-dash-title` (no duplicate finding on screen).
5. `p.tw-dash-foot` is always emitted at the foot of the Exhibit and reads `Source: <provenance>` followed, when present, by the section footnote. The `span.tw-dash-provenance` element (class and text unchanged) moves from `.tw-dash-head` into `p.tw-dash-foot`.
6. The SVG keeps `role="img"`; its `aria-label` carries the descriptive name and the action title.

Heading order: masthead `h1`, then Exhibit `h2`; no skipped levels inside the Exhibit. `spatial` routes keep their current header.

### D100.3 Compact KPI numerals and top-stacked masthead

**Compact figures.** On folio surfaces `.tw-kpi-val` and `.ip-board-kpi-val` show 3 significant digits for magnitudes `>= 10,000` using one shared deterministic helper (no locale-dependent `Intl` compact output): suffixes `k` (`10^3`), `M` (`10^6`), `B` (`10^9`); round half away from zero; currency prefix kept; negative sign `−` (U+2212, `D97`). Examples: `30,124,266.40` with `€` renders `€30.1M`; `-503.5` renders `−504`; `12,480` renders `12.5k`; `9,870` renders `9,870`; percentages and ratios keep their existing format. Input is the numeric source value; where only a formatted string exists, a strict parser accepts `^[€£$]?[−-]?\d{1,3}(,\d{3})*(\.\d+)?$` and anything else renders unchanged. The exact figure stays in the element's `title`, in every ledger table and in every export (Markdown and CSV byte-identical). `.ip-board-kpi-val <= 28` characters (`D97`) still holds. KPI values never wrap: `white-space: nowrap`.

**Masthead.** On folio surfaces `.cover-compact` (and Report, Board and Guide masthead wrappers) is a single column: `grid-template-columns: minmax(0, 1fr)` with every child `grid-column: 1 / -1`, so the kicker sits above the `h1` and the `h1` is never auto-placed into a second column. DOM order kicker, `h1`, metadata line.

### D100.4 Quiet parameter deck: playback drawer

In folio mode (`data-folio-mode="business"`), `src/twin-stage.mjs` places `.tw-stress-bar` inside `<details class="tw-playback-drawer">` with `<summary>Scenario playback</summary>`, closed by default, as a child of `.tw-command-deck`. Invariants: `.tw-root > .tw-command-deck` position and Stage 1 DOM order unchanged (`D61.3`, `D98.1`); `deck.querySelector('.tw-stress-bar')` and `.tw-stress-bar input[type="range"]` resolve (used by `workflow-workbench.mjs` `getTwinRange` and Stage 3 rehearsal) whether open or closed; programmatic value changes work while closed. The `summary` is a quiet text control per `D99.2` (`min-height: var(--target)`, chevron, `:focus-visible` ring, no box). `spatial` routes keep the scrubber unwrapped.

### D100.5 Collision-free exhibit labels and quiet context bars

- **No overlap.** In every folio exhibit SVG, no two `text` bounding boxes intersect and no label is clipped by the `viewBox`, at `1440x900`, `1366x768` and `390x844`. Known defects to fix: `06` (Commodity MTM) Exhibit 2 label collision; `19` (Catastrophe Reinsurance Tower) bar label column too narrow.
- **Label column.** Horizontal bar renderers size the category label column from the longest label: measured (or `chars x 0.6em` estimated) width plus `12` viewBox units, capped at `40%` of plot width, with word-boundary truncation plus `…` and the full label in a `title` child only beyond the cap.
- **Context bars.** Non-focal bars use one quiet neutral slate: `color-mix(in srgb, var(--secondary) <p>%, var(--surface))` with `<p>` in `55` to `75`, chosen so the bar meets `>= 3:1` against `--surface` in both themes (report the chosen value). Focal bar `var(--action)`, adverse `var(--comparison)`, totals `var(--ink)`. Every bar keeps a direct value label.
- SVG text keeps the `D98` floors (`>= 10.6px` desktop, `>= 9.5px` mobile).

### D100.6 The `executive-report` skill

- Location: `.github/skills/executive-report/SKILL.md` plus `references/exhibit-patterns.md` in the repository, and an identical copy in `~/.copilot/skills/executive-report/` (owner-approved write outside the project, `skill_location=global_and_repo`). Both trees are byte-identical (SHA-256 per file).
- Content: when to use; the paper-first palette and dark variant (`D100.1`); typography scale and rule budget (`D99.1`, `D99.3`); action-title rules (`D100.2`); compact-figure rules (`D100.3`); masthead, quiet controls and disclosure patterns (`D99.2`, `D99.4`, `D100.4`); label and context-bar rules (`D100.5`); an acceptance checklist. Project-neutral wording, no workspace IDs, URLs, credentials or customer data.
- The skill describes the standard; `docs/DESIGN.md` stays the contract for this project. A conflict is resolved in favour of this file and reported.

### Hard invariants

- `D93`: `ARCHETYPE_BY_ID`, `archetypeFor` and `BUSINESS_FOLIO_IDS` unchanged; zero CSS targeting `data-archetype="technical"`; `[data-archetype=...]` rules in `src/tokens.css` hold only `--card`, `--ctl-radius`, `--tight`.
- Zero new `--*` custom properties; raw colours only in `src/tokens.css`; zero inline `style`, `style.setProperty` and `!important`; zero em dashes; zero new dependencies; zero operational writes.
- All `D99` hard invariants (controls `>= 44x44 px` with visible focus, including the new `summary`; Stage 1 primary visible controls `<= 32`; `D98.1` Stage 1 DOM order; every `D97` / `D98` / `D99` hook).
- `spatial` routes (`/explore`, `/guide` on the 11 3D IDs) render identically to `v1.13.0` apart from the cache version.
- `src/gallery.css` base `@media (width >= 1280px)` companion rule byte-identical to `v1.12.0`.
- `src/sw.mjs` fallback `CACHE_NAME = 'fabric-demos-static-v1.14.0'`.

### Acceptance checks

- `powershell.exe -NoProfile -File .\scripts\check.ps1` green with a new `tests/d100-executive-report.test.mjs` covering: `FOLIO_DASHBOARD_IDS` frozen and equal to `DASHBOARD_IDS`; `isReportFolioSurface` truth table (11 dashboard IDs x 5 views true; 11 3D IDs true on `report`, `detail`, `board`, false on `explore`, `guide`); `main[data-report-surface]` set per route and absent on Home; `appearance()` resolution for `system` x `folio`/`spatial`/Home and explicit `light`/`dark`; `src/tokens.css` folio palette values and selector specificity (light and dark) with no `data-archetype` colour rules; `data-folio-mode="business"` on all 11 dashboard IDs and absent on the 11 3D IDs; `h2.tw-dash-title` text equals the section `summary`, no `.tw-dash-takeaway` when promoted, `.tw-dash-foot .tw-dash-provenance` present and `.tw-dash-head .tw-dash-provenance` absent; compact-figure helper cases (`€30.1M`, `−504`, `12.5k`, `9,870`, rejected strings unchanged) with exact `title` and exports unchanged; `.cover-compact` single-column CSS; `details.tw-playback-drawer > .tw-stress-bar` closed in folio mode, `deck.querySelector('.tw-stress-bar')` resolves, unwrapped on `03`; Report/Detail drawer on a 3D ID (`05`, `14`); `CACHE_NAME` `v1.14.0`; skill files byte-identical in both locations.
- `scripts/visual-gate.mjs`: Pass 10 uses `FOLIO_DASHBOARD_IDS`; new checks for masthead stacking (kicker left within `2px` of `h1` left and `h1` top below kicker bottom), KPI values on one line, SVG text bounding-box intersection `= 0` on folio exhibits (named `06` Exhibit 2 and `19`), and palette contrast per `D100.1`, all at `1440x900`, `1366x768`, `390x844`, light and dark.
- `qa` on `01`, `07`, `15`, `19` Explore; `05` and `21` Report; `14` Board; `03` Explore (spatial unchanged), both themes.

**Existing assertions that encode a superseded clause** (developer-approved 2026-12-31; each is replaced by an assertion of its `D100` value, never deleted or weakened; lines at time of approval, the selector or identifier is authoritative):

| # | File, line | Old assertion | New assertion (`D100` source) |
|---|---|---|---|
| 1 | `d92-ui-dashboards.test.mjs:74` | `.tw-dash-head .tw-dash-provenance` on the 11 dashboards | `.tw-dash-foot .tw-dash-provenance` (`D100.2`) |
| 2 | `d98-business-folio.test.mjs:27, 84-95` | `07`, `15` have no `data-folio-mode` and the technical Stage 1 order | `07`, `15` set `data-folio-mode="business"` with `D98.1` order; the technical control moves to 3D IDs (`03`, `14`) with their current `v1.13.0` order verified before writing (`D100.0`) |
| 3 | `d98-business-folio.test.mjs:227-232` | `07` omits `.wf-exhibit-kicker` | `07` renders the kickers; control moves to `03` (`D100.0`) |
| 4 | `d98-business-folio.test.mjs:255` and `d99-editorial-folio.test.mjs:328` | `CACHE_NAME` `v1.13.0` | `v1.14.0` (`D100`) |
| 5 | `d99-editorial-folio.test.mjs:23, 108-113` | `07`, `15` keep `.tw-side` unwrapped | `07`, `15` wrap it in `details.tw-scope-drawer`; control moves to 3D IDs (`D100.0`) |
| 6 | `d99-editorial-folio.test.mjs:155-162` | `07`, `15` keep `Executive Headline ·` dateline and `.tw-dash-svg-title` | `07`, `15` use the `D99.2` dateline and no SVG header; control asserts the 3D Explore summary is unchanged (`D100.0`) |
| 7 | `d99-editorial-folio.test.mjs:265-271` | Report on technical `05` keeps unwrapped `.ip-workbench` | `05` uses `details.ip-workbench-drawer` like every other ID (`D100.0`) |
| 8 | `system-twins.test.mjs:288, 292` (`twins 06`) | `06` `.tw-kpi-val` text is the raw uncompacted `Stage MTM (EUR)` `€218,500.00` and `Stage MTM (USD)` `$230,000.00` | `.tw-kpi-val` text is the compact `€219k` and `$230k`, and its `title` attribute is the exact `€218,500.00` and `$230,000.00`; both are asserted (`D100.3`) |
| 9 | `system-twins.test.mjs:340, 342` (`twins 08`, `12 Retail`) | `12` `.tw-kpi-val` text is the raw uncompacted `Contribution` `−€13,000.00` and `€3,000.00` | `.tw-kpi-val` text is the compact `−€13.0k` and `€3,000`, and its `title` attribute is the exact `−€13,000.00` and `€3,000.00`; both are asserted (`D100.3`) |

`d98-business-folio.test.mjs:165-170` (`07`, `15` have no bridge totals) and the `d93` archetype list stay valid and unchanged. Any further conflict is listed to the developer before it is edited.

## D99 | v1.13.0 McKinsey Editorial Distillation: Single-Column Folio, Typography and Rule Budget

Approved 2026-12-31 ([D99](DECISIONS.md), `delegation=approve_roles`, `layout_flow=single_column_editorial`, `ship_scope=local_preview_first`, branch `feat/d99-mckinsey-editorial-folio`, target `v1.13.0`). Owner feedback on `v1.12.0`: "the reports are still ugly, too many lines, boxes, lines all over, text is crammed and small, too much crammed detail and information, they do not look like mcKinsey at all." `D99` distils the `D98` folio into a McKinsey Quarterly / MGI reading experience: one centred reading column, whitespace instead of rules, larger type, one idea per exhibit and secondary tools behind quiet disclosures. Readers: `coder`, `tester`, `reviewer` and `qa`.

### Scope and supersession

- Business only: `BUSINESS_FOLIO_IDS` (`executive` `01, 02, 06, 19`; `commercial` `12, 21`; `institutional` `10, 11, 13`). JS checks `BUSINESS_FOLIO_IDS.includes(id)`; CSS uses `main:is([data-archetype="executive"], [data-archetype="commercial"], [data-archetype="institutional"])` or one archetype selector. Never write `data-archetype="technical"` in CSS.
- Technical experiences (`03, 04, 05, 07, 08, 09, 14, 15, 16, 17, 18, 20, 22`) render identically to `v1.12.0`. The base `@media (width >= 1280px)` companion rule asserted by `tests/d89-v18-practitioner-polish.test.mjs` stays untouched; business overrides are added with higher specificity, never by editing that rule.
- Narrow supersessions (business IDs only; everything else in `D98`, `D97`, `D93` and `D89b` stays):

| Superseded clause | Replaced by |
|---|---|
| `D98.1` fold budget `.tw-dash-surface` top `<= 360px` | `D99.1` natural fold: `<= 580px` at `1440x900`, `<= 560px` at `1366x768` |
| `D98.1` step 3 dateline bottom `1px` hairline; step 4 KPI `border-inline-start` dividers | `D99.2` borderless dateline; `D99.1` KPI separation by `gap: var(--xl)` |
| `D98.2` `.tw-dash-takeaway` bottom hairline; `.tw-dash-surface` top `3px` rule | `D99.1` rule budget: top `2px` rule only, no takeaway hairline |
| `D98.3` and `D89b` side-by-side companion spread at `>= 1280px`; `D98` hard invariant "companion side by side" | `D99.1` single-column stack, Exhibit 2 below Exhibit 1 |
| `D98.3` Scope Index always visible next to the inspector | `D99.1` closed `details.tw-scope-drawer` |
| `D98.4` top `3px` folio rule on `.tw-desk-card`, `.tw-companion-card`, `.ip-board-panel`, `.wf-card` | `D99.1` top `2px` rule (one per exhibit) |
| `D97.3` two-column `.ip-out` (`1.12fr 1fr`) and two-column `.ip-board-grid` | `D99.4` single-column exhibit stack |
| `D98` hard invariant `CACHE_NAME = 'fabric-demos-static-v1.12.0'` | `src/sw.mjs` fallback `CACHE_NAME = 'fabric-demos-static-v1.13.0'` |

### D99.1 Single-column editorial folio and the rule budget

**Reading column.** On business IDs, `Explore` (Stage panels and `.tw-root`), `Report`, `Detail`, `Board`, `Guide` and Connected `01` (`.fb`) content sits in one centred column: `max-width: 74rem` (`1184px`), `margin-inline: auto`, inline page padding `>= var(--xl)` at `>= 900px` and `>= var(--lg)` below. Vertical rhythm between major sections (masthead, tabs, KPI strip, parameter bar, each Exhibit, each disclosure) is `var(--xxl)` (`32px`); between consecutive Exhibits `calc(var(--xxl) + var(--sm))` (`40px`). No section-level padding below `var(--md)`; no `2px` stack paddings and no `var(--micro)` body text.

**Fold.** `.tw-dash-surface` top edge (document coordinates, `scrollY = 0`) is `<= 580px` at `1440x900` and `<= 560px` at `1366x768` on all 9 business IDs, light and dark. If a route cannot meet it without hiding a required control, the implementer reports the measured value; nothing required is hidden to pass.

**Single-column spread.** On business IDs `.tw-stage-split[data-tw-split="companion"]` uses `grid-template-columns: minmax(0, 1fr)` at every viewport. `.tw-companion` loses `position: sticky` and any half-width cap. DOM and visual order: Exhibit 1 (`.tw-dash-surface`, full column width), then Exhibit 2 (`[data-tw-companion="true"]`, full column width), then `details.tw-scope-drawer`.

**Scope drawer.** `src/twin-stage.mjs` wraps `.tw-side` on business IDs in `<details class="tw-scope-drawer">` with `<summary>Scope index and provenance</summary>`, closed by default. The summary is a quiet text control (`min-height: var(--target)`, visible `:focus-visible` ring, a disclosure chevron, no box). Contents keep every `D98.3` rule when open: each `[data-node-row]` is a `button` `>= 44x44 px` with `aria-pressed` / `aria-selected` sync and a focus ring. Chart-to-row selection sync (`tests/d92-ui-dashboards.test.mjs`) works whether the drawer is open or closed. Technical IDs keep `.tw-side` unwrapped.

**Rule budget.** Allowed rules on business surfaces, exhaustively:

1. One top folio rule per primary Exhibit: `border-block-start: 2px solid var(--ink)` (`var(--action)` on `commercial`, per `D98.4`) on `.tw-dash-surface`, `[data-tw-companion="true"]` (or its single `.tw-desk-card` / `.tw-companion-card`, not both), `.ip-out` (Report and Detail), each `.ip-board-panel`, each `.wf-card` and the `.fb` headline exhibit.
2. One `1px solid var(--border-subtle)` baseline under each tab bar: `.wf-rail`, `.tw-dash-tabs`, `.exp-hero-surfaces`, Board `[data-pbi-page]` track. The active tab keeps its `D98.4` underline.
3. Booktabs tables (`.tw-dash-table`, `.ip-scroll table`, `.tw-desk-ledger`, `.wf-table`, `.fb` variance table): `1.5px solid var(--ink)` below `thead`, `1px solid var(--border-subtle)` row hairlines, optional `1px solid var(--ink)` closing rule under the last row, zero vertical cell rules (`border-inline: 0`).
4. Functional exceptions kept: `.is-alert` `3px` comparison top rule with its text label (`D98.1`), the institutional dossier spine (`D98.4`), focus rings, form input underlines (`1px` bottom only) and chart geometry inside SVG.

Every other border is `0` on business surfaces. Explicitly set `border: 0` (and `box-shadow: none`, transparent background where a tint exists) on `.cover-compact`, `[data-tw-exec-summary="true"]`, `.tw-command-deck`, `.tw-dash-head`, `.tw-dash-takeaway`, `.tw-dash-svg`, `.tw-dash-chart-box`, `.ip-exhibit-head`, `.ip-inspector`, `.ip-query-inspector`, `.ip-depth`, `.ip-board-decision`, `.ip-pbi-preview`, `.tw-kpi`, `.ip-board-kpi` (except `.is-alert`), `.tw-companion` outer box and `.fb` cards. `.tw-kpis` and `.ip-board-kpis` separate cells with `gap: var(--xl)` only; no `border-inline-start`, no cell background.

### D99.2 Quiet borderless controls and de-duplicated chrome

- **Masthead metadata.** `.exp-id-badge` and `.exp-meta-pill` render as plain metadata: `border: 0; background: transparent; padding: 0`, `var(--secondary)` ink, joined by `·` separators (`01 · CFO · Financial services`). Institutional keeps `var(--mono)` on `.exp-id-badge` (`D98.4`).
- **Text links.** Stepper links (`← Prev`, `02 Next →`) and secondary actions (`Explore scenario`, `Reset view`, `Export CSV`, `All stages`, `Open <title> →`, `Export Briefing (.md)`) render as borderless text links: `border-color: transparent; background: transparent; box-shadow: none`, underline or ink weight on hover, `min-height: var(--target)`, visible `:focus-visible` ring. Exactly one solid primary CTA per surface keeps the `D98.4` ink treatment.
- **Typographic slicers.** On `Report` and `Detail` `.ip-ctls`, `.chip` option buttons are borderless text options (`border-color: transparent; background: transparent`), `var(--secondary)` ink. `[aria-pressed="true"]` shows bold `var(--ink)` plus `box-shadow: inset 0 -2px 0 currentColor` (or `var(--action)` on `commercial`); never fill alone. Group labels are `13px` sentence case above or left of their options. Hit area stays `>= 44x44 px`.
- **Dateline.** On business IDs `[data-tw-exec-summary="true"]` contains exactly `<stepLabel> · Synthetic snapshot in Microsoft Fabric · Read-only` (built in `src/twin-stage.mjs`; `<stepLabel>` is the existing scenario step label, for example `Payroll timing`). It contains no KPI figures, renders on one line at `13px` (`0.8125rem`) in `var(--secondary)`, `border: 0`, transparent background, ellipsis truncation with the full string in `title`, and stays visible (`visual-gate.mjs` Pass 10 `execVisible`). Technical IDs keep their existing summary text.
- **Parameter bar.** `.tw-command-deck` on business IDs: no border, no background, no shadow; slider and mode buttons as quiet typographic controls (borderless mode options per the slicer rule above), `13px` labels, one wrapping row. It must read visually lighter than the KPI figures.

### D99.3 Typography, two-tier action titles and one header per chart

**Scale (business IDs).**

| Element | Rule |
|---|---|
| Masthead `h1` (`.cover-compact h1`, Report/Board/Guide `h1`) | `font: 700 clamp(1.65rem, 2.3vw, 2.15rem)/1.18 var(--serif)`, `letter-spacing: -0.01em` |
| `.tw-kpi-val`, `.ip-board-kpi-val` | `clamp(1.75rem, 2.4vw, 2.25rem)`, `var(--serif)`, `font-variant-numeric: tabular-nums`, `padding-block: var(--md)` to `var(--lg)` |
| `.tw-kpi-label`, `.ip-board-kpi-label` | `13px` (`0.8125rem`), sentence case, `text-transform: none`, `letter-spacing: 0` |
| `.tw-kpi-sub`, `.ip-board-kpi-sub` | `13.5px` (`0.84375rem`), one line, `var(--secondary)` |
| `.tw-dash-title`, `.ip-finding-lead`, `.ip-board-finding-lead` | `700 clamp(1.25rem, 1.65vw, 1.55rem)/1.3 var(--serif)`, `max-width: 68ch` |
| `.ip-finding-sub`, `.ip-board-finding-sub`, `.tw-dash-sub` | `14.5px` (`0.90625rem`) `var(--sans)`, `line-height: 1.5`, `var(--secondary)`, `display: block`, `max-width: 68ch`, `margin-block-start: var(--sm)` |
| Table body cells (`.tw-dash-table`, `.ip-scroll table`, `.tw-desk-ledger`, `.wf-table`, `.fb` tables) | `14px` (`0.875rem`), `padding: 10px 14px` |
| Table headers | `12px` (`0.75rem`), tracked `0.04em`, `nowrap`; never `var(--micro)` |
| Exhibit kicker (`.tw-dash-kicker`, `.ip-exhibit-kicker`, `.wf-exhibit-kicker`) | `12px` tracked caps (the only uppercase text besides acronyms) |

No business text node below `12px` except SVG text, which keeps the `D98` floors (`>= 10.6px` desktop, `>= 9.5px` mobile).

**Two-tier finding (`src/industry.mjs`).** One shared helper `renderFinding(el, text, prefix)` (prefix `ip-finding` or `ip-board-finding`) used for the initial paint and every repaint (Report/Detail `paint`, Board slicer `change`):

- Split point: the first `.`, `!` or `?` followed by whitespace and then an uppercase letter, digit or currency sign (`€`, `£`, `$`), provided the lead is `>= 24` characters. No split point: the whole text goes in the lead and no sub element is emitted.
- Output: `<strong class="<prefix>-lead">LEAD</strong>` + the original separator whitespace as a text node + `<span class="<prefix>-sub">REST</span>`.
- Invariant: `el.textContent === text` exactly (before any appended `.ip-pbi-link`), so every existing finding assertion and the Markdown export stay byte-identical. `p.ip-finding[role="status"]` and `p.ip-board-finding` keep their element, class and role. Applies to all 22 experiences' DOM (harmless split), but the visual two-tier styling is business-scoped CSS.

**One header per chart (`src/twin-stage.mjs`).** On business IDs `paintDashboard` passes empty `title` and `subtitle` to the dashboard renderers (`renderDashBridgeSvg`, `renderDashBarsSvg`, `renderDashColumnsSvg` and siblings), so no `.tw-dash-svg-title` or `.tw-dash-svg-sub` text is drawn, and the top plot padding shrinks accordingly (no empty `35px` header band). The SVG keeps `role="img"` and an `aria-label` carrying the full title and subtitle. `.tw-dash-head` (`.tw-dash-title` + `.tw-dash-sub`) is the only visible header. Technical IDs and direct renderer calls with a title are unchanged.

### D99.4 Report, Detail, Board and Connected `01`

**Report and Detail.** On business IDs `.ip-out` is one column (`grid-template-columns: minmax(0, 1fr)` or block flow) in this order:

1. `.ip-exhibit-head` (kicker, two-tier finding).
2. `figure.ip-fig`, full column width, SVG `max-width: 100%`; on waterfalls and bar charts whose bars carry direct value labels, gridlines are drawn at `opacity <= 0.35` or omitted (labels carry the values).
3. `.ip-scroll` booktabs table, full width, always visible.
4. A quiet action line holding `[data-export-csv]` (`Export CSV` text link), always visible.
5. `<details class="ip-workbench-drawer">` with `<summary>Evidence tools</summary>`, closed by default, holding `.ip-evidence-bar` (filter `[data-evidence-filter]`, `.ip-row-count`, `.ip-filter-clear`), `section.ip-inspector[data-record-inspector]` and `details.ip-query-inspector`.
6. `footer.ip-exhibit-foot` (`Source:` line).

Filtering, sorting, row selection and inspector sync behave identically whether the drawer is open or closed. `D97` DOM invariants hold: `.ip-ask.nextElementSibling === .ip-depth` and `.ip-ask` -> `.ip-depth` -> `.ip-ctls` -> `.ip-out`. `.ip-depth` and `.ip-query-inspector` are unboxed (`D99.1`). Technical IDs keep the `D97.3` two-column `.ip-out` and `.ip-workbench` column.

**Board.**

- `.ip-board-kpi-sub` on business IDs is a context phrase of `<= 64` characters that never contains the panel's `result.finding` text (for example `2026-11 · Plan vs actual`, `Region · All · 12 tracked items`). `compactBoardKpi` (or a business branch beside it) builds it from period, selected slicer state and row counts, truncating at a word boundary with `…`. The full findings stay in the Exhibits below and in the Markdown export (`findings`). `.ip-board-kpi-val <= 28` characters (`D97`) still holds.
- `.ip-board-grid` is one column: `Exhibit 1 · Report` panel, then `Exhibit 2 · Detail` panel, each full width with the two-tier `.ip-board-finding`, slicers as borderless typographic selects (one `1px` bottom underline each, `nowrap` labels) and the `Source:` foot.
- `.ip-board-decision` and `.ip-pbi-preview` become unboxed editorial sections (serif `h2`, booktabs tables, no card fill or border) placed after the grid; `.ip-pbi-preview` sits inside a closed `<details>` titled `Power BI report pack`. `.ip-board-export-note` and every Board export hook stay.

**Connected `01` (`src/briefing.mjs`, `.fb*` in `src/gallery.css`).** Same reading column, `D99.3` scale and rule budget. Headline figures in `var(--serif)` with `tabular-nums` separated by whitespace; month and unit selectors as borderless typographic slicers; one booktabs variance table; the account-bar drill below `twinHost` moves into one open, unboxed editorial appendix titled `Appendix · Account detail` (no nested cards, no duplicate boxed headers). Hooks preserved: `.fb`, `#fb-month`, `.fb-refresh`, `[data-export-briefing="01"]`, `.fb-status`, `.fb-body`, `.fb-pick[data-kind]`, `.variance-pill`. No change to data, fetch or export logic.

**Stages 2-4 and Guide.** `.wf-card` drops outer box and shadow (top `2px` rule only), uses the `D99.3` table and title scale; `.wf-entity-strip` and `.wf-decide-form` controls follow `D99.2`. Guide headers follow the masthead and rule budget.

### Hard invariants

- Zero new `--*` custom properties; zero raw colours outside `src/tokens.css`; zero inline `style`, `style.setProperty` and `!important`; zero em dashes in code, copy and docs; zero new dependencies; zero CSS targeting `data-archetype="technical"`.
- Every control `>= 44x44 px` with a visible `:focus-visible` ring, including both new `summary` elements; Stage 1 primary visible controls `<= 32` (`D89b`); WCAG AA `>= 4.5:1` in both themes for `var(--secondary)` metadata, slicer text and dateline on all `visual-gate.mjs` routes. Report any failure; no colour substitution.
- `D98.1` Stage 1 DOM order (dateline, KPI strip, parameter bar, stage split) and every `D97` / `D98` hook stay.
- `src/sw.mjs` fallback `CACHE_NAME = 'fabric-demos-static-v1.13.0'`.

### Acceptance checks

- `powershell.exe -NoProfile -File .\scripts\check.ps1` green, with a new `tests/d99-editorial-folio.test.mjs` covering: business `.tw-stage-split[data-tw-split="companion"]` single-column CSS and no business `position: sticky` on `.tw-companion`; `details.tw-scope-drawer > .tw-side` on the 9 IDs and absent on `07` and `15`; dateline text matches `/^.+ · Synthetic snapshot in Microsoft Fabric · Read-only$/` with no digits from the KPI values; no `.tw-dash-svg-title` / `.tw-dash-svg-sub` in the Explore dashboard SVG on the 9 IDs while `aria-label` is non-empty, and still present on `07` and `15`; `renderFinding` split cases (multi-sentence, single sentence, decimal `€23.7k`, short lead `< 24`) with `textContent` equality; Report/Detail on a business ID: `.ip-scroll` and `[data-export-csv]` outside `details.ip-workbench-drawer`, `.ip-evidence-bar`, `.ip-inspector`, `.ip-query-inspector` inside it, `D97` order intact; Board `.ip-board-kpi-sub` `<= 64` chars and not containing the finding on the 9 IDs; CSS: business `border-inline-start` absent on `.tw-kpi` / `.ip-board-kpi`, `gap: var(--xl)` on `.tw-kpis`, business `max-width: 74rem`, borderless `.exp-id-badge` / `.exp-meta-pill` and `.ip-ctls .chip`; `CACHE_NAME` `v1.13.0`; `src/gallery.css` base `@media (width >= 1280px)` companion rule byte-identical to `v1.12.0`.
- `tests/d98-business-folio.test.mjs`: only the `D98.4` `CACHE_NAME` assertion changes (`v1.12.0` to `v1.13.0`); the rest stays. Any other existing assertion that encodes a superseded clause in the table above is listed to the developer before it is edited.
- `tests/d93-visual-archetypes.test.mjs`: developer approved 2026-12-31 (listed per the rule above, verified against `D99.1` and `D99.2`). Exactly these 10 assertions are updated, each replaced by an assertion of its `D99` value (never deleted or weakened), together with the `d98` `CACHE_NAME` change. Lines are at the time of approval; the selector is authoritative.

| # | Line | File, selector | Old value | New value (`D99` source) |
|---|---|---|---|---|
| 1 | 87 | `gallery.css` `.tw-dash-surface` | `border-block-start: 3px solid var(--ink)` | `2px solid var(--ink)` (`D99.1` rule 1) |
| 2 | 88 | `industry.css` `.ip-board-panel` | `border-block-start: 3px solid var(--ink)` | `2px solid var(--ink)` (`D99.1` rule 1) |
| 3 | 89 | `gallery.css` `[data-archetype="executive"] .tw-kpi` | `border-inline-start: 1px solid var(--border-subtle)` | no `border-inline-start` rule; `.tw-kpis` `gap: var(--xl)` (`D99.1`) |
| 4 | 90 | `industry.css` `[data-archetype="executive"] .ip-board-kpi` | `border-inline-start: 1px solid var(--border-subtle)` | no `border-inline-start` rule; `.ip-board-kpis` `gap: var(--xl)` (`D99.1`) |
| 5 | 96 | `gallery.css` `[data-archetype="executive"] .tw-dash-table thead th` | `2px solid var(--ink)` | `1.5px solid var(--ink)` (`D99.1` rule 3) |
| 6 | 103 | `gallery.css` `[data-archetype="commercial"] .tw-dash-surface` | `border-block-start: 3px solid var(--action)` | `2px solid var(--action)` (`D99.1` rule 1) |
| 7 | 104 | `industry.css` `[data-archetype="commercial"] .ip-board-panel` | `border-block-start: 3px solid var(--action)` | `2px solid var(--action)` (`D99.1` rule 1) |
| 8 | 120 | `gallery.css` `[data-archetype="institutional"] .tw-dash-tabs` | `border-bottom: 2px solid var(--border-strong)` | `1px solid var(--border-subtle)` (`D99.1` rule 2) |
| 9 | 154-155 | `gallery.css` `main[data-archetype="executive"] .chip:not([data-pbi-page]):not([aria-pressed="true"]):not([aria-current="page"])` | `border-color: var(--border-strong); background: var(--surface)` | `border-color: transparent; background: transparent` (`D99.2` borderless controls and slicers; `D99.1` "every other border is `0`"); text colour follows `D99.2` |
| 10 | 163 | `industry.css` `main[data-archetype="institutional"] .ip-pbi-tabs` | `border-bottom: 2px solid var(--border-strong)` | `1px solid var(--border-subtle)` (`D99.1` rule 2, Board `[data-pbi-page]` track) |

  All other `d93` assertions stay, including the `2px` / `4px` chrome radius, the `inset 0 -3px 0` active-tab underlines and the `border-inline: 0` table rules. Any further conflict found in an existing test is listed to the developer before it is edited.
- `scripts/visual-gate.mjs` Pass 10: technical routes keep `companionSideBySide`; business routes (`BUSINESS_FOLIO_IDS`) require `companionStacked` (`cr.width > 0 && cr.top >= sr.bottom - 2`) instead. Plus a fold measurement of `.tw-dash-surface` top (`<= 580px` at `1440x900`, `<= 560px` at `1366x768`) on the 9 IDs.
- `qa` local preview screenshots of `01`, `12` and `10` (`explore`, `report`, `board`) and `07` (technical control) at `1366x768` light and `1920x1080` dark, plus `01` Connected briefing. Reviewer counts visible rules and boxes above the first table on `01` `explore`: at most `5` (`.exp-hero-surfaces` baseline, `.wf-rail` baseline, Exhibit 1 top rule, `.tw-dash-tabs` baseline, table `thead` rule), excluding `.is-alert` rules and focus rings. No push, deploy or tag before owner approval of the local preview.

## D98 | v1.12.0 End-to-End McKinsey / BCG Executive Folio Across All 9 Business Experiences

Approved 2026-12-30 ([D98](DECISIONS.md), `scope=all_9_business`, `delegation=approve_opus_and_sonnet`, `releaseAndDeploy=push_and_deploy_all`, `f64Action=keep_active`, branch `feat/d98-v1-12-0-mckinsey-executive-reports`, target `v1.12.0`). Owner feedback after `v1.11.0`: "much better, do the mckinsey treatment to all exevutive reports", with a dark-mode screenshot of `#/executive/explore` at `scrollY=720` that still reads as a web app. `D98` carries the `D97` exhibit register end-to-end through `Explore` Stages 1-4, Companion Schedules, the Scope Index, Connected `01` (`briefing.mjs`), `Board`, `Report`, `Detail` and `Guide` headers on the 9 business experiences. Readers: `coder`, `tester`, `reviewer` and `qa`.

### Scope

| Archetype | IDs | Folio accent |
|---|---|---|
| `executive` | `01`, `02`, `06`, `19` | Classic Boardroom Ink Folio |
| `commercial` | `12`, `21` | Merchandising Economics Folio |
| `institutional` | `10`, `11`, `13` | Public & Clinical Dossier Folio |
| `technical` | `03, 04, 05, 07, 08, 09, 14, 15, 16, 17, 18, 20, 22` | Out of scope, unchanged (includes dashboards `07`, `15` and all `11` 3D twins) |

- JS: export `BUSINESS_FOLIO_IDS` from `src/catalogue.mjs`, derived from `ARCHETYPE_BY_ID` as every ID whose archetype is not `technical` (frozen, exactly the 9 IDs above, never a hand-typed second list). Business-only behaviour checks `BUSINESS_FOLIO_IDS.includes(id)` or `archetypeFor(id) !== 'technical'`.
- CSS: scope with `main:is([data-archetype="executive"], [data-archetype="commercial"], [data-archetype="institutional"])` (shared folio grammar) or a single archetype selector (accents). Never write `data-archetype="technical"` in any CSS file.

### Diagnosed defects

| # | Defect | Fix section |
|---|---|---|
| 1 | Five stacked chrome boxes (`.cover-compact`, `.wf-rail`, `.tw-command-deck`, `.tw-exec-summary`, `2x2` `.tw-kpis`) push Exhibit 1 to `y = 830px` at `1440x900` and `1366x768` | `D98.1` |
| 2 | ALL-CAPS `.tw-dash-title` and SVG titles, dashed `.tw-dash-period` / `.tw-dash-provenance` pills, tinted `.tw-dash-takeaway` alert, cyan or peach total pillars (`tone` on `isTotal` in `01, 06, 12, 21`), `rx="3"` / `rx="4"` bars, monospace `.tw-dash-pill` badges | `D98.2` |
| 3 | Companion, Scope Index (6 large stacked `[data-node-row]` cards), Stages 2-4 and Connected `01` keep SaaS card chrome | `D98.3` |
| 4 | `D93` `commercial` (16px bento, capsule tabs, tinted 12px KPI boxes) and `institutional` (folder-index tabs, vertical spreadsheet borders) read as SaaS, not folio | `D98.4` |

### D98.1 Folio masthead and above-the-fold hierarchy (`src/twin-stage.mjs`, `src/workflow-workbench.mjs`, `src/gallery.css`)

Stage 1 order on the 9 business experiences, top to bottom (DOM order, so reading and focus order match the visual order; no CSS `order` reshuffle):

1. **Masthead** `.cover-compact`: one compact folio line (kicker, serif `h1`, ID reference) with no tall padding.
2. **Folio tab bar** `.wf-rail`: flush editorial tabs on a single `1px` base hairline; active stage carries the archetype underline (`D98.4`). No segmented container, no fill, no shadow. Every tab keeps `min-height: var(--target)`.
3. **Dateline** `[data-tw-exec-summary="true"]`: stays visible (`visual-gate.mjs` Pass 10 `Boolean(exec && isVis(exec))`) as a single-line running head (`var(--caption)`, transparent background, bottom `1px solid var(--border-subtle)`). Long text truncates with `text-overflow: ellipsis` and keeps the full string in `title`; never hidden.
4. **KPI strip** `.tw-kpis`: unboxed hairline columns, `4` across in one row at `>= 900px`, `2x2` from `600px` to `899px`, `1` column below `600px`. Values in `var(--serif)` with `tabular-nums`; columns separated by `border-inline-start: 1px solid var(--border-subtle)` (first has none); no card background tint, radius or shadow. `.is-alert` keeps `border-block-start: 3px solid var(--comparison)` and its text label.
5. **Exhibit parameter bar** `.tw-command-deck`: slider, mode buttons and `details[data-tw-compare-camera="true"]` (`Compare scenarios`) in one wrapping inline row of compact hairline controls (`min-height: var(--target)`), no box background, no `120px` two-row height.
6. **Exhibit spread** `.tw-stage-split` with Exhibit 1 (`.tw-dash-surface`) and Exhibit 2 (`D98.3`).

Fold budget: the top edge of `.tw-dash-surface` sits at `y <= 360px` (document coordinates, `scrollY = 0`) at `1440x900` and `1366x768` on all 9 business experiences, light and dark. If a route cannot meet it without hiding a required control, the implementer reports the measured value to the developer; no control is hidden or removed to pass.

### D98.2 Exhibit 1 surface, action titles, bridge anchors and booktabs tables

- **Kicker and title:** `.tw-dash-kicker` reads `EXHIBIT 1 · <DOMAIN KICKER>` (uppercase tracked caption). `.tw-dash-title` and `.tw-dash-svg-title` are sentence case in `var(--serif)` (`Group consolidation & variance bridge · 2026-11`). Remove `text-transform: uppercase` from these titles in the business scope; where the source string itself is authored in capitals for the 9 IDs, rewrite the string in sentence case (acronyms such as `MTM`, `KPI`, `EBITDA` stay upper). Technical title strings are not edited.
- **Metadata:** `.tw-dash-period` and `.tw-dash-provenance` render as inline folio metadata: `border: 0`, transparent background, separated by a `1px solid var(--border-subtle)` inline divider or `·`. No dashed or boxed pills. `institutional` keeps `var(--mono)` on `.tw-dash-provenance` (`D98.4`).
- **Action title:** `.tw-dash-takeaway` is a McKinsey action title: lead sentence in `var(--serif)`, transparent background, no `inset 2px 0 0 var(--action)` bar, bottom `1px solid var(--border-subtle)` hairline. Keeps any existing `role` and text.
- **Bridge anchors (`renderDashBridgeSvg`):** a pillar with `isTotal: true` always gets tone `neutral` (deep ink in light, neutral slate in dark), ignoring any `c.tone`. Remove `tone: 'action' | 'warn'` from `isTotal` steps in the `01`, `06`, `12` and `21` scenario data. `--action` and `--comparison` stay reserved for intermediate favourable and adverse steps. The coder confirms with a test that `07` and `15` have no `isTotal` pillar whose rendering changes; if one does, report before merging.
- **Corners:** `renderDashBarsSvg`, `renderDashColumnsSvg` (`src/twin-stage.mjs`) and Stage 2 `bars` (`src/workflow-workbench.mjs`) emit `rx="1"`. This closes an unimplemented `D97.5` rule already approved for all 2D charts.
- **Status text:** `.tw-dash-pill` in the business scope is typographic status text: `var(--sans)`, `border: 0`, transparent fill, semantic ink weight plus a small leading indicator glyph or `2px` inline rule in the semantic token. The word (`Adverse`, `Favourable`, `Locked (< 5)`, `Excluded (>30d)`) always remains, so colour is never the only signal.
- **Surface:** `.tw-dash-surface` has a top `3px` folio rule (accent per `D98.4`), no outer box border, `var(--shadow-xs)` or none. `.tw-dash-table` keeps the `D97.3` booktabs table (`border-top: 2px solid var(--ink)`, row hairlines, `border-inline: 0`, `nowrap` headers and numbers).

### D98.3 Supporting schedule, Scope Index, Stages 2-4 and Connected `01`

- **Two-column spread:** `.tw-stage-split[data-tw-split="companion"]` keeps Exhibit 1 and `[data-tw-companion="true"]` side by side at `>= 1280px` (`visual-gate.mjs` Pass 10 `cr.left >= sr.right - 4`), columns `minmax(0, 1.55fr) minmax(0, 1fr)` (or `minmax(0, 1fr) var(--sheet)`). The right column is `Exhibit 2 · Supporting schedule` (or `Exhibit 2 · Rehearsal`): `.tw-companion`, `.tw-desk-card` and `.tw-companion-card` get the top `3px` folio rule, serif heading, hairline toolbar and a booktabs `.tw-desk-ledger`. Below `1280px` the spread stacks, Exhibit 1 first.
- **Scope Index:** `.tw-side` becomes two parts side by side at `>= 1100px`, stacked below: (a) `Scope index` (taxonomy label as a tracked caption, `.tw-node-list` as a compact `2` to `3` column grid of hairline index rows: label left, figure right, no card fill or shadow); (b) `Selected line item` (`.tw-inspector` as a hairline `<dl>` appendix note with a `Source:` line). Every `[data-node-row]` stays a visible `button` with a `>= 44x44 px` hit area, `aria-pressed` selection and a visible `:focus-visible` ring (`tests/d92-ui-dashboards.test.mjs`, `visual-gate.mjs` Pass 7 and 8). Selection is shown by an accent inline-start rule plus weight, not fill alone.
- **Stages 2-4** (`src/workflow-workbench.mjs`, `src/gallery.css`): `Analyze`, `Rehearse` and `Decide` cards (`.wf-card`) carry kickers `EXHIBIT 2`, `EXHIBIT 3` and `EXHIBIT 4`, a top `3px` folio rule, `var(--serif)` `h3`, booktabs `.wf-table`, an editorial `.wf-entity-strip` (inline hairline index, no chips with fill) and `.wf-decide-form` as a quiet ruled form (labels above, hairline inputs, ink primary). Stage 2 waterfalls draw `is-start` and `is-total` bars as neutral ink anchors.
- **Connected `01`** (`mountBriefing`, `src/briefing.mjs`, `.fb*` in `src/gallery.css`): serif headline figures with `tabular-nums`, hairline month and unit slicers, booktabs variance rows and `.variance-pill` as typographic status text (as `.tw-dash-pill`). Preserve every hook: `#fb-month`, `.fb-refresh`, `[data-export-briefing="01"]`, `.fb-status`, `.fb-body`, `.fb-pick[data-kind]`, `.variance-pill`. Style changes only; no change to data, fetch or export logic.
- **Board, Report, Detail and Guide headers:** `.ip-board-panel`, `.industry` and Guide `.cover` take the same folio rule, serif display heading and flush underline tabs per `D98.4`. All `D97.3` and `D97.4` DOM and content rules stay.

### D98.4 One folio grammar, three accents (narrowly supersedes parts of `D93`)

Shared by all 9 business experiences:

- `var(--serif)` on `h1`, `h2`, `.tw-dash-title`, `.tw-dash-svg-title`, `.tw-kpi-val`, `.ip-board-kpi-val`, `.ip-board-panel h2`, `.tw-companion h3`, `.tw-desk-title`, `.wf-card h3` and Home `article h3`.
- Top `3px` folio rule on `.tw-dash-surface`, `.tw-desk-card`, `.tw-companion-card`, `.ip-board-panel` and `.wf-card`.
- Unboxed hairline KPI columns (`.tw-kpis`, `.ip-board-kpis`), flush underline tabs (`.tw-dash-tab`, `[data-pbi-page]`, `.wf-stage-tabs`, `.wf-rail`), open booktabs tables with `border-inline: 0`.

| Accent | `executive` (`01, 02, 06, 19`) | `commercial` (`12, 21`) | `institutional` (`10, 11, 13`) |
|---|---|---|---|
| Geometry tokens | `--card: 2px; --ctl-radius: 2px; --tight: 2px` (unchanged) | `--card: 2px; --ctl-radius: 2px; --tight: 2px` (was `16px / var(--pill) / 8px`) | `--card: 4px; --ctl-radius: 4px; --tight: 2px` (unchanged; keeps the dossier's slightly softer corner) |
| Folio top rule | `3px solid var(--ink)` | `3px solid var(--action)` | `3px solid var(--ink)` |
| Active tab | `inset 0 -3px 0 var(--ink)` | `inset 0 -3px 0 var(--action)` | `inset 0 -3px 0 var(--action)` |
| Primary CTA | solid `--ink` on `--surface` | solid `--ink`, `2px` corners (was capsule) | solid `--ink`, `4px` corners |
| Signature | Ink ledger, ink underline | Action-coloured exhibit rules, airier ledger (`padding-block: var(--sm)` kept) | `inset 4px 0 0 var(--action)` dossier spine on `.cover-compact`, `.ip-finding`, Home `article .card-body`; `var(--mono)` on `.exp-id-badge` and `.tw-dash-provenance`; `2px solid var(--border-strong)` tab-track base rule |

Superseded `D93` rules (business scope only):

- `commercial`: `16px` card radius, `var(--pill)` control radius and capsule buttons (Home `Open` included), `8px` tight radius, `12px` tinted KPI boxes (`color-mix(... 5% ...)`), recessed pill-track `.tw-dash-tabs` and `.wf-stage-tabs` (`border-radius: var(--pill)` and `16px`), `--surface` filled active capsule. Replaced by the shared grammar and commercial accent.
- `institutional`: folder-index tabs (`border-radius: 4px 4px 0 0`, `inset 0 3px 0 var(--action)`, canvas-filled inactive `[data-pbi-page]`), vertical cell borders (`border-inline: 1px solid var(--border-subtle)` on `.tw-dash-table` and `.ip-scroll`, also kept by `D97.3`), and the spine on `.tw-kpi` and `.ip-board-kpi` (KPIs become hairline columns; `.is-alert` uses the `3px` comparison top rule).
- Everything else in `D93` stays, including the archetype map, `--serif`, executive rules, institutional spine on `.cover-compact`, `.ip-finding` and Home `.card-body`, mono references, the `2px` / `4px` chrome radius on `CHROME`, and the technical exclusion.

### Hard invariants

- Zero new `--*` custom properties; archetype blocks reassign only `--card`, `--ctl-radius` and `--tight`. Zero raw `#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()` outside `src/tokens.css`; zero inline `style`, `style.setProperty` and `!important`; zero em dashes in code, copy and docs.
- Zero CSS targeting `data-archetype="technical"`. Technical routes (`03, 04, 05, 07, 08, 09, 14, 15, 16, 17, 18, 20, 22`) render identically to `v1.11.0` except the `rx="1"` corner already approved by `D97.5`.
- All `D97` invariants hold: `.ip-ask.nextElementSibling === .ip-depth`, `.ip-ask` -> `.ip-depth` -> `.ip-ctls` -> `.ip-out`, `.ip-board-kpi-val <= 28` characters, `.ip-board-export-note`, Board KPI copy restrictions, `//` broken-axis rules.
- Every control `>= 44x44 px` with a visible focus ring; Stage 1 primary visible controls `<= 32` (`D89b`); companion side by side at `>= 1280px`; SVG text `>= 10.6px` desktop and `>= 9.5px` mobile; WCAG AA `>= 4.5:1` in both themes on all `451` `visual-gate.mjs` routes, including status text, `.tw-dash-period` metadata and `--action` underlines on `--surface`. If an accent fails contrast, the implementer reports it; no colour substitution.
- `src/sw.mjs` fallback `CACHE_NAME = 'fabric-demos-static-v1.12.0'`.

### Acceptance checks

- `powershell.exe -NoProfile -File .\scripts\check.ps1` green, with `tests/d93-visual-archetypes.test.mjs` updated only for the superseded assertions listed in [D98](DECISIONS.md) and a new `tests/d98-business-folio.test.mjs`: `BUSINESS_FOLIO_IDS` equals the 9 IDs; Stage 1 DOM order per `D98.1` for the 9 IDs and unchanged for `07` and `15`; no ALL-CAPS dashboard title (`>= 4` letters, excluding listed acronyms) on the 9 IDs; `isTotal` bridge pillars render `is-neutral`; `rx="1"` in the three renderers; Connected `01` hooks present; shared folio selectors present; no `technical` selector; `CACHE_NAME` value.
- `visual-gate.mjs` over all `451` routes, plus a fold measurement of `.tw-dash-surface` top `<= 360px` at `1440x900` and `1366x768` on the 9 IDs.
- `qa` screenshots of `01`, `12` and `10` (`explore`, `board`, `report`) and `07` (technical control) at `1366x768` light and `1920x1080` dark; the three accents stay distinguishable in greyscale and the four `D93` registers remain distinct.

## D96 & D97 | v1.11.0 Classic McKinsey / BCG Editorial Exhibits & Gallery Hygiene

Approved 2026-12-30 (owner scope: `exhibitStyle=mckinsey_editorial_folio`, `surfaceScope=all_report_and_2d_charts`, `releaseAndDeploy=push_and_deploy_all`, `f64Action=keep_active`, branch `feat/d96-v1-11-0-consulting-reports`, target `v1.11.0`). `D97` restyles every `Report`, `Detail` and `Board` surface across all `22` experiences plus the 2D `Explore` dashboard and analytical charts as Classic McKinsey / BCG editorial exhibits. `D96` removes dead Home CSS and stale `README.md` copy left after `D95`. The `11` 3D spatial twins (`SPATIAL_3D_IDS`) are out of scope and stay unchanged. Readers: `coder`, `tester`, `reviewer` and `qa`.

Exhibit register: action title, `EXHIBIT` kicker, `//` axis-break bridges, muted slate with one focal accent, hairline ruled tables and a `Source:` footnote. Builds on `D93` archetypes; never replaces them.

### Diagnosed defects (screenshots `01-executive-report.png`, `01-executive-board.png`, `04-plant-report.png`, `07-ml-report.png`, `19-reinsurance-explore.png`, `21-retail-explore.png`)

| # | Defect | Root cause | Files |
|---|---|---|---|
| 1 | Waterfall variance steps render as `1px` hairlines with `▼`/`▲` glyphs and long vertical sticks | `waterfall()` pushes `[0, step.value]` for `step.total`, so `low <= 0` and `truncated` is `false`; deltas (`-€78.8` to `-€503.5`) against `Plan = €23.7k` / `Actual = €22.8k` fall below `2.5%` of plot height | `src/industry-visuals.mjs`, `src/twin-stage.mjs`, `src/workflow-workbench.mjs` |
| 2 | Coarse geometry and thick web-app strokes | SVG `viewBox` width `W = 420` scales labels up and strokes thicken at desktop column width | `src/industry-visuals.mjs`, `src/industry.css` |
| 3 | SaaS chrome instead of exhibit hierarchy | Alert banner, boxy pill cluster, unframed chart and boxed table | `src/industry.mjs`, `src/industry.css` |
| 4 | Board slicer labels wrap mid-word (`Mon/th`, `Regi/on`, `Chan/nel`); `.ip-board-kpi-val` holds 140-character prose | No `nowrap`; KPI value receives the narrative sentence | `src/industry.mjs`, `src/industry.css` |
| 5 | Explore 2D charts use mono ALL-CAPS headers, the same invisible bridge steps, and tables wrapping mid-word (`Ringfe/nce`, `Verifie/d`) | Technical styling on `.tw-dash-svg-title` / `.tw-dash-svg-sub`; same waterfall scale logic | `src/twin-stage.mjs`, `src/workflow-workbench.mjs`, `src/gallery.css` |
| 6 | Dead CSS and stale copy after `D95` | `.surface-switch`, `#cards.is-matrix`, `.arch-matrix` remain; `README.md` still names `Home Architecture Matrix` | `src/gallery.css`, `README.md`, `src/sw.mjs` |

### D97.1 Broken-axis bridge (`//` scale break)

Applies to `waterfall()` in `src/industry-visuals.mjs`, `renderDashWaterfallSvg` in `src/twin-stage.mjs` and `wf-chart-svg` with `archetype === 'waterfall'` in `src/workflow-workbench.mjs`. One shared, deterministic rule:

- Total pillars are steps with `step.total` or `kind === 'start' | 'total'`. Let `minTotal` and `maxTotal` be their smallest and largest values; let `floatSpan` be the range covered by all intermediate (non-total) step floats.
- Break condition: `minTotal > 0` and `floatSpan < 0.45 * maxTotal`. If false, render the full axis from zero (no break, no hidden truncation).
- When broken: compute `focusFloor` and `focusCeil` from the intermediate float range plus a fixed padding, compress the stem below `focusFloor` into a fixed compact base band, and draw crisp `//` parallel break ticks across each total pillar and across the y-axis. The active range `[focusFloor, focusCeil]` gets `>= 62%` of plot height.
- The same input always yields the same geometry; the break is visible, never a silent rescale.
- Value labels are signed tabular numbers (`+` and `−`); drop the `▼`/`▲` triangles.
- Step connectors: `1px` dashed, `stroke-dasharray: 3 2`.
- Bars square-cornered (`rx="0"` or `rx="1"`). Total pillars use muted neutral ink (`bar-t`); secondary steps use restrained slate; `--action` and `--comparison` are reserved for material positive and adverse drivers.
- Value labels never collide; if two would overlap, the smaller one moves outside the bar or is omitted from the plot and stays in the table.

### D97.2 Chart geometry for all 11 primitives (`src/industry-visuals.mjs`, `src/industry.css`)

- `viewBox` width changes from `420` to `640` so SVG labels authored at `11.5` to `12.5px` render at natural editorial scale on desktop and half-page columns, never inflated to about `20px`, and still meet the `visual-gate.mjs` effective floor (`>= 10.6px` desktop, `>= 9.5px` mobile).
- Shared: hairline horizontal reference rules (`1px`, `--border-subtle`), crisp `1.5px` solid baseline (`--ink`), no outer SVG border box.
- `lines`: focal series `2px` in `--action`; peer series `1.25px` in `--secondary` (or `color-mix` of existing tokens) with distinct dash patterns so peers read as calm context; endpoint markers `r="3.5"` (hollow or filled); direct right-margin series callouts instead of a separate legend.
- `hbars`, `columns`, `strips`, `pareto`, `hstack`: square consulting corners; crisp target tick or benchmark callout (`Target`, `Ceiling`); a `5x5`, `1px` diagonal hatch for `Unknown`, `< 5` suppressed and below-target marks.
- `heat`: matrix with `2px` cell gutters; quiet monochrome ink-to-action ramp (`hl1` to `hl4`); `2px` `--ink` frame on the reference cell; `Unknown` cells hatched with a `?`.
- `dumbbell`, `timeline`, `tiles`: clean editorial markers, clear typographic hierarchy and an inline legend key.
- Unknown and suppressed values stay hatched and are never coerced to zero.

### D97.3 Five-part consulting exhibit (`src/industry.mjs`, `src/industry.css`)

Replaces the alert banner, pill cluster, unframed chart and boxed table on every connected `Report` and `Detail` view. DOM order `.ip-ask` -> `.ip-depth` -> `.ip-ctls` -> `.ip-out` is unchanged.

1. **Question and compact slicer bar.** `h2.ip-ask` is followed immediately by `details.ip-depth` (`.ip-ask.nextElementSibling === .ip-depth`, `tests/depth-view.browser.mjs`). Closed `.ip-depth` is a compact inline disclosure labelled `Explore scenario` with `min-height: var(--target)`; no full-width grey box until `[open]`. `.ip-ctls` is a horizontal parameter strip of compact `1px` hairline or underline slicer chips with `min-height: var(--target)`, `min-width: var(--target)` and `white-space: nowrap` labels.
2. **Exhibit header and action title.** Inside `.ip-out`: a top `2px solid var(--ink)` exhibit rule; an uppercase tracked kicker `span.ip-exhibit-kicker` reading `EXHIBIT 1 · <VIEW NAME>`; then `p.ip-finding[role="status"]` as the action title (`strong` in `var(--serif)` at editorial lead scale, transparent background, bottom `1px solid var(--border-subtle)` hairline). Exception: `main[data-archetype="institutional"] .ip-finding` keeps `box-shadow: inset 4px 0 0 var(--action)` (`tests/d93-visual-archetypes.test.mjs`).
3. **Exhibit body.** `Exhibit 1A` chart and `Exhibit 1B` ruled table, side by side at `>= 1100px`, stacked below. The table is an open booktabs layout: `.ip-scroll` with `border: 0`, `border-top: 2px solid var(--ink)`, `border-bottom: 1px solid var(--ink)`; `main[data-archetype="institutional"] .ip-scroll` keeps `border-inline: 1px solid var(--border-subtle)` (`D93.3`). `thead th` uppercase tracked with `border-bottom: 1px solid var(--ink)`; row hairlines `1px solid var(--border-subtle)`; numbers right-aligned with `tabular-nums`. `button.ip-drill` becomes an editorial drill link: ink text, subtle `→` or `↗` affordance and a bottom hairline instead of a boxed `.chip`, still `min-height: var(--target)`.
4. **Source and footnote bar.** `footer.ip-exhibit-foot` with a clean top rule: `Source: <model.source> · <result.period>. Unknown and suppressed cells are shown hatched and never coerced to zero.` The `<small>` inside `.ip-finding` stays concise or in sync, so `.ip-finding.textContent` remains meaningful for `tests/industry-pages.browser.mjs`.
5. **Compact workbench footer.** `.ip-evidence-bar` (`Filter`, row count, `Export CSV`), `.ip-inspector` and `.ip-query-inspector` read as quiet secondary appendix drawers, not competing cards.

### D97.4 Executive Board (`#/<slug>/board`, `src/industry.mjs`, `src/industry.css`)

- `.ip-board-slicer-lbl` and its `span` use `white-space: nowrap`; `.ip-board-slicers` wraps whole slicers with flex wrap, never mid-word.
- `.ip-board-kpi-val` holds a concise headline figure and period of `<= 28` characters (for example `2026-11 · −€837`); the narrative moves to `.ip-board-kpi-sub`. No prose sentence in the value.
- The `4` `.ip-board-kpis` cards stay free of `PBIR`, `Direct Lake`, `evidence rows` and `Decision records` (`tests/d89-v18-practitioner-polish.test.mjs`).
- `p.ip-board-export-note[data-board-export-note="true"]` is preserved with its current text (`3 pages · 16 visuals` or `15 visuals`).
- The two Board panels (`Report`, `Detail`) are framed as `EXHIBIT 1` and `EXHIBIT 2` with serif action titles, the compact slicer strip and a `Source:` footnote.

### D97.5 Explore 2D charts (`src/twin-stage.mjs`, `src/workflow-workbench.mjs`, `src/gallery.css`)

- Scope: Stage 1 `surfaceMode: 'dashboard'` (`tw-dash-surface`, `tw-dash-svg`: `renderDashWaterfallSvg`, `renderDashBarsSvg`, `renderDashColumnsSvg`, `renderDashTable`) and Stage 2 `wf-chart-svg` (all 5 analytical archetypes). The `11` `SPATIAL_3D_IDS` twins are untouched.
- `.tw-dash-svg-title` and `.tw-dash-svg-sub` drop `var(--mono)` and ALL-CAPS for an editorial `var(--serif)` title and `var(--sans)` unit subtitle.
- Waterfalls follow `D97.1`. Bars use `rx="1"`; reference gridlines are subtle `1px`; value labels never collide.
- `.tw-dash-table` follows the `D97.3` ruled table and never wraps mid-word (`white-space: nowrap` on header and status cells, horizontal scroll inside the table container when needed).

### D96 Gallery hygiene

- `src/gallery.css`: delete every `.surface-switch`, `#cards.is-matrix` and `.arch-matrix` selector (dead since `D95`).
- `README.md`: remove `Home Architecture Matrix` references; describe the Photography-only Home gallery (`D95`) and the editorial exhibits (`D97`).
- `src/sw.mjs`: fallback `CACHE_NAME` becomes `'fabric-demos-static-v1.11.0'`.

### Hard invariants

- Zero new `--*` custom properties in `src/tokens.css`; `tests/d93-visual-archetypes.test.mjs` enforces the exact token set.
- Zero raw `#hex`, `rgb()`, `rgba()`, `hsl()` or `hsla()` outside `src/tokens.css`. Zero inline `style` attributes and zero `style.setProperty`.
- Zero CSS rules targeting `data-archetype="technical"`. All `D93.3` and `D93.5` selectors in `src/gallery.css` and `src/industry.css` stay, as does the `D55` base `.industry` (`var(--border-subtle)`, `var(--shadow-sm)`).
- Connected Reports keep `.ip-ask` -> `.ip-depth` -> `.ip-ctls` -> `.ip-out` (`tests/depth-view.browser.mjs`).
- Every hit target `>= 44x44 px` (`D60`). Rendered SVG text `>= 10.6px` desktop and `>= 9.5px` mobile (`visual-gate.mjs`). Stage 1 primary visible controls `<= 32` (`D89b`).
- WCAG AA contrast `>= 4.5:1` in light and dark themes on all `451` `visual-gate.mjs` routes, including hatched marks, muted peer series and `//` break ticks against their background.
- Writing: plain English, ISO 8601 dates, no em dashes (use colons, semicolons, parentheses, ASCII `-` or `·`), `check-sanitized.mjs` clean.

### Acceptance checks

- `powershell.exe -NoProfile -File .\scripts\check.ps1` green, including `d93`, `d89`, `depth-view` and `industry-pages` tests.
- New deterministic tests: break condition true and false cases, `>= 62%` focus band, `//` ticks present only when broken, no `▼`/`▲` glyphs, signed labels; `viewBox` width `640`; `.ip-exhibit-kicker` and `footer.ip-exhibit-foot` present on every connected Report; `.ip-board-kpi-val` `<= 28` characters on all `22` Boards; dead selectors absent; `CACHE_NAME` value.
- `visual-gate.mjs` over all `451` routes and `qa` screenshots of the six diagnosed views at desktop and mobile in both themes.

## D95 | v1.10.2 Photography-Only Home Gallery

Approved 2026-12-30 ([D95](DECISIONS.md), `releaseAndDeploy=push_and_deploy_all`, `f64AfterDeploy=keep_active`, `approveReviewDelegation=true`, branch `feat/d95-v1-10-2-photography-only`, target `v1.10.2`). Supersedes the Home `Preview style` switcher (`3D Blueprints`, `Photography`, `Matrix`) in `D53` and `D79`:

- `Home` (`#/` in `src/app.mjs`) renders only the `Photography` card grid (`./photos/<id>.webp` with `fetchpriority="high"` on the top row and `loading="lazy" fetchpriority="low"` below the fold) with zero `.surface-switch` or `[data-visual-mode]` controls.
- `.hero-tools` holds only the `/` quick-focus `Search experiences` field above the collapsible `Filter (22)` drawer, reducing above-the-fold control clutter while preserving all `D93` Home card archetype accents and Guided Demo Tours.

## D93 | v1.10.0 Distinct Visual Archetypes Beyond Hue

Approved 2026-12-30 ([D93](DECISIONS.md), `archetypeModel=four_archetypes`, `surfaceCoverage=experience_plus_home_accents`, `releaseAndDeploy=deploy_all_and_open`, `approveDelegation=true`, branch `feat/d93-v1-10-0-visual-archetypes`, target `v1.10.0`). Owner request: the experiences' boxes, buttons and tabs look too much alike; make them distinct beyond hue, make executive experiences look executive, and keep technical experiences as they are. Readers: `coder`, `tester`, `reviewer` and `qa`.

Each experience maps to exactly one archetype. The archetype changes typography, geometry, elevation, KPI, tab, button and table treatment. Hue still comes from the existing industry accent; archetypes never introduce new colours.

### Archetype map (`ARCHETYPE_BY_ID` and `archetypeFor(id)` in `src/catalogue.mjs`)

| Archetype | IDs | Count | Register |
|---|---|---|---|
| `executive` | `01` Executive Briefing, `02` HR Reporting, `06` Commodity Purchasing & MTM, `19` Catastrophe Reinsurance Tower | 4 | Executive Boardroom Folio |
| `commercial` | `12` Retail Profitability, `21` Retail Omni-Channel Markdown & Inventory | 2 | Commercial & Retail Studio |
| `institutional` | `10` Hospital Capacity, `11` Defence Sustainment, `13` Civic Notice & Evidence Audit | 3 | Civic, Clinical & Sustainment Dossier |
| `technical` | `03, 04, 05, 07, 08, 09, 14, 15, 16, 17, 18, 20, 22` | 13 | Technical, Engineering & Spatial Ops (unchanged) |

- `ARCHETYPE_BY_ID` covers all `22` IDs exactly once; `archetypeFor(id)` returns one of the four strings and throws a clear error for an unknown ID (no silent default).
- Archetype is independent of `surfaceMode`: `07` and `15` are dashboards but stay `technical`, so their current chrome is unchanged.

### `executive`: Executive Boardroom Folio

Editorial board-pack register (Financial Times, consulting folio, Strada close pack).

- **Typography:** add one token at `:root` in `src/tokens.css`: `--serif: Georgia, "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif`. Under `[data-archetype="executive"]` apply `font-family: var(--serif)` to `h1`, `h2`, `.tw-dash-title`, `.tw-kpi-val`, `.ip-board-kpi-val` and `.industry h1`; on `Home`, to `article[data-archetype="executive"] h3`. Body, labels, captions, tables and controls keep `var(--font)`. KPI values keep `font-variant-numeric: tabular-nums`.
- **Geometry and elevation:** `[data-archetype="executive"] { --card: 2px; --ctl-radius: 2px; --tight: 2px; }`. Paper-folio top rule `border-block-start: 3px solid var(--ink)` on `.cover-compact`, `.tw-dash-surface`, `.industry` and `.ip-board-panel`. Elevation drops to `var(--shadow-xs)` on these surfaces.
- **Unboxed folio KPIs:** `.tw-kpis` and `.ip-board-kpis` render as editorial columns. Each `.tw-kpi` / `.ip-board-kpi` has `background: var(--surface)`, no box border, no radius, no shadow, and `border-inline-start: 1px solid var(--border-subtle)` (first column has none). `.tw-kpi.is-alert` uses a crisp `border-block-start: 3px solid var(--comparison)` and keeps its text alert label (colour is never the only signal).
- **Flush folio tabs:** `.tw-dash-tab` and `[data-pbi-page]`: `background: transparent`, `border-color: transparent`, no radius. Active (`[aria-selected="true"]` or current page): `box-shadow: inset 0 -3px 0 var(--ink)`, `color: var(--ink)`, `font-weight: 700`. Hover changes colour or the inset rule only; never `text-decoration: underline` on `:hover` (`D55`).
- **Tailored buttons:** `.primary` and `.rh-primary`: `border-radius: 2px`, `background: var(--ink)`, `color: var(--surface)`, `border: 1px solid var(--ink)`. `--ink` and `--surface` swap together in dark mode, so the pair keeps `>= 7:1` in both themes. Secondary buttons: `background: transparent`, `border: 1px solid var(--border-strong)`, `border-radius: 2px`.
- **Accounting ledger tables:** `.tw-dash-table` and `.ip-scroll table`: no outer box; `thead th` uppercase, `letter-spacing: .06em`, `font: var(--caption)` weight 600 on `var(--surface)` with `border-bottom: 2px solid var(--ink)`; body rows separated by `1px solid var(--border-subtle)` hairlines only.

### `commercial`: Commercial & Retail Studio

Modern merchandising and e-commerce analytics studio.

- **Geometry:** `[data-archetype="commercial"] { --card: 16px; --ctl-radius: var(--pill); --tight: 8px; }`. Buttons and chips become full capsules.
- **Bento KPI cards:** `.tw-kpi` and `.ip-board-kpi`: `border-radius: 12px`, `box-shadow: var(--shadow-xs)`, `background: color-mix(in srgb, var(--action) 5%, var(--surface))`, `border: 1px solid var(--border-subtle)`.
- **Segmented capsule tabs:** `.tw-dash-tabs` is a recessed track: `background: var(--canvas)`, `padding: var(--xs)`, `border-radius: var(--pill)`, `border: 1px solid var(--border-subtle)`, `inline-size: fit-content` (wraps on narrow widths). `.tw-dash-tab` is transparent with `border-radius: var(--pill)`. Active `[aria-selected="true"]`: `background: var(--surface)`, `color: var(--action)`, `font-weight: 600`, `box-shadow: var(--shadow-xs)`. The `--action` on `--surface` pair must pass `>= 4.5:1` in every industry accent and theme in `visual-gate.mjs`; if any accent fails, the implementer reports it to the developer instead of substituting a colour.
- **Spacious retail ledger:** `.tw-dash-table` and `.ip-scroll table` cells use `padding-block: var(--sm)` (one step airier than base); `.tw-dash-pill` and status badges use `border-radius: var(--pill)`.

### `institutional`: Civic, Clinical & Sustainment Dossier

Authoritative register (gov.uk notice, NHS ward board, defence logistics register).

- **Geometry:** `[data-archetype="institutional"] { --card: 4px; --ctl-radius: 4px; --tight: 2px; }`.
- **Spine callouts:** `box-shadow: inset 4px 0 0 var(--action)` on `.tw-kpi`, `.ip-board-kpi`, `.ip-finding` and `.cover-compact`; `.is-alert` variants use `var(--comparison)`. Any existing elevation shadow on these elements is combined in the same `box-shadow` list, not dropped.
- **Reference styling:** `.exp-id-badge` and `.tw-dash-provenance` use `font-family: var(--mono)`.
- **Folder-index tabs:** `.tw-dash-tabs { gap: var(--xs); padding-bottom: 0; border-bottom: 2px solid var(--border-strong); }`. `.tw-dash-tab { border-radius: 4px 4px 0 0; border-bottom: none; }`. Active: `background: var(--surface)`, `border-color: var(--border-strong)`, `box-shadow: inset 0 3px 0 var(--action)`, connected to the panel below.
- **Register grids:** `.tw-dash-table` and `.ip-scroll table` cells add `border-inline: 1px solid var(--border-subtle)` alongside row hairlines.

### `technical`: Technical, Engineering & Spatial Ops

Kept as-is per explicit owner instruction. No rule may target `[data-archetype="technical"]` except the attribute itself; current CAD, telemetry, 3D and workbench boxes, radii, buttons and tabs render byte-identically to `v1.9.x`.

### Surface coverage (`experience_plus_home_accents`)

- `src/app.mjs` sets `main.dataset.archetype = archetypeFor(entry.id)` on every experience route and deletes `main.dataset.archetype` on `home()` and `not-found`. Warm in-app routing (`D91`) must update the attribute on each navigation, never leave a stale value.
- Inherited by every experience surface: `Explore` Stages 1-4 (`.cover-compact`, `.wf-rail`, `.tw-root`, `.tw-dash-surface`, `.tw-companion`, `.studio`, `.rehearsal`), `Board`, `Report`, `Detail` (`.industry`, `.ip-board`) and `Guide` (`.cover`, `.reader`).
- `Home` cards (`article[data-id][data-archetype]`) carry subtle cues only. Card heights, the 3-column grid and the `#cards` top `<= 260 px` fold budget at `1366x768` do not change.
  - `executive`: serif `h3`, `2px` card radius, `border-block-start: 3px solid var(--ink)`, square `Open` button.
  - `commercial`: `16px` card radius, capsule `Open` button.
  - `institutional`: `4px` card radius, `box-shadow: inset 4px 0 0 var(--action)` on `.card-body`, monospace ID tag.
  - `technical`: unchanged blueprint and photo CAD card chrome.
- `src/sw.mjs`: `CACHE_NAME = 'fabric-demos-static-v1.10.0'` so repeat visitors receive the new bundles.

### Hard invariants (for `coder`, `tester`, `reviewer`, `qa`)

- `src/tokens.css` adds only `--serif` at `:root`. Every token in `preservedTokens` and `newTokens` (`tests/d55-visual-craft.test.mjs`) stays declared; `--ink` shadows keep positive y-offsets; zero undeclared `var(--*)` references (`tests/d92-ui-dashboards.test.mjs`). This narrowly supersedes the `D92` "zero new `--*` custom properties" rule for `--serif` only. Archetype blocks may reassign existing tokens (`--card`, `--ctl-radius`, `--tight`) in scoped selectors; they declare no other new names.
- Zero raw hex, `rgb()`, `rgba()`, `hsl()` or `hsla()` outside `src/tokens.css`; zero inline `style` attributes; zero `style.setProperty`; zero `text-decoration: underline` on `:hover` for `button`, `.chip`, `summary`, `select`, `.btn` (`D55`).
- Base `.cover`, `.tw-root`, `.bt`, `.pl`, `.cf-root`, `.studio`, `.rh-panel`, `.industry` and `.reader` rules keep `var(--border-subtle)` and `var(--shadow-sm)` (`D55`). Archetype rules layer on top through `[data-archetype="..."]` selectors; no base rule is deleted or weakened.
- Every interactive control keeps a `>= 44x44 px` hit area (`min-height` never below `2.25rem` / `var(--target)`, `D60`) and a visible `:focus-visible` ring, including flush executive tabs and capsule commercial tabs.
- WCAG AA `>= 4.5:1` text contrast in light and dark modes across all `451` `visual-gate.mjs` routes; Stage 1 `companionSideBySide === true` at `>= 1280 px`; Stage 1 primary visible controls `<= 32`; `Home` `#cards` top `<= 260 px` at `1366x768`.
- New tests assert: the archetype map is complete and disjoint; `main[data-archetype]` is set on experience routes and absent on `Home`; `Home` cards carry the correct `data-archetype`; `technical` has no archetype-specific rules; `CACHE_NAME` is `v1.10.0`.
- QA compares one route per archetype (`01`, `12`, `10`, `04`) at `1366x768` light and `1920x1080` dark, plus `Home`, and confirms the four registers are distinguishable in greyscale (shape, rule and type, not hue alone).
- Writing: plain English, ISO 8601 dates, no em dashes, and `check-sanitized.mjs` clean (no raw UUIDs, capacity names or hosted app hostnames).

## D92 | v1.9.0 Strada-Style Executive & Practitioner UI Dashboards vs Real-World 3D Spatial Twins

Approved 2026-12-30 ([D92](DECISIONS.md), `borderlineOverrides=recommended_11_dashboards_11_twins`, `stradaDashboardStyle=strada_multi_section_workbench`, `deployAndReview=true`). Replaces artificial 3D block metaphors on the 11 analytical, financial, clinical, governance, and commercial experiences (`01, 02, 06, 07, 10, 11, 12, 13, 15, 19, 21`) with multi-section executive and practitioner reporting dashboards inspired by Strada executive close workbooks, while retaining true 3D spatial twins on the 11 physical experiences (`03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22`) where spatial geometry shows where real-world equipment, corridors, rooms, or pods originate telemetry. Readers: `coder`, `tester`, `reviewer` and `qa`.

### Modality split (`11` UI dashboards + `11` 3D spatial twins)

- **UI-driven executive & practitioner dashboards (`surfaceMode: 'dashboard'`, `DASHBOARD_IDS`):** `01` Executive Briefing, `02` HR Reporting, `06` Commodity Purchasing & MTM, `07` ML Model Fleet Manager, `10` Hospital Capacity, `11` Defence Sustainment, `12` Retail Profitability, `13` Civic Notice & Evidence Audit, `15` Manufacturing Kanban, `19` Catastrophe Reinsurance Tower, `21` Retail Omni-Channel Markdown & Inventory.
- **Real-world 3D spatial twins (`SPATIAL_3D_IDS`):** `03` Root Cause Investigator, `04` Real-Time Plant, `05` Global Logistics, `08` Fleet & IoT, `09` Building Digital Twin, `14` Parts Cross-Reference, `16` Smart Grid & Substation Digital Twin, `17` Cold-Chain Biopharma Excursion Twin, `18` 5G RAN & Core Network Slice Twin, `20` Airport Gate Turnaround & De-Icing Twin, `22` Sovereign AI Compute & Carbon FinOps Twin.
- `Home` summary telemetry (`div.os-telemetry-bar`) states `11 Executive Dashboards` and `11 3D Spatial Twins` alongside `7 Live Eventstreams`, `22 Semantic Models & SQL`, `14 Ontologies`, and `22 Copilot Agents & MCP`.
- `Home` card modality pills (`modalityBadges`): cards in `DASHBOARD_IDS` show `Dashboard` instead of `3D view`; cards in `SPATIAL_3D_IDS` keep `3D view`.

### Strada multi-section dashboard surface (`div.tw-dash-surface[data-tw-dashboard="true"]`)

- Hosted inside `.tw-stage-viewport` within `mountTwinWorkbench` (`src/twin-stage.mjs`) when `spec.surfaceMode === 'dashboard'`, preserving the `D89b` side-by-side companion split (`[data-tw-split="companion"]`), `[data-tw-exec-summary="true"]`, `.tw-kpis`, `.tw-side` entity inspector, `[data-ask-iq]`, `[data-decision-brief-btn]`, and Stage 1 `<= 32` visible controls ceiling.
- Zero 3D chrome on `DASHBOARD_IDS`: no `svg.tw-svg`, no `createCadRig` orbit drag, no `.tw-cam-bar` / `[data-cam-preset]` / `[data-shader-mode]`, no XYZ gizmo, and no `3D system twin` ARIA label.
- `details.tw-compare-camera[data-tw-compare-camera="true"]` uses summary text `Compare scenarios` on `DASHBOARD_IDS` (keeping `[data-pin-baseline]`, `.tw-slot-group`, `[data-stress-slider]`, and a `[data-theater-toggle="true"]` full-width board toggle inside). On `SPATIAL_3D_IDS`, summary text stays `Compare & camera` with `.tw-cam-bar`.
- Unified `01 Executive Briefing` (`src/briefing.mjs` + `src/twins-enterprise.mjs`): connected `mountBriefing` hosts the Strada Executive Dashboard in `.fb-twin-host` without any 3D blocks or inline `style` bridge bars, linking dashboard family selection directly to live Semantic Model account drilldown.
- Dashboard anatomy inside `div.tw-dash-surface[data-tw-dashboard="true"]`:
  1. **Executive masthead (`header.tw-dash-head`):** report title (`h3.tw-dash-title`), subtitle/period pill (`span.tw-dash-period`), and governance/provenance badge (`span.tw-dash-provenance`).
  2. **Section tab bar (`div.tw-dash-tabs[role="tablist"]`):** 3 to 4 `button.tw-dash-tab[role="tab"][data-dash-tab]` buttons (`min-block-size: var(--target)`, `min-inline-size: var(--target)`, `aria-selected`, Left/Right/Home/End keyboard navigation), for example `Executive Bridge`, `Unit & Cohort Matrix`, and `Controls & Lineage`.
  3. **Active section panel (`div.tw-dash-panel[role="tabpanel"]`):**
     - **Signature 2D SVG chart (`svg.tw-dash-svg`):** crisp 2D waterfall bridge, plan-vs-actual bullet/bar comparison, trajectory vs floor, ward/kanban status grid, or 2D stacked reinsurance treaty layer chart using SVG geometry attributes and semantic CSS classes (`var(--action)`, `var(--comparison)`, `var(--ink)`, `var(--secondary)`, `var(--surface)`, `var(--border-subtle)`, diagonal hatch `<pattern>` for `Unknown` / `< 5` suppressed cohorts). Clickable `[data-node-id]` marks synchronize selection with `.tw-side`, `.tw-companion`, and Stage 3.
     - **Practitioner variance & audit ledger (`table.tw-dash-table`):** right-aligned figures (`data-num="true"`, `font-variant-numeric: tabular-nums`), signed variance badges (`.tw-dash-pill`), explicit `Unknown` / `< 5 masked` cells (never coerced to `0`), and clickable `tr.tw-dash-row[data-node-id]` rows (`aria-selected`) synchronized with the active entity.
- Token and CSP rules: identical to `D89` (only tokens declared in `src/tokens.css`; zero new `--*` custom properties, zero raw `#`/`rgb(`/ `hsl(` colours, zero inline `style` attributes, zero `style.setProperty` calls).

## D89 | v1.8.0 True Side-by-Side Stage 1, 22/22 Executive Headlines, Unified Stage 3 Rehearsal, Single-Bar Navigation, Domain Board KPIs, and Plain Practitioner Copy

Approved 2026-12-29 ([D89](DECISIONS.md), `waveScope=all_d89a_to_d89d`, `stage3Handling=retire_from_stage3`). Refines `D85` on `Home`, `Explore` Stages 1-4, `Board` and `Guide` for `01`..`22` in light and dark themes. Readers: `coder`, `tester`, `reviewer` and `qa`.

### Token and CSP rules (all waves)

- Use only custom properties already in `src/tokens.css`: spacing `--xs`..`--hero`, radius `--tight`, `--card`, `--pill`, `--ctl-radius`, sizes `--target` (44 px), `--sheet` (400 px), `--preview` (144 px), `--page`, focus `--ring`, `--offset`, `--focus`, motion `--quick`, type `--caption`, `--label`, `--body`, `--section`, `--title`, `--figure`, `--micro`, `--data`, colour `--canvas`, `--surface`, `--ink`, `--action`, `--comparison`, `--secondary`, `--border`, `--border-subtle`, `--border-strong`, shadows `--shadow-xs`..`--shadow-md`, and the per-experience `[data-id]` overrides.
- Zero new custom-property names, zero raw colours (`#`, `rgb(`, `hsl(` literals) in new rules, zero inline `style` attributes, zero `style.setProperty` calls. Literal values allowed only as `1px` borders, `0`, `fr`, `%`, `rem` inside `minmax()` where `D61` already uses them, and breakpoint widths in `@media`.
- Every new interactive control: hit area `>= var(--target)` in both axes (`min-block-size` and `min-inline-size`), `:focus-visible` outline `var(--ring) solid var(--focus)` with `outline-offset: var(--offset)`, transitions `var(--quick)` and disabled under `prefers-reduced-motion: reduce`.
- Contrast: text uses `--ink` on `--surface` or `--canvas`; secondary text uses `--secondary`; status uses `--action` or `--comparison` plus a text label (never colour alone). Verify `>= 4.5:1` body and `>= 3:1` for control boundaries in both `[data-theme="light"]` and `[data-theme="dark"]` with `qa`.

### Stage 1 true side-by-side (`D89b`)

DOM contract inside `section.tw-root[data-twin-id]` (the real classes; there is no `.tw-body`):

```
section.tw-root
  [data-tw-exec-summary="true"]            (22/22, first child)
  .tw-command-deck                         (.tw-controls primary row + stress bar)
  details.tw-compare-camera[data-tw-compare-camera="true"]   (closed by default)
  .tw-pin-delta[data-pin-delta]
  section.tw-scenario-slots[data-scenario-slots]             (hidden until a slot is pinned)
  .tw-stream (optional)
  .tw-kpis
  div.tw-stage-split[data-tw-split="companion|solo"]
    .tw-workspace   (.tw-stage-card > .tw-stage-viewport, .tw-side)
    .tw-companion   (only when spec.renderCompanion exists)
```

- `.tw-stage-split` is a new class, not a new custom property. `.tw-companion` stays inside `.tw-root` (`d85` line 396 invariant).
- `@media (width >= 1280px)` and `[data-tw-split="companion"]`: `display: grid; grid-template-columns: minmax(0, 1fr) var(--sheet); grid-template-areas: "stage companion" "side companion"; gap: var(--lg); align-items: start`. `.tw-workspace` becomes `display: contents` so `.tw-stage-card` takes `stage` and `.tw-side` takes `side`. `.tw-companion` takes `companion` with `position: sticky; inset-block-start: var(--lg); max-block-size: calc(100dvh - var(--hero)); overflow-y: auto`.
- `@media (width >= 1680px)`: companion column widens to `calc(var(--sheet) + var(--preview))`.
- `@media (width < 1280px)`: single column, order stage, companion, side. `width < 640px` keeps the `D61.3` `order: -1` rule on `.tw-workspace` (the regex in `d61` line 338 must still match).
- `[data-tw-split="solo"]` (no companion): keep today's `.tw-workspace` grid unchanged.
- Stream twins without `.tw-root` use the same column rule on their own containers: `04` `.pl-grid` (`.pl-main` stage, `.pl-side` operator column), `08` the `.cf-stage-card` + `.cf-side` row, `09` `.bt-stage` + its side column. Their operator column holds the companion controls (lever, gate, wave) in the first `--sheet` of height.
- Definition used by tests and `visual-gate.mjs`: `companionSideBySide === true` when the companion rect (`.tw-companion`, `.pl-side`, `.cf-side`, `09` side column) vertically overlaps the viewport rect (`.tw-stage-viewport`, `.pl-stage`, `.cf-stage-card`, `.bt-stage`) and `companion.left >= viewport.right - 1`, at `1366x768` and `1920x1080`. Below `1280 px` the rule is `companion.top >= viewport.bottom - 1`.
- Lever immediacy: after a lever change the twin repaints in the same frame and the viewport top stays `<= innerHeight` (no scroll needed) at `1366x768`.

### Stage 1 control ceiling and `Compare & camera` (`D89b`)

- Primary visible controls in `[data-wf-pane="observe"]` (visible `button`, `input`, `select`, `summary`, `a`, `[role="button"]`, `[tabindex="0"]`, excluding contents of closed `details`) `<= 32` on `22/22`, `03` included.
- `details.tw-compare-camera[data-tw-compare-camera="true"]`, summary text `Compare & camera`, closed by default, holds in this order: `[data-pin-baseline]` (kept, `aria-pressed` toggles, `d79` 170-190), `.tw-slot-group` (`Pin Base`, `Pin Stress`, `Pin Mitigated`, `Clear slots`; `d80` 477-494), the camera toolbar from `rig.createToolbar` (presets, shaders and its `.cad-more-menu`; `d61.2` structure unchanged), and the replay host when `replayHost` would otherwise sit in the deck.
- `.tw-controls` keeps only: Play, previous, slider, next, step readout, mode chips. The stress bar stays in `.tw-command-deck` (`d61.3`).
- `03`: the RCA batch and filter secondaries go inside one closed `details` (keeps `>= 2` `details`, `0` `[data-rca-step-tab]`, `d85` 411-412).
- Node lists in `.tw-side` collapse to the 6 most material rows plus a `Show all (n)` `summary` when longer.
- Escape inside `Compare & camera` closes it and returns focus to its `summary` (same pattern as `.cad-more-menu`).

### `22/22` executive headlines (`D89b`)

- `[data-tw-exec-summary="true"]` on all `22` (the `twin-stage.mjs` id gate `['01','02','12','13']` is removed; `04`, `08`, `09` render it as the first child of `.pl`, `.cf-root`, `.bt`).
- Markup: `div.tw-exec-summary[role="region"][aria-label="Executive KPI summary"]` > `span.tw-exec-kicker` (`Executive Headline · <step label>`) + `span.tw-exec-metrics` (top three KPIs as `label: value`). Type `--label` kicker and `--caption` metrics, matching `D85b`. No live region, so lever changes are not announced twice.
- Values bind to the live twin state at the current step; the strings below are the headline labels and the reconciled default values (`D89a`).

| ID | KPI 1 | KPI 2 | KPI 3 |
|---|---|---|---|
| 01 | Plan EBITDA `EUR 4.82M` | Signed actual `EUR 4.61M` | Gap `-EUR 206k` (`2026-11`) |
| 02 | Enterprise FTE (live) | Monthly workforce cost `EUR 30.1M` | Privacy gate `< 5 masked` |
| 03 | Unioned stop minutes (live) | Plant OEE `73.7%` vs target `85%` | Candidate signals (live) |
| 04 | Lines reporting `5/6` | Top loss line `Line 06` | Silent feed `Line 03` (`10:00-11:00`) |
| 05 | Forecast coverage (live) | At-risk voyages (live) | Negative slack corridors (live) |
| 06 | Cocoa book `EUR 114,000` (3-book portfolio `EUR 218,500`) | Cocoa prior close `EUR 72,000`, 3-book prior `EUR 99,000` | Price + FX move (live) |
| 07 | Drift alerts (live) `/ 3` | Mature label windows (live) | Retrain gate `Human gated` |
| 08 | Ready at 60% SoC (live) | Unassigned bookings (live) | Silent vehicles (live, `EV-1xx`) |
| 09 | Empty-room energy (live) | Rooms reporting (live) | Top waste room (live, floor-tied ID) |
| 10 | Usable campus beds (live) | Blocked beds (live) | Reporting wards (live) |
| 11 | Projection horizon (live) | Shortfall lines (live) | Day-2 QA dock (live) |
| 12 | Net revenue (live) | Fulfilment + handling (live) | Contribution (live) |
| 13 | Knowledge cut (live) | Offers to review (live) | Archives status `Unknown` |
| 14 | Qualified part (live) | NW01 free stock (live) | Rejected lookalike (live) |
| 15 | Counted output (live) | Missing units `28` | Kanban blocker `K-104` |
| 16 | Feeder loading (live) | BESS reserve (live) | Overload ETA (live) |
| 17 | QP release eligible (live) | Breaches (live) | Quarantined `Unknown` (live) |
| 18 | Slices breaching SLA (live) | Backhaul utilisation (live) | Governance gate (live) |
| 19 | Total ceded (live) | Reinstatement premium (live) | Net benefit (live) |
| 20 | Slot T-417 (live) | Holdover DEP-522 (live) | Silent assets (live) |
| 21 | Verified net margin (live) | Exportable units `STR-01..03` | `STR-04` RFID `Unknown` |
| 22 | PAYG spillover (live) | `POD-DE01` Scope-2 `134.4 kgCO2/h` | `POD-DE02` spillover `141.2 kgCO2/h` |

- `Unknown` stays the word `Unknown`, never `0`.

### Unified Stage 3 rehearsal (`D89c`, `stage3Handling=retire_from_stage3`)

- `Explore` no longer calls `mountStudio` in Stage 3. `src/studio.mjs` stays exported unchanged (`mountStudio`, `relationships`) for `d65`, `d74`, `d75`.
- `src/app.mjs` builds the `content` div with class `rehearsal` when `entry.rehearsal` (`14`, `15`, `mountRehearsal` unchanged) and class `studio` otherwise (keeps the `main .studio, main .rehearsal` wait in `standalone-routing.browser.mjs` 158 and 260, and the `.studio` frame in `d55`). For non-rehearsal entries `content` hosts the domain rehearsal desk below.
- Ontology: `app.mjs` calls `mountOntologyGraph(ogHost, { entry, facts, relGroups: relationships(entry.id, facts), connected })` directly when `entry.ontology`, and passes `ogSection` to `mountWorkflowWorkbench`; the `.og-section` lives only in `.wf-tech-drawer` (`d85` 399-402).
- Domain rehearsal desk (`section.wf-rehearse-desk[data-wf-rehearse-desk]`): one card titled with the experience's own lever name, rendering the experience's real levers from one source: `dossier.streamRehearsal.options` where present, otherwise the twin's mode chips, stress bar range and companion controls re-exposed as proxies that dispatch to the Stage 1 control (no second engine). `01` shows the FX and recovery lever; `10` shows the silent census feed gate with Stage 1 wards and bed counts; `08`, `09` drop the duplicate studio.
- Bidirectional sync: Stage 1 change updates the desk's `aria-pressed` and range value; desk change updates Stage 1, then calls `syncLiveBanners()`.
- Live state banners `[data-wf-live-state="true"]` in Stages 1, 2 and 4 (Stage 1 banner sits directly under the rail focus bar). Text pattern: `Scenario: <lever label> · <delta text>` or `Baseline (no rehearsal active)`. `d85` 426-455 regex `/Rehearsed|Active|Scenario/` stays satisfied on `>= 2` banners.
- Forbidden on any Stage 3: `scenario V1`, `Synthetic · scenario`, `Plan 40`, `EUR 23,650`.

### Single-bar navigation and `Home` fold (`D89c`)

- One text-labelled `Home` control per experience page: `#home-link` (`Back to Home`, or `Back to gallery` standalone; `standalone-routing.browser.mjs` 156-378 unchanged). `.brand` stays as the wordmark identity link (href asserted by the same test) and is not counted as a navigation control. `renderStepperRail` drops `.exp-step-home`.
- Surface bar: the top nav (`#explore-link`, `#report-link`, `#detail-link`, `#board-link`, `#guide-link`) is the only surface bar on all five surfaces. Labels stay `Explore`, `Report`, `Detail`, `Board`, `Guide`; role names go in `title` (`Workbench`, `Trends`, `Audit table`, `Executive board`, `Operator guide`). Heroes keep `includeSurfaces: false` (`d61.1`). `Guide` drops its duplicate `.gd-surfaces` row; `Connections & MCP` moves into the `Architecture & Presenter Notes` drawer. Active surface uses `aria-current="page"`.
- Stepper end state: `22` renders a real link `01 Start →` (`href` to `01` on the same surface); `01` keeps its previous control as `← 22`. `d76-track-c` 147-148 is evolved: assert no disabled span on `22` and a link whose text matches `/01 Start/`.
- `Home` above-the-fold budget at `1366x768`: `#cards` top `<= 260 px`, `<= 12` interactive controls above `#cards`.
  - Hero: one row, `h1` + search + `Guided tours` menu button; visual-mode chips move into the drawer.
  - `details.home-filter-drawer` (class kept for `d61.8`) closed by default on every width; summary `Filter (n)` where `n` counts active facets plus mission lens; `n = 0` shows `Filter`. `#count` and `#clear` sit in the summary row.
  - `.os-telemetry-bar` moves inside the drawer.
  - Opening the drawer never moves focus; Escape closes it and returns focus to the summary.

### Executive `Board` domain KPIs (`D89d`)

- `mountBoard` KPI row: exactly four `.ip-board-kpi` cards in order `Plan or target`, `Actual or current`, `Primary variance or risk`, `Governance or readiness`, each with domain label, value, `--caption` sub-line, values from the reconciled `D89a` model per experience.
- The PBIR template metadata (`3 pages · n visuals`, evidence-row counts) moves to `p.ip-board-export-note` in the footer beside the export action, type `--caption`, colour `--secondary`.
- Preserved: `.ip-board`, `>= 2` panel `svg`, exactly 3 `[data-pbi-page]` tabs toggling `aria-pressed` (`d79` 104-122), `[data-board-slicer=report|detail|metric|period]`, `[data-open-pbi-report]` (`d80` 390-406), `0` `[style]`. Slicer updates now write the `Actual or current` and `Primary variance or risk` cards.

### Plain practitioner copy (`D89d`)

- `Home` cards: `.card-modalities` shows a domain cadence pill (for example `Monthly close`, `Hourly shift`, `Live replay`) plus up to two capability pills (`3D view`, `Rehearsal`, `Audit table`). No `DIRECT LAKE`, `EVENTSTREAM`, `FABRIC SQL`, `ONTOLOGY`, `3D TWIN` in caps.
- Stage 2 kicker: plain chart category (`Variance bridge`, `Trend`, `Ranking`, `Flow`, `Matrix`, `Timeline`, `Distribution`), never `Analytical view · <ENUM>`.
- Stage 4 banner: `Decision staging (rehearsal only - no live system writes)`, sentence case.
- `.wf-tech-drawer` summary: `For IT & Data Architects (Lineage, SQL/DAX & AI Agent)`; hint removed.
- `Guide`: `section.gd-quickstart` titled `Operator Quick-Start` (3 numbered steps, under 60 seconds) first, then `details.gd-arch-drawer` closed with summary `Architecture & Presenter Notes`.
- Provenance footers: one `--caption` `--secondary` line, `Synthetic data · <period> · <source surface>`.
- Jargon allowed only inside `.wf-tech-drawer`, `.gd-arch-drawer` and the Board export note: `PBIR`, `MCP`, `Ontology`, `Data Agent`, `CAD`, `Direct Lake`, `JSON-RPC`, `KQL`, `Spark`.

### Focus order (Explore)

Skip link, brand, `#home-link`, surface links, stage rail, Stage 1 exec headline (not focusable), Stage 1 live banner (not focusable), command deck, `Compare & camera` summary, viewport, companion column, side list, Stage 2, Stage 3 desk, Stage 4, tech drawer summary. DOM order equals visual order at every breakpoint; no positive `tabindex`.

### Backward-compatibility invariants

Kept green without edits: `d61.1`, `d61.2`, `d61.3`, `d61.8`, `d65`, `d74`, `d75`, `d79` 104-122 and 170-190, `d80` 390-406 and 477-494, `d85` 396-421, 426-465, 504 (now `22/22`), `standalone-routing.browser.mjs`. Evolved with a red test first: `d76-track-c` 147-148 (wrap link), `d85` 307-369 single-truth values extended to `D89a` figures, `visual-gate.mjs` primary selector list (`.tw-stage-viewport`, `.pl-stage`, `.cf-stage-card`, `.bt-stage`; the `.tw-stage-wrap`, `.pl-stage-wrap`, `.cf-stage-wrap` selectors match nothing today).

## D85 | v1.7.0 Practitioner Clarity, Co-Located Companion Desks, Technical Architecture Drawer, Live Cross-Stage Reactivity, and Plain Domain Copy

Approved 2026-12-29 ([D85](DECISIONS.md)). Refines `D83` across `Home` and `01`..`22` in both light and dark themes with zero new CSS custom-property names and strict CSP purity (`0` inline `style` attributes and `0` `style.setProperty` calls).

- **Stage 1 Co-Located Visual + Companion Desk (`[data-wf-pane="observe"]`):**
  - `.tw-companion` stays inside `.tw-root` beside the primary 3D scene in Stage 1 (`Observe`) so operators see and adjust domain controls (`01` consolidation, `02` mobility, `06` hedge curve, `07` drift gate, `10` bed waterfall, `11` depot burn, `12` basket walk, `13` notice diff, `14` fitment, `15` WIP loop, `16`..`22` domain desks) while looking directly at the twin.
  - Replaces the tall multi-row `.wf-entity-strip` card with a compact single-row focus bar (`[data-wf-entity]` pills + one-line live readout + `Next: Analyze & Evidence` button) and moves advanced camera/pin controls (`3-Slot Compare`, `View mode`, `Turntable`) into the twin's compact secondary toolbar disclosure so Stage 1 stays scannable in ~1.5-2.0 screens.
- **Flattened Single-Rail Navigation on `03`, `14`, and `15`:**
  - `03 Root Cause Investigator` hides its redundant inner `.rca-stage-tabs` when hosted inside `mountWorkflowWorkbench` (driven directly by the top 4-stage rail) and caps its default equipment view to exception rows with an expandable full-hall toggle, cutting page height in half.
  - `14` and `15` flatten `mountRehearsal`'s inner 4-step stepper into a clean single-card counterfactual rehearsal panel inside Stage 3 whose staged dry-run action syncs directly into Stage 4 (`[data-wf-queue-list]`).
- **Explicit `Technical & AI Architecture` Drawer (`<details class="wf-tech-drawer" data-wf-tech-drawer>`):**
  - Houses the interactive `V2 Ontology Graph` (`section.og-section`, `[data-ontology-graph]`) and `Agent & MCP Rehearsal` (`[data-agent-playground]`, JSON-RPC / Copilot Studio YAML) inside one collapsed-by-default disclosure on `Explore`, keeping business workflows free of `TMDL`, `1000000`, `JSON-RPC`, and `Direct Lake` plumbing while preserving one-click presenter access.
- **Live Cross-Stage Reactivity (`[data-wf-live-state]`) & Entity-Scoped Presets:**
  - Stage 2 (`Analyze`) displays a live state strip (`[data-wf-live-state]`) reflecting any active twin mode/slider/companion/rehearsal/wave state from Stages 1 and 3 alongside the analytical SVG and 3-tab dossier.
  - Stage 4 (`Decide`) scopes operational action presets to `preset.entities` (when specified) or the active entity's domain context, while keeping governance verification and refusal demonstrations (`02` `<5` k-anonymity, `Unknown` sensor/inventory non-zero blocks) reachable and explicit.
- **Plain Practitioner Copy & Executive Summary Ribbon (`01, 02, 12, 13`):**
  - Replaces internal milestone/CAD codes (`D15`, `D30 VAULT`, `F04_Emitter`, `Trimetric X·Y·Z`, `Snapshot Pin A/B/C`) with domain labels (`Variance Bridge`, `Privacy-Threshold Rollup (<5 Suppressed)`, `Line Telemetry Feed`, `Spatial View`, `Compare Scenarios`).
  - Surfaces a crisp executive KPI summary ribbon at the top of `01, 02, 12, 13` so finance, HR, retail and civic auditors read headline numbers before 3D spatial metaphors.

## D83 | v1.6.0 Guided 4-Stage Operator Workbench, True-3D Stream Parity (`04/08/09`), Domain Analytical Visuals, 3-Tab Evidence Dossiers, and Session Decision Queues

Approved 2026-12-28 ([D83](DECISIONS.md)). Applies across `#/<slug>/explore` for `01`..`22` in both light and dark themes with zero new CSS custom-property names and strict CSP purity (`0` inline `style` attributes and `0` `style.setProperty` calls).

- **4-Stage Guided Operator Rail (`.wf-rail`, `[data-workflow-rail]`):**
  - Sits directly above the primary stage on `#/<slug>/explore`, keeping the primary 3D canvas (`#cards, .tw-stage-wrap, .pl-stage-wrap, .cf-stage-wrap, .bt-scene`) comfortably above the `90%` viewport fold across desktop and mobile viewports.
  - Displays the active persona badge, a concise 1-sentence operator mission, the synchronized focus entity chip (`[data-wf-entity]`), `4` numbered stage tabs (`role="tablist"`, `data-wf-stage="observe|analyze|rehearse|decide"` with live queued action count on `4 · Decide & Queue`), and a presenter `All stages` toggle (`[data-wf-all]`).
  - Default progressive mode (`data-wf-mode="guided"`): shows one focused stage at a time so presenters never face competing vertical walls of duplicate dropdowns and tables; `All stages` reveals all four stages sequentially for full-page walkthroughs or print inspection.
- **Stage 2 Domain Analytical SVG & 3-Tab Operational Evidence Dossier (`[data-wf-analyze]`):**
  - Renders a full-width token-pure interactive SVG (`viewBox="0 0 860 280"`, minimum SVG text `>= 11.5` user units so effective px stays `>= 10.6 px` on desktop and `>= 9.5 px` at `<= 420 px`) tailored to each experience's analytical task (`01`..`22`). Clicking marks/lanes selects the active entity across all stages.
  - Paired with a 3-tab **Operational Evidence Dossier** (`[data-wf-dossier-tab="ledger|supporting|history"]`): Tab 1 Primary Snapshot Ledger, Tab 2 Supporting Operational Records (vouchers, contracts, schedules, calibration certs, telemetry logs, bitemporal notices), and Tab 3 Historical Comparables & Prior Incidents, plus a clean `<details class="wf-slice-drawer">` disclosure housing the raw Lakehouse slice table/chart (`mountStudio`) without visual duplication.
- **Stage 3 Rehearse & Stress-Test (`[data-wf-rehearse]`):**
  - Surfaces the experience's counterfactual companion desk (`.tw-companion`), governed rehearsal workflow (`14`, `15` `.rehearsal`), or live stream rehearsal controls (`04, 08, 09`) with a live guardrail delta summary and explicit `Rehearsal · session only` provenance.
- **Stage 4 Session Decision & Action Queue (`[data-wf-decide]`, `[data-wf-queue]`):**
  - Structured action composer (action template, target entity, owner/horizon, evidence rationale, `Queue session action` CTA) with deterministic governance refusal guards (`02` `<5` cohort privacy gate, `Unknown` sensor/inventory non-zero blocks, `13` `Unknown Archives` block) and a live session-only queued ledger (`sessionStorage` scoped per experience, `Clear queue`, `Export queue (.md)`), followed by the collapsible `Agent & MCP Rehearsal` drawer.
- **True-3D Perspective Upgrade for `04`, `08`, and `09`:**
  - `src/plant-live.mjs`, `src/car-fleet.mjs`, and `src/building-twin.mjs` render real 3D solid geometry via `createCadScene` (`src/cad3d.mjs`) with drag/button yaw, pitch, zoom and reset controls while preserving every existing selector (`[data-bay]`, `.pl-totals`, `tr[data-line]`, `.cf-stage-wrap`, `.bt-scene`, `.bt-tier-upper`, `.bt-tier-roof`, `[data-bt-explode]`, `[data-bt-floor]`, `[data-plan-room]`, `[data-plan-meter]`) and `{ onFrame, onStatus }` stream contracts.

## D80-D81 | v1.5.0 Board Slicers, Interactive Agent & MCP Playground, Sticky Tour HUD, 3-Slot Scenario Compare, Print/Markdown Pack, and Experiences 21 & 22

Approved 2026-12-28 ([D80](DECISIONS.md), [D81](DECISIONS.md)). Extends `D79` across `Home` and `01`..`22` (`23` surfaces) in both light and dark themes with zero new CSS custom-property names and strict CSP purity (`0` inline `style` attributes and `0` `style.setProperty` calls across all new UI components).

- **Experiences `21` and `22` Palettes (`src/tokens.css`):**
  - `[data-id="21"]` (**Retail Omni-Channel Markdown & Allocation**): Light `--canvas: #F7F3EE; --surface: #FFFFFF; --ink: #1E1B18; --secondary: #5B534B; --action: #9A3412; --comparison: #1D4ED8; --focus: #7C2D12`; Dark `--canvas: #161311; --surface: #211C19; --ink: #F5EFE8; --secondary: #C6BCB2; --action: #FDBA74; --comparison: #93C5FD; --focus: #FED7AA`.
  - `[data-id="22"]` (**AI FinOps, GPU Quota & Carbon Twin**): Light `--canvas: #F1F5F9; --surface: #FFFFFF; --ink: #0F172A; --secondary: #475569; --action: #0F766E; --comparison: #B45309; --focus: #115E59`; Dark `--canvas: #0B111E; --surface: #131C2E; --ink: #E2E8F0; --secondary: #94A3B8; --action: #2DD4BF; --comparison: #FBBF24; --focus: #5EEAD4`.
- **3D Twins and Companion Desks (`src/twins-v15.mjs`):**
  - `21` (`[data-retail-desk="markdown"]`): Trimetric flagship merchandising floor, overhead RFID portal arches, BOPIS parcel lockers, inter-store transfer bay and hatched `STR-04` (`Store-Harbor`) cycle-count quarantine zone (`Unknown`). Companion desk controls: Markdown Tier (`0%`, `-20%`, `-30%`), Reallocation (`Hold`, `Reallocate 140u`), and Cannibalisation Halo (`Included`, `Naive SKU-only`).
  - `22` (`[data-finops-desk="quota"]`): Trimetric liquid-cooled H100 rack row, supply/return coolant manifolds, vertical HBM KV-cache occupancy bars (`80 GB` ceiling), HVDC hydro/thermal grid router and hatched `POD-SE04` (`PDU-SE04` silent `Unknown`). Companion desk controls: Batch Routing (`Pin DE-West`, `Shift SE-Central`, `Force All SE`), Context Ceiling (`16k`, `32k`, `64k`), and Carbon Basis (`Location hourly`, `Naive annual average`).
- **Interactive Board Slicers and Report Link (`D80a`, `mountBoard`):** `#/<slug>/board` adds `[data-board-slicer]` (synchronised `Report` and `Detail` figure option selectors plus `Decision` period filter), exact PBIR visual count (`16` visuals on `01`, `15` visuals on `02`..`22`), and `[data-open-pbi-report]` (`Open in Power BI` link when `binding?.report` is bound, or honest `PBIR template · 3 pages · publishable` badge offline).
- **Interactive Agent & Ontology MCP Playground (`D80b`, `src/agent-playground.mjs`, `[data-agent-playground]`):** Mounted in a collapsible `Agent & MCP Rehearsal` disclosure on `Explore` and inline on `Guide` and `Connections` across `01`..`22`. Presents preset grounded questions + governance refusal tests (`02` `<5` cohort suppression, operational writes, silent-sensor `Unknown`) + freeform boundary-classified rehearsal input, multi-turn transcript cards citing exact snapshot rows/measures/ontology hops, and `Copy MCP JSON-RPC` + `Copy Studio YAML` actions. Always badged `Recorded synthetic rehearsal · Not live` offline; dispatches to `#iq-question` when connected.
- **Sticky Guided Tour HUD, 3-Slot Scenario Compare, and Print/Briefing Export (`D80c`):**
  - `[data-tour-hud]` persists active Guided Tour state (`sessionStorage` + `?tour=`) across experience routes (`<= 44 px` height, `Stop N/M`, presenter talking point, `Prev stop`, `Next stop`, `End tour`).
  - `[data-scenario-slots]` upgrades `mountTwinWorkbench` pin baseline to `3` named comparison slots (`Base`, `Stress`, `Mitigated`) rendering a compact side-by-side KPI delta matrix with zero inline `style` attributes.
  - `@media print` formats `#/<slug>/board` and `01` `Briefing` into clean single/multi-page executive sheets hiding navigation/dialogs, paired with `[data-export-briefing]` (`Export Briefing (.md)`) UTF-8 Markdown download.

## D79 | v1.4.0 Executive Board Surface, Architecture Matrix, Guided Demo Tours, Snapshot Pin, Query Inspector and 3D Realism

Approved 2026-12-28 ([D79](DECISIONS.md)). Extends `D74`-`D77` across `Home` and `01`..`20` in both themes with zero new CSS tokens and strict CSP purity (`0` `style` attributes and `0` `style.setProperty` calls in `.ip-board`, `.ip-workbench`, `.ip-depth`, `[data-tour-bar]` and `#cards.is-matrix`).

- **Home Architecture Matrix (`[data-visual-mode="matrix"]`) and Guided Demo Tours (`[data-tour-id]`, `[data-tour-bar]`):** `Preview style` adds `Matrix` beside `Blueprint` and `Photo`. Selecting `Matrix` switches `#cards` to `#cards.is-matrix` (preserving `#cards` above the `90%` viewport fold) and renders a responsive keyboard-accessible architecture table covering ID, experience, storage engine (`Direct Lake` or `Fabric SQL`), stream layer (`Eventhouse + Spark` or `Snapshot`), semantic model, `3-page PBIR` report, `V2 Ontology`, `Data Agent MCP`, and direct surface jump pills (`Explore`, `Board`, `Report`, `Guide`). Curated **Guided Demo Tours** (`Executive & Commercial Risk`, `Real-Time Industrial & Infrastructure IoT`, `V2 Ontology & Graph AI`) launch a compact `[data-tour-bar]` (`<= 48 px` desktop height) with stop counter, presenter cue, `Prev stop`, `Next stop` and `End tour`.
- **Executive Board (`#/<slug>/board`, `mountBoard`):** Fifth primary experience surface alongside `Explore`, `Report`, `Detail` and `Guide` (`#board-link`, Quick Switcher `Surfaces`, and `.exp-stepper-rail`). Renders a coordinated KPI strip, side-by-side live `Report` and `Detail` SVG visual panels, top multi-period `Decision` variance ranker (`Unknown` rows hatched and sorted last), and a 3-tab **Power BI PBIR Report Preview** (`Page 1: Executive Overview`, `Page 2: Decision & Scenario Variance`, `Page 3: Historical & Domain Audit`) listing exact bound measures/visuals plus `Open Power BI Report` when connected.
- **Workbench Presenter Tools (`[data-pin-baseline]`, `[data-export-csv]`, `[data-query-inspector]`):** `mountTwinWorkbench` adds `Pin baseline` / `Clear pin` in the twin telemetry/toolbar header so presenters can freeze any step, mode and stress state and read live signed A-vs-B KPI deltas (`[data-pin-delta]`) as levers move. `enhanceWorkbench` and `mountDepth` add `Export CSV` (UTF-8 Blob download of visible filtered rows, formula-injection-guarded) and `DAX / SQL` disclosure (`<details data-query-inspector>`) showing the exact read-only `EVALUATE` DAX or `SELECT` SQL query with one-click `Copy query`.
- **Visual Realism and Waterfall Legibility:** `waterfall()` staggers value callout labels and leader ticks so adjacent `48 px` bridge bars never collide while keeping effective SVG font size `>= 12 px`. 3D CAD stages add subtle blueprint horizon depth, HUD framing corner brackets and metric scale ticks in `.tw-sheet-border` / `.tw-titleblock`, crisp directional solid contrast, Home card KPI/architecture footers, and `.ip-depth > summary` count pills (`metrics · periods · records`).

## D74-D77 | Strict-CSP Depth Track, Staged Prompts, Telemetry Strips, Companion Desks, Ontology Graph and Presenter Navigation

Approved 2026-12-27 ([D74-D77](DECISIONS.md)). Applies to `Home` and `01`..`20` in both themes. No new tokens: every rule below resolves through existing `:root` and `[data-id]` tokens (`--canvas`, `--surface`, `--ink`, `--secondary`, `--action`, `--comparison`, `--focus`, `--ring`, `--border-subtle`, `--border-strong`, `--ctl-radius`, `--shadow-xs`, `--shadow-sm`, `--shadow-md`, `--target`, `--svg-font-floor`, `--mono`, `--micro`, `--data`) and the shared diagonal `Unknown` hatch pattern. If an implementer needs a value that is not a token, stop and ask the developer; do not add raw colours or off-scale sizes.

### Shared invariants

- **Strict CSP:** zero `style="..."` attributes, zero `setAttribute('style', ...)` and, inside the new components and `.ip-depth`, zero `style.setProperty` calls. Dynamic geometry uses SVG attributes only (`x`, `y`, `width`, `height`, `x1`, `x2`, `y1`, `y2`, `cx`, `cy`, `r`, `d`, `points`, `transform`). Dynamic state uses classes and `data-*` / ARIA attributes. Visual gate asserts `0` CSP reports and `0` `style` attributes in the new subtrees after interaction.
- **Targets and focus:** every interactive control is a native `button`, `a`, `input`, `select`, `textarea` or `dialog` control with an accessible name, `>= 44x44` CSS px hit area (visual `>= 36 px` plus `::before { inset: -4px }` on desktop, `var(--target)` below `640 px`), and the shared `:focus-visible` ring (`3 px` `--focus`, `2 px` gap). SVG nodes that act as controls get `role="button"`, `tabindex`, `aria-label` and a transparent hit shape sized to `>= 44 px` at the smallest supported render width; where that cannot hold, the paired list or table is the primary accessible path.
- **Text and numbers:** SVG text honours `--svg-font-floor`; metrics use tabular numerals; IDs use `--mono`. Units always shown. `Unknown` always uses hatch plus the word `Unknown`, never colour alone, never `0`.
- **Announcements:** one polite live region per component; announce the changed result, not each frame or keystroke.
- **Reduced motion:** no transitions or auto-advance animation under `prefers-reduced-motion: reduce`; state changes are instant.
- **Honesty:** `Live` only when `onStatus` reports healthy Eventhouse ingestion and query. Offline and replay states always carry `Synthetic` and `Not live` or `Not connected to Fabric`.

### 1. Depth explorer SVG track (`D74`, `src/depth-view.mjs`, `src/industry.css`)

- Each `.dp-row` keeps its grid: entity label, `.dp-track`, `.dp-num` (baseline, scenario, gap). `.dp-track` is `<svg class="dp-track" viewBox="0 0 240 20" preserveAspectRatio="none" aria-hidden="true" focusable="false">` filling the track column (height `20 px`, `width: 100%`).
- Geometry: one shared zero axis per group, `zeroX = 240 * (-low / span)`. `.dp-zero` is a `<line>` from `(zeroX, 0)` to `(zeroX, 20)`, stroke `--border-strong`, `vector-effect: non-scaling-stroke`. `.dp-bar.dp-base` is a `<rect>` at `y=3`, `height=6`; `.dp-bar.dp-scn` at `y=11`, `height=6`; `x = 240 * (min(n, 0) - low) / span`, `width = max(240 * |n| / span, 0.75)` so a known non-zero value always shows a hairline. A known `0` renders a `0.75`-unit hairline `<rect>` at `x = zeroX` in its lane, keeps the zero line and prints `0` in `.dp-num`, so the `.dp-bar` count per row holds when `baseline === 0` (the `[2, 2, 2, 1]` contract in `tests/depth-view.browser.mjs`).
- Fills: `.dp-base` keeps `fill: var(--comparison)` with a dashed `var(--ink)` outline (`stroke-dasharray`, `vector-effect: non-scaling-stroke`), matching the legend `Dashed outline: baseline`; `.dp-scn` uses `--action` solid. Series also differ by outline, by position (upper versus lower lane) and by the `.dp-num` labels, so meaning never depends on colour. Hidden scenario (`Show scenario` off) removes `.dp-scn` rects rather than hiding them with styles.
- `Unknown` (`null`) omits the `<rect>` entirely (no hairline); the row shows the hatch chip `Unknown` in `.dp-num`, sorts last and stays selectable for evidence.
- Selected row: `.dp-row.is-selected` uses `--surface` raised with `--border-strong` left rule `3 px`; `.dp-evidence` is unchanged. Offline header line: `Expanded synthetic snapshot · N records · Not live` in `--secondary` `--micro`.

### 2. Offline staged prompt box (`D74`, `[data-staged-prompt]`, `src/studio.mjs`, `src/cad3d.mjs`, `src/app.mjs`)

- One home: directly beneath the control that staged it (`[data-ask-iq]` action group on the twin, the `Guide` prompt launcher list, or the ontology inspector in `D75`). Only one staged prompt per page; staging again replaces it and moves focus to the box.
- Structure: `<section data-staged-prompt aria-labelledby>` with a single-line header (`Staged prompt` + badge `Offline preview · Not sent`), a labelled `<textarea readonly rows="4">` (max `4` visible lines, scrolls beyond, wraps, `--mono` off, body type), and an action row: `Copy` (secondary, re-copies), `Open Connections` (link to `#/<slug>/connections`), `Dismiss` (icon button, accessible name `Dismiss staged prompt`). Prompt text capped at `1000` characters before rendering; written with `value` / `textContent` only.
- Visual: `--surface`, `1 px` `--border-subtle`, `--ctl-radius`, `--shadow-xs`, padding `md`, gap `sm`; badge uses `--comparison` text on `--surface` with a `1 px` dashed `--comparison` border. Width follows the parent column, max `64ch`.
- Status (polite): success and denied copy both use the approved message `Offline preview: grounded prompt staged (and copied when permitted) for Fabric IQ / MCP. Open Connections for endpoint details.` When the Clipboard API rejects or is absent, the textarea text is selected so the presenter can press `Ctrl+C`; no error dialog, no silent claim of sending.
- `Dismiss` and `Escape` inside the box remove it and return focus to the originating control.

### 3. Telemetry strips (`D74` `[data-twin-stream]`, `D76` `[data-offline-replay]`, `src/twin-stage.mjs`, `src/offline-waves.mjs`)

- Placement: one row at the top of the twin workbench, directly under `.tw-command-deck`, full width, height `<= 56 px` desktop so the `D61` fold budgets (`<= 400 px` at `1366x768`, `<= 600 px` at `390x844`) still hold. Connected and offline strips never render together.
- `[data-twin-stream]` content, left to right: state badge, wave progress bar, counts, source time and stream alias.
  - State badge: one of `Snapshot`, `Checking`, `Live`, `Delayed` or `Unavailable`. The offline default is `Snapshot` and reads `Snapshot · Synthetic · Not live`. Only a healthy `Eventhouse wave N/10` status sets `Live`; any other status clears `Live`. `onFrame` alone never sets `Live`, so `D76` offline replay stays `Snapshot` / `Offline replay`.
  - Wave progress bar: `<svg viewBox="0 0 100 10">` with `10` equal ticks, one per wave; ticks up to the current wave `N` are filled, later ticks are empty. The bar shows progress only, not share.
  - Counts: `Live N · Silent N`, counted as unique entities in the current wave, with tabular numerals.
  - Source time in ISO 8601 with offset, in `--mono` `--micro`.
  - Stream alias for `18`: the Python stream is labelled `Docklands-09`.
  - Share-height hatch bars (tick height proportional to live share, silent or unknown share in the hatch) are deferred to `D76` offline replay and are not part of the `D74` strip.
  - Badge colours: `Live` `--action`, `Delayed` and `Unavailable` `--comparison` with a dashed border, `Snapshot` and `Checking` `--secondary`; the word always carries the meaning. The shipped token set has no positive, caution or critical tokens, so none are introduced here.
- `[data-offline-replay]` reuses the same pulse and counts and adds controls: `Play` / `Pause` toggle button (`aria-pressed`), `Step wave` button, native `<input type="range" min="1" max="10" step="1">` labelled `Wave` with `aria-valuetext="Wave N of 10"`, and the fixed badge `Recorded replay (offline) · Synthetic · Not connected to Fabric` (badge never reads `Live`). Play advances one wave every `1500 ms` and stops at wave `10`; reduced motion keeps Play available but disables tick transitions. Leaving `Explore` pauses and clears timers.
- Silent assets named in `D74` (`F-14` / `FDR-06`, `MW-409` / `GNB-09`, `GSE-FUEL-07`) render as `Unknown` chips on the twin in every wave.
- Compact (`< 720 px`): counts wrap under the pulse; controls stay on one row with `44 px` targets; times collapse into a `title` plus an info control.

### 4. Companion desks for `02, 06, 07, 10, 11, 14, 15` (`D75`)

Same right-rail desk frame as `16`..`20` (`--surface`, `--border-subtle`, `--shadow-sm`, card radius, padding `lg`; stacks under the twin below `1200 px`). Order inside every desk: title row, one control group (segmented buttons with `aria-pressed`, steppers with `aria-valuenow`), primary visual (SVG, attribute geometry only), evidence ledger (table with tabular numerals, right-aligned amounts), one-line verdict in the polite live region, and `Rehearsal · session only` badge. Levers reset on reload and never write.

| Desk | Controls | Visual and ledger | Specific states |
|---|---|---|---|
| `02` `[data-hr-desk="mobility"]` | Department selector, month pair, suppression threshold toggle (`< 5` on / off for audit view only) | Monthly mobility bridge (joiners, leavers, transfers) in `1/40` FTE ticks; reconciliation row `110.75 -> 108.25 FTE` | Primary suppressed cells: hatch + `Suppressed`. Complementary cells: dotted outline + `Suppressed (complementary)`. Counts `< 5` never rendered in any state; zero employee-level rows |
| `06` `[data-mtm-desk="hedge"]` | Spot shock and forward shock segmented (`-10%`, `0`, `+10%`), EUR/USD fixing stepper | Cocoa forward curve (spot solid `--action`, shocked dashed `--comparison`), physical versus paper hedge bridge with cover ratio | Baseline cocoa closes at `EUR 114`; every bridge leg labelled with sign and unit (`USD/t`, `EUR k`) |
| `07` `[data-ml-desk="drift"]` | Grade selector (`All`, `A`, `B`), champion / challenger toggle | PSI two-bin decomposition: stacked bar `Mix shift` (solid) versus `Within-grade drift` (`45°` hatch); coverage matrix by week | Unlabelled outcomes: hatch + `Awaiting label`, never counted as error; gate verdict `Promote`, `Hold` or `Insufficient coverage` |
| `10` `[data-hosp-desk="census"]` | Denominator toggle (`Physical`, `Staffed`), census step | Waterfall `Physical -> Staffed -> Blocked -> Usable` with signed step labels | Incomplete ward coverage shows `Hospital-wide availability blocked · N of M wards reporting` and suppresses the total bar |
| `11` `[data-sust-desk="convoy"]` | Scheduled shipment `Include` / `Exclude`, delay stepper (days) | Days-of-supply burn line per item with reorder floor tick; closing stock ledger | Linen traces `+2 -> -5`; negative closing uses `--comparison` with hatch plus `Shortfall` text; `No writeback` badge |
| `14` `[data-parts-desk="fitment"]` | Seal confirmation, bearing candidate selector, buyer switch | Fitment equivalence matrix (dimension, load, seal) with pass, fail and `Unknown` cells; price tier ladder | `EUR 96` proposal; approval chip `Fictional approval · Dry run`; no purchase order language |
| `15` `[data-kanban-desk="wip"]` | Card loop cap stepper, `Create card` (dry run), `Hand over` | Shift-hour plan versus actual bars with `28`-unit gap callout; card loop rail; handover ledger | Dry-run card `K-104` uses dashed outline + `Dry run`; sealed production counts stay visibly unchanged with a lock glyph and text `Sealed` |

### 5. Interactive Ontology Graph (`D75`, `src/ontology-graph.mjs`, `[data-ontology-graph]`, `[data-ontology-inspector]`)

- Layout: two columns from `1200 px` (graph `2fr`, inspector `1fr`), stacked below. The preserved tabular edge list follows in a closed `<details>` titled `Edge list (N relationships)`. Mounted in both local and connected modes for `03, 05, 07, 08, 09, 11, 13, 16, 17, 18, 19, 20`.
- Graph: `<svg role="group" aria-label="<App> ontology, N entities, M relationships" viewBox="0 0 640 400">`. Deterministic layered layout: columns by entity type in first-seen order, rows sorted by ID, no physics simulation and no randomness. Caps: `<= 40` nodes and `<= 80` edges drawn; beyond that the graph shows the first `40` by degree with a `Showing 40 of N` note and the table remains complete.
- Nodes: `<g class="og-node" role="button" tabindex="-1">` with `<rect>` (card radius `6` in viewBox units, `--surface` fill, `--border-strong` stroke), type glyph, `--mono` ID label via `placeLabelsGreedy`, and a transparent hit rect. Roving tabindex: one tab stop into the graph, arrow keys move to the nearest node in that direction, `Home` / `End` first and last, `Enter` or `Space` selects, `Escape` clears selection. `Unknown` or provisional entities use dashed stroke plus hatch and the word `Unknown`.
- Edges: `<path class="og-edge">` with arrowhead marker, stroke `--secondary`; predicate label at midpoint (collision-checked). Selection states by class only: selected node `is-active` (`--action` `2 px` stroke), `1-hop` incident edges and neighbours `is-incident` (`--action` stroke), all others `is-dim` (class-driven opacity `0.4`, never hidden).
- Inspector: entity type, ID, degree, list of connected predicates (`predicate -> target`) as buttons that move selection, and `Stage Ontology MCP prompt`, which uses the `[data-staged-prompt]` component from section 2 in both modes. Empty state: `Select an entity to inspect its relationships.`

### 6. Quick Switcher and Prev / Next rail (`D76`, `src/shell.mjs`, `src/app.mjs`)

- Trigger `[data-open-switcher]`: secondary icon button in the sticky header next to `Settings`, label `Search experiences`, visible key hint `Ctrl K` (`⌘ K` on macOS) in `--micro`. `Ctrl+K` / `Cmd+K` opens from anywhere and prevents the browser default.
- `#quick-switcher`: native `<dialog>` opened with `showModal()`, width `min(640 px, 100vw - 32 px)`, top offset `12vh` (full-width top sheet below `720 px`), `--surface`, `--shadow-md`, card radius, backdrop `--canvas` at reduced opacity. Content: labelled `input role="combobox"` with `aria-controls`, `aria-expanded` and `aria-activedescendant`; `role="listbox"` results grouped by `Home`, `Experiences`, `Surfaces`; footer hints `↑ ↓ to move · Enter to open · Esc to close`.
- Results: each `role="option"` row shows ID badge, title, industry and persona in `--secondary`, capability chips (`Stream`, `Ontology`, `Rehearsal`). Ranking: exact ID, then title prefix, then any token match. Up to `24` results. Empty state `No experience matches "<query>"` (query rendered as text). `ArrowUp` / `ArrowDown` wrap within the list, `Enter` navigates and closes, `Escape` closes and restores focus to the invoker.
- `.exp-stepper-rail`: `<nav aria-label="Experience sequence">` with three native links `← NN Prev`, `Home`, `NN Next →`, each `44 px` high, secondary style, tabular IDs, keeping the active surface in the target hash (and dropping deep-link query values, which belong to one experience). No wrap: on `01` Prev and on `20` Next render as `aria-disabled` text, not links. Home: trailing end of `.experience-hero` from `720 px`, where the hero stays `<= 88 px` at `1366x768`; below `720 px` a single row directly under the hero.
- Deep-link status: when `src/url-state.mjs` drops parameters, one polite status reads `Ignored N link parameters` with no echo of the rejected values.

### Acceptance checks

Headless Edge gate across all `21` surfaces, both themes, `1366x768`, `1920x1080` and `390x844`: `0` CSP reports and `0` `style` attributes after opening `.ip-depth`, staging a prompt, running replay waves `1..10`, selecting ontology nodes and opening the switcher; `0` small SVG text or label collisions; fold budgets unchanged; focus returns to invoker after the switcher, staged prompt dismiss and inspector clear; keyboard-only paths for every control above.

## D71 | v1.2 Spatial Twins, Desks and `[data-id="19"]`, `[data-id="20"]` Palettes

Approved 2026-12-26 ([D71](DECISIONS.md)). Defines tokens, 3D twin geometry and companion desks for `19` Reinsurance and `20` Aviation before any UI code (`D71` build, `D72` gate). Briefs: [19](experiences/19-reinsurance.md), [20](experiences/20-aviation.md).

- **Palettes (`src/tokens.css` defines `--canvas`, `--surface`, `--ink`, `--action`, `--comparison` per `data-id` exactly as below; `--muted` and `--border` are the design reference for derived chart strokes and must not appear as raw colours outside `tokens.css`):**
  - `[data-id="19"]` (**19 Catastrophe Reinsurance Tower** - Lloyd's marine slate with actuarial burgundy action and copper comparison):
    - Light: `--canvas: #F4F1EC`, `--surface: #FFFFFF`, `--ink: #1C2430`, `--muted: #525C69`, `--border: #D4CDC2`, `--action: #7A1F38`, `--comparison: #8B4513`
    - Dark: `--canvas: #12161D`, `--surface: #1C222C`, `--ink: #F3EEE7`, `--muted: #AAB2BE`, `--border: #363F4C`, `--action: #FFA3B5`, `--comparison: #F0B27A`
  - `[data-id="20"]` (**20 Airport Gate Turnaround & De-Icing Twin** - apron night cobalt with taxiway amber and instrument cyan):
    - Light: `--canvas: #EEF3F9`, `--surface: #FFFFFF`, `--ink: #0E1D33`, `--muted: #475A74`, `--border: #C2CEDF`, `--action: #123FA0`, `--comparison: #865100`
    - Dark: `--canvas: #070F1E`, `--surface: #0F1B31`, `--ink: #EAF2FF`, `--muted: #9CB0CF`, `--border: #233658`, `--action: #5CE1F4`, `--comparison: #FFC247`
- **Measured WCAG 2.x contrast (2026-12-26, relative luminance formula), surface / canvas:**

| Token | 19 light | 19 dark | 20 light | 20 dark |
|---|---|---|---|---|
| ink | 15.62 / 13.86 | 13.84 / 15.71 | 16.91 / 15.15 | 15.26 / 17.01 |
| muted | 6.79 / 6.03 | 7.47 / 8.48 | 7.04 / 6.31 | 7.80 / 8.69 |
| action | 10.09 / 8.96 | 8.49 / 9.63 | 9.36 / 8.39 | 11.08 / 12.34 |
| comparison | 7.10 / 6.30 | 8.64 / 9.80 | 6.58 / 5.90 | 10.69 / 11.91 |

  All text tokens exceed `4.5:1` and all graphic tokens exceed `3:1`. Action and comparison differ by hue only (`1.02:1` to `1.42:1` against each other), so every pair also differs by label and pattern: solid fill versus `45°` hatch for ceded versus reinstatement in `19`, solid bar versus dashed outline for critical versus slack in `20`. `Unknown` always uses the shared diagonal hatch plus the word `Unknown`, never colour alone. `--border` is decorative only (below `3:1`, as in `16`..`18`) and never the sole boundary of a control.
- **3D CAD twins (`Explore`, `createCadRig`, HTML `.tw-pin-chip` overlays, text-free `{ mode: 'thumb' }` Home bookplates):**
  - `19 Reinsurance`: Trimetric treaty tower of five stacked translucent slabs (`RET` opaque slate, `L1`..`L4` glass) with slab height proportional to limit (`50`, `50`, `100`, `150`, `150 EUR m`; minimum `18 px` rendered height so `L1` stays targetable). Ceded fill rises inside each slab in `--action`; a narrow side bar in `--comparison` hatch shows reinstatement used. The plinth carries wind-field isobars and flood-basin contours over zones `CZ-01`..`CZ-08`; `CZ-03` and unverified-geocode zones are hatched with an `Unknown` chip, and the slab above known net loss shows a dashed `Unknown` cap rather than an empty slab. Exhausted aggregate renders a closed top cap with `Exhausted`.
  - `20 Aviation`: Concourse spine with Pier A (`G-A01`..`G-A06`) and Pier B (`G-B01`..`G-B06`) contact stands at `30°` angles, articulated boarding bridges, stand wingspan envelopes drawn as ground outlines (`Code C` `36 m`, `Code E` `65 m`, `G-B06` split into `L`/`R` halves), GSE envelopes for fuel, baggage and catering, and remote pad `PAD-W1` (2 bays) with a holdover countdown arc that empties clockwise and becomes a hatched `Expired` ring. Silent assets and stands render desaturated wireframes with an `Unknown` chip, never a green `Ready` state.
- **Companion desks (inside `Explore`, same right rail as `16`..`18`):**
  - `[data-reins-desk="tower"]`: segmented control `168 h` / `72 h` (one home, top of desk), stress lever `0%`, `+10%`, `+20%`, then the layer ledger with columns Layer, Attachment, Ceded, Reinstatement premium, Net benefit, Aggregate left. Amounts in `EUR m` with 2 decimals, tabular numerals, right aligned. Provisional rows carry an `Unknown exposure` badge.
  - `[data-aviation-desk="turnaround"]`: turn selector, CPM Gantt (one row per task, `--action` solid for zero slack, dashed `--comparison` slack tail with `+N min` label), per-task delay stepper (`0` to `+15 min`, step `1`), precipitation segmented control and taxi-queue stepper. Holdover bar shows elapsed versus floor with the floor as a labelled tick. Slot strip shows `[-5, +10] min` band with the `ETOT` marker.
- **Workbenches:** `19` `Report` `Layer Erosion` (per-occurrence erosion waterfall + ledger), `Detail` `Bordereau Audit` (zone audit table + `Unknown` blockers). `20` `Report` `Slot Risk` (tolerance strip + slot-risk table), `Detail` `Stand & HOT Audit` (stand fit matrix + holdover bars + silent asset rows). Same two-column frames and table scroll rules as `D58`-`D62`.
- **Layout and accessibility floor:** identical to `D67` (`style-src 'self'`, `<= 88 px` hero at `1366x768`, `>= 44 px` targets, `--svg-font-floor` `>= 11 px` desktop and `>= 10 px` mobile, `placeLabelsGreedy` zero collisions, keyboard orbit and zoom, reduced-motion `Turntable` guard). Steppers and segmented controls are native buttons with `aria-pressed` or `aria-valuenow`; lever changes keep focus on the control and announce the changed result in one polite live region.

## D67 | Proposed v1.1 Spatial Twins, Workbenches and `[data-id="16".."18"]` Palettes

Approved for specification review 2026-12-26 ([D67](DECISIONS.md)). Defines visual tokens, 3D spatial twin geometry and two-column Decision & Evidence Workbenches for the three `v1.1` experiences (`16` Grid, `17` Pharma, `18` Telecom) ahead of implementation (`D68`):

- **Domain colour palettes (`src/tokens.css`, WCAG AA `>= 4.5:1` body ink & action contrast against surface/canvas in both themes, zero raw colours outside `tokens.css`):**
  - `[data-id="16"]` (**16 Grid & BESS Dispatch** - mineral dielectric teal & warm copper busbar accent):
    - Light: `--canvas: #EEF6F4`, `--surface: #FFFFFF`, `--ink: #102A2E`, `--muted: #466166`, `--border: #BFD4D0`, `--action: #00635B`, `--comparison: #8A4500`
    - Dark: `--canvas: #0B1B1F`, `--surface: #142B30`, `--ink: #EAFBF8`, `--muted: #9DC0C6`, `--border: #284A52`, `--action: #5CEAC8`, `--comparison: #FFC074`
  - `[data-id="17"]` (**17 Pharma Cold-Chain Release** - cleanroom cobalt & stability-excursion rose):
    - Light: `--canvas: #F2F6FC`, `--surface: #FFFFFF`, `--ink: #17263C`, `--muted: #4E5F7A`, `--border: #C6D4EA`, `--action: #1B4F9C`, `--comparison: #8C3B5A`
    - Dark: `--canvas: #0E1726`, `--surface: #18263D`, `--ink: #EEF4FF`, `--muted: #9EB2D4`, `--border: #2B4063`, `--action: #8CC0FF`, `--comparison: #FF9EC4`
  - `[data-id="18"]` (**18 5G RAN & Fiber Slice Twin** - spectrum violet & coherent optical cyan):
    - Light: `--canvas: #F5F2FB`, `--surface: #FFFFFF`, `--ink: #221B3A`, `--muted: #5C537A`, `--border: #CFC6EA`, `--action: #5B3296`, `--comparison: #0A6470`
    - Dark: `--canvas: #151226`, `--surface: #221D3A`, `--ink: #F3EEFF`, `--muted: #B3A8D4`, `--border: #3B3261`, `--action: #C7A6FF`, `--comparison: #6AE4EE`
- **3D CAD Spatial Twins (`Explore`, `createCadRig` + HTML `.tw-pin-chip` overlays + `{ mode: 'thumb' }` text-free Home bookplates):**
  - `16 Grid`: 110/20 kV switchyard pad with finned oil transformers (`T1`, `T2`), portal busbar gantries, four radial feeder trenches (`F-11`..`F-14`), containerized `BESS-A`/`BESS-B` bays with HVAC manifolds, and `PV-West` inverter skids. Silent RTU feeders render desaturated wireframes with diagonal `Unknown` pin badges rather than green idle states.
  - `17 Pharma`: Cutaway Grade-C GMP cold-vault (`2-8 °C` stability racks + `-70 °C` cryo-freezers), dual-door airlock dock, instrumented passive shipper pallets (`PAL-201`..`PAL-206`) and amber quarantine cage. Expired logger calibration shows a dashed `Quarantined` chip distinct from red kinetic `Breach` chips.
  - `18 Telecom`: Three urban rooftop 3-sector Massive-MIMO masts (`Site-Harbour`, `Site-Midtown`, `Site-Rail`) with translucent directional RF beams linked over subterranean DWDM metro fiber ring `Ring-North` (`Span-N1`..`Span-N4`) to edge `DU/CU` racks and `UPF` slice blades. Optical cut on `Span-N1` renders an open break marker and amber eastbound protection flow on `Span-N2`.
- **Shared layout & accessibility floor:** Identical D58-D62 invariants apply (`style-src 'self'`, header-only surface switcher, `<= 88 px` `.experience-hero` at `1366x768`, `<= 400 px` desktop / `<= 600 px` mobile Explore visual start, `>= 44 px` touch/pointer hit areas, `--svg-font-floor` `>= 11 px` desktop / `>= 10 px` mobile, `placeLabelsGreedy` zero-collision SVG text, keyboard orbit/zoom and reduced-motion `Turntable` guard).

## D58-D62 | Interaction Fidelity, Strict CSP, HTML Pin Overlays, Fold Compaction and Collision-Free Labels

Approved 2026-12-24 ([D58](DECISIONS.md)). Refines the D55 design system across `Home` and `01`..`15` while preserving all tokens, privacy boundaries, unknown-versus-zero rules and zero-dependency constraints:

- **Single surface navigation home & compact hero (`src/shell.mjs`, `src/app.mjs`, `src/industry.mjs`, `src/gallery.css`).** Supersedes D55's duplicate surface pills inside `.experience-hero`: the sticky top bar (`Explore`, `Report`, `Detail`, `Guide`) is the single surface switcher (`includeSurfaces: false` in `experienceHero`), while `.experience-hero` renders a compact single-line bar (`<= 88 px` at `1366x768`) with ID badge, `h1`, inline domain/persona meta and concise decision question.
- **Segmented 3D Command Deck & above-the-fold viewports (`src/twin-stage.mjs`, `src/cad3d.mjs`, `src/gallery.css`).** `.tw-command-deck` pairs shader pills (`Solid`, `X-Ray`, `Delta`), primary camera controls (`Reset`, `Turntable`) plus a `More` overflow menu (`Zoom +`, `Zoom −`, `Top`, `Front`, `Side`), and compact domain replay/stress controls so every Explore primary visual begins `<= 400 px` from viewport top at `1366x768` and `<= 600 px` at `390x844`. Under `prefers-reduced-motion: reduce`, `Turntable` renders `aria-disabled="true"` and announces why motion is suppressed instead of silently no-opping.
- **Crisp HTML `.tw-pin-chip` overlays & `--svg-font-floor` (`src/twin-stage.mjs`, `src/cad3d.mjs`, `src/art.mjs`).** Supersedes SVG `<text>` inside `.tw-pin`: 3D badges render as crisp HTML `<button class="tw-pin-chip">` (interactive) or `<div class="tw-pin-chip">` (readout) overlays positioned via `--pin-x`/`--pin-y` CSS custom properties with synchronized SVG leader stems, real-pixel `ResizeObserver` relayout, and compact `< 560 px` priority filtering. Remaining SVG chart/diagram text honours `--svg-font-floor` (`>= 11 px` desktop, `>= 10 px` mobile), and Home bookplates render in text-free `{ mode: 'thumb' }`.
- **44 px touch/pointer targets, favicon exception & strict CSP (`src/gallery.css`, `src/studio.css`, `src/industry.css`, `src/insights.mjs`, `src/favicon.svg`).** Compact controls maintain `>= 2.25rem` (`36 px`) visual height on desktop with `::before { inset: -4px }` hit expansion and `var(--target)` (`44 px`) on `< 640 px` screens. All inline `style="..."` attributes are replaced by semantic CSS classes and SVG presentation attributes. Standalone `src/favicon.svg` is loaded outside document CSS by the browser tab chrome and is the single documented exception using static brand hex fills.
- **Stretched Report visuals, scrollable Detail tables, status-badged Settings & deterministic label layout (`src/label-layout.mjs`, `src/industry-visuals.mjs`, `src/twins-*.mjs`).** Two-column Report frames stretch chart height to match the evidence register; wide Detail tables scroll cleanly inside `.ip-table-scroll`; `Settings` scrolls within `calc(100dvh - 4rem)` with `Active`/`Configured`/`N/A` badges; and `placeLabelsGreedy` + ISO dimension arrowheads eliminate SVG/HTML label overlaps and viewBox clipping across all 16 surfaces.

## D55 | Precision Typography, Control & Surface Architecture, and App-by-App Hero & Visual Deepening

Approved 2026-12-22. Readers: the owning coder, tester and reviewer for
`feat/d55-hero-explore-twins`. Work proceeds one surface at a time (design
system, then `Home`, then the Experience Hero Bar, then the shared studio, then
`01`..`15` in order); each step is analysed, reviewed, designed, planned and
fixed before the next begins.

### Invariants (apply to every rule below)

- Preserve every Fabric contract: Direct Lake, Fabric SQL (`05`), Finance,
  Eventstream/Eventhouse (`04`, `08`, `09`), D30 HR `< 5` suppression,
  D43/D47/D50/D51 unknown-versus-zero rules, `13` bitemporal notice cutoffs and
  non-persistent `14`/`15` rehearsals. No operational writes, no simulated live
  results, no hidden fallback.
- Token purity: zero raw hex, `rgb()`, `rgba()`, `hsl()` or named colours outside
  `src/tokens.css`. New colour derivations use `color-mix(in srgb, var(--x) N%,
  var(--y) | transparent)` only.
- Keep every existing `:root` custom property name in `src/tokens.css`
  (`--xs`..`--hero`, `--tight`, `--card`, `--pill`, `--target`, `--sheet`,
  `--preview`, `--page`, `--ring`, `--offset`, `--quick`, `--font`, `--caption`,
  `--label`, `--body`, `--section`, `--title`, `--figure`) and every light, dark
  and `[data-id]` colour token. New tokens are additive.
- Zero new dependencies. Keyboard, focus ring, `prefers-reduced-motion` and
  `:root.reduced` behaviour stay intact; every new motion collapses at
  `--quick: 0ms`.
- Verify both themes at `1366x768`, `1920x1080` and a `390px` narrow width.

### 1. Typography, hierarchy and rhythm

Files: `src/tokens.css`, `src/gallery.css`, `src/studio.css`,
`src/industry.css`, `src/rehearsal.css`.

- **New tokens in `:root`:**
  - `--sans: var(--font);` (alias; `--font` remains the source).
  - `--mono: ui-monospace, "Cascadia Mono", Consolas, monospace;`
  - `--micro: 600 0.6875rem/1.25 var(--sans);` (11 px, badges and axis labels)
  - `--data: 500 0.8125rem/1.4 var(--sans);` (13 px, table cells and readouts)
  - `--track-display: -0.028em;` applied to `--figure` and `h1` display text.
  - `--track-title: -0.018em;` applied to `--title` and `--section` headings.
  - `--section-gap: 1.75rem;` (28 px) top margin before section headings.
- **Asymmetric rhythm.** A heading's top margin is always larger than its gap
  to the following content: `h2`/`h3` use `margin-block: var(--section-gap)
  var(--sm)`; the first heading in a container uses `margin-top: 0`. Testable:
  computed `margin-top` > `margin-bottom` for every `h2`/`h3` not first in its
  container.
- **Tabular numerals.** `font-variant-numeric: tabular-nums` on every numeric
  KPI, figure, axis label, tick, badge, count, percentage, clock, timestamp and
  table numeric column (`.kpi`, `.figure`, `.metric`, `.badge`, `.count`,
  `.clock`, SVG `text` in charts and twins, `td[data-num]`).
- **No uppercase eyebrow kickers.** Remove `.os-kicker` from markup and CSS.
  No `text-transform: uppercase` on any element rendered above a heading.
  Context moves into sentence-case metadata after the `h1` or into hero pills.
- **Type use.** `--micro` for badges, legends, axis ticks; `--data` for table
  cells and inspector values; `--mono` only for IDs, UUIDs, ISO timestamps and
  code snippets (`mcp.json`).

### 2. Buttons, chips, boxes, borders and elevation

- **New tokens in `:root`:**
  - `--ctl-radius: 0.5rem;` (8 px)
  - `--border-subtle: color-mix(in srgb, var(--border) 46%, var(--surface));`
  - `--border-strong: color-mix(in srgb, var(--border) 82%, var(--surface));`
  - `--shadow-xs: 0 1px 2px color-mix(in srgb, var(--ink) 10%, transparent);`
  - `--shadow-sm: 0 1px 2px color-mix(in srgb, var(--ink) 8%, transparent), 0 4px 12px color-mix(in srgb, var(--ink) 7%, transparent);`
  - `--shadow-md: 0 2px 4px color-mix(in srgb, var(--ink) 9%, transparent), 0 12px 28px color-mix(in srgb, var(--ink) 12%, transparent);`
  - All shadows have a positive y offset and no zero-offset spread; no glow
    halos (no shadow coloured with `--action` or `--comparison`).
  - Because the border tokens resolve against `--surface`, they stay correct
    per theme and per `[data-id]`; they are declared on `:root` and re-declared
    nowhere else.
- **Three-tier control hierarchy.**
  1. **Primary** (`.primary`, `.rh-primary`, `[aria-pressed="true"]`): solid
     `var(--action)` fill, `var(--surface)` ink, `1px solid var(--action)`,
     `var(--shadow-xs)`, `var(--ctl-radius)`. Hover darkens via
     `color-mix(in srgb, var(--action) 88%, var(--ink))`. Never underlines.
  2. **Secondary** (`button`, `select`, `summary`, `.btn`): `var(--ctl-radius)`
     (replacing the 12 px `--card` radius on controls), `1px solid
     var(--border-subtle)`, `var(--surface)` fill, `var(--ink)` text. Hover
     shifts border to `color-mix(in srgb, var(--action) 55%,
     var(--border-subtle))`; no text underline.
  3. **Chip** (`.chip`): `var(--pill)` radius, explicit `1px solid
     var(--border-subtle)` and `var(--surface)` background so chips stay crisp
     on `--canvas` (`.studio`, `.tw-controls`, `.gd-q-row`). Active chip uses
     the primary tier.
  - Only `a:hover` underlines. Testable: no `button`, `.chip`, `summary` or
    `select` has `text-decoration: underline` on `:hover`.
  - Minimum hit target stays `var(--target)` (44 px) on touch-relevant
    controls; dense desktop toolbars may render 32 px visual height inside a
    44 px hit area.
- **Workbench frames.** `.cover`, `.tw-root`, `.bt`, `.pl`, `.cf-root`,
  `.studio`, `.rehearsal .rh-panel`, `.industry` and `.reader` use `1px solid
  var(--border-subtle)`, `var(--shadow-sm)`, `var(--card)` radius,
  `var(--surface)` fill. Outer spacing between frames: `var(--lg)` to
  `var(--xl)`. Internal label-to-value grouping: `2px` to `var(--xs)`. Nested
  boxes inside a frame drop their shadow and use `--border-subtle` only (one
  elevation level per frame). Dividers inside frames use `--border-subtle`;
  `--border-strong` is reserved for table headers, selected rows and input
  focus-adjacent edges.

### 3. Hero pages

- **`Home` (`src/app.mjs`, `src/art.mjs`, `src/gallery.css`).**
  - Command bar: search input with a visible `/` `<kbd>` hint badge (`--micro`,
    `--mono`, `--border-subtle`), hidden once the input has focus or text.
  - Facet filters render as bordered chips, each showing its live match count
    (`Live Streams 3`) in tabular numerals; active facets use the primary tier
    and expose `aria-pressed`.
  - Mosaic cards: `var(--shadow-sm)` at rest, `var(--shadow-md)` plus
    `translateY(-2px)` on hover/focus-within (no motion when reduced).
  - Bookplates (`src/art.mjs`, all 15 slugs): shaded structural planes (three
    face tones via `color-mix` of `--action`/`--surface`/`--ink`), a datum
    crosshair at the model origin and crisp leader-line callouts. Token pure.
  - Card footer: `Explore` (primary) followed by `Report` and `Guide`
    (secondary), one row, left aligned.
- **Experience Hero Bar (`.cover-compact`, `src/app.mjs`,
  `src/gallery.css`).** On `Explore`, `Report` and `Detail`, one bar replaces
  any stacked header boxes and contains, in order: the experience ID badge
  (`01`, `--mono`, `--micro`), persona and industry pills (chip tier), the `h1`
  title (`--title`, `--track-title`), the core decision question (`--body`,
  `--secondary`), and surface quick-pills (`Explore`, `Report`, `Detail`,
  `Guide`) with the current surface marked `aria-current="page"`. Testable:
  exactly one `h1` and no second header frame above the first workbench;
  primary content starts within the first `1366x768` viewport.

### 4. Shared Explore studio and app-by-app deepening

- **Shared studio (`src/studio.mjs`, `src/insights.mjs`, `src/studio.css`).**
  - `.studio .register` exposes `Ask Fabric IQ ↗` (prefill only, no
    auto-submit) and `Decision Brief` (ISO 8601 timestamp, snapshot identity
    and provenance) for the selected scenario mark; both disabled until a mark
    is selected.
  - Charts `bridge`, `trend`, `bars`, `diverge`, `grid`, `floor`, `beds` and
    `chips` gain horizontal and vertical reference gridlines
    (`--border-subtle`, 1 px), axis ticks (`--micro`, tabular), and a callout
    badge on the selected mark showing its value or `Unknown`.
  - `05` `globe()`: pointer drag controls `yaw` and `pitch` (pitch clamped to
    ±80°), wheel controls `zoom`, a `Reset globe` secondary button restores the
    default camera, limb shading via a radial `color-mix` gradient, port
    labels, and dashed geodesic arcs whenever ETA is `null` or unknown (for
    example `S-403` in the Morning cut). Unknown ETA never renders as solid or
    as zero.
- **Per-app upgrades.** Each item is one testable visual or interaction change
  within that app's existing data contract.
  - `01 Executive`: consolidation bridge datum line at zero and ledger variance
    pills (signed, tabular).
  - `02 HR`: transfer skybridge flow pulses, trend confidence area, and a clear
    `< 5` vault state that never shows a reconstructable value.
  - `03 RCA`: fault-onset `0 min` datum, one unioned 30 min downtime bracket,
    and visual separation of precursors from the fault.
  - `04 Plant Live`: `85%` OEE target ticks on grid tiles and refined ISA-95
    bay controls; stopped and silent stay distinct.
  - `05 Logistics`: interactive 2-axis 3D globe, dashed unknown-ETA arcs and
    gantry trolley motion (reduced-motion safe).
  - `06 MTM`: silo fill sight-glasses and signed FX/price waterfall connectors.
  - `07 ML Fleet`: `0.20` TVD drift plane and prior-period benchmark markers.
  - `08 Car Fleet`: SoC readiness threshold markers (`60%`/`70%`/`80%`) and
    crisp bay telemetry badges; stale and silent excluded from ready capacity.
  - `09 Building Twin`: extruded 3D room slabs in `floorPlan` with HVAC,
    occupancy and unknown hatch, plus refined BIM controls.
  - `10 Hospital`: ward capacity legend swatches, `%` occupancy readouts and a
    cross-wing transfer corridor.
  - `11 Sustainment`: 4-day receipt exclusion gate line and hoist rig.
  - `12 Retail`: waterfall step connectors and a return-loop flow.
  - `13 Palafabric`: structured bitemporal sector notice cards with capacity
    meters and dual borders on conflicts; notice cutoffs unchanged.
  - `14 Spare Parts`: `Ø35 mm · 2RS` tolerance callouts and an interactive
    5-stage procurement progress rail in `src/rehearsal.mjs` (non-persistent).
  - `15 Kanban`: hourly target line across 3D pallet stacks, 4-lane Kanban
    count badges and a 3-step shift handover rail in `src/rehearsal.mjs`
    (non-persistent).

### Acceptance checks

- `scripts/check.ps1` passes; the token-purity scan finds no raw colour outside
  `src/tokens.css`; `package.json` dependencies unchanged.
- No `.os-kicker` selector or markup remains.
- Every new token resolves in light, dark and all 15 `[data-id]` scopes.
- qa screenshots for `Home` and each of `01`..`15` (`Explore`, plus `Report`
  hero) in both themes at `1366x768`.

## D54 | Every-route 2035 Decision Workbench, Flight-Deck Guides and Live Fabric Hub

Extend the 2035 Spatial Decision Operating System from `Explore` across all
remaining surfaces (`Report`, `Detail`, `Guide`, `Home` and `Connections`) so
every route in all 16 apps operates as an executive decision and provenance
instrument.

- **Interactive `Report` & `Detail` Decision Workbench (`src/industry.mjs`,
  `src/industry.css`, `src/depth-view.mjs`).** Pair the ~60% SVG visual canvas
  with a ~40% interactive **Evidence Register & Record Inspector** on wide
  screens (`>= 1080px`) and clean vertical stacking on narrow screens. Provide
  instant client-side evidence row filtering, keyboard/pointer column sorting
  (`aria-sort`) that preserves `Unknown`, `Withheld`, `Suppressed (< 5)`, `···`
  and the em dash glyph (`U+2014`) distinctly at the tail rather than coercing missing data to `0`,
  clickable/keyboard-selectable rows (`aria-selected`) with a live **Selected
  Record & Provenance Inspector**, and closed-loop **`Ask Fabric IQ ↗`** +
  ISO-8601 **`Decision Brief`** actions on both standard evidence tables and
  expanded `Explore scenario` (`depth-view.mjs`) rows. Lead headers with `h1`
  followed by concise sentence-case metadata rather than uppercase eyebrow
  kickers.
- **Cross-route `Ask Fabric IQ` & Enriched `Connections` (`src/connected.mjs`,
  `src/app.mjs`, `scripts/standalone.mjs`).** Mount the authenticated `Ask
  Fabric IQ` dock in `askOnly` mode on connected `Report`, `Detail` and `Guide`
  routes so grounded prompts launched from evidence rows or guide walkthroughs
  populate a live model query dock immediately on the current page without
  auto-submitting. Surface verified native **Power BI Report** deep links when
  `binding.report` is present and provide a copyable, secret-free **VS Code
  `mcp.json`** snippet alongside `Copy MCP address` in `Connections`.
- **Interactive `Guide` Presenter Flight Deck (`src/app.mjs`, `src/gallery.css`).**
  Lead each Guide with a token-pure **Fabric Architecture & Lineage Pipeline
  SVG** adapted to that demo's real architecture (`Eventstream + Eventhouse` on
  `04/08/09`, `Fabric SQL` on `05`, `< 5` cohort privacy gate on `02`,
  bitemporal notice cutoffs on `13`, non-persistent rehearsal boundary on
  `14/15`, and configured `Ontology` graph on `03/05/07/08/09/11/13`), a direct
  surface jump bar (`Explore 3D Twin`, `Report`, `Detail`, `Connections`), and
  one-click **`Ask Fabric IQ ↗`** buttons on every example question.
- **Keyboard 3D CAD Orbit & Home Mission Lenses (`src/cad3d.mjs`, `src/app.mjs`).**
  Support full keyboard 3D viewport control (`Arrow` keys to orbit/tilt, `+/-`
  to zoom, `0` to reset cutaway, `r` to toggle turntable) on focused 3D `<svg>`
  stages, and add **Mission Lens** filter presets (`All 15`, `Live Streams`,
  `Ontology Graph`, `Workflow Rehearsals`) plus direct `Report` quick-links on
  Home cards while preserving all facet, search and browser history contracts.

## D53 | 2035 Spatial Decision Operating System across Home and all 15 experiences

Unify the gallery directory and all 15 standalone apps (`01`..`15`) as a cohesive,
above-the-fold **Spatial Decision Operating System**: every working screen pairs a
3D interactive CAD twin with counterfactual stress simulation, grounded AI
context handoff and bitemporal/provenance receipts while remaining 100%
zero-dependency and token-pure.

- **Home Spatial Command Mosaic (`src/app.mjs`, `src/gallery.css`).** Default
  Home cards to bespoke trimetric **3D Blueprints** (`src/art.mjs`) with an
  instant **3D Blueprints / Photography** surface switcher, workspace topology
  strip (`15 Spatial Twins · 15 Direct Lake Models · 15 Analysts · 3 Eventhouse
  Streams · 7 Ontologies`), `/` keyboard search focus and per-card capability
  telemetry tags (`3D TWIN`, `LIVE STREAM`, `ONTOLOGY`, `DIRECT LAKE`,
  `REHEARSAL`).
- **Above-the-fold working command header & upright precision type.** Replace
  stock-photo hero pushdowns on `Explore`, `Report` and `Detail` with a compact
  `.cover-compact` command bar so the 3D twin and primary exception register
  appear in the first `1366x768` viewport without scrolling; retain editorial
  bookplate framing on `Guide`. Remove `900 italic` display styles and >`1px`
  side accent stripes across `gallery.css`, `studio.css`, `industry.css` and
  `rehearsal.css`.
- **2035 3D CAD shader, shadow, reticle & HUD engine (`src/cad3d.mjs`,
  `src/twin-stage.mjs`, `04`, `08`, `09`).** Cast orthographic ground-plane
  contact shadows for elevated 3D solids; support `CAD Solid`, `X-Ray`
  holographic wireframe and `Variance` anomaly-isolation shader modes; render a
  live rotating 3D `X·Y·Z` axis gizmo, `YAW / PITCH / ZOOM` readout and 3D
  bounding target reticle around the active node; and add `Auto-orbit` turntable
  plus `Theater` (`Esc` to exit) full-bleed viewport expansion.
- **Counterfactual stress levers & closed-loop AI/Decision Brief handoff.**
  Equip every twin (`01`..`15`) with a domain-authentic counterfactual stress
  slider showing live `Baseline -> Simulated` impact without mutating underlying
  Fabric rows or breaking domain guardrails, plus one-click **`Ask Fabric IQ`**
  context prefill (`fabric-iq:prefill` into `.history-panel`) and an inline
  copyable **`Decision Brief`** provenance receipt.

## D52 | Gallery-wide 3D CAD system twins, domain ontologies and replay workbenches

Extend the zero-dependency 3D trimetric CAD architecture (`src/cad3d.mjs` +
`src/twin-stage.mjs`) across all remaining experiences (`01`, `02`, `03`, `05`,
`06`, `07`, `10`, `11`, `12`, `13`, `14`, `15`) and upgrade all remaining Home
and Guide bookplates (`src/art.mjs`) to cohesive 3D trimetric CAD illustrations.
Every twin uses only its experience's `[data-id]` CSS tokens and `color-mix()`
derivations, provides drag-to-orbit, wheel zoom, camera presets (`3D Cutaway`,
`Orbit 3D`, `Top plan`, `Section`, `−`, `+`, `Reset 3D`), keyboard-accessible
node selection, a domain ontology/provenance inspector, and a deterministic
replay or counterfactual scrubber (`Play`/`Pause`, step controls, slider) that
stops cleanly on route exit and honours `prefers-reduced-motion`.

- **Enterprise, finance, HR and commercial twins (`01`, `02`, `06`, `12`).**
  `01 Executive Briefing` mounts a 3D corporate consolidation campus and
  6-pillar ledger variance bridge (`Plan -> Income, Fees, Rebates, Payroll,
  Operating, Costs -> Actual`) synced with the 96-cell unit explorer. `02 HR
  Reporting` renders a 3D organizational campus with internal transfer
  skybridges distinct from external hires/exits and frosted locked vaults for
  D30 small-group (`< 5`) suppressed scopes. `06 Commodity Purchasing & MTM`
  models 3D octagonal cocoa, sugar and butter port silos feeding a roasting
  vessel beside a 5-step EUR/USD Price/FX/Quantity revaluation plinth. `12
  Retail Profitability` models 3D Store, Delivery and Collection sortation
  chutes with a returns grading loop and a 7-stage Gross-to-Contribution
  waterfall.
- **Industrial, mechanical CAD and lean manufacturing twins (`03`, `14`, `15`).**
  `03 Root Cause Investigator` renders a 3D rotary filler turret and case
  packer drive train with `-15..+30 min` fault scrubbing, unioned stop math
  (`30 min` on Filler, never `40 min`) and precursor-versus-causation rules.
  `14 Spare Parts Assistant` leads the procurement rehearsal with a 3D
  axially explodable centrifugal pump `P-04` and `Ø35 mm BR-351 2RS` sealed
  ball-bearing CAD assembly (`0%..100%` explode slider, `2RS` vs `ZZ` gate,
  `NW01` stock shelf). `15 Manufacturing Kanban` leads the handover rehearsal
  with a 3D North Works Line 04 cell, `09:00` late-tray starvation buffer,
  hourly pallet stacks (`06:00..13:00`), Andon stack and 4-lane Kanban stand.
- **Maritime, MLOps, clinical, sustainment and bitemporal twins (`05`, `07`, `10`, `11`, `13`).**
  `05 Global Logistics` pairs its 3D corridor globe with a 3D ship-to-shore
  port gantry and container berth replay rig (`0..56 h`, keeping `S-403`
  missing estimate explicitly unknown). `07 ML Model Fleet Manager` models a
  3D liquid-cooled GPU inference cluster, grade-splitting prism (`All`, `A`,
  `B`), TVD drift chambers (`0.20` gate) and delayed label maturity (`80%`
  gate). `10 Hospital Capacity` renders a 3D four-wing clinical pavilion
  (`East`, `West`, `North`, `South`) with `Staffed` vs `Usable` denominator
  switching and hatched missing census (`North` at `09:00`). `11 Defence
  Sustainment` renders a fictional civilian-style high-bay support warehouse
  with receiving dock, QA acceptance cage and 4-day receipt exclusion check.
  `13 Palafabric` renders a 3D civil tabletop district model with bitemporal
  `09:30` Original versus `10:30` Corrected knowledge cuts, separating relayed
  copies from independent desk notices without mutating prior cuts.

## D51 | Connected Car Fleet: 3D trimetric EV mobility depot and charging canopy

Lead `08` Explore with a rotatable, zoomable 3D trimetric CAD depot cutaway
(`createCadRig`, `+20 px` bay rake, `-54 px` depth return, plumb verticals) of
**Central & Airport Mobility Depots** paired with a priority-ordered readiness
wall, ontology/session inspector, synchronized SoC and pickup-gap traces, and
live `F08_Emitter` stream viewport controls. Use only `[data-id="08"]` tokens
(`--canvas`, `--surface`, `--ink`, `--action`, `--comparison`, `--focus`,
`--border`, `--muted`, `--tint`, `--compare-tint`) and `color-mix()`
derivations; zero raw colours, street maps, GPS coordinates, driver IDs, remote
vehicle actions or new dependencies.

- **Trimetric gull-wing solar canopies, substation poché and 8 EV bays.** Step
  an open-section MV substation and `500 kWh` BESS switchgear tower on the left
  and a glazed pickup dispatch kiosk on the right above `45°` concrete slab
  poché and diagonal earth hatch. Span eight angled charging stalls (`B01` to
  `B08`) across **Canopy A · Central** (`EV-101` to `EV-104` / `Car01` to
  `Car04`) and **Canopy B · Airport** (`EV-201` to `EV-204` / `Car05` to
  `Car08`) around a central circulation apron. Sculpt each stall with a 3D
  `150 kW DC` / `22 kW AC` charger pedestal (`CH-01` to `CH-08`), dynamic
  tether cable and upward energy chevrons when charging, sculpted 3D EV body by
  battery class (`City 55 kWh`, `Comfort 64 kWh`, `Tourer 77 kWh`), outbound
  apron shift when driving in live stream, and a skewed bay-fascia plaque with
  vehicle ID, state badge and SoC bar.
- **Strict eligibility, threshold toggle and unknown/silent separation.** Count
  a vehicle as **Eligible (`Ready`)** only when physically parked at the depot
  with fresh telemetry, `SoC >= threshold` (`60%` baseline, `70%` or `80%`
  illustration) and no reservation or open charging session. `Confirmed gap` is
  `eligible - pickups`. Vehicles with `State === 'Stale'` (`EV-102` at `09:00`
  CET), `Quality === 'stale'` / `State === 'unknown'` (`Car05` from wave 4) or
  `State === 'silent'` (`Car07` once `SilentSec > 60`) render a diagonal
  telemetry-absent hatch veil, display `No signal` / `Stale` (em dash glyph `U+2014`), never show
  `0%` and are counted under **Unknown**, never **Ready**.
- **Depot replay, synchronized traces, 6-depot outage strip and pause buffer.**
  Default to **Depot replay** (`09:00` and `10:00` CET from `08` Direct Lake
  `Vehicles` and `Decision`) with depot scope chips (`All depots`, `Central`,
  `Airport`), threshold chips (`60%`, `70%`, `80%`), Play/Pause, keyboard
  navigation (`ArrowLeft`/`Right` steps replay hours, `ArrowUp`/`Down` selects
  bays) and aligned traces for **Vehicle SoC vs threshold (%)** (breaking
  cleanly across stale intervals) and **Eligible cars vs open pickups** plus
  the `Decision` six-depot morning pickup risk strip (`Central Station` charger
  outage). **Live stream** validates `24`-row `F08_Emitter` `SignalLatest`
  frames and supports **Pause viewport / Resume viewport** wave buffering.

## D50 | Plant Live: 3D trimetric manufacturing hall and shift status wall

Lead `04` Explore with a two-axis trimetric CAD factory cutaway (`+22 px`
aisle rake per bay, `-56 px` depth return, plumb verticals) of **North
Works · Hall B** paired with a ranked shift status wall, synchronized
dual trace panels and live `F04_Emitter` stream viewport controls. Use
only `[data-id="04"]` tokens (`--canvas`, `--surface`, `--ink`,
`--action`, `--comparison`, `--focus`, `--border`, `--muted`, `--tint`,
`--compare-tint`) and `color-mix()` derivations; zero raw colours,
external assets, blur filters or new dependencies.

- **Trimetric sawtooth hall, poché and shopfloor bays.** Frame six
  packaging and assembly lines (`Line 01` to `Line 06`) across upper and
  lower aisles beneath three north-light sawtooth clerestory roof bays
  (`A` to `D`), Warren steel roof trusses, HV busbar trunking and
  rooftop exhaust stacks. Step an open-section electrical switchgear and
  SCADA/PLC riser gallery on the left and a sectional dispatch loading
  dock on the right above mitered `45°` concrete slab poché, pad
  footings and diagonal earth hatch. Sculpt each cell in 3D with a
  rotary infeed hopper, perspective roller conveyor and cartons, thermal
  induction sealer tunnel with upward heat chevrons (`TemperatureC`),
  optical reject gate, stack-light Andon beacon, operator figure and a
  skewed kerb-fascia plaque (`L01` to `L06`, status, pace bar and OEE).
- **Stopped versus silent discipline and OEE math.** Recompute hall and
  line OEE strictly from summed components (`ProductiveSeconds` over
  `PlannedSeconds` of reporting lines, and `computeOee` from summed
  planned seconds, operating seconds, total units, good units and ideal
  cycle), never by averaging percentages. A constrained or stopped line
  (`Line 06` in hourly replay, `line-c` in `Shift B` loss decomposition)
  lights its Andon beacon and sealer bay in warm amber (`--comparison`)
  and ranks first in OEE losses. A line with missing heartbeat
  (`ProductiveSeconds === null` on `Line 03` at `10:00`, `line-d` in
  `Shift B`, or `State === 'silent'` on `Line03` in Eventhouse stream)
  hatches its telemetry zone, shows `No signal` (em dash glyph `U+2014`), never displays
  `0%` and sits unranked below reporting lines.
- **Shift replay, synchronized traces and stream pause buffer.** Default
  to **Shift replay** (`08:00` to `12:00` CET from `04 Measures` Direct
  Lake `Production` and `Decision`), paused at `10:00` CET (`Line 06`
  constrained alongside `Line 03` silent), with Play/Pause (`900 ms`
  cadence, reduced-motion safe), a 4-hour slider, keyboard navigation
  (`ArrowLeft`/`Right` steps hours, `ArrowUp`/`Down` selects lines) and
  two aligned traces sharing one time cursor: **Productive pace (%)**
  with a clean gap break on missing signal, and **Sealer temperature
  (°C)** with reject counts. **Live stream** displays verified
  `F04_Emitter` Eventhouse `SignalLatest` waves (`Line01` to `Line04`,
  marking `Line 05` and `Line 06` uninstrumented in the live feed) and
  provides **Pause viewport / Resume viewport**, freezing the rendered
  frame while buffering incoming verified waves cleanly until resumed.

## D49 | Building: shaded 3D BIM section-axonometric

Replace the flat frontal box with a true two-axis trimetric BIM/CAD
section-axonometric (`+24 px` front cut slope per bay, `-62 px` depth
return, plumb verticals) framed on a drafted engineering sheet. A
facilities manager must recognise each room's programme and real area
(`building.kql` `AreaM2`, `366 m²` total GFA) while reading all six
sensor channels at a glance. Build the inline SVG once; reuse patterns,
token-driven SVG gradients and repeated parts. No new dependencies,
external assets, blur filters or per-frame geometry.

- **Trimetric massing, section poché and plenum.** Step a taller
  open-section concrete circulation and MEP riser tower on the left
  above a 3-bay frame (`1` to `4`) with cantilevered roof eaves, tilted
  rooftop solar PV racks on bays `1`–`2` and an acoustic AHU/condenser
  penthouse with supply/return manifolds on bay `3`. Render intersected
  concrete slabs, columns, shear walls, parapet and stepped pad footings
  in high-contrast architectural poché (`2 px` mitered cut outline +
  45° section hatch) above diagonal earth hatch. Separate upper and
  ground ceilings with a recessed dark MEP plenum carrying bay beams,
  sectioned supply ducts and cable trays fed from the core riser shaft.
- **Dynamic interior lighting, facade and site.** Wrap each room's
  walls, floor, ceiling soffit and fit-out in `.bt-shell` driven by the
  room's `lights` state: lit rooms bathe walls and floors in warm
  illuminated wash (`--focus` / `--surface` mix) while unlit rooms sit
  in cool architectural shadow, and right-hand curtain-wall bays mirror
  `R103` / `R203` lighting. Articulate the unitized curtain wall with
  slab spandrels, mullions, cantilevered entrance canopy, double glass
  doors, a stepped stone plaza terrace, planter and two faceted CAD
  scale trees.
- **Fit-out and precision BIM sensor zones.** Keep primary furniture in
  the left/centre floor zone so it never collides with the low-profile
  3D perimeter trench/finned convector (`bt-rad`) and upward thermal
  chevrons (`bt-waves`), perspective floor motion pads (`bt-steps`) or
  sculpted architectural scale figure (`bt-person`), which stands above
  the slab-docked CAD room plaque (`bt-tag`) and clears both cut
  columns. Project linear LED blade luminaires (`bt-lamp`) and ceiling
  enterprise AP pucks (`bt-wifi`) in perspective on the soffit.
  Ground: `R101` Reception (`54 m²`), slatted L-desk, monitor and lounge
  sofa; `R102` Studio (`86 m²`), twin workstation benches with acoustic
  spines, monitors and chairs; `R103` Cafe (`72 m²`), ribbed espresso
  bar, vitrine and bistro tables into the glazed bay. First: `R201`
  Library (`48 m²`), full-height bookshelves, reading desk and lamp;
  `R202` Boardroom (`40 m²`), dual wall display, credenza and six-seat
  table; `R203` Workshop (`66 m²`), steel workbench, drawer unit,
  pegboard and test rack.
- **Drafting sheet.** Frame the stage with subtle blueprint grid, sheet
  crop ticks, column grid bubbles `1` to `4`, elevation datums `GF`,
  `FF` and `RF`, an `N / X·Y·Z` orientation triad, elbow leaders and a
  bottom CAD title block (`North Block · Section A–A · 366 m² GFA · Not
  to scale`). Drop secondary callouts and fine grid lines on compact
  screens.

Keep decorative layers out of hit testing and the accessibility tree.
Paint sensor marks, opaque room plaques with kW bars, then selection and
keyboard focus above the architecture. Check all six room targets in
both themes at compact and wide sizes. Scrub through the occupancy
outage: unknown must remain distinct from vacant. Preserve D47 replay,
Stream, inspector, table and reduced-motion behaviour.

## D47 | Building: a day inside North Block

For facilities managers, lead 09 Explore with a two-storey office
cutaway of the six monitored rooms, not the whole campus. Draw an
angled roof with plant and vents, parapet, slab edges, glazed facade,
entrance, stair core, ground shadow and furnished rooms. Use the 09
palette and existing theme, type, spacing and focus tokens. Original
inline SVG, no external assets. Windows brighten with lights, warm
radiators show heat, silhouettes indicate presence, arcs show Wi-Fi,
footsteps indicate motion and a labelled bar shows power. Use icons,
labels and hatching as well as colour. Show unknown, never infer vacancy
from silence, motion or device counts. The selected room has an outline
and a compact inspector with all six readings and units.

Default to **Day replay**, a fixed synthetic Wednesday, 2026-12-16,
UTC+01:00. Below the building align a power trace, selected time cursor,
Play/Pause, a keyboard slider from 00:00 through 23:45 (96 quarter hours)
and the time. Open paused at 08:30. Play advances every 500 ms, stops
at the end and restarts from midnight on the next Play. Scrubbing pauses.
Keep the room selected and update every room, totals, trace and inspector
together. Show preheat before arrivals, a lunch dip, an occupancy outage
and lights left on after hours. Respect reduced motion. Stack on narrow
screens; provide keyboard room selection and a readable sensor table.

**Stream** shows only verified Building Eventhouse frames, with run,
wave, device quality and last observation. Never mix replay and stream.
Stream selection pauses playback, preserves the cursor and starts no
job. Reuse the explicit Start/Resume controls. On interruption label
retained data and on completion label the final snapshot. Keep Ask,
the separate Direct Lake comparison, report, detail and Guide accessible.
Stop playback on exit. Missing replay offers retry, not generated values.

## D46 | Interrupted telemetry

After a confirmed start, keep the run and last verified readings in
the current view. If a read fails, use the existing control for
**Resume telemetry**. Report the interruption and identify any retained
snapshot. Resume reads the next missing wave, never starts another job.
Keep the control disabled during a request. After the final wave return
to **Start telemetry**. Never label a replay or a retained frame live.

If the session ends, a direct visit offers **Sign in to Fabric**.
Embedded visits require a new host handoff. Only the original viewer
can resume the run. Signing in does not submit a job, read a wave or
send a question. If the viewer changes, explain that the original
account is required without displaying account identifiers.

## D45 | Opening a protected app directly

Keep the requested view and its navigation. Restore a signed-in named
viewer silently on a direct visit. If the app needs a separate Fabric
session, offer one keyboard-accessible **Sign in to Fabric** action in the
existing theme. Never launch a popup on page load. Announce progress,
prevent repeat clicks, show a safe error and allow retry. After sign-in
return to the same view. Do not gate Guide, the directory or local examples.
In a frame require the host handoff, never a stale standalone session.

## D43 | Expanded decision view

Preserve the short walkthrough. On each connected Report, offer a secondary
**Explore scenario** disclosure beneath the question, closed by default.
Load only on demand. Keep the experience's palette, shared spacing, type,
radius and keyboard focus tokens. Never label historical cases as live.

Lead with the business metric, selected period and unit. Use labelled
native selectors for metric, period and segment, then a ranked comparison
of entities with a signed baseline and scenario on a shared zero axis.
Pair the marks with exact values, a gap and selected-record evidence,
including its source key. Selecting a row by keyboard or pointer updates
the evidence. Show the baseline independently of the scenario, with a
reset action. Never combine unlike units or treat unknowns as zero.
Keep the comparison readable without colour and stack controls on narrow
screens. Use both themes. Identify the expanded synthetic snapshot and
fail visibly if its source is unavailable. Never substitute rehearsal data.

## D42 | Executive Briefing, local Report

Start at November 2026, all regions and channels, monthly approved close.
Keep Month first in a compact keyboard-accessible picker, then Region,
Channel and Period (Month or calendar Year to date). Keep selections and
focus when changing scope. The four regional offsets lead to the four
channel units in a region, then to 36 signed accounts for one unit.
Keep a scoped family bridge at the leaf. Give each account a code, name,
family, plan, actual and gap. Keep wide evidence in its own scroll region.

Compare approved and actual processed EUR, net fee yield in basis points
and signed contribution in the same scope. Separate customer payments from
income. Identify the one-off cost in the ledger. Use the existing finance
palette, typography and keyboard focus in both themes, and a readable
signed alternative on compact screens. Preserve the separate Close
rehearsal and the connected Month-only report.

## D41 | Executive Briefing, local Detail

Keep Month first. Use the existing keyboard-accessible chip groups for Budget
version (Original, Approved, default Approved) and Account family (default
All). Original is an archived synthetic comparison, never a forecast or a
second amount to add. Keep the selected month and actuals fixed when changing
version. Show signed plan, actual and gap above the family waterfall. Account
family narrows the account trail only. Show account code and name, family,
plan, actual and signed gap in a scrollable table. All restores the trail.
Use the existing finance palette, focus and spacing tokens in both themes.
The connected experience keeps its approved plan and existing controls.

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
## D44 | Standalone navigation

Keep the existing mosaic, photos, filters, search and themes. Open and
Guide are native links to the matching protected app. Stay in the same
tab at top level. Under D50, framed navigation uses `target="_top"` so
gallery and child links navigate in the current browser window without
opening a new tab. Preserve old gallery hashes as redirects to the same
view. Each standalone app opens directly on Explore and retains its own
themed navigation, settings, guide, report, detail and connections. Back
to gallery links to the root directory. Reject another app's route rather
than showing another dataset.

## D50 | Interactive 3D viewports, ISA-95 plant taxonomy, top stream bar and same-window navigation

- **Native 3D orbit and zoom (`04`, `05`, `09`):** Provide zero-dependency interactive 3D camera controls across `04 Plant Live`, `05 Global Logistics` and `09 Building Digital Twin`. Support pointer drag orbit (`yaw` and `pitch`), wheel zoom and explicit accessible camera toolbar buttons (`+`, `−`, `Reset` and view presets) outside keyboard-focusable scene targets. All colours resolve through semantic CSS tokens in both light and dark themes.
- **ISA-95 / PackML plant taxonomy (`04`):** Structure `04 Plant Live` around an explicit ISA-95 / IEC 62264 equipment hierarchy (`Enterprise -> Site: North Works -> Areas: Primary Filling & Packaging, Secondary Case Packing -> WorkCenters: WC-L01..WC-L06 -> WorkUnits: Depalletizer & Infeed, Volumetric Filler, Thermal Induction Sealer, Vision Checkweigher & Reject Gate -> SensorTags`) with PackML equipment states (`EXECUTE`, `HELD`, `SUSPENDED`, `UNMONITORED`, `NO_SIGNAL`). Keep silent/unreported heartbeats strictly distinct from stopped lines (`0%`).
- **Top streaming toolbar (`04`, `08`, `09`):** Mount the presenter-triggered Spark notebook telemetry control bar (`Start telemetry`, run status, metric selector and latest Eventhouse window) at the top of `mountConnected` above the twin stage and scenario workspace.
- **Same-window links:** Replace `target="_blank" rel="noopener"` with `target="_top"` when framed and plain same-tab navigation when unframed across gallery cards, Guide links and standalone `Back to gallery` links.
