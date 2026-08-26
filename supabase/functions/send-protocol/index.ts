import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const BLUE  = rgb(0.11, 0.31, 0.85);
const DARK  = rgb(0.06, 0.09, 0.16);
const MUTED = rgb(0.39, 0.45, 0.55);
const LINE  = rgb(0.88, 0.90, 0.94);
const WHITE = rgb(1, 1, 1);
const RED   = rgb(0.80, 0.15, 0.15);

async function buildPdf(protocol: Record<string, unknown>, officer: Record<string, unknown>, checklistItems: Record<string, unknown>[]): Promise<Uint8Array> {
  const doc  = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const { height } = page.getSize();
  const fontReg  = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const margin = 40;

  // Header
  page.drawRectangle({ x: 0, y: height - 60, width: 595, height: 60, color: BLUE });
  page.drawText("KANTONSPOLIZEI",           { x: margin, y: height - 24, font: fontBold, size: 11, color: WHITE });
  page.drawText("Verkehrskontroll-Protokoll", { x: margin, y: height - 40, font: fontReg,  size: 9,  color: rgb(0.75, 0.85, 1) });
  const protNum = (protocol.id as string).slice(-8).toUpperCase();
  page.drawText(`Protokoll Nr. ${protNum}`, { x: 595 - margin - 120, y: height - 24, font: fontBold, size: 9, color: WHITE });

  let y = height - 80;

  const section = (title: string) => {
    page.drawRectangle({ x: margin, y: y - 4, width: 515, height: 18, color: rgb(0.95, 0.97, 1) });
    page.drawText(title.toUpperCase(), { x: margin + 6, y: y + 7, font: fontBold, size: 7.5, color: BLUE });
    y -= 26;
  };

  const field = (label: string, value: string | null | undefined, x: number, w: number) => {
    page.drawText(label,        { x, y: y + 10, font: fontReg,  size: 7,   color: MUTED });
    page.drawText(value || "—", { x, y: y - 4,  font: fontBold, size: 9,   color: DARK });
    page.drawLine({ start: { x }, end: { x: x + w, y: y - 8 }, thickness: 0.5, color: LINE });
  };

  section("Kontrolldaten");
  field("Datum",        protocol.stop_date as string,                     margin,        100);
  field("Uhrzeit",      (protocol.stop_time as string)?.slice(0, 5),      margin + 115,  80);
  field("Beamter/in",   officer.full_name as string,                      margin + 215,  140);
  field("Dienstnummer", officer.badge_number as string,                   margin + 375,  80);
  y -= 30;
  field("Grund der Kontrolle", protocol.stop_reason as string,            margin,        515);
  y -= 30;

  section("Fahrzeug");
  field("Kennzeichen", protocol.license_plate as string,  margin,       100);
  field("Marke",       protocol.vehicle_make  as string,  margin + 115, 100);
  field("Modell",      protocol.vehicle_model as string,  margin + 230, 100);
  field("Farbe",       protocol.vehicle_color as string,  margin + 345, 80);
  y -= 30;

  section("Kontrollierte Person");
  const colW = (515 / 2) - 8;
  field("Nachname",     protocol.person_last_name  as string, margin,          colW);
  field("Vorname",      protocol.person_first_name as string, margin + colW + 16, colW);
  y -= 30;
  field("Geburtsdatum", protocol.person_dob as string,        margin,          100);
  field("Ausweis-Nr.",  protocol.person_id_number as string,  margin + 115,    120);
  field("Nationalität", protocol.person_nationality as string, margin + 250,   80);
  y -= 30;
  const cats = Array.isArray(protocol.license_categories) ? (protocol.license_categories as string[]).join(", ") : null;
  field("FS-Kategorien", cats, margin, colW);
  field("FS-Ablaufdatum", protocol.license_expiry as string, margin + colW + 16, colW);
  y -= 30;

  section("Checkliste");
  for (const item of checklistItems.slice(0, 15)) {
    if (y < 80) break;
    const ans = (protocol.checklist_answers as Record<string, { answer: boolean | string; note?: string }>)?.[item.id as string];
    let ansStr = "—";
    if (ans !== undefined) {
      ansStr = typeof ans.answer === "boolean" ? (ans.answer ? "Ja" : "Nein") : String(ans.answer);
      if (ans.note) ansStr += ` (${ans.note})`;
    }
    page.drawText(`${item.position}. ${(item.question as string).slice(0, 70)}`, { x: margin, y, font: fontReg, size: 7.5, color: DARK });
    page.drawText(ansStr, { x: 595 - margin - 100, y, font: fontBold, size: 7.5, color: (typeof ans?.answer === "boolean" && !ans.answer) ? RED : DARK });
    page.drawLine({ start: { x: margin, y: y - 5 }, end: { x: 595 - margin, y: y - 5 }, thickness: 0.3, color: LINE });
    y -= 14;
  }
  y -= 6;

  if (y > 80) {
    section("Feststellungen & Massnahmen");
    const findings = (protocol.findings as string) || "—";
    page.drawText("Feststellungen: " + findings.slice(0, 120), { x: margin, y, font: fontReg, size: 8, color: DARK });
    y -= 20;
    const measures = (protocol.measures_taken as string) || "—";
    page.drawText("Massnahmen: " + measures.slice(0, 120), { x: margin, y, font: fontReg, size: 8, color: DARK });
    y -= 30;
  }

  // Footer
  page.drawLine({ start: { x: 0, y: 28 }, end: { x: 595, y: 28 }, thickness: 0.5, color: LINE });
  page.drawText(`Protokoll automatisch gelöscht nach 72 Stunden. Erstellt: ${new Date().toLocaleString("de-CH")}`,
    { x: margin, y: 14, font: fontReg, size: 6.5, color: MUTED });

  return await doc.save();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl     = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey    = Deno.env.get("RESEND_API_KEY");

    // Use anon-key client to respect RLS (officer can only send their own protocols)
    const anonClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const serviceClient = createClient(supabaseUrl, serviceRoleKey);

    const { protocolId } = await req.json() as { protocolId: string };
    if (!protocolId) {
      return new Response(JSON.stringify({ error: "protocolId required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch protocol (RLS ensures officer owns it)
    const { data: protocol, error: pErr } = await anonClient
      .from("protocols")
      .select("*")
      .eq("id", protocolId)
      .maybeSingle();

    if (pErr || !protocol) {
      return new Response(JSON.stringify({ error: "Protocol not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch officer profile & email via service role
    const { data: officer } = await serviceClient
      .from("officer_profiles")
      .select("*")
      .eq("id", protocol.officer_id)
      .maybeSingle();

    const { data: authUser } = await serviceClient.auth.admin.getUserById(protocol.officer_id);
    const officerEmail = authUser?.user?.email;

    if (!officer || !officerEmail) {
      return new Response(JSON.stringify({ error: "Officer not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch checklist items
    const { data: checklistItems } = await serviceClient
      .from("checklist_items")
      .select("*")
      .eq("is_active", true)
      .order("position");

    // Generate PDF
    const pdfBytes = await buildPdf(protocol, officer, checklistItems ?? []);
    const pdfBase64 = btoa(String.fromCharCode(...pdfBytes));

    // Send via Resend (gracefully skip if key not configured)
    if (resendApiKey) {
      const protNum = protocolId.slice(-8).toUpperCase();
      const emailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Kantonspolizei Verkehrskontrolle <noreply@police.ch>",
          to:   [officerEmail],
          subject: `Verkehrskontroll-Protokoll Nr. ${protNum}`,
          html: `
            <p>Guten Tag ${officer.full_name},</p>
            <p>anbei das Protokoll der Verkehrskontrolle vom ${protocol.stop_date}.</p>
            <p>
              <strong>Kennzeichen:</strong> ${protocol.license_plate || "—"}<br/>
              <strong>Person:</strong> ${[protocol.person_first_name, protocol.person_last_name].filter(Boolean).join(" ") || "—"}<br/>
              <strong>Standort:</strong> ${protocol.gps_address || `${protocol.gps_lat}, ${protocol.gps_lng}` || "—"}
            </p>
            <p><em>Dieses Protokoll wird nach 72 Stunden automatisch gelöscht.</em></p>
          `,
          attachments: [{
            filename: `Protokoll_${protNum}.pdf`,
            content:  pdfBase64,
          }],
        }),
      });

      if (!emailRes.ok) {
        const errBody = await emailRes.text();
        console.error("Resend error:", errBody);
      }
    }

    // Mark as sent
    await serviceClient
      .from("protocols")
      .update({ status: "sent", email_sent: true, email_sent_at: new Date().toISOString(), pdf_generated: true })
      .eq("id", protocolId);

    // Audit log
    await serviceClient.from("audit_logs").insert({
      officer_id:  protocol.officer_id,
      action:      "protocol_sent",
      protocol_id: protocolId,
      metadata:    { email: officerEmail, timestamp: new Date().toISOString() },
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("send-protocol error:", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
