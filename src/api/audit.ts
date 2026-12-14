import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';

type Generated = components['schemas']['ConsoleAuditEntry'];
/** Value snapshots are free-form JSON written by the API; they are shown, never interpreted. */
export type AuditEntry = Omit<Generated, 'changes' | 'old_values' | 'new_values'> & { changes: unknown; old_values: unknown; new_values: unknown };
export type AuditCategory = 'all' | 'sign_in' | 'members' | 'staff' | 'accounts' | 'access' | 'configuration' | 'financial';
export type AuditPage = { data: AuditEntry[]; total: number; page: number; lastPage: number; perPage?: number };

const person = z.object({ id: z.string(), kind: z.enum(['staff', 'rider', 'driver', 'partner', 'unknown']), label: z.string() });
const entry: z.ZodType<AuditEntry> = z.object({
  id: z.string(), occurred_at: z.iso.datetime({ offset: true }), action: z.string(), actor: person.nullable(),
  subject: z.object({ type: z.string(), id: z.string(), label: z.string().nullable() }), subject_version: z.number().int().nullable(),
  reason: z.string().nullable(), request_id: z.string().nullable(), changes: z.unknown(), old_values: z.unknown(), new_values: z.unknown(),
});

export async function loadAudit(filters: { page: number; category: AuditCategory; q: string }, signal?: AbortSignal): Promise<AuditPage> {
  const query = new URLSearchParams({ page: String(filters.page) });
  if (filters.category !== 'all') query.set('category', filters.category);
  if (filters.q.trim()) query.set('q', filters.q.trim().toLowerCase());
  const result = z.object({ data: z.array(entry), meta: z.object({ pagination: z.object({ total: z.number().int().nonnegative(), page: z.number().int().positive(), last_page: z.number().int().positive(), per_page: z.number().int().positive().optional() }) }) })
    .parse(await staffRequest(`/api/v1/admin/console/audit?${query}`, undefined, signal));
  return { data: result.data, total: result.meta.pagination.total, page: result.meta.pagination.page, lastPage: result.meta.pagination.last_page, ...(result.meta.pagination.per_page ? { perPage: result.meta.pagination.per_page } : {}) };
}

export type AuditExportFilters = components['schemas']['ConsoleAuditExportRequest']['filters'];
export type AuditExportReceipt = components['schemas']['ConsoleAuditExportReceipt'];

const receipt = z.object({
  id: z.string().regex(/^[1-9][0-9]{0,17}$/), version: z.number().int().positive(), kind: z.literal('audit'),
  row_count: z.number().int().nonnegative().max(1000), sha256: z.string().regex(/^[a-f0-9]{64}$/),
  status: z.literal('ready'), expires_at: z.iso.datetime({ offset: true }),
});

export async function createAuditExport(filters: AuditExportFilters, reason: string, key: string): Promise<AuditExportReceipt> {
  const command: components['schemas']['ConsoleAuditExportRequest'] = { filters, reason, confirmed: true };
  const parsed = z.object({ data: receipt }).safeParse(await staffRequest('/api/v1/admin/console/audit/exports', command, undefined, false, key));
  if (!parsed.success) throw new StaffAuthError(0, 'unavailable');
  return parsed.data.data;
}

export async function downloadAuditExport(id: string): Promise<Blob> {
  const value = await staffRequest(`/api/v1/admin/console/audit/exports/${encodeURIComponent(id)}`, undefined, undefined, false, undefined, 'POST', 'csv');
  if (!(value instanceof Blob)) throw new StaffAuthError(0, 'unavailable');
  return value;
}
