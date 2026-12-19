import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';
import type { ConfirmedCommand } from '../design/components';

export type OfferFields = components['schemas']['OfferGovernanceFields'];
export type OfferProposal = components['schemas']['ConsoleOfferProposal'];
export type OfferContext = components['schemas']['ConsoleOfferGovernanceContextResponse'];
export type OfferPublication = NonNullable<OfferProposal['publication']>;
export type OfferAction = 'create' | 'edit' | 'submit' | 'approve' | 'reject' | 'publish' | 'approve-en' | 'reject-en' | 'approve-sw' | 'reject-sw';
const id = z.string().regex(/^[0-9]{1,18}$/);
const version = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const date = z.iso.datetime({ offset: true });
const copy = z.object({ en: z.string(), sw: z.string() });
const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const offerFieldsSchema: z.ZodType<OfferFields> = z.object({
  title: copy, terms: copy, audience: z.enum(['all', 'clients', 'drivers']).nullable(),
  eligible_plans: z.array(z.string()).max(50).nullable(), redemption_limit: z.number().int().min(1).max(1_000_000).nullable(),
  starts_at: date.nullable(), ends_at: date.nullable(),
});
export const offerProposalSchema: z.ZodType<OfferProposal> = z.object({
  id, partner_id: id, version, status: z.enum(['draft', 'pending', 'approved', 'rejected', 'published']), fields: offerFieldsSchema,
  requested_by: id, reviewed_by: id.nullable(), request_hash: hash, source_current: z.boolean(), missing_fields: z.array(z.string()),
  language_reviews: z.array(z.object({ language: z.enum(['en', 'sw']), status: z.enum(['not_reviewed', 'approved', 'rejected']), reviewed_by: id.nullable() })).length(2),
  can_edit: z.boolean(), can_review_copy: z.boolean(), can_submit: z.boolean(), can_review: z.boolean(), can_approve: z.boolean(), can_publish: z.boolean(),
  publication: z.object({ id, version, status: z.enum(['published', 'paused']) }).nullable(),
});
const meta = z.object({ server_time: date, savings_changed: z.literal(false) });
const context: z.ZodType<OfferContext> = z.object({
  data: z.object({
    partner: z.object({ id, version, name: z.string(), category: z.string(), source_hash: hash, blockers: z.array(z.string()) }),
    drafts: z.array(offerProposalSchema), plans: z.array(z.object({ code: z.string(), name: z.string() })),
    pagination: z.object({ page: version, per_page: version.max(100), last_page: version, total: z.number().int().nonnegative() }),
  }), meta,
});
const result = z.object({ data: offerProposalSchema, meta });
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const response = schema.safeParse(value);
  if (!response.success) throw new StaffAuthError(0, 'unavailable');
  return response.data;
}
const base = '/api/v1/admin/console';
export const offerGovernanceKeys = {
  all: (partnerId: string) => ['partners', 'offer-governance', partnerId] as const,
  list: (partnerId: string, page: number) => ['partners', 'offer-governance', partnerId, page] as const,
};
export async function loadOfferContext(partnerId: string, page: number, signal?: AbortSignal) {
  return parse(context, await staffRequest(`${base}/partners/${encodeURIComponent(partnerId)}/offer-governance?page=${page}`, undefined, signal));
}
export async function offerCommand(partnerId: string, action: OfferAction, row: OfferProposal | null, fields: OfferFields, partnerVersion: number, command: ConfirmedCommand) {
  const language = action.endsWith('-en') ? 'en' : action.endsWith('-sw') ? 'sw' : null;
  const review = action === 'approve' || action === 'reject' || language !== null;
  const suffix = action === 'create' ? '' : `/${encodeURIComponent(row?.id ?? '')}${action === 'edit' ? '' : `/${language ? 'language-reviews' : review ? 'review' : action}`}`;
  const body = {
    reason: command.reason, confirmed: command.confirmed,
    ...(row ? { version: command.version } : {}),
    ...(['create', 'edit'].includes(action) ? { fields, partner_version: partnerVersion } : {}),
    ...(review ? { request_hash: row?.request_hash, decision: action.startsWith('reject') ? 'reject' : 'approve', ...(language ? { language } : {}) } : {}),
  };
  return parse(result, await staffRequest(`${base}/partners/${encodeURIComponent(partnerId)}/offer-drafts${suffix}`, body, undefined, false, command.idempotencyKey, action === 'edit' ? 'PATCH' : 'POST')).data;
}
export async function pauseGovernedOffer(publication: OfferPublication, command: ConfirmedCommand) {
  return parse(z.object({ data: z.object({ id, version, status: z.literal('paused') }), meta }), await staffRequest(`${base}/offers/${encodeURIComponent(publication.id)}/pause`,
    { version: command.version, reason: command.reason, confirmed: command.confirmed }, undefined, false, command.idempotencyKey)).data;
}

export async function archiveGovernedOffer(offerId: string, command: ConfirmedCommand) {
  return parse(z.object({ data: z.object({ id, version, status: z.literal('deleted') }), meta }), await staffRequest(`${base}/offers/${encodeURIComponent(offerId)}/archive`,
    { version: command.version, reason: command.reason, confirmed: command.confirmed }, undefined, false, command.idempotencyKey)).data;
}

const offerRequestSchema = z.object({
  id, version, status: z.enum(['submitted', 'withdrawn', 'proposed', 'declined']), shop_id: id, shop_name: z.string().nullable(), requested_by: id,
  title: copy, audience: z.enum(['all', 'clients', 'drivers']), discount_percent: z.number().int(), discount_code: z.string(),
  starts_at: date, ends_at: date, partner: z.object({ id, name: z.string(), version }).nullable(), draft_id: id.nullable(),
  // The live offer the partner's own publication listed from this request; staff have nothing to publish then.
  listed_offer: z.object({ id, partner_id: id, status: z.string().min(1).max(32), version }).nullable().optional(),
});
export type OfferRequest = z.infer<typeof offerRequestSchema>;
const offerRequests = z.object({
  data: z.object({ requests: z.array(offerRequestSchema), pagination: z.object({ page: version, per_page: version, last_page: version, total: z.number().int().nonnegative() }) }),
});
/**
 * Offers shop owners sent from the merchant app or website, newest first. The API cannot filter them by partner,
 * so the caller matches them on partner.id and draft_id; `complete` is false when older requests were left out.
 */
export async function loadOfferRequests(signal?: AbortSignal) {
  const body = parse(offerRequests, await staffRequest(`${base}/offer-requests?per_page=100`, undefined, signal)).data;
  return { requests: body.requests, complete: body.pagination.total <= body.requests.length };
}
const proposed = z.object({ data: z.object({ request: offerRequestSchema, proposal: offerProposalSchema, published: z.boolean().optional() }), meta });
/**
 * Turn a partner's request into a proposal for this partner. With `publish`, a Super Administrator approves and
 * publishes it in the same step when its terms are complete; otherwise the proposal stays open for editing.
 */
export async function proposeOfferRequest(request: OfferRequest, partner: { id: string; version: number }, publish: boolean, command: ConfirmedCommand) {
  const body = { version: command.version, reason: command.reason, confirmed: command.confirmed, partner_id: Number(partner.id), partner_version: partner.version, ...(publish ? { publish: true } : {}) };
  const data = parse(proposed, await staffRequest(`${base}/offer-requests/${encodeURIComponent(request.id)}/proposal`, body, undefined, false, command.idempotencyKey)).data;
  return { request: data.request, proposal: data.proposal, published: data.published === true };
}
export async function declineOfferRequest(request: OfferRequest, command: ConfirmedCommand) {
  const body = { version: command.version, reason: command.reason, confirmed: command.confirmed };
  return parse(z.object({ data: z.object({ request: offerRequestSchema }), meta }), await staffRequest(`${base}/offer-requests/${encodeURIComponent(request.id)}/decline`, body, undefined, false, command.idempotencyKey)).data.request;
}
