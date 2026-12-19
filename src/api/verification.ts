import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';

export type VerificationCase = components['schemas']['VerificationCaseDetail'];
export type VerificationSummary = components['schemas']['VerificationCaseSummary'];
export type ReviewDocument = components['schemas']['Document'];
export type Extraction = components['schemas']['Extraction'];
export type Disclosure = components['schemas']['VerificationDisclosure'];
export type RejectionPreview = components['schemas']['RejectionPreview'];
export type DecisionResult = components['schemas']['VerificationDecisionResult'];
export type Delivery = components['schemas']['VerificationDelivery'];
export type PreviewCommand = components['schemas']['RejectionPreviewRequest'];
export type DecisionCommand = components['schemas']['DocumentDecision'];
export type FieldCommand = components['schemas']['ExtractionEdit'];
export type FieldUpdate = components['schemas']['VerificationFieldUpdate'];
const date = z.iso.datetime({ offset: true });
const id = z.string().min(1);
const version = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const metadata = { id, version, created_at: date, updated_at: date, created_by: id.nullable(), updated_by: id.nullable() };
const extraction: z.ZodType<Extraction> = z.object({ ...metadata, field: z.string(), extracted_value: z.string().nullable(), profile_value: z.string().nullable(),
  confidence: z.number().min(0).max(1).nullable(), provider: z.string().nullable(), flagged: z.boolean(), confirmed_by: id.nullable() });
const kind = z.enum(['nida','licence','police_report','photo','insurance','latra']);
const docStatus = z.enum(['pending','under_review','verified','rejected','expired','superseded']);
const document: z.ZodType<ReviewDocument> = z.object({ ...metadata, account_id: id, kind, status: docStatus, expires_on: z.iso.date().nullable(),
  evidence_id: id, extractions: z.array(extraction), driver_details_confirmed: z.boolean(), mime: z.string(), evidence_available: z.boolean() });
const caseBase = { ...metadata, account_id: id, display_name: z.string(), assigned_to: id.nullable(), closed_at: date.nullable(),
  status: z.enum(['not_started','pending','under_review','verified','rejected','suspended','expired']),
  exception_reasons: z.array(z.enum(['low_confidence','name_mismatch','face_inconclusive','duplicate','tampering','appeal','automation_unavailable'])),
  queued_at: date, sla_hours: z.number().int().nonnegative(), sla_proposed: z.boolean(), automation_available: z.boolean() };
const summary: z.ZodType<VerificationSummary> = z.object({ ...caseBase, documents: z.array(z.object({ id, kind, status: docStatus })) });
const detail: z.ZodType<VerificationCase> = z.object({ ...caseBase, documents: z.array(document), history: z.array(z.object({ id, document_id: id, actor_id: id, decision: z.enum(['approved','rejected']), created_at: date })).max(25) });
const disclosure: z.ZodType<Disclosure> = z.object({ id: z.uuid(), document_id: id, document_version: version, expires_at: date, extractions: z.array(extraction) });
const preview: z.ZodType<RejectionPreview> = z.object({ preview_id: id, document_id: id, document_version: version, copy_hash: z.string().length(64), member_message: z.object({ en: z.string(), sw: z.string() }), expires_at: date });
const delivery: z.ZodType<Delivery> = z.object({ app: z.literal('recorded'), whatsapp: z.enum(['queued','not_opted_in','not_verified','not_configured']) });
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new StaffAuthError(0, 'unavailable');
  return result.data;
}
const base = '/api/v1/admin/console/verification';
export async function loadCases(filters: { page: number; filter: string; reason: string }, signal?: AbortSignal) {
  const query = new URLSearchParams({ page: String(filters.page), filter: filters.filter });
  if (filters.reason) query.set('reason', filters.reason);
  return parse(z.object({ data: z.array(summary), meta: z.object({ server_time: date, pagination: z.object({ page: version, per_page: version, total: z.number().int().nonnegative(), last_page: version }) }) }), await staffRequest(`${base}/cases?${query}`, undefined, signal));
}
export async function loadCase(caseId: string, signal?: AbortSignal) {
  return parse(z.object({ data: detail }), await staffRequest(`${base}/cases/${encodeURIComponent(caseId)}`, undefined, signal)).data;
}
export async function claimCase(caseId: string, command: components['schemas']['ConfirmedVersion'], key: string) {
  return parse(z.object({ data: detail }), await staffRequest(`${base}/cases/${encodeURIComponent(caseId)}/claim`, command, undefined, false, key)).data;
}
export async function discloseDocument(docId: string, command: components['schemas']['VerificationDisclosureRequest'], key: string, signal?: AbortSignal) {
  return parse(z.object({ data: disclosure }), await staffRequest(`${base}/documents/${encodeURIComponent(docId)}/disclosures`, command, signal, false, key)).data;
}
export async function readEvidence(docId: string, command: components['schemas']['VerificationEvidenceRequest'], signal?: AbortSignal): Promise<Blob> {
  const result = await staffRequest(`${base}/documents/${encodeURIComponent(docId)}/evidence`, command, signal, false, crypto.randomUUID(), 'POST', 'blob');
  if (!(result instanceof Blob)) throw new StaffAuthError(0, 'unavailable');
  return result;
}
export async function editExtraction(docId: string, fieldId: string, command: FieldCommand, key: string) {
  return parse(z.object({ data: z.object({ extraction, document_version: version, case_version: version }) }), await staffRequest(`${base}/documents/${encodeURIComponent(docId)}/extractions/${encodeURIComponent(fieldId)}`, command, undefined, false, key, 'PATCH')).data;
}
export async function previewRejection(docId: string, command: PreviewCommand, key: string) {
  return parse(z.object({ data: preview }), await staffRequest(`${base}/documents/${encodeURIComponent(docId)}/rejection-previews`, command, undefined, false, key)).data;
}
export async function decideDocument(docId: string, command: DecisionCommand, key: string) {
  return parse(z.object({ data: z.object({ document, delivery }) }), await staffRequest(`${base}/documents/${encodeURIComponent(docId)}/decisions`, command, undefined, false, key)).data;
}
