import { PDFDocument, rgb, StandardFonts, PDFFont, PDFPage } from 'pdf-lib';
import type { Protocol, OfficerProfile, ChecklistItem } from './supabase';
import type { LicenseCategoryDetail } from './ocr';

const BLUE    = rgb(0.11, 0.31, 0.85);
const DARK    = rgb(0.06, 0.09, 0.16);
const MUTED   = rgb(0.39, 0.45, 0.55);
const LINE    = rgb(0.88, 0.90, 0.94);
const WHITE   = rgb(1, 1, 1);
const RED     = rgb(0.80, 0.15, 0.15);
const GREEN   = rgb(0.06, 0.58, 0.29);
const REDBG   = rgb(1.0, 0.93, 0.93);
const GREENBG = rgb(0.92, 1.0, 0.95);

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_H = 30;

// ── Low-level helpers ──────────────────────────────────────────────────────────

function dt(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, color = DARK) {
  page.drawText(text, { x, y, font, size, color });
}

function dl(page: PDFPage, x1: number, y1: number, x2: number, y2: number, thickness = 0.5, color = LINE) {
  page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, color });
}

function dr(page: PDFPage, x: number, y: number, w: number, h: number, color: ReturnType<typeof rgb>, border?: ReturnType<typeof rgb>) {
  page.drawRectangle({ x, y, width: w, height: h, color, ...(border ? { borderColor: border, borderWidth: 0.5 } : {}) });
}

/** Measure text width in points */
function tw(font: PDFFont, text: string, size: number): number {
  return font.widthOfTextAtSize(text, size);
}

/** Word-wrap text into lines no wider than maxWidth */
function wrapText(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? current + ' ' + word : word;
    if (tw(font, candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

// ── Page-aware context ─────────────────────────────────────────────────────────

interface Ctx {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  fontReg: PDFFont;
  fontBold: PDFFont;
}

function addPage(doc: PDFDocument, fontReg: PDFFont, fontBold: PDFFont, protNum: string): { page: PDFPage; y: number } {
  const page = doc.addPage([PAGE_W, PAGE_H]);
  // Continuation header
  dr(page, 0, PAGE_H - 30, PAGE_W, 30, BLUE);
  dt(page, 'KANTONSPOLIZEI – Verkehrskontroll-Protokoll (Fortsetzung)', MARGIN, PAGE_H - 19, fontBold, 8, WHITE);
  dt(page, `Nr. ${protNum}`, PAGE_W - MARGIN - 80, PAGE_H - 19, fontReg, 7.5, rgb(0.75, 0.85, 1));
  return { page, y: PAGE_H - 48 };
}

function ensureSpace(ctx: Ctx, needed: number): Ctx {
  if (ctx.y - needed < FOOTER_H) {
    const { page, y } = addPage(ctx.doc, ctx.fontReg, ctx.fontBold, ctx.doc.getPageCount() > 1 ? '' : '');
    return { ...ctx, page, y };
  }
  return ctx;
}

function section(ctx: Ctx, title: string): Ctx {
  ctx = ensureSpace(ctx, 30);
  dr(ctx.page, MARGIN, ctx.y - 4, CONTENT_W, 18, rgb(0.95, 0.97, 1));
  dt(ctx.page, title.toUpperCase(), MARGIN + 6, ctx.y + 7, ctx.fontBold, 7.5, BLUE);
  return { ...ctx, y: ctx.y - 26 };
}

function field(ctx: Ctx, label: string, value: string | null | undefined, x: number, w: number): Ctx {
  ctx = ensureSpace(ctx, 24);
  dt(ctx.page, label, x, ctx.y + 10, ctx.fontReg, 7, MUTED);
  dt(ctx.page, value || '—', x, ctx.y - 4, ctx.fontBold, 9);
  dl(ctx.page, x, ctx.y - 8, x + w, ctx.y - 8);
  return ctx;
}

function fieldRow(ctx: Ctx, fields: Array<[string, string | null | undefined, number, number]>): Ctx {
  ctx = ensureSpace(ctx, 24);
  for (const [label, val, x, w] of fields) {
    field(ctx, label, val, x, w);
  }
  return { ...ctx, y: ctx.y - 30 };
}

function textBlock(ctx: Ctx, heading: string, text: string, isRed = false): Ctx {
  const lines = wrapText(ctx.fontReg, text || '—', 8, CONTENT_W - 12);
  const boxH = 14 + lines.length * 13 + 8;
  ctx = ensureSpace(ctx, boxH + 16);
  dt(ctx.page, heading, MARGIN, ctx.y, ctx.fontBold, 7.5, MUTED);
  ctx = { ...ctx, y: ctx.y - 14 };
  const bg = isRed ? REDBG : rgb(0.98, 0.98, 0.99);
  dr(ctx.page, MARGIN, ctx.y - (lines.length * 13 + 4), CONTENT_W, lines.length * 13 + 8, bg, LINE);
  for (const line of lines) {
    ctx = ensureSpace(ctx, 13);
    dt(ctx.page, line, MARGIN + 4, ctx.y, ctx.fontReg, 8);
    ctx = { ...ctx, y: ctx.y - 13 };
  }
  return { ...ctx, y: ctx.y - 12 };
}

// ── Main export ────────────────────────────────────────────────────────────────

/**
 * Generate the protocol PDF. If an admin has uploaded and activated a fillable
 * PDF template, that template is filled via its field mappings; otherwise the
 * built-in generated layout below is used as fallback.
 */
export async function generateProtocolPdf(
  protocol: Protocol,
  officer: OfficerProfile,
  checklistItems: ChecklistItem[],
): Promise<Uint8Array> {
  try {
    const { fetchActiveTemplate, downloadTemplateBytes, buildAppFieldValues, fillTemplatePdf } =
      await import('./pdf-template');
    const template = await fetchActiveTemplate();
    if (template) {
      const bytes  = await downloadTemplateBytes(template.storage_path);
      const values = buildAppFieldValues(protocol, officer, checklistItems);
      return await fillTemplatePdf(bytes, template.field_mappings, values);
    }
  } catch (err) {
    console.error('Vorlagen-PDF fehlgeschlagen – Standard-Layout wird verwendet:', err);
  }
  return generateDefaultProtocolPdf(protocol, officer, checklistItems);
}

/** Built-in generated layout (used when no PDF template is active). */
async function generateDefaultProtocolPdf(
  protocol: Protocol,
  officer: OfficerProfile,
  checklistItems: ChecklistItem[],
): Promise<Uint8Array> {
  const { fetchOrgSettings } = await import('./org-settings');
  const org = await fetchOrgSettings().catch(() => null);
  const orgName = org?.org_name?.trim() || 'Kantonspolizei';

  const doc = await PDFDocument.create();
  const fontReg  = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page1 = doc.addPage([PAGE_W, PAGE_H]);
  const protNum = protocol.id.slice(-8).toUpperCase();

  // ── Page 1 header ────────────────────────────────────────────
  dr(page1, 0, PAGE_H - 60, PAGE_W, 60, BLUE);

  let titleX = MARGIN;
  if (org?.logo_data_url) {
    try {
      const isPng = org.logo_data_url.startsWith('data:image/png');
      const image = isPng ? await doc.embedPng(org.logo_data_url) : await doc.embedJpg(org.logo_data_url);
      const logoSize = 40;
      const scale = logoSize / Math.max(image.width, image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      page1.drawImage(image, { x: MARGIN, y: PAGE_H - 50, width: w, height: h });
      titleX = MARGIN + w + 10;
    } catch {
      // Ungültiges Bildformat – Logo überspringen, Text bleibt links
    }
  }

  dt(page1, orgName.toUpperCase(), titleX, PAGE_H - 24, fontBold, 11, WHITE);
  dt(page1, 'Verkehrskontroll-Protokoll', titleX, PAGE_H - 40, fontReg, 9, rgb(0.75, 0.85, 1));
  dt(page1, `Protokoll Nr. ${protNum}`, PAGE_W - MARGIN - 120, PAGE_H - 24, fontBold, 9, WHITE);
  dt(page1, new Date(protocol.created_at).toLocaleString('de-CH'), PAGE_W - MARGIN - 120, PAGE_H - 40, fontReg, 7.5, rgb(0.75, 0.85, 1));

  // Status badge
  const statusLabel = protocol.status === 'sent' ? 'GESENDET' : protocol.status === 'completed' ? 'ABGESCHLOSSEN' : 'ENTWURF';
  const statusColor = protocol.status === 'sent' ? GREEN : protocol.status === 'completed' ? BLUE : MUTED;
  dr(page1, PAGE_W - MARGIN - 82, PAGE_H - 54, 70, 16, statusColor);
  dt(page1, statusLabel, PAGE_W - MARGIN - 76, PAGE_H - 45, fontBold, 6.5, WHITE);

  let ctx: Ctx = { doc, page: page1, y: PAGE_H - 80, fontReg, fontBold };

  // ── Violation banner ─────────────────────────────────────────
  if (protocol.is_violation) {
    ctx = ensureSpace(ctx, 36);
    dr(ctx.page, MARGIN, ctx.y - 16, CONTENT_W, 28, REDBG, RED);
    dt(ctx.page, 'WIDERHANDLUNG FESTGESTELLT', MARGIN + 8, ctx.y - 4, fontBold, 9, RED);
    dt(ctx.page, 'Kategorie nicht vorhanden – protokolliert', MARGIN + 8, ctx.y - 16, fontReg, 7.5, RED);
    ctx = { ...ctx, y: ctx.y - 36 };
  }

  // ── Kontrolldaten ────────────────────────────────────────────
  ctx = section(ctx, 'Kontrolldaten');
  ctx = fieldRow(ctx, [
    ['Datum',        protocol.stop_date,                    MARGIN,            100],
    ['Uhrzeit',      protocol.stop_time?.slice(0, 5) ?? null, MARGIN + 115,     80],
    ['Beamter/in',   officer.full_name,                     MARGIN + 215,      140],
    ['Dienstnummer', officer.badge_number,                  MARGIN + 375,       80],
  ]);
  ctx = fieldRow(ctx, [
    ['Kontrollort', protocol.control_location, MARGIN,       250],
    ['Beginn',      protocol.time_begin,       MARGIN + 265, 80],
    ['Ende',        protocol.time_end,         MARGIN + 360, 80],
  ]);
  ctx = fieldRow(ctx, [
    ['Art der Strasse',    protocol.street_type,    MARGIN,       250],
    ['Art des Transports', protocol.transport_type, MARGIN + 265, 250],
  ]);
  ctx = fieldRow(ctx, [
    ['GPS-Standort', protocol.gps_address ?? (protocol.gps_lat ? `${protocol.gps_lat?.toFixed(5)}, ${protocol.gps_lng?.toFixed(5)}` : null), MARGIN, CONTENT_W],
  ]);
  ctx = fieldRow(ctx, [
    ['Grund der Kontrolle', protocol.stop_reason, MARGIN, CONTENT_W],
  ]);

  // ── Fahrzeug ─────────────────────────────────────────────────
  ctx = section(ctx, 'Fahrzeug');
  ctx = fieldRow(ctx, [
    ['Kennzeichen', protocol.license_plate,                   MARGIN,       100],
    ['Marke',       protocol.vehicle_make,                    MARGIN + 115, 100],
    ['Modell',      protocol.vehicle_model,                   MARGIN + 230, 100],
    ['Jahrgang',    protocol.vehicle_year?.toString() ?? null, MARGIN + 345,  60],
    ['Farbe',       protocol.vehicle_color,                   MARGIN + 420,  80],
  ]);
  ctx = fieldRow(ctx, [
    ['Fahrzeugklasse', protocol.vehicle_class,        MARGIN,       250],
    ['Zulassungsland', protocol.registration_country, MARGIN + 265, 100],
  ]);

  // ── Halter & Anhänger ────────────────────────────────────────
  if (protocol.holder_name || protocol.trailer_plate) {
    ctx = section(ctx, 'Halter & Anhänger');
    ctx = fieldRow(ctx, [
      ['Fahrzeughalter/in', protocol.holder_name,     MARGIN,       250],
      ['PLZ / Ort',         protocol.holder_zip_city, MARGIN + 265, 250],
    ]);
    ctx = fieldRow(ctx, [
      ['Adresse',              protocol.holder_address, MARGIN,       250],
      ['Anhänger-Schild',      protocol.trailer_plate,  MARGIN + 265, 120],
      ['Anhänger-Land',        protocol.trailer_country, MARGIN + 400, 100],
    ]);
  }

  // ── Kontrollierte Person ─────────────────────────────────────
  const colW = (CONTENT_W / 2) - 8;
  ctx = section(ctx, 'Kontrollierte Person');
  ctx = fieldRow(ctx, [
    ['Nachname',  protocol.person_last_name,  MARGIN,             colW],
    ['Vorname',   protocol.person_first_name, MARGIN + colW + 16, colW],
  ]);
  ctx = fieldRow(ctx, [
    ['Geburtsdatum',  protocol.person_dob,         MARGIN,       100],
    ['Ausweis-Nr.',   protocol.person_id_number,   MARGIN + 115, 120],
    ['Nationalität',  protocol.person_nationality, MARGIN + 250,  80],
  ]);

  // ── Führerschein & Kategorien ────────────────────────────────
  ctx = section(ctx, 'Führerschein & Kategorie-Check');

  const catDetails = protocol.license_categories_detail as LicenseCategoryDetail[] | null | undefined;
  if (catDetails && catDetails.length > 0) {
    // Table header
    ctx = ensureSpace(ctx, 20);
    dr(ctx.page, MARGIN, ctx.y - 4, CONTENT_W, 16, rgb(0.93, 0.96, 1));
    dt(ctx.page, 'Kategorie',   MARGIN + 4, ctx.y + 5, fontBold, 7, BLUE);
    dt(ctx.page, 'Prüfungsdatum', MARGIN + 70, ctx.y + 5, fontBold, 7, BLUE);
    dt(ctx.page, 'Ablaufdatum', MARGIN + 180, ctx.y + 5, fontBold, 7, BLUE);
    dt(ctx.page, 'Beschränkungen', MARGIN + 280, ctx.y + 5, fontBold, 7, BLUE);
    ctx = { ...ctx, y: ctx.y - 20 };

    for (const cat of catDetails) {
      ctx = ensureSpace(ctx, 15);
      dt(ctx.page, cat.code,           MARGIN + 4,   ctx.y, fontBold, 8);
      dt(ctx.page, cat.examDate || '—', MARGIN + 70,  ctx.y, fontReg, 8);
      dt(ctx.page, cat.expiryDate || '—', MARGIN + 180, ctx.y, fontReg, 8);
      dt(ctx.page, cat.restrictions || '—', MARGIN + 280, ctx.y, fontReg, 8);
      dl(ctx.page, MARGIN, ctx.y - 4, MARGIN + CONTENT_W, ctx.y - 4, 0.3, LINE);
      ctx = { ...ctx, y: ctx.y - 14 };
    }
    ctx = { ...ctx, y: ctx.y - 6 };
  } else {
    const legacyCats = protocol.license_categories?.join(', ');
    ctx = fieldRow(ctx, [
      ['Führerscheinkategorien', legacyCats ?? null, MARGIN, colW],
      ['Ablaufdatum', protocol.license_expiry, MARGIN + colW + 16, colW],
    ]);
  }

  // Driven category + check result
  const drivenCat = protocol.driven_category;
  const checkPassed = protocol.category_check_passed;
  if (drivenCat) {
    ctx = ensureSpace(ctx, 32);
    const resultBg   = checkPassed === true ? GREENBG : checkPassed === false ? REDBG : rgb(0.97, 0.97, 0.97);
    const resultColor = checkPassed === true ? GREEN : checkPassed === false ? RED : MUTED;
    const resultLabel = checkPassed === true
      ? `Kategorie ${drivenCat} vorhanden – Berechtigung bestätigt`
      : checkPassed === false
        ? `WIDERHANDLUNG: Kategorie ${drivenCat} NICHT vorhanden`
        : `Gefahrene Kategorie: ${drivenCat}`;
    dr(ctx.page, MARGIN, ctx.y - 20, CONTENT_W, 28, resultBg, resultColor);
    dt(ctx.page, 'Gefahrene Kategorie:', MARGIN + 8, ctx.y - 2, fontBold, 7.5, MUTED);
    dt(ctx.page, resultLabel, MARGIN + 8, ctx.y - 14, fontBold, 8.5, resultColor);
    ctx = { ...ctx, y: ctx.y - 38 };
  }

  // ── Checkliste ────────────────────────────────────────────────
  ctx = section(ctx, 'Kontrollergebnisse (Checkliste)');
  for (const item of checklistItems.filter(ci => ci.is_active)) {
    ctx = ensureSpace(ctx, 16);
    const ans = protocol.checklist_answers?.[item.id];
    let ansStr = '—';
    let ansColor = DARK;
    if (ans !== undefined) {
      if (typeof ans.answer === 'boolean') { ansStr = ans.answer ? 'Ja' : 'Nein'; ansColor = ans.answer ? DARK : RED; }
      else ansStr = String(ans.answer);
      if (ans.note) ansStr += ` (${ans.note})`;
    }
    // Truncate question to fit
    const maxQW = CONTENT_W - 110;
    let question = `${item.position}. ${item.question}`;
    while (question.length > 4 && tw(fontReg, question, 7.5) > maxQW) {
      question = question.slice(0, -1);
    }
    if (question !== `${item.position}. ${item.question}`) question += '…';
    dt(ctx.page, question, MARGIN, ctx.y, fontReg, 7.5);
    dt(ctx.page, ansStr, PAGE_W - MARGIN - 100, ctx.y, fontBold, 7.5, ansColor);
    dl(ctx.page, MARGIN, ctx.y - 5, PAGE_W - MARGIN, ctx.y - 5, 0.3, LINE);
    ctx = { ...ctx, y: ctx.y - 14 };
  }
  ctx = { ...ctx, y: ctx.y - 6 };

  // ── Feststellungen & Massnahmen ───────────────────────────────
  ctx = section(ctx, 'Feststellungen & Massnahmen');
  ctx = textBlock(ctx, 'Feststellungen:', protocol.findings || '—', protocol.is_violation);
  ctx = textBlock(ctx, 'Massnahmen:', protocol.measures_taken || '—');

  // ── Unterschriften ────────────────────────────────────────────
  ctx = ensureSpace(ctx, 60);
  ctx = { ...ctx, y: ctx.y - 10 };
  dl(ctx.page, MARGIN, ctx.y, MARGIN + 180, ctx.y, 0.7, DARK);
  dl(ctx.page, MARGIN + 250, ctx.y, MARGIN + 430, ctx.y, 0.7, DARK);
  dt(ctx.page, 'Unterschrift Beamter/in', MARGIN, ctx.y - 12, fontReg, 7, MUTED);
  dt(ctx.page, 'Unterschrift kontrollierte Person', MARGIN + 250, ctx.y - 12, fontReg, 7, MUTED);

  // ── Footer on every page ──────────────────────────────────────
  const pages = doc.getPages();
  const footerText = `Protokoll Nr. ${protNum} · Erstellt: ${new Date().toLocaleString('de-CH')} · Automatische Löschung nach 72 Stunden · Konform revDSG`;
  for (const pg of pages) {
    dl(pg, 0, 28, PAGE_W, 28, 0.5, LINE);
    dt(pg, footerText, MARGIN, 14, fontReg, 6.5, MUTED);
  }

  return await doc.save();
}
