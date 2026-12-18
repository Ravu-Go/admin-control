import { z } from 'zod';
import type { components } from './generated/admin';
import { staffRequest } from './staff-auth';

export type MobileApp = components['schemas']['MobileApp'];
export type MobileAppAnnouncement = components['schemas']['MobileAppAnnouncement'];
export type MobileAppFeature = components['schemas']['MobileAppFeature'];
export type MobileAppVersionsEdit = components['schemas']['MobileAppVersionsEdit'];
export type MobileAppMaintenanceEdit = components['schemas']['MobileAppMaintenanceEdit'];
export type MobileAppSupportEdit = components['schemas']['MobileAppSupportEdit'];
export type AnnouncementFields = Omit<components['schemas']['MobileAppAnnouncementCreate'], 'confirmed' | 'reason'>;
export type FeatureFields = Omit<components['schemas']['MobileAppFeatureCreate'], 'confirmed' | 'reason'>;
export type Change = { version: number; reason: string };

export const TONES = ['info', 'success', 'warning', 'critical'] as const;
export const AUDIENCES = ['all', 'ios', 'android'] as const;
export const VERSION_PATTERN = /^\d+(\.\d+){0,3}$/;
export const LINK_PATTERN = /^(https?:\/\/|ravu:\/\/|\/)\S*$/;
export const FEATURE_KEY_PATTERN = /^[a-z][a-z0-9_]{1,49}$/;

const text = z.string();
const maybe = z.string().nullable();
const platform = z.object({ min: maybe, latest: maybe });
const announcement: z.ZodType<MobileAppAnnouncement> = z.object({
  id: z.string().regex(/^[0-9]{1,18}$/), version: z.number().int(), title: text, body: text, tone: z.enum(TONES), audience: z.enum(AUDIENCES),
  cta_label: maybe, cta_url: maybe, min_app_version: maybe, starts_at: maybe, ends_at: maybe, is_active: z.boolean(), dismissible: z.boolean(),
  state: z.enum(['live', 'scheduled', 'ended', 'paused']), updated_at: maybe,
});
const feature: z.ZodType<MobileAppFeature> = z.object({
  id: z.string().regex(/^[0-9]{1,18}$/), version: z.number().int(), key: text, name: text, description: maybe, enabled: z.boolean(),
  platforms: z.enum(AUDIENCES), min_app_version: maybe, updated_at: maybe,
});
const mobileApp: z.ZodType<MobileApp> = z.object({
  settings: z.object({
    versions: z.object({ ios: platform, android: platform }), update_message: text,
    maintenance: z.object({ enabled: z.boolean(), message: text, until: maybe }),
    support: z.object({ phone: text, whatsapp: text, email: text, hours: text }),
    links: z.object({ terms: text, privacy: text, help: text }),
  }),
  version: z.number().int().nonnegative(), revision: z.number().int().nonnegative(), updated_at: maybe, updated_by: maybe,
  maintenance_active: z.boolean(), announcements: z.array(announcement), features: z.array(feature), can_manage: z.boolean(),
});
const envelope = z.object({ data: mobileApp });
const base = '/api/v1/admin/console/mobile-app';

const send = async (path: string, body: object, key: string, method: 'POST' | 'PATCH' = 'PATCH') =>
  envelope.parse(await staffRequest(base + path, { ...body, confirmed: true }, undefined, false, key, method)).data;

export async function loadMobileApp(signal?: AbortSignal): Promise<MobileApp> {
  return envelope.parse(await staffRequest(base, undefined, signal)).data;
}

export const saveVersions = (values: Omit<MobileAppVersionsEdit, 'confirmed'>, key: string) => send('/versions', values, key);
export const saveMaintenance = (values: Omit<MobileAppMaintenanceEdit, 'confirmed'>, key: string) => send('/maintenance', values, key);
export const saveSupport = (values: Omit<MobileAppSupportEdit, 'confirmed'>, key: string) => send('/support', values, key);
export const createAnnouncement = (fields: AnnouncementFields, reason: string, key: string) => send('/announcements', { ...fields, reason }, key, 'POST');
export const updateAnnouncement = (id: string, fields: AnnouncementFields, change: Change, key: string) => send(`/announcements/${encodeURIComponent(id)}`, { ...fields, ...change }, key);
export const removeAnnouncement = (id: string, change: Change, key: string) => send(`/announcements/${encodeURIComponent(id)}/removal`, change, key, 'POST');
export const createFeature = (fields: FeatureFields, reason: string, key: string) => send('/features', { ...fields, reason }, key, 'POST');
export const updateFeature = (id: string, fields: FeatureFields, change: Change, key: string) => send(`/features/${encodeURIComponent(id)}`, { ...fields, ...change }, key);
export const removeFeature = (id: string, change: Change, key: string) => send(`/features/${encodeURIComponent(id)}/removal`, change, key, 'POST');

/** Announcement and feature fields as sent, from a stored record. */
export const announcementFields = (a: MobileAppAnnouncement): AnnouncementFields => ({ title: a.title, body: a.body, tone: a.tone, audience: a.audience, cta_label: a.cta_label,
  cta_url: a.cta_url, min_app_version: a.min_app_version, starts_at: a.starts_at, ends_at: a.ends_at, is_active: a.is_active, dismissible: a.dismissible });
export const featureFields = (f: MobileAppFeature): FeatureFields => ({ key: f.key, name: f.name, description: f.description, enabled: f.enabled, platforms: f.platforms, min_app_version: f.min_app_version });
