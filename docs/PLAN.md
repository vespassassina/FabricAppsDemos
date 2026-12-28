# Proposed delivery plan

## D79 | `v1.4.0` experience depth expansion, `Board` surface, `Home` Architecture Matrix & Guided Tours, workbench tools, 3-page PBIR reports and hosted F64 rollout | 2026-12-28

Per owner authorization ([D79](DECISIONS.md)), `v1.4.0` prunes the `8` merged legacy worktrees (archived in session storage, `.worktrees/public-candidate` untouched), expands multi-period/multi-metric `Decision` datasets, upgrades 3D CAD and chart visual realism, ships `Home` Architecture Matrix + Guided Demo Tours + `#/<slug>/board` Executive Board + Snapshot Pin & Compare + CSV Export & DAX/SQL Query Inspector, expands all `20` Power BI PBIR reports from `1` page (`101` visuals) to `3` pages (`60` pages, `301` visuals) bound to the verified Direct Lake tables and measures, deploys and verifies all `21` hosted Fabric apps, `16`..`20` `Decision` tables/models and `20` reports on F64, immediately suspends F64 back to `Paused`, and syncs `.worktrees/public-candidate`. Formal tasks stay open until the reviewer closes them.

| Task | Scope | Acceptance check | State |
|---|---|---|---|
| `D79a` Multi-period `Decision` data expansion | `src/decision-sample.mjs` (`8 -> 24` rows per experience across `3` metrics, `2` periods, `2` segments; `480` offline rows preserving `null` `Unknown` and `0` rows) and `fabric/generators/depth_16.py`..`depth_20.py` (`24`..`26` rows each; non-decision entity tables untouched) | `d79` Node + Python suites green; `tests/depth_contract.py` and `tests/d73_fabric_rollout.py` green | [x] Closed 2026-12-28 |
| `D79b` UI/UX realism & waterfall callout layout | `src/industry-visuals.mjs` (`waterfall()` non-colliding callouts), `src/twin-stage.mjs`, `src/gallery.css`, `src/depth-view.mjs`, `src/industry.css` (`0` inline `style` attributes, `0` `style.setProperty` calls in `.ip-depth` / `.ip-board`) | `0` colliding callout labels on 7-bar bridges; `effPx >= 10.06` (`>= 9.5` gate floor) across Edge viewports; `.ip-depth` summary pills render counts cleanly | [x] Closed 2026-12-28 |
| `D79c` `Home` Matrix, Guided Tours, `Board` surface & Presenter Tools | `src/shell.mjs`, `src/app.mjs`, `src/industry.mjs`, `src/briefing.mjs`, `src/twin-stage.mjs`, `src/depth-view.mjs`: `[data-visual-mode="matrix"]`, `guidedTours` + `[data-tour-bar]`, `#/<slug>/board` (`mountBoard`), `[data-pin-baseline]` A/B KPI delta, `[data-export-csv]` and `[data-query-inspector]` | Route/switcher/stepper/DOM tests green; CSV formula-injection guard verified; Edge `visual-gate.mjs` `GATE_EXIT:0` across `361` routes (`Home` + `01`..`20` including `Board` and `Matrix`) | [x] Closed 2026-12-28 |
| `D79d` 3-page Power BI PBIR reports (`60` pages, `301` visuals) & hosted F64 rollout | `3`-page PBIR definitions in `reports/01..20/` validated (`40/40` `0` errors, `0` warnings across sanitized and live bundles); F64 resume -> `F16_Facts`..`F20_Facts` `dbo.depth_v1_decision` update + `16`..`20` Direct Lake frame + PBIR service preview & publish (`20/20`) + 21-WebApp static redeploy -> `21/21` verify -> immediate F64 `Paused`; `.worktrees/public-candidate` sync (`0` sanitization findings) | `powerbi-report-author validate` `0` errors across `40` `.Report` bundles (`60` pages, `301` visuals); live DAX + report readbacks green; `21/21 HTTP 401` Entra gates; F64 `F64 Paused`; `check-sanitized.mjs` `0` findings | [x] Closed 2026-12-28 |

## D78 | `v1.3.0` showcase refresh, 21-app hosted static redeployment (`D74`-`D76`), F64 suspension, doc hygiene and private/public release | 2026-12-28

Per explicit owner authorization ([D78](DECISIONS.md)), all `11` `docs/screenshots/*.png` showcase captures were refreshed against `D74`-`D76`, all `21` WebApp bundles (`fabric-app-demos-gallery` + `fabric-demo-01`..`20`) were pre-staged offline while F64 stayed `Paused`, F64 was resumed to `Active` solely for static redeployment and verification (`21/21` `rayfin up staticapp deploy --skip-build` succeeded, deployer-observed `rayfin up status` exit `0`, `21/21 HTTP 401` Entra gates intact) and immediately suspended back to `Paused`, open documentation hygiene items (`D70` naming follow-up, UTF-8 mojibake, BOM and `VERIFICATION.md` ordering) were closed, and `.worktrees/public-candidate` was synced for `v1.3.0` tagging and push. Evidence: [D78 verification](VERIFICATION.md#d78--hosted-21-app-v130-static-redeployment-d74-d76-showcase-refresh-f64-suspension-and-privatepublic-release--2026-12-28). Formal tasks stay open until the reviewer closes them.

| Task | Scope | Acceptance check | State |
|---|---|---|---|
| `D78` `v1.3.0` screenshots, 21-WebApp static redeployment, F64 suspension, doc hygiene & release | Refresh `11` `docs/screenshots/*.png` (`00, 01, 03, 04, 05, 07, 09, 16, 17, 19, 20`); offline stage + hosted static redeploy of `fabric-app-demos-gallery` + `fabric-demo-01`..`20`; immediate F64 suspension (`F64 Paused`); reconcile `D70` naming note, remove UTF-8 mojibake/BOM, order `VERIFICATION.md`; sync `.worktrees/public-candidate` (`check-sanitized.mjs` `0` findings); tag `v1.3.0` and push private + public repos | `11` screenshots refreshed; `21/21` static deploys + `21/21 HTTP 401` Entra gates (with deployer-observed `rayfin up status`); F64 `F64 Paused`; `check.ps1` + Python `unittest` + `check-sanitized.mjs` exit `0`; `0` mojibake / em-dash / BOM hits | [x] Closed 2026-12-28 |

## D74-D77 | Post-`v1.2.0` parity, companion desks, presenter ergonomics and public snapshot | 2026-12-27

The owner approved four sequential waves ([D74-D77](DECISIONS.md)) in the order `D74 -> D75 -> D76 -> D77`; each starts only after the previous one is merged locally. F64 stays `Paused`; zero cloud calls, zero new dependencies, zero operational writes. Contracts: [spec](SPEC.md#approved-post-v120-waves-d74-d77) and [design](DESIGN.md#d74-d77--strict-csp-depth-track-staged-prompts-telemetry-strips-companion-desks-ontology-graph-and-presenter-navigation). Gates: `D74` and `D76` full loop on their stream and URL-input boundaries (tester red, owning coder green, independent reviewer, reviewed checkpoint and compiling mutation); `D75` one implementer plus independent review and `qa`; `D77` full gates (publication and security boundary). Every wave ends with `scripts/check.ps1` exit `0` and the headless Edge `visual-gate.mjs` over all `21` surfaces with `GATE_EXIT:0` (route count recorded at run time). Formal tasks stay open until the reviewer closes them.

| Task | Scope | Acceptance check | State |
|---|---|---|---|
| `D74a` Strict-CSP depth track | Worktree `d74`, branch `fix/d74-parity-csp-telemetry`. `src/depth-view.mjs` SVG `.dp-track` (`viewBox="0 0 240 20"`, `.dp-zero` line, `.dp-base` and `.dp-scn` rects by geometry attributes), `src/industry.css` | `tests/depth-view.browser.mjs` contracts kept; new test fails on any `style` attribute or `style.setProperty` in `.ip-depth`; Edge gate `0` CSP reports after opening the disclosure on `20` `Report` pages | [x] Closed |
| `D74b` Offline `Decision` parity | `src/decision-sample.mjs`, `localIndustry(id).depth` in `src/industry-data.mjs` | Deterministic `6..500` rows per experience with exactly `DECISION_FIELDS`, `null` `Unknown` rows last with no mark, label `Expanded synthetic snapshot · Not live`; connected read failure still shows an error, never sample rows | [x] Closed |
| `D74c` Honest offline Ask | `[data-staged-prompt]` in `src/studio.mjs`, `src/cad3d.mjs`, `src/app.mjs` | Without `#iq-question`, `[data-ask-iq]` and `[data-guide-ask]` stage, copy when permitted and announce the approved offline message; clipboard-denied path tested; no `Question loaded for Fabric IQ` offline | [x] Closed |
| `D74d` Metadata parity | `src/catalogue.mjs` (`09` `stream: true`), `src/app.mjs` telemetry bar, `src/shell.mjs` `missionLenses` (`commercial` adds `19`, new `critical`) | Counts `{ all: 20, streams: 6, ontology: 12, commercial: 5, critical: 8, rehearsal: 2 }`; bar shows `20 Semantic Models & SQL` and `12 V2 Ontologies`; `09` card shows `Signal replay` | [x] Closed |
| `D74e` Live frame wiring | `src/twin-stage.mjs` (`onFrame`, `onStatus`, `[data-twin-stream]`), `src/connected.mjs` (`16, 18, 20` beside `04, 08, 09`), `src/twins-v11.mjs`, `src/twins-v12.mjs` | Adversarial frame tests (caps, malformed, out-of-order); silent `F-14` / `FDR-06`, `MW-409` / `GNB-09`, `GSE-FUEL-07` stay `Unknown`; `Live` only on healthy status; Direct Lake provenance unchanged | [x] Closed |
| `D75a` Seven companion desks | `src/twins-enterprise.mjs` (`02`, `06`), `src/twins-operations.mjs` (`07`, `10`, `11`), `src/twins-industrial.mjs` (`14`, `15`) via `renderCompanion` | Oracle tests per desk ([spec](SPEC.md#approved-post-v120-waves-d74-d77)); `02` renders no count `< 5` and no individual rows; all `17` `tw-root` experiences have a desk; levers session-only | [x] Closed |
| `D75b` Interactive Ontology Graph | `src/ontology-graph.mjs`, `mountRelationships` in `src/studio.mjs` (local and connected), `src/styles.css` | Deterministic SVG for identical input; `12` graphs offline and connected, none elsewhere; keyboard roving selection and `1-hop` highlight; caps `40` nodes, `80` edges; `relationships(id, facts)` export unchanged | [x] Closed |
| `D76a` Quick Switcher and rail | `#quick-switcher`, `[data-open-switcher]`, `.exp-stepper-rail` in `src/shell.mjs`, `src/app.mjs` | Keyboard-only open, filter, `ArrowUp` / `ArrowDown`, `Enter`, `Escape` with focus restoration; rail keeps surface, no wrap at `01` and `20`; hero `<= 88 px` at `1366x768` | [x] Closed 2026-12-20 |
| `D76b` Scenario deep links | `src/url-state.mjs`, `src/app.mjs`, `src/twin-stage.mjs`, `src/industry.mjs` | Parser rejects oversize (`> 128` characters), `> 6` keys, unknown keys, encoded markup and prototype keys; clamps numbers; round trip restores the scenario; writes only via debounced `history.replaceState` | [x] Closed 2026-12-20 |
| `D76c` Offline 10-wave replay | `src/offline-waves.mjs`, `[data-offline-replay]` in `src/app.mjs` for `04, 08, 09, 16, 18, 20` | Identical frames per run; `Play`, `Pause`, `Step wave`, `Wave 1..10`; never shown when connected; badge `Recorded replay (offline) · Synthetic · Not connected to Fabric`; `0` network requests | [x] Closed 2026-12-20 |
| `D77` Sanitized public snapshot | `.worktrees/public-candidate` at `v1.2.0` + `D74`-`D76` parity; placeholder bindings; dedicated sanitization gate script (Node built-ins) | Gate finds `0` private GUIDs, emails, `.fabricapps.net` hostnames, capacity or environment identifiers and secrets outside a reviewed synthetic allowlist; `scripts/check.ps1` exit `0` in the candidate; local commit only; push and publication await explicit approval | [x] Closed 2026-12-20 |

## D73 | Hosted Fabric `v1.2` provisioning (`19` Reinsurance, `20` Aviation), 21-app deployment & F64 suspension | 2026-12-27

Per owner authorization ([D73](DECISIONS.md)), F64 was resumed to `Active`, all `19` and `20` Microsoft Fabric artefacts were provisioned and verified in workspace `FabricAppDemos` ((workspace ID withheld)), all `21` protected `.webapp.fabricapps.net` surfaces (`fabric-app-demos-gallery` + `fabric-demo-01`..`20`) were deployed and verified (`21/21 HTTP 401` Entra gates, `rayfin up status` exit `0`), `Analyst19` and `Analyst20` (`authMode: Invoker`) were attached to the private unpublished Copilot Studio draft (`20` tools total, `publishedon = null`), and F64 was immediately suspended back to `Paused`. Evidence: [D73 verification](VERIFICATION.md#d73--hosted-fabric-v12-provisioning-19-reinsurance-20-aviation-21-app-deployment-and-F64-suspension). Formal tasks stay open until the reviewer closes them.

| Task | Scope | Acceptance check | State |
|---|---|---|---|
| `D73` Hosted `v1.2` estate (`19` & `20`) and 21-surface WebApp deployment | Folders `19 Catastrophe Reinsurance Tower` ((identifier withheld)) and `20 Airport Gate Turnaround and De-Icing` ((identifier withheld)); Lakehouses `F19_Facts` and `F20_Facts` (base scenarios, 96-row histories, `depth_v1_*` tables with unique `occlayerkey`, `turntaskkey`, `cellkey`); Eventhouse `F20_Events` + 10-wave `F20_Emitter` (`134` rows, `S20261227T1257Z`); Direct Lake models `19/20 Measures Direct Lake`; PBIR reports `19` & `20`; V2 Ontologies `F19_Relationships` & `F20_Relationships` (`ask_ontology` `isError = false`); published `19/20 Analyst` (`20/20` `analyst.py verify`); `20`-tool unpublished Copilot Studio draft; `fabric-demo-19`, `fabric-demo-20`, `fabric-app-demos-gallery` + `01`..`18` static updates; immediate F64 suspension | `21/21 HTTP 401`, `2/2` new V2 Ontologies `active`, `20/20` Analysts verified via MCP, `20` Studio `Invoker` tools (`publishedon = null`), F64 `F64 Paused`, local `check.ps1` + Python `unittest` + 166-route Edge `visual-gate.mjs` exit `0` | Closed 2026-12-27. Reviewer: `d73_fabric_rollout.py` 5/5, `depth_*.py` 356 OK (1 skipped), signals tests 31 OK, F64 `F64 Paused`, all 22 summary UUIDs present in docs, no secrets, no em dashes. Hosted 401 gates not re-observable while paused (URLs return 404 `ResourceNotFound`) |

## D71-D72 | Local `v1.2` expansion (`19` Reinsurance, `20` Aviation) & 21-surface Edge gate | 2026-12-26

The owner approved building `19` and `20` locally ([D71](DECISIONS.md)) while F64 stays `Paused` with zero cloud calls. Contracts: [19 brief](experiences/19-reinsurance.md), [20 brief](experiences/20-aviation.md), [design](DESIGN.md#d71--v12-spatial-twins-desks-and-data-id19-data-id20-palettes) and [spec](SPEC.md#approved-v12-expansion-d71-d72). Work in worktree `d71`, branch `feat/d71-v1-2-local`. Full loop applies (tester red, owning coder green, independent reviewer, reviewed checkpoint and compiling mutation). Formal tasks stay open until the reviewer closes them.

| Task | Scope | Acceptance check | State |
|---|---|---|---|
| `D71a` Specifications | Briefs `19-reinsurance.md`, `20-aviation.md`; `DESIGN.md`, `SPEC.md`, `DECISIONS.md`, `LICENSING.md`, `BACKLOG.md` | Oracles recomputed independently; no em dashes; palettes match measured contrast table | Closed. Reviewer 2026-12-27: palettes in `DESIGN.md` match `tokens.css`; oracles confirmed by tests |
| `D71b` Physics and data | `src/v12-data.mjs` (hours-clause occurrences, inuring netting, per-occurrence tower, aggregate limit, reinstatement premium, `Unknown` gate; CPM forward and backward pass, slot band, holdover expiry, stand fit, silent feed), seeds, 96-row histories, `src/lake-schema.mjs`, `src/history-schema.mjs`, `src/scenarios.mjs`, relationship graphs | Failing tests first for every proof in both briefs, including boundaries (`+168 h 00 min` new occurrence, `L1` aggregate `100/100` with `4 EUR m` uncovered, `+19.05%` `L4` threshold, holdover `35 = protected`, `36 = expired`, slot `+10` compliant and `+11` breach, `90 s` live and `91 s` silent, MARS half occupied) | Closed. Reviewer 2026-12-27: `d71` tests, `depth_*.py`, `signals.py selftest`, `analyst.py check` green; counterexamples (no clause, no inuring) fail as expected |
| `D71c` Catalogue, tokens and covers | `src/catalogue.mjs` (`18 -> 20`, slugs `reinsurance`, `aviation`), `src/tokens.css` (`[data-id="19"]`, `[data-id="20"]` light and dark exactly as `DESIGN.md`), `src/art.mjs` bookplates, `src/photos/19.webp` and `20.webp` (`960x540`, original, no external imagery), `README.md` index | Catalogue and token tests updated; G7 extension guard still passes | Closed. Reviewer 2026-12-27: catalogue, tokens and count tests green; zero inline styles in `src/` |
| `D71d` Twins, desks and workbenches | `src/twins-v12.mjs` (tower and pier cutaways), `[data-reins-desk="tower"]`, `[data-aviation-desk="turnaround"]`, `src/industry.mjs` and `src/industry-visuals.mjs` (`4` new workbenches), Guide Flight Decks, `src/studio.mjs`, `src/industry-pages.mjs`, `scripts/standalone.mjs` apps `19` and `20` | `scripts/check.ps1` exit `0` | Closed. Reviewer 2026-12-27: `check.ps1` exit `0` rerun independently |
| `D72` 21-surface Edge gate and screenshots | Extend `scripts/visual-gate.mjs` to `Home` + `01`..`20` (same viewports, themes and reduced motion as `D69`) plus signature checks: `19` `72 h` toggle shows `L1` `Exhausted`; `20` fuel `+6` shows `CTOT +11` breach. Refresh `README.md` screenshots in `docs/screenshots/` | `GATE_EXIT:0`; `0` runtime, CSP and network errors; `0` small SVG text, collision or fold findings; route count recorded at run time | Closed. Reviewer 2026-12-27: headless Edge `visual-gate.mjs` exit `0`, `166` routes, `0` runtime, network and layout findings (`README.md` connected-edition row reconciled to distinguish `01`..`18` hosted from `19`..`20` pending `D73`) |

`D73` hosted Fabric wave was subsequently approved and executed above.

## D70 | Hosted Fabric `v1.1` provisioning (`16` Grid, `17` Pharma, `18` Telecom), 19-app deployment & F64 suspension | 2026-12-26

Per owner authorization ([D70](DECISIONS.md)), F64 was resumed to `Active`, all `16`..`18` Microsoft Fabric artefacts were provisioned and verified in workspace `FabricAppDemos` ((workspace ID withheld)), all 19 protected `.webapp.fabricapps.net` surfaces (`fabric-app-demos-gallery` + `fabric-demo-01`..`18`) were deployed and verified (`19/19 HTTP 401` Entra gates, `rayfin up status` exit `0`), and F64 was immediately suspended back to `Paused`. Specifically:
- Provisioned folders `16 Grid and BESS Dispatch` ((identifier withheld)), `17 Pharma Cold Chain Release` ((identifier withheld)), and `18 5G RAN and Fiber Slice Twin` ((identifier withheld)); seeded Lakehouses `F16_Facts`..`F18_Facts` with base scenarios, 96-row histories, and 22 `depth_v1_*` Delta tables; provisioned Eventhouses `F16_Events` & `F18_Events` + Spark notebooks `F16_Emitter` & `F18_Emitter` with verified 10-wave runs (`140` KQL rows + 10 OneLake frames each).
- Authored Direct Lake semantic models `16 Measures Direct Lake`..`18 Measures Direct Lake` (`demo16`..`demo18` connectors), PBIR reports ((identifier withheld), (identifier withheld), (identifier withheld)), V2 Ontologies `F16_Relationships`..`F18_Relationships` (`compatibilityLevel: 1000000`, verified via `ask_ontology`), published Data Agents `16 Analyst`..`18 Analyst` (verified via grounded and refusal MCP queries), and attached `Analyst16`..`Analyst18` (`Invoker`) to private unpublished Copilot Studio draft `Fabric App Demos` ((identifier withheld), `18` tools total).
- Provisioned protected WebApps `fabric-demo-16` ((hosted URL withheld)), `fabric-demo-17` ((hosted URL withheld)), and `fabric-demo-18` ((hosted URL withheld)), updated `fabric-app-demos-gallery` (18 URLs) and `fabric-demo-01`..`15` static bundles preserving all 10 active V2 Ontologies (`03, 05, 07, 08, 09, 11, 13, 16, 17, 18`), 18 reports, and `F09_BuildingSensors`, then suspended F64 (`F64 Paused`). Evidence: [D70 verification](VERIFICATION.md#d70--hosted-fabric-v11-provisioning-16-grid-17-pharma-18-telecom-19-app-deployment-and-F64-suspension). Formal tasks stay open until the reviewer closes them. Reviewer closure 2026-12-26: `D70` CLOSED with follow-ups (independent rerun: `check.ps1` exit `0`, `tests/depth_*.py` all OK, `signals.py selftest` and `analyst.py check` exit `0`, F64 `F64 Paused`, 16-18 IDs and URLs match `d53` deploy bindings and deployments, no secrets found; hosted cloud state not re-queried while paused). Reconciled: the `D70` row in the `D67` table below now uses delivered names `16 Grid and BESS Dispatch` and `F16_Emitter`.

## D68-D69 | Local `v1.1` expansion (`16` Grid, `17` Pharma, `18` Telecom) & 19-app Edge visual gate | 2026-12-26

The owner approved building the `v1.1` industry expansion ([D68](DECISIONS.md)) locally while keeping Fabric capacity F64 `Paused`. Both local waves (`D68` promoting `16-grid.md`, `17-pharma.md` and `18-telecom.md` into `docs/experiences/`, expanding `src/catalogue.mjs` `15 -> 18`, `src/tokens.css`, `src/art.mjs`, `src/photos/16.webp`..`18.webp`, `src/v11-data.mjs`, `src/twins-v11.mjs` with 3D CAD cutaways and interactive companion desks, `src/lake-schema.mjs`, `src/sample-data.mjs`, `src/scenarios.mjs`, `src/studio.mjs`, `src/history-schema.mjs`, `src/industry-pages.mjs` and `scripts/standalone.mjs`; and `D69` validating all `19` surfaces across `45` Node suites / `906` tests, `453` Python tests, and the `148`-route headless Microsoft Edge CDP gate with `GATE_EXIT:0`, `0` runtime/CSP/network errors and `0` layout/collision findings) are implemented and verified locally. Evidence: [D68-D69 verification](VERIFICATION.md#d68-d69--local-v11-build-16-grid-17-pharma-18-telecom-45-suite-test-gate-and-148-route-edge-visual-gate). Optional hosted Fabric deployment (`D70`) remains gated on explicit owner approval to resume F64. Formal tasks stay open until the reviewer closes them. Reviewer closure 2026-12-26: `D68` and `D69` CLOSED (independent rerun: `check.ps1` exit `0`, targeted suites `91/91`, Edge gate `GATE_EXIT:0` over `148` routes with no findings).

## D67 | Proposed v1.1 expansion (`16` Grid, `17` Pharma, `18` Telecom) | 2026-12-26

Per owner selection ([D67](DECISIONS.md)), `D67` authors the complete `v1.1` specifications first (`docs/experiences/v1.1/16-grid.md`, `17-pharma.md`, `18-telecom.md`, `SPEC.md` and `DESIGN.md`) while keeping F64 `Paused` and `src/catalogue.mjs` at `15` shipped experiences until build sign-off. Once approved, delivery splits into two local-first waves and one optional hosted Fabric wave:

| Proposed sprint | Scope | Key acceptance check |
|---|---|---|
| `D68` Local `v1.1` twins, physics & workbenches (F64 `Paused`) | Promote `16-grid.md`, `17-pharma.md` and `18-telecom.md` into `docs/experiences/`, extend `src/catalogue.mjs` (`15 -> 18`), `src/tokens.css` (`[data-id="16".."18"]`), `src/art.mjs` (`thumb` + full 3D bookplates), `src/twins-v11.mjs` (`16` switchyard/BESS, `17` cryo-vault/airlock, `18` Massive-MIMO/fiber ring), `src/industry.mjs` + `src/industry-visuals.mjs` (`6` new `Report`/`Detail` workbenches), `Guide` Flight Decks, `README.md` index and deterministic math/counterexample tests (`apparentMva`, `usableMwh`, Kelvin `MKT`, cumulative `TOR`, pooled histogram `p99`) | `scripts/check.ps1` exit `0`; all counterexample proofs (`16` reactive overload + `20% FCR` floor + silent RTU, `17` Arrhenius `MKT` + multi-leg `TOR` + `0.5 °C` freeze + expired logger cert, `18` pooled `p99` + shared `Span-N2` contention + `MW-409` exclusion) pass |
| `D69` 19-app visual & accessibility gate (F64 `Paused`) | Extend `scripts/visual-gate.mjs` across `Home` + `01`..`18` (`Explore`, `Report`, `Detail`, `Guide`, shader modes, counterfactual levers, light & dark themes at `1366x768`, `1920x1080` and `390x844`) in headless Microsoft Edge CDP; refresh `README.md` gallery mosaic if requested | `GATE_EXIT:0` across all `19`-app routes (`0` runtime errors, `0` CSP violations, `0` `< 11 px` SVG text, `0` label/pin collisions, `0` fold budget breaches) |
| `D70` Optional hosted Fabric `16`-`18` wave (requires owner approval to resume F64) | Provision workspace folders `16 Grid and BESS Dispatch`, `17 Pharma Cold Chain Release`, `18 5G RAN and Fiber Slice Twin` (`F16_Facts`..`F18_Facts`, Direct Lake `demo16`..`demo18` with `Decision`, V2 Ontologies `F16_Relationships`..`F18_Relationships`, Eventhouses `F16_Events`/`F18_Events` + on-demand Spark emitters `F16_Emitter`/`F18_Emitter`, themed reports, published `16 Analyst`..`18 Analyst`, protected WebApps `fabric-demo-16`..`18` + updated gallery, and private Copilot Studio 18-tool draft), verify `HTTP 401` + MCP + `ask_ontology`, then immediately suspend F64 back to `Paused` | `19/19` protected WebApps live (`HTTP 401`), `3/3` new V2 Ontologies `active`, `18/18` Analysts verified via MCP, F64 `Paused` after verification |

## D66 | Hosted 16-app static redeployment (`D58`-`D65`), verification and F64 suspension | 2026-12-24

Per owner selection ([D66](DECISIONS.md)), F64 was resumed to `Active`, the `D58`-`D65` static bundles (`fe4cf37`) were staged and deployed across all 16 protected Fabric WebApps (`fabric-app-demos-gallery` and `fabric-demo-01`..`15`, `16/16` succeeded on attempt 1 in `13.9s`-`17.3s` per app) preserving all 7 `active` V2 Ontology bindings (`03, 05, 07, 08, 09, 11, 13`), all 15 native Power BI `report` UUIDs and `F09_BuildingSensors` ((identifier withheld)), `rayfin up status --json` exited `0` across `gallery`, `01`, `03`, `05`, `09`, `12` and `13`, all 16 live `.webapp.fabricapps.net` URLs returned `HTTP 401` (Entra gate intact), and F64 was immediately suspended back to `Paused`. Evidence: [D66 verification](VERIFICATION.md#d66--hosted-16-app-static-redeployment-d58-d65-status-verification-and-F64-suspension). Formal tasks stay open until the reviewer closes them.

## D63-D65 | Signature spatial briefs, investigation desks and enterprise mosaics | 2026-12-24

The owner selected `d63_to_d65_local` to build the `D63`-`D65` signature brief and visual craft upgrades locally while keeping F64 `Paused`. All three waves (`D63` `05` rotatable 3D orthographic globe + linked equirectangular corridor map and `09` continuous exploded floor stack + 2D architectural floor plans with sub-meter circuit highlights; `D64` `03` Investigation Desk with five-lane causal timeline, time-cut guard and read-only evidence notebook and `13` Palafabric Civic Correction Desk with side-by-side Original vs Corrected inline diff, Trace notices lineage and session-local clarification queue; `D65` `01` Consolidation Desk with Approved vs Original budget toggle and side-by-side regional pin, `12` Margin Atelier category mosaic with undefined-rate guard and signed paper receipt, `06` USD/t + bridge steps, `07` threshold collars, `10` ward bed bays + 5 y-axis ticks, `11` multi-tier depot shelves + 3-line balance report, `15` tilted K-104 Kanban slot rails, Studio semantic action group + bidirectional hover + reduced-motion CSS, feathered `#tw-ground-shadow-grad` CAD shadows, token-pure `src/gallery.css` variables, and HTML-document SVG paint-server `fill="url(#...)"` bindings) are implemented and verified locally across Node tests, Python tests, and the 121-route headless Microsoft Edge CDP visual gate (`GATE_EXIT:0`, `0` runtime errors, `0` CSP/network failures, `0` layout/collision findings). Evidence: [D63-D65 verification](VERIFICATION.md#d63-d65--signature-spatial-briefs-investigation-desks-enterprise-mosaics-and-121-route-edge-visual-gate). Hosted static redeployment awaits owner approval to resume F64. Formal tasks stay open until the reviewer closes them.

## D58-D62 | Local correctness, strict CSP, type/targets, fold and collision batch | 2026-12-24

The owner selected `D58` through `D62` for local execution while keeping F64 `Paused` ([D58](DECISIONS.md)). All five sprints (`D58` interaction and runtime correctness, `D59` strict `style-src 'self'` CSP compliance, `D60` HTML `.tw-pin-chip` overlays + `--svg-font-floor` + 44 px hit targets + text-free Home thumbnails, `D61` header-only surface tabs + compact hero/command-deck fold budgets + scrollable workbenches/Settings, and `D62` `src/label-layout.mjs` deterministic label/pin collision avoidance + `10`/`13` copy cleanup) are implemented and verified locally across Node tests, Python tests, and the 115-route headless Microsoft Edge CDP visual gate (`GATE_EXIT:0`, `0` runtime errors, `0` CSP/network failures, `0` layout/collision findings). Evidence: [D58-D62 verification](VERIFICATION.md#d58-d62--local-interaction-csp-typography-fold-and-115-route-edge-visual-gate). Optional signature brief upgrades (`D63`-`D65`) and hosted static redeployment while F64 is resumed await owner selection. Formal tasks stay open until the reviewer closes them.

## D57 | Portal closure and proposed D58-D65 remediation roadmap | 2026-12-24

[D57](DECISIONS.md) closed the live V2 Ontology authoring (`03, 05, 07, 08, 09, 11, 13` all `active` and verified via `ask_ontology`), attached all 15 `Invoker` Analysts to the private unpublished Copilot Studio draft `Fabric App Demos` ((identifier withheld)) with live Preview Test Pane routing and refusal proofs, reconciled hosted `Start telemetry` runs on `04`, `08` and `09` against new Spark job IDs and 10 OneLake waves, and suspended F64. Evidence: [D57 verification](VERIFICATION.md#d57--v2-ontologies-private-copilot-studio-15-tool-routing-hosted-stream-runs-and-16-app-audit).

### Proposed remediation sprints (pending owner selection)

The 16-app D57 audit surfaced concrete interaction, CSP, layout and brief-depth gaps. None of `D58`-`D65` starts without owner selection:

| Proposed sprint | Scope | Key acceptance check |
|---|---|---|
| `D58` Interaction and runtime correctness | Parse `AskPowerBI` JSON envelope in `src/connected.mjs` (`P0-0`); defer `setPointerCapture` past 3 px drag threshold so real mouse clicks select 3D pins (`P0-1`); explain reduced-motion Turntable (`P0-3`); wire `[data-shader]` and room/bay pins on `04`/`08`/`09` (`P0-4`); add `favicon.svg` (`P0-6`) and optional `#/<slug>/ask` + `connections` deep links (`P0-5`) | Hosted/simulated `AskPowerBI` envelope renders clean `Answer` prose; real CDP mouse click selects pins on all 15 twins; 0 console 404s |
| `D59` CSP compliance | Replace all inline `style="..."` template attributes in `src/insights.mjs` and `setAttribute('style', ...)` in `04`/`08`/`09` with CSS classes and SVG presentation attributes; keep `style-src 'self'` strict | 0 CSP console violations across all 184 states |
| `D60` Type and hit-target system | Enforce 44 px hit areas (`::before` inset on compact chips), >= 11 px rendered SVG label floor, text-free `thumb` mode on Home bookplates, and compact KPI number formatting | 0 tap-target failures, 0 `< 11 px` text, 0 thumbnail label clutter |
| `D61` Layout, fold and workbenches | Single surface navigation home, compact single-line Experience Hero (<= 88 px at 1366), segmented 3D toolbar with overflow menu, above-the-fold Explore visual (`<= 400 px` at 1366, `<= 600 px` at 390), stretched report chart columns, scrollable detail tables (`05, 07, 14`), and scrollable status-badged `Settings` drawer | Visual and evidence meet fold budgets across all 15 apps; 0 clipped table cells |
| `D62` SVG collision and copy cleanup | Greedy vertical label de-overlap + viewBox clamping (`src/label-layout.mjs`) across `insights.mjs` and twins (`03, 04, 05, 08, 09, 10, 11, 12, 14, 15`); fix `10` caption accessibility and `13` jargon | 0 SVG text collisions and 0 out-of-viewBox labels across all 184 states |
| `D63`-`D65` Signature brief depth & polish | `05` linked globe + flat map, `09` exploded floor stack -> plan, `03` causal desk + evidence notebook, `13` two-column Original vs Corrected diff + Trace notices, `01` Original toggle, `12` category mosaic, chart hover crosshairs and soft twin shadows | Per-brief counterexample flow tests + visual gate in light and dark themes |

## D56 | Sprints 1-8 and Epic D reconciliation | 2026-12-23

D50-D55 added the 3D twins, workbenches, Flight Decks and design refinement. [D56](DECISIONS.md) closed the remaining API- and test-provable acceptance below in one pass, redeployed all 16 protected apps and suspended F64. Evidence: [D56 verification](VERIFICATION.md#d56--sprint-closure-agent-refresh-and-release-readiness-reconciliation). Formal tasks stay open until the reviewer closes them.

| Sprint or task | Recorded on 2026-12-23 | Remaining external or owner step |
|---|---|---|
| 1 History | 15/15 models carry `Decision` with history; `05` DAX coverage 5/6 and Durban null ETA confirmed | None new; duplicate and out-of-range rejection rests on the earlier history checks |
| 2 Bound charts | Workbench and graph render, filter and `Connections` under 250 ms on 15 routes (local) | Signed-in click-through |
| 3 Scenarios | Non-mutating `06` shock, `13` bitemporal cutoffs and `15` immutable 72 units tested locally | Signed-in click-through |
| 4 Analysts and Ask | 15 published Analysts with `Decision`; `verify` 15/15; live MCP grounded and refusal 15/15 | None |
| 5 Telemetry | `F04_Facts` 110, `F08_Facts` 230 and `F09_Facts` 96 + 10 x 36 rows; `09` bound to `F09_BuildingSensors` | Hosted button runs with job ID matching |
| 6 Hosted routes | 16/16 deployed; `rayfin up status` exit 0; `HTTP 401` on all 16 | Signed-in click-through while capacity is active |
| 7 Relationship graphs | 7 model-backed graphs tested; `03` bound to live V2 `F03_Relationships` (`empty-v2`) | V2 entity and relationship authoring in the portal, then MCP proof for all seven |
| 8 Studio | Secret-free `Copy Studio config` and ontology copy actions in every `Connections` | Attach the 15 tools in the Studio picker and prove routing and refusals |
| `R01` | Registry 15, taxonomy counts, 16th staged then duplicate and invalid rejected, back to 15 | None |
| `R02` | Session isolation, silent and unknown states, suppression and envelope tests; capacity suspended after use | Different presenter follows all 15 Guides without private notes; hosted bad-vintage, failed-client and last-good rollback drills |
| `R03` | Recommendation: ready for presenter-led rehearsals when F64 is resumed | Owner release sign-off; publication is a separate decision |

## D37 | Industry reports | 2026-12-19

The [30 pages](SPEC.md#industry-pages) were deployed together as a protected static update. See [local interaction evidence](VERIFICATION.md). Authenticated per-page reads and D36 acceptance remain open.

## Sprints 6-8 | 2026-12-19

| Sprint | Delivered | Remaining acceptance |
|---|---|---|
| 6 | Protected update deployed. Presenter reported Ask and the three feeds working. | Exercise each hosted route. Match new Spark job IDs and advancing waves to button clicks. |
| 7 | Seven model-backed relationship drills. The 03 ontology exposes V2 MCP tools. | Bind and prove 03 before creating the other six. Verify each graph via ontology MCP. |
| 8 | All 15 Analysts published, queried via MCP and found in OneLake by ID. Copyable addresses deployed. One private Studio draft saved. | Check the Studio picker with the same demo account, attach the 15 tools and prove routing and refusals. |

See [evidence](VERIFICATION.md) for the incomplete checks. No release sign-off.

## Sprints 1-5 | 2026-12-19

The [development map](DEVELOPMENT-MAP.md) is the current implementation index. D32-D35 supersede the serial sequence below for this batch. The release gates remain separate.

The protected update is deployed. Model reads, draft definitions and author-run telemetry are verified. Hosted interaction and app-identity acceptance remain open. See [batch evidence](VERIFICATION.md#sprints-1-5--2026-12-19).

| Sprint | Scope | Acceptance |
|---|---|---|
| 1 | Keep Finance and HR history. Add period and category dimensions to 03-15. | Read the history and unchanged scenario rows through each model. Reject duplicate or out-of-range facts. |
| 2 | Bind charts to the active model, including keyboard-equivalent record selection. | Changing the selection changes the visual and its evidence. |
| 3 | Explore the decision in each [scenario](SPEC.md#v1-scenario-map). | Compare a changed assumption to the baseline without changing source records. |
| 4 | Verify 15 draft Analysts and use delegated Fabric IQ for in-app questions. | Distinguish stored definitions, answered questions and published integrations. Seven graphs still require new-experience ontology authoring. |
| 5 | Separate Plant, Cars and Building emitters, Eventhouses and projections. | Start each notebook from its own app button, observe advancing waves and distinguish silent, unknown and final states. Verify app identity separately from author runs. |

## V1 integration batch | 2026-12-19

D32 supersedes the serial verification workflow for this demo batch. Build all routes in the existing gallery, then connect the remaining Fabric items. Use the [scenario map](SPEC.md#v1-scenario-map) as the data, interaction and first smoke checklist. Run the gallery gate once. Check the recorded app target, back up the site and deploy with the existing finance connector. Do not replace the app identity.

The integrated views are the working prototypes. For each route, bind its own versioned source in place of the scenario input, reproduce the same drill from the model and expose verified agent and connection details. Keep stream replay distinct from an advancing feed. Keep manufacturing actions within the fictional workflow. The original briefs describe the remaining connected functionality.

**Plan approved · 2026-12-17 · Sprint 0: readiness and platform probes · no tasks closed**

For the owner and delivery team. Each task has one demonstrable outcome. Dependencies are prerequisites, not permission. The owner selects the next task and approves one sprint at a time. [Roadmap](ROADMAP.md) explains reviews. [Verification](VERIFICATION.md) defines evidence and the execution loop. [G1-G9](SPEC.md#outcomes) are product gates.

## Before Sprint 0

See [D22 and D23](DECISIONS.md) for the unattended build boundary and [F01 evidence](VERIFICATION.md#f01-readiness). Use only the dedicated gallery workspace and existing capacity. Resolve rights, retention, cost and consent before affected operations. No blanket authority follows from catalogue approval.

## Epic A: prove the platform, Sprint 0

These are proposed bounded experiments, not customer deliverables. Use current SDK source, generated bindings, exact CLI help and actual OS behaviour rather than guessed commands. Record versions, minimal observed inputs, outputs, failures, cost and rollback. Stop a failed design and return alternatives for approval.

| ID | Depends on | Outcome and decisive test |
|---|---|---|
| F01 | Preflight approvals | Readiness record: verify tenant, region, capacity, licences, preview and geography policy, identity roles and spend limits with owners. Missing entitlement or consent blocks the affected probe. |
| F02 | F01 | Native shell and item inventory: exercise a test app route, Back, generated bindings and parent/child folder lifecycle for each selected item type. Test actual connection count and projected fifteen-route constraints. Restore the authorised probe version. Unresolved root-only items block. |
| F03 | F02 | Delegated measure proof: ingest synthetic rows in Fabric, change one approved input, refresh and observe the expected changed model answer. A second restricted identity must not see the protected rows through a different view. |
| F04 | F02 | Streaming proof: drive a real event through the approved producer, stream and saved typed Eventhouse query. Observe application identity, delayed events, duplicate handling, revoked app access and silence. Reject client query text. |
| F05 | F03 | Graph proof: bind two related entities to an actual ontology, resolve the configured endpoint despite conflicting instructions and read a known edge via the chosen client. Verify a correction link appears only in the later edition at a fixed service time. Wrong ontology or missing permission must fail. |
| F06 | F03 | Agent proof: publish only with permission, verify native Ask, Studio and direct MCP tool discovery, safe client export/import and one grounded answer plus denial on all paths. An unsupported client is not a pass. |
| F07 | F03, F04, F05, F06 | Workload envelope: benchmark batch, stream, graph, agent and map rendering at representative scales. Include the large MTM slice, throttling, two simultaneous presenters and an approved load target. Record agreed caps, cadence, age, latency, cost, asset licences and go/no-go for the proposed stack. |

## Epic B: first usable route, Sprint 1

| ID | Depends on | Outcome and decisive test |
|---|---|---|
| H01 | F07 | Versioned registry, navigation and Home mosaic. An authorised preview opens the matching route; failed siblings stay isolated; Back restores search, filters and focus. Internal builds show only ready authorised entries, never fake live cards. |
| H02 | H01 | Shared accessible frame and Guide reader. Switch theme, restore drill after Guide, handle disconnected and denied data, and reset without altering the run. Verify at real window sizes. |
| H03 | H02 | Shared Ask and Connections. Verify safe copy, import, Studio handoff, real agent call and per-channel health. A mismatched binding or revoked reader cannot expose metadata or stale answers. |
| E01 | H03 | [Executive Briefing](experiences/01-executive.md): present the signed bridge from Home, reconcile the -8 gap and a volume/yield counterexample, recover a missing plan and complete the route contract below. |

## Epic C: complete the catalogue, Sprints 2 to 6

Each `E` task is a vertical experience with the linked brief as its boundary. Deliver in a fresh context; no two builders share an output folder. Before its implementation, confirm the brief's seed distribution, policy, units, stale rules, approved assets and fixture oracle. The common prerequisite E01 includes the shared shell and feasibility work. Additional dependencies below apply only where work is genuinely reused.

| Sprint / ID | Depends on | Outcome and decisive test in addition to the route contract |
|---|---|---|
| 2 / E02 | E01, disclosure policy | [HR](experiences/02-hr.md): reconcile 110 people, internal moves and FTE; suppressed values remain unavailable through the agent. |
| 2 / E03 | E01 | [RCA](experiences/03-investigator.md): recover 30 line-minutes and a contradictory normal run; graph paths must not inflate evidence. |
| 2 / E04 | E01 | [Plant](experiences/04-plant.md): demonstrate a new real event, 70% OEE example, late correction and disconnected state without false downtime. |
| 3 / E05 | E01, map rights and provider decision | [Logistics](experiences/05-logistics.md): spin and stop the globe, repeat via table, distinguish transfer slack from ETA and count a multi-leg shipment once. |
| 3 / E06 | E01, approved synthetic valuation convention | [Purchasing](experiences/06-mtm.md): reconcile EUR 114 across sides and pages, change currency, refuse missing rates and replay the frozen close. No accounting or advice claim. |
| 4 / E07 | E01 | [Model fleet](experiences/07-ml.md): distinguish 0.30 drift from low label coverage and a service failure; prove no future-label leakage. |
| 4 / E08 | E04 | [Cars](experiences/08-cars.md): reuse the validated stream-window contract, demonstrate a fresh ping, one eligible car and no double counting of concurrent trips. |
| 5 / E09 | E01 | [Twin](experiences/09-building.md): trace a shared cross-floor load, reconcile 40% vacant share and repeat without spatial graphics. |
| 5 / E10 | E01, census definition approval | [Hospital](experiences/10-hospital.md): distinguish staffed from usable occupancy, remove a late ward and block the incomplete campus claim. |
| 6 / E11 | E01 | [Sustainment](experiences/11-sustainment.md): distinguish received from accepted, compare +2 with -5 and prove order state unchanged. |
| 6 / E12 | E01, allocation policy | [Retail](experiences/12-retail.md): filter to the EUR 6 allocation, reconcile returns and prevent a second parcel from duplicating revenue. |
| 6 / E13 | E01, civil exercise and notice policy | [Palafabric](experiences/13-palafabric.md): trace copies and a correction at fixed service time. Reconcile 2 -> 1 services needing clarification and 4 -> 2 offers. Review a local brief without sending or persisting it. |
| 6 / E14 | E01, scoped workflow store | [Spare Parts Assistant](experiences/14-spare-parts.md): confirm a match, buy only the shortage, recover one simulated receipt after a lost response, require fresh approval after changes. |
| 6 / E15 | E01, scoped workflow store | [Manufacturing Kanban](experiences/15-kanban.md): retain the original 72 units while handing over and verifying K-104. Reject stale edits, double creation and incomplete handovers. |

### Mandatory route contract

For E01 through E15 prove owned folder, seed and real source, accurate scoped model, physical graph where **required by D20**, own published agent, native Ask, Studio and direct MCP plus graph MCP where selected. Demonstrate the brief's fixture, counterexample, refusal, settings, accessible preview, responsive layouts, Guide walkthrough, recovery and connection copy. Include a real changed record or event and a denied identity. Each screen and Guide must be traceable to the same run. A failed requirement reopens the task, not a deferred substitute.

## Epic D: release readiness, Sprint 7

| ID | Depends on | Outcome and decisive test |
|---|---|---|
| R01 | E01 through E15 | Complete catalogue and extension exercise: verify fifteen distinct item sets, expected taxonomy counts and accessible journeys; stage a valid sixteenth test entry then reject duplicate IDs and return to exactly fifteen. No public sixteenth entry. |
| R02 | R01 | Operational rehearsal: different presenter follows all fifteen Guides without private notes. Simulate a lost feed, revoked permission, bad vintage and failed client. Verify last-good rollback, reconnect, cost ceiling and benchmark envelope. |
| R03 | R02 | Independent evidence review: reconcile the complete [matrix](VERIFICATION.md), rights, residual preview constraints and latest configuration. Submit release recommendation only. Publication and release are separate user decisions. |

No automatic next task, feature expansion, external Azure host, live customer records or production writes. At sprint end report target versus observed result, skipped gates and proposed changes; wait for the user's review.
