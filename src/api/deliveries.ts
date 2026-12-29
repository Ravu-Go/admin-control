import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';

type Schemas = components['schemas'];
export type Delivery = Schemas['ConsoleDelivery'];
export type DeliveryDetail = Schemas['ConsoleDeliveryDetail'];
export type DeliveryCash = Schemas['ConsoleDeliveryCash'];
export type DeliveryAction = DeliveryDetail['actions'][number];
export type CashDecision = Schemas['ConsoleDeliveryCashDecision']['decision'];
export type DeliveryTariff = Schemas['DeliveryTariff'];
export type DeliveryTariffs = Schemas['DeliveryTariffsResponse']['data'];
export type TariffFields = Omit<Schemas['DeliveryTariffCreate'], 'confirmed' | 'reason'>;
export type Command = { version: number; reason: string };

export const VEHICLES = ['motorcycle', 'tuktuk'] as const;
export const deliveryFilters = ['live', 'closed'] as const;
export const cashFilters = ['attention', 'open', 'settled'] as const;

const id = z.string().min(1), date = z.iso.datetime({ offset: true }), count = z.number().int().nonnegative(), version = z.number().int().positive();
const person = z.object({ id, display_name: z.string() });
const shop = z.object({ id, name: z.string(), branch: z.string().nullable() });
const vehicle = z.enum(VEHICLES);
const fields = {
  id, version, status: z.enum(['searching', 'accepted', 'at_shop', 'out', 'at_client', 'delivered', 'returning', 'returned', 'cancelled', 'expired']),
  reference: z.string(), area_code: z.string(), vehicle_type: vehicle, shop, client: person, driver: person.nullable(),
  goods_amount: count, fee_amount: count, currency: z.literal('TZS'),
  return_reason: z.enum(['client_absent', 'client_refused', 'cannot_pay', 'wrong_address', 'code_problem', 'driver_problem', 'goods_lost']).nullable(),
  created_at: date, searching_since: date, accepted_at: date.nullable(), picked_up_at: date.nullable(), arrived_at_client_at: date.nullable(), closed_at: date.nullable(),
};
const delivery: z.ZodType<Delivery> = z.object(fields);
const cash: z.ZodType<DeliveryCash> = z.object({
  id, version, delivery_id: id, reference: z.string(), area_code: z.string(), kind: z.enum(['goods', 'return_fee']), status: z.enum(['open', 'reported', 'disputed', 'settled']),
  amount: count, currency: z.literal('TZS'), driver: person, shop, due_at: date, overdue: z.boolean(), reported_at: date.nullable(), settled_at: date.nullable(),
});
const detail: z.ZodType<DeliveryDetail> = z.object({
  ...fields, order: z.object({ id, status: z.string(), total_amount: count }), items: z.array(z.object({ name: z.string(), quantity: z.number().int().positive() })),
  distance_meters: count, duration_seconds: count, client_code: z.object({ sent: count, wrong_attempts: count, confirmed: z.boolean() }),
  actions: z.array(z.enum(['reassignment', 'cancellation', 'return', 'loss'])), cash: z.array(cash),
  events: z.array(z.object({ id, event: z.string(), created_at: date, driver_distance_meters: count.nullable() })),
});
const tariff: z.ZodType<DeliveryTariff> = z.object({
  id, version, area_code: z.string(), vehicle_type: vehicle, base_tzs: count, per_km_tzs: count, per_minute_tzs: count, minimum_tzs: count,
  effective_at: date, status: z.enum(['in_force', 'scheduled', 'replaced', 'withdrawn']),
});
const tariffs: z.ZodType<{ data: DeliveryTariffs }> = z.object({ data: z.object({ tariffs: z.array(tariff), areas: z.array(z.object({ code: z.string(), name: z.object({ en: z.string(), sw: z.string() }) })) }) });
const pagination = z.object({ page: version, last_page: version, per_page: version, total: count });

const base = '/api/v1/admin/console';
function parse<T>(schema: z.ZodType<T>, value: unknown): T { const result = schema.safeParse(value); if (!result.success) throw new StaffAuthError(0, 'unavailable'); return result.data; }
const query = (filter: string, page: number, area: string) => `?filter=${encodeURIComponent(filter)}&page=${page}${area ? `&area_code=${encodeURIComponent(area)}` : ''}`;

export const deliveryKeys = {
  all: ['deliveries'] as const,
  list: (filter: string, page: number, area: string) => ['deliveries', 'list', filter, page, area] as const,
  detail: (deliveryId: string) => ['deliveries', 'detail', deliveryId] as const,
  cash: (filter: string, page: number, area: string) => ['deliveries', 'cash', filter, page, area] as const,
  tariffs: ['delivery-tariffs'] as const,
};
export async function loadDeliveries(filter: string, page: number, area: string, signal?: AbortSignal) {
  return parse(z.object({ data: z.array(delivery), meta: z.object({ active_count: count, searching_count: count, cash_attention_count: count, areas: z.array(z.string()), pagination }) }), await staffRequest(`${base}/delivery-trips${query(filter, page, area)}`, undefined, signal));
}
export async function loadDelivery(deliveryId: string, signal?: AbortSignal) {
  return parse(z.object({ data: detail }), await staffRequest(`${base}/delivery-trips/${encodeURIComponent(deliveryId)}`, undefined, signal)).data;
}
export async function commandDelivery(deliveryId: string, action: DeliveryAction, command: Command, key: string) {
  return parse(z.object({ data: detail }), await staffRequest(`${base}/delivery-trips/${encodeURIComponent(deliveryId)}/${action}`, { ...command, confirmed: true }, undefined, false, key)).data;
}
export async function loadDeliveryCash(filter: string, page: number, area: string, signal?: AbortSignal) {
  return parse(z.object({ data: z.array(cash), meta: z.object({ disputed_count: count, overdue_count: count, owed_to_shops_amount: count, areas: z.array(z.string()), pagination }) }), await staffRequest(`${base}/delivery-cash${query(filter, page, area)}`, undefined, signal));
}
/** Record whether money between a driver and a shop was handed over. It moves no money. */
export async function decideDeliveryCash(debtId: string, decision: CashDecision, command: Command, key: string) {
  return parse(z.object({ data: cash }), await staffRequest(`${base}/delivery-cash/${encodeURIComponent(debtId)}/decision`, { ...command, decision, confirmed: true }, undefined, false, key)).data;
}
export async function loadDeliveryTariffs(signal?: AbortSignal) {
  return parse(tariffs, await staffRequest(`${base}/delivery-tariffs`, undefined, signal)).data;
}
export async function createDeliveryTariff(values: TariffFields, reason: string, key: string) {
  return parse(tariffs, await staffRequest(`${base}/delivery-tariffs`, { ...values, reason, confirmed: true }, undefined, false, key)).data;
}
export async function withdrawDeliveryTariff(tariffId: string, command: Command, key: string) {
  return parse(tariffs, await staffRequest(`${base}/delivery-tariffs/${encodeURIComponent(tariffId)}/withdrawal`, { ...command, confirmed: true }, undefined, false, key)).data;
}
/** The fee a client pays, by the rule the system prices orders with: at least the minimum, rounded up to the next TZS 100. */
export function deliveryFee(price: Pick<TariffFields, 'base_tzs' | 'per_km_tzs' | 'per_minute_tzs' | 'minimum_tzs'>, meters: number, seconds: number) {
  return Math.ceil(Math.max(price.minimum_tzs, price.base_tzs + Math.ceil(price.per_km_tzs * meters / 1000) + Math.ceil(price.per_minute_tzs * seconds / 60)) / 100) * 100;
}
