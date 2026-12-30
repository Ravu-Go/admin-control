import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';

export type Membership = components['schemas']['ConsoleMembership'];
export type MembershipPlan = components['schemas']['ConsoleMembershipPlan'];
export type Proposal = components['schemas']['ConsolePlanProposal'];
const id = z.string().min(1), date = z.iso.datetime({ offset: true }), integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), version = integer.positive();
export type FleetTier = components['schemas']['FleetTier'];
const fleetTier: z.ZodType<FleetTier> = z.object({ code: z.enum(['ENTRY', 'PROFESSIONAL', 'PREMIUM', 'ENTERPRISE']), min_vehicles: z.number().int().min(2), max_vehicles: z.number().int().min(2).nullable(),
  account_fee_minor: z.number().int().nonnegative().nullable(), vehicle_fee_minor: z.number().int().nonnegative().nullable(), benefits: z.array(z.object({ en: z.string(), sw: z.string() })) });
const planCode = z.string().regex(/^[A-Z][A-Z0-9_-]{1,19}$/);
const vehicleTypes = z.array(z.enum(['motorcycle', 'tuktuk', 'car', 'private_car'])).min(1).max(4).nullable();
const benefitItem = z.object({ en: z.string().min(1).max(200), sw: z.string().min(1).max(200) });
const benefitList = z.object({ en: z.string(), sw: z.string(), items: z.array(benefitItem).min(1).max(20) });
const fields = { id, version, account_id: id, display_name: z.string(), account_status: z.string(), plan_id: id, plan_code: z.string().nullable(), status: z.string(), period_status: z.enum(['active', 'due_soon', 'grace', 'upcoming', 'inactive']), starts_at: date, ends_at: date, auto_debit: z.literal(false), area_code: z.string().nullable(), dispatch_blockers: z.array(z.string()) };
const membership: z.ZodType<Membership> = z.object(fields);
const policy = z.enum(['not_approved', 'pending', 'approved']);
const plan: z.ZodType<MembershipPlan> = z.object({ id, version, code: planCode, name: z.string().min(1).max(80), vehicle_types: vehicleTypes, active: z.boolean(), annual_price_minor: integer, currency: z.literal('TZS'), benefits: z.record(z.string(), z.unknown()).nullable(), benefits_status: policy, grace_days: integer.max(365).nullable(), grace_status: policy , subscriber_count: integer });
const proposal: z.ZodType<Proposal> = z.object({ id, version, code: planCode, name: z.string().nullable(), vehicle_types: vehicleTypes, active: z.boolean().nullable(), is_new: z.boolean(), status: z.enum(['draft', 'pending', 'approved', 'rejected', 'published']), requested_by: id, reviewed_by: id.nullable(), annual_price_minor: integer, currency: z.literal('TZS'), benefits: benefitList.nullable(), grace_days: integer.max(365).nullable(), request_hash: z.string().regex(/^[a-f0-9]{64}$/), created_at: date, updated_at: date , new_code: planCode.nullable(), outdated: z.boolean() });
const pagination = z.object({ page: version, last_page: version, per_page: version.max(100), total: integer });
function parse<T>(schema: z.ZodType<T>, value: unknown): T { const result = schema.safeParse(value); if (!result.success) throw new StaffAuthError(0, 'unavailable'); return result.data; }
const base = '/api/v1/admin/console';
export const membershipKeys = { all: ['memberships'] as const, plans: ['memberships', 'plans'] as const, list: (status: string, page: number, area: string) => ['memberships', 'list', status, page, area] as const, detail: (id: string) => ['memberships', 'detail', id] as const, proposals: (page: number, status = '') => ['memberships', 'proposals', page, status] as const };
export async function loadPlans(signal?: AbortSignal) { return parse(z.object({ data: z.array(plan), meta: z.object({ server_time: date, auto_debit: z.literal(false), billing_period: z.literal('annual'), fleet_tiers: z.array(fleetTier) }) }), await staffRequest(`${base}/membership-plans`, undefined, signal)); }
export async function loadMemberships(status: string, page: number, area: string, signal?: AbortSignal) { return parse(z.object({ data: z.array(membership), meta: z.object({ server_time: date, areas: z.array(z.string()), pagination }) }), await staffRequest(`${base}/memberships?status=${encodeURIComponent(status)}&page=${page}${area ? `&area_code=${encodeURIComponent(area)}` : ''}`, undefined, signal)); }
export async function loadMembership(membershipId: string, signal?: AbortSignal) { return parse(z.object({ data: z.object({ ...fields, renewals: z.array(z.object({ id, payment_id: id, plan_id: id, starts_at: date, ends_at: date, annual_price_minor: integer, currency: z.literal('TZS') })).max(50) }) }), await staffRequest(`${base}/memberships/${encodeURIComponent(membershipId)}`, undefined, signal)); }
const commandBody = (command: components['schemas']['ConfirmedVersion']) => ({ version: command.version, reason: command.reason, confirmed: command.confirmed });
export async function remindMembership(id: string, command: components['schemas']['ConfirmedVersion'], key: string) { return parse(z.object({ data: z.object({ id: z.string(), version, notification_id: z.string().nullable(), delivery: z.enum(['in_app', 'suppressed_by_preference']) }) }), await staffRequest(`${base}/memberships/${encodeURIComponent(id)}/reminders`, commandBody(command), undefined, false, key)).data; }
export type ProposalFilter = '' | 'open' | 'published' | 'rejected';
export async function loadProposals(page: number, signal?: AbortSignal, status: ProposalFilter = '') { return parse(z.object({ data: z.array(proposal), meta: z.object({ server_time: date, pagination }) }), await staffRequest(`${base}/membership-plan-drafts?page=${page}${status ? `&status=${status}` : ''}`, undefined, signal)); }
export type BenefitItem = components['schemas']['PlanBenefitItem'];
/** `code` names the published plan to change; a new plan omits it and the API generates one from category and name. */
export type ProposalFields = { code?: string | undefined; new_code?: string | null | undefined; name?: string | undefined; annual_price_minor: number; benefits: { items: BenefitItem[] } | null; grace_days: number | null; vehicle_types: components['schemas']['VehicleType'][]; active?: boolean | undefined };
/** Benefit lines of a published plan: the list when present, otherwise its single bilingual text. */
export function planBenefits(benefits: Record<string, unknown> | null): BenefitItem[] {
  if (!benefits) return [];
  const items = z.array(benefitItem).safeParse(benefits.items);
  if (items.success) return items.data;
  return typeof benefits.en === 'string' && typeof benefits.sw === 'string' && benefits.en.trim() ? [{ en: benefits.en, sw: benefits.sw }] : [];
}
export async function saveProposal(id: string | null, fields: ProposalFields, command: components['schemas']['ConfirmedVersion'], key: string) {
  const named = fields.name === undefined ? {} : { name: fields.name };
  const body = id ? { version: command.version, reason: command.reason, confirmed: command.confirmed, ...named, annual_price_minor: fields.annual_price_minor, benefits: fields.benefits, grace_days: fields.grace_days, vehicle_types: fields.vehicle_types, ...(fields.active === undefined ? {} : { active: fields.active }), ...(fields.new_code === undefined ? {} : { new_code: fields.new_code }) } : { ...(fields.code === undefined ? {} : { code: fields.code }), ...named, annual_price_minor: fields.annual_price_minor, benefits: fields.benefits, grace_days: fields.grace_days, vehicle_types: fields.vehicle_types, ...(fields.active === undefined ? {} : { active: fields.active }), ...(fields.new_code ? { new_code: fields.new_code } : {}), reason: command.reason, confirmed: command.confirmed };
  return parse(z.object({ data: proposal }), await staffRequest(`${base}/membership-plan-drafts${id ? `/${encodeURIComponent(id)}` : ''}`, body, undefined, false, key, id ? 'PATCH' : 'POST')).data;
}
/**
 * Super Administrator only (API enforced): records, approves and publishes the terms together, or saves nothing.
 * `planVersion` is the published plan's version when the editor opened; `draft` names an open proposal to publish the terms through.
 */
export async function publishPlanDirectly(fields: ProposalFields, planVersion: number | null, draft: Proposal | null, command: components['schemas']['ConfirmedVersion'], key: string) {
  const { code, new_code: newCode, name, active, ...terms } = fields;
  const body = { ...terms, ...(code === undefined || planVersion === null ? {} : { code, version: planVersion }), ...(name === undefined ? {} : { name }), ...(active === undefined ? {} : { active }), ...(newCode ? { new_code: newCode } : {}),
    ...(draft ? { draft_id: draft.id, draft_version: draft.version } : {}), reason: command.reason, confirmed: command.confirmed };
  return parse(z.object({ data: proposal }), await staffRequest(`${base}/membership-plan-drafts/direct`, body, undefined, false, key)).data;
}
export type ProposalAction = 'submit' | 'review' | 'publish';
export async function actOnProposal(record: Proposal, action: ProposalAction, command: components['schemas']['ConfirmedVersion'], key: string, decision: 'approve' | 'reject' = 'approve') { return parse(z.object({ data: proposal }), await staffRequest(`${base}/membership-plan-drafts/${encodeURIComponent(record.id)}/${action}`, action === 'review' ? { ...commandBody(command), decision, request_hash: record.request_hash } : commandBody(command), undefined, false, key)).data; }
/** Changes a published plan's code at once: any plan manager while it has no subscribers, otherwise only a Super Administrator (API enforced). */
export async function changePlanCode(planId: string, code: string, command: components['schemas']['ConfirmedVersion'], key: string) {
  return parse(z.object({ data: plan }), await staffRequest(`${base}/membership-plans/${encodeURIComponent(planId)}/code`, { ...commandBody(command), code }, undefined, false, key)).data;
}
