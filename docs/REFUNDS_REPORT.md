# A12 payment evidence and refund review

Payment detail now shows recorded transaction evidence, the provider/internal timeline, scoped receipt exports and independent refund proposals. The proposal amount is the recorded annual membership price. A different authorized staff member reviews the exact version-bound terms; approval records a decision only. Provider refund execution and membership adjustment remain unavailable.

The API contract is 0.1.24, pinned to merged API commit 600e1b3d1c882b9bf768927646a170bb8ab6b996 (API PR #67). Protected writes require confirmation, purpose, password step-up, optimistic version and idempotency. Draft notes stay in page memory and are cleared on access loss; mutation replay responses exclude private notes. Receipt downloads use authenticated short-lived owner-bound exports.

The existing shell, supplied brand assets and notification center are preserved. The A12 desktop columns follow the original reference, stack on mobile and retain English/Swahili support. Evidence selection and reconciliation controls extend the static reference. The shared primary action style is retained for decision-only proposal submission. Original design images and comparisons remain in the private API repository.

Local validation: typecheck, lint, build, 106 unit/component tests, all 34 payment/refund browser cases after correcting the refresh synchronization, and both A12 private native checks. The final retry/draft cases were rerun successfully after focus handling and private-response redaction. A broad private run hit three existing Accounts/Staff timeouts under local WSL load; no thresholds were loosened. Exact-source remote CI and the private visual gate are required before merge.

Authenticated live staging smoke and production deployment are not verified by these checks. No real provider charge or refund was performed.
