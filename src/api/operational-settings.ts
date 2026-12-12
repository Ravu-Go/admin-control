import { z } from 'zod';
import { staffRequest } from './staff-auth';
import type { ConfirmedCommand } from '../design/components';
import type { components } from './generated/admin';

export type OperationalSetting = components['schemas']['ConsoleOperationalSettingResponse']['data'];
export type OperationalSettingKey = OperationalSetting['key'];
export type IntegrationHealth = components['schemas']['ConsoleIntegrationHealthResponse']['data'][number];
export type SettingAction = 'draft' | 'submit' | 'approve' | 'reject' | 'publish';

const base = '/api/v1/admin/console';
const setting = z.object({ data: z.object({
  key: z.enum(['dispatch_radius', 'verification_sla']), version: z.number().int().nonnegative(), revision: z.number().int().nonnegative(),
  effective_number: z.number().int(), published: z.boolean(),
  status: z.enum(['draft', 'pending', 'approved', 'published', 'rejected']).nullable(),
  proposed_number: z.number().int().nullable(), requested_by: z.string().nullable(),
}) });
const integrations = z.object({ data: z.array(z.object({
  key: z.enum(['mobile_money', 'card_payments', 'authentication', 'verification', 'whatsapp', 'maps']),
  status: z.enum(['connected', 'degraded', 'not_connected']),
  last_evidence_at: z.iso.datetime({ offset: true }).nullable(),
})) });

export async function readOperationalSetting(key: OperationalSettingKey, signal?: AbortSignal): Promise<OperationalSetting> {
  const result = setting.parse(await staffRequest(`${base}/configuration/${key}`, undefined, signal)).data;
  if (result.key !== key) throw new Error('Unexpected setting');
  return result;
}

export async function changeOperationalSetting(key: OperationalSettingKey, action: SettingAction, command: ConfirmedCommand, number: number): Promise<OperationalSetting> {
  const review = action === 'approve' || action === 'reject';
  const endpoint = `${base}/configuration/${key}`;
  const body = { version: command.version, confirmed: true, reason: command.reason, ...(review ? { decision: action } : {}),
    ...(action === 'draft' ? { number } : {}) };
  const path = action === 'draft' ? endpoint : `${endpoint}/${review ? 'review' : action}`;
  const result = setting.parse(await staffRequest(path, body, undefined, false, command.idempotencyKey, action === 'draft' ? 'PATCH' : 'POST')).data;
  if (result.key !== key) throw new Error('Unexpected setting');
  return result;
}

export async function readIntegrationHealth(signal?: AbortSignal): Promise<IntegrationHealth[]> {
  return integrations.parse(await staffRequest(`${base}/integrations`, undefined, signal)).data;
}
