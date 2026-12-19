import { z } from 'zod';
import type { components } from './generated/admin';
import { StaffAuthError, staffRequest } from './staff-auth';

/** A21 automation health: system-wide background automation state, read from records the API keeps. */
export type AutomationHealth = components['schemas']['AutomationHealth'];

const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const timestamp = z.iso.datetime({ offset: true });
const metric = z.object({ key: z.string(), numerator: count.nullable(), denominator: count.nullable(), amount: z.object({ currency: z.literal('TZS'), amount_minor: count }).nullable(),
  availability: z.enum(['available', 'unavailable']), unavailable_reason: z.string().nullable(), previous_numerator: count.nullable().optional(), previous_amount_minor: count.nullable().optional() });
const health = z.object({ verification_available: z.boolean(), provider: z.string().nullable(), last_success_at: timestamp.nullable(), queue_depth: count.nullable(), failed_jobs: count.nullable(), metrics: z.array(metric) });

export const automationHealthKey = ['reports', 'automation-health'] as const;

export async function loadAutomationHealth(signal?: AbortSignal): Promise<{ health: AutomationHealth; updatedAt: string }> {
  const response = z.object({ data: health, meta: z.object({ server_time: timestamp }) }).safeParse(await staffRequest('/api/v1/admin/console/automation-health', undefined, signal));
  if (!response.success) throw new StaffAuthError(0, 'unavailable');
  return { health: response.data.data as AutomationHealth, updatedAt: response.data.meta.server_time };
}
