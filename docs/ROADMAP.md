# Roadmap

## Current status | 2026-12-31 · v1.15.0 (`D99`-`D101` · Unified McKinsey Briefing Sheets & `executive-report` Skill)

`D99`, `D100`, and `D101` distil and polish every executive and analytical report surface (`FOLIO_DASHBOARD_IDS`: `01, 02, 06, 07, 10, 11, 12, 13, 15, 19, 21` across all views, plus `/report`, `/detail`, and `/board` across all `22` experiences) into a unified white McKinsey briefing sheet on warm ivory paper (`#F7F6F2` / `#FFFFFF`, ink `#051C2C`, cobalt `#005EB8`, vermilion `#B42318`), codify the rules in the reusable `executive-report` skill, and preserve all `11` physical 3D spatial twins (`03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22`):

| Wave | Focus | Delivered in `v1.13.0`-`v1.15.0` (`2026-12-31`) |
|---|---|---|
| `D99` Single-column editorial folio (`v1.13.0`) | Centred `74rem` single-column Exhibit stack, closed `Scope Index` & `Workbench` disclosures, typographic underline slicers, larger serif hierarchy (`>= 12px` floor outside SVG), two-tier `.ip-finding-lead`/`-sub`, and unboxed Connected `01` appendix | `tests/d99-editorial-folio.test.mjs`, `check.ps1` exit `0`, `visual-gate.mjs` `451` routes `0` findings, `reviewer` `CLOSE` |
| `D100` `executive-report` skill & paper-first house style (`v1.14.0`) | Reusable `.github/skills/executive-report/` skill, `FOLIO_DASHBOARD_IDS` (`11` dashboards) + `isReportFolioSurface(id, view)` across all `22` `/report`, `/detail`, `/board` views, paper-first light default (`appearance()`), promoted `h2.tw-dash-title` action titles, 3-sig-fig KPI numerals, closed `details.tw-playback-drawer` | `tests/d100-executive-report.test.mjs`, `check.ps1` exit `0`, `visual-gate.mjs` `451` routes `0` findings, `reviewer` `CLOSE` |
| `D101` Unified McKinsey briefing-sheet polish (`v1.15.0`) | Continuous white `--surface` briefing sheet with `<= 2px` left-edge margin alignment, universal `2px solid var(--ink)` Exhibit rules, `border-radius: 0` underline tabs, `formatFolioKpiValue` + `compactFolioProseFigures` + `data-kpi-kind` Board KPIs, in-Exhibit legends above `Source:`, consulting Exhibit 2 titles, Stage 2 hatch paint fix & 22-experience SVG `<text>` de-collision, focal-only `Report`/`Detail` bar emphasis, `executive-report` skill v2, and `v1.15.0` rollout across GitHub, `gh-pages`, and `23/23` Fabric WebApps (`F64` `Active`) | `tests/d101-mckinsey-polish.test.mjs` (`148/148`), `check.ps1` exit `0`, `visual-gate.mjs` `451` routes + `22` Stage 2 checks `0` findings, `check-sanitized.mjs` `0` findings, `reviewer` `CLOSE`, `v1.15.0` tag, GitHub Pages + `23/23` Fabric WebApps live (`F64` `Active`) |

## Previous status | 2026-12-30 · v1.12.0 (`D98` · End-to-End McKinsey / BCG Business Folio)

`D98` extends the McKinsey / BCG consulting folio across all `9` non-technical business experiences (`executive`: `01, 02, 06, 19`; `commercial`: `12, 21`; `institutional`: `10, 11, 13`) across `Explore` Stages `1`-`4`, `Report`, `Detail`, `Board`, `Guide`, and Connected `01` `mountBriefing`, while keeping all `13` `technical` experiences (`03, 04, 05, 07, 08, 09, 14, 15, 16, 17, 18, 20, 22`) unchanged:

| Wave | Focus | Target in `v1.12.0` |
|---|---|---|
| `D98` End-to-end business folio (`01, 02, 06, 10, 11, 12, 13, 19, 21`) | `BUSINESS_FOLIO_IDS` (`src/catalogue.mjs`), Stage 1 editorial fold (`dateline -> KPI strip -> parameter bar -> 2-column exhibit spread`, `<= 360px` at `1440x900` & `1366x768`), neutral `isTotal` bridge pillars (`is-neutral`), crisp `rx="1"` bars/columns/gantt/matrix, `.tw-hierarchy-col` index + `<dl>` spec sheet, `EXHIBIT 1..4` kickers & sentence-case titles across all `9` business experiences, 3 practice accents (`executive`, `commercial`, `institutional`), Connected `01` `.fb` folio, and `fabric-demos-static-v1.12.0` fallback cache | `tests/d98-business-folio.test.mjs` & `tests/d93-visual-archetypes.test.mjs` (`21/21`), `check.ps1` exit `0`, `visual-gate.mjs` `451` routes `0` findings, `qa` light & dark verified, `reviewer` `CLOSE`, `v1.12.0` tag, GitHub Pages + `23/23` Fabric WebApps live (`F64` `Active`) |

## Previous status | 2026-12-30 · v1.11.0 (`D96` & `D97` · Classic McKinsey / BCG Consulting Exhibits & Gallery Hygiene)

`D97` transforms `Report`, `Detail`, `Board`, and `Explore` 2D analytical charts across all `22` experiences into Classic McKinsey / BCG editorial consulting exhibits (`EXHIBIT` kicker, serif action title, `640px` `//` broken-axis waterfall bridges, solid charcoal-slate totals + focal highlights, booktabs hairline tables, concise `<= 28`-char Board KPI headlines, and `Source:` provenance footnotes), while `D96` removes dead `.surface-switch` / `.arch-matrix` CSS and updates `README.md`:

| Wave | Focus | Target in `v1.11.0` |
|---|---|---|
| `D96` Gallery CSS & README hygiene | Remove dead `.surface-switch`, `#cards.is-matrix`, `.matrix-scroll`, `.arch-matrix`, and `.matrix-actions` rules from `src/gallery.css`; align `README.md` with photography-only Home gallery; bump fallback `CACHE_NAME` to `fabric-demos-static-v1.11.0` | `tests/d96-d97-consulting-exhibits.test.mjs` (`D96`), `check.ps1` exit `0`, `check-sanitized.mjs` `0` findings |
| `D97` McKinsey / BCG editorial exhibits | `W = 640` across all `11` `industry-visuals.mjs` primitives, `5x5` `1px` diagonal hatch, `//` broken-axis waterfall zoom across `waterfall()`, `renderDashBridgeSvg()`, and Stage 2 `waterfall`, 5-part exhibit layout (`EXHIBIT` kicker, serif `.ip-finding`, booktabs hairline table, `Source:` footer), `<= 28`-char `Board` KPI values, editorial `Explore` 2D chart/table polish (11 3D twins preserved) | `tests/d96-d97-consulting-exhibits.test.mjs` (`6/6`), `check.ps1` exit `0`, `visual-gate.mjs` `451` routes `0` findings, `depth-view.browser.mjs` & `industry-pages.browser.mjs` green, `reviewer` `CLOSE`, `v1.11.0` tag, GitHub Pages + `23/23` Fabric WebApps live (`F64` `Active`) |

## Previous status | 2026-12-30 · v1.10.2 (`D95` · Photography-Only Home Gallery)

`D95` streamlines the `Home` gallery header by removing the `3D Blueprints / Photography / Matrix` view switcher and standardizing `Home` exclusively on the `Photography` card grid alongside Search and `Filter (22)`:

| Wave | Focus | Target in `v1.10.2` |
|---|---|---|
| `D95` Photography-only Home gallery | Remove `.surface-switch`, `[data-visual-mode]` buttons, and `renderMatrixView` from `src/app.mjs`; keep `Photography` (`./photos/<id>.webp`) covers, Search, `Filter (22)`, Guided Demo Tours, and `D93` card archetype accents; update `scripts/visual-gate.mjs` and `00-home-gallery.png` | `tests/d95-photography-only.test.mjs` (`4/4`), `check.ps1` exit `0`, `visual-gate.mjs` `0` findings, `reviewer` `CLOSE`, sanitized public sync, `v1.10.2` tag, GitHub Pages + `23/23` Fabric WebApps live |

## Previous status | 2026-12-30 · v1.10.1 (`D94` · Content-Hash Cache-Busting & Direct Hosted WebApp Access)

`D94` adds automatic content-hash cache-busting across CSS, entry JS, split dynamic modules, and Service Worker caches so returning and open browser tabs immediately load new deployments without manual cache clearing, and switches `staticHosting.assetAccess` to `public` across all `23` Fabric WebApps so direct `*.webapp.fabricapps.net` links open `HTTP 200` to the gallery and in-app `Sign in to Fabric` button while keeping every Fabric data, SQL, MCP, and Functions connector Entra-authenticated:

| Wave | Focus | Target in `v1.10.1` |
|---|---|---|
| `D94` Cache-busting & direct hosted access | Deterministic 12-hex SHA-256 `?v=<hash>` on `app.bundle.css`, `app.bundle.mjs`, and dynamic module imports (`data-asset-version`), `CACHE_NAME = 'fabric-demos-static-<hash>'`, `updateViaCache: 'none'` + open-tab `SW_ACTIVE` refresh; `staticHosting.assetAccess: public` across `rayfin/rayfin.yml` and all `23` Fabric WebApps with Entra-authenticated data connectors preserved | `tests/d94-cache-bust-direct-access.test.mjs` (`4/4`), `check.ps1` exit `0`, `reviewer` `CLOSE`, sanitized public sync, `v1.10.1` tag, GitHub Pages + `23/23` `*.webapp.fabricapps.net` direct `HTTP 200` verified |

## Previous status | 2026-12-30 · v1.10.0 delivered (`D93` · Distinct Visual Archetypes Beyond Hue)

`D93` is closed by the independent reviewer on `feat/d93-v1-10-0-visual-archetypes`; sanitized public sync, tag and live deploy remain separate approved steps. It gives each of the `22` experiences one of four visual archetypes so boxes, buttons, tabs, KPIs and tables differ in shape, type and structure rather than hue alone, while technical experiences keep their current look:

| Wave | Focus | Target in `v1.10.0` |
|---|---|---|
| `D93` 4 visual archetypes | `executive` Boardroom Folio (`01, 02, 06, 19`), `commercial` Retail Studio (`12, 21`), `institutional` Dossier (`10, 11, 13`), `technical` unchanged (`03, 04, 05, 07, 08, 09, 14, 15, 16, 17, 18, 20, 22`); applied across `Explore`, `Board`, `Report`, `Detail`, `Guide` with subtle `Home` card accents; `--serif` token; Service Worker cache `v1.10.0` | `tests/d93-visual-archetypes.test.mjs`, `check.ps1` exit `0`, Python tests, `depth-view.browser.mjs`, `451`-route `visual-gate.mjs` `0` findings, `qa` per-archetype comparison, `reviewer` `CLOSE`, sanitized public sync, `v1.10.0` tag and live deploy |

## Previous status | 2026-12-30 · v1.9.0 (`D91`-`D92` · Fast-Load Asset Caching, Bundling & 11 Strada UI Dashboards + 11 3D Spatial Twins)

`D91` and `D92` deliver `v1.9.0` across `Home` and all `22` experiences (`01`..`22`): fast-load Service Worker static caching (`src/sw.mjs`), esbuild production JS/CSS bundling (`scripts/package.mjs`), `ETag`/`304` + `Cache-Control` headers, and warm in-app routing (`D91`), paired with Strada-style multi-section executive and practitioner UI reporting dashboards on all `11` analytical experiences (`01, 02, 06, 07, 10, 11, 12, 13, 15, 19, 21`) while preserving interactive true-3D spatial twins on all `11` physical experiences (`03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22`) where spatial geometry explains physical telemetry origin (`D92`):

| Wave | Focus | Delivered in `v1.9.0` (`2026-12-30`) |
|---|---|---|
| `D91` Fast-load asset caching, bundling & warm routing | Same-origin Service Worker (`src/sw.mjs`) caching `.mjs`, `.css`, `.webp`, `.svg` with bounded idle pre-warming and strict `/BaaSService/` + Entra bypass; `package.mjs` `app.bundle.css` + `app.bundle.mjs` code-splitting; `Cache-Control` + `ETag`/`304`; `fetchpriority`/`decoding` cover image hints; connected in-app SPA routing (`#/<slug>/explore`) | `tests/d91-fast-load-cache.test.mjs` (`4/4`), `tests/package.test.mjs` (`3/3`), live `200`/`304` `ETag` + `app.bundle.css`/`app.bundle.mjs` bundling & redundant source pruning verified |
| `D92` 11 Strada UI dashboards + 11 real-world 3D spatial twins | `surfaceMode: 'dashboard'` in `src/twin-stage.mjs` (`div.tw-dash-surface[data-tw-dashboard="true"]`) with branded executive masthead, 3-4 keyboard-accessible section tabs (`>= 44x44 px`), 2D SVG waterfalls/bridges/status boards (`Unknown` and `< 5` diagonal hatch), tabular-nums ledgers, zero 3D orbit/shader chrome, and zero inline `style` attributes across `01, 02, 06, 07, 10, 11, 12, 13, 15, 19, 21`; `11` physical 3D twins preserved (`03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22`); `Home` telemetry (`11 Executive Dashboards`, `11 3D Spatial Twins`) and `Dashboard` vs `3D view` card badges | `tests/d92-ui-dashboards.test.mjs` (`5/5`), `check.ps1` exit `0`, Python `unittest` `469` tests exit `0`, `depth-view.browser.mjs` `4/4`, `451/451` Edge `visual-gate.mjs` routes (`0` findings), `14` showcase PNGs refreshed |

## Previous status | 2026-12-30 · v1.8.0 (`D89`-`D90` · Private, Public & Hosted Fabric Rollout Synced; Fabric Capacity `F64 Paused`)

`D89a`-`D89d` and `D90` delivered, verified, cloud-deployed, and released `v1.8.0` across `Home` and all `22` experiences (`01`..`22`) in the private repository (`vespassassina/FabricAppDemos`), the sanitized public repository (`vespassassina/FabricAppsDemos`, `0` sanitization findings), and all `23` Entra-protected Fabric WebApp surfaces (`23/23` static deploys, `11/11` `rayfin up status` reachable, `23/23 HTTP 401` Entra gates), with refreshed `14` showcase screenshots (`docs/screenshots/*.png`) and Fabric `F64` capacity immediately suspended back to `F64 Paused`:

| Wave | Focus | Delivered in `v1.8.0` (`2026-12-29` to `2026-12-30`) |
|---|---|---|
| `D89a` Domain metadata & cross-stage truth | Reclassify `13` to `Public sector`; align one period, scale and entity set across Stages 1-4, `Board`, `Report`, `Detail`, `Guide` (`01, 02, 04, 06, 08, 09, 10, 15, 17, 21, 22`) | Zero cross-surface contradictions (`tests/d89-v18-practitioner-polish.test.mjs` `309/309`, `1,586/1,586` Node tests, `469` Python tests) |
| `D89b` Side-by-side Stage 1 & executive headlines | Companion desk beside the 3D twin at `>= 1280 px` (`[data-tw-split="companion"]`); Stage 1 `<= 32` primary controls with closed `Compare & camera` and ontology drawers; `[data-tw-exec-summary="true"]` on `22/22` | `companionSideBySide === true` and `primaryControls <= 32` across `22/22` at `1366x768` light and `1920x1080` dark |
| `D89c` Unified Stage 3 & single-bar navigation | Retire legacy `Synthetic · scenario V1` studio from `Explore` Stage 3; add bidirectional `section.wf-rehearse-desk` updating Stages 1, 2 and 4 `[data-wf-live-state="true"]`; single-bar navigation (`01 Start →` wrap on `22`); closed `Home` `Filter (n)` drawer (`#cards` top `<= 260 px`) | Stage 3 levers update Stages 1, 2, 4 live state and reset to baseline; `depth-view.browser.mjs` `4/4` and `451/451` `visual-gate.mjs` routes green |
| `D89d` Business `Board`, plain copy & full gate | 4 domain KPI cards + `data-board-export-note` on `Board`; plain practitioner copy across `Home`, `Explore`, `Board` and `Guide` (`details[data-gd-arch-drawer="true"]` closed); `14` showcase PNGs refreshed | `check.ps1` (`1,586` Node tests), Python `unittest` (`469` tests), `451`-route Edge `visual-gate.mjs` (`0` findings), `check-sanitized.mjs` `0` findings |
| `D90` Hosted 23-WebApp rollout & `v1.8.0` release | Stage `--finance --lakes` `v1.8.0` static assets offline across `23` sites, resume `F64`, static-redeploy `23/23` WebApps, verify `11/11` `rayfin up status` + `23/23 HTTP 401`, suspend `F64` back to `F64 Paused`, tag `v1.8.0`, and reclaim regenerable caches | `23/23` static deploys (`28.0s`-`105.9s`), `23/23 HTTP 401` Entra gates, `F64 Paused` (`460.2s` active window), `v1.8.0` tagged on private & sanitized public remotes |

## Previous status | 2026-12-29 · v1.7.1 (`D85`-`D88` · Private, Public & Hosted Fabric Rollout Synced; `F64` `F64 Paused`)

`D85`-`D88` delivered, reviewed, cloud-deployed, and released `v1.7.0`/`v1.7.1` across all `23` surfaces (`Home` + `01`..`22`) in the private repository (`vespassassina/FabricAppDemos`), the sanitized public repository (`vespassassina/FabricAppsDemos`, `0` sanitization findings), and the hosted Microsoft Fabric workspace (`FabricAppDemos` `(workspace ID withheld)`), with refreshed `14` showcase screenshots (`docs/screenshots/*.png`), commercial-scale Delta + Direct Lake parity (`22/22` `depth-verify`), `23/23` Entra-protected `Fabric WebApps` apps updated (`23/23 HTTP 401`), Windows WAM MSAL deduplication guard (`scripts/az_auth.py`), and `F64` immediately suspended back to `F64 Paused`:

| Wave | Focus | Delivered in `v1.7.0`-`v1.7.1` (`2026-12-29`) |
|---|---|---|
| `D85a` Single-Truth Commercial Data (`01`..`22`) | Unify entities, domains, timeframes and commercial units across `Explore`, `Board`, `Report`, `Detail`, `Guide` and Lakehouse generators (`06, 11, 12, 13, 17`) | Zero cross-tab contradictions (`tests/d85-v17-customer-clarity.test.mjs` `4/4`, `1,277/1,277` Node tests, `469` Python tests) |
| `D85b` Streamlined Navigation & Technical Drawer | Co-locate `.tw-companion` inside Stage 1, flatten nested wizards (`03, 14, 15`), and move `Ontology Graph` + `Agent & MCP` into `<details data-wf-tech-drawer="true">` | Immediate business comprehension above the fold (`395/395` Edge `visual-gate.mjs` routes, `0` findings) |
| `D85c` Live Cross-Stage Reactivity & Scoped Decisions | Propagate Stage 3 scenario/rehearsal changes into Stage 2/4 `[data-wf-live-state="true"]` banners and filter Stage 4 presets per entity with `14/15` queue write-through | Analytical summaries and decision queues respond dynamically to active levers |
| `D85d` + `D86a` Practitioner Copy, Showcase Refresh & Release | Replace internal codes with role-native business copy, add `[data-tw-exec-summary="true"]` headers (`01, 02, 12, 13`), refresh `14` showcase PNGs, and tag `v1.7.0` | Tagged `v1.7.0` on private & sanitized public remotes |
| `D86b` + `D88` Hosted `F64` Rollout, WAM Guard & `v1.7.1` Sync | Overwrite & verify `F06_Facts`, `F11_Facts`, `F12_Facts`, `F13_Facts` (`Gallery_D86b_Refresh_V17`), reframe Direct Lake `06, 11, 12, 13`, redeploy `23/23` WebApps, suspend `F64`, add `scripts/az_auth.py` (`4/4` tests), and tag `v1.7.1` | `22/22` `depth-verify` exit `0`, `23/23 HTTP 401` Entra gates, `check-sanitized.mjs` `0` findings, `v1.7.1` pushed, `F64` `F64 Paused` |

## Previous status | 2026-12-29 · v1.6.0 (`D83`-`D84`)

`D83`-`D84` delivered and deployed `v1.6.0` across all `23` surfaces (`Home` + `01`..`22`): unified `#/<slug>/explore` under the 4-Stage Guided Operator Workbench (`src/workflow-workbench.mjs`), upgraded `04, 08, 09` onto true-3D perspective `createCadScene` (`22/22` 3D parity), added 5 analytical SVG archetypes, 3-tab operational dossiers and session-only decision queues, refreshed `14` showcase screenshots, static-redeployed all `23` Entra-protected `Fabric WebApps` apps (`23/23 HTTP 401`), immediately suspended `F64` back to `F64 Paused`, and synced sanitized `FabricAppsDemos`.

## Previous status | 2026-12-28 · v1.5.0 (`D80`-`D82`)

`D80`-`D82` delivered `v1.5.0` across all `23` surfaces (`Home` + `01`..`22`): completed multi-period/multi-metric `Decision` parity across all `22` generators (`02, 04, 05, 09, 10, 11, 12, 13, 14` expanded + reframed), added the interactive grounded Agent & MCP Playground (`src/agent-playground.mjs`), Sticky Guided Tour HUD, 3-Slot Scenario Compare and Markdown Briefing Export, upgraded `src/cad3d.mjs` to a true 3D orthonormal perspective camera, rebuilt `03 Root Cause Investigator` into a 4-stage industrial RCA & 3D Packaging Hall Plant OEE workbench (`src/rca-workbench.mjs`), restored `photo` Home cards with original golden-sunset `.webp` covers (`16`..`22`) and connected in-frame `#/<slug>/explore` routing inside Fabric, provisioned and verified experiences `21 Retail Omni-Channel Markdown and Allocation` and `22 AI FinOps, GPU Quota and Carbon Twin` end to end on F64, deployed all `23` protected `.webapp.fabricapps.net` apps (`24/24` gallery connectors, `23/23 HTTP 401` Entra gates), immediately suspended F64 back to `F64 Paused`, and synced sanitized `.worktrees/public-candidate`. See [D80-D82 evidence](VERIFICATION.md#d80-d82--v150-multi-period-generator-parity-agent--mcp-playground-guided-tour-hud-true-3d-perspective-03-rca--plant-oee-sunset-covers-in-frame-routing-experiences-21--22-and-hosted-F64-rollout--2026-12-28) and [delivery plan](PLAN.md#d80-d82--v150-multi-period-generator-parity-agent--mcp-playground-guided-tour-hud-true-3d-perspective-camera-03-rca--plant-oee-workbench-sunset-covers-in-frame-fabric-routing-experiences-21--22-and-bounded-F64-rollout--2026-12-28).

| Item | Proven in `v1.5.0` (`2026-12-28`) | Remaining boundary |
|---|---|---|
| 1-4 Models, 3-page PBIR reports, Analysts (`01`..`22`) | 22/22 Direct Lake models with multi-period `Decision` (`lake_demo.py depth-verify` `0`), 22/22 3-page PBIR reports (`66` pages, `331` visuals, `44/44` `validate` `0` errors + `22/22` readback), `528` offline `Decision` rows (`24` x `22`), and 22/22 published Analysts (`analyst.py verify` + MCP `ask` `0`) | None |
| 5-6 Hosted & offline telemetry (`04, 08, 09, 16, 18, 20, 22`) | 7 on-demand Spark/Eventhouse emitters (adding `F22_Emitter` / `F22_Events`) wired to live frames plus deterministic 10-wave offline replay (`[data-offline-replay]`) | Resume F64 only during live presenter sessions; no capacity keepalive |
| 7 Fourteen V2 Ontologies & SVG Graph | All 14 (`F03, F05, F07, F08, F09, F11, F13, F16, F17, F18, F19, F20, F21, F22_Relationships`) active on `1000000` (`ask_ontology` verified) and rendered via interactive SVG Ontology Graph | None |
| 8 Private Copilot Studio | All 22 `Invoker` Data Agent tools (`Analyst01`..`Analyst22`) attached to unpublished `Fabric App Demos` ((identifier withheld), `publishedon=None`) | Keep unpublished unless owner explicitly approves publication |
| 9 True 3D, RCA/OEE, Playground, Tours & Public Repo (`D58`-`D82`) | True 3D perspective camera, `03` 4-stage RCA + Plant OEE, Agent & MCP Playground, Sticky Tour HUD, 3-Slot Compare, in-frame Fabric routing, `395/395` headless Edge CDP routes (`0` findings), `23/23` Entra-protected WebApps (`HTTP 401`), and sanitized public `FabricAppsDemos` (`0` findings) | Optional `R02`/`R03` blind presenter walkthrough or parked `BACKLOG.md` candidates on owner selection |

## Previous status | 2026-12-28 · v1.4.0 (`D79`)

`D79` delivered `v1.4.0` across all `21` surfaces (`Home` + `01`..`20`): expanded offline `Decision` snapshots from `8` to `24` multi-period, multi-metric rows per experience (`480` rows total) and hosted `16`..`20` `Decision` tables (`24`..`26` rows), upgraded waterfall callouts and 3D CAD realism, shipped `Home` Architecture Matrix + `3` Guided Demo Tours + `#/<slug>/board` Executive Board + Snapshot Pin & Compare + formula-safe CSV Export & DAX/SQL Query Inspector, expanded all `20` native Power BI PBIR reports from `1` page (`101` visuals) to `3` pages (`60` pages, `301` visuals), published and read-back verified all `20` PBIR reports, static-redeployed all `21` `.webapp.fabricapps.net` surfaces (`21/21 HTTP 401` Entra gates), immediately suspended F64 back to `Paused`, and synced sanitized `.worktrees/public-candidate` (`0` findings). See [D79 evidence](VERIFICATION.md#d79--v140-experience-depth-board-surface-home-matrix--guided-tours-workbench-tools-3-page-pbir-reports-and-hosted-F64-rollout--2026-12-28) and [delivery plan](PLAN.md#d79--v140-experience-depth-expansion-board-surface-home-architecture-matrix--guided-tours-workbench-tools-3-page-pbir-reports-and-hosted-F64-rollout--2026-12-28).

| Item | Proven in `v1.4.0` (`2026-12-28`) | Remaining boundary |
|---|---|---|
| 1-4 Models, 3-page PBIR reports, Analysts (`01`..`20`) | 20/20 Direct Lake models (`16`..`20` reframed with multi-period `Decision`), 20/20 3-page PBIR reports (`60` pages, `301` visuals, `40/40` `validate` `0` errors + `20/20` readback), `480` offline `Decision` rows (`24` x `20`), and 20/20 published Analysts | `D80a` expands remaining `1`-period generators (`02, 04, 05, 09, 10, 11, 12, 13, 14`) |
| 5-6 Hosted & offline telemetry (`04, 08, 09, 16, 18, 20`) | On-demand Spark/Eventhouse emitters wired to live frames plus deterministic 10-wave offline replay (`[data-offline-replay]`) | Resume F64 only during live presenter sessions; no capacity keepalive |
| 7 Twelve V2 Ontologies & SVG Graph | All 12 (`F03, F05, F07, F08, F09, F11, F13, F16, F17, F18, F19, F20_Relationships`) active on `1000000` (`ask_ontology` verified) and rendered via interactive SVG Ontology Graph | None |
| 8 Private Copilot Studio | All 20 `Invoker` Data Agent tools (`Analyst01`..`Analyst20`) attached to unpublished `Fabric App Demos` ((identifier withheld), `publishedon=null`) | Keep unpublished unless owner explicitly approves publication |
| 9 Executive Board, Matrix, Tours, Tools & Public Repo (`D58`-`D79`) | `Home` Architecture Matrix + `3` Guided Tours, `#/<slug>/board` Executive Board, Snapshot Pin & Compare, CSV Export + DAX/SQL Query Inspector, `361/361` headless Edge CDP routes (`0` findings), `21/21` Entra-protected WebApps (`HTTP 401`), and sanitized public `FabricAppsDemos` (`748` files, `0` findings) | Next sprint `v1.5.0` (`D80`-`D81`) approved |

## Previous status | 2026-12-28 · v1.3.0 (`D74`-`D78`)

`D74`-`D78` delivered four post-`v1.2.0` improvement waves locally (`D74` strict-CSP SVG depth track, offline `Decision` parity, honest offline Ask staging, metadata parity and `16/18/20` live frame wiring; `D75` seven signature companion desks for `02, 06, 07, 10, 11, 14, 15` plus the zero-dependency interactive SVG Ontology Graph across all `12` ontology experiences; `D76` `Ctrl+K` Quick Switcher, Prev/Next stepper rail, validated URL scenario deep links and offline 10-wave telemetry replay; `D77` sanitized public repository snapshot with `20` portable PBIR templates and `scripts/check-sanitized.mjs`), refreshed all `11` `docs/screenshots/*.png` showcase captures, static-redeployed all `21` protected `.webapp.fabricapps.net` surfaces (`fabric-app-demos-gallery` + `fabric-demo-01`..`20`, `21/21 HTTP 401` Entra gates verified), immediately suspended F64 back to `Paused`, and tagged `v1.3.0` for both private and sanitized public repositories. See [D78 evidence](VERIFICATION.md#d78--hosted-21-app-v130-static-redeployment-d74-d76-showcase-refresh-F64-suspension-and-privatepublic-release--2026-12-28) and [delivery plan](PLAN.md#d78--v130-showcase-refresh-21-app-hosted-static-redeployment-d74-d76-F64-suspension-doc-hygiene-and-privatepublic-release--2026-12-28).

| Item | Proven in `v1.3.0` (`2026-12-28`) | Remaining boundary |
|---|---|---|
| 1-4 Models, reports, Analysts (`01`..`20`) | 20/20 Direct Lake models with `Decision` & `depth_v1_*` measures + offline `src/decision-sample.mjs` parity (`D74b`), 20/20 native PBIR reports (`101` portable visuals), 20/20 published Analysts verified via MCP, and strict zero-inline-style SVG depth tracks (`D74a`) | None |
| 5-6 Hosted & offline telemetry (`04, 08, 09, 16, 18, 20`) | On-demand Spark/Eventhouse emitters (`F04`, `F08`, `F09_BuildingSensors`, `F16_Emitter`, `F18_Emitter`, `F20_Emitter`) wired to live frames (`D74e`) plus deterministic 10-wave offline replay (`D76c`, `[data-offline-replay]`) | Resume F64 only during live presenter sessions; no capacity keepalive |
| 7 Twelve V2 Ontologies & SVG Graph | All 12 (`F03, F05, F07, F08, F09, F11, F13, F16, F17, F18, F19, F20_Relationships`) active on `1000000` (`ask_ontology` verified) and rendered locally/connected via interactive SVG Ontology Graph (`src/ontology-graph.mjs`, `D75b`) | None |
| 8 Private Copilot Studio | All 20 `Invoker` Data Agent tools (`Analyst01`..`Analyst20`) attached to unpublished `Fabric App Demos` ((identifier withheld), `publishedon=null`) | Keep unpublished unless owner explicitly approves publication |
| 9 Spatial twins, desks, navigation & public repo (`D58`-`D78`) | 20 3D CAD twins + 20/20 bespoke desks (`17` `tw-root` companion desks + `3` live-stream workbenches), `Ctrl+K` Quick Switcher + Prev/Next rail + validated URL scenario deep links (`D76`), `306/306` headless Edge CDP routes (`0` findings), `21/21` Entra-protected WebApps (`HTTP 401`), and sanitized public `FabricAppsDemos` (`0` `check-sanitized.mjs` findings) | Optional `R02`/`R03` blind presenter walkthrough or parked `BACKLOG.md` candidates on owner selection |

## Previous status | 2026-12-27 · v1.2.0 (`D71`-`D73`)

`D71`-`D73` delivered and deployed the `v1.2` expansion (`19 Catastrophe Reinsurance Tower` and `20 Airport Gate Turnaround & De-Icing Twin`) end to end across the local preview and hosted workspace `FabricAppDemos` ((workspace ID withheld)), expanding the gallery to `21` protected `.webapp.fabricapps.net` surfaces (`Home` + `01`..`20`), `40` Decision and Evidence Workbenches, `20` Direct Lake semantic models, `20` PBIR reports, `20` published Data Agents (`Ask Fabric IQ` + MCP + private unpublished Copilot Studio 20-tool draft), `12` active V2 Ontologies (`03, 05, 07, 08, 09, 11, 13, 16, 17, 18, 19, 20`), and `6` on-demand Spark/Eventhouse telemetry pipelines (`04, 08, 09, 16, 18, 20`). F64 was immediately suspended back to `Paused` after verification. See [D73 evidence](VERIFICATION.md#d73--hosted-fabric-v12-provisioning-19-reinsurance-20-aviation-21-app-deployment-and-F64-suspension), [D71-D72 evidence](VERIFICATION.md#d71-d72--local-v12-build-19-reinsurance-20-aviation-46-suite-test-gate-166-route-edge-visual-gate-and-readmemd-showcase-refresh), and [delivery plan](PLAN.md#d73--hosted-fabric-v12-provisioning-19-reinsurance-20-aviation-21-app-deployment--F64-suspension--2026-12-27).

| Item | Proven in `v1.2.0` (`2026-12-27`) | Remaining boundary |
|---|---|---|
| 1-4 Models, reports, Analysts (`01`..`20`) | 20/20 Direct Lake models with `Decision` & `depth_v1_*` measures, 20/20 native PBIR reports, 20/20 published Analysts verified via grounded & refusal MCP, and `demo01`..`demo20` connectors deployed | None |
| 5-6 Hosted telemetry (`04, 08, 09, 16, 18, 20`) | On-demand Spark/Eventhouse emitters (`F04`, `F08`, `F09_BuildingSensors`, `F16_Emitter`, `F18_Emitter`, `F20_Emitter`) verified with 10 advancing waves and silent/unknown separation | Resume F64 only during live presenter sessions; no capacity keepalive |
| 7 Twelve V2 Ontologies | All 12 (`F03, F05, F07, F08, F09, F11, F13, F16, F17, F18, F19, F20_Relationships`) authored as V2 TMDL (`1000000`), verified via `ask_ontology`, and deployed with `ontologyStatus: "active"` | None |
| 8 Private Copilot Studio | All 20 `Invoker` Data Agent tools (`Analyst01`..`Analyst20`) attached to unpublished `Fabric App Demos` ((identifier withheld), `publishedon=null`) | Keep unpublished unless owner explicitly approves publication |
| 9 Spatial twins, workbenches & gates (`D58`-`D73`) | 20 3D CAD twins + companion physics desks, 40 `Report`/`Detail` workbenches, `920` Node tests + `463` Python tests, `166/166` headless Edge CDP routes (`scripts/visual-gate.mjs` exit `0`), and `21/21` Entra-protected WebApps (`HTTP 401`) | Optional `R02`/`R03` blind presenter walkthrough, sanitized public repo sync (`D39`), or parked `BACKLOG.md` candidates on owner selection |

## Previous status | 2026-12-27 · v1.2 local (`D71`-`D72`) + v1.1 hosted (`D70`)

`D71`-`D72` expanded the local gallery to `20` experiences (`21` surfaces: `Home` + `01`..`20`) by delivering `19 Catastrophe Reinsurance Tower` (Insurance and specialty risk, `Batch + Graph`) and `20 Airport Gate Turnaround & De-Icing Twin` (Aviation and ground operations, `Stream + Graph`), raising the local suite to `40` Decision and Evidence Workbenches, `12` ontology-backed relationship explorers, `6` stream replay pipelines, `920` passing Node checks, `458` Python tests, `166/166` headless Microsoft Edge CDP visual-gate routes, and refreshed `README.md` showcase screenshots while keeping F64 strictly `Paused` (zero cloud cost). On the hosted workspace `FabricAppDemos` ((workspace ID withheld)), `01`..`18` (`19` protected `.webapp.fabricapps.net` surfaces) remain provisioned and Entra-protected from `D70` (`v1.1.0`), with `19` and `20` cloud provisioning parked as proposed wave `D73` pending explicit owner approval. See [D71-D72 evidence](VERIFICATION.md#d71-d72--local-v12-build-19-reinsurance-20-aviation-46-suite-test-gate-166-route-edge-visual-gate-and-readmemd-showcase-refresh), [D70 evidence](VERIFICATION.md#d70--hosted-fabric-v11-provisioning-16-grid-17-pharma-18-telecom-19-app-deployment-and-F64-suspension), and [delivery plan](PLAN.md#d71-d72--local-v12-expansion-19-reinsurance-20-aviation--21-surface-edge-gate--2026-12-26).

| Item | Proven in `v1.2` local (`2026-12-27`) & `v1.1` hosted (`2026-12-26`) | Remaining boundary |
|---|---|---|
| 1-4 Models, reports, Analysts (`01`..`20` local; `01`..`18` hosted) | `20` experiences with `96`-row histories, `Decision` & `depth_v1_*` generators (`depth_01`..`depth_20`), and offline Data Agent specs (`analyst.py check` `20/20`); `18/18` hosted Direct Lake models, PBIR reports, and published Analysts live on `FabricAppDemos` | Proposed `D73` hosted Fabric provisioning for `19` & `20` on explicit owner approval |
| 5-6 Telemetry (`04, 08, 09, 16, 18, 20` local; `04, 08, 09, 16, 18` hosted) | `6` on-demand Spark/Eventhouse emitters (`signals.py selftest` `0`, including `20` `aviation` with silent `GSE-FUEL-07`); `5` hosted emitters verified on `FabricAppDemos` | Resume F64 only during live presenter sessions or approved `D73`; no capacity keepalive |
| 7 Ontologies (`12` local; `10` hosted active V2) | `12` ontology-backed relationship explorers (`03, 05, 07, 08, 09, 11, 13, 16, 17, 18, 19, 20`) verified locally; `10` active V2 Ontologies (`1000000`) verified via `ask_ontology` on `FabricAppDemos` | Author `F19_Relationships` & `F20_Relationships` only if `D73` is approved |
| 8 Private Copilot Studio | `18` `Invoker` Data Agent tools (`01`..`18`) attached to unpublished `Fabric App Demos` ((identifier withheld), `publishedon=null`) | Keep unpublished unless owner explicitly approves publication; attach `19` & `20` in `D73` |
| 9 Spatial twins, workbenches & gates (`D58`-`D72`) | `20` 3D CAD twins + companion physics desks, `40` `Report`/`Detail` workbenches, `920` Node tests + `458` Python tests, `166/166` headless Edge CDP routes (`scripts/visual-gate.mjs` exit `0`), refreshed `README.md` screenshots, and `19/19` hosted Entra-protected WebApps (`v1.1.0`) | Optional `D73` hosted `v1.2` provisioning (`19` & `20`), `R02`/`R03` blind presenter walkthrough, or parked `BACKLOG.md` candidates on owner selection |

## Previous status | 2026-12-26 · v1.1 (`D67`-`D70`)

`D67`-`D70` delivered and deployed the `v1.1` non-manufacturing expansion (`16 Grid & BESS Dispatch`, `17 Pharma Cold-Chain Release`, and `18 5G RAN & Fiber Slice Twin`) end to end across the local preview and hosted workspace `FabricAppDemos` ((workspace ID withheld)), expanding the gallery to `19` protected `.webapp.fabricapps.net` surfaces (`Home` + `01`..`18`), `36` Decision and Evidence Workbenches, `18` Direct Lake semantic models, `18` PBIR reports, `18` published Data Agents (`Ask Fabric IQ` + MCP + private unpublished Copilot Studio 18-tool draft), `10` active V2 Ontologies (`03, 05, 07, 08, 09, 11, 13, 16, 17, 18`), and `5` on-demand Spark/Eventhouse telemetry pipelines (`04, 08, 09, 16, 18`). F64 was immediately suspended back to `Paused` after verification. See [D70 evidence](VERIFICATION.md#d70--hosted-fabric-v11-provisioning-16-grid-17-pharma-18-telecom-19-app-deployment-and-F64-suspension), [D68-D69 evidence](VERIFICATION.md#d68-d69--local-v11-build-16-grid-17-pharma-18-telecom-45-suite-test-gate-and-148-route-edge-visual-gate), and [delivery plan](PLAN.md#d70--hosted-fabric-v11-provisioning-16-grid-17-pharma-18-telecom-19-app-deployment--F64-suspension--2026-12-26).

| Item | Proven in `v1.1` (`2026-12-26`) | Remaining boundary |
|---|---|---|
| 1-4 Models, reports, Analysts (`01`..`18`) | 18/18 Direct Lake models with `Decision` & `depth_v1_*` measures, 18/18 native PBIR reports, 18/18 published Analysts verified via grounded & refusal MCP, and `demo01`..`demo18` connectors deployed | None |
| 5-6 Hosted telemetry (`04, 08, 09, 16, 18`) | On-demand Spark/Eventhouse emitters (`F04`, `F08`, `F09_BuildingSensors`, `F16_Emitter`, `F18_Emitter`) verified with 10 advancing waves and silent/unknown separation | Resume F64 only during live presenter sessions; no capacity keepalive |
| 7 Ten V2 Ontologies | All 10 (`F03, F05, F07, F08, F09, F11, F13, F16, F17, F18_Relationships`) authored as V2 TMDL (`1000000`), verified via `ask_ontology`, and deployed with `ontologyStatus: "active"` | None |
| 8 Private Copilot Studio | All 18 `Invoker` Data Agent tools (`01`..`18`) attached to unpublished `Fabric App Demos` ((identifier withheld), `publishedon=null`) | Keep unpublished unless owner explicitly approves publication |
| 9 Spatial twins, workbenches & gates (`D58`-`D70`) | 18 3D CAD twins + companion physics desks, 36 `Report`/`Detail` workbenches, `148/148` headless Edge CDP routes (`scripts/visual-gate.mjs` exit `0`), and `19/19` Entra-protected WebApps (`HTTP 401`) | Optional `R02`/`R03` blind presenter walkthrough, sanitized public repo sync (`D39`), or parked `BACKLOG.md` candidates on owner selection |

## Previous status | 2026-12-25 · v1.0.0

D58-D65 resolved every visual, interaction, strict-CSP, responsive fold and signature-brief gap surfaced by the D57 audit across all 16 apps (`Home` + `01`..`15`). D66 then resumed F64, redeployed all 16 static bundles (`fe4cf37`) to workspace `FabricAppDemos`, verified `rayfin up status` and `16/16` `HTTP 401` Entra gates, immediately suspended F64 back to `Paused`, and cut annotated tag `v1.0.0` (`8662dcb`). See [D66 evidence](VERIFICATION.md#d66--hosted-16-app-static-redeployment-d58-d65-status-verification-and-F64-suspension), [D63-D65 evidence](VERIFICATION.md#d63-d65--signature-spatial-briefs-investigation-desks-enterprise-mosaics-and-121-route-edge-visual-gate) and [delivery plan](PLAN.md#d66--hosted-16-app-static-redeployment-d58-d65-verification-and-F64-suspension--2026-12-24).

| Item | Proven in `v1.0.0` (`2026-12-24` / `2026-12-25`) | Remaining boundary |
|---|---|---|
| 1-4 Models, reports, Analysts | 15/15 Direct Lake models with `Decision`, 15/15 native reports, 15/15 published Analysts, and `extractFabricIqAnswer` envelope parsing (`D58`) deployed across all 15 child apps | None |
| 5-6 Hosted telemetry (`04, 08, 09`) | On-demand Spark/Eventhouse emitters (`F04`, `F08`, `F09_BuildingSensors`), clickable SVG rooms/bays/lines and `CAD / X-Ray / Variance` shaders (`D58`, `D66`) | Resume F64 only during live presenter sessions; no capacity keepalive |
| 7 Seven V2 Ontologies | All 7 (`F03, F05, F07, F08, F09, F11, F13_Relationships`) bound as V2 TMDL (`1000000`), verified via `ask_ontology`, and deployed with `ontologyStatus: "active"` | None |
| 8 Private Copilot Studio | All 15 `Invoker` Data Agent tools attached to unpublished `Fabric App Demos` ((identifier withheld), `publishedon=null`); grounded routing and write/PII refusal verified | Keep unpublished unless owner explicitly approves publication |
| 9 Spatial twins, workbenches & gates (`D58`-`D66`) | Rotatable 3D globe + flat map (`05`), exploded 2-floor BIM + 2D floor plans (`09`), causal Investigation Desk (`03`), Civic Correction Desk (`13`), Consolidation Desk (`01`), Margin Atelier (`12`), strict `style-src 'self'` CSP, `121/121` headless Edge routes (`scripts/visual-gate.mjs` exit `0`), and `16/16` hosted WebApps updated (`v1.0.0`) | Optional `R02`/`R03` blind presenter failure/rollback drills, sanitized public repo sync (`D39`), or `16+` registry extensions on owner selection |

## Previous status | 2026-12-24

D57 closed the portal, V2 Ontology, private Copilot Studio and hosted live-stream items from D56 on workspace `FabricAppDemos`, then audited all 16 apps (`Home` + `01`..`15`) and proposed remediation sprints `D58`-`D65` for owner selection. F64 is `Paused`. See [D57 evidence](VERIFICATION.md#d57--v2-ontologies-private-copilot-studio-15-tool-routing-hosted-stream-runs-and-16-app-audit) and [proposed `D58`-`D65` plan](PLAN.md#d57--portal-closure-and-proposed-d58-d65-remediation-roadmap--2026-12-24).

| Item | Proven on 2026-12-24 | Remaining boundary |
|---|---|---|
| 1-4 Models, reports, Analysts | 15/15 Direct Lake models with `Decision`, 15/15 native reports, 15/15 published Analysts verified via MCP | Fix `P0-0` (`Ask Fabric IQ` raw `AskPowerBI` JSON envelope in `src/connected.mjs`) in `D58` and redeploy |
| 5-6 Hosted telemetry (`04, 08, 09`) | Hosted `Start telemetry` clicks matched new Spark job IDs (`6aebd04d`, `3561d51e`, `176d2c7d`) and 10 OneLake waves (`S20261224T1052Z`, `1053Z`, `1055Z`) with `live`, `silent` and `unknown` states | None for backend pipeline; `D58` adds clickable SVG rooms/bays and `[data-shader]` on `04`/`08`/`09` |
| 7 Seven V2 Ontologies | All 7 (`F03, F05, F07, F08, F09, F11, F13_Relationships`) authored as V2 TMDL (`1000000`), verified via `ask_ontology` (`isError=false`), and deployed with `ontologyStatus: "active"` | None |
| 8 Private Copilot Studio | All 15 `Invoker` Data Agent tools attached to unpublished `Fabric App Demos` ((identifier withheld), `publishedon=null`); `03`, `01` and write/PII refusal verified in Studio Preview | Keep unpublished unless owner explicitly approves publication |
| 9 Visual and UX audit (`D58`-`D65`) | 184-state headless Edge audit + hosted click-through catalogued `P0` (`AskPowerBI` envelope, 3D pin capture, CSP inline styles), `P1` (44 px targets, >= 11 px labels, fold, chart collisions, table clip) and `P2` (brief signature visuals) | Owner selects next sprint (`D58` recommended first); independent presenter blind rehearsal (`R02`) and release sign-off (`R03`) |

## Previous status | 2026-12-23

D50-D55 delivered the visual and interaction batch: 3D CAD system twins on every `Explore`, 30 Decision and Evidence Workbenches, Presenter Flight Decks and refined design tokens. D56 then reconciled Sprints 1-8 and Epic D in one verified pass and suspended F64 afterwards. See [D56 evidence](VERIFICATION.md#d56--sprint-closure-agent-refresh-and-release-readiness-reconciliation).

| Item | Proven on 2026-12-23 | External boundary |
|---|---|---|
| 1-3 History, visuals, scenarios | 15/15 Direct Lake models with `Decision`; 15/15 native reports; local `R02` scenario witnesses | Signed-in presenter click-through |
| 4 Agents and Fabric IQ | 15 published Analysts refreshed with `Decision`; `analyst.py verify` and live MCP grounded and refusal probes 15/15 | None for MCP; Studio below |
| 5-6 Telemetry | OneLake projections for `04`, `08`, `09`; `09` rebound to `F09_BuildingSensors` and redeployed | Hosted button run while capacity is active |
| 7 Relationship explorers | 7 model-backed graphs tested; `03` bound to live V2 `F03_Relationships` MCP (`empty-v2`) | V2 entity authoring is portal-only |
| 8 Studio | `Copy Studio config` exported per app | Tool picker attachment in the private Studio draft |
| 9 Industry pages | 30 workbenches covered by the local gate and Edge QA | Signed-in click-through |
| Epic D `R01`-`R03` | `R01` and `R02` local tests; 16/16 apps deployed and Entra-protected (`HTTP 401`); `R03` recommendation recorded | Independent presenter rehearsal; owner release decision |

Recommendation: ready for presenter-led rehearsals once F64 is resumed for a session. Publication and release are owner decisions. No capacity keepalive.

## Current direction | 2026-12-19

The approved batch replaces the original delivery order below. See the [development map](DEVELOPMENT-MAP.md) for individual routes and [verification](VERIFICATION.md) for observed service results.

1. Period and category comparisons on top of independent semantic models.
2. Data-bound visuals, selectable records and accessible evidence.
3. Business scenarios, local what-if changes and fictional handovers.
4. Model-specific workspace agents plus delegated Fabric IQ.
5. Per-demo telemetry on demand, never a shared or always-on emitter.
6. Hosted acceptance and telemetry job reconciliation.
7. Seven relationship explorers. Prove the RCA line-to-event binding on the discovered V2 endpoint before replicating it.
8. All 15 published Analysts are searchable in OneLake. Connect and test them in the private Studio draft. No public channels.
9. D37: two [interactive industry pages](SPEC.md#industry-pages) per demo, independent of pending telemetry, Studio and ontology acceptance.

Presenter readiness and release remain separate from this batch. No capacity keepalive.

**DRAFT / pending user approval · 2026-12-17**

For the sponsor: what will be demonstrable at each review, and what could prevent release? The original twelve and daily MTM concept are approved; Palafabric is a requested addition for the same release. The sequence, platform choices and spending are not. No delivery dates until the feasibility work establishes effort and capacity. [Task dependencies](PLAN.md) govern sequencing.

| Horizon | Proposed review outcome | Stop or reconsider if |
|---|---|---|
| Before work | Approve the design, client and risk posture. Decide git setup and access to an isolated synthetic demonstration workspace. | No authority for a required action or no owner for capacity, rights or data policy. |
| Sprint 0: feasibility | Demonstrate real binding, delegated model query, typed stream query, folder lifecycle, graph, agent, Studio and MCP viability in approved probes. Measure rather than guess limits. | A preview cannot be used with customers, a client cannot authenticate, folders cannot hold required items, or evidence cannot be reproduced. |
| Sprint 1: internal MVP | Try a usable Home → Executive Briefing → Guide → Ask → Connections journey against synthetic Fabric data. | A number cannot be traced to the same model slice. One working route is not a release. |
| Sprint 2: evidence | Contrast aggregate HR reporting, time-aligned incident evidence and real plant streaming. | A transfer looks like attrition, correlation looks causal or a stale stream looks live. |
| Sprint 3: movement and value | Move from globe to shipment evidence and from a commodity book to a matched mark and FX fixing. | Geometry lacks rights, accessible parity fails or valuation policy is undecided. |
| Sprint 4: two fleets | Compare delayed model outcomes with physical car telemetry. | Prediction drift is mistaken for accuracy, or inferred vehicle state is presented as current. |
| Sprint 5: physical spaces | Walk a building twin and reconcile staffed hospital capacity. | Shared loads are duplicated or the census denominator cannot be explained. |
| Sprint 6: support, commerce, civil resilience and manufacturing | Trace a supply shortfall, a promotion's contribution and a corrected closure report in [Palafabric](experiences/13-palafabric.md). Recover one simulated requisition and hand over a shift action. | An order is placed, costs duplicate, copies look like corroboration, a brief leaves the session or a workflow alters production counts. |
| Sprint 7: readiness | Rehearse all fifteen with an independent presenter, confirm rights, cost and rollback, and present a release decision. | Any mandatory evidence is absent. A passed review still needs explicit release authority. |

After the first release, the registry permits additional experiences without preselecting one. Persistent personalisation, write-back and production use are separate proposals, not commitments. Each sprint ends with a user review and a choice of the next scope; no automatic continuation.
