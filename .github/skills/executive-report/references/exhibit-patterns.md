# Executive Report Exhibit Patterns & CSS Reference

## 1. Consulting house-style token recipe

Scope report tokens to a dedicated surface attribute (`[data-report-surface="folio"]`) so 3D spatial/CAD telemetry views in the same application retain technical dark chrome without selector collisions.

```css
/* Paper-first light editorial palette (specificity out-ranks per-page tints) */
:root:not([data-theme="dark"]) body:has(main[data-report-surface="folio"]),
:root:not([data-theme="dark"]) main[data-report-surface="folio"] {
  --canvas: #F7F6F2;
  --surface: #FFFFFF;
  --ink: #051C2C;
  --secondary: #4A5B6D;
  --action: #005EB8;
  --comparison: #B42318;
  --border: #7C8A9A;
}

/* Explicit dark-mode override: midnight slate, never plum/brown/pink */
:root[data-theme="dark"] body:has(main[data-report-surface="folio"]),
:root[data-theme="dark"] main[data-report-surface="folio"] {
  --canvas: #0B1220;
  --surface: #111A2B;
  --ink: #E8EDF4;
  --secondary: #A3B1C2;
  --action: #6CA8F0;
  --comparison: #F2836B;
  --border: #66768A;
}
```

### Briefing sheet and shared margin

```css
main[data-report-surface="folio"] {
  max-width: 74rem;
  margin-inline: auto;
  padding: clamp(24px, 3vw, 44px) clamp(20px, 4vw, 56px);
  background: var(--surface);
}
@media (min-width: 900px) {
  main[data-report-surface="folio"] {
    margin-block: var(--xl) var(--xxl);
    border: 1px solid color-mix(in srgb, var(--ink) 8%, transparent);
  }
  :root:not([data-theme="dark"]) main[data-report-surface="folio"] {
    box-shadow: 0 12px 32px -16px color-mix(in srgb, var(--ink) 12%, transparent);
  }
}
/* Every interior container sits on the sheet's margin: no second indent */
main[data-report-surface="folio"] :is(.masthead, .kpi-strip, .exhibit, .appendix) {
  padding-inline: 0;
  max-width: none;
  background: transparent;
  box-shadow: none;
}
main[data-report-surface="folio"] .exhibit {
  border-block-start: 2px solid var(--ink);
}
```

Write the reset with enough specificity to beat any family-specific accent (for example a left spine on one report type); otherwise that report indents its title and the shared edge breaks.

## 2. Writing McKinsey Action Titles

An Exhibit title must answer **"So what?"** in one scannable sentence (`<= 120` characters, sentence case, no trailing full stop):

| Weak widget title (avoid) | McKinsey Action Title (use) |
|---|---|
| `Payroll Bridge` | `Gross-to-net reconciliation closes at €30.1M after €186k overtime and FX adjustments` |
| `Regional Variance` | `West shortfall (−10.0%) outweighs North outperformance, leaving regional revenue €200k below plan` |
| `Treaty Layer Stack` | `Layers 1-2 absorb €142M of windstorm losses while unmodelled storm surge holds Layer 4 open` |
| `Endpoint Drift & Maturity` | `Primary classifier breaches the 0.20 TVD drift gate under cohort mix shift while challenger accuracy awaits 80% labels` |

When deriving an Action Title programmatically from a section summary:
1. Take the finding sentence (`<= 120` chars, trim trailing full stop) that states the metric, direction, and driver.
2. Convert screaming ALL-CAPS slugs to readable title case, preserving genuine domain acronyms (`EBITDA`, `IAS`, `ISO`, `MTM`, `BOPIS`, `RFID`, `COGS`, `NATO`, `CRESTA`, `FTE`, `EUR`, `USD`, `TVD`, `KPI`, `SLO`).
3. Suppress any duplicate `.takeaway` paragraph below the header when its text is promoted into `h2`, keeping the header crisp.
4. Compact inline currency figures before rendering (`MTM walks €99,000.00 to €218,500.00 through Price +€171,000.00` becomes `MTM walks €99.0k to €219k through Price +€171k`). Only rewrite figures you can parse completely (comma-grouped symbol amounts, or a number with a currency code and scale such as `261.24 EUR m`); allow a sign only at the start, after a space, or after `(`, so ranges like `€1,000-€2,000` are never read as negatives. Mirror the compacted title into the chart `aria-label`; never invent or round away a number that is not shown elsewhere exactly.

### Companion Exhibit titles

Title the second Exhibit for what it proves, in the form `<subject>: <what it shows>`, `<= 72` characters, sentence case:

| Tool label (avoid) | Exhibit title (use) |
|---|---|
| `Hedge Book & Forward Shock Desk` | `Hedge book: price, FX and volume attribution under a forward shock` |
| `Mobility & Privacy Gate Desk` | `Workforce mobility: FTE shift vs headcount, small cohorts masked` |
| `Treaty Aggregation & Reinstatement Desk` | `Treaty layers: aggregation and reinstatement by event` |

## 3. Compact KPI numeral formatting

Executive KPI strips exist for **magnitude orientation in 2 seconds**, not penny auditing:

- `>= 1,000,000,000`: 3 significant digits + `B` (round half away from zero).
- `1,000,000 .. 999,999,999`: 3 significant digits + `M` (`€30,124,266.40` -> `€30.1M`).
- `10,000 .. 999,999`: 3 significant digits + `k` (`12,480` -> `12.5k`; `+€186,000.00` -> `+€186k`).
- `< 10,000`: round half away from zero to integer or keep domain ratio/percentage (`−503.5` -> `−504`; `9,870` -> `9,870`; `96.0%` -> `96.0%`), using minus sign `−` (`U+2212`).
- Preserve the exact unrounded figure in the element `title` attribute, in every ledger table, and in every CSV/Markdown export.
- Parse the **whole** string or return it unchanged. Accepted forms: optional sign (`+`, `-`, `−`), currency symbol or code (`EUR`, `USD`, `GBP` before or after the number, mapped to `€`, `$`, `£`), grouped or ungrouped digits, optional scale word (`k`, `m`, `b`), optional trailing comparison (`vs plan`). Examples: `278.00 EUR m` -> `€278M`; `−115 EUR k vs plan` -> `−€115k vs plan`; `3020.3` -> `3,020`; `14500` -> `14.5k`. Leave bare years (`2026`), units (`200 units`), codes (`BR-351`), and ratios (`672 / 700`) alone. Avoid `Intl` compact notation: its output depends on locale.
- **Phrase vs metric KPI cells:** A KPI value with a space or more than 10 characters (`2026-11 close`, `Unknowns preserved`, `−€115k vs plan`) is a phrase: smaller size (about `1.125-1.35rem`), `white-space: normal`, `line-height: 1.25`. Short metrics keep the display size and `nowrap`. Give every grid cell `min-width: 0` so long values cannot push into a neighbour. Split `period · qualifier` values (`2026-11 · approved plan`) into the period as the value and the qualifier as the sub-label.

## 4. Exhibit chart patterns

### A. Waterfall / variance bridge
- Opening and closing totals: `var(--ink)` anchor columns.
- Positive steps: `var(--action)`. Adverse steps: `var(--comparison)` paired with a signed label.
- Context bars in comparative charts: `color-mix(in srgb, var(--secondary) 65%, var(--surface))` so non-focal bars stay quiet while maintaining `>= 3:1` contrast against `--surface` in both themes.
- Thin `1px` dashed connector hairlines between cumulative steps; direct value label centered above/below each bar; zero internal SVG title/subtitle repeating the HTML `h2`.

### B. Horizontal ranking / cohort bars
- Size the category label column dynamically from the longest label (`chars * 0.6em + 12` viewBox units, capped at `40%` of plot width), truncating only at word boundaries with `…` and a `<title>` tooltip beyond the cap.
- Place the numeric value label directly to the right of the bar end with `8px` breathing room and ample right-edge `viewBox` margin so zero text clips.
- **Focal-only colour:** When three or more bars would all share the adverse (or accent) class, keep it on the single largest outlier (largest distance from target, or largest absolute value) and set peers to neutral slate. Bar labels carry the value only; the focal bar may add `· off target` in words, and the table keeps a status column, so status never depends on colour alone. Do not repeat glyphs such as `▲` or `✓` on every bar.

### Geometry shared by all charts
- Sharp marks: bar and column `rx="0"`; legend swatches are `9px` squares with no border (a dashed outline marks the hatched "unknown" swatch).
- Slim columns: cap column width at about `56%` of the slot and `56` viewBox units.
- The legend sits inside the Exhibit, after the chart and table and before the `Source:` note; `Source:` is always the last line.
- Hatched "unknown" or "suppressed" fills need explicit pattern paint:

```css
.hatch-bg   { fill: color-mix(in srgb, var(--secondary) 8%, var(--surface)); }
.hatch-line { stroke: var(--border); stroke-width: 1; }
.cell-unknown { stroke: var(--border); stroke-dasharray: 3 2; }
```

### C. Dual-panel sensitivity / attribution SVG
- Never apply forced `16-20px` mobile SVG `<text>` upscaling inside compact `520-560px` viewBoxes where left-aligned leg names and right-aligned currency figures share one column.
- Separate leg labels, bar tracks, and right-aligned tabular figures into non-overlapping horizontal bands or distinct vertical rows, verifying zero SVG `<text>` bounding-box intersections across `1440x900`, `1366x768`, and `390x844`.

## 5. Booktabs ledger & progressive disclosure

- **Ledger table:** `border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums;`. Header `11px` uppercase muted sans with `1.5px` bottom rule. Numeric cells right-aligned (`text-align: right`) in the body sans with tabular numerals (reserve monospace for reference codes). Selected row highlighted by subtle `4-5%` ink tint (`color-mix(in srgb, var(--ink) 4.5%, var(--surface))`) and `box-shadow: none`, never thick borders or left stripes. Sort glyphs: `opacity: 0` on unsorted headers, visible on hover, focus, and the sorted column.
- **Interactive levers & playback:** Scenario toggles (`Signed close | Adverse stress`) render as square, borderless underline tabs (`border-radius: 0`, transparent background, `min-height: 44px` hit target, straight `2-3px` bottom rule on the active tab). Timeline scrubbers (`Play`, `<input type="range">`, step buttons) live inside a closed `<details>` disclosure (`Scenario playback`) so static reading is undisturbed while 1-click rehearsal remains available. Guard every disclosure: `details:not([open]) > :not(summary) { display: none; }`.
- **Methodology & appendices:** Keep technical lineage, schema contracts, and audit notes inside quiet bottom disclosures (`Methodology & governance notes`) separated by one top hairline (`border: 0; border-block-start: 1px solid var(--border-subtle); padding-inline: 0`), never framed in bordered accordion boxes.
- **Quiet metadata:** Session or rehearsal badges, "unknown" markers, and persona or focus chips render as plain muted text (no border, background, or radius); hide chips that duplicate information already on screen.
- **Quiet app chrome:** Global header buttons on report pages use a transparent background and a faint border (about `35%` of the border colour); next-step links are accent text without a button frame.
