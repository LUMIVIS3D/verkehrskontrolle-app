-- ============================================================
-- Demo / Test Accounts & Seeded Protocols
-- ============================================================
-- Officer UUID : 00000000-0000-0000-0000-000000000001
-- Admin  UUID  : 00000000-0000-0000-0000-000000000002
-- Passwords are bcrypt-hashed (requires pgcrypto extension)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── 1. Demo officer (test@polizei-demo.ch) ──────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-000000000001') THEN
    INSERT INTO auth.users (
      id,
      instance_id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      is_super_admin,
      created_at,
      updated_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      is_sso_user
    ) VALUES (
      '00000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'test@polizei-demo.ch',
      crypt('Demo2026!Polizei', gen_salt('bf')),
      now(),                          -- email already confirmed
      '{"provider":"email","providers":["email"]}',
      '{}',
      false,
      now(),
      now(),
      '', '', '', '', false
    );
  END IF;
END $$;

-- ── 2. Demo admin (admin@polizei-demo.ch) ───────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-000000000002') THEN
    INSERT INTO auth.users (
      id,
      instance_id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      is_super_admin,
      created_at,
      updated_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      is_sso_user
    ) VALUES (
      '00000000-0000-0000-0000-000000000002',
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'admin@polizei-demo.ch',
      crypt('Admin2026!Polizei', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}',
      '{}',
      false,
      now(),
      now(),
      '', '', '', '', false
    );
  END IF;
END $$;

-- ── 3. Officer profiles ─────────────────────────────────────
INSERT INTO officer_profiles (id, badge_number, full_name, rank, department, role, totp_enabled)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'ZH-1234', 'Max Muster',       'Feldweibel',    'Verkehrspolizei Zürich', 'officer', false),
  ('00000000-0000-0000-0000-000000000002', 'ZH-0001', 'Admin Tester',     'Hauptmann',     'IT & Administration',    'admin',   false)
ON CONFLICT (id) DO NOTHING;

-- ── 4. Seed example protocols for the demo officer ──────────
-- Protocol A : created 1 hour ago  → expires in 71 hours  (fresh, urgent = no)
-- Protocol B : created 60 hours ago → expires in 12 hours  (urgent countdown)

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
  -- ── Protocol A (1 hour ago, sent) ───────────────────────
  (
    'aaaaaaaa-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    (now() - interval '1 hour')::date,
    (now() - interval '1 hour')::time,
    47.37689,
    8.54169,
    'Bahnhofstrasse 1, 8001 Zürich',
    'ZH 123456',
    'BMW',
    '320i',
    2021,
    'Schwarz',
    'Müller',
    'Hans',
    '1985-06-15',
    'A1234567',
    'CHE',
    ARRAY['B', 'A'],
    '2030-06-15',
    'Routinekontrolle – Geschwindigkeitsüberschreitung',
    'Fahrer war 18 km/h zu schnell (73 in 50er-Zone). Führerausweis und Fahrzeugausweis in Ordnung.',
    'Verzeigung wegen Geschwindigkeitsüberschreitung. Fahrtenbuch ausgestellt.',
    'Fahrer kooperativ.',
    '{"dummy": {"answer": true}}',
    'sent',
    true,
    now() - interval '55 minutes',
    true,
    now() - interval '1 hour' + interval '72 hours',
    now() - interval '1 hour',
    now() - interval '1 hour'
  ),
  -- ── Protocol B (60 hours ago, completed, expires soon) ──
  (
    'bbbbbbbb-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    (now() - interval '60 hours')::date,
    (now() - interval '60 hours')::time,
    47.40066,
    8.57370,
    'Rosengartenstrasse 1, 8037 Zürich',
    'ZH 654321',
    'Volkswagen',
    'Golf',
    2019,
    'Weiss',
    'Schmid',
    'Anna',
    '1992-03-22',
    'B7654321',
    'CHE',
    ARRAY['B'],
    '2028-03-22',
    'Fahrzeugkontrolle – defekte Beleuchtung',
    'Linkes Rücklicht defekt. Führerausweis gültig, Fahrzeugausweis vorhanden.',
    'Mängelprotokoll ausgestellt. Frist zur Behebung: 10 Tage.',
    'Fahrerin hat Mangel anerkannt.',
    '{"dummy": {"answer": false}}',
    'completed',
    false,
    null,
    false,
    now() - interval '60 hours' + interval '72 hours',
    now() - interval '60 hours',
    now() - interval '60 hours'
  )
ON CONFLICT (id) DO NOTHING;
