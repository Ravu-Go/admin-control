# Partner upload manual review

The existing Tax and licence panel now includes actual partner-portal uploads, independent of the OCR result. Staff can review licence, TIN certificate, optional BRELA/owner ID and branch licence evidence without changing any approval outcome. The newer onboarding and merchant-shop navigation from staging are preserved. Existing app licence handling and overall layout are retained.

The document reader requires marketplace.read and pii.disclose, a freshly consumed password proof, an audited purpose and exact current record/shop/document versions. Metadata is validated against generated canonical types. A fresh one-use key is supplied for each read. File bytes stay in component memory: no popups, persisted cache or automatic download. Safe PDF rendering reuses the established renderer; image object URLs are revoked, requests abort on navigation and private previews close on tab hiding or after four minutes.

The immutable canonical source is API bd4f1df7608c18bdca52198b57bcb1aef6515507, contract 0.1.47; exact contract/type hashes are in admin-contract.lock.json. API draft PR: https://github.com/Ravu-Go/Ravu-API/pull/105. API must land first; no production/main changes.

Local quality: 153 unit tests across 35 files pass; lint has zero errors and its pre-existing TanStack compiler warning; typecheck and production build pass with the existing bundle-size warning. Original partner behavior and new private-reader tests cover malformed metadata, missing permission, stale versions, storage failure, tampered files, request cancellation and URL revocation. Local source secret scan passes.

Final real-browser verification: 16 tests pass, including all eight PNG/PDF EN/SW desktop/mobile preview and axe cases plus the existing partner regressions. The PDF assertion uses the same bounded 30-second budget as the existing safe renderer, with no retries, sleeps or application-timeout relaxation.

Deployment remains gated on file preservation and persistent private storage. The website's last checked container had six metadata records but none of their files, and neither app had a persistent volume configured. Stopped website containers may hold originals; host SSH authentication is not available. The API report provides a hash-checked recovery plan and a website-writable/API-read-only mount plan. Do not redeploy over unpreserved private uploads, make files public or claim that missing originals were recovered. An authenticated staging read smoke has not yet been performed for this fix.
