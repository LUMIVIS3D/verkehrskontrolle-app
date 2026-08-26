// ─── Types ────────────────────────────────────────────────────────────────────

export interface LicenseCategoryDetail {
  code: string;
  examDate: string | null;    // field 10 – date the exam was passed (ISO YYYY-MM-DD)
  expiryDate: string | null;  // field 11 – category expiry (ISO YYYY-MM-DD)
  restrictions: string | null; // field 12 – restriction/condition codes
}

/** Parsed from a Swiss Führerausweis (credit-card format, EU harmonised) */
export interface ScannedLicenseData {
  last_name?: string;
  first_name?: string;
  date_of_birth?: string;  // field 3  – ISO YYYY-MM-DD
  license_number?: string; // field 5
  expiry_date?: string;    // field 4b – ISO YYYY-MM-DD
  categories: LicenseCategoryDetail[];
}

/** Parsed from a Swiss Fahrzeugausweis (vehicle registration document) */
export interface ScannedVehicleData {
  license_plate?: string;        // Kontrollschild
  vehicle_make?: string;         // Marke
  vehicle_model?: string;        // Typ/Modell
  vehicle_class?: string;        // Fahrzeugart (Personenwagen, Lieferwagen N1, …)
  registration_country?: string; // Zulassungsland
  holder_name?: string;          // Halter/in
  holder_address?: string;       // Strasse
  holder_zip_city?: string;      // PLZ/Ort
}

/** Parsed from a Swiss ID card, passport, or residency permit */
export interface ScannedIdData {
  last_name?: string;
  first_name?: string;
  date_of_birth?: string;
  id_number?: string;
  nationality?: string;
  expiry_date?: string;
  license_categories?: string[]; // kept for backwards compatibility
}

// ─── All valid Swiss / EU license category codes (longest first for matching) ─
export const ALL_SWISS_CATEGORIES = [
  'AM', 'A1', 'A2', 'A',
  'B1', 'BE', 'B',
  'C1E', 'C1', 'CE', 'C',
  'D1E', 'D1', 'DE', 'D',
  'F', 'G', 'M', 'S',
] as const;

export type SwissCategory = typeof ALL_SWISS_CATEGORIES[number];

// ─── Shared helpers ───────────────────────────────────────────────────────────

const DATE_RE = /(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{2,4})/g;

function parseDate(d: string, m: string, y: string): string {
  const dd = d.padStart(2, '0');
  const mm = m.padStart(2, '0');
  const year = y.length === 2 ? (parseInt(y) > 30 ? `19${y}` : `20${y}`) : y;
  return `${year}-${mm}-${dd}`;
}

function extractDates(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(new RegExp(DATE_RE.source, 'g'))) {
    out.push(parseDate(match[1], match[2], match[3]));
  }
  return out;
}

function stripDates(text: string): string {
  return text.replace(new RegExp(DATE_RE.source, 'g'), '').replace(/\s+/g, ' ').trim();
}

// ─── Driver's licence (Führerausweis) parser ─────────────────────────────────
//
// Swiss credit-card DL field layout (front):
//   1  – Surname
//   2  – Given names
//   3  – Date of birth         ← SEPARATE from category dates
//   4a – Date of issue
//   4b – Expiry date
//   4c – Issuing authority
//   5  – Licence number
//
// Swiss credit-card DL field layout (back):
//   9  – Category code
//   10 – Date the exam/test was passed for that category  ← NOT the DOB
//   11 – Category expiry date
//   12 – Restriction / condition codes

export async function extractLicenseData(
  imageBlob: Blob,
  onProgress?: (p: number) => void,
): Promise<ScannedLicenseData> {
  const Tesseract = (await import('tesseract.js')).default;
  const { data: { text } } = await Tesseract.recognize(imageBlob, 'deu+eng+fra+ita', {
    logger: m => {
      if (m.status === 'recognizing text' && onProgress) {
        onProgress(Math.round(m.progress * 100));
      }
    },
  });
  return parseLicenseText(text);
}

export function parseLicenseText(raw: string): ScannedLicenseData {
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
  const result: ScannedLicenseData = { categories: [] };

  // ── 1. Extract date of birth (field 3) ──────────────────────────────────
  // Strategy: find all dates, pick the one that plausibly is a birth year
  // (1930–2005) and appears within the first half of the document.
  // On the front of a Swiss DL the DOB is always before the categories.
  const frontLines = lines.slice(0, Math.max(10, Math.floor(lines.length / 2)));
  for (const line of frontLines) {
    for (const m of line.matchAll(new RegExp(DATE_RE.source, 'g'))) {
      const iso  = parseDate(m[1], m[2], m[3]);
      const year = parseInt(iso.slice(0, 4));
      // Birth year heuristic: 1930–2008
      if (year >= 1930 && year <= 2008) {
        result.date_of_birth = iso;
        break;
      }
    }
    if (result.date_of_birth) break;
  }

  // ── 2. Category lines (back of card) ────────────────────────────────────
  // Look for lines that START with a category code token.
  // Each such line contains:
  //   [CODE]  [field 10: exam date]  [field 11: expiry]  [field 12: codes]
  //
  // We process longest codes first so "C1E" beats "C1" beats "C".

  const seenCodes = new Set<string>();

  for (const line of lines) {
    for (const cat of ALL_SWISS_CATEGORIES) {
      // Category code at start of line, possibly with whitespace / OCR noise
      const catRe = new RegExp(`^([|Il!1]*)${cat}\\b`, 'i');
      if (catRe.test(line) && !seenCodes.has(cat)) {
        const rest  = line.replace(catRe, '').trim();
        const dates = extractDates(rest);
        // Remove dates from rest to isolate restriction codes (field 12)
        const codesPart = stripDates(rest).replace(/[.\-_|/\\]/g, ' ').replace(/\s+/g, ' ').trim();
        // Filter out single digits/noise; keep alphanumeric restriction codes
        const restrictions = codesPart.split(/\s+/)
          .filter(p => p.length >= 2 && /^[A-Za-z0-9]+$/.test(p))
          .join(' ') || null;

        result.categories.push({
          code:         cat,
          examDate:     dates[0] ?? null,   // field 10
          expiryDate:   dates[1] ?? null,   // field 11
          restrictions: restrictions,
        });
        seenCodes.add(cat);
        break;
      }
    }
  }

  // ── 3. Fallback: scan for category codes that appear anywhere ───────────
  // If the structured line parse found nothing, try a looser scan.
  if (result.categories.length === 0) {
    for (const line of lines) {
      for (const cat of ALL_SWISS_CATEGORIES) {
        if (seenCodes.has(cat)) continue;
        const inlineRe = new RegExp(`\\b${cat}\\b`, 'i');
        if (inlineRe.test(line)) {
          const dates = extractDates(line);
          // Skip if the only match looks like the DOB line
          if (dates.length === 1 && result.date_of_birth === dates[0]) continue;
          result.categories.push({
            code:         cat,
            examDate:     dates[0] ?? null,
            expiryDate:   dates[1] ?? null,
            restrictions: null,
          });
          seenCodes.add(cat);
        }
      }
    }
  }

  // ── 4. Names (fields 1 & 2, front of card) ──────────────────────────────
  // Names appear on the first few lines; filter out known header words.
  const headerKeywords = /FÜHRERAUSWEIS|PERMIS|LICENZA|LICENÇA|CONDUIRE|CONDUCERE|SWITZERLAND|SUISSE|SVIZZERA|SVIZRA/i;
  const nameCandidates = frontLines.filter(l =>
    l.length >= 2 &&
    l.length <= 40 &&
    !headerKeywords.test(l) &&
    !/^\d/.test(l) &&         // doesn't start with digit
    !/[<>{}\[\]]/.test(l) &&  // no MRZ characters
    /[A-Za-zÄÖÜäöüéàèâê]/.test(l), // contains letters
  );
  if (nameCandidates.length >= 1) result.last_name  = nameCandidates[0];
  if (nameCandidates.length >= 2) result.first_name = nameCandidates[1];

  // ── 5. Licence number (field 5) ─────────────────────────────────────────
  const dlNumRe = /\b([A-Z]{1,2}\d{6,9})\b/;
  const dlMatch = raw.match(dlNumRe);
  if (dlMatch) result.license_number = dlMatch[1];

  // ── 6. Overall expiry (field 4b) ────────────────────────────────────────
  // Pick a date that isn't the DOB and has a year in the future
  const allDates = extractDates(raw);
  for (const iso of allDates) {
    const year = parseInt(iso.slice(0, 4));
    if (year >= 2024 && iso !== result.date_of_birth) {
      result.expiry_date = iso;
      break;
    }
  }

  return result;
}

// ─── ID card / passport parser ────────────────────────────────────────────────

export async function extractIdData(
  imageBlob: Blob,
  onProgress?: (p: number) => void,
): Promise<ScannedIdData> {
  const Tesseract = (await import('tesseract.js')).default;
  const { data: { text } } = await Tesseract.recognize(imageBlob, 'deu+eng', {
    logger: m => {
      if (m.status === 'recognizing text' && onProgress) {
        onProgress(Math.round(m.progress * 100));
      }
    },
  });
  return parseIdText(text);
}

function parseIdText(raw: string): ScannedIdData {
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
  const result: ScannedIdData = {};

  // MRZ (machine-readable zone) – two or three lines of 30+ chars
  const mrzLines = lines.filter(l => /^[A-Z0-9<]{25,}$/.test(l.replace(/\s/g, '')));
  if (mrzLines.length >= 2) {
    const mrz = mrzLines.map(l => l.replace(/\s/g, '').toUpperCase());
    result.id_number = mrzField(mrz[0], 5, 14);
    const rawDob = mrzField(mrz[1], 0, 6);
    if (rawDob) result.date_of_birth = mrzDateToIso(rawDob);
    const rawExp = mrzField(mrz[1], 8, 6);
    if (rawExp) result.expiry_date = mrzDateToIso(rawExp);
    const surnames = mrzField(mrz[0], 5, 39)?.split('<<');
    if (surnames) {
      result.last_name  = surnames[0]?.replace(/</g, ' ').trim();
      result.first_name = surnames[1]?.replace(/</g, ' ').trim();
    }
    const nat = mrzField(mrz[1], 15, 3);
    if (nat && nat !== '<<<') result.nationality = nat;
  }

  // Fallback heuristics
  for (const line of lines) {
    if (!result.date_of_birth) {
      const dobMatch = line.match(/\b(\d{2})[.\-\/](\d{2})[.\-\/](\d{2,4})\b/);
      if (dobMatch) {
        result.date_of_birth = parseDate(dobMatch[1], dobMatch[2], dobMatch[3]);
      }
    }
    if (!result.id_number) {
      const idM = line.match(/\b([A-Z]{1,2}\d{6,9})\b/);
      if (idM) result.id_number = idM[1];
    }
    if (!result.nationality) {
      const natM = line.match(/\b(CHE|CHN|DEU|AUT|FRA|ITA|ESP|PRT|GBR|USA|TUR|XKX|SRB|HRV|MKD|ALB|BIH)\b/);
      if (natM) result.nationality = natM[1];
    }
  }

  return result;
}

// ─── Fahrzeugausweis (vehicle registration) parser ────────────────────────────
//
// Schweizer Fahrzeugausweis (graues Papierformat / Karte):
//   Kontrollschild, Marke und Typ, Fahrzeugart, Halter/in (Name, Adresse,
//   PLZ/Ort), Erstinverkehrsetzung u.a. Layout variiert je Kanton — der Parser
//   arbeitet mit Schlüsselwörtern + Heuristiken; der Beamte prüft das Ergebnis.

const CANTON_CODES = 'AG|AI|AR|BE|BL|BS|FR|GE|GL|GR|JU|LU|NE|NW|OW|SG|SH|SO|SZ|TG|TI|UR|VD|VS|ZG|ZH';
const PLATE_RE = new RegExp(`\\b(${CANTON_CODES})[\\s.·-]{0,2}(\\d{1,6})\\b`);

const VEHICLE_CLASS_KEYWORDS: Array<[RegExp, string]> = [
  [/Fahrzeugkombination/i,                    'Fahrzeugkombination (N+O/M+O)'],
  [/Sattelmotorfahrzeug|Sattelschlepper/i,    'Sattelmotorfahrzeug'],
  [/Lieferwagen/i,                            'Lieferwagen (N1)'],
  [/Lastwagen.{0,10}(ü|u)ber\s*12/i,          'Lastwagen über 12t (N3)'],
  [/Lastwagen/i,                              'Lastwagen bis 12t (N2)'],
  [/Gesellschaftswagen.{0,20}(ü|u)ber\s*5/i,  'Gesellschaftswagen (>9 Sitze über 5t) (M3)'],
  [/Gesellschaftswagen/i,                     'Gesellschaftswagen (>9 Sitze bis 5t) (M2)'],
  [/Personenwagen/i,                          'Personenwagen'],
  [/Motorrad|Kleinmotorrad/i,                 'Motorrad'],
  [/Anh(ä|a)nger/i,                           'Anhänger'],
];

const KNOWN_MAKES = [
  'VOLKSWAGEN', 'VW', 'AUDI', 'BMW', 'MERCEDES-BENZ', 'MERCEDES', 'OPEL', 'FORD',
  'SKODA', 'SEAT', 'TOYOTA', 'HONDA', 'MAZDA', 'NISSAN', 'MITSUBISHI', 'SUBARU',
  'SUZUKI', 'HYUNDAI', 'KIA', 'RENAULT', 'PEUGEOT', 'CITROEN', 'CITROËN', 'FIAT',
  'ALFA ROMEO', 'VOLVO', 'TESLA', 'PORSCHE', 'MINI', 'SMART', 'DACIA', 'JEEP',
  'LAND ROVER', 'JAGUAR', 'LEXUS', 'YAMAHA', 'KAWASAKI', 'DUCATI', 'KTM',
  'HARLEY-DAVIDSON', 'PIAGGIO', 'VESPA', 'IVECO', 'MAN', 'SCANIA', 'DAF',
];

export async function extractVehicleData(
  imageBlob: Blob,
  onProgress?: (p: number) => void,
): Promise<ScannedVehicleData> {
  const Tesseract = (await import('tesseract.js')).default;
  const { data: { text } } = await Tesseract.recognize(imageBlob, 'deu', {
    logger: m => {
      if (m.status === 'recognizing text' && onProgress) {
        onProgress(Math.round(m.progress * 100));
      }
    },
  });
  return parseVehicleText(text);
}

export function parseVehicleText(raw: string): ScannedVehicleData {
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
  const result: ScannedVehicleData = { registration_country: 'CH' };

  // ── Kontrollschild ────────────────────────────────────────────────────────
  const plateMatch = raw.match(PLATE_RE);
  if (plateMatch) {
    result.license_plate = `${plateMatch[1].toUpperCase()} ${plateMatch[2]}`;
  }

  // ── Fahrzeugart / Klasse ─────────────────────────────────────────────────
  for (const [re, cls] of VEHICLE_CLASS_KEYWORDS) {
    if (re.test(raw)) { result.vehicle_class = cls; break; }
  }

  // ── Marke & Typ ──────────────────────────────────────────────────────────
  // 1) Zeile mit bekannter Marke suchen; Rest der Zeile = Typ/Modell
  for (const line of lines) {
    const upper = line.toUpperCase();
    const make = KNOWN_MAKES.find(m => upper.includes(m));
    if (make) {
      result.vehicle_make = make === 'VW' ? 'VOLKSWAGEN' : make;
      const idx = upper.indexOf(make);
      const rest = line.slice(idx + make.length).replace(/[,;:–-]+/, ' ').trim();
      if (rest.length >= 2 && rest.length <= 40) result.vehicle_model = rest;
      break;
    }
  }
  // 2) Fallback: Zeile nach Stichwort "Marke" / "Typ"
  if (!result.vehicle_make) {
    for (let i = 0; i < lines.length; i++) {
      if (/Marke.{0,10}Typ|Marke\b/i.test(lines[i])) {
        const inline = lines[i].replace(/Marke.{0,10}(Typ)?/i, '').trim();
        const cand = inline || lines[i + 1] || '';
        if (cand.length >= 2 && cand.length <= 50 && !/halter|fahrzeugart/i.test(cand)) {
          const parts = cand.split(/\s+/);
          result.vehicle_make  = parts[0];
          if (parts.length > 1) result.vehicle_model = parts.slice(1).join(' ');
        }
        break;
      }
    }
  }

  // ── Halter/in ────────────────────────────────────────────────────────────
  const holderIdx = lines.findIndex(l => /Halter(\/in|in)?\b/i.test(l));
  if (holderIdx >= 0) {
    const candidates = lines.slice(holderIdx, holderIdx + 5);
    const nameInline = candidates[0].replace(/Halter(\/in|in)?\s*:?/i, '').trim();
    const nameLines = [nameInline, ...candidates.slice(1)]
      .map(l => l.trim())
      .filter(l =>
        l.length >= 3 && l.length <= 50 &&
        !/^\d/.test(l) &&
        /[A-Za-zÄÖÜäöü]/.test(l) &&
        !PLATE_RE.test(l),
      );
    if (nameLines.length >= 1) result.holder_name = nameLines[0];
    // Strasse: Zeile mit Hausnummer am Ende
    const street = candidates.find(l => /[A-Za-zäöüß.\- ]{3,}\s+\d{1,4}[a-z]?$/.test(l.trim()));
    if (street && street !== result.holder_name) result.holder_address = street.trim();
  }

  // ── PLZ / Ort (überall im Text suchen) ───────────────────────────────────
  const zipMatch = raw.match(/\b([1-9]\d{3})\s+([A-ZÄÖÜ][A-Za-zäöüéèâ.\- ]{2,30})/);
  if (zipMatch) {
    result.holder_zip_city = `${zipMatch[1]} ${zipMatch[2].trim()}`;
  }

  return result;
}

function mrzField(line: string, offset: number, length: number): string | undefined {
  const val = line.slice(offset, offset + length).replace(/</g, ' ').trim();
  return val || undefined;
}

function mrzDateToIso(mrzDate: string): string {
  const yy = mrzDate.slice(0, 2);
  const mm = mrzDate.slice(2, 4);
  const dd = mrzDate.slice(4, 6);
  const year = parseInt(yy) > 30 ? `19${yy}` : `20${yy}`;
  return `${year}-${mm}-${dd}`;
}
