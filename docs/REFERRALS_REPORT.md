# A13 referral and reward administration

Adds All referrals, Needs review, Reward ledger and Programme tabs with server-side filters/counts/pagination and masked read-only case records. Invitation, qualification and reward states remain separate. Ledger entries describe recorded credits/reversals, never a cash balance or payout. Programme values and publishing remain not approved/unavailable until independent governance exists. No commands issue rewards or change a referral.

API contract 0.1.25 is pinned to merged API commit ec22ef9d009e3a483fc75774fe0cec534ab2765a (API PR #69). Both participants must be in current capability-bound scope. Private names/contact details/reasons/evidence are omitted. Failed/denied/malformed reads hide cached records and totals; requests support cancellation and expired sessions return to sign-in. Draft programme values cannot be advertised by the client validator.

Uses the existing shell, supplied brand assets, Notification Center and shared components. The stored A13 native reference governs the four-tab/four-metric/table/guardrail composition. EN/SW and mobile layouts are supported. The native edit-draft control becomes View programme status while programme commands remain unavailable. A scoped audience filter is additive. Original design references and comparisons stay in the private API repository.

Local typecheck, lint and 110 unit/component tests passed. Eleven browser scenarios cover EN/SW desktop/mobile accessibility, tabs, filters, recorded ledger, case reading, malformed responses, permission loss, empty/recovery and keyboard behavior. A desktop screenshot exceeded its unchanged 30-second test limit under WSL load and was rerun after clearing that load. Exact-source remote browser/private-native CI is required before merge. The API full local suite was interrupted under resource pressure; complete backend CI is required.

No real reward/payment/provider operations were performed. Authenticated live staging smoke and production deployment remain unverified. Investigation decisions, programme governance and reward approval continue in A14/A15/A27.
