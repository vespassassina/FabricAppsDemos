# 06 Commodity Purchasing & MTM

**DRAFT / pending user approval · Food manufacturing · Purchasing, Finance · Commodity buyer**

Use case: Daily position revaluation. Capabilities: Valuation bridge, currency translation, linked report pages. [Home](../../README.md) · [Design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Why retain this report?

Unlike budget variance or a supplier price comparison, an unchanged open book can move materially when market prices and currency rates change. Trace each movement to positions, marks and rates. Confirm the valuation basis, currency policy, covered instruments and sign convention before making any customer-specific claim. The following is a simplified synthetic convention, not an actual accounting, hedging or trading process.

## Guide

**How much of today's revaluation came from prices versus FX?** An open commitment has a fixed price. MTM here compares that price with a matching market mark on the selected business date, then translates the difference into one reporting currency. A positive value favours the selected position under the stated sign convention. It is neither cash received nor advice to trade.

### Walkthrough

1. Open the latest completed valuation date in EUR. Check the coverage strip first. Choose a commodity and select the three delivery months of one calendar quarter. Compare net value with gross positive and negative amounts to spot offsetting positions.
2. Open Movement. Follow yesterday's value through price, exchange rate and position changes to today's value. Select the price step to rank its contributors, then drill through a delivery bucket to a position.
3. Expand the position row to open the **evidence drawer**. Inspect side, tonnes, fixed price, exact curve point and FX fixing for both dates. Change reporting currency to USD. Totals and the entire bridge recalculate, not just their labels. Check the underlying tonnes are unchanged.
4. Ask “How much of the selected book's daily MTM change came from commodity prices and how much from FX?” In Exposure open **Supply cover**. Compare required tonnes with confirmed inbound commitments due in each month. Inspect late deliveries before asking purchasing to review a gap. Return to Coverage for valuation input quality. If a required rate is missing, show the blocked total, isolate the affected book and retry only after a valid run. Reset view clears all slicers and restores EUR.

### Components

Commodity reporting owns `06 Commodity Purchasing MTM`, **Batch**, model relationships only. Seed creates versioned commitments, curves, exchange rates, remaining needs, delivery status and a business calendar. Facts preserves closing positions and source observations. Measures alone converts, values and attributes change. Its links are Book → Position → Contract → Commodity, Contract → Curve point and Business date → Position, Mark and FX. Supply cover compares inbound tonnes with remaining needs, not market value. Analyst uses certified measures and coverage flags. Agent MCP and Studio ask about the same selected book. A mark is a market observation, a fixing is a currency observation and a valuation vintage freezes the records known at close.

### Challenge

“Can a higher commodity price still reduce the reporting mark?” Hold the book constant, select a strengthening reporting currency and inspect the FX step. Open physical stock and futures are outside this report. A mark disappearing on delivery does not establish a realised gain.

## Data and realistic seed

[Commodity evidence and boundaries](../RESEARCH.md#06-commodity-purchasing--mtm--food-manufacturing--purchasing-and-finance) separate fixed commitments, futures and physical inventory. Each position here is one delivery tranche. Require equal basis/location as part of the benchmark key. Reconcile remaining tonnes to `QuantityEvent(eventId)` with position, signed delta, reason (open, delivery, amendment or cancellation), effective and recorded UTC. Show unmatched tonnes per commodity on Coverage. Use gross absolute notional, labelled as such, rather than signed market notional. Before implementation obtain an explicit valuation-policy decision on perimeter, sign, units, calendars, benchmark rights, matching basis, FX direction and cutoff, missing prices, attribution, precision and accounting exclusions. The public company excerpt is not validation.

| Table and key | Required content and checks |
|---|---|
| `BusinessDay(date)` | Synthetic weekday/holiday calendar, previous open date, close UTC equivalent to 17:00 Europe/Brussels, published vintage, completeness. Weekend/holiday dates visible but not selectable as valuation dates. The snapshot pins one vintage per open date and records each selected full Mark and FX key. |
| `Book(bookId)` and `Contract(contractId)` | Book has entity, desk and purchasing region. Contract has commodity, grade, delivery month, benchmark key, quote currency and fixed price per tonne. Immutable terms; amendments create new IDs. |
| `Position(positionId)` | Immutable contract, book and side: purchase long +1, sale short −1. No options, leverage, discounting, realised settlement or basis adjustments. |
| `Close(date, vintage, positionId)` | Open quantity in tonnes, status, source quantity and unit, recorded UTC. Convert kg by dividing by 1,000 exactly. Non-negative magnitudes only. Require explicit opened/closed lifecycle evidence; absent row never implies zero. |
| `Requirement(date, vintage, bookId, commodity, grade, basisLocation, deliveryMonth)` | Remaining purchase need in non-negative tonnes after receipts and usable stock, **before** open purchases. One row per expected bucket, explicit zero where appropriate. |
| `Inbound(date, vintage, positionId)` | One delivery status per open long tranche linked to the same Close. Confirmed, pending or cancelled; confirmed requires expected arrival date. Include a revised late arrival in the seed. |
| `Mark(date, benchmark, grade, deliveryMonth, quoteCurrency, revision)` | Price in quote currency/t, observation and publication UTC, quality and vintage binding. Exact contract match, no nearest-month substitution. |
| `FX(date, quoteCurrency, reportCurrency, revision)` | Reporting units per one quote unit, positive decimal rate, observation/publication UTC, quality and vintage binding. Equal currencies use identity 1. No inferred inverse or triangulation. |

Propose 260 business dates, eight books, 2,500 position identifiers, cocoa and sugar, twelve delivery months and EUR, USD and GBP. Use seeded correlated daily commodity shocks, seasonal delivery spreads, independent FX paths from one consistent base matrix, concentrated purchases, a smaller offsetting short book, partial run-off, new positions and explicit closures. Include an isolated bad-rate vintage, a holiday, a late correction and an unchanged-price day. These are generated histories, not exchange data. Validate sized runs before promising refresh speed.

## Semantic authority

**Supply cover** is a separate read-only quantity comparison in Exposure. Within one book, commodity, grade, basis/location and delivery month, sum positive open purchase tonnes once for confirmed tranches due within that local month. Compare to the bucket's remaining need: gap = eligible tonnes minus need; coverage = eligible tonnes / positive need. Zero need means no ratio. Flag late and pending tonnes separately; do not move them into another month automatically. No short sales, currency conversion or valuation mark in this calculation. Include all quote currencies; disable the comparison if a side or quote-currency slicer would truncate supply and offer to clear those slicers. Missing requirement or inbound record blocks that bucket, not an independently valid MTM. Show each bucket separately with no quarter netting of shortfalls.

For each selected date use its frozen vintage and immediately preceding business date, not the previous visible chart point. Choose the last approved exact-day observation **published and observed by that close** within the bound vintage; break ties by revision. Prior-day, late, missing, duplicate conflicting, non-finite or invalid rates and unmatched marks fail coverage. Never forward-fill or silently recalculate yesterday with today's revised history. Historical corrections require a new disclosed valuation vintage. Keep full decimal precision until presentation.

- Let `q` be signed open tonnes, `K` fixed quote price/t, `P` the matched mark and `R` reporting units per quote unit. Position MTM = `q × (P − K) × R`. This simplified value is distinct from market notional `abs(q) × P × R`. Show signed tonnes within a commodity only. Never sum unconverted native money across currencies.
- Net MTM = sum of translated position values. Gross positive and gross negative are separate signed sums and reconcile to net. Coverage = valid required positions / all required positions, with invalid IDs and reasons. No open positions is distinct from unknown quantities. Block an incomplete total and every affected subtotal, chart comparison and agent answer. A complete filtered subset is allowed with that scope visible.
- Across the union of both closes use subscripts 0 and 1 for previous and selected dates. For continuing positions calculate in this order: **price** `q0 × (P1 − P0) × R0`; **FX** `q0 × (P1 − K) × (R1 − R0)`; **quantity** `(q1 − q0) × (P1 − K) × R1`. This convention assigns the price/FX interaction to FX. A confirmed opening contributes its entire current value to quantity, a confirmed exit subtracts its entire prior value there. Do not demand an irrelevant mark on a zero side. Unexplained absence blocks the bridge.
- Sum contributions across the same filtered union. Prior + price + FX + quantity must equal current before rounding. A missing prior close blocks change, not a complete current value. Date-range trends show each day's snapshot, never sum balances over time. Do not show an unsupported percentage against a zero or mixed-sign base.

## Screen and behaviour

**Valuation book**. Preview the daily attribution waterfall. Wide: persistent context ribbon with date, previous date, reporting currency and coverage; collapsible slicer rail; one active report section; pinned evidence drawer. Compact: context summary, filter sheet with Apply/Cancel, section chooser then accessible table before optional charts. Preserve committed context on every section change. No wall of unrelated tiles.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#FAF5EC` / `#FFFDF8` / `#382416` / `#73401C` / `#00645A` |
| Dark | `#201913` / `#30251C` / `#FFF2DF` / `#FFC682` / `#70E4CA` |

| Section | Visuals, scales and action |
|---|---|
| Close | Net and gross signed figures, x = business date/y = MTM in selected currency, zero line and gaps, and commodity × delivery-month value matrix. Selecting a cell scopes detail. |
| Movement | x = prior, price, FX, quantity, current; y = reporting currency. Connector labels reconcile. Step selection ranks book contributions on a signed horizontal axis without changing endpoints. |
| Exposure | Faceted maturity ladders by commodity, x = delivery month, y = signed tonnes. Separate notional bars in reporting currency. Toggle side, inspect matching positions and opened/exited counts. Supply cover opens a per-bucket table of need, eligible, pending, late and gap tonnes with a drill to tranche status. |
| Curves and FX | Compare two closes by delivery month and quote units/t for a single benchmark. Separate date/rate line labelled report units per quote unit. Select a fixing to show timestamp, revision and impacted positions. |
| Positions | Virtualised, server-paged ledger ordered by absolute contribution then ID. Columns include book, side, quantity, K, P, R, current value and three movements. Pinned model totals cover the whole slice, not the page. Expand one row for both-date arithmetic. |
| Coverage | Valid/required count, missing observations by type and reason, unmatched keys, previous business day and vintage trace. Select issue to open affected IDs, never edit data. |

Date and reporting currency are single-select. Entity → book, commodity → grade → delivery month, side and quote currency are OR within each, AND across. Filter immutable attributes across **both** days, including exited IDs; today's open-only view cannot redefine the movement universe. Show excluded count when narrowing detail. Date or currency change invalidates pending replies and refreshes all sections atomically. Keyboard tabs change sections, arrows navigate the matrix and Enter opens a cell; accessible list exposes the same drill. Settings: reporting currency, display scale units/thousands/millions, default section. Connections shows calendar and vintage IDs plus model version.

Analyst also answers “Which missing fixes prevent a total?” Cite currency direction, cutoff, book and vintage. Decline trading recommendations, accounting certification, unsupported contracts or filling gaps with yesterday's rate.

## Proof and failure modes

- For 100 t needed, 80 t confirmed in-month, 30 t confirmed next month against this bucket and 10 t sold short, signed open quantity is +100 t but supply cover is 80%, gap −20 t. A missing FX quote blocks valuation, not this quantity comparison. A currency display switch leaves it unchanged. No purchase is created.

- Counterexample: long 20 t at USD 5,000/t, market 5,200 → 5,210, EUR per USD 0.95 → 0.90. Expect EUR 3,800 + 190 − 210 = 3,780. Price rises while translated value falls. A missing tenor must not pick a nearby spot price.

- Long 10 t at USD 100/t, mark 110 → 120, EUR per USD 0.90 → 0.95 and volume 10 → 8. Prior EUR 90, price +90, FX +10, quantity −38, current EUR 152. In USD: 100 + 100 + 0 − 40 = 160. The FX change is not a second conversion of today's total.
- Same terms, unchanged short 2 t: prior −18, current −38, price −18, FX −2. Combined prior 72 + 72 + 8 − 38 = 114. Filter long only to recover 152. An 8,000 kg source must match 8 t. Close the short instead: exit contribution +18 with no current mark required for that exit.
- A Monday after a Friday holiday compares with Thursday. A fixing after close, reversed-only pair or zero rate blocks the affected EUR result; same-currency USD remains valid. A late vintage cannot shift a pinned run. Verify a page subtotal never masquerades as the full book.
- Empty business slice, loading after rapid currency changes, isolated curve failure, disconnected close and stale rates follow [shared states](../DESIGN.md#state-and-accessibility-contract). Main risks: sign inversion, survivorship bias, mismatched curve keys and mistaking illustrative revaluation for financial policy.
