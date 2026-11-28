# Ravu Admin UX contract

Business permissions, state transitions and privacy rules come from the private API repository's docs/admin/BRIEF.md, DECISIONS.md and openapi/admin.yaml. DESIGN.md owns the current tokens and approved header conventions. This map records existing owners; it introduces no replacement UI library.

| Capability | Canonical owner | Source of truth | Allowed variants | Verification |
|---|---|---|---|---|
| Select/Listbox | Native HTML select styled with application tokens | DESIGN.md; maintained sibling filters | Native OS keyboard and popup behavior | tests/overview.spec.ts; tests/staff-management.spec.ts |
| Form | React Hook Form + Zod for reviewed commands; design/components.tsx ConfirmDialog | API request schemas and brief confirmation/version rules | Inline account review; confirmed dialog; existing editors | tests/accounts.spec.ts; src/design/components.test.tsx |
| CRUD | staffRequest + generated API types; TanStack Query; React Router | Canonical API contract and admin-contract.lock.json | Directory/detail; versioned status command; history-preserving closure in Administration | tests/accounts.spec.ts; tests/super-admin.spec.ts |

Accounts has no bulk selection, money movement, unmasking, or executable export. Account IDs and view choices may be routed; personal contact/name search must not enter URLs. Directory filters narrow the source dataset through the server. Each review section uses shared Tabs and TabPanel. Unconnected workflow sections say so explicitly.

StaffSessionProvider clears query state on expiry/sign-out. Account confirmation drafts stay in component memory; no personal reasons are saved in persistent browser storage. Failed/uncertain writes preserve the draft and block confirmation until the server record is reloaded. A changed status requires returning to review the recorded result; reinstatement is separate. Successful retries use the same idempotency key for an unchanged payload. No optimistic account-access success is displayed.

Feedback uses inline role=status or role=alert. Forms keep labels, field errors and first-error focus. Native field controls use the existing tokens. Account reason textareas grow with content; fixed minimum height preserves the native confirmation proportions. Account decisions are attributed/audited on the server. The UI cannot grant scope.

Static premium audit findings in older auth/administration/settings forms are recorded in the phase report; this contract does not declare those findings resolved. Runtime tests remain separate from the static audit.


Verification reuses the native select, ConfirmDialog, CriticalActionDialog, staffRequest and TanStack Query owners. Queue filter, reason and page are URL state and survive review/back navigation. Dates are explicitly labelled YYYY-MM-DD text fields; no new date-picker owner is introduced. Private extraction values and evidence object URLs stay only in the mounted review workspace, never in query caches or browser storage. They clear on expiry, hiding, record revision, access loss or leaving the workspace. Failed writes retain the mounted draft and stable idempotency key; leaving a rejection preview discards that draft. Final rejection requires a current server preview hash and explicit confirmation. No notification delivery is inferred from a queued record.

PDF evidence uses one lazy static-canvas owner (PdfEvidence). It has no interactive PDF layers or scripting; page/image/raster/time bounds and cleanup are mandatory. A failed or expired render cannot enable a document decision.

SOS reuses DataTable, SegmentedFilter, Pager, PageHeader, Panel, ConfirmDialog, CriticalActionDialog and native selects. SosLiveProvider owns the global scoped badge and one private websocket subscription. Reverb events invalidate API queries only; polling is labelled when no live subscription exists. Refresh does not extend server idle expiry. Lists keep filter/page in the URL and return links restore them. Contact/assignment drafts require explicit confirmation and retain typed values on stale-version blocking. Precise location, verified call links and narrative evidence live only in short-lived component memory, clear on hide/expiry/revision/access loss/unmount, and never enter query/storage caches. A call link is separate from a recorded contact attempt. Safe closure requires this incident's retained response evidence, follow-up owner, EN/SW copy review and explicit location/decision confirmation. No optimistic resolution or automatic emergency claims.

Shared InfoTip owns viewport-clamped fixed placement on hover, tap and keyboard focus. Escape closes it while retaining trigger focus; scrolling/resizing updates placement. Screen modules must reuse this owner rather than clipping or replacing guidance.
