import { IS_LOCAL_MODE } from './supabase';

export const DEMO_OFFICER_EMAIL = 'test@polizei-demo.ch';
export const DEMO_ADMIN_EMAIL   = 'admin@polizei-demo.ch';

export const DEMO_CREDENTIALS = {
  officer: { email: DEMO_OFFICER_EMAIL, password: 'Demo2026!Polizei' },
  admin:   { email: DEMO_ADMIN_EMAIL,   password: 'Admin2026!Polizei' },
} as const;

/**
 * True, wenn E-Mail-Versand nur simuliert werden soll (Vorschau-Modal statt
 * echtem Versand). Im lokalen Modus gilt das für ALLE Konten — es gibt keinen
 * Server, der E-Mails senden könnte.
 */
export function isDemoAccount(email: string | null | undefined): boolean {
  if (IS_LOCAL_MODE) return true;
  return email === DEMO_OFFICER_EMAIL || email === DEMO_ADMIN_EMAIL;
}

/**
 * True for the two seeded demo/presentation accounts only (regardless of
 * local/cloud mode). These accounts always have full rights and bypass the
 * per-installation license gate, so sales demos and presentations work
 * out of the box — independent of whether this installation's org-wide
 * license has been activated. Real corps accounts are NOT affected: the
 * license gate still applies to every other account.
 */
export function hasUnrestrictedAccess(email: string | null | undefined): boolean {
  return email === DEMO_OFFICER_EMAIL || email === DEMO_ADMIN_EMAIL;
}
