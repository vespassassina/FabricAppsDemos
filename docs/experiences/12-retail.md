# 12 Retail Profitability

**DRAFT / pending user approval · Retail · Commercial, Finance · Commercial director**

Use case: Channel profitability. Capabilities: Margin map, cost decomposition. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which channels lose margin after fulfilment?** A best-selling category can have weak contribution once discounts, returns, delivery and handling are included. Select a category and compare its cost mix across channels before reviewing the offer. This is an illustrative contribution view, not statutory net profit.

### Walkthrough

1. Choose the most recent mature sales cohort. Select a high-revenue, low-margin category in the matrix. Pin it and compare store, delivery and collection.
2. Open the gross-to-contribution receipt. Inspect the returns deduction and follow fulfilment down to an order line. Check that the order charge was allocated once across all its lines.
3. Ask “Which channel has the lowest contribution after fulfilment in this cohort?” Inspect the denominator. Reset view clears the comparison. If returns are immature, move to a closed cohort before quoting a ranking.

### Components

Commercial finance owns `12 Retail Profitability`, **Batch**, model relationships only. Seed creates synthetic baskets, returns and cost records. Facts preserves the sales cohort and cost links. Measures joins Category → Product → Sale line ← Order → Channel and Sale line → Return. Analyst, Studio and agent MCP use the same certified contribution definition. A cohort groups orders by original sale date; a return can be recorded later. Contribution excludes unallocated corporate overhead.

### Challenge

“Would you repeat the promotion?” Compare two equally mature cohorts. A split delivery can add charges, and an unsaleable return may have no recoverable cost. A revenue lift alone does not answer the question.

## Data and model

[Retail evidence](../RESEARCH.md#12-retail-profitability--retail--commercial-finance-lead) motivates separate fulfilment charges, lagged refunds and recoveries. Limit this demo to fulfilled EUR orders, original sale cohorts and a disclosed revenue-weight allocation, rather than the research sketch's FX and parcel-mass variants. Add promotion ID to Line and `Charge(chargeId)` with order, parcel, signed EUR expense and posting UTC. Derive order fulfilment cost once from distinct known charges, excluding costs already in product cost. A promotion filter narrows lines after allocation. Test gross 100, discount 10, refund 18, original cost 55, recovery 11 and service costs 12: net 72, gross profit 28 and contribution 16. A second parcel changes costs exactly once.

- `Product(productId)` has category and brand group. `Order(orderId)` has channel, region, local sale date and fulfilment type, never a stored fulfilment amount. `Charge` is the only fulfilment expense source. Require an explicit zero charge for free fulfilment; missing charge coverage blocks contribution. `Line(orderId, lineNo)` has product, optional promotion, positive units, list amount, discount and product cost EUR. `Return(returnId)` references `(orderId, lineNo)` and contains return date, units, actual refund, recoverable product cost and handling EUR. `Cohort(month)` specifies observation cutoff and completeness. Exclude tax from all monetary measures. No customer identifiers.
- Seed 12 completed sales months plus 30 days of follow-up, 50,000 orders, three channels, 300 products and one to six lines per order. Include seasonal discount peaks, different return patterns by category, an expensive delivery lane, a partial refund and a fully discounted basket. Keep refunds within paid amounts and returned units within sold units.
- Attribute returns within 30 calendar days after sale, including sale date and day 30, back to the original line. Disclose later returns separately. Mark a month mature only after its last sale's window and complete ingestion. Gross = sum list amounts; net revenue = gross − discounts − eligible refunds. Net product cost = original product cost − recoverable returned cost. Contribution = net revenue − net product cost − allocated fulfilment − return handling. Margin = contribution / positive net revenue; suppress the rate at non-positive revenue, retain the amount.
- Allocate the order's sum of distinct charge IDs in integer cents across **all original lines** in proportion to non-negative after-discount, pre-return revenue; for a zero-value basket use unit share. Preserve the full-order denominator under product filters. Round each exact share to cents, ties to even. Apply the signed difference between order total and sum of rounded shares to the largest weight, breaking ties by lowest line number. Reconcile exactly before filtering. Return rate = eligible returned units / sold units. Aggregate returns per line before joining; multiple refund records must not duplicate sales.

## Screen and behaviour

**Margin atelier**. Preview a category/channel margin tile grid. Wide: area-proportional rectangles by category sized by positive net EUR, labelled with contribution percentage and a separate list for undefined rates. To the right, a paper-like signed receipt from gross to contribution. Below, aligned channel small multiples plot x = sales month, y = contribution %, with zero reference and gaps for immature cohorts. A negative amount never becomes a negative rectangle size.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#FFF3F0` / `#FFFEFD` / `#381E28` / `#9C2D49` / `#155D72` |
| Dark | `#25151D` / `#36232B` / `#FFF1EF` / `#FF9FB2` / `#86DEEC` |

Sales month, region, channel and category filters intersect. Selecting a rectangle opens the category receipt; pin preserves that category while channels change. Drill through cost line → order → original line allocation with the original denominator visible. Keyboard users select the same categories by sorted list and open receipt rows with Enter. Compact stacks list, receipt and channel comparison. Settings: amount/rate emphasis, mature-only default and comparison channel. Connections shows return-window and cost-policy versions.

Analyst also answers “How much of that category's cost came from returns handling?” Cite cohort and maturity. Refuse personal profiling, future profit guarantees or an audited profit claim.

## Proof and failure modes

Two equal-weight lines and EUR 0.01 fulfilment produce exact EUR 0.005 each. Both round to 0.00 before the +0.01 residual goes to line 1. At EUR 0.03, both EUR 0.015 shares round to 0.02, then the −0.01 residual leaves line 1 at 0.01 and line 2 at 0.02. Filtering to line 2 must preserve those allocations.

Two lines after discount EUR 60 and 40 share EUR 10 delivery as 6 and 4. First line cost 30, refund 20, recovered cost 8 and handling 2 give net 40, contribution 10 and margin 25%. Filtering to it must not charge the whole 10. A return on day 30 qualifies; day 31 does not. Verify zero-revenue unit allocation, two partial returns, incomplete cost feed, stale cohort and [shared states](../DESIGN.md#state-and-accessibility-contract). Risk: attributing future returns to an as-of view or recomputing weights after filtering.
