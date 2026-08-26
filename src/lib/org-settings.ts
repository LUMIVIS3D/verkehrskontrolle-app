import { supabase } from './supabase';
import { verifyLicenseKey, type LicenseTier } from './license';

export interface OrgSettings {
  id: string;
  org_name: string;
  logo_data_url: string | null;
  license_status: 'demo' | 'active';
  license_tier: LicenseTier | null;
  license_key: string | null;
  license_corps_name: string | null;
  license_max_officers: number | null;
  license_expires_at: string | null;
  updated_at: string;
}

const DEFAULT_ORG_SETTINGS: OrgSettings = {
  id: 'default',
  org_name: 'Kantonspolizei',
  logo_data_url: null,
  license_status: 'demo',
  license_tier: null,
  license_key: null,
  license_corps_name: null,
  license_max_officers: null,
  license_expires_at: null,
  updated_at: '',
};

export async function fetchOrgSettings(): Promise<OrgSettings> {
  const { data } = await supabase.from('org_settings').select('*').eq('id', 'default').maybeSingle();
  return { ...DEFAULT_ORG_SETTINGS, ...(data as Partial<OrgSettings> | null ?? {}) };
}

export async function updateOrgSettings(
  patch: Partial<Pick<OrgSettings, 'org_name' | 'logo_data_url'>>,
): Promise<{ error: string | null }> {
  const { error } = await supabase.from('org_settings').update(patch).eq('id', 'default');
  return { error: error?.message ?? null };
}

/** True while the installation has no active, non-expired license (demo/testing only). */
export function isDemoMode(org: OrgSettings): boolean {
  if (org.license_status !== 'active') return true;
  if (!org.license_expires_at) return true;
  return new Date(org.license_expires_at).getTime() < Date.now();
}

/** Verifies a license key and, if valid, activates it for this installation. */
export async function activateLicenseKey(key: string): Promise<{ error: string | null }> {
  const result = await verifyLicenseKey(key);
  if (!result.valid || !result.payload) {
    return { error: result.reason ?? 'Lizenz-Key ist ungültig.' };
  }
  const { error } = await supabase.from('org_settings').update({
    license_status: 'active',
    license_tier: result.payload.tier,
    license_key: key.trim(),
    license_corps_name: result.payload.corpsName,
    license_max_officers: result.payload.maxOfficers,
    license_expires_at: result.payload.expiresAt,
  }).eq('id', 'default');
  return { error: error?.message ?? null };
}

const MAX_LOGO_DIMENSION = 400;

/** Resize/compress an uploaded logo image and return it as a data: URL (fits comfortably in localStorage). */
export async function fileToLogoDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_LOGO_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Logo konnte nicht verarbeitet werden.');
  ctx.drawImage(bitmap, 0, 0, w, h);

  const isPng = file.type === 'image/png' || file.type === 'image/svg+xml';
  return canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.9);
}
