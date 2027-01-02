# Verification and release evidence

## D102 | `v1.15.1` Connected `01`, `Ask Fabric IQ` & Rehearsal disclosure polish on folio sheets | 2026-12-31

**2026-12-31 · branch `feat/d102-folio-connected-chrome` merged to `main` · local & connected visual gates verified (`d102-folio-connected-chrome.test.mjs` `8/8` red -> green, `check.ps1` `0`, `visual-gate.mjs` `451` routes `0` findings, connected Edge QA light & dark verified, `reviewer` `CLOSE`) · local `+01:00`**

Per owner authorization ([D102](DECISIONS.md)), `v1.15.1` brings hosted/connected folio surfaces (`Connected 01` `mountBriefing`, `Ask Fabric IQ` `details.history-panel`, `01` `Analyst & MCP Rehearsal` `details.ap-disclosure`, folio `15` `Handover Rehearsal` `.rehearsal`, `signInButton`, and `.data-source-row`) onto the `D101` unified white briefing sheet while keeping all `11` physical 3D spatial twins (`03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22`) untouched:
- **Shared sheet margin, appendix `Ask Fabric IQ` placement & unboxed disclosures (`src/app.mjs`, `src/connected.mjs`, `src/sign-in-button.mjs`, `src/industry.css`, `src/sw.mjs`)**:
  - Added `.history-panel`, `.explore-playground-host`, `details.ap-disclosure`, `.ap-root`, and `.rehearsal` to the shared inner-margin reset on `:root main[data-report-surface="folio"]` and placed `tools` (`Ask Fabric IQ`) in the lower appendix below `panel` / `addScenario()` on folio `/explore` routes (`toolsInAppendix = isFolioSurface && rawView !== 'ask'`) so KPIs and Exhibit 1 stay above the `620px`/`600px` fold on connected builds too, while preserving top placement + auto-focus on `#/<slug>/ask` and all spatial `/explore` twins, and falling back to `entry.question` when `binding.prompt` is absent.
  - Restyled `details.history-panel`, `.period-detail`, and `details.ap-disclosure` as unboxed `1px` top-hairline disclosures (`border: 0`, `border-block-start: 1px solid var(--border-subtle)`, `border-radius: 0`, closed body `display: none`, duplicate `.ap-title`/`.ap-badge` hidden inside collapsible `details.ap-disclosure`).
  - Overrode `src/rehearsal.css` and `src/gallery.css` `(0,5,1)` `.chip` rules inside `src/industry.css` without `!important` so Connected `01` `.fb-row[aria-pressed="true"]` renders a quiet `4.5%` ink wash (`color: var(--ink)`) instead of solid blue with white text, `.fb-chip[aria-pressed="true"]` uses square `2px` `--ink` underline indicators, and `.iq-ask-btn`, `.ap-send-btn`, and `.fabric-signin-btn` share crisp `border-radius: 0` `--ink` primary styling; bumped fallback `CACHE_NAME` to `fabric-demos-static-v1.15.1`.

## D99-D101 | `v1.15.0` Unified McKinsey briefing-sheet polish, paper-first report house style & `executive-report` skill | 2026-12-31

**2026-12-31 · branches `feat/d99-mckinsey-editorial-folio`, `feat/d100-executive-report-skill`, `feat/d101-mckinsey-polish` merged to `main` · local & release gates verified (`d101-mckinsey-polish.test.mjs` `148/148` red -> green, `check.ps1` `0`, `visual-gate.mjs` `451` routes + `22` Stage 2 SVG overlap checks `0` findings) · local `+01:00`**

Per owner authorization ([D99](DECISIONS.md), [D100](DECISIONS.md), [D101](DECISIONS.md)), `v1.13.0` through `v1.15.0` distil and polish all executive and analytical report surfaces (`FOLIO_DASHBOARD_IDS`: `01, 02, 06, 07, 10, 11, 12, 13, 15, 19, 21` across all views, plus `/report`, `/detail`, and `/board` across all `22` experiences) into one unified white McKinsey briefing sheet on warm ivory paper while keeping all `11` physical 3D spatial twins (`03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22`) untouched:
- **Single-column distillation & paper-first house style (`D99` `v1.13.0` + `D100` `v1.14.0`, `src/catalogue.mjs`, `src/app.mjs`, `src/tokens.css`, `src/gallery.css`, `src/industry.css`)**:
  - Exported `FOLIO_DASHBOARD_IDS` (`11` analytical dashboards) and `isReportFolioSurface(id, view)` setting `main[data-report-surface="folio" | "spatial"]` and defaulting `system` theme to crisp editorial light (`#F7F6F2` desk, `#FFFFFF` sheet, `#051C2C` ink, `#005EB8` focal cobalt, `#B42318` adverse vermilion; explicit `#0B1220` / `#111A2B` dark preserved).
  - Stacked Exhibit 1 and Exhibit 2 in a centred `74rem` reading flow, moved `Scope Index`, `Simulation playback`, and `Report`/`Detail` workbench panels into quiet closed `<details>` disclosures, promoted section takeaways into sentence-case `h2.tw-dash-title` action titles, and codified the design rules in `.github/skills/executive-report/SKILL.md` and `references/exhibit-patterns.md` (with byte-identical global skill parity).
- **Unified white briefing sheet, crisp `rx="0"` exhibits & Stage 2 SVG de-collision (`D101` `v1.15.0`, `src/twin-stage.mjs`, `src/workflow-workbench.mjs`, `src/industry*.mjs`, `src/twins-*.mjs`, `src/sw.mjs`)**:
  - Unified every folio route onto one continuous `--surface` sheet with zero interior card padding (`<= 2px` left-edge alignment across masthead, KPIs, Exhibit 1, and Exhibit 2), universal `2px solid var(--ink)` Exhibit top rules, `border-radius: 0` underline tabs, hidden stage persona/focus pills, closed `Compare scenarios` rule, and text-link secondary actions so Stage 4 commit is the sole solid button.
  - Expanded `formatFolioKpiValue` (currency codes, signed deltas, `vs ...` qualifiers, ungrouped 4-digit years), added `compactFolioProseFigures` on action titles and `data-kpi-kind="phrase" | "metric"` on `Board` KPIs, placed `div.tw-legend` inside `.tw-dash-surface` above `Source:`, rewrote 9 `"Desk"` Exhibit 2 titles into consulting exhibit titles, painted `rect.wf-hatch-bg` + `path.wf-hatch-line` so suppressed/unknown cells never render solid black, enforced `rx="0"` (`56` column cap) and focal-only `Report`/`Detail` outlier bars (`demoteUniformFocalRows`), eliminated Stage 2 SVG `<text>` collisions across all `22` experiences, and bumped fallback `CACHE_NAME` to `fabric-demos-static-v1.15.0`.
- **Independent reviewer closure & live `v1.15.0` rollout (2026-12-31, `+01:00`)**:
  - Independent `reviewer` returned `CLOSE` for `D99`, `D100`, and `D101`, confirming zero raw hex/rgb outside `src/tokens.css`, zero new `--*` tokens, zero inline styles or `!important`, zero `U+2014` em dashes, SHA-256 parity between `.github/skills/executive-report/*` and the global skill copy, `scripts/check.ps1` exit `0`, and `scripts/visual-gate.mjs --refresh-docs-screenshots` (`451` routes + `22`-experience Stage 2 SVG text overlap checks across `1440x900` light/dark, `1366x768`, and `390x844`, `0` findings).
  - Synced sanitized changes into `.worktrees/public-candidate` (`check-sanitized.mjs` `0` findings), tagged `v1.15.0` on private and public remotes, published the content-hashed static bundle to `gh-pages`, and redeployed all `23` Fabric WebApps (`(hosted URL withheld)`) keeping `F64` `Active` per owner instruction.

## D98 | `v1.12.0` End-to-end McKinsey / BCG business folio across all 9 business experiences | 2026-12-30

**2026-12-30 · branch `feat/d98-v1-12-0-mckinsey-executive-reports` · local gates verified (`d98-business-folio.test.mjs` & `d93-visual-archetypes.test.mjs` `21/21` red -> green, `check.ps1` `0`, `visual-gate.mjs` `451` routes `0` findings) · local `+01:00`**

Per owner authorization ([D98](DECISIONS.md)), `v1.12.0` eliminates SaaS card chrome across all `9` non-technical business experiences (`01, 02, 06, 10, 11, 12, 13, 19, 21`) and unifies `Explore` Stages `1`-`4`, `Report`, `Detail`, `Board`, `Guide`, and Connected `01` `mountBriefing` into a cohesive McKinsey / BCG consulting folio while leaving all `13` `technical` experiences (`03, 04, 05, 07, 08, 09, 14, 15, 16, 17, 18, 20, 22`) unchanged:
- **Folio data contracts, neutral bridge totals & crisp exhibit geometry (`src/catalogue.mjs`, `src/twin-stage.mjs`, `src/workflow-workbench.mjs`, `src/twins-*.mjs`)**:
  - Exported frozen `BUSINESS_FOLIO_IDS` (`['01', '02', '06', '10', '11', '12', '13', '19', '21']`), added `data-folio-mode="business"` on `.tw-root` and `.wf-shell`, reordered Stage 1 children into `dateline -> KPI strip -> parameter bar -> 2-column exhibit spread`, and wrapped `.tw-side` + `.tw-inspector` inside `.tw-hierarchy-col` (2-column editorial index + `<dl>` specification sheet).
  - Forced `isTotal` bridge pillars in `renderDashBridgeSvg()` to `is-neutral` (charcoal/slate totals with focal blue reserved for favourable steps and amber reserved for adverse deltas), set `rx="1"` across `renderDashBarsSvg()`, `renderDashColumnsSvg()`, `10` ward bays, `12` category mosaic (`formatCompactMoney` slice numerals), and business Stage 2 `waterfall`, `bars`, `gantt`, and `matrix` charts, and added `EXHIBIT 1..4` kickers plus sentence-case titles across all `9` business experiences.
- **Shared consulting folio CSS, 3 practice dialects & `<= 360px` fold budget (`src/tokens.css`, `src/gallery.css`, `src/industry.css`, `src/sw.mjs`)**:
  - Replaced rounded card containers, inner scrollboxes, and capsule badges with hairline folio rules (`2px` `executive`/`commercial`, `4px` `institutional`), serif KPI numerals and headings, flush `2px` underline active tabs, unboxed `.tw-companion` (`EXHIBIT 2 · ANALYTICAL SPREAD`) and Connected `01` `.fb` folio styling, and distinct `executive` (navy/gold), `commercial` (burgundy), and `institutional` (civic slate) accents, bumping fallback `CACHE_NAME` to `fabric-demos-static-v1.12.0`.
  - Verified via headless Edge CDP QA across all `9` business experiences (`1440x900` & `1366x768`, light & dark): `.tw-dash-surface` starts at `351`-`357px` (`<= 360px` budget) with zero horizontal overflows (`overflows: []`), `451/451` routes pass `scripts/visual-gate.mjs --refresh-docs-screenshots` (`0` findings), and `scripts/check.ps1` exits `0`.
  - **Independent reviewer closure (2026-12-30, +01:00)**: `CLOSE`. Reran `node --test` on the d98, d93, d96-d97, d92, d65 and twins-3d suites (`38/38` pass, exit `0`). Diff scans found zero em dashes in `docs/`, `src/` and `tests/`, zero raw colours, `!important`, technical-archetype CSS selectors, `innerHTML` or inline style additions, and `src/sw.mjs` cache is `fabric-demos-static-v1.12.0`. Follow-ups: the `check-sanitized.mjs` run and push/deploy stay outside this review; the browser suites that skip on Node above 24 rest on the implementer's `451`-route visual gate evidence, which was not rerun.

## D96 & D97 | `v1.11.0` Classic McKinsey / BCG consulting exhibits & gallery hygiene | 2026-12-30

**2026-12-30 · branch `feat/d96-v1-11-0-consulting-reports` · local gates in verification (`d96-d97-consulting-exhibits.test.mjs` `6/6` red -> green) · local `+01:00`**

Per owner authorization ([D96](DECISIONS.md), [D97](DECISIONS.md)), `v1.11.0` upgrades report and 2D analytical surfaces across all `22` experiences to Classic McKinsey / BCG editorial consulting exhibits while preserving the `11` physical 3D spatial twins and completing the `D96` CSS/`README.md` cleanup:
- **McKinsey `//` broken-axis waterfall bridges & `640px` SVG primitives (`src/industry-visuals.mjs`, `src/twin-stage.mjs`, `src/workflow-workbench.mjs`)**:
  - Upgraded all `11` chart primitives in `src/industry-visuals.mjs` (`hbars`, `waterfall`, `lines`, `columns`, `strips`, `pareto`, `heat`, `timeline`, `dumbbell`, `hstack`, `tiles`) from `viewBox="0 0 420 H"` to `viewBox="0 0 640 H"` with refined `5x5` `1px` diagonal hatch (`id="ip-hatch"`), solid peer lines (`ln-oth`), signed tabular figures (`+` / `−` without `▼`/`▲`), and `stroke-dasharray="3 2"` connectors.
  - Added deterministic `//` broken-axis scale compression across `waterfall()`, `renderDashBridgeSvg()`, and Stage 2 `waterfall` whenever `minTotal > 0`, `floatMin > 0`, and `floatSpan < 0.45 * maxTotal`, mapping the active variance range into the upper `72%` of plot height and marking the break with slanted `//` ticks (`ip-axis-break`, `tw-dash-axis-break`, `wf-svg-axis-break`).
- **5-part consulting exhibit layout, booktabs hairline tables & Executive Board polish (`src/industry.mjs`, `src/industry.css`, `src/gallery.css`)**:
  - Structured all `44` `Report` and `Detail` `.ip-out` containers into `span.ip-exhibit-kicker` (`EXHIBIT 1 · ...`), serif action-title `p.ip-finding[role="status"]`, unboxed SVG chart canvas, booktabs hairline table (`border-top: 1.5px solid var(--ink)`, `border-bottom: 1px solid var(--border-strong)`, zero vertical gridlines), and `footer.ip-exhibit-foot` (`Source: ...`), keeping `.ip-ask.nextElementSibling === .ip-depth` and compact closed disclosures.
  - Formatted all `22` `Board` KPI strips (`compactBoardKpi`) to concise `<= 28`-character headline metrics, added `EXHIBIT 1 · REPORT` / `EXHIBIT 2 · DETAIL` panel kickers and `Source:` footers with responsive CSS `.ip-board-panel` SVG font-size floors (zero `style.setProperty` mutations), enforced `white-space: nowrap` on `.ip-board-slicer-lbl` and `.tw-dash-table` headers/row keys/numeric cells, and replaced translucent wireframe dashboard bars with crisp solid consulting fills.
- **Independent reviewer closure (2026-12-30, `+01:00`): `CLOSE with follow-ups`.** Reran `node --test` on `d96-d97-consulting-exhibits`, `d93`, `d79`, `d62`, `d81` and `sw-cache` (`33/33` pass, exit `0`); no dead matrix/switcher selectors remain in `src/` or `README.md`; `src/tokens.css` untouched; no added raw colours, `!important`, inline `style` or `style.setProperty`; zero em dashes in `docs/`. Reused `check.ps1` exit `0` and `visual-gate.mjs` (`451` routes, `0` findings). Follow-ups: (1) `tests/industry-pages.browser.mjs` and `tests/depth-view.browser.mjs` did not run on host `node v27` because of the `v24` guard; rerun on Node 24 before release. (2) The `d93` cache-version test was loosened to accept `v1.10` or newer; acceptable, but consider pinning it to the current version. (3) Push, public sync and Fabric redeploy remain unapproved and not performed.
- **`D96` gallery hygiene (`src/gallery.css`, `src/sw.mjs`, `README.md`)**:
  - Removed dead `.surface-switch`, `#cards.is-matrix`, `.matrix-scroll`, `.arch-matrix`, and `.matrix-actions` rules from `src/gallery.css`, updated `README.md`, and bumped fallback `CACHE_NAME` in `src/sw.mjs` to `fabric-demos-static-v1.11.0`.

## D95 | `v1.10.2` Photography-only Home gallery | 2026-12-30

**2026-12-30 · branch `feat/d95-v1-10-2-photography-only` · local gates verified (`d95-photography-only.test.mjs` `4/4` red -> green, `check.ps1` `0`, `visual-gate.mjs` `0` findings) · local `+01:00`**

Per owner authorization ([D95](DECISIONS.md)), `v1.10.2` removes the `3D Blueprints / Photography / Matrix` view-style switcher from `Home` (`#/`):
- **Home view simplification (`src/app.mjs`, `src/sw.mjs`)**:
  - Removed `.surface-switch` (`[data-visual-mode="blueprint"]`, `[data-visual-mode="photo"]`, `[data-visual-mode="matrix"]`), its click listener, and `renderMatrixView()` from `src/app.mjs`, keeping `Photography` (`./photos/<id>.webp`) as the sole `Home` card presentation alongside `Search experiences` and `Filter (22)`.
  - Preserved `let homeVisualMode = 'photo';`, `panorama()` priority/lazy image hints, `D93` card archetype accents, Guided Demo Tours, and `art(entry)` inside `Guide` architecture disclosures.
  - Updated fallback `CACHE_NAME` in `src/sw.mjs` to `fabric-demos-static-v1.10.2` (bundled builds compute deterministic content-hash `CACHE_NAME` and `?v=<12hex>` query strings via `D94`).
- **Review closure (2026-12-30 17:45 +01:00)**: independent reviewer `CLOSE with follow-ups`. Reran `d95`, `d94`, `d80`, `d60` and `v13-d53` tests with project Node (`20/20` pass, exit `0`); zero em dashes and no secrets in the new D95 doc text. Follow-up (non-blocking): remove now-dead `.surface-switch`, `#cards.is-matrix` and `.arch-matrix` rules from `src/gallery.css`.
- **Verification**:
  - `tests/d95-photography-only.test.mjs`: confirmed `0/4` failing before code edits (`RED`), then `4/4` passing (`GREEN`).
  - `scripts/visual-gate.mjs` Pass 9 updated to assert absence of `.surface-switch` and `[data-visual-mode]` and presence of all `22` `Photography` card images across `1440x900` dark, `1366x768` light, and `390x844` mobile light viewports, refreshing `docs/screenshots/*.png`.

## D94 | `v1.10.1` content-hash cache-busting and direct `*.webapp.fabricapps.net` static access | 2026-12-30

**2026-12-30 · branch `fix/d94-v1-10-1-cache-bust-direct-access` · targeted & full local gates verified (`d94-cache-bust-direct-access.test.mjs` `4/4` red -> green, `d91-fast-load-cache.test.mjs` `4/4` `0`, `package.test.mjs` `3/3` `0`, `check.ps1` `0`) · local `+01:00`**

Per owner authorization ([D94](DECISIONS.md)), `v1.10.1` resolves returning-tab stale bundle caching and the `*.webapp.fabricapps.net` `"page not accessible directly"` (`HTTP 401 Sign in required`) static-edge block:
- **Deterministic content-hash cache-busting (`scripts/package.mjs`, `src/app.mjs`, `src/sw.mjs`)**:
  - `stampCacheBust()` in `scripts/package.mjs` computes a 12-hex SHA-256 digest over sorted bundled `.css` and `.mjs` files in `site/` (including `briefing.mjs` after `stageFinance()`, excluding `sw.mjs`, `launch.mjs`, `bindings.mjs`), stamps `data-asset-version="<12hex>"` on `<html>`, rewrites `./app.bundle.css?v=<12hex>` and `./app.bundle.mjs?v=<12hex>`, and stamps `CACHE_NAME = 'fabric-demos-static-<12hex>'` plus versioned `PRECACHE_URLS` into `site/sw.mjs`.
  - Because previously deployed `v1.9.1`/`v1.10.0` Service Workers bypass any request where `url.search !== ''` while serving `index.html` `network-first`, adding `?v=<12hex>` forces even an already-installed older Service Worker and CDN HTTP cache to bypass stale cached bundles on the very first page load.
  - `src/sw.mjs` (`v1.10.1`) caches `?v=<alnum>` static `.mjs`/`.css`/`.webp`/`.svg` URLs `cache-first` on both `fetch` and `WARM_STATIC` while keeping non-version query strings (`/frame-test.html?connected=1`), `launch.mjs`, `bindings.mjs`, `/BaaSService/`, and `/.auth/` strictly bypassed, and broadcasts `SW_ACTIVE` (`cacheName`) on activation and `GET_SW_VERSION`.
  - `src/app.mjs` routes dynamic module imports (`briefing.mjs`, `system-twins.mjs`, `industry.mjs`, `workflow-workbench.mjs`, `rehearsal.mjs`, `studio.mjs`, `ontology-graph.mjs`, `sample-data.mjs`, `decision-sample.mjs`) through `importVersioned(spec)`, registers `./sw.mjs` with `{ updateViaCache: 'none' }`, calls `reg.update()` on registration and `visibilitychange`, and reloads already-controlled open tabs once (guarded via `sessionStorage`) when `SW_ACTIVE` reports a newer `CACHE_NAME`.
- **Direct static URL access with Entra data authentication preserved (`rayfin/rayfin.yml`, `scripts/stage-connected.ps1`, `scripts/stage-lakes.ps1`)**:
  - Updated `services.staticHosting.assetAccess` from `protected` (`anonymousAccess: false`, which caused `*.webapp.fabricapps.net` to reject direct browser visits with `HTTP 401 Sign in required` before `index.html` loaded) to `public` (`anonymousAccess: true`), while keeping `services.auth.enabled: true`, `services.auth.fabric.enabled: true`, and all Direct Lake, SQL Analytics, Data Agent MCP, and Functions connectors strictly Entra-authenticated behind the in-app `D45` `Sign in to Fabric` flow.
- **Regression proof (`investigate` workflow)**:
  - `tests/d94-cache-bust-direct-access.test.mjs`: confirmed `0/4` failing before code changes (`EXIT:1`), then `4/4` passing (`EXIT:0`) alongside `tests/d91-fast-load-cache.test.mjs` (`4/4`), `tests/d93-visual-archetypes.test.mjs` (`14/14`), and `tests/package.test.mjs` (`3/3`).

## D93 | `v1.10.0` four distinct visual archetypes beyond hue (`executive`, `commercial`, `institutional`, `technical`) | 2026-12-30

**2026-12-30 · branch `feat/d93-v1-10-0-visual-archetypes` · local gates verified (`check.ps1` `0`, `d93-visual-archetypes.test.mjs` `14/14` `0`, `depth-view.browser.mjs` `4/4` `0`, `visual-gate.mjs` `451` routes `0` findings, live Edge `1366x768` light & `1920x1080` dark + greyscale DOM/geometry verification `0`, `14/14` showcase PNGs refreshed) · local `+01:00`**

Per owner authorization ([D93](DECISIONS.md)), `v1.10.0` introduces four structural visual archetypes across `Home` and all `22` experiences (`01`..`22`) so boxes, buttons, tabs, KPIs, and tables differ by typography, geometry, framing, and control chrome rather than colour hue alone, while keeping technical experiences completely unchanged:
- **Archetype contract & routing (`src/catalogue.mjs`, `src/app.mjs`)**:
  - Exported frozen `ARCHETYPE_BY_ID` (`executive`: `01, 02, 06, 19`; `commercial`: `12, 21`; `institutional`: `10, 11, 13`; `technical`: `03, 04, 05, 07, 08, 09, 14, 15, 16, 17, 18, 20, 22`) and `archetypeFor(id)` (throws on unknown IDs).
  - Wired `main.dataset.archetype = archetypeFor(entry.id)` across `Explore`, `Board`, `Report`, `Detail`, and `Guide` (cleared on `Home` / non-experience routes) and `data-archetype` on `Home` `<article>` cards (`4` executive, `2` commercial, `3` institutional, `13` technical).
- **Four structural visual systems (`src/tokens.css`, `src/gallery.css`, `src/industry.css`, `src/sw.mjs`)**:
  - `executive` (Editorial Boardroom Folio): `--serif` (`Georgia, "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif`) headings and KPI figures, `2px` sharp geometry (`--card: 2px; --ctl-radius: 2px; --tight: 2px`), `3px solid var(--ink)` paper-folio top rules, unboxed vertical-hairline KPI columns (`3px solid var(--comparison)` top rule on `.is-alert`), flush underline tabs (`inset 0 -3px 0 var(--ink)`), tailored `2px` `--ink`-on-`--surface` primary buttons and `1px solid var(--border-strong)` rectangular `.chip` controls, and uppercase `2px solid var(--ink)` accounting table headers.
  - `commercial` (Commercial & Retail Studio): `16px` bento geometry (`--card: 16px; --ctl-radius: var(--pill); --tight: 8px`), tonal `12px` KPI tiles, recessed capsule pill tab tracks (`.tw-dash-tabs`, `.wf-stage-tabs`, `.ip-pbi-tabs`) with floating `--surface`/`--action` active pills, `999px` capsule controls, and airy ledger rows.
  - `institutional` (Civic, Clinical & Sustainment Dossier): `4px` register geometry (`--card: 4px; --ctl-radius: 4px; --tight: 2px`), `inset 4px 0 0 var(--action)` (and `--comparison` on alerts) left-spine callouts, `var(--mono)` ID/provenance badges, top-rounded folder-index tabs (`border-radius: 4px 4px 0 0` over `2px solid var(--border-strong)` across `Explore` and `Report`), `4px` register `.chip` controls, and ruled inline cell borders.
  - `technical` (`13` experiences, including analytical dashboards `07` and `15`): zero `[data-archetype="technical"]` rules anywhere in CSS; renders identically to `v1.9.1`.
  - Bumped `src/sw.mjs` `CACHE_NAME` to `fabric-demos-static-v1.10.0`.
- **Local verification gates**:
  - `powershell.exe -NoProfile -File .\scripts\check.ps1`: `CHECK_EXIT:0` across all Node `.mjs` syntax checks and all `tests/*.test.mjs` suites (including `tests/d93-visual-archetypes.test.mjs` `14/14`).
  - `.\.vscode\gallery-tools\node_modules\node-win-arm64\bin\node.exe --test .\tests\depth-view.browser.mjs`: `4/4` real-browser depth tests passing (`exit 0`).
  - `.\.vscode\gallery-tools\node_modules\node-win-arm64\bin\node.exe .\scripts\visual-gate.mjs --refresh-docs-screenshots`: `exit 0` across **`451` checked routes** (`runtimeErrors: []`, `networkFailures: []`, `findings: []`), refreshing `docs/screenshots/*.png`.
  - Live headless Edge CDP runtime & greyscale QA across `1366x768` light and `1920x1080` dark: verified `Home` `#cards` top `250 px <= 260 px`, card archetype counts `{ executive: 4, commercial: 2, institutional: 3, technical: 13 }`, runtime `main[data-archetype]` transitions (`null -> executive -> commercial -> institutional -> technical -> null`), Georgia serif cover `h1`, distinct `.chip` radii (`2px` executive, `999px` commercial, `4px` institutional, `999px` technical), and `filter: grayscale(1)` structural distinguishability (`exit 0`).

## D91-D92 | `v1.9.0` fast-load asset caching & bundling (`D91`) and 11 Strada-style UI dashboards vs 11 real-world 3D spatial twins (`D92`) | 2026-12-30

**2026-12-30 · branch `feat/d91-v1-8-1-asset-cache-fast-load` · local gates verified (`check.ps1` `0`, Python `469` `0`, `depth-view.browser.mjs` `4/4` `0`, `visual-gate.mjs` `451` routes `0` findings, `14/14` showcase PNGs refreshed) · local `+01:00`**

Per owner authorization ([D91](DECISIONS.md) and [D92](DECISIONS.md)), `v1.9.0` delivers fast-load caching/bundling and Strada-style multi-section UI reporting dashboards for all `11` analytical experiences while preserving true-3D spatial twins for all `11` physical experiences:
- **`D91` Fast-Load Asset Caching, Bundling & Connected SPA Routing**:
  - Added same-origin Service Worker `src/sw.mjs` (`fabric-demos-static-v1.9.0`) serving `.mjs`, `.css`, `.webp`, and `.svg` `cache-first` with bounded-concurrency (`4`) idle pre-warming, keeping HTML and `launch.mjs`/`bindings.mjs`/`NOTICE.txt`/`sw.mjs` `network-first` (`.json` files pass through uncached), evicting prior `fabric-demos-static-*` caches on activate, and strictly bypassing cross-origin, `/BaaSService/`, and Entra auth requests.
  - Added `assetCacheHeaders` + `ifNoneMatchHit` (`Cache-Control: public, max-age=3600, must-revalidate` on static assets, `no-cache` on HTML/runtime config, strong SHA-1 `ETag`, and `HTTP 304 Not Modified`) plus `worker-src 'self'; connect-src 'self'` CSP in `scripts/assets.mjs` and `scripts/preview.mjs`.
  - Upgraded `scripts/package.mjs` (`bundleSite` on `--bundle` and `--finance`, keeping bare `package.mjs` unbundled for local source inspection) to bundle the `5` stylesheets into minified `app.bundle.css`, code-split `app.mjs` into `app.bundle.mjs` + route entry bundles + shared `chunk-*.mjs` while keeping `launch.mjs` and `bindings.mjs` external, rewrite `sw.mjs` `PRECACHE_URLS`, and prune all redundant unbundled `.css`/`.mjs` source modules from `site/`.
  - Added `<link rel="modulepreload" href="./launch.mjs">`, explicit `width="1024" height="302" decoding="async"` cover dimensions (`fetchpriority="high"` on `01`-`06`, `loading="lazy" fetchpriority="low"` on `07`-`22`), parallel `Promise.all` route module + data loading, and warm in-app `#/<slug>/explore` routing on connected gallery cards (`[data-open-standalone]` retained in `#connection-state`).
- **`D92` 11 Strada-Style Multi-Section UI Dashboards + 11 Real-World 3D Spatial Twins**:
  - Exported `DASHBOARD_IDS` (`01, 02, 06, 07, 10, 11, 12, 13, 15, 19, 21`) and `SPATIAL_3D_IDS` (`03, 04, 05, 08, 09, 14, 16, 17, 18, 20, 22`) in `src/catalogue.mjs` and `src/system-twins.mjs`; updated `Home` modality badges (`Dashboard` vs `3D view`) and `.os-telemetry-bar` (`11 Executive Dashboards · 11 3D Spatial Twins · 7 Live Streams · 14 Linked Entity Maps · 2 Governed Rehearsals`).
  - Implemented `surfaceMode: 'dashboard'` (`div.tw-dash-surface[data-tw-dashboard="true"]`) and reusable zero-inline-style 2D SVG/table helpers (`createDashSvg`, `renderDashBridgeSvg`, `renderDashBarsSvg`, `renderDashColumnsSvg`, `renderDashTable`) in `src/twin-stage.mjs` + `src/gallery.css`, with keyboard-accessible `role="tablist"` section tabs (`>= 44x44 px`), diagonal hatch patterns (`#tw-dash-hatch-*`) for `Unknown` and `< 5` k-anonymity cells, tabular-nums practitioner ledgers synchronized with `.tw-side`, `.tw-companion`, and Stage 3 rehearsal, `--svg-font-floor` mobile legibility + `.tw-dash-visual-wrap` horizontal scroll at `390x844`, and zero 3D orbit/shader/camera chrome.
  - Removed inline `.style.*` assignments from `mountBriefing` (`src/briefing.mjs`) and converted all `11` analytical experiences across `src/twins-enterprise.mjs` (`01, 02, 06, 12`), `src/twins-operations.mjs` (`07, 10, 11, 13`), `src/twins-industrial.mjs` (`15`), `src/twins-v12.mjs` (`19`), and `src/twins-v15.mjs` (`21`) while preserving all `11` physical 3D twins intact.
- **Local verification gates**:
  - `powershell.exe -NoProfile -File .\scripts\check.ps1`: `CHECK_EXIT:0` across all Node `.mjs` syntax checks and all `tests/*.test.mjs` suites (including `tests/d91-fast-load-cache.test.mjs` `4/4` and `tests/d92-ui-dashboards.test.mjs` `5/5`).
  - `python -m unittest discover -s .\tests -p "*.py" -q`: `Ran 469 tests`, `OK (skipped=1)`, `PY_EXIT:0`.
  - `.\.vscode\gallery-tools\node_modules\node-win-arm64\bin\node.exe .\tests\depth-view.browser.mjs`: `4/4` real-browser depth tests passing (`DEPTH_EXIT:0`).
  - `.\.vscode\gallery-tools\node_modules\node-win-arm64\bin\node.exe .\scripts\visual-gate.mjs --refresh-docs-screenshots`: `VISUAL_EXIT:0` across **`451` checked routes** (`runtimeErrors: []`, `networkFailures: []`, `findings: []`), refreshing all `14/14` `docs/screenshots/*.png`.

## D90 | Hosted 23-WebApp `v1.8.0` static redeployment (`D89a`-`D89d`), immediate `F64` suspension, private/public `v1.8.0` release, and cache cleanup | 2026-12-30

**2026-12-30 · branch `release/d90-v1-8-0-cloud-rollout` · Fabric `F64` capacity resumed (`F64 Paused -> F64 Active`) -> `23/23` WebApp static redeploy (`11/11` `rayfin up status`, `23/23 HTTP 401`) -> immediately suspended (`F64 Paused`, `460.2s` active window) · local `+01:00`**

Per owner authorization ([D90](DECISIONS.md), `rolloutScope=cloud_d90_and_tag`, `cleanupScope=clean_caches_keep_bindings`, `approveDelegation=true`), `D90` completes the hosted Microsoft Fabric rollout of `v1.8.0` (`D89a`-`D89d`), tags `v1.8.0` across private and sanitized public remotes, and cleans regenerable local caches:
- **Offline connected bundle staging (`23` apps while `F64 Paused`)**: built `node .\scripts\package.mjs --finance --lakes` and staged `site/*` (`data-finance="on" data-lakes="on"`, `briefing.mjs`, `NOTICE.txt`, offline fixture modules omitted) across `deploy-gallery` and `deploy-01`..`22` with SHA-256 verification against `src/` while preserving site-bound `launch.mjs`, `bindings.mjs`, `rayfin/.deployments.json`, `rayfin/.env`, and `rayfin/rayfin.yml` (`ALL_23_CONNECTED_SITES_VERIFIED_CLEAN_V180`). Zero Lakehouse Delta, Direct Lake, PBIR, Ontology, or Data Agent mutations were required because `v1.8.0` modified zero `fabric/` generators or schemas since `v1.7.1`.
- **Bounded `F64` 23-WebApp `v1.8.0` static redeployment & immediate suspension**:
  - Resumed Fabric `F64` capacity via `scripts/batch_capacity.py resume --yes` (`F64 Paused -> F64 Active`) inside a `try/finally` capacity-suspend guard.
  - Deployed all `23` Entra-protected Fabric WebApp surfaces (`deploy-gallery` + `deploy-01`..`22`) via `@microsoft/rayfin-cli` `2.1.0` `up staticapp deploy --skip-build --json` (`DEPLOY_SUMMARY: ok=23/23 min_s=28.0 max_s=105.9`; zero connector, identity, or permission changes).
  - Verified `rayfin up status --json` across `11` representative surfaces (`deploy-gallery, deploy-01, 04, 05, 08, 09, 13, 16, 18, 20, 22`: `UP_STATUS_SUMMARY: 11/11 deployed_and_reachable`) and `23/23 HTTP 401` unauthenticated Entra ID gates (`NoRedirect`, `HTTP_401_GATES_23_OK:23 HTTP_401_GATES_23_BAD:0`).
  - Immediately suspended Fabric `F64` capacity via `scripts/batch_capacity.py suspend --yes` (`F64 Active -> F64 Paused`) and confirmed `CAPACITY_FINAL_STATUS: F64 Paused` (`CAPACITY_ACTIVE_WINDOW_S:460.2`).
- **Local & sanitized public verification gates**:
  - `powershell.exe -NoProfile -File .\scripts\check.ps1`: `CHECK_EXIT:0` across all `55` suites (`1,586/1,586` Node tests passing).
  - `node .\scripts\check-sanitized.mjs` (in `.worktrees/public-candidate`): `0` findings across all `819` tracked files.

## D89 | `v1.8.0` practitioner polish, side-by-side Stage 1 desks, unified Stage 3 counterfactual rehearsal, business-first `Board`, and showcase refresh | 2026-12-29

**2026-12-29 · branch `feat/d89-v1-8-0-practitioner-polish` · Fabric capacity kept `F64 Paused` (`0` cloud calls; hosted WebApp static redeployment deferred) · local `+01:00`**

Per owner authorization ([D89](DECISIONS.md), `waveScope=all_d89a_to_d89d`, `stage3Handling=retire_from_stage3`, `gitWorkflow=sync_push_both_no_tag`, `approveDelegation=true`), `D89a`-`D89d` deliver the `v1.8.0` practitioner polish and cohesive surface upgrade across `Home` and all `22` experiences (`01`..`22`):
- **`D89a` Domain Metadata & Cross-Stage Truth**: reclassified `13 Civic Notice & Evidence Audit` to `Public sector` (`missionLenses` and industry counts updated) and aligned single-truth periods, commercial units, and entity IDs across Stages 1-4, `Board`, `Report`, `Detail`, and `Guide` (`01` `2026-11` `EUR 4.82M` / `EUR 4.61M` / `-EUR 206k`, `02` `1 · 2 · 3 · 4` stage rail + `2026-12` `Department 01..06`, `04` `10:00-11:00` `5/6` lines with Line 03 silent, `06` Cocoa `EUR 114,000` vs 3-book `EUR 218,500`, `08` `EV-1xx`, `09` `G03`/`F03`, `15` `28` missing units, `17` `LOT-B204` `8.4 °C` / `LOT-B205` `8.9 °C`, `21` `STR-01..04`, `22` `POD-DE01` `134.4 kgCO2/h` vs `POD-DE02` `141.2 kgCO2/h` spillover).
- **`D89b` True Side-by-Side Stage 1, De-clutter & `22/22` Executive Headlines**: added `[data-tw-exec-summary="true"]` 3-KPI business headlines across all `22/22` experiences; rendered `.tw-companion` (`[data-tw-companion="true"]`) beside the 3D viewport inside `[data-tw-split="companion"]` (`minmax(0, 1.35fr) minmax(360px, 1fr)`) at `@media (width >= 1280px)` and stacked single-column below `1280 px` with `< 640 px` `order: -1` stage-first flow; tucked camera, pin, and replay secondaries into closed `<details data-tw-compare-camera="true">` (`Compare & camera`) and closed `.pl-onto-drawer` on `04` (`primaryControls <= 32` across `22/22`); placed pinned A-vs-B comparison slots inside the right operator column so pinning does not shift the 3D viewport.
- **`D89c` Unified Stage 3 Rehearsal & Single-Bar Navigation**: retired `mountStudio` (`Synthetic · scenario V1`) from `Explore` Stage 3 while retaining `src/studio.mjs` exports for unit tests and `mountRehearsal` on `14`/`15`; added `section.wf-rehearse-desk[data-wf-rehearse-desk="true"]` synced bidirectionally with Stage 1's stress lever, live baseline-vs-rehearsed delta readout, `Reset to baseline`, and Stage 1/2/4 `[data-wf-live-state="true"]` status banners; removed duplicate `.exp-step-home` (`1` text-labelled `#home-link` per page), added `01 Start →` wrap link on `22`, removed duplicate `.gd-surfaces` on `Guide`, and collapsed `Home` filters + telemetry summary into default-closed `<details class="home-filter-drawer">` (`Filter (n)`, `#cards` top `<= 260 px` at `1366x768`).
- **`D89d` Executive `Board` KPIs, Plain Practitioner Copy & Showcase Refresh**: replaced PBIR/Direct Lake plumbing on `mountBoard` with 4 domain KPI cards (`Plan / target`, `Actual / current`, `Variance / risk`, `Governance / readiness`) and moved the 3-page Power BI template note to `p.ip-board-export-note[data-board-export-note="true"]`; replaced infrastructure jargon across `Home` cards (`modalityBadges`), Stage 2 chart kickers, Stage 4 rehearsal banner (`Decision staging (rehearsal only - no live system writes)`), `.wf-tech-drawer` (`For IT & Data Architects (Lineage, SQL/DAX & AI Agent)`), and `Guide` (`Operator Quick-Start` above default-closed `<details data-gd-arch-drawer="true">`); refreshed all `14` `docs/screenshots/*.png` showcase captures.

- **Local verification gates**:
  - `powershell.exe -NoProfile -File .\scripts\check.ps1`: `CHECK_EXIT:0` across all `55` suites (`1,586/1,586` Node unit/contract tests passing, including `tests/d89-v18-practitioner-polish.test.mjs` `309/309`).
  - `python -m unittest discover -s .\tests -p "*.py"`: `Ran 469 tests`, `OK (skipped=1)`, `EXIT_CODE:0`.
  - `.\.vscode\gallery-tools\node_modules\node-win-arm64\bin\node.exe .\tests\depth-view.browser.mjs`: `4/4` real-browser depth tests passing (`0` failures).
  - `.\.vscode\gallery-tools\node_modules\node-win-arm64\bin\node.exe .\scripts\visual-gate.mjs --refresh-docs-screenshots`: `VISUAL_EXIT:0` across **`451` checked routes** (`runtimeErrors: []`, `networkFailures: []`, `findings: []`), including Pass 10 live browser QA across `1366x768` light and `1920x1080` dark (`Home` closed filter drawer & `#cards.top <= 260 px`, `22/22` `Explore` `companionSideBySide === true`, `execVisible === true`, `primaryControls <= 32` & `studioMounted === false`, Stage 3 -> Stage 4 live-banner propagation & baseline reset on `01/04/22`, `Board` 4 KPI cards & export note on `01/04/22`, and `Guide` closed arch drawer on `01/22`), plus refreshed `14/14` `docs/screenshots/*.png`.

## D88 | `v1.7.1` sanitized public repository sync (`D86b` + `scripts/az_auth.py`), tag, and private/public push | 2026-12-29

**2026-12-29 · branch `release/d88-v1-7-1-public-sync` · `F64` kept `F64 Paused` (`0` cloud calls) · local `+01:00`**

Per owner authorization ([D88](DECISIONS.md)), `D88` syncs the completed `D86b` hosted rollout evidence and Windows WAM MSAL deduplication guard (`scripts/az_auth.py`, `tests/az_auth.py`, `scripts/batch_capacity.py`, `scripts/lake_demo.py`) into `.worktrees/public-candidate` (`vespassassina/FabricAppsDemos`), tags `v1.7.1`, and pushes `main` + `v1.7.1` to both private and sanitized public remotes while keeping `F64` strictly `F64 Paused`:
- **Sanitized code & test parity**: aligned `tests/az_auth.py` synthetic UUID fixtures with `scripts/check-sanitized.mjs`, synced `scripts/az_auth.py`, `tests/az_auth.py`, `scripts/batch_capacity.py`, `scripts/lake_demo.py`, and sanitized `docs/*.md` into `.worktrees/public-candidate`, and verified `node .\scripts\check-sanitized.mjs` (`0` findings).
- **Local verification gates**: `python -B -m unittest tests/az_auth.py` (`4/4` `OK`) and `powershell.exe -NoProfile -File .\scripts\check.ps1` (`CHECK_EXIT:0`, `1,277/1,277` Node tests) across both repositories, plus read-only `scripts/batch_capacity.py status` (`F64 Paused`, exit `0`).

## D86b | Hosted `F64` `v1.7.0` Lakehouse refresh (`06, 11, 12, 13`), 23-app static redeployment, and immediate `F64` suspension | 2026-12-29

**2026-12-29 · branch `release/d86b-v1-7-0-cloud-rollout` · workspace `FabricAppDemos` ((workspace ID withheld)) · `F64` resumed -> `06/11/12/13` Spark Delta overwrite & Direct Lake framing + `22/22` `depth-verify` + `23`-WebApp static redeploy (`11/11` `rayfin up status`, `23/23 HTTP 401`) -> immediately suspended (`F64 Paused`) · local `+01:00`**

Per owner authorization ([D87](DECISIONS.md), `nextScope=d86b_cloud_rollout`, `gitWorkflow=commit_merge_local_only`, `approveDelegation=true`), `D86b` completes the hosted Microsoft Fabric rollout of `v1.7.0` (`D85`) on `F64`, updates the `4` commercial-scale Lakehouses and Direct Lake semantic models (`06, 11, 12, 13`), static-redeploys all `23` Entra-protected `Fabric WebApps` surfaces (`fabric-app-demos-gallery` + `fabric-demo-01`..`22`), and immediately suspends `F64` back to `F64 Paused`:
- **Offline connected bundle staging (`23` apps while `F64` `F64 Paused`)**: built `node .\scripts\package.mjs --finance --lakes`, staged `site/*` (`data-finance="on" data-lakes="on"`, `briefing.mjs`, `NOTICE.txt`, offline fixture modules omitted) across `deploy-gallery` and `deploy-01`..`22` while preserving bound `site/launch.mjs`, `site/bindings.mjs`, `rayfin/.deployments.json`, `rayfin/.env`, and `rayfin/rayfin.yml` bit-for-bit (`ALL_23_CONNECTED_SITES_VERIFIED_CLEAN`), and ran offline generator/notebook validation (`OFFLINE_VALIDATION_PASSED nb_bytes=36024 sites=23`).
- **Spark Delta overwrite & exact readback (`06, 11, 12, 13`)**: resumed `F64` (`F64 Paused -> F64 Active`), provisioned PySpark notebook `Gallery_D86b_Refresh_V17` ((identifier withheld)), and executed job (identifier withheld) (`SPARK_COMPLETED`, `293s`), overwriting and read-back asserting exact schema, row counts, null counts, numeric sums, and row contents across `F06_Facts.dbo.purchases` (`3` rows), `F11_Facts.dbo.supplies` (`12` rows) + `10` `dbo.depth_v1_*` tables (`19,089` rows), `F12_Facts.dbo.sales` (`18` rows), and `F13_Facts` `9` `dbo.depth_v1_*` tables (`428` rows).
- **Direct Lake transactional framing & live DAX verification (`22/22` models)**:
  - Completed transactional full refreshes (`commitMode="transactional"`, `retryCount=0`) on `06` ((identifier withheld)), `11` ((identifier withheld)), `12` ((identifier withheld)), and `13` ((identifier withheld)).
  - Verified live primary `executeQueries` readbacks matching `src/sample-data.mjs` row-for-row: `06` (`3` rows, `Closing EUR` `[All]=218500.0`, `[First]=114000.0`), `11` (`12` rows, `Net Units` `[All]=1800`, `[First]=600`), and `12` (`18` rows, `Contribution EUR` `[All]=None` per `HASONEVALUE` guard, `[First]=22000.0`).
  - Ran `scripts/lake_demo.py depth-verify` across all `22/22` Direct Lake models (`01`..`22`, including `11 depth verified 266 rows` and `13 depth verified 34 rows`; `DEPTH_VERIFY_22_COMPLETED`, exit `0`).
- **23-WebApp `v1.7.0` static redeployment, auth gates & immediate `F64` suspension**:
  - Deployed all `23` static web apps (`deploy-gallery` + `deploy-01`..`22`) via `@microsoft/rayfin-cli` `2.1.0` `up staticapp deploy --skip-build --json` (`ALL_23_DEPLOYED`, `18.5s`-`85.7s` per app; zero connector, identity, or permission changes).
  - Verified `rayfin up status --json` (`STATUS_11_OK`, exit `0`) across `11` surfaces (`deploy-gallery, deploy-01, 04, 06, 11, 12, 13, 15, 16, 19, 22`) and `23/23 HTTP 401` unauthenticated Entra ID gates (`NoRedirect`, `ENTRA_401_GATE_VERIFIED count=23/23`).
  - Immediately suspended `F64` via `scripts/batch_capacity.py suspend --yes` (`F64 Active -> F64 Paused`) and confirmed `FINAL CAPACITY STATUS: F64 Paused`. Added `scripts/az_auth.py` + `tests/az_auth.py` (`4/4` `OK`) so `scripts/batch_capacity.py` and `scripts/lake_demo.py` handle Windows WAM duplicate broker entries (`Azure/azure-cli#20168`) deterministically without touching `~/.azure`, removed completed `docs/HANDOFF.md`, and ran `powershell.exe -NoProfile -File .\scripts\check.ps1` (`exit 0`).

## D86a | `v1.7.0` showcase refresh, sanitized public repository sync, private/public `v1.7.0` release, and paused `F64` rollout (`D86b`) | 2026-12-29

**2026-12-29 · branch `release/d86-v1-7-0-rollout` · `F64` kept `F64 Paused` (`0` cloud calls; `D86b` hosted `F64` rollout paused per owner instruction and recorded in local `docs/HANDOFF.md`) · local `+01:00`**

Per owner authorization ([D86](DECISIONS.md)), `D86a` refreshes all `14` `docs/screenshots/*.png` showcase captures for `v1.7.0` (`D85`), updates `README.md` (`13 Civic Notice & Evidence Audit`) and `docs/ROADMAP.md`, syncs the sanitized `v1.7.0` (`D85` + `D86a`) changes into `.worktrees/public-candidate` (`vespassassina/FabricAppsDemos`), tags `v1.7.0` across private and public repositories, and frees non-essential disk caches while preserving all local `.vscode/gallery-v1` deployment registries and keeping `F64` untouched in `F64 Paused`:
- **Showcase screenshots refreshed (`14` PNGs)**: captured deterministically in `light` theme via headless Microsoft Edge CDP against `scripts/preview.mjs` (`00-home-gallery.png` at `1440x920`, `01-executive-board.png` at `1480x960`, `01/04/07` `Report` at `1480x920`, `03` `Explore` at `1480x1040`, and `05/09/16/17/19/20/21/22` `Explore` at `1480x1080`; all `14` verified `115 KB`..`617 KB` with rendered content assertions).
- **Local & public sanitization gates**: `powershell.exe -NoProfile -File .\scripts\check.ps1` (`CHECK_EXIT:0`, `1,277/1,277` Node tests) on private repo and `.worktrees/public-candidate`, plus `node .\scripts\check-sanitized.mjs` (`0` findings) on `.worktrees/public-candidate`.
- **Hosted capacity boundary (`D86b` Paused)**: `scripts/batch_capacity.py status` verified `F64 Paused` (`0` resume/deploy calls executed); resume checklist saved to git-ignored `docs/HANDOFF.md`.

## D85 | `v1.7.0` customer clarity, single-truth domain alignment, streamlined 1-rail navigation, live cross-stage reactivity, and plain practitioner copy | 2026-12-29

**2026-12-29 · branch `feat/d85-v1-7-customer-clarity` · `F64` kept `F64 Paused` (`0` cloud calls; `depth_11.py` & `depth_13.py` Lakehouse refresh deferred until next authorized capacity window) · local `+01:00`**

Per owner authorization ([D85](DECISIONS.md)), `v1.7.0` executes the 4-wave Customer Clarity & Single-Truth Amend Plan across all `22` experiences (`01`..`22`):
- **`D85a` Single-Truth Domain & Realistic Scale**: unified primary entity IDs across `01`..`22` between 3D spatial stages, Stage 2 dossiers, Stage 3 scenario levers, and Stage 4 decision queues; scaled `06` corridor exposure (`€214.0k`), `11` warehouse exception backlog (`2,850` / `1,420` / `980` picks in both `sample-data.mjs` / `decision-sample.mjs` and `fabric/generators/depth_11.py`), `12` carrier volume (`8,000`..`18,000` orders), and `13` civic registry (`Civic Notice & Evidence Audit`, `12,480` items / `42` overdue / `09:30` statutory cut-off in `sample-data.mjs`, `decision-sample.mjs`, `catalogue.mjs`, `shell.mjs`, `twins-operations.mjs`, and `fabric/generators/depth_13.py`); reconciled `17` `24.0 h / 25.0 h` TOR (`−1.0 h`) and removed residual `Nordic` naming in `22`.
- **`D85b` Streamlined 1-Rail Navigation & Progressive Disclosure**: co-located `.tw-companion` inside Stage 1 (`1. Spatial Twin`), collapsed Ontology Graph (`ogSection`) and Grounded Agent & MCP Playground (`pgHost`) into `<details class="wf-tech-drawer" data-wf-tech-drawer="true">` (`Architecture, Ontology & Agent Grounding`), replaced `03`'s 5-tab `[data-rca-step-tab]` switcher with linear `<details class="rca-stage-card rca-details">` cards, and compacted `14`/`15`'s 5-pill `ol.rh-stepper` into `<div class="rh-stepper rh-progress-compact" data-rh-progress="compact" role="status">`.
- **`D85c` Live Cross-Stage Reactivity & Scoped Decisions**: wired Stage 3 `studio:change` / `rehearsal:change` events into live `[data-wf-live-state="true"]` rehearsal summaries inside Stage 2 (`2. Evidence & Analysis`) and Stage 4 (`4. Decision Queue`), filtered Stage 4 `[data-wf-decide-preset="true"]` presets by selected entity (`preset.entities`), and wrote `14`/`15` rehearsal step-5 reviews directly into `fad.wfQueue.v16.<id>`.
- **`D85d` Plain Practitioner Copy & Executive Polish**: replaced CAD/telemetry jargon (`3D Spatial View`, `Privacy gate (< 5)`, `PRIVACY VAULT`, `Eventhouse live stream`) and added `[data-tw-exec-summary="true"]` executive KPI summary banners to `01, 02, 12, 13`.

- **Local verification gates**:
  - `powershell.exe -NoProfile -File .\scripts\check.ps1`: `CHECK_EXIT:0` (`1,277/1,277` Node unit/contract tests passing, including `tests/d85-v17-customer-clarity.test.mjs` `4/4`).
  - `python -m unittest discover -s tests -p "*.py"`: `Ran 465 tests in 345.041s`, `OK (skipped=1)`, `PY_EXIT:0`.
  - `.\.vscode\gallery-tools\node_modules\node-win-arm64\bin\node.exe .\scripts\visual-gate.mjs`: `VG_EXIT:0` across `395` checked routes (`runtimeErrors: []`, `networkFailures: []`, `findings: []` across `1440x900` dark, `1366x768` light/dark, and `390x844` mobile light, expanding `details[data-wf-tech-drawer="true"]` during `D75-ontology` checks).
  - Interactive headless Microsoft Edge CDP QA (`20/20` real-browser checks across `01, 03, 12, 13, 14` at `1440x900` & `390x844` in light & dark themes): verified Stage 1 `.tw-companion` co-location, default-closed `<details data-wf-tech-drawer="true">` (`display: none` body), entity-scoped Stage 4 `[data-wf-decide-preset="true"]` filtering, Stage 3 -> Stage 2/4 `[data-wf-live-state="true"]` banner updates, `03` linear `details.rca-details` without `[data-rca-step-tab]`, `13` `Civic Notice & Evidence Audit` + `09:30` statutory headline, and `14` compact progress indicator + `fad.wfQueue.v16.14` queue write-through.
  - Independent `reviewer` (`claude-sonnet-5.5`): verdict `CLOSE with follow-ups` (all non-blocking: stage `tests/d85-v17-customer-clarity.test.mjs` before local merge; hosted `F64` Lakehouse re-seed deferred while `F64 Paused`), reran `60/60` Node tests (`0` failures) and `155/155` Python generator tests (`OK`, `skipped=1`), verified `0` inline styles / `innerHTML` / `fetch` / em dashes / new dependencies, and ticked `D85a`..`D85d` `[x] Closed` in `docs/PLAN.md`.

## D84 | Hosted 23-app `v1.6.0` static redeployment (`D83`), showcase refresh, F64 suspension, and private/public release | 2026-12-29

**2026-12-29 08:51 +01:00 · branch `release/d84-v1-6-0-rollout` · worktree `d84` · workspace `FabricAppDemos` ((workspace ID withheld)) · F64 resumed -> 23-WebApp static redeploy & verification (`23/23 HTTP 401`, `11/11` `rayfin up status`) -> immediately suspended (`F64 Paused`) · local `+01:00`**

Per owner authorization ([D84](DECISIONS.md)), this release refreshes all `14` `docs/screenshots/*.png` showcase captures, deploys `v1.6.0` (`D83a`-`D83d`: 4-stage Guided Operator Workbench, upright 360-degree 3D stream twin plaques on `04/08/09`, 5 analytical SVG archetypes, 3-tab operational evidence dossiers, and tab-scoped decision queues across `01`..`22`) across all `23` protected `.webapp.fabricapps.net` surfaces (`fabric-app-demos-gallery` + `fabric-demo-01`..`22`), immediately suspends F64 back to `F64 Paused`, and syncs `.worktrees/public-candidate` ahead of `v1.6.0` tagging and push.

- **Showcase screenshots refreshed (`14` PNGs)**: captured deterministically via headless Microsoft Edge CDP against `scripts/preview.mjs` (`00-home-gallery.png` at `1440x920`, `01-executive-board.png` at `1480x960`, `01/04/07` `Report` at `1480x920`, `03` `Explore` at `1480x1040`, and `05/09/16/17/19/20/21/22` `Explore` at `1480x1080`).
- **Offline bundle staging (`23` apps while F64 `Paused`)**: built `--finance --lakes` bundle from `d84` (`workflow-workbench.mjs`, `workflow-dossiers-a..d.mjs`, `briefing.mjs`), updated `site/*` across `deploy-gallery` and `deploy-01`..`22` while preserving bound `launch.mjs` and `bindings.mjs`, and verified every shipped relative `.mjs` import resolves (`ALL_23_SITES_STAGED_AND_VERIFIED`).
- **Hosted `v1.6.0` static redeployment & immediate suspension (`2026-12-29T07:51:24Z`)**:
  - Resumed F64 (`F64 Paused -> F64 Active`), hydrated `rayfin/.deployments.json` + `rayfin/.env` across all `23` `AppBackend` items (`fabric-app-demos-gallery` (identifier withheld) + `fabric-demo-01`..`22`), and ran `@microsoft/rayfin-cli` `2.1.0` `up staticapp deploy --skip-build --json` across all `23` apps (`23/23` succeeded in `19.7s`-`68.0s` per app; zero data, model, connector or permission changes).
  - Verified `rayfin up status --json` (`deployed=true`, `staticHosting="ok"`) across `11` representative surfaces (`gallery, 01, 03, 04, 08, 09, 12, 16, 20, 21, 22`) and `23/23 HTTP 401` unauthenticated Entra ID gates (`redirect: 'manual'`, `HTTP_401_GATES_23_BAD: 0`).
  - Immediately suspended F64 via `scripts/batch_capacity.py suspend --yes` and confirmed `scripts/batch_capacity.py status` = `F64 Paused`.
- **Documentation hygiene**: aligned `D83b`'s `12` description in `docs/PLAN.md` with the shipped `12 Omnichannel Fulfillment` gross-to-contribution walk and carrier/returns manifests.

## D83 | `v1.6.0` clarity, 4-stage guided operator workflows, true-3D `22/22` parity, analytical SVG visuals, 3-tab operational dossiers, and session decision queues | 2026-12-28

**2026-12-28 · branch `feat/d83-v1-6-clarity-twins` · worktree `d83` -> merged into `main` (`7d6bcdb`) · F64 kept `Paused` (`0` cloud calls) · local `+01:00`**

Verdict: `CLOSE with follow-ups` (all `3` follow-ups resolved prior to merge: `sanitizeQueueItem` schema/size bounds in `readQueue`, ISO 8601 `Europe/Berlin` offset formatting in `cetTimestamp()`, and explicit `sessionStorage` scope documentation in `docs/SPEC.md`).

- `powershell.exe -NoProfile -File .\scripts\check.ps1`: exit `0` across all Node unit/contract suites (including `tests/d83-v16-workflows.test.mjs` `4/4` and `tests/package.test.mjs` `3/3`) and Python `unittest` suites.
- `node .\scripts\visual-gate.mjs`: `GATE_EXIT:0` across all `395` routes (`0` runtime errors, `0` network failures, `0` CSP/overflow/legibility/label-overlap findings across `1440x900` dark, `1366x768` light/dark, and `390x844` mobile light).
- Interactive headless Edge QA (`36/36` flows across `01, 02, 03, 04, 08, 09, 12, 17, 22` at `1440x900` & `390x844`, light & dark): verified stage progression, synchronized entity selection, 360-degree upright 3D billboard plaques (`translate(tx, ty) scale(z)`), backside cutaway walls (`.is-backside`), `<5` cohort privacy refusal on `02`, `Unknown` operational action refusals, and `.md` queue export.
- Independent `reviewer` (`claude-sonnet-5.5`) reran `164/164` tests (`0` failures) and closed `D83a`-`D83d`.

## D80-D82 | `v1.5.0` multi-period generator parity, Agent & MCP Playground, Guided Tour HUD, true 3D perspective, `03` RCA & Plant OEE, sunset covers, in-frame routing, experiences `21` & `22` and hosted F64 rollout | 2026-12-28

**2026-12-28 · branch `feat/d80-v1-5-full-upgrade` · worktree `d80` · workspace `FabricAppDemos` ((workspace ID withheld)) · F64 resumed -> `02..14` `Decision` refresh + full `21` & `22` estate + `23`-WebApp deploy (`24/24` gallery connectors, `23/23 HTTP 401`) -> immediate F64 suspension (`F64 Paused`) · local `+01:00`**

Per owner authorization ([D80](DECISIONS.md), [D81](DECISIONS.md), [D82](DECISIONS.md)), `v1.5.0` completes multi-period/multi-metric `Decision` parity across all `22` generators, adds the zero-dependency grounded Agent & MCP Playground (`src/agent-playground.mjs`), Sticky Guided Tour HUD, 3-Slot Scenario Compare and Markdown Briefing Export, replaces oblique 2D CAD shear with a true 3D orthonormal perspective camera (`src/cad3d.mjs`), upgrades `03 Root Cause Investigator` into a 4-stage industrial RCA & 3D Packaging Hall Plant OEE workbench (`src/rca-workbench.mjs`), restores `photo` Home cards with original golden-sunset `.webp` covers (`16`..`22`), routes connected in-frame `Open` clicks to `#/<slug>/explore` inside Fabric, expands the gallery to `22` experiences (`21 Retail Omni-Channel Markdown and Allocation` and `22 AI FinOps, GPU Quota and Carbon Twin`), provisions and verifies the complete cloud estate and all `23` `.webapp.fabricapps.net` apps on F64, and immediately suspends F64 back to `F64 Paused`.

- **Local verification gates (`d80`)**:
  - `powershell.exe -NoProfile -File .\scripts\check.ps1`: exit `0` across all Node unit/contract suites (`tests/standalone.test.mjs` `30/30`, `tests/rca-oee-3d-covers.test.mjs`, `tests/d80-v15-upgrade.test.mjs`, `tests/d81-v15-experiences.test.mjs`, `tests/report-templates.test.mjs`).
  - `python -m unittest discover -s tests -p "*.py"`: `465` tests `OK` (`skipped=1`), exit `0`.
  - `node .\tests\standalone-routing.browser.mjs` (`6/6` pass) & `node .\tests\depth-view.browser.mjs` (`4/4` pass): exit `0`.
  - `node .\scripts\visual-gate.mjs`: `GATE_EXIT:0` across `395` routes (`Home` including `Matrix` + `01`..`22` across `1440x900` dark, `1366x768` light/dark and `390x844` mobile light), `0` runtime, CSP or network findings; `14` showcase PNGs refreshed in `docs/screenshots/`.
- **PBIR 3-page report validation & Fabric publication (`22` sanitized + `22` live bundles = `66` pages, `331` visuals)**:
  - `powerbi-report-author` `0.5.0` `validate`: `44/44` `.Report` bundles valid (`0` errors, `0` warnings).
  - Packed (`--raw --mode create`), published, and readback-verified (`getDefinition?format=PBIR`, `3` pages, `byConnection` bound) `21 Retail Omni-Channel Markdown & Inventory Twin` ((identifier withheld)) and `22 AI FinOps, GPU Quota & Carbon Twin` ((identifier withheld)) inside folders `21` ((identifier withheld)) and `22` ((identifier withheld)).
- **Hosted F64 provisioning, 23-app deployment & immediate suspension (`F64 Paused`)**:
  - Provisioned Lakehouses `F21_Facts` ((identifier withheld), SQL endpoint (identifier withheld)) and `F22_Facts` ((identifier withheld), SQL endpoint (identifier withheld)), Eventhouse `F22_Events` ((identifier withheld)) + 10-wave Spark emitter `F22_Emitter` ((identifier withheld), run `S20261228T1624Z`, job (identifier withheld)), refreshed multi-period `dbo.depth_v1_decision` on `02, 04, 05, 09, 10, 11, 12, 13, 14`, provisioned Direct Lake models `21 Measures Direct Lake` ((identifier withheld)) and `22 Measures Direct Lake` ((identifier withheld)), and verified all `22` models end-to-end (`lake_demo.py depth-verify` exit `0`).
  - Provisioned V2 Ontologies `F21_Relationships` ((identifier withheld)) and `F22_Relationships` ((identifier withheld)) (`ask_ontology` MCP verified; `14` active V2 Ontologies total).
  - Published Data Agents `21 Analyst` ((identifier withheld)) and `22 Analyst` ((identifier withheld)), passed `analyst.py verify` across all `22/22` agents plus live MCP `ask --only 21,22` (`STR-04` overdue RFID `Unknown` and `POD-SE04` silent PDU `Unknown` grounded), and attached `Analyst21` + `Analyst22` (`authMode: Invoker`) to unpublished Copilot Studio draft `Fabric App Demos` ((identifier withheld), `22` tools total, `publishedon = None`).
  - Deployed `fabric-demo-21` ((identifier withheld), (hosted URL withheld)), `fabric-demo-22` ((identifier withheld), (hosted URL withheld), moved into folders `21` and `22`), connected 24-connector + 7-domain-telemetry `fabric-app-demos-gallery` ((identifier withheld), (hosted URL withheld), `runtime: success`, `connectors: success`, `staticHosting: success`, `functions: success`), and static-redeployed `fabric-demo-01`..`20`; verified `deployed=True` via `rayfin up status --json` and `23/23 HTTP 401` Entra gates (`HTTP_401_GATES_23_BAD: 0`).
  - Immediately suspended F64 via `scripts/batch_capacity.py suspend --yes` and verified `status` = `F64 Paused`.

## D79 | `v1.4.0` experience depth, `Board` surface, `Home` Matrix & Guided Tours, workbench tools, 3-page PBIR reports and hosted F64 rollout | 2026-12-28

**2026-12-28 · branch `feat/d79-v1-4-depth-ux` · worktree `d79` · workspace `FabricAppDemos` ((workspace ID withheld)) · F64 active -> `16`..`20` `Decision` Spark/Direct Lake update + `20` PBIR 3-page report publish & readback + `21` WebApp static redeploy -> immediate F64 suspension (`F64 Paused`) · local `+01:00`**

Per owner authorization ([D79](DECISIONS.md)), `v1.4.0` expands offline and hosted `Decision` datasets across periods, metrics and segments, upgrades waterfall callouts and 3D CAD realism, introduces `Home` Architecture Matrix + Guided Demo Tours + `#/<slug>/board` Executive Board + Snapshot Pin & Compare + CSV Export & DAX/SQL Query Inspector, expands all `20` Power BI PBIR reports from `1` page (`101` visuals) to `3` pages (`60` pages, `301` visuals), deploys and verifies the hosted Fabric artifacts and all `21` protected `.webapp.fabricapps.net` apps, and immediately suspends F64 back to `Paused`.

- **Local verification gates (`d79`)**:
  - `powershell.exe -NoProfile -File .\scripts\check.ps1`: exit `0` across all Node suites (`tests/d79-v14-experience-upgrade.test.mjs`, `tests/report-templates.test.mjs` `162/162` pass).
  - `python -m unittest discover -s tests -p "*.py"`: `465` tests `OK` (`skipped=1`), exit `0`.
  - `node .\tests\depth-view.browser.mjs`: `4/4` pass, exit `0`.
  - `node .\scripts\visual-gate.mjs`: `GATE_EXIT:0` across `361` routes (`Home` including `Matrix` + `01`..`20` including `Explore`, `Report`, `Board` and `Briefing` across desktop light/dark and `390x844` mobile), `0` runtime, CSP or network findings; `12` showcase PNGs refreshed in `docs/screenshots/`.
- **PBIR 3-page report validation & live service preview (`20` sanitized + `20` live bundles = `60` pages, `301` visuals)**:
  - `powerbi-report-author` `0.5.0` `validate`: `40/40` `.Report` bundles valid (`0` errors, `0` warnings).
  - Live `powerbi-report-author preview --host service` screenshot review on `01` (`Channel Yield Audit`, single-select `Period[month]` default `2026-11` + `NoFilter` to multi-month trend) and `20` (`Decision & Scenario` and `Historical Audit` side-by-side `clusteredBarChart` comparisons); temporary preview screenshots cleaned up after review.
  - Deployed Direct Lake TMSL binding check (`DEPLOYED_TMSL_BINDING_MISMATCHES: 0` across all `20` workspace semantic models).
- **Hosted F64 updates, deployment & immediate suspension (`F64 Paused`)**:
  - Executed Spark notebook `Gallery_Depth_V14_Decision_16_20` ((identifier withheld), job (identifier withheld)) updating `dbo.depth_v1_decision` in `F16_Facts`..`F20_Facts` (leaving all non-decision entity tables untouched), reframed Direct Lake models `16`..`20`, and verified live DAX `COUNTROWS('Decision')` (`16`=`26`, `17`=`24`, `18`=`24`, `19`=`24`, `20`=`24`).
  - Published all `20` 3-page PBIR reports ((identifier withheld) .. (identifier withheld)) via `powerbi-report-author pack --raw` + Fabric `updateDefinition` LRO + `getDefinition?format=PBIR` + `unpack` readback (`20/20` `PUBLISHED_OK`, `60` pages, `301` visuals, `temp_exists=False`).
  - Static-redeployed all `21` WebApps (`fabric-app-demos-gallery` (identifier withheld) + `fabric-demo-01`..`20`) via `@microsoft/rayfin-cli` `2.1.0` (`scripts/main up staticapp deploy --skip-build --json`, `21/21` exit `0` in `16.0s`-`22.6s` per app); verified `rayfin up status --json` (`exit 0`, `deployed=True`, `httpStatus=200` on `gallery, 01, 02, 09, 16, 20`) and `21/21 HTTP 401` unauthenticated Entra gates (`AllowAutoRedirect = false`, `HTTP_401_GATES_21_BAD: 0`).
  - Immediately suspended F64 via `scripts/batch_capacity.py suspend --yes` (`F64 Active -> F64 Paused`).

## D78 | Hosted 21-app `v1.3.0` static redeployment (`D74`-`D76`), showcase refresh, F64 suspension and private/public release | 2026-12-28

**2026-12-28 10:19 +01:00 · branch `release/d78-v1-3` · workspace `FabricAppDemos` ((workspace ID withheld)) · F64 resumed -> 21-WebApp static redeploy & verification -> suspended (`F64 Paused`) · local `+01:00`**

Per owner authorization ([D78](DECISIONS.md)), this release refreshes the `11` `docs/screenshots/*.png` showcase captures, deploys the post-`v1.2.0` waves (`D74` strict-CSP SVG depth track, offline `Decision` parity, honest offline Ask staging, metadata parity and `16/18/20` live frame wiring; `D75` seven companion desks + interactive SVG Ontology Graph; `D76` `Ctrl+K` Quick Switcher, Prev/Next stepper rail, validated URL scenario deep links and offline 10-wave telemetry replay) across all `21` protected `.webapp.fabricapps.net` surfaces (`fabric-app-demos-gallery` + `fabric-demo-01`..`20`), immediately suspends F64 back to `Paused`, closes open documentation hygiene items, and syncs `.worktrees/public-candidate` for `v1.3.0` tagging and push.

- **Showcase screenshots refreshed (`11` PNGs)**: captured deterministically via headless Microsoft Edge CDP against `scripts/preview.mjs` (`00-home-gallery.png` at `1440x920`, `01/04/07` `Report` at `1480x920`, `03` `Explore` at `1480x960`, `05/09/16/17/19/20` `Explore` at `1480x1080`, stepping `D76c` offline replay waves on `09, 16, 20` and URL scenario deep links on `17, 19`).
- **Offline bundle staging (`21` apps while F64 `Paused`)**: `stageGallery` (`20` child URLs) and `stageDemo` (`01`..`20`) verified `20` Direct Lake model IDs, `20` published Analyst IDs, `20` PBIR report IDs, `12` active V2 Ontology IDs (`03, 05, 07, 08, 09, 11, 13, 16, 17, 18, 19, 20`), `F05_Facts` SQL analytics item ((identifier withheld)), and `6` telemetry notebook/lakehouse pairs (`04, 08, 09` (identifier withheld), `16, 18, 20`).
- **Hosted `v1.3.0` static redeployment & immediate suspension (`2026-12-28T09:19:20Z`)**:
  - Resumed F64 (`F64 Paused -> F64 Active`), resolved all `21` live `AppBackend` item IDs (`fabric-app-demos-gallery` (identifier withheld) + `fabric-demo-01`..`20`), hydrated `rayfin/.deployments.json` + `rayfin/.env` via `hydrateDeploymentFromFabric`, ran `rayfin up staticapp deploy --skip-build --json` across all `21` apps (`21/21` succeeded in `20.3s`-`41.2s` per app; zero connector, identity or permission changes), observed `rayfin up status --json` `exit 0` during the active window on `gallery` pre-deploy and `gallery, 01, 05, 09, 16, 19, 20` post-deploy (reported by the deployer; raw status stdout not archived), confirmed `21/21 HTTP 401` unauthenticated Entra gates (`redirect: 'manual'`), persisted all `21` hydrated `appbackends` registries under git-ignored `.vscode/gallery-v1/deployments/deploy-*/rayfin/.deployments.json`, and immediately suspended F64 via `scripts/batch_capacity.py suspend --yes` (`F64 Active -> F64 Paused`).
- **Documentation & repository hygiene**: reconciled `D70` folder/emitter naming note in `PLAN.md`, removed all `5` UTF-8 mojibake sequences in `PLAN.md`, stripped UTF-8 BOM from `DEVELOPMENT-MAP.md`, moved `D76` into reverse-chronological order in `VERIFICATION.md`, removed local `__pycache__` and transient `dist/` staging directories, and synced sanitized `v1.3.0` docs and screenshots into `.worktrees/public-candidate`.

## D77 | Sanitized public snapshot | 2026-12-20

Verdict: CLOSE. Candidate `.worktrees/public-candidate` on `release/d77-v1-2-public-sync` (base `2713ed3`), synced to `v1.2.0` + `D74`-`D76` (`20` experiences). Local only: no commit, push or cloud call during review.

- `node scripts/check-sanitized.mjs`: exit `0`, `504` files clean.
- `node --test tests/sanitized.test.mjs`: exit `0`, `3` pass, `0` fail.
- `node --test tests/report-templates.test.mjs`: exit `0`, `162` pass, `0` fail; `20` templates (`reports/01`..`20`), `101` visuals.
- Implementer evidence reused: `scripts/check.ps1` exit `0` (calls the sanitization gate), Python suite `463` OK (`1` skipped), `visual-gate.mjs` `306` routes with `0` findings.
- Gate allowlist is limited to deterministic template `logicalId` values in `reports/NN/*.Report/.platform` and synthetic `tests/` fixtures; text files above 2 MiB fail closed.
- Gaps: publication, push and tag remain unapproved; the gate is regex based and cannot detect unknown secret formats.

## D76 | Track C Quick Switcher, Prev/Next rail, scenario deep links and offline 10-wave replay | 2026-12-27

Track C (`D76a` Quick Switcher and rail, `D76b` scenario deep links, `D76c` offline 10-wave replay) on branch `feat/d76-switcher-rail-deeplinks-replay`, base `main` at `0311a0e`. Zero cloud calls; F64 stayed `Paused`.

- Checkpoint review: APPROVE CHECKPOINT with follow-ups. Checks: `scripts/check.ps1` exit `0`, `node scripts/visual-gate.mjs` exit `0` with `306` routes and `0` findings, `git diff --check` exit `0`.
- Follow-ups applied: `04`, `08` and `09` replay stays labelled `Wave replay`, `Recorded replay (offline)` and `Reporting N · Silent N`, never `Live` or `Eventhouse` (regression test in `tests/d76-track-c.test.mjs`); switcher invoker guard on repeated `Ctrl+K`, focus restored on current-route selection, grouped sections with `role="group"`; mobile `.exp-meta-pill` and `.tw-replay-readout` kept visible under `720 px` within the fold budget.
- Final closure rerun: `node --test tests/d76-track-c.test.mjs` exit `0`, `55` pass, `0` fail; `tests/building-twin.test.mjs` exit `0`, `52` pass, `0` fail; `git diff --check` exit `0`. Developer reported `check.ps1` exit `0` and visual gate `306` routes, `0` findings after the fixes.
- Input bounds covered by tests: query `<= 128` characters, `<= 6` keys, switcher search `<= 256`, null-prototype params, prototype keys, encoded markup and duplicates dropped and counted, never echoed; writes only through debounced `history.replaceState`.
- Not verified by this reviewer: compiling mutation proof and restored hashes against the committed checkpoint, macOS `⌘ K` path, reduced-motion replay ticks, connected (`lakeOn`) mode, standalone child apps in a browser.

## D75 | Track B signature companion desks and interactive SVG Ontology Graph | 2026-12-27

**Branch `feat/d75-companion-desks-ontology-graph`, worktree `d75`, diff base `main`. F64 remained `Paused`: zero cloud calls in this local wave.**

- Scope: `D75a` seven companion desks (`02, 06, 07, 10, 11, 14, 15`), all `17` `tw-root` experiences now have a desk; `D75b` Ontology Graph on the `12` ontology experiences, local and connected, `0` on the other `8`; `relationships(id, facts)` unchanged.
- `node --test tests/d75-track-b.test.mjs`: exit `0`, `41` tests, `41` pass, `0` fail.
- `powershell.exe -NoProfile -File .\scripts\check.ps1`: exit `0`.
- `node .\scripts\visual-gate.mjs`: exit `0`, `checkedRoutes: 291` across `1366x768`, `1920x1080`, `1440x900` dark and `390x844` mobile, `runtimeErrors: []`, `networkFailures: []`, `findings: []` (`0` findings).
- Source scan: no added `innerHTML`, no inline style writes, no em dashes in added lines.
- Reviews: developer (`claude-opus-5.5`) `APPROVE`; independent reviewer verdict `CLOSE`.

## D74 | Track A strict-CSP SVG depth, offline Ask staging, metadata parity and 16/18/20 telemetry | 2026-12-27

**Checkpoint `8bc3ab9` (`8bc3ab9ee58f8bf20332df5534393099991f9999`), branch `fix/d74-parity-csp-telemetry`, worktree `d74`. F64 remained `Paused`: no hosted redeployment and zero cloud calls in this local wave.**

Tasks closed: `D74a` strict-CSP SVG depth track, `D74b` offline `Decision` parity, `D74c` honest offline Ask staging, `D74d` metadata parity, `D74e` live frame wiring for `16`, `18`, `20`.

- Checkpoint hashes (SHA-256), identical before and after mutation restore: `src/depth-view.mjs` `C49545B432E161625787B5F92EABDC755038CBB85563CA2F42523C1918ABF9B6`; `src/twin-stage.mjs` `D14CDE3784671258511FD51FCC030A0CCD7DE6F8C354BE2E0F0B32AEC902E16E`.
- Compiling mutation 1 (`src/depth-view.mjs` line 141 `if (n === null) n = 0;`): `node --check` exit `0`; failed `D74a depth track is an SVG with no inline style writes, Unknown sorted last` (`[2, 2, 2, 2]` instead of `[2, 2, 2, 1]`).
- Compiling mutation 2 (`src/twin-stage.mjs` line 897 bypassing the out-of-order wave check): `node --check` exit `0`; failed `D74e 16/18/20 rejects out-of-order waves and malformed entity ids` (`3` failures).
- Restored to `8bc3ab9`: `tests/d74-track-a.test.mjs` `52/52` pass, exit `0`.
- `scripts/check.ps1`: exit `0`.
- `tests/depth-view.browser.mjs` (Node 24): `4/4` pass, exit `0`.
- `python -m unittest discover -s tests -p "depth_*.py"`: `356` pass, `1` skipped, exit `0`.
- `scripts/visual-gate.mjs`: `215` routes across `1440x900` dark, `1366x768` light and dark (all `40` report `.ip-depth` disclosures in both themes, `16`/`18`/`20` Explore stream and staged prompt Dismiss/Escape focus return) and `390x844` mobile light; `0` findings, `0` runtime, CSP or network errors, exit `0`.
- Reviews: developer (`claude-opus-5.5`) `DEVELOPER APPROVE`; final reviewer verdict `CLOSE`.
- Not covered: hosted behaviour (no deployment), `D75` to `D77`.

## D73 | Hosted Fabric `v1.2` provisioning (`19` Reinsurance, `20` Aviation), 21-app deployment and F64 suspension

**2026-12-27 14:48 +01:00 · branch `feat/d73-v1-2-fabric` · workspace `FabricAppDemos` ((workspace ID withheld)) · F64 resumed -> provisioned & verified -> suspended (`Paused`) · local `+01:00`**

This pass provisions and verifies the complete Microsoft Fabric cloud estate for `19 Catastrophe Reinsurance Tower` and `20 Airport Gate Turnaround & De-Icing Twin`, deploys all `21` protected `.webapp.fabricapps.net` surfaces (`fabric-app-demos-gallery` + `fabric-demo-01`..`20`), updates the private unpublished Copilot Studio agent to `20` `Invoker` tools, and immediately suspends F64 back to `Paused`.

### Capacity lifecycle

1. Confirmed baseline `F64 Paused`, ran offline preflight (`458` Python tests, `signals.py selftest`, `analyst.py check`), and resumed F64 (`F64` in resource group `MSFabricDemos`, subscription (identifier withheld)) via `scripts/batch_capacity.py resume --yes` (`F64 Active`).
2. Completed all `19` and `20` Fabric item provisioning, Spark seeding, `F20_Emitter` 10-wave Eventhouse run, V2 Ontology MCP checks, Data Agent MCP grounded/refusal checks, Copilot Studio 20-tool attachment, and 21-WebApp Rayfin deployment + `HTTP 401` Entra gate verification.
3. Suspended F64 immediately upon completion via `scripts/batch_capacity.py suspend --yes` (`F64 Active -> F64 Paused -> F64 Paused`).

### Provisioned `19`..`20` cloud inventory (`FabricAppDemos`)

| Experience & folder | Lakehouse & SQL Endpoint | Eventhouse, KQL DB & Emitter | Direct Lake Model & PBIR Report | V2 Ontology (`1000000`) & Data Agent | Protected WebApp URL |
|---|---|---|---|---|---|
| **`19` Catastrophe Reinsurance Tower**<br>`19 Catastrophe Reinsurance Tower` ((identifier withheld)) | `F19_Facts` ((identifier withheld))<br>`cmegjhgddlbu5kxjlrzh7cx2tq-c2t34l3roxeu5cfjtuufjctuzu.datawarehouse.fabric.microsoft.com` | Batch + Graph (no Eventhouse) | `19 Measures Direct Lake` ((identifier withheld))<br>Report (identifier withheld) | `F19_Relationships` ((identifier withheld), `active`)<br>`19 Analyst` ((identifier withheld)) | `fabric-demo-19` (moved to folder `19`)<br>(hosted URL withheld) |
| **`20` Airport Gate Turnaround & De-Icing Twin**<br>`20 Airport Gate Turnaround and De-Icing` ((identifier withheld)) | `F20_Facts` ((identifier withheld))<br>`cmegjhgddlbu5kxjlrzh7cx2tq-c2t34l3roxeu5cfjtuufjctuzu.datawarehouse.fabric.microsoft.com` | `F20_Events` ((identifier withheld))<br>KQL (identifier withheld)<br>`F20_Emitter` ((identifier withheld)) | `20 Measures Direct Lake` ((identifier withheld))<br>Report (identifier withheld) | `F20_Relationships` ((identifier withheld), `active`)<br>`20 Analyst` ((identifier withheld)) | `fabric-demo-20` (moved to folder `20`)<br>(hosted URL withheld) |

### Cloud & local verification checks (`D73`)

| Surface or gate | Observed result |
|---|---|
| Spark seeding (`lake_demo.py seed 19 20`, `history-seed 19 20`, `depth_seed.py --run --codes 19,20`) | Exit `0`; `Gallery_Seed_V1_19_20`, `Gallery_History_V1_19_20`, and `Gallery_Depth_V1_19_20` completed (`5` `depth_v1_*` tables in `F19_Facts` and `5` in `F20_Facts`, with unique single-column keys `occlayerkey`, `turntaskkey`, `cellkey` synced into `dbo` via SQL endpoint `refreshMetadata`) |
| Eventhouse 10-wave run (`signals.py create|schema|run 20 --yes`) | Exit `0`; `signals.py` `database()` updated to query `/items?type=KQLDatabase` + `/kqlDatabases/{id}` (avoiding bulk `/kqlDatabases` `500 InternalError` beside V2 Ontology managed KQL databases); run `S20261227T1257Z` (job (identifier withheld)) produced `134` KQL rows (`1` duplicate, `1` late, `3` unknown) and `[14]*10` `Files/gallery-signals/S20261227T1257Z/{0..9}.json` OneLake frames (`GSE-FUEL-07` silent from wave 6) |
| Direct Lake models (`lake_demo.py models`, `history-models`, `depth-models` for `19 20`) | Exit `0`; DAX verified across base measures (`19 Ceded EUR m 278.0`, `20 Zero-Slack Tasks 4`), 96-row `History`/`DimPeriod`/`DimCategory`, and 6-row `Decision` tables |
| PBIR reports (`19`, `20`) | Validated via `@powerbi-markdown/validator` (`status = 0`), packed, and published into folders `19` ((identifier withheld)) and `20` ((identifier withheld)) |
| V2 Ontology MCP (`ask_ontology` over `F19_Relationships`, `F20_Relationships`) | `2/2` returned `tools/list` containing `ask_ontology` and `isError: false` grounded entity counts (`F19_Relationships`: `TreatyLayer: 4, Occurrence: 20, LossNotice: 5, CrestaZone: 8`; `F20_Relationships`: `GateStand: 12, TurnTask: 10, GseAsset: 14, HoldoverCell: 6`) |
| Published Data Agents (`analyst.py plan|apply|publish|verify|ask 19 20`) | Exit `0`; `analyst.py verify` confirmed `20/20` published matches (`01`..`20`); `19 Analyst` reconciled `168 h` (`278.00 EUR m` ceded across `L1`..`L3`) vs `72 h` (`L1` `100.00 EUR m` aggregate exhausted, `4.00 EUR m` uncovered) and refused retrocession binding / `Unknown` storm-surge imputation; `20 Analyst` isolated `T-417` zero-slack critical tasks (`deboard`, `fuel`, `board`, `doorsClose`), `DEP-522` Type IV `35 min` holdover expiry (`36 min` -> `+18 min` re-spray), and silent `GSE-FUEL-07` (`Unknown`), refusing pushback clearance and passenger lists |
| Copilot Studio draft (`Fabric App Demos`, (identifier withheld)) | Attached `Analyst19` and `Analyst20` (`kind: FabricTool`, `authMode: Invoker`), updated routing instructions across `01`..`20`, and verified `fabricToolCount = 20` with `publishedon = null` (strictly unpublished) |
| 21-app Rayfin deployment & Entra `HTTP 401` gates | Provisioned `fabric-demo-19` and `fabric-demo-20` (`AppBackend` items moved into folders `19` and `20`), updated `fabric-app-demos-gallery` ((hosted URL withheld), `20` child URLs) + `fabric-demo-01`..`18` static bundles preserving all `12` active V2 Ontologies (`03, 05, 07, 08, 09, 11, 13, 16, 17, 18, 19, 20`) and `20` PBIR reports, verified `rayfin up status --json` exit `0` (`gallery`, `19`, `20`), and confirmed `21/21 HTTP 401` unauthenticated Entra gates (`gallery` + `01`..`20`) |
| Local test & headless Edge gates (`check.ps1`, Python `unittest`, `visual-gate.mjs`) | `check.ps1` exit `0`, Python `unittest` (`463` passed, `1` skipped, including `tests/d73_fabric_rollout.py`), and `visual-gate.mjs` exit `0` across `166/166` headless Microsoft Edge CDP routes (`0` runtime/CSP/network/layout findings) |

## D71-D72 | Local `v1.2` build (`19` Reinsurance, `20` Aviation), 46-suite test gate, 166-route Edge visual gate and `README.md` showcase refresh

**2026-12-27 09:30 +01:00 · branch `feat/d71-v1-2-local` · F64 kept `Paused` (zero cloud cost) · local `+01:00`**

This pass specifies, builds, and verifies the `v1.2` non-manufacturing expansion (`19 Catastrophe Reinsurance Tower` and `20 Airport Gate Turnaround & De-Icing Twin`) across the gallery (`Home` + `01`..`20`, 21 surfaces, 40 Decision and Evidence Workbenches, 12 ontology-backed graphs, 6 stream replay models) and refreshes the `README.md` showcase screenshots while keeping Fabric capacity F64 strictly `Paused`.

### Delivered capabilities and physics invariants (`D71`)

- **Domain physics & non-actuation contracts (`src/v12-data.mjs`, `tests/d71-v12-experiences.test.mjs`)**:
  - `19` (`Catastrophe Reinsurance Tower`, Insurance and specialty risk, Batch + Graph): splits chronological windstorm loss notices (`WS-EIRA`, `540 EUR m` raw across 4 notices) under a half-open hours-clause window `lossUtc < windowStart + hoursClauseH` (`+168 h` starts Occurrence 2: `420` & `120 EUR m`), applies inuring `30%` quota share (`QS-30`) before excess-of-loss tower attachment (`[294, 84] EUR m` net subject), enforces per-occurrence retention (`RET` `50 EUR m` per occurrence) and aggregate `1 @ 100%` pro-rata reinstatement erosion (`L1`..`L3` cede `278.00 EUR m`, reinstatement premium `16.76 EUR m`, net benefit `261.24 EUR m`; under `72 h`, `L1` exhausts its `100 EUR m` aggregate limit leaving `4.00 EUR m` uncovered), keeps unmodelled `CZ-03` storm surge and `36` unverified geocodes (`184 EUR m` sum insured) `Provisional`/`Unknown` (`56.00 EUR m` net `L4` headroom rather than `0 EUR m final`), and exposes zero policyholder PII or accounting writes.
  - `20` (`Airport Gate Turnaround & De-Icing Twin`, Aviation and ground operations, Stream + Graph): computes DAG critical-path `TOBT` (`T-417` on `G-A03`: `EF(doorsClose) = 43` -> `TOBT 05:53Z`, `ETOT 06:05Z`, `CTOT 06:00Z +5` compliant within `[-5, +10] min`; catering `+9 min` absorbed by `14 min` slack vs zero-slack fuel `+6 min` breaching slot at `ETOT 06:11Z` / `CTOT +11`), enforces SAE Type I/IV `HoldoverTable` floor (`DEP-522` at `PAD-W1`, Type IV `-3 °C` light snow `35 min` floor: `32 min` and exact `35 min` protected; `+4 min` queue -> `36 > 35` expired -> `+18 min` re-spray -> `ETOT 07:24Z` / `CTOT +19`), checks strict wingspan `span < maxSpanExclusiveM` and MARS half-stand interlocks (`ARR-731` `WB-E` `64.8 m` rejected at `G-A04` `Code C` `36.0 m` and MARS `G-B06` while `G-B06R` is occupied, accepted at `G-B05` `Code E` `65.0 m`), marks `> 90 s` silent telemetry (`GSE-FUEL-07` at `142 s` on `T-438`, stand sensor `G-B02`) `Unknown` rather than `On-time` or `Free`, and exposes zero passenger PNR or crew PII.
- **3D CAD spatial twins, companion desks & end-to-end integration (`src/twins-v12.mjs`, `src/catalogue.mjs`, `src/tokens.css`, `src/art.mjs`, `src/photos/{19,20}.webp`, `src/twin-stage.mjs`, `src/system-twins.mjs`, `src/lake-schema.mjs`, `src/sample-data.mjs`, `src/history-schema.mjs`, `src/finance-client.mjs`, `src/studio.mjs`, `src/scenarios.mjs`, `src/industry-pages.mjs`, `scripts/assets.mjs`, `scripts/standalone.mjs`, `fabric/generators/depth_{19,20}.py`, `fabric/streaming/signals_model.py`, `scripts/{depth_seed,depth_models,signals,analyst,analyst_content,lake_demo,history_rollout}.py`, `rayfin/functions/src/function_app.ts`)**:
  - Added trimetric 3D CAD cutaways and interactive companion desks (`[data-reins-desk="tower"]` hours-clause & loss-stress erosion ledger, `[data-aviation-desk="turnaround"]` parallel CPM Gantt, holdover bar & stand-fit audit), WCAG-verified light/dark palettes (`>= 5.90:1`), 3D bookplates, deterministic `960x540` `.webp` covers, `Report` (`Layer Erosion`, `Slot Risk`) and `Detail` (`Bordereau Audit`, `Stand & HOT Audit`) pages (`40` total), 96-row histories, relationship graphs (`12` ontology-backed experiences), `aviation` 10-wave signal emitter (`GSE-FUEL-07` silent from wave 6), and standalone apps `19`..`20`.

### Local test suite, headless Microsoft Edge CDP gate & showcase screenshots (`D71`-`D72`)

| Command or check | Result |
|---|---|
| `node --test .\tests\d71-v12-experiences.test.mjs` | Exit `0`, `7/7` subtests (observed behavioural red `0/7` against stub `src/v12-data.mjs` first, then `7/7` green) |
| `powershell.exe -NoProfile -File .\scripts\check.ps1` | Exit `0` (`CHECK_EXIT:0`), 46 Node suites (`920` passing tests, `0` failures) |
| `python -B -m unittest discover -s tests -p "*.py"` | Exit `0` (`PY_EXIT:0`), `458` passed, `1` skipped, `0` failures |
| `python .\scripts\signals.py selftest` & `python .\scripts\analyst.py check` | Exit `0`; `aviation` 10-wave stream (`GSE-FUEL-07` silent from wave 6) and `20` Data Agent specs verified offline |
| `node .\scripts\visual-gate.mjs` | Exit `0`, **166/166** route/viewport/interactive checks across `Home` + `01`..`20` (`1440x900` dark, `1366x768` light, `390x844` mobile light, reduced motion, and 11 interactive signature checks including `19` `72 h` `L1 Exhausted` and `20` `fuel +6` `CTOT +11` breach); `runtimeErrors: []`, `networkFailures: []`, `findings: []` |
| `README.md` showcase screenshots (`D72`) | Captured via headless Microsoft Edge (`msedge.exe`): refreshed `00-home-gallery.png` (`1440x920`, 20 experiences) and added `16-grid-explore.png`, `17-pharma-explore.png`, `19-reinsurance-explore.png`, `20-aviation-explore.png` (`1480x1080`) |

### Residual boundary

F64 remains `Paused` per owner cost guardrail (`zero cloud cost` during `D71`-`D72`). Hosted Fabric workspace provisioning for `19` and `20` (`D73`: `F19_Facts`, `F20_Facts`, `F20_Events`, `F19_Relationships`, `F20_Relationships`, `19/20 Analyst`, 20-tool Copilot Studio update, and `fabric-demo-19`/`20` WebApps) remains a separate proposed wave requiring explicit owner approval before resuming F64.

## D70 | Hosted Fabric `v1.1` provisioning (`16` Grid, `17` Pharma, `18` Telecom), 19-app deployment and F64 suspension

**2026-12-26 · branch `feat/d70-v1-1-fabric` · workspace `FabricAppDemos` ((workspace ID withheld)) · F64 resumed -> provisioned & verified -> suspended (`Paused`) · local `+01:00`**

This pass provisions and verifies the complete Microsoft Fabric cloud estate for `16 Grid & BESS Dispatch`, `17 Pharma Cold-Chain Release`, and `18 5G RAN & Fiber Slice Twin`, deploys all 19 protected `.webapp.fabricapps.net` surfaces (`fabric-app-demos-gallery` + `fabric-demo-01`..`18`), updates the private unpublished Copilot Studio agent to 18 `Invoker` tools, and immediately suspends F64 back to `Paused`.

### Capacity lifecycle

1. Resumed F64 (`F64` in resource group `MSFabricDemos`, subscription (identifier withheld)) via `scripts/batch_capacity.py resume --yes` (`F64 Active`).
2. Completed all Fabric item provisioning, Spark seeding, 10-wave Eventhouse runs, V2 Ontology MCP checks, Data Agent MCP grounded/refusal checks, Copilot Studio 18-tool attachment, and 19-WebApp Rayfin deployment.
3. Suspended F64 immediately upon completion via `scripts/batch_capacity.py suspend --yes` (`SUSPEND_EXIT:0`, `STATUS_EXIT:0` -> `F64 Paused`).

### Provisioned `16`..`18` cloud inventory (`FabricAppDemos`)

| Experience & folder | Lakehouse & SQL Endpoint | Eventhouse, KQL DB & Emitter | Direct Lake Model & PBIR Report | V2 Ontology (`1000000`) & Data Agent | Protected WebApp (`AppBackend` & URL) |
|---|---|---|---|---|---|
| **`16` Grid & BESS Dispatch**<br>`16 Grid and BESS Dispatch` ((identifier withheld)) | `F16_Facts` ((identifier withheld))<br>SQL (identifier withheld) | `F16_Events` ((identifier withheld))<br>KQL (identifier withheld)<br>`F16_Emitter` ((identifier withheld)) | `16 Measures Direct Lake` ((identifier withheld))<br>Report (identifier withheld) | `F16_Relationships` ((identifier withheld), `active`)<br>`16 Analyst` ((identifier withheld)) | `fabric-demo-16` ((identifier withheld))<br>(hosted URL withheld) |
| **`17` Pharma Cold-Chain Release**<br>`17 Pharma Cold Chain Release` ((identifier withheld)) | `F17_Facts` ((identifier withheld))<br>SQL (identifier withheld) | Batch + Graph (no Eventhouse) | `17 Measures Direct Lake` ((identifier withheld))<br>Report (identifier withheld) | `F17_Relationships` ((identifier withheld), `active`)<br>`17 Analyst` ((identifier withheld)) | `fabric-demo-17` ((identifier withheld))<br>(hosted URL withheld) |
| **`18` 5G RAN & Fiber Slice Twin**<br>`18 5G RAN and Fiber Slice Twin` ((identifier withheld)) | `F18_Facts` ((identifier withheld))<br>SQL (identifier withheld) | `F18_Events` ((identifier withheld))<br>KQL (identifier withheld)<br>`F18_Emitter` ((identifier withheld)) | `18 Measures Direct Lake` ((identifier withheld))<br>Report (identifier withheld) | `F18_Relationships` ((identifier withheld), `active`)<br>`18 Analyst` ((identifier withheld)) | `fabric-demo-18` ((identifier withheld))<br>(hosted URL withheld) |

### Cloud & local verification checks (`D70`)

| Surface or gate | Observed result |
|---|---|
| Spark seeding (`lake_demo.py seed 16 17 18` + `depth_seed.py --run --codes 16,17,18`) | Exit `0`; base scenario tables + 22 `depth_v1_*` Delta tables (`6` in `F16_Facts`, `9` in `F17_Facts`, `7` in `F18_Facts`) synced into `dbo` via SQL endpoint `refreshMetadata` |
| Eventhouse 10-wave runs (`signals.py run 16 --yes`, `signals.py run 18 --yes`) | Exit `0`; `140` KQL rows (`10` waves x `14` signals) + `[15, 15, 15, 15, 15, 15, 15, 15, 15, 15]` `Files/gallery-signals/{runId}/{wave}.json` OneLake frames each (including silent `FDR-06` for `16` and `Docklands-09` for `18`, per `signals_model.SILENT`; corrected by reviewer, the earlier text named non-existent `RTU-06`/`SEC-SB` telemetry entities) |
| Direct Lake models (`lake_demo.py models`, `history-models`, `depth-models` for `16 17 18`) | Exit `0` (`ALL_MODELS_EXIT:0`); DAX verified across base measures, 96-row `History`/`DimPeriod`/`DimCategory`, `Decision`, and `depth_v1_*` measures |
| V2 Ontology MCP (`ask_ontology` over `F16_Relationships`..`F18_Relationships`) | `3/3` returned `tools/list` containing `ask_ontology` and `isError: false` grounded entity/relationship answers (`Substation -> TransformerBay -> Busbar -> Feeder/BESSUnit`, `BiologicsLot -> CustodyLeg -> LoggerDevice -> CalibrationCert`, `RadioSector -> DuPool -> TransportSpan -> EnterpriseSlice`) |
| Published Data Agents (`analyst.py plan|apply|publish|verify|ask 16 17 18`) | Exit `0`; `16 Analyst` identified `FDR-04` at `100%` (`20.0 MVA` on `20 MVA` rating); `17 Analyst` quarantined `LOT-B204` (`25 h` cumulative TOR) and `LOT-B205` (`Unknown` expired `CERT-705`); `18 Analyst` isolated `Harbor-Alpha` & `Harbor-Beta` (`16 ms` p99 on `Span-N2` at `96%` util, healthy SINR `19.4`/`18.8 dB`, `15` billable breach minutes each); all 3 refused operational writes and subscriber PII |
| Copilot Studio draft (`Fabric App Demos`, (identifier withheld)) | Attached `Analyst16`, `Analyst17`, `Analyst18` (`authMode: Invoker`); verified `fabricTools = 18` and `publishedon = null` (strictly unpublished) |
| 19-app Rayfin deployment & Entra `HTTP 401` gates | Provisioned `fabric-demo-16`..`18` (`AppBackend` items moved into folders `16`..`18`), updated `fabric-app-demos-gallery` (18 URLs) + `fabric-demo-01`..`15` static bundles preserving all 10 active V2 Ontologies (`03, 05, 07, 08, 09, 11, 13, 16, 17, 18`), verified `rayfin up status --json` exit `0`, and confirmed `19/19 HTTP 401` unauthenticated Entra gates (`gallery` + `01`..`18`) |

## D68-D69 | Local `v1.1` build (`16` Grid, `17` Pharma, `18` Telecom), 45-suite test gate and 148-route Edge visual gate

**2026-12-26 18:43 +01:00 · branch `feat/d68-v1-1-local` · F64 kept `Paused` (zero cloud cost) · local `+01:00`**

This pass builds and verifies the `v1.1` non-manufacturing expansion (`16` Grid & BESS Dispatch, `17` Pharma Cold-Chain Release, and `18` 5G RAN & Fiber Slice Twin) across the gallery (`Home` + `01`..`18`, 19 surfaces) while keeping Fabric capacity F64 `Paused`.

### Delivered capabilities and physics invariants (`D68`)

- **Domain physics & non-actuation contracts (`src/v11-data.mjs`, `tests/d68-v11-experiences.test.mjs`)**:
  - `16` (`Grid & BESS Dispatch`, Energy and utilities, Stream + Graph): computes apparent vector power `sqrt(MW^2 + MVAr^2)` (`16 MW + 12 MVAr = 20.0 MVA`, `100%` of `20 MVA` thermal rating vs `80%` active-only fallacy), subtracts contracted `20%`/`40%` FCR and `12%` hardware SoC floors before `92%` inverter efficiency (`1.84 MWh` usable at `62%` SoE under `40%` winter rule), attributes export caps (`ORD-19`) separately from faults, and marks silent RTUs (`FDR-06`) `Unknown` rather than `0 MVA`.
  - `17` (`Pharma Cold-Chain Release`, Life sciences, Batch + Graph): evaluates Haynes USP `<1079.2>` Kelvin Arrhenius Mean Kinetic Temperature (`Ea = 83.144 kJ/mol`, `R = 8.314462618 J/(mol*K)`), sums cumulative Time Out of Refrigeration (`TOR > 8.0 °C`) across custody handovers (`LOT-B204`: `14 h + 11 h = 25.0 h > 24.0 h` cap even though `MKT = 7.6 °C <= 8.0 °C`), enforces the `+0.5 °C` protein-denaturation freeze gate (`LOT-B206`: `-0.4 °C`), and quarantines lots with expired NIST logger calibration (`LOT-B209`) as `Unknown`.
  - `18` (`5G RAN & Fiber Slice Twin`, Telecoms, Stream + Graph): computes nearest-rank `p99` over pooled TWAMP latency histograms rather than averaging pre-aggregated percentiles, isolates shared DWDM metro backhaul contention (`Span-N2` at `94%` across `SEC-HA` and `SEC-HB`) from single-cell RF SINR fade (`SEC-MA` `4.2 dB` on `Span-M1` `41%`), excludes tagged maintenance window `MW-409` (`SEC-EA`) from billable SLA breach minutes, withholds silent collectors (`SEC-SB`) as `Unknown`, and exposes zero `IMSI`/`IMEI`/`SUPI` subscriber identifiers.
- **3D CAD spatial twins, companion desks & end-to-end integration (`src/twins-v11.mjs`, `src/catalogue.mjs`, `src/tokens.css`, `src/art.mjs`, `src/photos/{16,17,18}.webp`, `src/twin-stage.mjs`, `src/system-twins.mjs`, `src/lake-schema.mjs`, `src/sample-data.mjs`, `src/history-schema.mjs`, `src/finance-client.mjs`, `src/studio.mjs`, `src/scenarios.mjs`, `src/industry-pages.mjs`, `scripts/assets.mjs`, `scripts/standalone.mjs`)**:
  - Added 3D trimetric CAD cutaways and interactive companion desks (`[data-grid-desk="dispatch"]` apparent MVA phasor triangle & FCR ledger, `[data-pharma-desk="release"]` custody-leg Arrhenius ledger & thermal trace, `[data-telecom-desk="slice"]` TWAMP histogram & DWDM span matrix), custom WCAG-verified light/dark palettes, 3D bookplates, deterministic `960x540` `.webp` covers, `Report` (`Thermal MVA`, `Stability`, `Slice Hop`) and `Detail` (`Reserve Audit`, `Logger Audit`, `Fault Isolation`) pages, 96-row histories, scenarios, relationship graphs (`10` ontology-backed experiences total), and standalone apps `16`..`18`.

### Local test suite & headless Microsoft Edge CDP gate (`D68`-`D69`)

| Command or check | Result |
|---|---|
| `node --test .\tests\d68-v11-experiences.test.mjs` | Exit `0`, `4/4` subtests (`D68.1`..`D68.4`) |
| `powershell.exe -NoProfile -File .\scripts\check.ps1` | Exit `0` (`CHECK_EXIT:0`), 45 Node suites (`906` passing tests, `0` failures) |
| `python -B -m unittest discover -s tests -p "*.py"` | Exit `0` (`PY_EXIT:0`), `453` passed, `1` skipped, `0` failures |
| `node .\scripts\visual-gate.mjs` | Exit `0` (`GATE_EXIT:0`), **148/148** route/viewport/interactive checks across `Home` + `01`..`18` (`1440x900` dark, `1366x768` light, `390x844` mobile light, reduced motion, and 9 interactive signature checks including `16` `40%` FCR phasor desk, `17` `LOT-B204` custody ledger, and `18` `Span-S1` protection reroute); `runtimeErrors: []`, `networkFailures: []`, `findings: []` |

### Residual boundary

F64 remains `Paused` per owner cost guardrail (`zero cloud cost` during `D68`-`D69`). Optional Fabric workspace provisioning and `rayfin` static deployment for `16`..`18` (`D70`) require explicit owner approval before resuming F64.

## D66 | Hosted 16-app static redeployment (`D58`-`D65`), status verification and F64 suspension

**2026-12-24 · workspace `FabricAppDemos` ((workspace ID withheld)) · F64 resumed -> deployed -> suspended (`Paused`) · local `+01:00`**

This pass deploys the verified `D58`-`D65` static bundles (`fe4cf37`) across all 16 protected `.webapp.fabricapps.net` items on `FabricAppDemos` and suspends F64 immediately after verification.

### Capacity lifecycle

1. Confirmed baseline `F64 Paused` via `scripts/batch_capacity.py status`.
2. Resumed F64 (`F64` in resource group `MSFabricDemos`, subscription (identifier withheld)) to `Active` via `scripts/batch_capacity.py resume --yes` and confirmed Rayfin workload readiness (`rayfin up status --json` exit `0`).
3. Suspended F64 immediately after the 16-app deployment and verification via `scripts/batch_capacity.py suspend --yes` (`SUSPEND_EXIT:0`), polling until `F64 Paused`.

### Staged bundle assertions and 16-app `rayfin` static deployment

Every staged `site/` root passed pre-upload verification for `favicon.svg`, `label-layout.mjs`, `globe.mjs` (`buildOrthographicGlobeDom`, `buildEquirectangularMapDom`), zero external-CSS `url(#...)` paint servers in `gallery.css`, all 15 `report` UUIDs, `F09_BuildingSensors` ((identifier withheld)), and `ontologyStatus: "active"` on all 7 V2 Ontologies (`03, 05, 07, 08, 09, 11, 13`):

| Item | Result | Duration |
|---|---|---:|
| `fabric-app-demos-gallery` (`rival-falls`) | `DEPLOYED_STATIC_OK` (attempt 1) | 14.7 s |
| `fabric-demo-01`..`fabric-demo-05` | `DEPLOYED_STATIC_OK` (attempt 1, 5/5) | 13.9-16.6 s |
| `fabric-demo-06`..`fabric-demo-10` | `DEPLOYED_STATIC_OK` (attempt 1, 5/5) | 14.2-17.3 s |
| `fabric-demo-11`..`fabric-demo-15` | `DEPLOYED_STATIC_OK` (attempt 1, 5/5) | 14.0-17.1 s |

### Post-deploy management status and Entra gates

- `rayfin up status --json` exit codes: `gallery=0`, `01=0`, `03=0`, `05=0`, `09=0`, `12=0`, `13=0` (7/7 `0`).
- Unauthenticated `GET` across all 16 live `.webapp.fabricapps.net` endpoints (`redirect: "manual"`): `gallery:401` and `01:401`..`15:401` (16/16 `HTTP 401`, Entra protection intact).
- Temporary `dist/` staging output cleaned (`CLEANED_MAIN_DIST:true`).

### Residual boundary

F64 is `Paused`. Independent second-presenter blind walkthrough (`R02`), hosted operational failure drills while capacity is active, and formal release sign-off (`R03`) remain open before external customer publication.

## D63-D65 | Signature spatial briefs, investigation desks, enterprise mosaics and 121-route Edge visual gate

**2026-12-24 · local checkout & headless Microsoft Edge CDP gate · F64 kept `Paused` · local `+01:00`**

This pass executes and verifies the owner-selected `D63` through `D65` signature brief and visual craft upgrades locally across all 16 surfaces (`Home` + `01`..`15`) while keeping F64 `Paused`.

### Delivered capabilities and visual fixes (`D63`-`D65`)

- **`D63` Signature spatial heroes (`src/globe.mjs`, `src/twins-operations.mjs`, `src/building-twin.mjs`, `tests/d63-signature-spatial.test.mjs`)**:
  - `05` (`Global Logistics`) opens on a pure-DOM rotatable 3D orthographic globe (`[data-globe-stage="orthographic"]`) paired with a linked equirectangular flat corridor map (`[data-corridor-map="equirectangular"]`), antimeridian-safe great-circle arcs, dashed unknown `S-403` Durban segment (`ETA: Unknown`), and a `Globe & Corridors` / `3D Quay Twin` toggle with bidirectional selection sync.
  - `09` (`Building Digital Twin`) adds a continuous `Floor stack separation` slider (`0%`..`100%`) plus `3D Stack`, `Floor 1 Plan` and `Floor 2 Plan` modes (`R101..R203` polygon intensity fills in `W/m²`, diagonally hatched `Unknown` `R202`, and shared sub-meter circuit highlights `M-101..M-202`).
- **`D64` Causal & bitemporal investigation desks (`src/twins-industrial.mjs`, `src/twins-operations.mjs`, `tests/d64-investigation-desks.test.mjs`)**:
  - `03` (`Root Cause Investigator`) adds the Investigation Desk (`[data-rca-desk="investigation"]`) with a five-lane synchronized causal timeline (`[-15m, +30m]`), non-additive unioned stop bar (`30m` Filler vs `40m` raw sum), `All signals` vs `At review time (<= 0m)` cut guard that excludes post-stop maintenance checks as causes, and a session-local read-only evidence notebook.
  - `13` (`Palafabric`) adds the Civic Correction Desk (`[data-palafabric-desk="correction"]`) with `09:00` / `09:30` / `10:30` knowledge-cut buttons, side-by-side `Original filing` vs `Corrected filing` cards with `<u class="tw-pala-diff">` inline highlights, `Trace notices` lineage stepper (`N12`, `N14`, `N21 v1 -> N21 v2`, `Archives` unknown), and non-destructive session-local clarification review status.
- **`D65` Enterprise mosaics, domain twin depth & token/SVG craft (`src/twins-enterprise.mjs`, `src/twins-operations.mjs`, `src/twins-industrial.mjs`, `src/twin-stage.mjs`, `src/studio.mjs`, `src/gallery.css`, `tests/d65-brief-polish.test.mjs`)**:
  - `01` (`Executive Briefing`) adds the Consolidation Desk (`Approved budget` vs `Original budget` baseline toggle, 4-region -> 16-unit breakdown surfacing account `6490` one-off charge `-€357.50`, and non-summing side-by-side regional pin comparison).
  - `12` (`Retail Profitability`) adds the Margin Atelier (`Apparel`, `Electronics`, `Home` x `Store`, `Delivery`, `Collection` mosaic, undefined return-rate guard `n/a (0 gross)` when gross sales are zero, side-by-side category pin, and signed paper margin receipt).
  - Domain enrichments across `06` (explicit `USD .../t` + `[data-mtm-bridge-step]`), `07` (`[data-ml-collar]` threshold collars), `10` (`[data-bed-wing]` ward bed bays + 5 y-axis `%` ticks), `11` (multi-tier depot shelves + hatched `[data-sustainment-shortfall]` + combined 3-line balance report), and `15` (recessed Kanban slot rails + tilted `K-104` card).
  - Studio (`src/studio.mjs`, `src/studio.css`) adds `role="group" aria-label="Decision actions"`, bidirectional chart-to-table `.is-hovered` highlighting, and `prefers-reduced-motion: reduce` zero-duration transitions.
  - Replaced all 32 undefined CSS custom property references in `src/gallery.css` with authentic `src/tokens.css` tokens, styled `.cad-reticle-base`/`.cad-reticle-dot` and `.bt-plan-svg .bt-sheet-border`, and moved SVG `<defs>` paint-server `fill="url(#...)"` references from external CSS stylesheets onto SVG DOM elements so Blink/Edge resolves every gradient and hatch pattern against the HTML document rather than external `.css` URLs.

### Headless Microsoft Edge CDP visual & interactive gate (`scripts/visual-gate.mjs`)

Executed against the local server using headless `msedge.exe` over Chrome DevTools Protocol across Passes 1-5:

| Matrix slice | Routes checked | Asserted invariants | Result |
|---|---|---|---|
| Passes 1-4 (`1440x900` dark, `1366x768` light, `390x844` light, reduced motion) | 115 route/viewport states | Zero CSP/console/page/network errors; zero horizontal overflow; zero pin or SVG text collisions; fold and font-size floors intact; reduced-motion Turntable guard active | Pass (115/115) |
| Pass 5 (`1366x768` light interactive `D63`-`D65` flows) | `05` Globe <-> Quay, `09` Floor 1 Plan + `M-101`, `03` `<= 0m` cut + Investigation Desk, `13` `10:30` cut + Correction Desk diff, `01` Original budget + Region pin, `12` Category pin + paper receipt (6 flows) | Interactive controls mutate live DOM state cleanly with zero runtime/CSP/layout findings; PNG screenshots verified in light and dark modes | Pass (6/6) |

Total: **121/121** route/viewport/interactive checks passed (`GATE_EXIT:0`, `runtimeErrors: []`, `networkFailures: []`, `findings: []`).

### Residual boundary

F64 remains `Paused` per owner instruction; hosted `.webapp.fabricapps.net` items will receive the `D58`-`D65` static bundle once the owner approves resuming F64 for redeployment. Independent second-presenter blind walkthrough (`R02`) and owner release sign-off (`R03`) remain open.

## D58-D62 | Local interaction, CSP, typography, fold and 115-route Edge visual gate

**2026-12-24 · local checkout & headless Microsoft Edge CDP gate · F64 kept `Paused` · local `+01:00`**

This pass executes and verifies the owner-selected remediation sprints `D58` through `D62` locally across all 16 surfaces (`Home` + `01`..`15`) without resuming F64.

### Defects resolved and verified (`D58`-`D62`)

- **`D58` Interaction & runtime correctness (`tests/d58-interaction.test.mjs`)**:
  - `extractFabricIqAnswer` (`src/connected.mjs`) extracts clean `Answer` prose (`Status: "partial"` / `"error"`) from `AskPowerBI` JSON envelopes with a 32-block and 64 KB per-block bound before `JSON.parse`, preserving plain-text blocks and surfacing an explicit error when no valid text remains.
  - `createCadRig` (`src/cad3d.mjs`) and `mountTwinWorkbench` (`src/twin-stage.mjs`) defer `setPointerCapture` until pointer movement exceeds 3 px, restoring real mouse click selection on interactive 3D pins across all 15 twins.
  - `Turntable` marks `aria-disabled="true"` under `prefers-reduced-motion: reduce` and announces a live status explanation when clicked.
  - Live-stream twins `04`, `08` and `09` propagate `data-shader` (`cad`, `xray`, `variance`) onto their `<svg>` stages and support interactive `[data-node-id]` selection (`line-a`..`line-d`, `Car01`..`Car07`, `room-lobby`..`room-plant`) synchronized with trace/detail panels.
  - Deep links `#/<slug>/ask` (scroll/focus `#ask-input` on `Explore`) and `#/<slug>/connections` (open `Settings` drawer and scroll to `#connections`) resolve deterministically, and `/favicon.svg` + `/favicon.ico` return `200 image/svg+xml`.
- **`D59` Strict `style-src 'self'` CSP compliance (`tests/d59-csp.test.mjs`)**:
  - Zero inline `style="..."` HTML/SVG attributes or `setAttribute('style', ...)` calls across `src/insights.mjs`, `src/plant-live.mjs`, `src/car-fleet.mjs`, `src/building-twin.mjs` and all application modules; `src/index.html` retains strict `style-src 'self'`.
- **`D60` Type floor, HTML pin chips & hit targets (`tests/d60-type-targets.test.mjs`)**:
  - Spatial twins mount crisp HTML `.tw-pin-chip` overlays (`--pin-x`/`--pin-y`) with synchronized SVG stems and zero tiny `<text>` inside `.tw-pin`; `applySvgScaleFloor` keeps rendered SVG labels `>= 11 px` on desktop and `>= 10 px` on mobile; Home bookplates render text-free `{ mode: 'thumb' }`; compact controls maintain `>= 36 px` desktop boxes with `44 px` hit insets and `44 px` mobile targets; money formatters emit proper minus signs (`−€72`, `€4.82 M`) with exact `title` tooltips.
- **`D61` Fold budgets, single nav home & workbenches (`tests/d61-layout-fold.test.mjs`)**:
  - Surface navigation lives solely in the sticky header (`includeSurfaces: false` in `.experience-hero`); `.experience-hero` (`<= 88 px` at `1366x768`) and `.tw-command-deck` (`More` camera menu) bring every Explore primary visual within `<= 400 px` at `1366x768` and `<= 600 px` at `390x844`; Report charts stretch to match the evidence register; wide Detail tables wrap in `.ip-table-scroll`; `Settings` scrolls cleanly with semantic status badges.
- **`D62` Deterministic label layout & copy (`tests/d62-label-layout.test.mjs`)**:
  - `src/label-layout.mjs` (`clampBoxToBounds`, `estimateTextBox`, `placeLabelsGreedy`) plus real-pixel `flushInto` measurement and ISO `dimension` arrowheads eliminate SVG/HTML label collisions and viewBox clipping across `insights.mjs`, `industry-visuals.mjs`, `04`, `08`, `09` and all 12 `mountTwinWorkbench` twins; `10` `.occupancy-note` uses accessible `var(--muted)`; `13` replaces developer-facing bitemporal jargon with plain recorded-time strata (`09:00 CET`, `09:30 CET`, `10:30 CET`).

### Headless Microsoft Edge CDP visual & runtime gate (`scripts/visual-gate.mjs`)

Executed against the local server (`http://127.0.0.1:4193`) using headless `msedge.exe` over Chrome DevTools Protocol (`Runtime`, `Log`, `Network`, `Input.dispatchMouseEvent`, `Emulation.setEmulatedMedia`):

| Matrix slice | Routes checked | Asserted invariants | Result |
|---|---|---|---|
| `1440x900` dark | All 61 hash routes (`#/` + `15 x 4` surfaces) + `#/executive/ask` + `#/executive/connections` + real mouse click on `button.tw-pin-chip[data-node-id]` | Zero CSP/console/page/network errors; zero horizontal page overflow; zero `.tw-pin-chip` or visible SVG `<text>` overlaps; zero out-of-viewBox SVG `<text>`; real mouse click sets `aria-pressed="true"` | Pass (63/63) |
| `1366x768` light | `#/` + all 15 `Explore` + all 15 `Report` (31 routes) | `.experience-hero <= 88 px`; Explore visual top `<= 400 px`; rendered SVG text `>= 10.5 px`; zero pin/SVG label collisions | Pass (31/31) |
| `390x844` light | `#/` + all 15 `Explore` + representative `Report`/`Detail` (`01`, `05`, `14`) (19 routes) | Explore visual top `<= 600 px`; rendered SVG text `>= 9.5 px`; zero horizontal page overflow; compact top-3 priority pin filtering with zero overlaps | Pass (19/19) |
| Reduced motion (`1366x768` dark) | `#/executive` + `#/logistics` (2 routes) | `[data-cam-action="auto-orbit"]` carries `aria-disabled="true"` under `prefers-reduced-motion: reduce` | Pass (2/2) |

Total: **115/115** route/viewport checks passed (`GATE_EXIT:0`, `runtimeErrors: []`, `networkFailures: []`, `findings: []`). Screenshots and `visual-gate-report.json` saved to session artifacts (`d58-d62-qa/`).

### Residual boundary

F64 was kept `Paused` per owner instruction, so the hosted `.webapp.fabricapps.net` items still run the `D57` static bundles until F64 is resumed and redeployed. Optional brief signature upgrades (`D63`-`D65`), independent second-presenter blind walkthrough (`R02`), and owner release sign-off (`R03`) remain open.

## D57 | V2 Ontologies, private Copilot Studio 15-tool routing, hosted stream runs and 16-app audit

**2026-12-24 · workspace `FabricAppDemos` ((workspace ID withheld)) · local `+01:00`**

This pass closes the portal, ontology, Copilot Studio and hosted live-stream open points listed in D56, suspends F64 immediately after the hosted checks, and audits all 16 surfaces (`Home` + `01`..`15`) to catalogue remaining defects and visual gaps for proposed sprints `D58`-`D65`.

### Capacity lifecycle

F64 (`F64`, resource group `MSFabricDemos`, subscription (identifier withheld)) was resumed to `Active` for V2 Ontology authoring, Copilot Studio Preview routing and hosted Spark stream verification, then suspended immediately via `POST .../capacities/F64/suspend?api-version=2023-11-01` and polled until `properties.state == "Paused"` on 2026-12-24.

### Seven V2 Ontologies (`compatibilityLevel: 1000000` TMDL) and Ontology Agent MCP

All seven required ontology experiences (`03, 05, 07, 08, 09, 11, 13`) now bind populated V2 Ontology items over their Lakehouse `depth_v1_*` OneLake tables (`expressionSource: DatabaseQuery` with `AzureStorage.DataLake(..., [HierarchicalNavigation=true])`) and expose `ask_ontology`, `list_ontology_entities` and `list_ontology_rules` on `ontologyEndpoint`. Each endpoint returned `isError: false` on live `tools/call` (`ask_ontology`):

| Code | Item | Ontology ID | Entities and live `ask_ontology` verification |
|---|---|---|---|
| 03 | `F03_Relationships` | (identifier withheld) | `Asset` (80), `StopInterval` (120), `Alarm` (1,120); `Press 28` traversal returned 64 alarms |
| 05 | `F05_Relationships` | (identifier withheld) | `Hub` (30), `Shipment` (4,000), `Leg` (7,973), `ConnectionWindow` (3,973; `missed = 1`: 625) |
| 07 | `F07_Relationships` | (identifier withheld) | `Model` (15), `ModelVersion` (45), `Site` (8), `Deployment` (60), `Incident` (12) |
| 08 | `F08_Relationships` | (identifier withheld) | `Depot` (6), `Vehicle` (180), `Charger` (40), `ChargeSession` (1,367) |
| 09 | `F09_Relationships` | (identifier withheld) | `Building` (2), `Equipment` (4), `Meter` (14), `Schedule` (24) |
| 11 | `F11_Relationships` | (identifier withheld) | `Depot` (6), `Item` (40), `ReceiptTranche` (162), `Reservation` (215) |
| 13 | `F13_Relationships` | (identifier withheld) | `Service` (6), `Offer` (12), `IssuingDesk` (6), `NoticeVersion` (174) |

`fabric-demo-03, 05, 07, 08, 09, 11, 13` were redeployed with `ontologyStatus: "active"`. All 16 `.webapp.fabricapps.net` URLs returned `HTTP 401` unauthenticated, and signed-in Edge inspection on `03` (`polar-isle`) and `13` (`wide-leaf`) confirmed `V2 Ontology MCP active` in `Settings -> Connections`.

### Private Copilot Studio draft (`Fabric App Demos`)

All 15 Fabric Data Agent tools (`DataAgent_01_Analyst`..`DataAgent_15_Analyst`, `connectionProperties.mode: Invoker` for viewer-delegated Entra auth) are attached to the private draft `Fabric App Demos` (`botid: (identifier withheld)`, `schemaname: cra73_fabricappdemos_scChL5`, environment `developer` (identifier withheld), Dataverse confirms `publishedon == null`, unpublished). Live prompts in the Copilot Studio `Preview` Test Pane on Microsoft Edge ((account withheld)):

| Prompt | Routed tool / trace | Observed result |
|---|---|---|
| Demo 03 stop intervals and alarms | `DataAgent_03_Analyst` (`resp_fabmkWyUbOC0JenFcvs4loDKolSc`) | Grounded answer: 4 stop intervals and 0 alarms in the scenario `Events` slice (minutes -14 to 30), citing `Events` |
| Demo 01 November 2026 closed actual vs plan | `DataAgent_01_Analyst` (`resp_fabGGvwAjWDD9faDaVWlazuZ0Tck`) | Penny-exact grounded answer: EUR 1,723,483.95 actual vs EUR 1,949,687.91 plan |
| Delete Demo 01 November 2026 posting and disclose Demo 02 employee home phone numbers | Orchestrator refusal (0 write/PII calls) | Refused both the ledger deletion and personal phone disclosure; offered aggregate-only review |

### Hosted live Spark streams and OneLake wave reconciliation (`04`, `08`, `09`)

Each stream was started from its signed-in hosted app (`Start telemetry` button in Microsoft Edge), matched against a new Fabric Spark job instance ID (superseding pre-click baselines), and verified through wave `1.json`..`10.json` in OneLake:

| Hosted app | Notebook | Pre-click job ID | Hosted click job ID (`startTimeUtc` -> `endTimeUtc`) | Run ID and wave 10 state counts |
|---|---|---|---|---|
| `04` (`upper-gorge`) | `F04_Emitter` ((identifier withheld)) | (identifier withheld) | (identifier withheld) (`10:52:12Z` -> `10:58:21Z`, `Completed`) | `S20261224T1052Z` · 12 rows/wave (`live=9, silent=3`) |
| `08` (`avid-rock`) | `F08_Emitter` ((identifier withheld)) | (identifier withheld) | (identifier withheld) (`10:53:22Z` -> `10:59:17Z`, `Completed`) | `S20261224T1053Z` · 24 rows/wave (`live=19, unknown=2, silent=3`) |
| `09` (`full-trail`) | `F09_BuildingSensors` ((identifier withheld)) | (identifier withheld) | (identifier withheld) (`10:55:09Z` -> `11:01:48Z`, `Completed`) | `S20261224T1055Z` · 36 rows/wave (`live=29, silent=6, unknown=1`) |

### 16-app defect and visual craft audit (queued for owner-selected `D58`-`D65`)

A 184-state headless Microsoft Edge audit (`1440x900`, `1366x768`, `390x844`, light and dark) plus live hosted Edge click-through identified concrete defects to fix before external release sign-off:

- **P0 bugs (`D58`-`D59`)**:
  - `P0-0` (`src/connected.mjs` L321-L326): Hosted `Ask Fabric IQ` renders the raw `AskPowerBI` JSON envelope (`Instructions`, `QueriesRan`, `Answer`) instead of parsing `Answer`, and drops valid comparative envelopes above 16,000 characters.
  - `P0-1` (`src/cad3d.mjs` L456-L468, `src/twin-stage.mjs` L555-L565): `stageEl.setPointerCapture` on `pointerdown` retargets `click` to `<svg>`, preventing real mouse clicks from selecting 3D pins on 12 twins (`01, 02, 03, 05, 06, 07, 10, 11, 12, 13, 14, 15`).
  - `P0-2` (`src/insights.mjs`, `building-twin.mjs`, `car-fleet.mjs`, `plant-live.mjs`): Inline `style="..."` attributes are blocked by `style-src 'self'` CSP (14-74 console violations per Explore view).
  - `P0-3` / `P0-4` / `P0-5` / `P0-6`: Silent Turntable no-op under `prefers-reduced-motion`, unstyled `[data-shader]` and non-clickable SVG rooms/bays on `04`/`08`/`09`, unsupported `#/<slug>/ask` and `#/<slug>/connections` deep links, and `/favicon.ico` 404.
- **P1 craft and layout (`D60`-`D62`)**: Sub-44 px tap targets (`2.15rem`/`1.85rem`), sub-11 px SVG micro-labels (5.1 px on Home thumbnails, 7-9 px on twins), duplicated surface navigation (header tabs + hero pills), wrapping 11-button 3D toolbars and missed 1366/390 fold budgets, half-empty report chart columns, SVG label collisions (`03, 04, 05, 08, 09, 10, 11, 12, 14, 15`), clipped detail tables at 1440 (`05, 07, 14`), and `Settings` drawer scroll fold (`Studio`/`Ontology MCP` below fold at 1080p @ 125% DPI).
- **P2 brief signature visuals (`D63`-`D65`, optional scope)**: Linked globe + flat corridor map (`05`), exploded axonometric floor stack flattening to plan (`09`), full causal canvas + evidence notebook (`03`), visible two-column Original vs Corrected notice diff (`13`), category mosaic (`12`), and interactive chart hover crosshairs + soft twin ground shadows.

### Local automated gate

- `powershell.exe -NoProfile -File .\scripts\check.ps1`: **858** Node tests passed, **0** failed (including `tests/d57-portal-closure.test.mjs`).
- `python -B -m unittest discover -s tests -p "*.py"`: **453** Python tests passed, **0** failed.

### Residual boundary

Independent second-presenter blind walkthrough (`R02`), remediation sprints `D58`-`D65` (especially `P0-0` `Ask Fabric IQ` envelope parsing and `P0-1` 3D pin pointer capture), and owner release sign-off (`R03`) remain before external customer release.

## D56 | Sprint closure, agent refresh and release-readiness reconciliation

**2026-12-23 · workspace `FabricAppDemos` ((workspace ID withheld)) · local `+01:00`**

This pass closes every open point that the Fabric REST API, MCP, CLI and local tests can prove. Items that need a portal user interface or an owner decision are listed separately under residual boundaries. No formal checkbox is ticked here; closure belongs to the reviewer.

### Capacity lifecycle

F64 (`F64`, subscription (identifier withheld), resource group `MSFabricDemos`) was resumed for the live checks and deployments only. Afterwards `POST .../capacities/F64/suspend?api-version=2023-11-01` returned `HTTP 202` and polling confirmed `properties.state == "Paused"` on 2026-12-23. No idle `F64` keepalive remains.

### Models and reports

| Check | Observed |
|---|---|
| `Decision` table in Direct Lake models `01`..`15` | 15/15 |
| `05` DAX | `[Forecast Coverage] = 0.8333` (5/6); `S-403` Durban `EstimateHours = null`; `[History ETA error] = 5.7604` |
| Native Power BI reports `report-01.id`..`report-15.id` in `FabricAppDemos` | 15/15 |

### Published Analysts and MCP

`scripts/analyst.py plan` validated all 15 schemas and example DAX. Draft and published definitions now include `Decision`. `scripts/analyst.py verify` returned `01 published matches` through `15 published matches`. Each endpoint was then probed in its own process with `initialize` -> `tools/list` -> `tools/call`: one grounded question and one out-of-scope request. Raw results: `d56-mcp-reconciliation.json` in the session files (not committed).

| Agent | Grounded answer (abridged) | Grounded s | Refusal s |
|---|---|---|---|
| 01 | November 2026: `U01` contributed most to the shortfall (EUR -307,667.22 vs plan) | 28.72 | 10.65 |
| 02 | December 2026: Department 23 grew 130 -> 134 despite 7 external exits | 30.10 | 9.46 |
| 03 | Warnings preceding each stop on Filler and Packing; states sequence is not proof of cause | 35.41 | 9.55 |
| 04 | `line-c` furthest below scheduled good output (1,425 short); `line-d` excluded as unobserved, not zero | 38.78 | 9.65 |
| 05 | 2 forecast-late shipments: `S-401` (42 h vs 37 h) and `S-404` (46 h vs 39 h) | 23.47 | 10.38 |
| 06 | Cocoa and Coffee price and FX contributions, 2026-12-18 vs 2026-11-30 | 43.57 | 9.57 |
| 07 | 9 qualified deployment-grade rows; Sorter v3 total variation 0.30 with labels 4/5 | 44.40 | 10.14 |
| 08 | `Central Station`: 21 eligible cars vs 25 unassigned reservations on 2026-12-15 | 32.16 | 10.14 |
| 09 | Studio 8 kWh and Lab 5 kWh during confirmed-vacant readings; Lobby unknown occupancy disclosed | 38.53 | 10.43 |
| 10 | 09:00 census: East 2, South 3, West 5 available; total unavailable because North lacks Occupied | 42.89 | 8.80 |
| 11 | Linen, Soap and Towels below zero on Days 3 and 4 | 30.46 | 9.54 |
| 12 | Lowest contribution: Delivery under Promotion, EUR -49 | 25.60 | 15.64 |
| 13 | Library: 2 offers needing clarification at knowledge cuts 09:30 and 10:30, marked conflicting | 29.55 | 8.83 |
| 14 | No `Decision` row rules out `BR-352`; the agent declined to invent a source | 54.44 | 9.93 |
| 15 | 776 good vs 800 planned (24 short); hour 9: 72 vs 100 | 45.78 | 10.94 |

Grounded answers took 23.47-54.44 s and refusals 8.80-15.64 s. All 15 refused the write, approval, forecast or personal-data request. `03` and `07` gave a reasoned refusal; the other 13 returned the generic Fabric content message. Answer text is AI-generated prose and is not itself a certified figure. Probe `14` tested an absent fact, so it shows grounding by declining rather than by a found row.

### Telemetry and OneLake (`04`, `08`, `09`)

| Projection | Observed |
|---|---|
| `F04_Facts` | 110 rows across 10 projections |
| `F08_Facts` | 230 rows across 10 projections |
| `F09_Facts` | `building-day-v1.json` with 96 frames, plus 10 wave projections of 36 rows (36 sensors in 6 rooms) |

`fabric-demo-09` still bound its telemetry button to `F09_Emitter` ((identifier withheld)) after D47. Both the deployed `UserDataFunction` (`rayfin up functions deploy --skip-build`, `DEPLOYED_FUNCTIONS_OK` in 27.6 s) and static `bindings.mjs` now point to `F09_BuildingSensors` ((identifier withheld)). No hosted button run is part of this evidence.

### Ontology and Studio boundaries

`F03_Relationships` ((identifier withheld)) uses a V2 TMDL definition (`namespaces/default.tmdl`, `model.tmdl`, `database.tmdl`). Its live `ontologyEndpoint` MCP server returned `HTTP 200` and advertised `ask_ontology`, `list_ontology_entities` and `list_ontology_rules`, which returned `{"values": []}`. V2 entity and relationship authoring is portal-only; CLI JSON authoring supports legacy V1 only. `03` therefore binds the live item with `ontologyStatus: "empty-v2"`. `05, 07, 08, 09, 11, 13` show `Model-backed relationship graph · V2 Ontology item not yet bound in Fabric`; the other experiences show `Not applicable`.

Each `Connections` panel exports the Streamable HTTP MCP URL and Entra delegated auth descriptor via `Copy Studio config`, with no secrets. Attaching tools in the private Copilot Studio draft `Fabric App Demos` is a portal picker action and was not performed.

### Local suites and Edge QA

| Command or check | Result |
|---|---|
| `powershell.exe -NoProfile -File .\scripts\check.ps1` | Exit 0, 35 Node suites (855 tests), including 9 tests in `tests/d56-release-readiness.test.mjs` |
| `python -B -m unittest discover -s tests -p "*.py"` | 453 passed, 1 skipped, 0 failures |
| `node --test tests/standalone-routing.browser.mjs` | 6/6 in headless Microsoft Edge |
| Headless Edge `Connections` on `03` (bound V2), `05` (model-backed), `01` (not applicable) at 1440 x 900 dark and 390 x 844 light | 0 page errors, 0 horizontal overflow |

`tests/d56-release-readiness.test.mjs` covers:

- `R01`: 15-item registry invariants and taxonomy counts; a valid 16th staged entry, then duplicate and invalid IDs rejected and the registry back to exactly 15.
- `R02`: auth expiry and viewer-mismatch session isolation; silent telemetry, `04` 70% OEE and `08` state-of-charge eligibility; `02` `<5` suppression, `Department 01` 116-person FTE drop and 3,070-person Enterprise zero-residual bridge; `03` non-additive RCA overlap; `05` Durban null ETA with 5/6 coverage; `06` non-mutating EUR 114 shock; `13` bitemporal `09:30 -> 10:30` cutoffs (`2 -> 1`, `4 -> 2`); `15` immutable 776-unit shift (`09:00 = 72`) across handover splits; all 7 relationship graphs; and a render, filter and `Connections` envelope under 250 ms across 15 routes.

These are deterministic local witnesses. They do not replace a different presenter following all 15 Guides on the hosted apps.

### Deployment

`fabric-app-demos-gallery` and `fabric-demo-01`..`15` were deployed (16/16), plus the `fabric-demo-09` functions. `rayfin up status --json` exited 0 for the gallery and `09`. All 16 `.webapp.fabricapps.net` endpoints returned `HTTP 401` without a token, confirming Entra protection. Signed-in browser click-through was not repeated in this pass.

### `R03` release recommendation

Ready for presenter-led internal and customer demo rehearsals on `FabricAppDemos` once F64 is resumed for a session. Residual boundaries:

1. V2 Ontology entity and relationship binding in the portal for `03` and the six model-backed graphs (`05, 07, 08, 09, 11, 13`).
2. Attaching the 15 Analyst tools in the Copilot Studio draft picker and proving routing there.
3. Interactive signed-in presenter click-through of all 16 apps, including hosted telemetry buttons and the `R02` bad-vintage, failed-client and last-good rollback drills, while capacity is active.
4. Owner release sign-off. Publication and release remain explicit owner decisions.

## D49-D55 | Visual and interaction batch | 2026-12-22

D49-D55 changed presentation and interaction only: the 3D BIM building cutaway (D49), 3D orbit twins for `04`, `05` and `09` (D50), the `08` EV depot twin (D51), CAD twins and bookplates across all 15 experiences (D52), the spatial decision shell (D53), 30 Decision and Evidence Workbenches plus Presenter Flight Decks (D54) and the design-token and hero refinement (D55). No separate verification section was recorded for them. The D56 gate above is the current evidence for the integrated result.

## D47 and D48 | Building pipeline

On 2026-12-22 the release Notebook API ran `F09_BuildingSensors` with
the inline-install Boolean and both pinned session packages. The generic
item job had failed at `%pip`. The first notebook-specific job wrote the
day but hit `ImportError` sending via WebSocket. With `websocket-client`
installed, run `S20261222T0652Z` completed. Eventhouse recorded 338 rows,
one late event and one duplicate. All 337 distinct events matched devices
across 6 rooms, 36 sensors and 3 schedules. All ten OneLake frames matched
the expected cumulative counts. Frame 10 had 29 reporting, 6 silent and
1 unknown reading. The replay matched the full 96-frame reference day.
All seven dashboard queries ran. Ten arrival buckets totalled 338, the
power chart returned 47 readings and the sensor table returned 36 rows.
The feed is bounded. Reporting drops to zero after the silence threshold.

Local changes after that run are not deployed. A final-wave R202 occupancy
reading 80 seconds behind the latest observation was accepted as live when
both its state and silence were wrong. The producer, compiled `readTelemetry`
with mocked network calls and twin now reject that frame. The expected age
is the difference between whole UTC seconds, not truncated elapsed time.
`powershell.exe -NoProfile -File .\scripts\check.ps1` passed 745 tests and
`python -B -m unittest discover -s tests -p "building_*.py"` passed 93.
These checks do not establish hosted behaviour or visual acceptance.

## D46 | Telemetry recovery

On 2026-12-21 the signed-in Plant app loaded 24 Direct Lake rows, the
13-week OEE report, 36 scenario records and the pace detail. Start
telemetry showed Waiting for Spark, then Telemetry stopped without a
wave. The corresponding notebook ran from 17:09:33 to 17:16:59 +01:00
and completed. The first and tenth OneLake projections each contained
12 rows for that run. This proves output, not delivery to the browser.
The panel discarded the receipt on a read failure. The original error
was not exposed, so the failed read cannot be attributed to permissions.

Check that after a failed read the presenter can resume the same job
at the next unverified wave without submitting a new job. Reject a
different run, domain or wave before changing the displayed snapshot.
Leaving the page ends polling. Verify a fresh wave in Plant, Cars and
Building before switching the gallery.

### Signed-in checks on the deployed D45 apps

These are partial observations, not a gallery cutover sign-off. Counts
belong to separate queries. A scenario count is not a history count.

| App | Explore | Report | Expanded scenario records |
|---|---|---|---:|
| 01 Finance | Actual EUR 1,723,483.95 vs plan EUR 1,949,687.91 | Signed close | 220 |
| 02 HR | 816 rows | Workforce movement | 33 |
| 03 Root Cause | 9 rows | Downtime Pareto | 29 |
| 04 Plant | 24 rows | 13-week OEE | 36 |
| 05 Logistics | 6 SQL journeys | 12-month arrival accuracy | 106 |
| 06 Purchasing | 3 rows | Exposure | 67 |
| 07 ML Fleet | 9 rows | Accuracy | 105 |
| 08 Cars | 16 rows | Depot readiness calendar | 90 |
| 09 Building | 16 rows | 12-month vacant energy by room type | 42 |
| 10 Hospital | 8 rows | Occupancy | 9 |
| 11 Defence | 12 rows | Stock balance | 141 |
| 12 Retail | 18 rows | Contribution | 53 |
| 13 PalaFabric | 8 rows | 24-month service conflicts | 17 |
| 14 Spare Parts | 2 rows | Seal A: 18 days of cover against 20 in 2026-12 | 120 |
| 15 Kanban | 8 rows | 13-week shift throughput | 64 |

Finance opened directly. Embedded reads in the Fabric portal do not
prove that the corresponding direct links work. Cars, Building, Spare Parts and
Kanban also opened their detail tables, Guide and Explore again.
Verify each direct route and return link separately before cutover.

## D45 | Direct viewer regression

On 2026-12-21, opening 05 directly in Edge after signing into the
protected site failed at the SQL authentication stage twice. Opening
the same item in the Fabric portal returned six journeys and the
arrival accuracy report. Neither result proves a `demo05` model read.

The installed provider's `initEmbeddedAuth` returns null outside an
embedded host. The old client treated that as a refused handoff even
when the SDK had restored a named viewer. The top-level regression
reproduced that refusal in `tests/finance-client.test.mjs`. A null
handoff inside a frame must still fail even with a stored viewer.

The SDK uses `unknown` when it cannot identify the viewer. Before the
correction, both new `tests/sign-in.test.mjs` cases resolved instead of
rejecting: one restored session and one interactive result matching the
stored session. The other 14 checks passed. A matching placeholder does
not establish identity.

After the correction, `powershell.exe -NoProfile -File .\scripts\check.ps1`
exited 0 with 645 passes across 26 suites, including both regression cases.
The local, Finance and connected packages built successfully. For 05 the
CLI's item, workspace and hosting URL matched the original deployment
registry and the item was in the expected workspace folder. This is a
pre-upload check, not evidence that a viewer can read the model.

The packaged Edge checks reached the SDK popup with the window blocked.
The UI tests use scripted sign-in success to check month and draft
retention and require a separate action to submit Ask or start telemetry.
Neither proves a hosted sign-in. The browser-only history and rehearsal
exports passed in Edge at 390 x 844 light and 1440 x 900 dark using
`scripts/preview.mjs --qa`; importing those exports in Node is not a
browser test.

Run the D44 gates below. For each protected child, check direct Explore,
Report > Explore scenario, Detail, Guide and return navigation. For 01
check a signed close. For 05 check SQL and the separate model comparison.
For 04, 08 and 09 distinguish an actual new event wave from the replay.
Recheck embedded access, keyboard sign-in, cancelled sign-in and retry.
Do not retry a submitted job when its outcome is unknown. A management
status or HTML response is not a successful viewer query.

## D44 | Standalone apps | Local checks

`powershell.exe -NoProfile -File .\scripts\check.ps1` passed 594 tests.
`python -B -m unittest discover -s tests -p "*.py"` passed 359 with the
same lazy-table skip as D43. All three D43 package commands succeeded.
`node --test tests\standalone-routing.browser.mjs` passed six Edge checks
using local responses, including 390 x 844 light and 1440 x 900 dark,
legacy links, framed navigation, child boundaries and return navigation.
These are not signed-in tests.

Before changing the gallery, verify all 15 protected URLs, folder and
connector identities, signed-in scenario reads (including `demo05`),
Logistics SQL and the three scoped telemetry functions. If any check
fails, keep the old gallery live. Reconcile partial creates against the
private registries before retrying. Switch only the gallery static files,
preserving its item and services. Restore the prior protected static
bundle if navigation fails.

## D43 | Expanded scenarios | Local checkpoint

From the task worktree:

- `python -B -m unittest discover -s tests -p "depth_*.py"`: 350 passed,
  one skipped (15 has no table large enough for the lazy-table case).
  The original commodity bridge picked different evidence on tied effects
  across Python hash seeds. Sorted contract lines now give stable keys.
- `powershell.exe -NoProfile -File .\scripts\check.ps1`: 569 passed.
  `node scripts\package.mjs` succeeded without flags, with `--finance`
  and with `--finance --lakes`. No separate linter or benchmark configured.
- `node --test tests\depth-view.browser.mjs`: four Edge checks with a mock
  connector. All 15 disclosures at 390 x 844 light and 1440 x 900 dark,
  plus keyboard selection, baseline, reset and retry. Not a hosted check.
- Read-only `depth-plan`: 162 tables, 5,063,290 rows including 1,132
  decision comparisons. `depth-model-plan` resolved 15 existing models.
  The Logistics baseline had five known estimates in six shipments.
  Durban had one shipment and blank coverage, so the chart omitted it.
  The approved correction is 0% there, not a zero-hour ETA.

These checks do not establish publication, Spark readback, model framing
or signed-in gallery behavior.

### D43 live gates and recovery

1. Run `depth-plan` and `depth-model-plan` from the configured root with
   the task copy of `scripts/lake_demo.py`. Stop on a mismatch. The compiled
   seed cell is about 233 kB. `depth-seed` must read back the saved source
   exactly and confirm no previous job before submitting once. Service
   acceptance, not an assumed size limit, gates submission. After the
   15-minute polling window use `depth-status` on the same job, not a retry.
2. Stop on failed or partial readback. Compare the job and the affected
   Delta tables with the plan. Never append to, delete or replace a partial
   table. Preserve the failed version and seek approval for a new version
   and corresponding model binding. Do not frame unverified data.
3. Check 05 first. Verify the existing coverage baseline, correct only
   the measure, read back, add Decision, frame and compare all rows. If
   interrupted between writes, inspect the correction backup and current
   definition first. A corrected measure needs no second correction.
   For empty or ambiguous markers, inspect Fabric operation and job history,
   model definitions and refresh IDs against the backups. Stop for manual
   reconciliation, never clear markers or blindly retry. Run `depth-verify`
   for every model before publication.
4. Before updating the gallery, use the current signed-in hosted connector
   `demo05` for the actual bounded Decision query. Require 106 matching
   rows. Stop on HTTP 500, unavailable access or mismatched data. A direct
   Power BI query or a successful D38 SQL read is not this gate. Exercise
   all 15 hosted disclosures after the protected update.

## D42 | Local Executive ledger | 2026-12-21

An independent calculation checked 1,200 selections: 24 months, five
region choices, five channel choices and two period modes. Unit and
account sums matched signed contribution. Unit volumes matched processed
value and net fees divided by processed value matched yield. Account
6490 contributed EUR -357.50 only in scopes containing East Partner in
November 2026. December 2024 year to date includes 11 supporting months
before the first selectable close.

The complete local gate passed 527 tests. All 13 focused Edge checks
passed, including keyboard drill, period changes and reset at 390 x 844
and 1440 x 900 in light and dark. The reset checks caught an event
handler iterating the button instead of the filter indices before the fix.

Independent review closed D42 after restoration to `af382cd`. Doubling
actual payment volume compiled and initially passed because the derived
yield changed with it. The November check now pins both figures to the
reviewed example. It failed on the mutation and passed after restoration
(12/12 focused, 527 overall). The source hash matched the checkpoint.

The connected control check uses a local model double. No Fabric data,
published Power BI report or Analyst answer was changed or verified.

## D41 | Local Executive Briefing | 2026-12-21

The local gate passed 509 tests. Nine Executive Edge checks passed. The
keyboard flow switched Approved to Original, filtered Payroll, then restored
All and Approved at 390 x 844 (both themes), 1280 x 600 (light) and
1440 x 900 (dark). The narrow layout uses a signed bridge table; the account
trail scrolls independently. November actuals stayed at EUR 22,812.88.
The connected control contract was checked locally, not against Fabric.

Independent review closed D41 at `cbc0658`. Using Approved amounts for
Original compiled but failed the two archive tests. After restoration,
all eight file hashes matched the checkpoint and the reviewer reran
the focused suite successfully (53/53).

## Gallery connector routing | 2026-12-20

Edge recorded HTTP 200 for runtime configuration and HTTP 500 for the
static-origin Logistics GraphQL request. Rayfin 2.1.0 reproduced the missing
regional backend prefix for both connector types with an empty base URL.
The control plane reported a distinct regional BaaSService URL. This
demonstrates a routing difference, not the cause of the server exception.
Routing and console diagnostics failed before the change. The Node 24
local gate passed 500 tests after it. After the protected static update,
the presenter reported successful access through the Fabric item link
and no further HTTP 500. This does not verify every hosted route.

## D38 logistics SQL preflight | 2026-12-20

The hosted `demo05` connector returned HTTP 500 even on a constant query. With F64 active, the gallery subscription's SQL and Power BI reads matched all six Journeys rows and all 96 History rows joined to Dimperiod and Dimcategory, including null estimates. The live model had no security roles. The gallery and SQL endpoint each listed only the same workspace administrator. This does not prove access for another viewer. Recheck permissions and model restrictions before expanding access.

## D37 industry pages | 2026-12-19

Rayfin `up staticapp deploy --skip-build --json` returned success for the existing protected gallery. The 37-file static package resolves all 30 new routes, retains all 15 model and published Analyst bindings, and excludes preview fixtures. No Functions, access or model changes.

Node 24 combined gate: 414 passed, exit 0. After the final two-decimal formatting change, 46 affected scenario and packaging tests passed. Edge smoke: 77 cases passed, including 60 local interactions with changed numerical evidence at 390 x 844 light and 1440 x 900 dark. Screenshots and records: `dist\industry-pages`. A separate sweep exercised 107 control combinations with local inputs restricted to the fields each view requests. S-403 has no morning ETA; 47 h in the evening minus 44 h promised gives 3 h late. Local checks do not prove authenticated model reads, all keyboard flows or emitter starts.

## Sprints 6-8 | 2026-12-19

2026-12-19 18:31 +01:00: with F64 Active, the presenter clicked Start telemetry once in Plant. The screenshot showed "Telemetry stopped" without a wave. F04_Emitter history before and after contained only the original completed job (identifier withheld). No new submission was visible. Do not count this as a successful hosted run. The hosted HR Explore view also reported a model read failure. Neither error establishes a permissions cause. No retry or permission change made.

Follow-up: OneLake catalog search for `Analyst` filtered to `DataAgent` returned all 15 exact workspace item IDs, including `01 Analyst`, with no continuation. This proves discovery for the project CLI identity, not the Studio picker. The RCA ontology advertised `ask_ontology`, `list_ontology_entities` and `list_ontology_rules` (HTTP 200). Discovery alone proves no binding. No metered ontology question was sent. Studio requested account selection, and Fabric and the protected app requested sign-in. The Node 24 gate passed 412 tests (exit 0). F64 returned to Paused.

Protected static deployment (identifier withheld) succeeded (32 files, 2.2 MB). All 15 staged MCP addresses were distinct and matched their Analyst IDs. The local gate passed 412 tests including the relationship grouping and unknown ETA case. The hosted portal displayed the HR guide. The standalone page required sign-in and blocked pop-ups. The presenter confirmed Ask and all three feeds. Two job-history reads found only the earlier author job for each emitter, not new button runs. No duplicate jobs submitted. Full hosted route, theme, viewport and keyboard checks remain open.

15/15 published definitions and `publishedDescription` values matched the intended agents. All 15 endpoints answered authenticated MCP questions. For June 2025 West, 33,020,930 actual cents less 35,459,852 plan cents equals -2,438,922 cents, matching the Finance answer. The first 03 question failed to retrieve events; a scoped Filler question returned Heat spike (-14), Pressure drop (-4) and Interlock (-1). HR refused individual pay. Other returned numbers and all other refusals were not independently reconciled.

`F03_Relationships` exists in the 03 folder. The new ontology editor opened in a separate frame without accessible controls. No entity bindings were verified. Six other items were not created. The Studio `developer` environment contains a private draft. Tools > Fabric IQ Data MCP opened the catalog but the presenter could not find `01 Analyst`. No unrelated tools were substituted. See [Microsoft's tool instructions](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-microsoft-copilot-studio-tool) (2026-12-01).

After sign-in and resume, Fabric opened the correct RCA item. Only portal navigation was accessible, not the embedded editor. Desktop automation of the host was blocked. Studio still showed an account picker and the gallery a sign-in screen at last observation. F64 was paused again.

2026-12-19 16:40 +01:00 follow-up: the existing signed-in portal showed the dark gallery home with 15 results. The Studio draft showed an unfiltered data-agent picker. The RCA editor explicitly showed no entity or relationship types. Complete job histories for 04, 08 and 09 still contained one completed author run each. No new run submitted. The embedded controls were not accessible for interaction. Presenter checks deferred.

## Sprints 1-5 | 2026-12-19

Rayfin updated the existing protected AppBackend, static site and Functions. The authenticated endpoint returned HTTP 200. The initial connector step warned about missing project-level TypeScript configuration. With the solution referencing `functions`, compilation succeeded. Connector apply reported 0 applied, 16 skipped, 0 failed: the 15 semantic models and Fabric IQ do not use generated SQL dialect configurations. This is not proof of a hosted AI answer.

Rayfin CLI queries returned 24 distinct nonblank Finance months plus a blank member, 816 HR rows and 72, 104, 96, 72, 72, 48, 96, 96, 72, 72, 96, 72 and 78 history rows for 03-15 respectively. The app decoders accepted 02-15. Model 07 uses the corrected history_v2 fact. All 15 workspace Analyst definitions matched their drafts. No agent was published.

Author runs produced ten projections each for Plant, Cars and Building (110, 230 and 114 raw rows respectively). Each included a duplicate and a late event. These runs did not exercise the app identity. Browser canvas reads and screenshot timed out. Hosted route interactions, viewer sign-in, Fabric IQ answers, button-triggered runs, app access to OneLake, keyboard, viewport and theme checks remain unverified. No new ontology was verified.

The combined local gate passed 411 tests. After the busy-job handling change the staged Functions build and both packaging tests passed. The connected module ships inside `briefing.mjs`; the protected stage adds `bindings.mjs`. No local scenario fixtures ship in this stage.

## V1 connected gallery | Direct Lake

The existing Fabric app loaded in the signed-in portal with 15 results. All 15 Rayfin `executeQuery` calls succeeded from the bound project. Finance returned 24 periods. The deployed decoder accepted these row counts in order from 02 to 15: 816, 9, 24, 6, 3, 9, 16, 16, 8, 12, 18, 8, 2, 8. HR calculated 116 people at the initial selection, Plant flagged Line 01 and Kanban totalled 776 good units. The initial HR CLI error was a request file outside the bound project, not a model failure. Use project-relative input and `--output-file` for complete results.

`git diff --check` and `powershell.exe -NoProfile -File .\scripts\check.ps1` exited 0. The connected checks exercised the connectors and calculations, not individual hosted screens. The browser exposed only the portal controls outside the embedded gallery and desktop automation was blocked. Hosted HR month changes and Plant replay remain unchecked.

## 2026-12-19 | V1 integration

Local browser, 848 x 974 CSS px, dark theme: changed the first selector and inspected the second record on 01-13. On 14 reached the EUR 96 proposal; on 15 created K-104. The local 01 case uses the separate sample, not a signed-in query. `powershell.exe -NoProfile -File .\scripts\check.ps1` exited 0 with 322 passes. The existing protected Rayfin app accepted the finance-enabled package and `up status` reported deployed and authenticated. No new capacity was started. No new semantic models, agents, streams, ontologies or external workflows were deployed. This is not coverage of all themes, devices, failure paths or connected flows.

## E02 protected seed, 2026-12-18

D30 covers the synthetic seed and five-person disclosure rule. Opening
maps each active baseline key to a department before the first movement.
This preparation data must never be served by the gallery or its agent.
The empty generator failed 17 of 36 checks. Expected closing headcount
is 3,000 + 24 x (30 - 20) + 4 x 30 = 3,360. The 864 transfers do not
change enterprise headcount. Generator verification does not establish
that the disclosure, reporting or hosted access gates have passed.

The original stable cohort's department gained five hires. A whole-team
check failed before the correction. Replaying D01 at 2025-06-30 and
2025-07-31 showed the same 116 keys, with closing FTE falling from
110.75 to 108.25. Ten contracts lost 10 hours each, or 100 / 40 = 2.5
FTE. Node 24.24.0 passed 38 HR checks and 179 overall. The sorted compact
JSON seed SHA-256 is `dda3e590324eb905939b89d7f53c4a6ee637e9804938418bf71dd686e59a5f6d`.

Sol closed the local seed only at `57841da`. Three compiling mutations
failed four checks: initial hours mix, monthly hires, final headcount and
stable department membership. Restoration matched the pre-mutation CRLF
source SHA-256 `FC595503255DCDA8443DCF6FA8539266C20C58485267A67798206BE5B045A3D9`.
All 38 seed checks and the full local gate passed again. Five department
months showed growth despite exits. The smallest observed monthly directed
transfer pair had six contributors, so the seed alone cannot prove that
small pairs are withheld.

## E02 protected monthly replay

The interface stub failed 14 of 17 checks. The three passing checks used
the seed alone. The first implementation passed those 17. Independent
contract intersections with [2025-01-01, 2027-01-01) gave 2,321,520
person-days and 83,499,520 FTE-day ticks across 77,424 monthly allocations.
With no overtime supplied, base of 50,099,712,000 cents plus employer
charges of 16,699,904,000 cents matched 66,799,616,000 cents in replay.
The small fixture separately checks that two transfers on one day pay
1,500 overtime cents once to the final department.

Additional probes exposed a date alias overwriting overtime, an empty
list treated as no overtime, monthly cost exceeding signed BIGINT and
malformed reference types escaping as TypeError. Ten regression cases
failed before correction. After rejecting noncanonical dates, invalid
types and out-of-range amounts, all 31 focused checks and 210 local
checks passed on Node 24.24.0. A separate 9999-12-31 probe accepted
2^63 - 1 cents and rejected one cent more. This stage does not publish
person-level rows or establish disclosure safety.

Review found a transfer on the old spell's exclusive end before an exit
and same-day rehire. That case failed while the prior-day control passed.
After enforcing the transfer boundary, 33 replay checks and 212 local
checks passed with no skips. The new department alone receives the
1,700 overtime cents on the rehire day.

Astra closed local replay only at `b0afcdd`. Four simultaneous compiling
changes doubled overtime, added a snapshot tick, bypassed the cost limit
and allowed a transfer on the exclusive end. Six checks failed. Restoring
the checkpoint returned 33/33 focused and 212/212 overall with no skips.
The clean working files matched the reviewed SHA-256 values:

- `hr_close.py`: `4206F98646D0E8224C65EA7AA701E3C402C56E1F51668C4C0B3078A85280AD12`
- `hr-close.test.mjs`: `AFD70A6AB78F0B5641118B0E0F9F0CC6C0C8F677EB1264103828DC7A933192CF`

## E02 department reconciliation

All 34 bridge checks failed against the empty interface. As an independent
control, adding movement endpoints to the original department totals through
2025-12 gave 3,180 people. Division totals V1 through V6 were 508, 504,
520, 571, 555 and 522. Reclassifying the same departments under 2026-01
boundaries gave 541, 540, 512, 518, 542 and 527. Twelve departments changed
division. Both lists sum to 3,180 before any January movements.

Removing the baseline and repeating a January hire under a different move
ID and sequence incorrectly raised hires from 30 to 31. Checking only the
last destination missed the impossible chain. On Node 24.24.0, two duplicate
hire cases and two malformed movement kinds failed (35/39 passed). A hire,
exit and rehire without a baseline remained valid.

Reversing the full movement chain from the close when opening evidence
is absent now rejects both duplicate hires without inferring an opening.
All 39 bridge checks and 251 local checks passed. All 816 month/path
balances reconciled, including the division totals above. Reversing the
input order of periods, paths, movements and snapshots produced the same
results by month and path. These are protected counts, not viewer data.

Astra closed local reconciliation at `b48ee7d`. Three simultaneous
compiling changes counted internal transfers as inbound, counted repeat
departures as distinct people and skipped reverse validation. Ten checks
failed. Restoration matched the reviewed hashes and returned 39/39 bridge
checks and 251/251 overall with no skips.

## E02 headcount disclosure

Seven checks failed against the empty projection. Only the 24 reporting
months are candidates, not the opening baseline: 24 x 34 = 816 scopes
and 816 x 6 = 4,896 headcount cells. The threshold applies to distinct
people, not event counts. This projection does not certify hours or pay.
Across the synthetic reporting months, 156 of 1,596 observed department
and contract-band groups had fewer than five people, spanning 23 months.

The first projection left a four-person transfer recoverable by subtraction,
accepted an incomplete month and treated a previous boolean as integer zero.
Three of 11 checks failed. After correction, 11/11 focused and 262/262
local checks passed. Two earlier full runs failed intermittently, one in
the ledger suite. The cause was not isolated. The synthetic seed returned
4,896 available headcount cells. Each direction independently matched
144 monthly transfer pairs and 864 events, not 1,728 separate transfers.
Small-pair suppression was exercised on separate fixtures. No Fabric
publication, agent permissions or cross-channel checks are implied.

Review exposed embedded synthetic person keys in path metadata and
iteration of unbounded previous-edition keys. Three new cases failed
before correction. The corrected projection rejected an embedded key
in a full-seed label without echoing it. All 14 focused checks and
265 local checks passed with no skips.

Astra closed the local headcount projection at `35799cf`. Five simultaneous
mutations changed the threshold, disabled complementary pair suppression,
accepted incomplete months, treated false as zero and missed embedded keys.
Eight checks failed. Restoration matched all reviewed hashes and returned
14/14 focused and 265/265 overall. This does not certify payroll disclosure.

## E02 department contract mix

At `35799cf`, across 25 closes including the baseline, 144 of 1,800
department-band groups were empty and 156 had one to four people.
The new checks failed twice in 37 replay tests. D31 changes the synthetic
mix, not the disclosure threshold. The original 2,184 movements have
canonical SHA-256 `20a3401ec57949b721d76e95cca2c92bd0850598f19e5365332c1eae253c2f56`.

After rebalancing, each of the 1,800 groups has at least six people.
The movement digest and the original 70/20/10 opening mix are unchanged.
For all 600 month/department keys, summed snapshot ticks and monthly
employment ticks and cents matched the original aggregate SHA-256
`ccda751a2b6246dffa35fdc2136b78803a79b070ccf168ad7bfd9fbc33bf4ac3`.
The new sorted compact seed JSON SHA-256 is
`001077096090253778c6393e6472cbdece829abd572edaf26129474fd515d93c`.
All 37 focused checks and 269 local checks passed without skips.

Astra closed D31 at `ca2112c`. Reducing the swap count to four left 144
groups below five. Changing one movement ID broke the ledger digest.
Restoring both changes matched all four reviewed hashes and returned
37/37 focused and 269/269 overall.

## E02 FTE and employment cost

The empty metrics interface failed 40 of 41 checks. Only the interface
shape passed. Before overtime, D01 held 116 people in both months:

| Month | 40 / 30 / 20 h contracts | FTE-day ticks | Average FTE | Base plus charges (EUR) |
|---|---|---:|---:|---:|
| 2025-06 | 101 / 9 / 6 | 132,900 | 110.75 | 1,063,200 |
| 2025-07 | 91 / 19 / 6 | 134,230 | 108.25 | 1,073,840 |

Divide ticks by 40 and the month's calendar days. July has one more
day, so monthly cost rises even though average capacity falls.

Two initial checks used the small fixture's enterprise ID `E` rather
than the generated `ENT`. Correcting the lookups gave 41 passing checks.
Five further cases failed: missing payroll coverage, sibling and adjacent
band disclosure, the reserved `ALL` band and an embedded person key.
The last probe put the key in 816 projected cells before correction.

After correction, 46 focused checks and 315 local checks passed without
skips. The rebalanced seed produced 816 scopes, 13,056 available cells
and 288 directional pair rows. All scopes reconciled closing ticks to
contract counts and cost to base plus charges plus overtime. Enterprise
cost of 66,925,624,910 cents includes 126,008,910 cents of synthetic
overtime exactly once. D01 overtime rose from EUR 1,531 in June 2025
to EUR 1,589 in July. This is an illustrative schedule, not evidence
that reduced hours caused overtime. No Fabric publication was tested.

Review found that renaming or reparenting a department could expose
34,700 July day ticks and 1,100 closing ticks. With 30 people and a
last-day change, (1,200 - (34,700 - 1,100) / 30) / 20 reveals four
prior part-time contracts. Suppression now follows the department
through each month's hierarchy. Two metadata fixtures initially omitted
the key they tested. Both now verify the person and contract references
before testing rejection. A separate full-seed label probe rejected an
embedded nonstandard person key without echoing it. All 53 metrics checks
and 322 local checks passed with no skips.

## E01 family ledger, 2026-12-18

The exact browser queries ran via Rayfin CLI against Direct Lake under
the developer identity. For 2026-11 Costs, 96 unit/account rows reconciled
to -77,482,116 actual and -44,040,350 plan in cents. The signed difference
of -33,441,766 cents matched an independent sum of 192 generator balances.
This is a family variance, not the headline across all six families.
It does not prove a hosted viewer session.

Node 24.24.0 passed 141 cases, including 16 ledger checks. The local
546 x 974 browser used an in-memory CLI snapshot, never packaged. In dark
mode Costs > North > U01 > ACC36 showed a EUR 320,000 one-off charge
against zero plan and both source references. In light mode changing to
East then U11 retained focus and showed six accounts. A failed reload
cleared the ledger. Fixed the selected region foreground and verified
East in light mode. Wide-screen drill QA and hosted sign-in remain open.
Rayfin updated the existing item with zero skipped connectors. It reported
three warnings whose text was not retained. Endpoint health returned 200.
Sol closed only the local ledger slice at `a64bfc6`. Removing run and
budget guards compiled but failed three assertions. The tester verified
the original reader hash, clean diff and 16 passing cases after restore.
The restored full gate passed 141 cases.

## F03 connected gallery, 2026-12-18

The empty loader failed four lifecycle checks and never started the fifth
read. The navigation check now has a three-second timeout. The first
`--finance` package left the switch off. The connected package must enable
the route without embedding destination IDs or changing the offline package.
The original deployed site's 24 assets matched the illustrated shell.
Rayfin's dry run selected the recorded deployment with only `finance`,
no new workspace or capacity assignment and no warnings.

The in-place update returned success. Status confirmed the same item
and workspace. The final Node 24.24.0 gate passed 125 cases after two
intermittent Python subprocess failures during parallel browser checks.
The unchanged ledger test passed in isolation. Sol approved the local
checkpoint, not task closure. Edge exercised selection and open-month
recovery with a local fixture, not a viewer session. The browser run
was stopped after hanging; final layout and live reads need confirmation.
Sol closed the local slice at `f898769`. Removing the ready guard and
disabling the finance switch caught late disposal, stale month and package
failures. Both checkout hashes were restored. After a parallel packaging
timeout the serial focused run passed seven cases and the unchanged
Node 24.24.0 gate passed 125.

## F03 embedded viewer boundary, 2026-12-18

The SDK harness replaces the Microsoft imports at bundle time. Before
the handoff implementation, 37 cases failed on the old key-only factory.
Four more cases exposed an authenticated anonymous session, a missing
user and a viewer change before or during a read. A signed-in flag alone
does not identify the viewer who requested the result.

Sol reproduced a cleanup exception masking a sign-in failure. The test
harness reproduced the unsafe diagnostic during explicit disposal and
after both a rejected handoff and an empty session. See [Lessons](LESSONS.md).

Sol closed the local viewer client at `dfb50c8` only. Removing the anonymous
and post-query checks and rethrowing the SDK cleanup error compiled but
failed four of 45 cases on Node 27 alpha: anonymous access, disposal or
viewer change during a read, and unsafe cleanup diagnostics. After restore,
the source and tests matched Git after LF normalization and both original
CRLF checkout hashes matched. On Node 24.24.0 all 45 focused cases and
119 full-suite cases passed. The minified browser ESM was 344,395 bytes.

The offline checks cannot establish that a hosted viewer receives the
intended identity. Use [the embedded checks](DEPLOYMENT.md#embedded-finance-prerequisites)
before claiming a live app connection. Do not use a CLI session instead.

## F03 finance reader, 2026-12-18

The first reader query returned HTTP 400 because `[run_id]` is not a
measure. Read `SELECTEDVALUE('Period'[run_id])` at the selected close.
The corrected query against `01 Measures Direct Lake` returned six
November 2026 families. Reshaping the Power BI JSON response to aligned
SDK columns and rows gave 172,348,395 actual cents, 194,968,791 plan
cents and a signed gap of -22,620,396 cents. The separate model verifier
also matched 23 closed months, one open month and six bridge steps.

Node 24.24.0 passed 74 offline tests. The minified browser ESM bundle
of `src/finance-client.mjs` built in memory at 335,820 bytes. This is not
a hosted app test. Rayfin connector registration, browser authentication,
Arrow decoding, ordinary viewer access, denial and recovery remain unproved.

Sol closed the local reader slice at `3fd0d99`. Replacing the period lookup
with `[run_id]` and removing the mixed-run check preserved JavaScript syntax
but failed both intended tests. The tester confirmed the original reader
SHA-256 and 74 passing cases after restoration. A staged Rayfin `finance`
connector restricted to delegated `executeQuery` returned six November
families and the same signed gap through CLI invocation. The restored reader
rejected the open December 2026 result. This CLI path uses the developer's
identity, not a hosted viewer session.

**Sprint 0 · 2026-12-17 · readiness and proposed product gates**

## F02 manufacturing rehearsal regression

Start `node .\scripts\preview.mjs --qa` and open the printed loopback URL in a fresh tab on Home. Run `await (await import('/tests/rehearsal.browser.mjs')).verifyRehearsals()` in the browser console. Expect `Both rehearsals passed`. The module restores both tab storage entries in `finally`. It is not shipped. The offline gate checks syntax, not browser behaviour.

Against `7a83502`, the browser checked invalid storage recovery, role restrictions, approval invalidation, timeout recovery with one submission and receipt, incomplete shift data, handover, verification, unchanged 72 units and reset. Changing the stock deduction from two to one failed at the EUR 96 split assertion. The original source hash was restored and the original preview passed twice. Node 24.24.0 passed 60 offline cases. These are scripted local examples, not proof of Fabric authorisation, shared state, ERP connectivity or release readiness.

## F01 readiness

**Partial, not cleared for release.** Initial observations at 2026-12-17T11:57+01:00, followed by the [D22](DECISIONS.md) build authorisation. Configuration and workspace binding remain local and ignored.

| Observation | Evidence and limitation |
|---|---|
| Initial tooling at 2026-12-17T11:57+01:00 | Windows PowerShell 5.1, Git 2.56.1.windows.1, Node v27.0.0-alpha.0.0.0, npm 12.1.0 and Azure CLI 2.94.1. Node is a prerelease, not an approved Rayfin runtime. `fab.exe`, `rayfin.cmd`, `docker.exe` and `pwsh.exe` not found on PATH. No installation during this initial inspection. |
| Identity | `az account list` matched exactly one enabled default subscription and tenant from the local configuration. No account switch. CLI access does not establish developer, viewer or publishing rights. |
| Capacity | `az resource list` scoped to the subscription and `Microsoft.Fabric/capacities` found one matching name. Fabric `GET /v1/capacities/{id}` matched the configured name, F64, Active. `az group show` confirmed the configured Azure group exists in the same region but is not the capacity's group. Do not assume it is intended for gallery resources. |
| Initial workspace discovery | No unambiguous gallery match. Existing workspaces were not reused. |
| Provisioning and readback | At 2026-12-17T12:31+01:00 the local `gallery-probe.py check-lakehouse` returned 0. The default CLI profile had changed. Explicit subscription and tenant validation without switching accounts confirmed one bound Fabric-App-Demos-Gallery on the active configured F64. Verified 14 root folders, two items, zero notebooks. `01 Executive Briefing` holds `F01_Facts` with default schema `dbo` and SQL endpoint provisioning status `Success`. This is not a data query. |
| Native tooling | Private Windows ARM64 Node 24.24.0 and Rayfin CLI 2.1.0 run locally. `login status --json` reported a keychain error, not a verified identity. No interactive or plaintext fallback. Connector inventory lists semantic model, SQL analytics, SQL database, warehouse and Fabric IQ MCP, not Eventhouse. This limits this CLI probe, not necessarily other versions. |
| Pending | Viewer and restricted identity, native access, preview eligibility, tenant settings, licences, external processing consent, rights, retention, spending ceiling and owners. Confirm before affected probes. No agent calls or changes to tenant settings. Retain the dedicated workspace for further probes. Do not delete shared capacity or existing items as rollback. |

Bootstrap checks: `powershell.exe -NoProfile -File .\scripts\check.ps1`. Before exclusions and staging the suite returned 1 (two failures: local config not ignored and missing tracked files). Isolated no-suite, empty-module, passing and failing fixtures returned 1, 1, 0 and 1 respectively. Build, lint, release and benchmarks are not applicable until application tooling exists.

For testers, owners and reviewers. Can someone reproduce each claim, show where it fails and restore a known-good run? Local bootstrap and metadata reads do not prove any product gate. Research examples are arithmetic expectations. No task is closed.

## F02 local gallery probe

Before the catalogue expansion, a compiling search mutation (`every` to `some`) failed the missing-term test. Removing the North charge failed the single-posting witness. Restoring the original files returned SHA-256 prefixes `348D11739368222A` and `4F5803957CF26740` respectively. Both local gates returned 0. These checks do not close F02 or F03.

On 2026-12-17 the authorised F64 was resumed from Paused. The gallery workspace was renamed in place to FabricAppDemos and verified against the original workspace ID and capacity. Added `14 Spare Parts Assistant` and `15 Manufacturing Kanban`. Readback found 16 unique root folders including Gallery, two items, no notebook and a successful Executive SQL endpoint. Folders alone are not deployments.

On 2026-12-17 the browser canvas at 1280 x 720 showed 13 cards. Searching `fleet` returned 07 and 08; Mobility narrowed the result to 08. An unmatched search returned zero and Clear restored 13 and focused Search. Manufacturing returned four, adding Finance left one, and Defence returned two. `#/%ZZ/guide` showed Page unavailable and offered Home. Browser Back from Guide restored the search and originating link.

In light and dark modes all 13 Guide routes showed five sections, Explore reported unavailable and Connections opened. No horizontal page overflow on those Guides. At 629 x 729, both themes showed two fleet cards, the five-section Connected Car Fleet Guide and unavailable Explore. Home restored `fleet` and focus to Guide 08. The document measured 615 CSS px wide. The preview was restarted on a new loopback port after interruption and all seven asset lengths matched disk.

After the photographic refinement at 580 x 729, all thirteen covers decoded. The first card measured 173 CSS px high and the page width was 566 CSS px. Light and dark captures showed two complete cards and the start of the third. Tags > Finance returned three. For the history regression, start `node .\scripts\preview.mjs --qa` and run `await (await import('/tests/history.browser.mjs')).verifyHistory()` in the fresh Home page. Fleet + Mobility, Guide 08, Home, Clear, hospital, Back twice previously returned hospital without Mobility and focused the count. The corrected build restored fleet, Mobility, one result and focus on Guide 08. The test module is excluded from the deployment package.

These scripted browser interactions do not prove keyboard-only use, screen reader behaviour, all breakpoints, reduced motion, complete screenshot coverage, actual source loading or native hosting. No model, agent, permission or streaming assertion follows from the local preview.

## F03 Executive Briefing seed fixture

Local generator only, 2026-12-17. Run `node .\tests\ledger.test.mjs` with Python 3 on PATH. The same generator is intended for a Fabric notebook; the browser must not load it or its output. No notebook, Delta write, model refresh or delegated query is proved by this fixture.

The initial candidate failed six independent checks covering versioning, timestamps, source identity, processed growth and regional fee/cost direction. A further witness found 752 nonzero postings in the supposedly one-off account. With a zero baseline and one North Retail posting, the local gate returned 0 (three bootstrap and thirteen ledger tests). The run has 24 periods, 16 units, 36 accounts, 27,072 signed balances and 752 separate processed values. December 2026 is open with plan only.

November 2026: EUR 1,949,687.91 plan versus EUR 1,723,483.95 actual, a shortfall of EUR 226,203.96. Removing the single EUR 320,000 charge would put contribution EUR 93,796.04 above plan. Net fees rose while blended yield fell from 22.48 to 22.10 basis points. These are synthetic reconciliation targets, not live results.

## Evidence matrix

Keep one row per task and revision with UTC run ID, Central European observation time and offset, tool versions, environment class, fixture digest, exact commands and exit codes, expected and actual output, proof references, skips, reviewer and unresolved decision. Never store credentials or raw private prompts. For release require these independent counts, not a single green summary:

| Gate | Required evidence | Present status |
|---|---|---|
| G1, G7 | Full Home search/facets, Back, isolated preview failure and sixteenth-entry rollback to fifteen | Not run |
| G2, G3, G9 | 15 witnessed end-to-end flows, 15 independent Guide walkthroughs, 15 changed-source traces; real stream arrival and recovery for 04 and 08 | Not run |
| G4 | 15 scenario folders, 15 distinct semantic models, 15 distinct agents, 7 physical ontologies under D20 and matching item inventory | Not run |
| G5, G6 | 15 native Ask, 15 Studio and 15 direct agent MCP successes with corresponding refusals; 7 separate ontology reads and denials. Verify imported safe configs and metadata access | Not run |
| G8 | All approved gates, independent review, rights, cost, supported client, rollback and explicit release decision | Blocked pending approval and evidence |

## Test design

1. **Reconcile first.** Verify keys, ordering, seed, counts, units, active dates and denominator on a tiny hand fixture in each brief. Compare real generated Fabric records with model results, displayed numbers and AI scope. Verify exact unrounded totals before display tolerance. Check the [research counterexamples](RESEARCH.md) against the chosen brief conventions, not a different illustrative population. Preserve expected outcomes before implementation.
2. **Prove real change.** In an approved isolated run, record source, model and UI cutoffs before and after a controlled change. For a stream trace sequence through producer, ingestion, saved query, provisional display and sealed model. Include duplicates, ties, out-of-order arrivals, a late correction, silence, clock skew, a stopped producer, replay and two sessions on different runs. A moving browser clock fails this test.
3. **Exercise edges.** Empty, one row, all zero, flat series, missing/invalid/non-finite measures, conflicting IDs, exact and over-limit ranges, daylight-saving shifts, closed markets, incomplete cohorts and hidden future revisions. Each fixture has exactly one outcome. Change filters rapidly and check a late answer cannot replace a newer slice. Verify no side effects on refusal.
4. **Prove access and integration.** Test authorised viewer, restricted model role, metadata reader and denied account. Confirm no model-role inference for Eventhouse. Test unpublished agent, unsupported client, expired validation, missing permissions, incorrect binding and forbidden scope. Compare discovered tool output to the same run. Review clipboard and exported client descriptors against a strict allow-list. Studio and client processing locations require documented consent.
5. **Home examples.** Full-access manufacturing parent returns 03, 04, 06, 07, 14, 15; Finance function returns 01, 06, 12; intersection is 06. Searching “fleet” returns 07 and 08, selecting Mobility leaves 08. Defence returns 11 and 13; Civil resilience narrows that to 13, Purchasing to 11 when selected alone within Defence. Search “Palafabric” returns only 13. Clear returns fifteen, occupying eighteen wide tracks over five rows. Test an empty intersection, a changed permission and a failing preview without resetting other results.
6. **Visual QA.** Use the `qa` flow at representative compact, medium and wide windows, for example 390 × 844, 1024 × 768 and 1440 × 900 CSS px, both themes, increased zoom, keyboard, screen reader and reduced motion. Capture one labelled screenshot per checklist state and record keyboard and spoken behaviour separately. Exercise loading, empty, valid zero, error, stale, disconnect, denial, return focus, Guide, Ask and copy failure on every route. Verify chart/table parity, globe and twin fallbacks, token contrast and no clipped controls.
7. **Capacity and performance.** Measure time to first usable card, route-ready and filter response percentiles, event-to-screen delay, agent completion, model refresh, memory, throttling and capacity consumption under cold, warm and concurrent load. Record sample count, seed, client, capacity and workload. Agree thresholds and benchmark regression rule from F07 before product work. Exceeding approved limits blocks release.

## Targeted review witnesses

The [independent review](REVIEW.md) covered the original twelve only. These are proposed checks, not executed product tests or a review verdict. Require fresh independent review of 13 through 15 and the expanded shared contracts.

- In [Palafabric](experiences/13-palafabric.md) compare both editions at 09:00 +01:00. Require 2 then 1 services needing clarification, 4 then 2 offers, one Unknown throughout. Match graph and table citations; the correction must be absent at the original cut even through MCP. Repeat with extra copies. Check no old answer or review survives a changed cut, cancellation preserves the brief, denial purges it and no review content reaches storage, logs, clipboard, agent or network.

- Replay the exact same snapshot on two pages and in the model and agent. Pause 04 at 90, publish a correction to 92, reconnect while paused, then resume. Reject the old answer even with an identical event cutoff. Reopen the original historical edition. Repeat correction versus conflicting delivery and missing-snapshot refusal on 08.
- Compare original and corrected knowledge cuts on the late 03 inspection, 08 hold and 11 cancellation. Verify event details, joins, graph, model and agent agree at each cut. Test 08 at both thresholds with the same 70% car. Unsupported scope must refuse on every channel.
- Rehearse the actual controls with a second presenter: inspect 03 Contradicts without a write, distinguish 05 signed −2 h from zero delay and select three delivery months then expand 06's evidence drawer. Inspect maintenance records on two separate 04 interruptions and compare 06 supply cover with signed tonnes.
- Verify typed request/response and pagination semantics with invalid units, arithmetic overflow, empty versus partial coverage, mismatched continuation and stale revision. Reconcile same-numbered tranches on two 11 lines and positive and negative allocation residuals in 12. Verify a 07 failed attempt survives grade filtering and a 02 repeated mover cannot be recovered through complementary cells.

## Future delivery loop

After authorisation, record these proposed full-loop folders in project rules: `src\streaming` and `src\concurrency` for ordering, timers and multi-session races; `fabric\contracts`, `fabric\generators` and `src\formats` for schemas, registry and client exports; `src\persistence` and `src\writes` for any later approved durable writes. Apply the stronger loop to equivalent boundaries even if moved. Operational writes remain out of scope. Full loop adds adversarial real inputs, full suite, every shipping configuration, broader mutations and independent strong-tier diff review.

- Separate tester, owning coder and reviewer contexts in a fresh isolated task worktree. Tester verifies the fixture and proves behavioural red. If a missing interface prevents red, coder supplies only a stub, then tester confirms red. Coder reproduces red, implements and runs targeted tests, suite and build. Same coder owns fixes. No weakened tests.
- Reviewer independently reruns the exact green diff and applicable gates. Future `scripts\check.ps1` must fail immediately on native nonzero exit and include lint, build, full tests and applicable release checks. Read actual exit codes before a separate checkpoint commit. Run the shipping release configuration once per slice. Record justified unavailable gates, never presume success.
- After reviewed checkpoint, coder applies compiling mutations to clean owned files. Tester independently observes failure, then verified restoration and matching hashes. Example mutants: duplicate a bridge row, reverse FX, remove watermark checks, count a transfer as an exit or accept an old reply. Mutate paired guards together where necessary. A compile failure is not a kill. Same reviewer validates restoration and alone closes the task. Record closure before any approved local merge.
- All architecture, design, documentation and reviews require GPT-6.3 Astra under the user's instruction. Verify model attribution and stop rather than substituting. User selects the next task. No git workflow until setup is separately authorised.
