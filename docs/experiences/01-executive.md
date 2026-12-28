# 01 Executive Briefing

**DRAFT / pending user approval · Financial services · Finance · CFO**

Use case: Management reporting. Capabilities: Variance bridge, governed drill. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Where did we miss plan?** Compare the latest closed month with the approved budget. A regional result can hide offsetting fee income and operating costs. Follow the largest unfavourable contribution to a business unit, then inspect the account and reporting version before asking its owner for an explanation. This is an internal management view, not a statutory filing or forecast.

### Walkthrough

In the local **Variance** report, start with November 2026. Compare processed EUR
and net fee yield against plan. More customer payments did not translate
into higher contribution. Select **East**, then **Partner**. Find the
one-off service charge (6490) in the 36-account ledger. It explains the East
operating variance of EUR -357.50, not the entire company shortfall.
Switch to **Year to date** to see the charge once in the cumulative result.
Use **Reset view** to restore both filters to **All** and the period to
**Month**, keeping the selected month.

The Report offers 24 closed months from December 2024 to November 2026.
Each of four regions has Retail, Corporate, Online and Partner units.
Volume is counted once per unit and month. Yield uses total net fees
divided by total processed value, not the average of unit percentages.
The expanded accounts are synthetic allocations, not additional postings
to add to the separate Close walkthrough.

In the **local preview**, open **Close** and select November 2026. Approved
shows a shortfall of EUR 837.12. Switch to Original, the archived synthetic
budget. Actual stays at EUR 22,812.88 but the gap becomes favourable by
EUR 3,387.63. Select Payroll to inspect the two accounts behind that step,
then All to restore all 12. The family filter never changes the full bridge.
Connected reports continue to use the approved plan only.

1. Open the month-end briefing. Read actual contribution, planned contribution and the signed difference. Select the largest negative bridge step.
2. Choose a region in the contribution strip. Open a unit, then its account ledger. Compare the current month with year to date. Pin the original region to compare like periods, never sum overlapping regions.
3. Inspect the definition and ask “Which unit contributed most to this month's shortfall?” Follow its cited account. Clear the pin and Reset view. If the budget version is missing, return to a closed period and retry rather than presenting a zero budget.

### Components

Finance reporting owns `01 Executive Briefing`, **Batch**, no physical ontology. Seed builds a ledger of monthly signed balances and a frozen budget. Facts holds accounts, units and close status. Measures joins Region → Unit → Balance ← Account and Period → Balance. Analyst explains the same measures and carries the unit and period to Studio or agent MCP. Guide's evidence drawer shows account code, source line, budget version and close stamp, not individual transactions.

### Challenge

“More payments, less profit?” Compare the channel mix with net fee yield. Processed value belongs to customers, not to the revenue line. A lower blended yield can explain a shortfall without proving that a fee changed. Check the cost step separately.

## Data and model

[Payments evidence](../RESEARCH.md#01-executive-briefing--financial-services--cfo) distinguishes payment volume and revenue. Use signed management balances here, unlike the positive cost magnitudes in the research sketch. Apply the cost sign once at ingestion. Add `PaymentVolume(month, unitId, scenario, version)` in EUR outside the account ledger; each unit is a region/channel combination. Generate four channels with two dominant ones, higher actual volume shifting to a lower-yield channel and a one-off service charge. Net fees = signed fee plus rebate accounts; blended yield in basis points = net fees / positive processed EUR × 10,000. A channel selection updates both facts. Never repeat payment volume per account. Keep comparator fixed to approved plan, not forecast.

- `Unit(unitId)` has region, business line and active dates. `Account(accountId)` has family, display name, sign convention and bridge order. `Period(month)` contains year, closed flag, approved budget version and close instant. Calendar year starts January; EUR only.
- `Balance(month, unitId, accountId, scenario, version)` contains signed EUR, source reference and posting timestamp. Income positive, costs negative. Require explicit zero rows for valid inactive activity, one accepted actual and one approved plan per expected active combination. No double counting revised budgets.
- Generate 24 months, 16 units across four regions, 36 accounts and two scenarios. Vary fee activity by unit size and working days, payroll by staffing band and quarter-end costs by close. Seed one region with favourable income but a larger cost overrun, and an incomplete future close.
- Actual and Plan are sums of respective signed balances. Contribution variance = Actual minus Plan. Relative variance = variance / absolute Plan, unavailable at zero. Bridge sums account-family variances from plan to actual. Year to date recomputes January through selected month, not a sum of cumulative rows. Block comparison when either side is incomplete; still show a complete actual.

## Screen and behaviour

**Ledger folio**. Preview the signed bridge. Wide: masthead with period tabs and a large contribution figure; central bridge left, ranked region strip right; account ledger unfolds below. Compact: figure, bridge table, region selector then ledger. Use a fine ruled baseline and tabular figures rather than KPI tiles.

| Palette | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F4F3EF` / `#FFFEFA` / `#152C40` / `#174F72` / `#854A12` |
| Dark | `#101C29` / `#192938` / `#F8F5EB` / `#86D6FF` / `#FFD092` |

Bridge x = Plan, ordered families, Actual; y = signed EUR with zero and labelled connectors. Region bars share a zero line, x = EUR variance, y = region. Selecting a step restricts the ranked strip and ledger, not the headline or endpoints. Region, business line and period filters recompute all panels. Breadcrumb returns one level; pin holds a second disjoint unit context and follows date changes. Arrow through bridge steps, Enter drills; ledger row action duplicates each step. Settings: month/year to date, EUR or thousands display, show budget version; Connections adds model close version.

Select Channel in the strip to reveal processed EUR and yield side by side. EUR 300 fees less 50 rebates over EUR 100,000 processed gives 25 basis points, unchanged by expanding the ledger. Analyst also answers “How did fee income offset costs year to date?” Require the selected approved budget and exact signed values. Decline forecasts, causal speculation and individual customer balances.

## Proof and failure modes

Plan income 100 and costs −60; actual 110 and −78. Expect 40 → 50 → 32, variance −8 and −20%. An unapproved budget revision cannot move the bridge. A zero plan leaves EUR variance intact but no percentage. Selecting costs shows −18 and returning restores the bridge. Missing region is empty, missing close is incomplete, stale close is labelled; isolate failed ledger fetch from headline. Exercise [all common states](../DESIGN.md#state-and-accessibility-contract) including Guide recovery. Main risk: reversing costs twice.
