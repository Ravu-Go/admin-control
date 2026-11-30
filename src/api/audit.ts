import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest } from './staff-auth';

type Generated = components['schemas']['ConsoleAuditEntry'];
/** Value snapshots are free-form JSON written by the API; they are shown, never interpreted. */
export type AuditEntry = Omit<Generated, 'changes' | 'old_values' | 'new_values'> & { changes: unknown; old_values: unknown; new_values: unknown };
export type AuditCategory = 'all' | 'sign_in' | 'members' | 'staff' | 'accounts' | 'access' | 'configuration' | 'financial';
export type AuditPage = { data: AuditEntry[]; total: number; page: number; lastPage: number };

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
  const result = z.object({ data: z.array(entry), meta: z.object({ pagination: z.object({ total: z.number().int().nonnegative(), page: z.number().int().positive(), last_page: z.number().int().positive() }) }) })
    .parse(await staffRequest(`/api/v1/admin/console/audit?${query}`, undefined, signal));
  return { data: result.data, total: result.meta.pagination.total, page: result.meta.pagination.page, lastPage: result.meta.pagination.last_page };
}
