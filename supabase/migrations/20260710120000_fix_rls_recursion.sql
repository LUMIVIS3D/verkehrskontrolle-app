/*
# Fix: Infinite Recursion in RLS-Policies

## Problem
Mehrere Policies fragen `officer_profiles` in ihrer USING/WITH CHECK-Bedingung ab,
um die Admin-Rolle zu prüfen. Auf `officer_profiles` selbst löst das eine
"infinite recursion detected in policy"-Fehlermeldung (42P17) aus — dadurch
schlägt JEDER Profil-Abruf fehl (Symptom: Dashboard zeigt "Guten Tag, Beamter"
ohne Namen/Dienstnummer).

## Lösung
`public.is_admin()` als SECURITY DEFINER-Funktion: Sie liest officer_profiles
unter Umgehung von RLS (nur für die Rollen-Prüfung) und wird von allen
betroffenen Policies verwendet.
*/

-- ============================================================
-- Helper: is_admin() ohne RLS-Rekursion
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM officer_profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ============================================================
-- officer_profiles: rekursive SELECT-Policy ersetzen
-- ============================================================
DROP POLICY IF EXISTS "officers_select_own_profile" ON officer_profiles;
CREATE POLICY "officers_select_own_profile" ON officer_profiles FOR SELECT
  TO authenticated USING (auth.uid() = id OR public.is_admin());

-- Admins dürfen Rollen anderer Beamter ändern (für die Admin-Seite)
DROP POLICY IF EXISTS "admins_update_profiles" ON officer_profiles;
CREATE POLICY "admins_update_profiles" ON officer_profiles FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================
-- checklist_items: Admin-Policies auf is_admin() umstellen
-- ============================================================
DROP POLICY IF EXISTS "checklist_insert_admin" ON checklist_items;
CREATE POLICY "checklist_insert_admin" ON checklist_items FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "checklist_update_admin" ON checklist_items;
CREATE POLICY "checklist_update_admin" ON checklist_items FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "checklist_delete_admin" ON checklist_items;
CREATE POLICY "checklist_delete_admin" ON checklist_items FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- audit_logs: Admin-SELECT auf is_admin() umstellen
-- ============================================================
DROP POLICY IF EXISTS "audit_select_admin" ON audit_logs;
CREATE POLICY "audit_select_admin" ON audit_logs FOR SELECT
  TO authenticated USING (public.is_admin());
