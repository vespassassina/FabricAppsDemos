# 11 Defence Sustainment

**DRAFT / pending user approval · Defence · Logistics, Purchasing · Support coordinator**

Use case: Non-combat support readiness. Capabilities: Stock projection, supply relationships. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which support depots lack everyday supplies?** Check whether ordinary accommodation and catering services have sufficient linen and cleaning supplies for planned activity. Compare confirmed deliveries with forecast consumption and flag a purchase order for review. This is fictional civilian-style support administration, not a statement of military capability. No real sites, unit identities, operational movements, weapons or tactical data.

### Walkthrough

1. Open the support calendar and choose a depot with a projected shortfall. Identify the first affected date and item, not just the end-of-week balance.
2. Expand its dated stock ladder. Follow a delivery to the purchase line and inspect confirmed quantity, remaining balance and revised due date. Hide that receipt locally to illustrate uncertainty, then discard the scenario.
3. Ask “Which ordinary supply items fall below zero within the next seven days on confirmed receipts?” Inspect dated evidence. Reset view. If opening stock is missing, return to the latest reconciled stocktake rather than assuming zero.

### Components

Support services analytics owns `11 Defence Sustainment`, **Batch + Graph**. Seed creates fictional depots, housekeeping supplies, stocktakes, expected use and purchase schedules. Facts holds quantities in base units. Measures computes the dated balance. Context links Depot → Stock item → Supply category and Purchase line → Receipt schedule → Depot. Analyst and agent MCP use the approved baseline; ontology MCP follows a purchase line to its receiving depot. A shortfall is a negative projected balance, not an executed order.

### Challenge

“Do we need another order?” Compare laundry carts accepted and serviceable with those still bookable after reservations. An item that has arrived but not passed acceptance is not free stock. Follow the receipt before asking purchasing to investigate.

## Data and model

[Support inventory evidence](../RESEARCH.md#11-defence-sustainment--noncombat-support--stores-and-purchasing-lead) distinguishes physical receipt from acceptance. `Receipt(receiptId)` references the complete stable `(lineId, trancheId)` delivery key and contains received base quantity and received UTC. `Acceptance(acceptanceId)` references receipt ID with accepted base quantity and effective UTC. Sum distinct acceptances per receipt, then aggregate receipts per delivery before joining one selected delivery revision. Only accepted units enter counted stock. Received but pending is a distinct reconciliation line, not an expected new delivery. Add `CartState(cartId, validFromUtc)` with fictional depot, active, accepted, serviceable, reserved, assigned and exclusive end. A separate depot strip compares ready (accepted and serviceable) with available (ready and neither assigned nor reserved) over the same active count. Of ten active carts, eight ready and three of those reserved implies five available if none assigned. Unknown states are shown separately. No equipment servicing instructions.

- `Depot(depotId)` holds fictional label and service category, no coordinates. `Item(itemId)` holds category, base unit (pieces or litres) and pack conversion. `Stock(depotId, itemId, closeDate)` contains counted accepted on-hand, reserved and quality. `Need(depotId, itemId, date)` contains incremental unreserved demand in base units. `PurchaseLine(lineId)` identifies depot, item and ordered packs. `LineStatus(lineId, effectiveUtc)` records active or cancelled. `Delivery(lineId, trancheId, revision)` holds due date, scheduled base quantity, status and publication time.
- Use the selected local close as business and original knowledge cut, with the [same revision rule](../ARCHITECTURE.md#snapshot-and-historical-time) for stock, reservations, needs, orders, status, delivery promises, receipts, acceptance and carts. A future due date is a plan known by close. Only receipt and acceptance events effective by close and recorded by the knowledge cut can affect reconciliation. Resolve line status at close. A later disclosed correction requires a separately selected edition, including a reconciled opening count. Require accepted ≤ received ≤ scheduled and total scheduled per line ≤ ordered packs × pack size. Reject mismatches, never clip them.
- Generate six fictional depots, 40 items, 60 days of stocks and 14 future daily buckets. Vary weekday consumption, package sizes, confirmed partial deliveries, a delayed cleaning-supply order and a weekend linen peak. Include cancelled lines, overdue unconfirmed tranches and a missing-demand day. Count received stock in opening balance only once. No specific operational or real-world readiness data.
- Opening free quantity = accepted on-hand − reserved. For each subsequent day add confirmed outstanding receipts due that day, then subtract that day's incremental demand. Outstanding = scheduled − received, with received derived only from Receipt. Pending acceptance = received − accepted. Assume future confirmed deliveries pass same-day acceptance for projection only, not for current stock. Exclude cancelled, overdue without reconfirmation and unconfirmed quantities; show them separately. First negative closing date is the first projected shortfall. Zero is depleted, not negative. Do not convert missing days to zero demand.
- Service coverage = depot-item pairs with no negative close across the horizon / pairs with complete opening and daily data. Show complete / expected pairs separately. Do not aggregate litres with pieces. The optional receipt-exclusion comparison must use a model-supported typed scenario parameter and never edit the order.

## Screen and behaviour

**Supply ledger**. Preview a daily stock ladder. Wide: left depot/item index, centre calendar with a signed inventory staircase, right purchase docket. Calendar x = business date, y = item, each cell shows the closing quantity with unit. Selected-item stair x = day, y = base-unit balance with zero line, labelled receipt and usage changes. Selecting a receipt draws the relationship to the docket, not a geographical route.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F4F5EF` / `#FFFFFB` / `#253123` / `#435E28` / `#78452A` |
| Dark | `#191F17` / `#263022` / `#F3F8EA` / `#BDDE91` / `#FFC698` |

Choose close date, depot, category and 7/14-day horizon. Category narrows item rows, never adds unlike units. Selecting a cell opens its components; comparison is labelled Scenario, scoped to one tranche and cleared on change or Back. Compact uses first-shortfall list and a day-by-day ledger. Arrow through dates, Enter opens docket, button toggles comparison. Settings: horizon and display in base units or exact equivalent packs. Connections identifies stocktake revision and scenario capability.

Analyst also answers “Which confirmed delivery changes the baseline?” Refuse purchase execution, speculation about real readiness and any unsupported scenario, weapon or operational query.

## Proof and failure modes

Lines A and B both have tranche 1, scheduled for 12 and 9 pieces respectively. A receives 3 and 2, all accepted. B receives 4 with 1 accepted. Outstanding is A 7 and B 5, pending acceptance A 0 and B 3. Cancelling B effective yesterday but recording that change tomorrow leaves today's original projection unchanged. Selecting the corrected edition removes only B's projected five, never A's seven or already accepted stock.

Stock 50 pieces, reserved 10, demand 25 then 20. A confirmed day-two delivery of 12, five already received in opening stock, adds seven. Daily closes 15 and 2. Excluding it locally produces −5 on day two; exiting restores 2 and leaves the line intact. Cancelled or duplicate revisions cannot add supply. A missing day blocks the projection. Verify [shared states](../DESIGN.md#state-and-accessibility-contract) and stale-order warning. Risk: double-counting received packs or implying operational readiness.
