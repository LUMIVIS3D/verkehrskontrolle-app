import { TOTP, Secret } from 'otpauth';

function totpFromSecret(secret: string): TOTP {
  return new TOTP({
    issuer: 'Kantonspolizei',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secret),
  });
}

/**
 * Generate a new TOTP secret and return the secret string + otpauth:// URI
 * for display in a QR code / manual entry.
 */
export function generateTotpSecret(officerName: string): { secret: string; uri: string } {
  const totp = new TOTP({
    issuer: 'Kantonspolizei',
    label: officerName,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
  });
  return {
    secret: totp.secret.base32,
    uri: totp.toString(),
  };
}

/**
 * Verify a 6-digit TOTP token against a stored base32 secret.
 * Accepts one window of drift (±30 s).
 */
export function verifyTotpToken(secret: string, token: string): boolean {
  try {
    const delta = totpFromSecret(secret).validate({ token, window: 1 });
    return delta !== null;
  } catch {
    return false;
  }
}

/**
 * Generate the current TOTP token for testing / display.
 */
export function currentTotpToken(secret: string): string {
  try {
    return totpFromSecret(secret).generate();
  } catch {
    return '';
  }
}
