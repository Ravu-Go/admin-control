# A20 template and campaign workflows — 10 December 2026

Implemented locally on `codex/a20-template-campaigns` in the owned WSL API/Admin worktrees. Staging/production are unchanged by this task.

The original staff notification centre stays at `/notifications`, including its bell, urgent alerts, personal dismissal and shared done workflows. Authorized communications staff get a link to `/notifications/manage`, with Templates, Campaigns and Delivery logs. The independent App content publication surface is not part of this template/campaign slice.

## Delivered behaviour

- Paginated/filterable template catalogue and inline bilingual plain-text editor. Classification, channel and preference are explicit. Editing creates a new copy revision and invalidates language approvals.
- Separate EN/SW review binds the exact revision and content hash. Ordinary authors cannot review their own copy. Both language approvals are necessary before ordinary publication. The canonical Super Administrator administrative exception may supersede second-person approval and typed reasons; confirmation, fresh password, current scope, version/hash checks and audit remain mandatory. Rejected copy cannot be bypassed.
- Publication atomically retires the prior active revision. Database guards preserve published/retired copy and prohibit hard deletion. Existing append-only review/delivery guards are retained.
- Campaign creation pins published copy/version, classification, channel, preference and audience. No API accepts a caller-supplied consent override or delivery result.
- Recipient preview exposes counts only, filtering active client/driver accounts by preferences, marketing consent, verified channel identity and WhatsApp opt-in. Staff are excluded. Unsupported push registrations yield no eligible recipients.
- Previews expire after five minutes and bind actor, session, campaign version and a current eligibility fingerprint. Scheduling requires an exact current preview, at least one eligible recipient, an eligible published revision, a future instant within 90 days and the EAT timezone. Consent changes require another preview.
- Scheduling records intent only. Provider delivery is visibly Not connected. No real message, callback or delivery result is manufactured. Real queued dispatch with send-time consent rechecks is Phase 6 work.
- Cancellation is reasoned, confirmed, freshly authenticated, versioned and audited. Idempotent replay retains its key and repeats current permission/fresh-proof checks.
- All communications workflows require global assignment-bound scope; write routes additionally require read access before cached replay. Legacy direct content-publish/message-send routes reject writes and point to the protected workflows.
- Historical records lacking the new workflow evidence remain explicitly read only. No campaign copy/hash/recipient audience is invented for them.
- Unsaved new/existing bilingual drafts survive cancelled workspace navigation. Tabs, filters, record selection, creation, pagination and the staff-centre link require keep-editing/discard; browser unload also warns.
- No shipping images, brand assets, design tokens, DESIGN.md or PRODUCT.md were replaced. Supplied A20 catalogue/preview composition is retained; mobile stacks the panels and the table scrolls inside its named focusable region.

## Local verification

- SQLite: 19 A20 and existing staff-notification API tests, 311 assertions PASS.
- PostgreSQL: the same 19 tests, 311 assertions PASS against a uniquely named disposable local database; exact database and temporary source copy removed afterward. Includes immutable evidence and A20 migration down/up tests.
- Browser: 20 A20 and staff-notification acceptance tests PASS after the review fix. Includes new draft creation, language review/publication, campaign creation, consent preview, EAT scheduling, cancellation, stale/uncertain response handling, read-only access, historical records, unsaved navigation and original alerts.
- Four EN/SW desktop/mobile axe/overflow checks PASS. Unsaved-dialog axe checks PASS at 1440px and 390px. Ten valid captures inspected (eight catalogue/campaign plus two discard-dialog captures).
- Frontend unit suite: 33 files / 146 tests PASS, one worker and a 20-second local budget for existing slow tests.
- TypeScript, production build, ESLint (0 errors; existing TanStack compiler warning), Pint and the full admin PHPStan scope PASS. Existing large-bundle build advisory remains.
- Canonical contract 0.1.44: 240 operations, 140 guarded mutations, 2,847 references validated. Actual cookie/MFA A20 template/campaign/preview/delivery DTOs validate against the contract.
- Fresh visual reviewer initially found one P2 unsaved-copy navigation defect. After one correction batch, scored it resolved; final disposition ship at the scope of that fix and supplied UI/source evidence. Detector produced no verdict: its single invocation required an attached CDP page. Earlier context launcher failure was not retried.

## Existing baseline limitations

The initial full SQLite API run executed 558 tests / 17,026 assertions and had eight errors, three failures and seven skips. An untouched current-staging archive reproduced all eleven failing cases in a 35-test comparison: partner `shop_id` index errors during older migration rollback, an existing support screenshot permission expectation, and pre-existing module graph/leaf-boundary violations. A20's new Identity dependency is declared explicitly; unrelated module allowances were not loosened. No whole-suite green result is claimed.

Dependency lockfiles are unchanged. Local advisory checks found two medium Carbon advisories (CVE-2026-141398 and CVE-2026-140253) affecting the existing locked dependency, and one low transitive minimatch advisory. npm reports zero high/critical findings. Composer audit is not clean. These are recorded rather than hidden or ignored.

No hosted CI success, staging migration, authenticated live A20 smoke test, real provider delivery or production deployment is claimed. The new reviewed migration is `2026_12_13_000001_complete_communication_workflows.php`; it must be applied to the verified staging target before the UI is released. Do not merge/deploy based on this report as a claim that existing repository failures are resolved.
