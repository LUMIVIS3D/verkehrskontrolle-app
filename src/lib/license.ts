/**
 * Lizenzsystem ("Korps-Lizenz")
 *
 * Jede Installation (= ein Korps, lokal auf dessen Geräten gespeichert) läuft
 * standardmässig im DEMO-Modus: Die vorinstallierten Beispielprotokolle sind
 * einsehbar, aber es können KEINE neuen Kontrollen mit echten Personendaten
 * erfasst werden. Erst ein gültiger Lizenz-Key schaltet den Vollbetrieb frei.
 *
 * Der Key ist ein HMAC-SHA256-signiertes, Base64URL-kodiertes JSON-Paket.
 * Die Signatur wird clientseitig mit der Web Crypto API geprüft (kein
 * Server nötig – passt zum rein lokalen Speichermodell der App).
 * Das Node-Skript scripts/generate-license.mjs nutzt denselben Secret-Wert,
 * um neue Keys für zahlende Korps auszustellen.
 *
 * HINWEIS: Ein rein clientseitig geprüfter Key ist kein Kopierschutz gegen
 * technisch versierte Manipulation (das Secret liegt im ausgelieferten JS-
 * Bundle). Er verhindert aber zuverlässig die versehentliche/gutgläubige
 * Nutzung ohne Lizenz und ist für ein Produkt dieser Grösse ein angemessener
 * Kompromiss ohne Lizenzserver.
 */

export type LicenseTier = 'up_to_50' | 'over_50' | 'developer';

export interface LicensePricing {
  tier: LicenseTier;
  label: string;
  maxOfficers: number;
  priceChf: number;
}

export const LICENSE_PRICING: LicensePricing[] = [
  { tier: 'up_to_50', label: 'Bis 50 Personen',  maxOfficers: 50,       priceChf: 1000 },
  { tier: 'over_50',  label: 'Über 50 Personen',  maxOfficers: Infinity, priceChf: 1500 },
];

export interface LicensePayload {
  corpsName: string;
  tier: LicenseTier;
  maxOfficers: number;
  issuedAt: string;   // ISO date
  expiresAt: string;  // ISO date
}

export interface LicenseCheckResult {
  valid: boolean;
  reason?: string;
  payload?: LicensePayload;
}

// Nicht geheim im kryptographischen Sinn (liegt im Client-Bundle), dient nur
// als gemeinsamer Signierschlüssel zwischen App und Key-Generator-Skript.
const LICENSE_SECRET = 'pva-license-v1-9f3a2b7c4e1d8065ac52';

function base64UrlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/').padEnd(str.length + (4 - (str.length % 4)) % 4, '=');
  const bin = atob(padded);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

async function hmacSign(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(LICENSE_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return base64UrlEncode(new Uint8Array(sig));
}

/** Erzeugt einen signierten Lizenz-Key (auch clientseitig nutzbar, z.B. für Testzwecke). */
export async function generateLicenseKey(payload: LicensePayload): Promise<string> {
  const body = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const sig  = await hmacSign(body);
  return `${body}.${sig}`;
}

/** Prüft einen Lizenz-Key: Signatur, Ablaufdatum. */
export async function verifyLicenseKey(key: string): Promise<LicenseCheckResult> {
  const trimmed = key.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 2) return { valid: false, reason: 'Ungültiges Key-Format.' };

  const [body, sig] = parts;
  const expectedSig = await hmacSign(body).catch(() => null);
  if (!expectedSig || expectedSig !== sig) {
    return { valid: false, reason: 'Signatur ungültig – Key wurde nicht von uns ausgestellt oder ist beschädigt.' };
  }

  let payload: LicensePayload;
  try {
    payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(body)));
  } catch {
    return { valid: false, reason: 'Key-Inhalt konnte nicht gelesen werden.' };
  }

  if (!payload.expiresAt || new Date(payload.expiresAt).getTime() < Date.now()) {
    return { valid: false, reason: `Lizenz ist am ${formatDate(payload.expiresAt)} abgelaufen.`, payload };
  }

  return { valid: true, payload };
}

function formatDate(iso: string | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

export { formatDate as formatLicenseDate };
