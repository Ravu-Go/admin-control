# Annual memberships A10

The console displays the published annual catalogue, scoped member renewals, independent account/period/dispatch states, immutable confirmed renewal history and audited in-app reminders. Annual prices and payment snapshots use integer minor units in the console; monthly equivalents are display comparisons. No auto-debit action exists.

## Access and evidence

Cookie staff session, MFA, allowed origin and CSRF protect commands. Membership read/manage scopes use the active version-pinned assignment for that capability and the source payment's persisted area, plus explicit account grants. Current registration/profile areas cannot widen that access. DTOs mask names and omit phone/payment-provider secrets. Background reads do not extend idle expiry. Reminder commands require current version, reason, confirmation and actor-bound idempotency; notification preferences and per-period deduplication remain authoritative. A recorded in-app notification does not prove delivery/read on another channel.

Settlement appends one annual renewal record per source payment in the same transaction as the membership extension; duplicate evidence cannot append another period. Settlement and simulated refund advance the membership revision, invalidating stale reminders. Existing historical settlements are not backfilled as proven renewal records. Refund history remains a separate ledger concern.

## Commercial proposals

Global memberships.read plus global plans.manage is required to author/submit/publish console proposals; plans.approve independently reviews them. Drafts retain their published commercial fingerprint. An owner edits only their current draft. Submit freezes terms; a different reviewer approves/rejects the matching request hash. Approval does not publish. Review and publication each consume a password step-up proof. Explicit publication requires current approved terms and an unchanged published baseline, increments the plan version and records before/after audit evidence. The legacy bearer draft controller rejects console proposals, preventing a shortcut through its older combined review/publish flow.

Both EN/SW benefits are proposed together or remain unapproved. Grace days may remain null/unapproved. Approved grace is a renewal-policy display state; the binding rule that lapsed membership pauses dispatch is retained by the server Eligibility service. Publication changes future catalogue terms, preserving paid period/payment snapshots.

## Design and validation

A10 Figma node 331:7146 is the visual reference. Reuse the current native shell, three plan columns, renewal table and Inter/navy tokens. Plans stack on narrow screens; table scrolling remains inside the panel and is named and keyboard-focusable. The inline proposal editor and protected confirmation/password stages extend the approved commercial action. The demonstration-only "Most popular" badge is omitted because the server supplies no popularity evidence. No Figma AI or canvas edits were used.

Local validation and CI results are recorded in the associated pull requests. Staging merge requires the API contract checks, runtime tests, frontend checks and exact frontend revision's private native-visual gate. Production promotion and authenticated provider/payment operations require separate owner authorization/evidence.

## Operations

No schema migration, provider credential or dependency change is required for A10. Preserve append-only renewal/audit rows during rollback. Removing the console feature/routes does not undo confirmed paid periods. Use the existing queue/outbox and in-app notification monitoring. Live payment capture, refund execution and provider reconciliation remain their dedicated workflows.


Local browser verification uses `RAVU_TEST_PORT=4281` because another checkout owns 4173. Playwright starts a fresh server with a strict port and fails if it is occupied; mock CORS origins follow that configured origin. This prevents another checkout's screen from being mistaken for this revision. CI retains its default fresh 4173 server.
