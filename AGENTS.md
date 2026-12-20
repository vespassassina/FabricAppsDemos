# Fabric App Demos

Build one native Fabric gallery for presenters and customers. All 15 experiences must work before release. Sprint 0 is readiness, not a deployed app.

## Start

Read `docs/HANDOFF.md` first if present, then `docs/PLAN.md` and `docs/LESSONS.md`. Use `docs/SPEC.md`, the relevant experience brief and `docs/DESIGN.md` for the contract. See `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LICENSING.md` and `docs/VERIFICATION.md` for gates. Ideas in `docs/ideas/BACKLOG.md` are not tasks.

## Boundaries

- Synthetic data in Fabric only. Preserve snapshot identity and provenance. No simulated live results, hidden fallback or operational writes.
- Keep local configuration and credentials out of Git and logs. Never use a different workspace as a fallback. Get explicit approval for costs, changes to cloud resources, publication and dependencies. Review rights first.
- Validate external inputs and cap sizes before allocation. Never overwrite user data, weaken tests or silently change contracts.
- `src/` holds application code, `tests/` deterministic tests, `scripts/` local checks and `docs/` project records.

## Delivery

The user selects scope. Developer owns plans and specs. Use GPT-6.3 Astra for design, architecture, documentation and reviews. Work off main in one isolated worktree per task. Separate tester red, owning coder green and independent reviewer. Prove a compiling mutation and restored hashes against the reviewed checkpoint. Only the reviewer closes tasks.

Full loop: `src/streaming`, `src/concurrency`, `fabric/contracts`, `fabric/generators`, `src/formats`, `src/persistence`, `src/writes` and equivalent boundaries. See verification for all configurations, adversarial inputs and review requirements.

Run `powershell.exe -NoProfile -File .\scripts\check.ps1` for the complete local test gate. Node built-ins only. Product build, run, lint, release and benchmarks are not configured yet. Add those checks with their first deliverable. Include evidence and records with the change. Merge reviewed green tasks locally; no push, PR, tag or release without permission. Stop at sprint review.
