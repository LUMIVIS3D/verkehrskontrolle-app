/*
# PDF-Protokollvorlagen (Kernfunktion 1)

## Neu
### pdf_templates
Vom Admin hochgeladene, ausfüllbare PDF-Vorlagen für das Kontroll-Protokoll.
- name           – Anzeigename
- storage_path   – Pfad im Storage-Bucket `pdf-templates`
- field_mappings – jsonb { "<PDF-Formularfeld>": "<App-Feld-Key>" }
- is_active      – genau EINE Vorlage kann aktiv sein (partieller Unique-Index);
                   die aktive Vorlage wird beim PDF-Export befüllt, sonst
                   fällt die App auf das generierte Standard-Layout zurück

### Storage-Bucket `pdf-templates` (privat)
- Lesen:  alle angemeldeten Beamten (zum Befüllen beim Export)
- Schreiben/Löschen: nur Admins

## Security
RLS aktiv; Schreibzugriff über public.is_admin() (Migration 20260710120000).
*/

CREATE TABLE IF NOT EXISTS pdf_templates (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text NOT NULL,
  storage_path   text NOT NULL,
  field_mappings jsonb NOT NULL DEFAULT '{}',
  is_active      boolean NOT NULL DEFAULT false,
  uploaded_by    uuid REFERENCES auth.users(id),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- Höchstens eine aktive Vorlage
CREATE UNIQUE INDEX IF NOT EXISTS pdf_templates_single_active
  ON pdf_templates ((true)) WHERE is_active;

ALTER TABLE pdf_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "templates_select_authenticated" ON pdf_templates;
CREATE POLICY "templates_select_authenticated" ON pdf_templates FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "templates_insert_admin" ON pdf_templates;
CREATE POLICY "templates_insert_admin" ON pdf_templates FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "templates_update_admin" ON pdf_templates;
CREATE POLICY "templates_update_admin" ON pdf_templates FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "templates_delete_admin" ON pdf_templates;
CREATE POLICY "templates_delete_admin" ON pdf_templates FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- Storage-Bucket (privat) + Policies
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('pdf-templates', 'pdf-templates', false)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  DROP POLICY IF EXISTS "pdf_templates_storage_read" ON storage.objects;
  CREATE POLICY "pdf_templates_storage_read" ON storage.objects FOR SELECT
    TO authenticated USING (bucket_id = 'pdf-templates');

  DROP POLICY IF EXISTS "pdf_templates_storage_insert" ON storage.objects;
  CREATE POLICY "pdf_templates_storage_insert" ON storage.objects FOR INSERT
    TO authenticated WITH CHECK (bucket_id = 'pdf-templates' AND public.is_admin());

  DROP POLICY IF EXISTS "pdf_templates_storage_update" ON storage.objects;
  CREATE POLICY "pdf_templates_storage_update" ON storage.objects FOR UPDATE
    TO authenticated USING (bucket_id = 'pdf-templates' AND public.is_admin());

  DROP POLICY IF EXISTS "pdf_templates_storage_delete" ON storage.objects;
  CREATE POLICY "pdf_templates_storage_delete" ON storage.objects FOR DELETE
    TO authenticated USING (bucket_id = 'pdf-templates' AND public.is_admin());
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Storage-Policies konnten nicht angelegt werden: %', SQLERRM;
END $$;
