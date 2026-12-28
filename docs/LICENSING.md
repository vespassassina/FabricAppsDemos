# Rights and service readiness

**2026-12-22: D48.** [websocket-client 1.9.0](https://github.com/websocket-client/websocket-client/blob/v1.9.0/LICENSE)
uses Apache-2.0 and requires Python 3.9 or later. No extras or mandatory
runtime dependencies. Install only in the Building notebook session.

**2026-12-21: D47.** [Microsoft azure-eventhub 5.15.1](https://github.com/Azure/azure-sdk-for-python/blob/azure-eventhub_5.15.1/sdk/eventhub/azure-eventhub/LICENSE)
uses MIT. The approved notebook session install requires Python 3.9+,
azure-core and typing-extensions. No SDK code is bundled into the site.

**2026-12-20: public source distribution.** The owner approved the [MIT License](../LICENSE) for this project and cleared the original cover illustrations and Palafabric name for public distribution. This supersedes earlier pending checks for those items. Dependency licences, trademarks, tenant permissions and paid service terms remain separate.

**2026-12-20: D38.** Microsoft `@microsoft/rayfin-connector-fabric-graphql` 2.1.0 declares MIT. The isolated SQL schema build uses the registry-integrity-verified package with existing Rayfin 2.1.0 dependencies. The marker is for TypeScript only, not browser redistribution.

**2026-12-19: D34-D35.** The Microsoft Rayfin Fabric IQ MCP connector, Rayfin Functions and Fabric User Data Functions 2.1.0 declare MIT. The Functions build uses TypeScript 5.9.3 (Apache-2.0). The staged browser notice includes the MCP client and core Apache-2.0 notices and MIT dependencies. Workspace drafts are not published integrations.

**2026-12-18: embedded sign-in, D29.** The only additions to the D28 lock
are `@microsoft/rayfin-auth-provider-fabric` and `@microsoft/fabric-embedded-host`.
Both declare MIT at 2.1.0 and have SHA-512 integrity pins. The 44 previous
dependency records were unchanged. `npm ci --ignore-scripts --no-audit --no-fund`
installed 21 applicable packages. Retain both packages' notices before
distribution. The provider includes `LICENSE`; the installed host package
has no standalone licence file. Its README's License section includes the
Microsoft copyright and MIT permission notice. Include that section in
the connected site's NOTICE.txt with the other bundled licences.

**2026-12-18: delegated browser probe, D28.** Rayfin 2.1.0 client, auth,
connectors and Fabric semantic model connector declare MIT. Apache Arrow
21.2.0 declares Apache-2.0. esbuild 0.28.1 is MIT and build-only. The
44 locked dependency entries declare MIT, Apache-2.0, ISC or 0BSD. The
configured feed supplied 34 SHA-1 and 10 SHA-512 integrity values. Removing
feed URLs preserved all 44 values. npm installed 19 applicable packages
with lifecycle scripts disabled. This checks consistency with the feed,
not independent package provenance. Public registry TLS verification was
unavailable. Include applicable licences and notices, including Arrow's
`LICENSE.txt` and `NOTICE.txt`, before distributing a browser bundle.

The owner supplied two v1.0 PDF briefs dated 2026-12-17. The repository contains original summaries and fictional examples, not the PDFs or customer branding.

`src/photos/01.webp` through `15.webp` are decorative crops of three original AI-generated illustration sheets, 2026-12-18. The first five served as the style reference for the next two sheets. `src/photos/16.webp` through `18.webp` (D68, 2026-12-26) and `19.webp` through `20.webp` (D71, 2026-12-26) are original synthetic vector-rendered WebP cover scenes authored directly in this repository without external imagery, third-party fonts or AI image services. No game artwork, logos or character assets were supplied. The subjects are illustrative, not customers or evidence of deployment. No remote image service is used at runtime. Confirm organisational image-use and redistribution policy before release.

**2026-12-17 · development tool assessment under [D23](DECISIONS.md)**

For local CLI inspection only, `npm view` through the configured registry reports MIT for `node-win-arm64@24.24.0` and `@microsoft/rayfin-cli@2.1.0`. The latter declares Node 20, 22 or 24. All 434 private lock entries had integrity hashes and licence declarations. Registry-only resolution preserved the integrity list; 408 applicable packages installed without lifecycle scripts. This inventory is not redistribution clearance. Preserve all notices and keep the tool tree out of the app. The dependency-free alternative supports a static local preview, not deployment verification.

For the sponsor and platform owner: what must be cleared before implementation or demonstration? Nothing below is an approved purchase, dependency, distribution right or verified tenant entitlement. [Platform evidence](ARCHITECTURE.md#evidence) and [research sources](RESEARCH.md) describe constraints, not permissions.

| Candidate | Proposed use | Decision and evidence required |
|---|---|---|
| Fabric apps, Rayfin, Fabric workload items | Native hosting, generated code, ingestion, models, Eventhouse and ontology | Confirm supported versions, generated-code terms, preview restrictions, permitted customer-demo use, region, capacity, app viewers and cost owner. A Pro app or trial alone is not sufficient evidence. |
| Fabric data agents, Studio, Agent 365 and selected MCP client | Fifteen published agents, direct clients and seven proposed ontology connections | Check paid capacity, applicable individual and Microsoft 365 Copilot licences, consent, AI geography, data handling, client terms and supported authentication. Reject automatic transfer without sign-off. |
| [Palafabric](experiences/13-palafabric.md) | Original civil tabletop | No affiliation, parity claim, copied interface, marks, assets, schemas or service connection. Use original notices, not real public alerts. |
| System UI fonts | Device rendering only | No font files bundled. Verify fallback metrics and rights before any redistribution or webfont change. |
| Fluent UI System Icons | One consistent icon family | Review the exact upstream release, licence, attribution and any trademark limitations before import. No icon dependency installed. |
| Browser graphics and possible globe renderer | 05 globe and flat map; 09 fictional geometry | Prefer platform primitives and local approved geometry. Evaluate a third-party renderer only after capability, accessibility and licence review. Test graphics failure and no-network fallback. |
| Geography | Abstract generated hubs and arcs; candidate small-scale coastline dataset such as Natural Earth | Verify exact dataset version, provenance, redistribution, attribution, boundary portrayal and accuracy. No tile host, provider, API key, external map requests or fees approved. A failed licence gate blocks a map claim, not permission to copy a map. |
| Synthetic records and market observations | Original generated facts, calendar, quotes, rates and histories | No real prices, logos, proprietary formulas, customer extracts or public-source data copied into seeds. Require generator provenance. Reassess rights before any external feed. |
| Research and documentation | Internal grounding, original Guide text | Link to evidence rather than redistributing reports or standards. Keep company inspiration private. Confirm branding, screenshots and publication rights before external use. |

Before introducing a dependency record exact package and version, licence text and source, transitive obligations, alternative without it, notices, approval owner and decision number. Verify compliance against the delivered bundle. No repository licence or external redistribution grant is inferred.
