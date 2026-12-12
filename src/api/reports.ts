import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';

/** A21 Reports: one filter set (period, area, audience) for every view and for the export of that view. */
export type Report = components['schemas']['ConsoleReport'];
export type ReportKind = Report['kind'];
export type ReportAudience = 'all' | 'clients' | 'drivers';
export type ReportFilters = { from: string; to: string; audience: ReportAudience; area_id?: string };
export type ReportExport = components['schemas']['ConsoleReportExport'];
export const REPORT_KINDS: ReportKind[] = ['verification', 'trips', 'memberships', 'ecosystem'];

const base = '/api/v1/admin/console';
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const timestamp = z.iso.datetime({ offset: true });
const metric = z.object({ key: z.string(), numerator: count.nullable(), denominator: count.nullable(), amount: z.object({ currency: z.literal('TZS'), amount_minor: count }).nullable(),
  availability: z.enum(['available', 'unavailable']), unavailable_reason: z.string().nullable(), previous_numerator: count.nullable().optional(), previous_amount_minor: count.nullable().optional() });
const cell = z.object({ key: z.string(), numerator: count.nullable(), denominator: count.nullable(), amount_minor: count.nullable(), availability: z.enum(['available', 'unavailable']) });
const kind = z.enum(['verification', 'trips', 'memberships', 'ecosystem']);
const report = z.object({
  kind, period_start: timestamp, period_end: timestamp, timezone: z.literal('Africa/Dar_es_Salaam'), automation_available: z.boolean().nullable(),
  metrics: z.array(metric),
  trend: z.object({ key: z.string(), unit: z.enum(['percent', 'count', 'tzs']), points: z.array(z.object({ date: z.iso.date(), numerator: count, denominator: count.nullable(), amount_minor: count.nullable() })).max(93) }),
  breakdown: z.object({ key: z.string(), total: count, items: z.array(z.object({ key: z.string(), count, amount_minor: count.nullable() })) }),
  rows: z.object({ key: z.string(), items: z.array(z.object({ key: z.string(), cells: z.array(cell) })) }),
  filters: z.object({ area_id: z.string().nullable(), audience: z.enum(['all', 'clients', 'drivers']) }),
  areas: z.array(z.object({ id: z.string(), name: z.object({ en: z.string(), sw: z.string() }) })),
});
const receipt = z.object({ id: z.string().min(1), version: z.number().int().positive(), kind, row_count: count.nullable(), sha256: z.string().regex(/^[a-f0-9]{64}$/).nullable(), status: z.enum(['queued', 'ready', 'failed', 'expired']), expires_at: timestamp.nullable() });

export const reportKeys = { all: ['reports'] as const, report: (kind: ReportKind, filters: ReportFilters) => ['reports', kind, filters] as const };

export async function loadReport(reportKind: ReportKind, filters: ReportFilters, signal?: AbortSignal): Promise<{ report: Report; updatedAt: string }> {
  const query = new URLSearchParams({ from: filters.from, to: filters.to, audience: filters.audience, ...(filters.area_id ? { area_id: filters.area_id } : {}) });
  const response = z.object({ data: report, meta: z.object({ server_time: timestamp }) }).safeParse(await staffRequest(`${base}/reports/${reportKind}?${query}`, undefined, signal));
  if (!response.success || response.data.data.kind !== reportKind) throw new StaffAuthError(0, 'unavailable');
  return { report: response.data.data as Report, updatedAt: response.data.meta.server_time };
}

/** Export exactly the report shown for these filters; the API requires a reason, confirmation and a fresh password proof. */
export async function exportReport(reportKind: ReportKind, filters: ReportFilters, command: components['schemas']['ConfirmedVersion'], key: string): Promise<ReportExport> {
  const value = z.object({ data: receipt }).safeParse(await staffRequest(`${base}/reports/exports`, { kind: reportKind, filters: { from: filters.from, to: filters.to, audience: filters.audience, area_id: filters.area_id ?? null },
    reason: command.reason, confirmed: command.confirmed }, undefined, false, key));
  if (!value.success) throw new StaffAuthError(0, 'unavailable');
  return value.data.data;
}

export async function loadReportExport(exportId: string, signal?: AbortSignal): Promise<ReportExport> {
  const value = z.object({ data: receipt }).safeParse(await staffRequest(`${base}/report-exports/${encodeURIComponent(exportId)}/status`, undefined, signal));
  if (!value.success || value.data.data.id !== exportId) throw new StaffAuthError(0, 'unavailable');
  return value.data.data;
}

export async function downloadReport(exportId: string): Promise<Blob> {
  const value = await staffRequest(`${base}/report-exports/${encodeURIComponent(exportId)}`, undefined, undefined, false, undefined, 'POST', 'csv');
  if (!(value instanceof Blob)) throw new StaffAuthError(0, 'unavailable');
  return value;
}

/** EAT calendar-day window ending today, as UTC instants: [start of the first day, start of tomorrow). */
export function reportPeriod(days: number, now = new Date()): { from: string; to: string } {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dar_es_Salaam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const tomorrow = Date.parse(`${day}T00:00:00+03:00`) + 86_400_000;
  return { from: new Date(tomorrow - days * 86_400_000).toISOString(), to: new Date(tomorrow).toISOString() };
}
