#!/usr/bin/env node
/**
 * Lizenz-Key-Generator für Korps, die eine Jahreslizenz erworben haben.
 *
 * Nutzung:
 *   node scripts/generate-license.mjs "Kantonspolizei Zürich" up_to_50
 *   node scripts/generate-license.mjs "Kantonspolizei Zürich" over_50 --years 2
 *
 * Tarife: up_to_50 (bis 50 Personen, CHF 1000/Jahr), over_50 (>50 Personen, CHF 1500/Jahr).
 * Der erzeugte Key wird dem Korps-Admin mitgeteilt und unter Admin → Lizenz aktiviert.
 *
 * WICHTIG: Muss denselben Secret-Wert wie src/lib/license.ts verwenden.
 */
import { createHmac } from 'node:crypto';

const LICENSE_SECRET = 'pva-license-v1-9f3a2b7c4e1d8065ac52';

const TIERS = {
  up_to_50: { maxOfficers: 50, priceChf: 1000, label: 'Bis 50 Personen' },
  over_50:  { maxOfficers: Infinity, priceChf: 1500, label: 'Über 50 Personen' },
  developer: { maxOfficers: Infinity, priceChf: 0, label: 'Entwickler (intern, unbeschränkt)' },
};

function base64UrlEncode(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function sign(data) {
  return base64UrlEncode(createHmac('sha256', LICENSE_SECRET).update(data).digest());
}

function generateLicenseKey(payload) {
  const body = base64UrlEncode(Buffer.from(JSON.stringify(payload), 'utf8'));
  const sig = sign(body);
  return `${body}.${sig}`;
}

// ─── CLI ──────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const corpsName = args[0];
const tierArg = args[1];
const yearsIdx = args.indexOf('--years');
const years = yearsIdx >= 0 ? parseInt(args[yearsIdx + 1], 10) : 1;

if (!corpsName || !TIERS[tierArg]) {
  console.error('Nutzung: node scripts/generate-license.mjs "<Korpsname>" <up_to_50|over_50|developer> [--years N]');
  console.error('\nVerfügbare Tarife:');
  for (const [key, t] of Object.entries(TIERS)) {
    console.error(`  ${key.padEnd(10)} ${t.label} — CHF ${t.priceChf}/Jahr`);
  }
  process.exit(1);
}

const tier = TIERS[tierArg];
const issuedAt = new Date();
const expiresAt = new Date(issuedAt);
expiresAt.setFullYear(expiresAt.getFullYear() + years);

const payload = {
  corpsName,
  tier: tierArg,
  maxOfficers: tier.maxOfficers === Infinity ? 999999 : tier.maxOfficers,
  issuedAt: issuedAt.toISOString(),
  expiresAt: expiresAt.toISOString(),
};

const key = generateLicenseKey(payload);

console.log('\n─────────────────────────────────────────────');
console.log(`Korps:       ${corpsName}`);
console.log(`Tarif:       ${tier.label} (CHF ${tier.priceChf}/Jahr)`);
console.log(`Gültig bis:  ${expiresAt.toLocaleDateString('de-CH')}`);
console.log('─────────────────────────────────────────────');
console.log('Lizenz-Key (an den Korps-Admin senden):\n');
console.log(key);
console.log('');
