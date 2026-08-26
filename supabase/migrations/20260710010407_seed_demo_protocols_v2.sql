-- ============================================================
-- Demo Protocols v2 – 4 fully-populated protocols for Max Muster
-- Replaces / extends the 2 sparse protocols from the previous seed
-- ============================================================

-- Checklist item IDs (from live DB):
--  pos 1  = 4b246c66  Führerausweis vorhanden und gültig?
--  pos 2  = fd450803  Fahrzeugausweis vorhanden?
--  pos 3  = 240ebb8c  Haftpflichtversicherungsnachweis vorhanden?
--  pos 4  = 3edfb777  Fahrer/in angeschnallt?
--  pos 5  = 2f1a6e2b  Alle Insassen angeschnallt?
--  pos 6  = 3596780c  Fahrer/in scheinbar fahrtüchtig?
--  pos 7  = 9492c509  Alkoholtest durchgeführt?
--  pos 8  = d9003b0f  Alkoholtest Ergebnis
--  pos 9  = 4b6f5028  Drogentest durchgeführt?
--  pos 10 = 5a916b13  Drogentest Ergebnis
--  pos 11 = 18c47df3  Beleuchtung vollständig?
--  pos 12 = 38094132  Reifen in ordnungsgemässem Zustand?
--  pos 13 = 2b263889  Fahrzeug technisch einwandfrei?
--  pos 14 = de9eca0d  Mobiltelefon während der Fahrt?
--  pos 15 = f1c20efc  Geschwindigkeitsüberschreitung?
--  pos 16 = 3173ed5e  Gemessene Geschwindigkeit (km/h)
--  pos 17 = e267c00c  Zulässige Höchstgeschwindigkeit (km/h)
--  pos 18 = e0df290b  Ladung ordnungsgemäss gesichert?
--  pos 19 = a4c84b39  Warndreieck vorhanden?
--  pos 20 = a87791ac  Bemerkungen zur Kontrolle

-- Remove old sparse seed protocols so we get clean replacements
DELETE FROM protocols WHERE id IN (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002'
);

INSERT INTO protocols (
  id,
  officer_id,
  stop_date,
  stop_time,
  gps_lat,
  gps_lng,
  gps_address,
  license_plate,
  vehicle_make,
  vehicle_model,
  vehicle_year,
  vehicle_color,
  person_last_name,
  person_first_name,
  person_dob,
  person_id_number,
  person_nationality,
  license_categories,
  license_expiry,
  license_categories_detail,
  driven_category,
  category_check_passed,
  is_violation,
  stop_reason,
  findings,
  measures_taken,
  remarks,
  checklist_answers,
  status,
  email_sent,
  email_sent_at,
  pdf_generated,
  expires_at,
  created_at,
  updated_at
)
VALUES

-- ── Protocol 1: Laura Weber · VW Golf ZH 456 789 · 1h ago ──────────────────
(
  'cc100000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000001',
  (now() - interval '1 hour')::date,
  (now() - interval '1 hour')::time,
  47.37689,
  8.54169,
  'Bahnhofstrasse 12, 8001 Zürich',
  'ZH 456 789',
  'Volkswagen',
  'Golf',
  2020,
  'Silber',
  'Weber',
  'Laura',
  '1992-03-14',
  'X1234567',
  'CHE',
  ARRAY['B', 'A1'],
  '2032-03-14',
  '[
    {"code":"B",  "examDate":"22.08.2011","expiryDate":"","restrictions":""},
    {"code":"A1", "examDate":"14.05.2013","expiryDate":"","restrictions":""}
  ]'::jsonb,
  'B',
  true,
  false,
  'Routinekontrolle auf der Bahnhofstrasse',
  'Führerschein Kategorie B vorhanden (Prüfung am 22.08.2011). Fahrberechtigung für Kategorie B bestätigt. Alle Dokumente in Ordnung.',
  'Keine Massnahmen erforderlich.',
  'Fahrerin kooperativ und höflich.',
  '{
    "4b246c66-832a-4a77-8a14-df97d4acd231": {"answer": true},
    "fd450803-bc74-4ec9-9dc6-43e32925498b": {"answer": true},
    "240ebb8c-619d-435f-8ffd-ecbbb4656d5f": {"answer": true},
    "3edfb777-ac23-4dee-879f-cb9cf15b1a89": {"answer": true},
    "2f1a6e2b-21e5-40df-a767-756e4230861a": {"answer": true},
    "3596780c-5a99-45d4-bc0e-ee2c858009d3": {"answer": true},
    "9492c509-94f7-414f-a1ed-19afce9f43d3": {"answer": true},
    "d9003b0f-5815-4f76-b692-3a637592f8c7": {"answer": "0.00 mg/L – negativ"},
    "4b6f5028-2430-4826-a3ca-30f994f98dfe": {"answer": false},
    "18c47df3-b648-4810-95ff-dabcbeb914d4": {"answer": true},
    "38094132-cafc-4a10-b622-fd303bef849e": {"answer": true},
    "2b263889-8453-4126-ade0-d5806c54a1fe": {"answer": true},
    "de9eca0d-0779-426c-974c-e3372c4a612c": {"answer": false},
    "f1c20efc-ce32-4926-a8f7-223d67c10886": {"answer": false},
    "e0df290b-a0cb-4c51-b11c-474743e5c8b6": {"answer": true},
    "a4c84b39-2c14-4c0e-8a99-73601a21685e": {"answer": true},
    "a87791ac-45fd-4132-b46f-c387f61c23b1": {"answer": "Keine Beanstandungen."}
  }'::jsonb,
  'sent',
  true,
  now() - interval '50 minutes',
  true,
  now() - interval '1 hour' + interval '72 hours',
  now() - interval '1 hour',
  now() - interval '1 hour'
),

-- ── Protocol 2: Thomas Keller · Skoda Octavia ZH 112 233 · 12h ago ─────────
(
  'cc200000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000001',
  (now() - interval '12 hours')::date,
  (now() - interval '12 hours')::time,
  47.40066,
  8.57370,
  'Rosengartenstrasse 8, 8037 Zürich',
  'ZH 112 233',
  'Skoda',
  'Octavia',
  2018,
  'Dunkelblau',
  'Keller',
  'Thomas',
  '1985-11-02',
  'Y9876543',
  'CHE',
  ARRAY['B', 'BE', 'C1'],
  '2031-11-02',
  '[
    {"code":"B",  "examDate":"12.03.2004","expiryDate":"","restrictions":""},
    {"code":"BE", "examDate":"12.03.2004","expiryDate":"","restrictions":""},
    {"code":"C1", "examDate":"07.11.2008","expiryDate":"2031-11-02","restrictions":""}
  ]'::jsonb,
  'B',
  true,
  false,
  'Fahrzeugkontrolle wegen defekter Beleuchtung',
  'Führerschein Kategorie B vorhanden (Prüfung am 12.03.2004). Fahrberechtigung für Kategorie B bestätigt. Beleuchtung hinten links defekt: Rücklicht ausgefallen.',
  'Mängelprotokoll ausgestellt. Frist zur Behebung des Beleuchtungsmangels: 10 Tage. Nachweis der Reparatur an Polizeistützpunkt einzureichen.',
  'Fahrer hat Mangel anerkannt und Reparatur zugesagt.',
  '{
    "4b246c66-832a-4a77-8a14-df97d4acd231": {"answer": true},
    "fd450803-bc74-4ec9-9dc6-43e32925498b": {"answer": true},
    "240ebb8c-619d-435f-8ffd-ecbbb4656d5f": {"answer": true},
    "3edfb777-ac23-4dee-879f-cb9cf15b1a89": {"answer": true},
    "2f1a6e2b-21e5-40df-a767-756e4230861a": {"answer": true},
    "3596780c-5a99-45d4-bc0e-ee2c858009d3": {"answer": true},
    "9492c509-94f7-414f-a1ed-19afce9f43d3": {"answer": true},
    "d9003b0f-5815-4f76-b692-3a637592f8c7": {"answer": "0.00 mg/L – negativ"},
    "4b6f5028-2430-4826-a3ca-30f994f98dfe": {"answer": false},
    "18c47df3-b648-4810-95ff-dabcbeb914d4": {"answer": false, "note": "Rücklicht hinten links defekt"},
    "38094132-cafc-4a10-b622-fd303bef849e": {"answer": true},
    "2b263889-8453-4126-ade0-d5806c54a1fe": {"answer": false, "note": "Beleuchtungsmangel"},
    "de9eca0d-0779-426c-974c-e3372c4a612c": {"answer": false},
    "f1c20efc-ce32-4926-a8f7-223d67c10886": {"answer": false},
    "e0df290b-a0cb-4c51-b11c-474743e5c8b6": {"answer": true},
    "a4c84b39-2c14-4c0e-8a99-73601a21685e": {"answer": true},
    "a87791ac-45fd-4132-b46f-c387f61c23b1": {"answer": "Mängelprotokoll ausgestellt, Frist 10 Tage."}
  }'::jsonb,
  'completed',
  false,
  null,
  true,
  now() - interval '12 hours' + interval '72 hours',
  now() - interval '12 hours',
  now() - interval '12 hours'
),

-- ── Protocol 3: Sandro Ricci · Yamaha MT-07 ZH 998 877 · 36h ago · VIOLATION
(
  'cc300000-0000-0000-0000-000000000003',
  '00000000-0000-0000-0000-000000000001',
  (now() - interval '36 hours')::date,
  (now() - interval '36 hours')::time,
  47.35620,
  8.55090,
  'Seestrasse 45, 8002 Zürich',
  'ZH 998 877',
  'Yamaha',
  'MT-07',
  2022,
  'Schwarz/Grau',
  'Ricci',
  'Sandro',
  '2001-06-27',
  'Z7654321',
  'CHE',
  ARRAY['B'],
  '2041-06-27',
  '[
    {"code":"B", "examDate":"15.09.2020","expiryDate":"","restrictions":""}
  ]'::jsonb,
  'A',
  false,
  true,
  'Zweiradkontrolle – Kategorienverdacht',
  'FESTSTELLUNG: Person führt Fahrzeug der Kategorie A (Motorrad) OHNE entsprechende Fahrberechtigung. Nur Kategorie B vorhanden (Prüfung am 15.09.2020). Kategorie A fehlt. Führerausweis und Fahrzeugausweis sichergestellt. Fahrzeug kann nicht weitergefahren werden.',
  'Fahrzeug sichergestellt. Verzeigung wegen Fahrens ohne Fahrberechtigung (Art. 95 SVG). Führerausweis vorläufig entzogen. Abschleppung des Fahrzeugs angeordnet.',
  'Person war nervös, zeigte Führerschein ohne Kategorie A. Motorrad gehört dem Bruder.',
  '{
    "4b246c66-832a-4a77-8a14-df97d4acd231": {"answer": true, "note": "Nur Kategorie B – kein A"},
    "fd450803-bc74-4ec9-9dc6-43e32925498b": {"answer": true},
    "240ebb8c-619d-435f-8ffd-ecbbb4656d5f": {"answer": true},
    "3edfb777-ac23-4dee-879f-cb9cf15b1a89": {"answer": true},
    "2f1a6e2b-21e5-40df-a767-756e4230861a": {"answer": true},
    "3596780c-5a99-45d4-bc0e-ee2c858009d3": {"answer": true},
    "9492c509-94f7-414f-a1ed-19afce9f43d3": {"answer": true},
    "d9003b0f-5815-4f76-b692-3a637592f8c7": {"answer": "0.00 mg/L – negativ"},
    "4b6f5028-2430-4826-a3ca-30f994f98dfe": {"answer": false},
    "18c47df3-b648-4810-95ff-dabcbeb914d4": {"answer": true},
    "38094132-cafc-4a10-b622-fd303bef849e": {"answer": true},
    "2b263889-8453-4126-ade0-d5806c54a1fe": {"answer": true},
    "de9eca0d-0779-426c-974c-e3372c4a612c": {"answer": false},
    "f1c20efc-ce32-4926-a8f7-223d67c10886": {"answer": false},
    "e0df290b-a0cb-4c51-b11c-474743e5c8b6": {"answer": true},
    "a4c84b39-2c14-4c0e-8a99-73601a21685e": {"answer": true},
    "a87791ac-45fd-4132-b46f-c387f61c23b1": {"answer": "Fahrzeug sichergestellt. Verzeigung eingeleitet gemäss Art. 95 SVG."}
  }'::jsonb,
  'completed',
  false,
  null,
  true,
  now() - interval '36 hours' + interval '72 hours',
  now() - interval '36 hours',
  now() - interval '36 hours'
),

-- ── Protocol 4: Nina Baumann · Toyota Yaris ZH 334 455 · 65h ago (~7h left)
(
  'cc400000-0000-0000-0000-000000000004',
  '00000000-0000-0000-0000-000000000001',
  (now() - interval '65 hours')::date,
  (now() - interval '65 hours')::time,
  47.38420,
  8.52960,
  'Langstrasse 105, 8004 Zürich',
  'ZH 334 455',
  'Toyota',
  'Yaris',
  2016,
  'Rot',
  'Baumann',
  'Nina',
  '1978-01-09',
  'W1122334',
  'CHE',
  ARRAY['B', 'D1'],
  '2033-01-09',
  '[
    {"code":"B",  "examDate":"03.06.1997","expiryDate":"","restrictions":""},
    {"code":"D1", "examDate":"18.02.2005","expiryDate":"2033-01-09","restrictions":"95"}
  ]'::jsonb,
  'B',
  true,
  false,
  'Allgemeine Fahrzeugkontrolle – Abendkontrolle',
  'Führerschein Kategorie B vorhanden (Prüfung am 03.06.1997). Fahrberechtigung für Kategorie B bestätigt. Alkoholtest durchgeführt: negativ (0.00 mg/L). Alle Dokumente in Ordnung.',
  'Keine Massnahmen erforderlich. Fahrerin entlassen.',
  'Routinekontrolle im Rahmen der Abendkontrolle Langstrasse.',
  '{
    "4b246c66-832a-4a77-8a14-df97d4acd231": {"answer": true},
    "fd450803-bc74-4ec9-9dc6-43e32925498b": {"answer": true},
    "240ebb8c-619d-435f-8ffd-ecbbb4656d5f": {"answer": true},
    "3edfb777-ac23-4dee-879f-cb9cf15b1a89": {"answer": true},
    "2f1a6e2b-21e5-40df-a767-756e4230861a": {"answer": true},
    "3596780c-5a99-45d4-bc0e-ee2c858009d3": {"answer": true},
    "9492c509-94f7-414f-a1ed-19afce9f43d3": {"answer": true},
    "d9003b0f-5815-4f76-b692-3a637592f8c7": {"answer": "0.00 mg/L – negativ"},
    "4b6f5028-2430-4826-a3ca-30f994f98dfe": {"answer": true},
    "5a916b13-69f0-4532-bb0b-4086f9432071": {"answer": "negativ"},
    "18c47df3-b648-4810-95ff-dabcbeb914d4": {"answer": true},
    "38094132-cafc-4a10-b622-fd303bef849e": {"answer": true},
    "2b263889-8453-4126-ade0-d5806c54a1fe": {"answer": true},
    "de9eca0d-0779-426c-974c-e3372c4a612c": {"answer": false},
    "f1c20efc-ce32-4926-a8f7-223d67c10886": {"answer": false},
    "e0df290b-a0cb-4c51-b11c-474743e5c8b6": {"answer": true},
    "a4c84b39-2c14-4c0e-8a99-73601a21685e": {"answer": true},
    "a87791ac-45fd-4132-b46f-c387f61c23b1": {"answer": "Alkohol- und Drogentest negativ. Keine Beanstandungen."}
  }'::jsonb,
  'sent',
  true,
  now() - interval '64 hours',
  true,
  now() - interval '65 hours' + interval '72 hours',
  now() - interval '65 hours',
  now() - interval '65 hours'
)

ON CONFLICT (id) DO UPDATE SET
  person_last_name          = EXCLUDED.person_last_name,
  person_first_name         = EXCLUDED.person_first_name,
  person_dob                = EXCLUDED.person_dob,
  license_categories_detail = EXCLUDED.license_categories_detail,
  driven_category           = EXCLUDED.driven_category,
  category_check_passed     = EXCLUDED.category_check_passed,
  is_violation              = EXCLUDED.is_violation,
  findings                  = EXCLUDED.findings,
  measures_taken            = EXCLUDED.measures_taken,
  checklist_answers         = EXCLUDED.checklist_answers,
  status                    = EXCLUDED.status;
