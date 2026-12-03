import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest, StaffAuthError } from './staff-auth';

export type Fleet = components['schemas']['ConsoleFleet'];
export type FleetDetail = components['schemas']['ConsoleFleetDetail'];
export type FleetVehicle = components['schemas']['ConsoleFleetVehicle'];
export type FleetTierCode = components['schemas']['FleetTier']['code'];
export type FleetVehicleType = FleetVehicle['vehicle_type'];
export type FleetFields = Omit<components['schemas']['FleetCreate'], 'reason' | 'confirmed'>;
type Command = { version: number; reason: string; confirmed: true };

const id = z.string().min(1), date = z.iso.datetime({ offset: true }), integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), version = integer.positive();
const minor = integer.nullable();
const tier = z.enum(['ENTRY', 'PROFESSIONAL', 'PREMIUM', 'ENTERPRISE']);
const status = z.enum(['active', 'suspended', 'closed']);
const summaryFields = { id, version, name: z.string(), owner_name: z.string(), area_code: z.string().nullable(), status, active_vehicles: integer,
  tier: tier.nullable(), annual_total_minor: minor, paid_through: date.nullable(), created_at: date };
const fleet: z.ZodType<Fleet> = z.object(summaryFields);
const vehicle: z.ZodType<FleetVehicle> = z.object({ id, version, ravu_id: z.string().regex(/^RV-[A-Z0-9]{10}$/), vehicle_type: z.enum(['motorcycle', 'tuktuk', 'car', 'private_car', 'bus', 'truck']),
  plate: z.string(), make: z.string().nullable(), model: z.string().nullable(), driver: z.object({ id, display_name: z.string() }).nullable(), status: z.enum(['active', 'inactive']), covered: z.boolean() });
const detail: z.ZodType<FleetDetail> = z.object({ ...summaryFields, owner_phone_masked: z.string().nullable(), owner_account_id: id.nullable(),
  negotiated_account_fee_minor: minor, negotiated_vehicle_fee_minor: minor,
  quote: z.object({ active_vehicles: integer, tier: tier.nullable(), account_fee_minor: minor, vehicle_fee_minor: minor, total_minor: minor, negotiated: z.boolean(),
    unavailable_reason: z.enum(['below_fleet_minimum', 'negotiation_required']).nullable() }),
  benefits: z.array(z.object({ en: z.string(), sw: z.string() })), vehicles: z.array(vehicle),
  periods: z.array(z.object({ id, tier, vehicle_count: integer, account_fee_minor: integer, vehicle_fee_minor: integer, total_minor: integer, payment_reference: z.string(), starts_at: date, ends_at: date, recorded_by: id })).max(20) });
const pagination = z.object({ page: version, last_page: version, per_page: version.max(100), total: integer });
function parse<T>(schema: z.ZodType<T>, value: unknown): T { const result = schema.safeParse(value); if (!result.success) throw new StaffAuthError(0, 'unavailable'); return result.data; }
const one = (value: unknown) => parse(z.object({ data: detail }), value).data;
const base = '/api/v1/admin/console/fleets';

export const fleetKeys = { all: ['fleets'] as const, list: (page: number, q: string, status: string) => ['fleets', 'list', page, q, status] as const, detail: (fleetId: string) => ['fleets', 'detail', fleetId] as const };
export async function loadFleets(filters: { page: number; q: string; status: string }, signal?: AbortSignal) {
  const query = new URLSearchParams({ page: String(filters.page) }); if (filters.q) query.set('q', filters.q); if (filters.status) query.set('status', filters.status);
  return parse(z.object({ data: z.array(fleet), meta: z.object({ server_time: date, pagination }) }), await staffRequest(`${base}?${query}`, undefined, signal));
}
export async function loadFleet(fleetId: string, signal?: AbortSignal) { return one(await staffRequest(`${base}/${encodeURIComponent(fleetId)}`, undefined, signal)); }
const command = (value: Command) => ({ version: value.version, reason: value.reason, confirmed: value.confirmed });
export async function createFleet(fields: FleetFields, value: Omit<Command, 'version'>, key: string) {
  return one(await staffRequest(base, { ...fields, reason: value.reason, confirmed: value.confirmed }, undefined, false, key));
}
export async function updateFleet(fleetId: string, fields: FleetFields & { status: Fleet['status'] }, value: Command, key: string) {
  return one(await staffRequest(`${base}/${encodeURIComponent(fleetId)}`, { ...fields, ...command(value) }, undefined, false, key, 'PATCH'));
}
export async function addFleetVehicle(fleetId: string, fields: { vehicle_type: FleetVehicleType; plate: string; make: string | null; model: string | null; driver_account_id: number | null }, value: Command, key: string) {
  return one(await staffRequest(`${base}/${encodeURIComponent(fleetId)}/vehicles`, { ...fields, ...command(value) }, undefined, false, key));
}
export async function updateFleetVehicle(fleetId: string, vehicleId: string, fields: { status: FleetVehicle['status']; driver_account_id: number | null }, value: Command, key: string) {
  return one(await staffRequest(`${base}/${encodeURIComponent(fleetId)}/vehicles/${encodeURIComponent(vehicleId)}`, { ...fields, ...command(value) }, undefined, false, key, 'PATCH'));
}
export async function recordFleetPayment(fleetId: string, fields: { payment_reference: string; amount_minor: number }, value: Command, key: string) {
  return one(await staffRequest(`${base}/${encodeURIComponent(fleetId)}/payments`, { ...fields, ...command(value) }, undefined, false, key));
}
