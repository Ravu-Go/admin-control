import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';

export type StaffNotification = components['schemas']['StaffNotification'];
const timestamp = z.iso.datetime({ offset: true });
const item: z.ZodType<StaffNotification> = z.object({
  id: z.string().min(1), version: z.number().int().positive(),
  kind: z.enum(['sos.raised', 'trip.dispute', 'access.request', 'verification.waiting', 'partner.approval', 'shop.review']),
  urgency: z.enum(['urgent', 'normal']),
  subject: z.object({ type: z.enum(['incident', 'trip_dispute', 'access_request', 'verification_case', 'partner', 'shop']), id: z.string().min(1) }),
  context: z.object({ trip_id: z.string().exactOptional(), request_kind: z.string().exactOptional(), account_id: z.string().exactOptional(),
    account_kind: z.enum(['driver', 'partner', 'client', 'member']).exactOptional() }),
  raised_at: timestamp, urgent_since: timestamp.nullable(), status: z.enum(['open', 'done']),
  done_at: timestamp.nullable(), done_reason: z.enum(['staff', 'resolved']).nullable(),
  done_by: z.object({ id: z.string(), label: z.string() }).nullable(), dismissed: z.boolean(),
});
const list = z.object({ data: z.array(item), meta: z.object({ server_time: timestamp, request_id: z.string(),
  counts: z.object({ open: z.number().int().nonnegative(), urgent: z.number().int().nonnegative(), alerts: z.number().int().nonnegative() }) }) });
export type NotificationList = z.infer<typeof list>;

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new StaffAuthError(0, 'unavailable');
  return result.data;
}
const base = '/api/v1/admin/console/notifications';

export async function loadNotifications(status: 'open' | 'done', signal?: AbortSignal) {
  return parse(list, await staffRequest(`${base}?status=${status}`, undefined, signal));
}
/** Hides an urgent alert for the signed-in staff member only. */
export async function dismissNotification(notification: StaffNotification) {
  return parse(z.object({ data: item }), await staffRequest(`${base}/${encodeURIComponent(notification.id)}/dismiss`, { version: notification.version }, undefined, false, crypto.randomUUID())).data;
}
/** Closes the item for everyone; the source record is unchanged. */
export async function completeNotification(notification: StaffNotification) {
  return parse(z.object({ data: item }), await staffRequest(`${base}/${encodeURIComponent(notification.id)}/done`, { version: notification.version }, undefined, false, crypto.randomUUID())).data;
}
