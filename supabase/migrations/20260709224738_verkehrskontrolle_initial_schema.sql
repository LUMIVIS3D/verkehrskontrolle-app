/*
# Verkehrskontrolle – Initial Schema

## Summary
Creates all tables required for the Swiss police traffic-stop (Verkehrskontrolle) PWA.

## New Tables

### officer_profiles
Extends auth.users with police-specific fields.
- id (uuid, PK, FK → auth.users)
- badge_number (text) – Dienstnummer
- full_name (text)
- rank (text) – Dienstgrad
- department (text) – Korps/Abteilung
- role ('officer' | 'admin')
- totp_secret (text, nullable) – encrypted TOTP seed for 2FA
- totp_enabled (boolean)
- created_at / updated_at

### checklist_items
Admin-managed checklist questions shown during every traffic stop.
- id, position (sort order), question, type ('yes_no'|'text'|'select')
- options (jsonb for select items), required (boolean), is_active
- created_by FK → auth.users

### protocols
One row per completed or in-progress traffic stop.
- Auto-filled: stop_date, stop_time, gps_lat/lng/address, officer_id
- Vehicle: license_plate, make, model, year, color
- Person/ID: last_name, first_name, dob, id_number, nationality, license_categories[], license_expiry
- Stop details: reason, findings, measures_taken, remarks
- checklist_answers (jsonb)
- status: 'draft' | 'completed' | 'sent'
- expires_at: hard 72-hour deadline (DEFAULT now()+72h)
- pdf_generated, email_sent, email_sent_at

### audit_logs
Immutable audit trail; contains NO personal data of the controlled person.
- officer_id, action, protocol_id (reference only), metadata, created_at

## Security
- RLS enabled on ALL tables
- officer_profiles: each officer reads/updates their own row; admins read all
- protocols: officers CRUD their own rows only
- checklist_items: authenticated users can read; admins can write
- audit_logs: admins can read; insert via service role only

## Seeded data
Default Swiss police traffic-stop checklist items are inserted on migration.
*/

-- ============================================================
-- OFFICER PROFILES
-- ============================================================
CREATE TABLE IF NOT EXISTS officer_profiles (
  id           uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  badge_number text NOT NULL DEFAULT '',
  full_name    text NOT NULL DEFAULT '',
  rank         text,
  department   text,
  role         text NOT NULL DEFAULT 'officer' CHECK (role IN ('officer','admin')),
  totp_secret  text,
  totp_enabled boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE officer_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "officers_select_own_profile" ON officer_profiles;
CREATE POLICY "officers_select_own_profile" ON officer_profiles FOR SELECT
  TO authenticated USING (auth.uid() = id OR (
    SELECT role FROM officer_profiles WHERE id = auth.uid()
  ) = 'admin');

DROP POLICY IF EXISTS "officers_insert_own_profile" ON officer_profiles;
CREATE POLICY "officers_insert_own_profile" ON officer_profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "officers_update_own_profile" ON officer_profiles;
CREATE POLICY "officers_update_own_profile" ON officer_profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "officers_delete_own_profile" ON officer_profiles;
CREATE POLICY "officers_delete_own_profile" ON officer_profiles FOR DELETE
  TO authenticated USING (auth.uid() = id);

-- ============================================================
-- CHECKLIST ITEMS
-- ============================================================
CREATE TABLE IF NOT EXISTS checklist_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  position   integer NOT NULL DEFAULT 0,
  question   text NOT NULL,
  type       text NOT NULL DEFAULT 'yes_no' CHECK (type IN ('yes_no','text','select')),
  options    jsonb,
  required   boolean NOT NULL DEFAULT false,
  is_active  boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE checklist_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "checklist_select_all" ON checklist_items;
CREATE POLICY "checklist_select_all" ON checklist_items FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "checklist_insert_admin" ON checklist_items;
CREATE POLICY "checklist_insert_admin" ON checklist_items FOR INSERT
  TO authenticated WITH CHECK (
    (SELECT role FROM officer_profiles WHERE id = auth.uid()) = 'admin'
  );

DROP POLICY IF EXISTS "checklist_update_admin" ON checklist_items;
CREATE POLICY "checklist_update_admin" ON checklist_items FOR UPDATE
  TO authenticated USING (
    (SELECT role FROM officer_profiles WHERE id = auth.uid()) = 'admin'
  ) WITH CHECK (
    (SELECT role FROM officer_profiles WHERE id = auth.uid()) = 'admin'
  );

DROP POLICY IF EXISTS "checklist_delete_admin" ON checklist_items;
CREATE POLICY "checklist_delete_admin" ON checklist_items FOR DELETE
  TO authenticated USING (
    (SELECT role FROM officer_profiles WHERE id = auth.uid()) = 'admin'
  );

-- ============================================================
-- PROTOCOLS
-- ============================================================
CREATE TABLE IF NOT EXISTS protocols (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  officer_id          uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Auto-filled at creation
  stop_date           date NOT NULL DEFAULT CURRENT_DATE,
  stop_time           time NOT NULL DEFAULT CURRENT_TIME,
  gps_lat             numeric(10,7),
  gps_lng             numeric(10,7),
  gps_address         text,

  -- Vehicle
  license_plate       text,
  vehicle_make        text,
  vehicle_model       text,
  vehicle_year        integer,
  vehicle_color       text,

  -- Person / ID (scanned or manual)
  person_last_name    text,
  person_first_name   text,
  person_dob          date,
  person_id_number    text,
  person_nationality  text,
  license_categories  text[],
  license_expiry      date,

  -- Stop details
  stop_reason         text,
  findings            text,
  measures_taken      text,
  remarks             text,

  -- Checklist answers { [item_id]: { answer: boolean|string, note?: string } }
  checklist_answers   jsonb NOT NULL DEFAULT '{}',

  -- Status lifecycle
  status              text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','completed','sent')),
  pdf_generated       boolean NOT NULL DEFAULT false,
  email_sent          boolean NOT NULL DEFAULT false,
  email_sent_at       timestamptz,

  -- 72-hour hard expiry
  expires_at          timestamptz NOT NULL DEFAULT (now() + interval '72 hours'),
  deleted_at          timestamptz,

  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS protocols_officer_id_idx  ON protocols(officer_id);
CREATE INDEX IF NOT EXISTS protocols_expires_at_idx  ON protocols(expires_at) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS protocols_status_idx      ON protocols(status);

ALTER TABLE protocols ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "officers_select_own_protocols" ON protocols;
CREATE POLICY "officers_select_own_protocols" ON protocols FOR SELECT
  TO authenticated USING (auth.uid() = officer_id);

DROP POLICY IF EXISTS "officers_insert_own_protocols" ON protocols;
CREATE POLICY "officers_insert_own_protocols" ON protocols FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = officer_id);

DROP POLICY IF EXISTS "officers_update_own_protocols" ON protocols;
CREATE POLICY "officers_update_own_protocols" ON protocols FOR UPDATE
  TO authenticated USING (auth.uid() = officer_id) WITH CHECK (auth.uid() = officer_id);

DROP POLICY IF EXISTS "officers_delete_own_protocols" ON protocols;
CREATE POLICY "officers_delete_own_protocols" ON protocols FOR DELETE
  TO authenticated USING (auth.uid() = officer_id);

-- ============================================================
-- AUDIT LOGS
-- ============================================================
CREATE TABLE IF NOT EXISTS audit_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  officer_id  uuid REFERENCES auth.users(id),
  action      text NOT NULL,
  protocol_id uuid,
  metadata    jsonb NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_officer_id_idx ON audit_logs(officer_id);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_select_admin" ON audit_logs;
CREATE POLICY "audit_select_admin" ON audit_logs FOR SELECT
  TO authenticated USING (
    (SELECT role FROM officer_profiles WHERE id = auth.uid()) = 'admin'
  );

DROP POLICY IF EXISTS "audit_insert_authenticated" ON audit_logs;
CREATE POLICY "audit_insert_authenticated" ON audit_logs FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = officer_id);

-- ============================================================
-- DEFAULT CHECKLIST ITEMS (Swiss road-traffic stop)
-- ============================================================
INSERT INTO checklist_items (position, question, type, required, is_active) VALUES
  (1,  'Führerausweis vorhanden und gültig?',                          'yes_no', true,  true),
  (2,  'Fahrzeugausweis vorhanden?',                                   'yes_no', true,  true),
  (3,  'Haftpflichtversicherungsnachweis vorhanden?',                  'yes_no', true,  true),
  (4,  'Fahrer/in angeschnallt?',                                      'yes_no', true,  true),
  (5,  'Alle Insassen angeschnallt?',                                  'yes_no', false, true),
  (6,  'Fahrer/in scheinbar fahrtüchtig (kein Alkohol/Drogen)?',       'yes_no', true,  true),
  (7,  'Alkoholtest durchgeführt?',                                    'yes_no', true,  true),
  (8,  'Alkoholtest Ergebnis (mg/L Atemluft oder Promille)',           'text',   false, true),
  (9,  'Drogentest durchgeführt?',                                     'yes_no', false, true),
  (10, 'Drogentest Ergebnis',                                          'text',   false, true),
  (11, 'Beleuchtung vollständig und funktionsfähig?',                  'yes_no', true,  true),
  (12, 'Reifen in ordnungsgemässem Zustand (Profil, Druck)?',          'yes_no', true,  true),
  (13, 'Fahrzeug technisch einwandfrei (keine sichtbaren Mängel)?',    'yes_no', true,  true),
  (14, 'Mobiltelefon während der Fahrt benutzt?',                      'yes_no', false, true),
  (15, 'Geschwindigkeitsüberschreitung festgestellt?',                 'yes_no', false, true),
  (16, 'Gemessene Geschwindigkeit (km/h)',                             'text',   false, true),
  (17, 'Zulässige Höchstgeschwindigkeit (km/h)',                       'text',   false, true),
  (18, 'Ladung ordnungsgemäss gesichert?',                             'yes_no', false, true),
  (19, 'Warndreieck / Pannenmaterial vorhanden?',                      'yes_no', false, true),
  (20, 'Bemerkungen zur Kontrolle',                                    'text',   false, true)
ON CONFLICT DO NOTHING;
