/*
# Automatische 72h-Löschung per pg_cron

## Problem
Die Edge Function `delete-expired-protocols` existiert, aber nichts ruft sie
automatisch auf — abgelaufene Protokolle bleiben liegen.

## Lösung
1. `public.delete_expired_protocols()` als SQL-Funktion: nullt ALLE
   Personendaten (inkl. `license_categories_detail`, `driven_category`)
   abgelaufener Protokolle, setzt `deleted_at` und schreibt pro Protokoll
   einen Audit-Log-Eintrag (ohne Personendaten).
2. pg_cron-Job, der die Funktion alle 15 Minuten ausführt.
   Falls pg_cron auf der Instanz nicht verfügbar ist, schlägt die Migration
   nicht fehl (DO-Block mit Exception-Handler) — die Funktion kann dann
   weiterhin manuell oder über die Edge Function aufgerufen werden.
*/

-- ============================================================
-- Lösch-Funktion (eine Quelle der Wahrheit)
-- ============================================================
CREATE OR REPLACE FUNCTION public.delete_expired_protocols()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  affected integer;
BEGIN
  WITH expired AS (
    UPDATE protocols
    SET deleted_at              = now(),
        person_last_name        = NULL,
        person_first_name       = NULL,
        person_dob              = NULL,
        person_id_number        = NULL,
        person_nationality      = NULL,
        license_categories      = NULL,
        license_expiry          = NULL,
        license_categories_detail = NULL,
        driven_category         = NULL,
        license_plate           = NULL,
        vehicle_make            = NULL,
        vehicle_model           = NULL,
        vehicle_year            = NULL,
        vehicle_color           = NULL,
        gps_lat                 = NULL,
        gps_lng                 = NULL,
        gps_address             = NULL,
        stop_reason             = NULL,
        findings                = NULL,
        measures_taken          = NULL,
        remarks                 = NULL,
        checklist_answers       = '{}'::jsonb
    WHERE expires_at < now() AND deleted_at IS NULL
    RETURNING id, officer_id
  ),
  logged AS (
    INSERT INTO audit_logs (officer_id, action, protocol_id, metadata)
    SELECT officer_id,
           'protocol_auto_deleted',
           id,
           jsonb_build_object('reason', '72h_ttl_expired', 'deleted_at', now())
    FROM expired
    RETURNING 1
  )
  SELECT count(*) INTO affected FROM logged;

  RETURN affected;
END;
$$;

-- Nur das System (Cron/Service-Role) darf löschen — kein Client-Aufruf
REVOKE ALL ON FUNCTION public.delete_expired_protocols() FROM public;
REVOKE ALL ON FUNCTION public.delete_expired_protocols() FROM authenticated;

-- ============================================================
-- pg_cron: alle 15 Minuten ausführen
-- ============================================================
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron konnte nicht aktiviert werden: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'delete-expired-protocols') THEN
      PERFORM cron.unschedule('delete-expired-protocols');
    END IF;
    PERFORM cron.schedule(
      'delete-expired-protocols',
      '*/15 * * * *',
      'SELECT public.delete_expired_protocols()'
    );
    RAISE NOTICE 'Cron-Job delete-expired-protocols eingerichtet (alle 15 Minuten)';
  ELSE
    RAISE NOTICE 'pg_cron nicht verfügbar – Löschung muss über die Edge Function getriggert werden';
  END IF;
END $$;
