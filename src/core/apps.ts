/** Identifiers for every GrayGuse application module. Shared by shell, F-keys and settings. */
export const APP_IDS = [
  'landing', 'uav', 'maps', 'sat', 'coms', 'image', 'lookup', 'browser', 'office', 'sysfunc', 'medical',
] as const;
export type AppId = (typeof APP_IDS)[number];

export function isAppId(v: unknown): v is AppId {
  return typeof v === 'string' && (APP_IDS as readonly string[]).includes(v);
}
