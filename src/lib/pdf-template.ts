import { supabase, type Protocol, type OfficerProfile, type ChecklistItem } from './supabase';
import type { LicenseCategoryDetail } from './ocr';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PdfTemplate {
  id: string;
  name: string;
  storage_path: string;
  /** { "<PDF-Formularfeld>": "<App-Feld-Key>" } */
  field_mappings: Record<string, string>;
  is_active: boolean;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DetectedPdfField {
  name: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'radio' | 'other';
}

// ─── App-Felder, die auf PDF-Formularfelder gemappt werden können ────────────

export const APP_FIELDS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'protocol_number',       label: 'Protokoll-Nr.' },
  { key: 'stop_date',             label: 'Datum der Kontrolle' },
  { key: 'stop_time',             label: 'Uhrzeit' },
  { key: 'control_location',      label: 'Kontrollort' },
  { key: 'time_begin',            label: 'Beginn (Uhrzeit)' },
  { key: 'time_end',              label: 'Ende (Uhrzeit)' },
  { key: 'street_type',           label: 'Art der Strasse (Text)' },
  { key: 'transport_type',        label: 'Art des Transports (Text)' },
  { key: 'officer_name',          label: 'Name Beamter/in' },
  { key: 'officer_badge',         label: 'Dienstnummer' },
  { key: 'officer_rank',          label: 'Dienstgrad' },
  { key: 'officer_department',    label: 'Korps / Organisation' },
  { key: 'gps_address',           label: 'Standort (Adresse)' },
  { key: 'gps_coords',            label: 'GPS-Koordinaten' },
  { key: 'license_plate',         label: 'Kontrollschild' },
  { key: 'registration_country',  label: 'Zulassungsland' },
  { key: 'vehicle_class',         label: 'Fahrzeugklasse (Text)' },
  { key: 'vehicle_make',          label: 'Fahrzeugmarke' },
  { key: 'vehicle_model',         label: 'Fahrzeugmodell' },
  { key: 'vehicle_year',          label: 'Jahrgang' },
  { key: 'vehicle_color',         label: 'Fahrzeugfarbe' },
  { key: 'holder_name',           label: 'Fahrzeughalter/in' },
  { key: 'holder_address',        label: 'Halter: Adresse' },
  { key: 'holder_zip_city',       label: 'Halter: PLZ/Ort' },
  { key: 'holder_country',        label: 'Halter: Land' },
  { key: 'trailer_plate',         label: 'Anhänger: Kontrollschild' },
  { key: 'trailer_country',       label: 'Anhänger: Zulassungsland' },
  { key: 'person_last_name',      label: 'Nachname' },
  { key: 'person_first_name',     label: 'Vorname' },
  { key: 'person_name_full',      label: 'Lenker/in (Vor- und Nachname)' },
  { key: 'person_dob',            label: 'Geburtsdatum' },
  { key: 'person_id_number',      label: 'Ausweis-Nr.' },
  { key: 'person_nationality',    label: 'Nationalität' },
  { key: 'license_categories',    label: 'FS-Kategorien (Liste)' },
  { key: 'license_categories_detail', label: 'FS-Kategorien mit Prüfungsdatum' },
  { key: 'license_expiry',        label: 'FS-Ablaufdatum' },
  { key: 'driven_category',       label: 'Gefahrene Kategorie' },
  { key: 'category_check_result', label: 'Ergebnis Kategorie-Check' },
  { key: 'violation_flag',        label: 'Widerhandlung (Ja/Nein)' },
  { key: 'stop_reason',           label: 'Grund der Kontrolle' },
  { key: 'findings',              label: 'Feststellungen' },
  { key: 'measures_taken',        label: 'Massnahmen' },
  { key: 'remarks',               label: 'Bemerkungen' },
  { key: 'checklist_summary',     label: 'Checkliste (Zusammenfassung)' },
  { key: 'created_at',            label: 'Erstellt am' },
];

// ─── Checkbox-Optionen: „feld=Wert" hakt eine PDF-Checkbox nur dann an, wenn ──
//     das App-Feld exakt diesen Wert hat (z.B. Strassenart = Hauptstrasse).

const ENUM_FIELDS: ReadonlyArray<{ key: string; label: string; options: ReadonlyArray<string> }> = [
  { key: 'street_type',    label: 'Strassenart',   options: ['Autobahn/-Strasse', 'Hauptstrasse', 'Nebenstrasse', 'SVKZ'] },
  { key: 'transport_type', label: 'Transportart',  options: ['Gütertransport', 'Personentransport', 'Tiertransport'] },
  { key: 'vehicle_class',  label: 'Fahrzeugklasse', options: [
    'Personenwagen', 'Fahrzeugkombination (N+O/M+O)', 'Lieferwagen (N1)',
    'Lastwagen bis 12t (N2)', 'Lastwagen über 12t (N3)',
    'Gesellschaftswagen (>9 Sitze bis 5t) (M2)', 'Gesellschaftswagen (>9 Sitze über 5t) (M3)',
    'Sattelmotorfahrzeug', 'Motorrad', 'Anhänger',
  ] },
  { key: 'violation_flag', label: 'Widerhandlung', options: ['Ja', 'Nein'] },
];

export interface MappingOption { key: string; label: string; }

/**
 * Alle Zuordnungs-Optionen für die Mapping-Auswahl im Admin:
 * Textfelder, Checkbox-Optionen (feld=Wert) und die aktuellen
 * Checklisten-Fragen (checklist:<position> bzw. checklist:<position>=<Wert>).
 */
export function buildMappingOptions(checklistItems: ChecklistItem[]): MappingOption[] {
  const out: MappingOption[] = [...APP_FIELDS];

  for (const ef of ENUM_FIELDS) {
    for (const opt of ef.options) {
      out.push({ key: `${ef.key}=${opt}`, label: `☑ ${ef.label}: ${opt}` });
    }
  }

  for (const ci of checklistItems.filter(c => c.is_active)) {
    const short = ci.question.length > 45 ? ci.question.slice(0, 45) + '…' : ci.question;
    out.push({ key: `checklist:${ci.position}`, label: `Checkliste ${ci.position}: ${short}` });
    if (ci.type === 'select' && ci.options) {
      for (const opt of ci.options) {
        out.push({ key: `checklist:${ci.position}=${opt}`, label: `☑ Checkliste ${ci.position}: ${opt}` });
      }
    }
    if (ci.type === 'yes_no') {
      out.push({ key: `checklist:${ci.position}=Ja`,   label: `☑ Checkliste ${ci.position}: Ja` });
      out.push({ key: `checklist:${ci.position}=Nein`, label: `☑ Checkliste ${ci.position}: Nein` });
    }
  }

  return out;
}

// ─── Mapping-Vorschlag anhand des PDF-Feldnamens ──────────────────────────────

const SUGGESTION_RULES: Array<[RegExp, string]> = [
  [/kontrollort|kontroll.?ort/i,                'control_location'],
  [/beginn|start/i,                             'time_begin'],
  [/ende\b/i,                                   'time_end'],
  [/organisation/i,                             'officer_department'],
  [/kontrolleur|lenker.?in\b/i,                 'person_name_full'],
  [/halter/i,                                   'holder_name'],
  [/plz|ort\b/i,                                'holder_zip_city'],
  [/anh(ä|a)nger.{0,20}(schild|kennzeichen)/i,  'trailer_plate'],
  [/zulassungsland/i,                           'registration_country'],
  [/geb(urts)?.?dat|birth|dob/i,                'person_dob'],
  [/dienst.?(nr|num)|badge/i,                   'officer_badge'],
  [/dienstgrad|rank/i,                          'officer_rank'],
  [/beamt|officer|polizist/i,                   'officer_name'],
  [/korps|abteilung|department/i,               'officer_department'],
  [/protokoll.?(nr|num)/i,                      'protocol_number'],
  [/kontrollschild|kennzeichen|plate/i,         'license_plate'],
  [/nachname|surname|last.?name/i,              'person_last_name'],
  [/vorname|first.?name/i,                      'person_first_name'],
  [/nation/i,                                   'person_nationality'],
  [/ausweis.?(nr|num)|id.?(nr|num)/i,           'person_id_number'],
  [/ablauf|expiry|gültig/i,                     'license_expiry'],
  [/kategorie.?check|check.?ergebnis/i,         'category_check_result'],
  [/gefahren/i,                                 'driven_category'],
  [/kategorie|categor/i,                        'license_categories'],
  [/widerhandlung|violation/i,                  'violation_flag'],
  [/grund|reason|anlass/i,                      'stop_reason'],
  [/feststellung|finding/i,                     'findings'],
  [/massnahme|measure/i,                        'measures_taken'],
  [/bemerkung|remark|notiz/i,                   'remarks'],
  [/checklist/i,                                'checklist_summary'],
  [/uhrzeit|zeit\b|time/i,                      'stop_time'],
  [/marke|make/i,                               'vehicle_make'],
  [/modell|model/i,                             'vehicle_model'],
  [/farbe|colou?r/i,                            'vehicle_color'],
  [/jahrgang|jahr|year/i,                       'vehicle_year'],
  [/gps|koordinat/i,                            'gps_coords'],
  [/standort|adresse|ort\b|location/i,          'gps_address'],
  [/datum|date/i,                               'stop_date'],
];

/** Suggest an app field key for a PDF form field name ('' = no suggestion). */
export function suggestMapping(pdfFieldName: string): string {
  for (const [re, key] of SUGGESTION_RULES) {
    if (re.test(pdfFieldName)) return key;
  }
  return '';
}

// ─── PDF-Formularfelder auslesen ──────────────────────────────────────────────

export async function listPdfFormFields(bytes: ArrayBuffer): Promise<DetectedPdfField[]> {
  const { PDFDocument, PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup } = await import('pdf-lib');
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getForm().getFields().map(f => ({
    name: f.getName(),
    type: f instanceof PDFTextField ? 'text'
        : f instanceof PDFCheckBox  ? 'checkbox'
        : f instanceof PDFDropdown  ? 'dropdown'
        : f instanceof PDFRadioGroup ? 'radio'
        : 'other',
  }));
}

// ─── Werte aus Protokoll/Beamten für das Befüllen aufbereiten ─────────────────

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return d && m && y ? `${d}.${m}.${y}` : iso;
}

export function buildAppFieldValues(
  protocol: Protocol,
  officer: OfficerProfile,
  checklistItems: ChecklistItem[],
): Record<string, string> {
  const cats = (protocol.license_categories_detail ?? []) as LicenseCategoryDetail[];

  const checklistSummary = checklistItems
    .filter(ci => ci.is_active)
    .map(ci => {
      const ans = protocol.checklist_answers?.[ci.id];
      let ansStr = '—';
      if (ans !== undefined) {
        ansStr = typeof ans.answer === 'boolean' ? (ans.answer ? 'Ja' : 'Nein') : String(ans.answer);
        if (ans.note) ansStr += ` (${ans.note})`;
      }
      return `${ci.position}. ${ci.question}: ${ansStr}`;
    })
    .join('\n');

  const checkResult = protocol.category_check_passed === true
    ? `Kategorie ${protocol.driven_category} vorhanden – Berechtigung bestätigt`
    : protocol.category_check_passed === false
      ? `WIDERHANDLUNG: Kategorie ${protocol.driven_category} NICHT vorhanden`
      : '';

  const values: Record<string, string> = {
    protocol_number:       protocol.id.slice(-8).toUpperCase(),
    stop_date:             fmtDate(protocol.stop_date),
    stop_time:             protocol.stop_time?.slice(0, 5) ?? '',
    control_location:      protocol.control_location ?? '',
    time_begin:            protocol.time_begin ?? '',
    time_end:              protocol.time_end ?? '',
    street_type:           protocol.street_type ?? '',
    transport_type:        protocol.transport_type ?? '',
    registration_country:  protocol.registration_country ?? '',
    vehicle_class:         protocol.vehicle_class ?? '',
    holder_name:           protocol.holder_name ?? '',
    holder_address:        protocol.holder_address ?? '',
    holder_zip_city:       protocol.holder_zip_city ?? '',
    holder_country:        protocol.holder_country ?? '',
    trailer_plate:         protocol.trailer_plate ?? '',
    trailer_country:       protocol.trailer_country ?? '',
    person_name_full:      [protocol.person_first_name, protocol.person_last_name].filter(Boolean).join(' '),
    officer_name:          officer.full_name,
    officer_badge:         officer.badge_number,
    officer_rank:          officer.rank ?? '',
    officer_department:    officer.department ?? '',
    gps_address:           protocol.gps_address ?? '',
    gps_coords:            protocol.gps_lat != null && protocol.gps_lng != null
                             ? `${Number(protocol.gps_lat).toFixed(5)}, ${Number(protocol.gps_lng).toFixed(5)}`
                             : '',
    license_plate:         protocol.license_plate ?? '',
    vehicle_make:          protocol.vehicle_make ?? '',
    vehicle_model:         protocol.vehicle_model ?? '',
    vehicle_year:          protocol.vehicle_year?.toString() ?? '',
    vehicle_color:         protocol.vehicle_color ?? '',
    person_last_name:      protocol.person_last_name ?? '',
    person_first_name:     protocol.person_first_name ?? '',
    person_dob:            fmtDate(protocol.person_dob),
    person_id_number:      protocol.person_id_number ?? '',
    person_nationality:    protocol.person_nationality ?? '',
    license_categories:    protocol.license_categories?.join(', ') ?? '',
    license_categories_detail: cats
      .map(c => `${c.code}${c.examDate ? ` (Prüfung ${fmtDate(c.examDate)})` : ''}`)
      .join(', '),
    license_expiry:        fmtDate(protocol.license_expiry),
    driven_category:       protocol.driven_category ?? '',
    category_check_result: checkResult,
    violation_flag:        protocol.is_violation ? 'Ja' : 'Nein',
    stop_reason:           protocol.stop_reason ?? '',
    findings:              protocol.findings ?? '',
    measures_taken:        protocol.measures_taken ?? '',
    remarks:               protocol.remarks ?? '',
    checklist_summary:     checklistSummary,
    created_at:            new Date(protocol.created_at).toLocaleString('de-CH'),
  };

  // Antworten einzelner Checklisten-Fragen: checklist:<position>
  for (const ci of checklistItems.filter(c => c.is_active)) {
    const ans = protocol.checklist_answers?.[ci.id];
    let ansStr = '';
    if (ans !== undefined) {
      ansStr = typeof ans.answer === 'boolean' ? (ans.answer ? 'Ja' : 'Nein') : String(ans.answer);
    }
    values[`checklist:${ci.position}`] = ansStr;
  }

  return values;
}

// ─── Vorlage laden & befüllen ─────────────────────────────────────────────────

export async function fetchActiveTemplate(): Promise<PdfTemplate | null> {
  const { data } = await supabase
    .from('pdf_templates')
    .select('*')
    .eq('is_active', true)
    .maybeSingle();
  return (data as PdfTemplate | null) ?? null;
}

export async function downloadTemplateBytes(storagePath: string): Promise<ArrayBuffer> {
  const { data, error } = await supabase.storage.from('pdf-templates').download(storagePath);
  if (error || !data) throw new Error(`Vorlage konnte nicht geladen werden: ${error?.message}`);
  return await data.arrayBuffer();
}

/**
 * Fill an uploaded fillable PDF template with protocol values according to
 * the stored field mappings. Values for checkbox fields are checked when the
 * value is truthy ("Ja", "true", non-empty).
 */
export async function fillTemplatePdf(
  templateBytes: ArrayBuffer,
  mappings: Record<string, string>,
  values: Record<string, string>,
): Promise<Uint8Array> {
  const { PDFDocument, PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup } = await import('pdf-lib');
  const doc  = await PDFDocument.load(templateBytes, { ignoreEncryption: true });
  const form = doc.getForm();

  for (const [pdfFieldName, appKey] of Object.entries(mappings)) {
    if (!appKey) continue;

    // „feld=Wert" → Checkbox nur anhaken, wenn das App-Feld exakt diesen Wert hat
    const eqIdx = appKey.indexOf('=');
    const baseKey  = eqIdx >= 0 ? appKey.slice(0, eqIdx) : appKey;
    const expected = eqIdx >= 0 ? appKey.slice(eqIdx + 1) : null;

    const raw = values[baseKey] ?? '';
    const value = expected !== null ? (raw === expected ? 'Ja' : '') : raw;

    try {
      const field = form.getField(pdfFieldName);
      if (field instanceof PDFTextField) {
        field.setText(value);
      } else if (field instanceof PDFCheckBox) {
        const truthy = value !== '' && value.toLowerCase() !== 'nein' && value.toLowerCase() !== 'false';
        if (truthy) field.check(); else field.uncheck();
      } else if (field instanceof PDFDropdown || field instanceof PDFRadioGroup) {
        if (value) field.select(expected !== null && value === 'Ja' ? expected : value);
      }
    } catch (err) {
      console.warn(`PDF-Feld "${pdfFieldName}" konnte nicht befüllt werden:`, err);
    }
  }

  try {
    form.updateFieldAppearances();
  } catch {
    // Manche PDFs haben fehlerhafte Appearance-Streams – Befüllung bleibt gültig
  }

  return await doc.save();
}
