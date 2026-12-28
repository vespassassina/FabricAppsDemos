# 21 Retail Omni-Channel Markdown and Allocation

**Approved v1.5 (D81) · Retail · Merchandising, Supply chain · VP Merchandising**

Use case: Seasonal markdown ladder versus inter-store reallocation with BOPIS ringfence and cross-SKU cannibalisation. Capabilities: merchandising floor 3D twin, BOPIS safety-stock gate, cannibalisation lineage. [Home](../../README.md) · [Shared design](../DESIGN.md) · [Data rules](../ARCHITECTURE.md)

## Guide

**Which seasonal SKUs earn more gross margin from inter-store reallocation than from a 30% clearance markdown?** Compare net seasonal contribution after cross-SKU cannibalisation, e-commerce return drag and inter-store transfer cost before pulling a chain-wide markdown lever. A naive SKU-only elasticity table overstates clearance margin and misses trapped full-price demand in stockout hubs. Synthetic store, SKU and allocation data only; zero shopper profiles, loyalty IDs or payment records, and zero writes to any POS, OMS or WMS system.

### Walkthrough

1. Open the 3D Flagship Merchandising Floor, RFID Mezzanine and Omni-Channel Fulfillment Dock. Inspect four store nodes (`Flagship-North`, `Hub-Central`, `Store-West`, `Store-Harbor`) and the seasonal hero capsule (`STYLE-401 Linen Overshirt`, `78 EUR` full price, `31 EUR` landed COGS; sibling `STYLE-402 Core Overshirt`, `84 EUR` full price, `33 EUR` COGS).
2. Compare `Flagship-North` (`220` units on hand, `14.2` weeks of supply) with `Hub-Central` (`24` units on hand, `1.6` weeks of supply). Toggle **Reallocate 140u** (`2.40 EUR/u` transfer cost) against **Clearance -30%** (`E_own = -1.8`, `E_cross = -0.35` cannibalisation on `STYLE-402`, `14%` online return drag at `6.50 EUR` reverse-logistics cost). Reallocation earns `+2,184 EUR` more net contribution than the `-30%` chain markdown.
3. Inspect `Store-West` (`9` units on hand, `6` BOPIS ringfenced, `4` fixture display minimum -> `0` exportable units) and hatched `Store-Harbor` (`STR-04`, RFID cycle-count age `47 d > 30 d` ceiling, `shrinkUnits = null`). Ask why `Store-Harbor` cannot fund the transfer despite nominal stock on its ledger.

### Components

Merchandising analytics owns `21 Retail Omni-Channel Markdown and Allocation`, **Batch + Graph**. No Eventhouse: POS sell-through, OMS ringfences and RFID cycle counts land as sealed nightly cuts. Lakehouse `F21_Facts` and Direct Lake model `demo21` store `Store`, `Style`, `InventorySnapshot`, `ElasticityPair`, `Allocations` and `Decision` markdown-versus-transfer scenarios, plus 24-month `History`. V2 Ontology `F21_Relationships` links `Store -> Style -> Move` (`Store` stocks `Style`; `Style` evaluated under `Move`). Data Agent `21 Analyst` answers from sealed merchandising snapshots; ontology MCP traces how a markdown or transfer ripples across sibling SKUs and BOPIS ringfences.

### Challenge

"Why did the promo calculator predict `+4,120 EUR` margin lift on `-30%` when the merchandising desk shows `+1,496 EUR`?" The promo calculator ignored `-1,680 EUR` of cross-SKU cannibalisation on full-price `STYLE-402` and `-944 EUR` of elevated ship-from-store split-shipment and return handling costs.

## Data and model

Preserve exact accounting order (BOPIS + fixture ringfence first, transfer feasibility second, own-price lift less sibling cannibalisation and return drag third) and keep overdue RFID audits explicit:

- `Style(styleId)`: `STYLE-401` (`priceEur = 78`, `cogsEur = 31`, `ownElasticity = -1.8`, `returnCostEur = 6.50`), `STYLE-402` (`priceEur = 84`, `cogsEur = 33`, `crossElasticityFrom401 = -0.35`).
- `Store(storeId)`: `Flagship-North` (`STR-01`), `Hub-Central` (`STR-02`), `Store-West` (`STR-03`), `Store-Harbor` (`STR-04`).
- **Exportable units (`usableExportable`):** `max(0, onHand - bopisRingfence - displayMin)` when `rfidAuditAgeDays <= 30`; `null` (`Unknown`) when `rfidAuditAgeDays > 30`. `Store-West` (`9 - 6 - 4 = -1 -> 0`) has `0` exportable units; `Store-Harbor` (`rfidAuditAgeDays = 47`) is `Unknown`, never `0` or `68`.
- **Markdown basket contribution:** for discount fraction `d` (`0`, `0.20`, `0.30`), `promoPrice = price * (1 - d)`, `demandMult = 1 + (-ownElasticity) * d`, `soldUnits = min(usableSellable, round(baseForecastUnits * demandMult))`, `returnDrag = round(soldUnits * (baseReturnRate + 0.20 * d) * returnCostEur)`, `cannibalisedMargin = round(siblingBaseUnits * (-crossElasticity) * d * (siblingPrice - siblingCogs))`, `netContribution = soldUnits * (promoPrice - cogs) - returnDrag - cannibalisedMargin`.
- **Inter-store reallocation:** moving `q <= usableExportable(donor)` units from `Flagship-North` to `Hub-Central` shifts `q` units from terminal salvage/clearance (`-40%` residual) to full-price demand (`88%` sell-through in `Hub-Central`) less `q * 2.40 EUR` transfer cost, preserving `STYLE-402` full-price sales (`0` cross-cannibalisation).
- **`Unknown` gate:** `Store-Harbor` (`STR-04`) carries `TransferUnits = null` and `AuditState = 'Unknown'`. Automated transfer proposals exclude `STR-04` and flag chain-wide sell-through as `Provisional - RFID audit overdue (47 d)`, never coercing missing shrink to `0`.
- Seed `12` `Allocations` rows across `Hold`, `Transfer-140` and `Markdown-30`, `96` monthly `History` rows (`24` months x `4` channels/stores), and `24` multi-period `Decision` rows (`2026-W46`, `2026-W47`).

## Screen and behaviour

**3D Flagship Merchandising Floor, RFID Mezzanine and Omni-Channel Fulfillment Dock (`Explore`)**: Rotatable trimetric CAD scene (`createCadRig`) showing tiered apparel fixture gondolas, overhead RFID portal arches, BOPIS parcel lockers, inter-store transfer shuttle bay, and hatched `STR-04` cycle-count quarantine bay with `.tw-pin-chip` `Unknown`. **Markdown Ladder & Allocation Desk** (`[data-retail-desk="markdown"]`) provides Markdown Tier (`0%`, `-20%`, `-30%`), Reallocation (`Hold`, `Reallocate 140u`), and Cannibalisation Halo (`Included`, `Naive SKU-only`) session-only rehearsal levers.

- **`Report` (`#/markdown/report` - Margin Bridge):** Compares net seasonal margin across `Hold`, `Markdown -20%`, `Markdown -30%` and `Reallocate 140u` with sibling cannibalisation and return drag decomposed.
- **`Detail` (`#/markdown/detail` - Ringfence & RFID Audit):** Store-by-store ledger of `OnHand`, `BopisRingfence`, `DisplayMin`, exportable units and RFID cycle-count freshness, isolating `Store-West` (`0` exportable) and `Store-Harbor` (`Unknown`).
- **`Board` (`#/markdown/board` - Executive Board):** Unified merchandising KPIs, side-by-side visuals, interactive slicers, top `Decision` variance ranker and 3-page Power BI PBIR contract.

| Palette (`[data-id="21"]`) | Canvas / surface / ink / action / comparison |
|---|---|
| Light | `#F7F3EE` / `#FFFFFF` / `#1E1B18` / `#9A3412` / `#1D4ED8` |
| Dark | `#161311` / `#211C19` / `#F5EFE8` / `#FDBA74` / `#93C5FD` |

Analyst also answers "Which stores have zero exportable units after BOPIS ringfencing, and which store is blocked on an overdue RFID audit?" Refuse individual shopper history, dynamic personalised pricing or live price/transfer execution.

## Proof and failure modes

1. **Reallocation beats `-30%` clearance:** on verified stores (`STR-01..03`), `Hold` nets `7,192 EUR`, `Markdown -30%` nets `8,688 EUR` (`+1,496 EUR` lift after `-1,680 EUR` sibling cannibalisation and `-944 EUR` return drag, whereas naive SKU-only math falsely claims `11,312 EUR`), and `Reallocate 140u` nets `10,872 EUR` (`+2,184 EUR` above `Markdown -30%` and `+3,680 EUR` above `Hold`).
2. **BOPIS + display ringfence:** `Store-West` has `9` physical units (`6` BOPIS ringfenced, `4` display minimum), so `usableExportable = 0` (`max(0, 9 - 10)`), preventing walk-in/BOPIS double-allocation.
3. **Overdue RFID `Unknown`:** `Store-Harbor` (`47 d > 30 d`) keeps `TransferUnits = null` and `AuditState = 'Unknown'`, never `0` shrink or `68` exportable units.
