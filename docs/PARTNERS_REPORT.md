# Phase 5 — Partners and merchant shops (A16/A17)

This slice consumes the partner workflow and merchant-shop review from the merged Ravu-API contract 0.1.16 (https://github.com/Ravu-Go/Ravu-API/pull/56, merged into staging at ec36f8ba6aa1bdafd854f75dbea07018f125ffd8). Generated types are locked to that commit.

`/partners` (A16) has Partners, Awaiting review and Merchant shops tabs; "Add partner…" appears only with `marketplace.manage`. The partner record (A17) shows tax and licence details, each location with whether it uses the business TIN and licence or its own, bilingual copy with per-language review status, and listing controls that list every server-reported blocker. Each workflow step (verification, English and Swahili copy review, submit, independent review, publish, licence upload) asks for an audited reason and explicit confirmation, sends the current version, and reuses its Idempotency-Key only for an identical retry. Steps are offered only to staff whose permissions allow them; the server still enforces independence (copy authors and submitters cannot approve their own work).

The partner form makes TIN and business licence number and expiry mandatory. Each location has "Same TIN as business" and "Same licence as business" switches; switching one off reveals and requires that branch's own value, and shared values are sent as null so they are never stored twice. TINs written as 123-456-789 are accepted. Edits never resend masked values: a blank contact or branch phone keeps the stored number.

Merchant shops are reviewed (approve, reject, suspend) on `/partners/shops/:id`; approval is disabled until the API reports no blockers (TIN, current licence and its document, consent, active owner). Opening a licence document requires a stated purpose; the API audits it and never replays the file.

Not included: partner offers and redemptions (A17 lower half), which have no console API yet.

Other changes: `image/webp` is accepted for private document downloads (licence uploads allow WebP). A newly published critical advisory in the transitive `cross-spawn` dependency was patched (7.0.6 → 7.1.2, lockfile only) so the required `npm audit --audit-level=high` check passes.

Validation: contract verification, TypeScript, ESLint (existing TanStack Table compiler warning only), Vitest (84, including 5 new partner tests), production build, `npm audit` clean, and Playwright including the new `partners.spec.ts` with axe checks on the directory, partner record and shop review.
