import type { components } from './schema';

/** Alias tipe dari kontrak API agar komponen tidak bergantung pada nama skema mentah. */
export type PubUser = components['schemas']['PubUser'];
export type Role = components['schemas']['Role'];
export type LoginResponse = components['schemas']['LoginResponse'];
export type MeResponse = components['schemas']['MeResponse'];
