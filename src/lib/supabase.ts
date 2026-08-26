import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createLocalClient } from './local-backend';
import type { LicenseCategoryDetail } from './ocr';

export type { LicenseCategoryDetail };

/**
 * Lokaler Modus (Standard): Alle Daten bleiben auf dem Gerät (localStorage),
 * kein Supabase-Server nötig. Für den Cloud-Betrieb VITE_LOCAL_MODE=false
 * setzen — dann wird der echte Supabase-Client verwendet.
 */
export const IS_LOCAL_MODE = (import.meta.env.VITE_LOCAL_MODE as string | undefined) !== 'false';

function createCloudClient(): SupabaseClient {
  const supabaseUrl  = import.meta.env.VITE_SUPABASE_URL  as string;
  const supabaseAnon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  return createClient(supabaseUrl, supabaseAnon, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export const supabase = (IS_LOCAL_MODE
  ? createLocalClient()
  : createCloudClient()) as SupabaseClient;

export type OfficerRole = 'officer' | 'admin';

export interface OfficerProfile {
  id: string;
  badge_number: string;
  full_name: string;
  rank: string | null;
  department: string | null;
  role: OfficerRole;
  totp_secret: string | null;
  totp_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChecklistItem {
  id: string;
  position: number;
  question: string;
  type: 'yes_no' | 'text' | 'select';
  options: string[] | null;
  required: boolean;
  is_active: boolean;
}

export interface Protocol {
  id: string;
  officer_id: string;
  stop_date: string;
  stop_time: string;
  gps_lat: number | null;
  gps_lng: number | null;
  gps_address: string | null;
  license_plate: string | null;
  vehicle_make: string | null;
  vehicle_model: string | null;
  vehicle_year: number | null;
  vehicle_color: string | null;
  person_last_name: string | null;
  person_first_name: string | null;
  person_dob: string | null;
  person_id_number: string | null;
  person_nationality: string | null;
  license_categories: string[] | null;
  license_expiry: string | null;
  // Category verification (new)
  license_categories_detail: LicenseCategoryDetail[] | null;
  driven_category: string | null;
  category_check_passed: boolean | null;
  is_violation: boolean;
  // Erweiterte Kontrolldaten (TUK-/Korps-Protokolle)
  control_location: string | null;   // Kontrollort
  time_begin: string | null;         // Beginn (HH:MM)
  time_end: string | null;           // Ende (HH:MM)
  street_type: string | null;        // Autobahn/-Strasse | Hauptstrasse | Nebenstrasse | SVKZ
  vehicle_class: string | null;      // N1, N2, N3, M2, M3, …
  registration_country: string | null;
  holder_name: string | null;
  holder_address: string | null;
  holder_zip_city: string | null;
  holder_country: string | null;
  trailer_plate: string | null;
  trailer_country: string | null;
  transport_type: string | null;     // Gütertransport | Personentransport | Tiertransport
  stop_reason: string | null;
  findings: string | null;
  measures_taken: string | null;
  remarks: string | null;
  checklist_answers: Record<string, ChecklistAnswer>;
  status: 'draft' | 'completed' | 'sent';
  pdf_generated: boolean;
  email_sent: boolean;
  email_sent_at: string | null;
  expires_at: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChecklistAnswer {
  answer: boolean | string;
  note?: string;
}

export interface AuditLog {
  id: string;
  officer_id: string;
  action: string;
  protocol_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}
