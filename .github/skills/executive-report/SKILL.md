---
name: executive-report
description: Design, redesign, or review executive reports, board packs, C-suite briefings, financial/KPI dashboards, and management folios in McKinsey, BCG, or Bain publication style. WHEN: "executive report", "McKinsey", "BCG", "Bain", "board pack", "C-suite briefing", "management report", "consulting style", "folio", "report looks like a web app", "too many boxes and lines", "make reports look executive".
---

# Executive report design (McKinsey / BCG folio standard)

Turn widget-heavy web dashboards into calm, authoritative management reports. An executive report is a **reading and decision document**, not a telemetry cockpit or media player.

Read [references/exhibit-patterns.md](references/exhibit-patterns.md) before editing report markup, SVG charts, or CSS.

## 1. Core doctrine

1. **Paper-first house style:** Default to warm ivory paper (`#F7F6F2`) and crisp white sheet surfaces (`#FFFFFF`) with deep navy ink (`#051C2C`), even when the operating system prefers dark mode. Honour an explicit user dark-mode toggle with a disciplined midnight-slate palette (`#0B1220` canvas, `#111A2B` sheet, `#E8EDF4` ink, `#A3B1C2` secondary, `#6CA8F0` accent, `#F2836B` adverse), never novelty plum, mud brown, forest green, or neon accents.
2. **One cohesive palette across the deck:** Never tint report backgrounds, borders, or chart bars per page or department hue. Keep neutral slate (`65-75%` of pixels) for context, deep cobalt (`#005EB8`) for the primary series or selected focus, and vermilion (`#B42318`) solely for adverse variance or breaches.
3. **Action titles lead every Exhibit:** Every Exhibit `h2` states the **finding** in one complete sentence (`"West variance (-10.0%) and cost pressure drive the €200k shortfall"`), never a generic noun label (`"Regional Performance"`). Follow with one concise subtitle line naming unit, accounting basis, and scope.
4. **One briefing sheet, one margin:** Render the whole report as a unified white briefing sheet (`max-width` about `1184px`, centred) on the warm desk, with a hairline page edge and a soft offset shadow on wide light screens only. Stack Masthead, Headline KPI strip, Primary Exhibit, and Supporting Exhibit inside it on **one shared inner margin**: interior containers carry zero inline padding, background, or shadow, so the left edges of `h1`, KPIs, and every Exhibit title align within `2px`. Never split Exhibits into 65/35 dashboard+sidebar columns, multi-card bento grids, or separate white islands on the desk.
5. **Whitespace beats hairlines:** Separate sections with `32-48px` vertical rhythm and at most **4 full-width horizontal rules** on the initial viewport. Zero `1px solid` card perimeters around report sections, KPIs, callouts, or tables. The sheet edge is the only box; every Exhibit opens with the same `2px` ink top rule, whatever the report family.
6. **Colour only the focal point:** In any chart, at most one series or one outlier bar carries the accent or adverse colour; peers stay neutral slate. If every bar would be red, colour the worst one and say "off target" in its label and in the table status column.
7. **Chrome recedes:** Global app buttons, persona chips, and session badges are quiet text-weight metadata. One solid primary button per screen at most (the commit action); "next step" links are plain accent text.

## 2. Hard bans (anti-patterns that make reports look like web apps)

- **No card-in-card nesting:** Never put a bordered chart card or bordered table wrapper inside a bordered section panel.
- **No novel dark-theme hues or pastel chart bars:** Ban plum, sepia, chocolate, bubblegum pink, peach, or neon cyan bars on financial or management Exhibits.
- **No mid-number line wraps:** Never render `€30,124,266.40` at display size where digits wrap across lines. Format headline KPIs to **3 significant digits** (`€30.1M`, `+€186k`, `96.0%`) with `white-space: nowrap` and tabular numerals; place exact cent-level precision in the subtitle or ledger table.
- **No media-player scrubbers or toolbars in the reading stream:** Tuck timeline sliders, play/step controls, camera presets, and rehearsal levers inside a quiet disclosure (`Scenario playback`) or inline text-tab strip. Keep at most 2 interactive filter rows above Exhibit 1.
- **No 5-layer Exhibit headers:** Never stack Kicker + Provenance Pill + Noun Title + Subtitle + Takeaway Banner above a chart. Use **3 lines max**: quiet Exhibit kicker (`Exhibit 1 · Descriptive chart name`), serif Action Title (`h2`, `<= 120` chars, no trailing full stop), and 1-line unit/scope subtitle. Move data-cut and provenance stamps to the bottom `Source:` note.
- **No screaming ALL-CAPS prose:** Restrict uppercase to short labels (`<= 3` words at `10-11px` with `+0.08em` tracking) and genuine domain acronyms (`EBITDA`, `IAS`, `ISO`, `MTM`, `FTE`, `EUR`, `USD`, `TVD`).
- **No thick left accent stripes (`border-left: 3px/4px` or `inset box-shadow`):** Differentiate takeaways by serif/sans hierarchy and whitespace, not alert callout bars.
- **No badge soup in tables:** Render status columns as calm coloured text (`12px`, weight `600`), never filled rounded lozenges on every row.
- **No vertical table rules, zebra striping, or sticky-app scrollboxes:** Format tables as **booktabs ledgers** (top rule, header baseline rule, subtle row hairlines only when `> 5` rows, firmer total baseline, right-aligned tabular numerals).
- **No pill tabs or rounded underlines:** Tabs, mode toggles, slicers, and filter chips are borderless text with `border-radius: 0`; the active state is a straight `2-3px` bottom rule. A radius on an underlined control bends the rule into a smile.
- **No raw cents in headlines (prose figure compaction):** Never print `€218,500.00` or `261.24 EUR m` in an action title or KPI. Apply prose figure compaction (`€219k`, `€261M`) and keep the exact figure in `title`, tables, and exports.
- **No tool-label Exhibit titles:** A companion Exhibit is titled for what it shows (`Hedge book: price, FX and volume attribution`), never for the widget (`Hedge Book Desk`, `Analysis Panel`).
- **No duplicate kickers or headings:** One uppercase kicker per Exhibit; a view label that repeats the kicker is hidden; the analytical question under the title is calm sans body text, not a second serif headline.
- **No leaking or boxed disclosures:** A closed `<details>` shows only its summary (`details:not([open]) > :not(summary) { display: none }`); an open one adds a single top hairline, never a framed panel.
- **No selected-row stripes:** Mark a selected table row with a faint `4-5%` ink tint and `aria-selected`, never a coloured left bar.
- **No unpainted SVG patterns:** Every `<rect>` and `<line>` inside a `<pattern>` needs an explicit `fill` / `stroke` from tokens; an unstyled pattern background paints solid black.
- **No always-on sort arrows:** Show the sort glyph only on the sorted column and on hover or focus.

## 3. Page & Exhibit anatomy

```text
[ Kicker: ID · Role · Domain (11px uppercase, full row)              ]
[ H1 Report Title (serif, 28-34px)               Step / Surface tabs ]
────────────────────────────────────────────────────────────────────── (Rule 1)
[ Stage / Scenario text-tabs (borderless underline tabs, 1 row)      ]
────────────────────────────────────────────────────────────────────── (Rule 2)
[ KPI 1 (3 sig figs)   KPI 2        KPI 3        KPI 4               ]
[ exact sub-label      sub-label    sub-label    sub-label           ]
────────────────────────────────────────────────────────────────────── (Rule 3)
  EXHIBIT 1 · WATERFALL BRIDGE
  Action title stating the net takeaway in one complete sentence (serif h2)
  EUR thousands · Signed close · 4 operating regions (13px muted sans)

  [ Clean SVG Chart: quiet slate context bars + 1 focal cobalt/vermilion bar ]
  [ Direct value labels above/beside bars · zero overlapping SVG text        ]

  [ Booktabs Ledger Table: text left, numbers right, tabular-nums            ]
  [ Legend above Source: square 9px swatches, one row                        ]
  Source: Snapshot & methodology provenance note (always the last line).
────────────────────────────────────────────────────────────────────── (Rule 4)
  EXHIBIT 2 · SENSITIVITY / COUNTERFACTUAL SCENARIO
  ...
```

## 4. Typography & proportion scale

| Role | Family | Size | Weight | Tracking / Measure |
|---|---|---|---|---|
| Page title (`h1`) | Editorial serif (`Georgia`, `Source Serif 4`) | `28-34px` | `700` | `-0.02em`, `max-width: 32ch` |
| Exhibit action title (`h2`) | Editorial serif | `20-24px` | `700` | `-0.015em`, `max-width: 66ch`, `line-height: 1.25` |
| Headline KPI numeral | Editorial serif or tabular sans | `26-32px` | `700` | `white-space: nowrap`, `tabular-nums`, `<= 8` chars |
| Body / takeaway / table | Clean humanist/grotesk sans | `14-15px` | `400-500` | `line-height: 1.55`, `max-width: 68ch` |
| Subtitle / axis / source | Sans | `11.5-13px` | `400-500` | Muted slate (`>= 4.5:1` contrast on paper) |
| Kicker / Exhibit label | Sans | `10.5-11px` | `600` | `uppercase`, `+0.08em` |

## 5. Verification gate (run in one bounded pass)

Before declaring an executive report complete, verify in a real headless browser at `1440x900` and `390x844`:

1. **Paper-first check:** Under OS dark preference (`prefers-color-scheme: dark`) with default/system app setting, the report still renders on light ivory/white paper (`luminance > 0.90`). Explicit Dark mode switches cleanly to midnight slate (`#0B1220` / `#111A2B`) with `>= 4.5:1` text contrast.
2. **Masthead & KPI wrap check:** `h1` sits in column 1 below the kicker (never pushed halfway right by auto-grid placement). Every KPI value occupies **1 line** (`scrollWidth <= clientWidth`, `clientHeight < 1.5 * lineHeight`).
3. **Exhibit header check:** Every Exhibit has an Action Title (`h2`) with a verb or causal takeaway, zero duplicate takeaway paragraph directly repeating `h2`, and provenance moved to `Source:` below the Exhibit.
4. **SVG & chart collision check:** Zero overlapping `<text>` bounding boxes inside any SVG; horizontal bar labels never truncate key identifiers (`>= 180px` label gutter when labels exceed 18 chars); non-focal bars use quiet neutral slate while focal/adverse bars use cobalt/vermilion.
5. **Box & rule budget check:** Zero bordered cards inside the report body (the outer sheet edge excepted); `<= 4` full-width horizontal rules above `900px`; Exhibit 1 top starts above `y = 620px` on `1440x900` and `y = 600px` on `1366x768` (sheet margin included).
6. **Shared-margin check:** Left edges of `h1`, the KPI strip, the Exhibit 1 title, and Exhibit 2 differ by `<= 2px` at `1440x900` and `1366x768`.
7. **Control and figure check:** Active tabs compute `border-radius: 0px`; closed disclosures render no body; adjacent KPI values never intersect horizontally (phrase values wrap at a smaller size, metric values stay on one line); no action title contains a `.00` currency figure; no SVG pattern paints `rgb(0, 0, 0)`; at most one accent or adverse bar per chart unless the series genuinely differ.
