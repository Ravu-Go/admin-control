import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';

export type RegistrationDocument = components['schemas']['RegistrationDocument'];
export type RegistrationDocuments = components['schemas']['RegistrationDocumentsResponse'];
type EvidenceRequest = components['schemas']['RegistrationDocumentEvidenceRequest'];
export type BusinessKind = 'partners' | 'shops';
const id = z.string().regex(/^[0-9]{1,18}$/);
const version = z.number().int().positive();
const document: z.ZodType<RegistrationDocument> = z.strictObject({
  id, version, type: z.enum(['business_licence', 'tin_certificate', 'brela_registration', 'owner_id', 'branch_licence']),
  location_id: id.nullable(), location_label: z.string().nullable(),
  mime: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']), size: z.number().int().positive().max(5_242_880),
  uploaded_at: z.iso.datetime({ offset: true }), available: z.boolean(),
});
const response: z.ZodType<RegistrationDocuments> = z.strictObject({ data: z.array(document).max(200), meta: z.strictObject({
  record_version: version, business_version: version.nullable(), server_time: z.iso.datetime({ offset: true }), request_id: z.string().nullable(),
}) });
const path = (kind: BusinessKind, recordId: string) => `/api/v1/admin/console/${kind}/${encodeURIComponent(recordId)}/registration-documents`;
export async function loadRegistrationDocuments(kind: BusinessKind, recordId: string, signal?: AbortSignal) {
  const parsed = response.safeParse(await staffRequest(path(kind, recordId), undefined, signal));
  if (!parsed.success) throw new StaffAuthError(0, 'unavailable');
  return parsed.data;
}
export async function readRegistrationDocument(kind: BusinessKind, recordId: string, documentId: string, command: EvidenceRequest, signal?: AbortSignal): Promise<Blob> {
  // Each private response consumes a fresh key. Never cache a file or replay a successful disclosure.
  const blob = await staffRequest(`${path(kind, recordId)}/${encodeURIComponent(documentId)}/evidence`, command, signal, false, crypto.randomUUID(), 'POST', 'blob');
  if (!(blob instanceof Blob) || blob.size === 0 || blob.size > 5_242_880) throw new StaffAuthError(0, 'unavailable');
  return blob;
}
