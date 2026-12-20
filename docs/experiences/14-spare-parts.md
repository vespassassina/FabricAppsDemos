# 14 Spare Parts Assistant

Manufacturing / Purchasing / Buyer. Based on the supplied Spare Parts Assistant v1.0 brief, 2026-12-17, pp. 1–4. The figures are fictional. [Home](../../README.md#pick-a-demo)

## Guide

**Which bearing fits, and how many should we buy?** In five minutes, show why a keyword search is insufficient and why an uncertain response is not a failed submission. The local rehearsal is scripted. Use fictional input only.

1. At North Works NW01, request four bearings for the Line 4 pump by 2026-12-21. Save the original request. Confirm P-04, 35 mm and 2RS in revision 2.
2. Inspect E-4 and S-21 at 2026-12-17T10:00+01:00. BR-352 costs EUR 31 but has a ZZ seal. BR-351 is approved. Five on hand less three reserved leaves two. A proposal does not reserve them.
3. Save revision 3 with two from stock and two from Westfield Supply. C-41 covers the need date through 2026-12-31. Two business days from Thursday gives Monday. Use EUR 48, not the EUR 46 historical price from H-08. The shortage costs EUR 96 net.
4. A different buyer inspects the revision and approves it. Submit separately to demo SAP with timeout after creation. Reload during the unknown outcome. Look up `DEMO-R104-V3` to recover `DEMO-PR-450021`. There must be one intent and one receipt.
5. Replay with five requested before submission. The new version requires review for three at EUR 144. Ask Analyst which source ruled out BR-352. Analyst may explain evidence but cannot approve or submit.

## Connected contract and release tests

Use `14 Spare Parts Assistant` with its own Facts, Seed, Measures and Analyst. Model EquipmentPart by plant, equipment and approved material; Material by code and attributes; Stock by plant, code and snapshot; Contract by ID, plant, unit and validity; PurchaseHistory by purchase line. Include source ID, as-of instant and run. Apply plant scope before search or counts. Compute available as `max(0, onHand - reserved)` and buy only `requested - min(requested, available)`. Use integer cents.

The connected target uses React, TypeScript, Rayfin, Fabric SSO and scoped functions. App SQL keeps Request and immutable RequestRevision, EvidenceRef, BuyerDecision, SubmissionIntent and AuditEvent. Protect samples in OneLake. Bind approval to requester-independent buyer, exact version, part, split, supplier, price, contract, unit and date. Refresh stock older than 15 minutes. Changes invalidate approval. One intent per run, request and version, regardless of client key. Mock SAP stores its receipt independently. Freeze unknown and pending cases. Lookup never creates; unresolved stays open and explicit rejection permits revision.

Check stock-only, expired contract to quotation, missing approval link to stewardship, ambiguous attributes to clarification, late delivery to buyer review, missing history, double submit, reload, scope denial and isolated reset. No live ERP, supplier contact, real order or master-data write. The local role switcher is not an access control.
