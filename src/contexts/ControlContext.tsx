import React, { createContext, useContext, useState } from 'react';
import type { ScannedIdData, ScannedLicenseData, ScannedVehicleData, LicenseCategoryDetail } from '../lib/ocr';
import type { ChecklistAnswer } from '../lib/supabase';

// Auswahllisten für TUK-/Korps-Protokolle (vgl. Formular Kantonspolizei AR / ReVepo)
export const STREET_TYPES = ['Autobahn/-Strasse', 'Hauptstrasse', 'Nebenstrasse', 'SVKZ'] as const;
export const VEHICLE_CLASSES = [
  'Personenwagen',
  'Fahrzeugkombination (N+O/M+O)',
  'Lieferwagen (N1)',
  'Lastwagen bis 12t (N2)',
  'Lastwagen über 12t (N3)',
  'Gesellschaftswagen (>9 Sitze bis 5t) (M2)',
  'Gesellschaftswagen (>9 Sitze über 5t) (M3)',
  'Sattelmotorfahrzeug',
  'Motorrad',
  'Anhänger',
] as const;
export const TRANSPORT_TYPES = ['Gütertransport', 'Personentransport', 'Tiertransport'] as const;

export interface ControlDraft {
  // Auto-filled
  stop_date: string;
  stop_time: string;
  gps_lat: number | null;
  gps_lng: number | null;
  gps_address: string | null;

  // Kontrolle (erweitert)
  control_location: string;   // Kontrollort
  time_begin: string;         // Beginn (HH:MM)
  time_end: string;           // Ende (HH:MM)
  street_type: string;        // Art der Strasse
  transport_type: string;     // Art des Transports

  // Vehicle
  license_plate: string;
  vehicle_make: string;
  vehicle_model: string;
  vehicle_year: string;
  vehicle_color: string;
  vehicle_class: string;         // Fahrzeugklasse (N1, N2, M2, …)
  registration_country: string;  // Zulassungsland

  // Halterangaben (aus Fahrzeugausweis)
  holder_name: string;
  holder_address: string;
  holder_zip_city: string;
  holder_country: string;

  // Anhänger
  trailer_plate: string;
  trailer_country: string;

  // Person (from ID scan or manual)
  person_last_name: string;
  person_first_name: string;
  person_dob: string;
  person_id_number: string;
  person_nationality: string;
  license_categories: string;   // comma-separated codes for backwards compat
  license_expiry: string;

  // Driver's license categories with exam dates (field 10)
  license_categories_detail: LicenseCategoryDetail[];

  // Category verification
  driven_category: string;        // category the person was driving
  category_check_passed: boolean | null;
  category_check_note: string;    // auto-generated protocol finding
  is_violation: boolean;

  // Stop details
  stop_reason: string;
  findings: string;
  measures_taken: string;
  remarks: string;

  // Checklist
  checklist_answers: Record<string, ChecklistAnswer>;
}

interface ControlContextValue {
  draft: ControlDraft;
  updateDraft: (partial: Partial<ControlDraft>) => void;
  applyScannedLicense: (data: ScannedLicenseData) => void;
  applyScannedId: (data: ScannedIdData) => void;
  applyScannedVehicle: (data: ScannedVehicleData) => void;
  /** Call after officer selects driven_category to run the comparison */
  runCategoryCheck: (drivenCategory: string) => void;
  resetDraft: () => void;
  currentProtocolId: string | null;
  setCurrentProtocolId: (id: string | null) => void;
}

function freshDraft(): ControlDraft {
  const t = new Date();
  return {
    stop_date: t.toISOString().slice(0, 10),
    stop_time: t.toTimeString().slice(0, 5),
    gps_lat: null,
    gps_lng: null,
    gps_address: null,
    control_location: '',
    time_begin: t.toTimeString().slice(0, 5),
    time_end: '',
    street_type: '',
    transport_type: '',
    license_plate: '',
    vehicle_make: '',
    vehicle_model: '',
    vehicle_year: '',
    vehicle_color: '',
    vehicle_class: '',
    registration_country: 'CH',
    holder_name: '',
    holder_address: '',
    holder_zip_city: '',
    holder_country: 'CH',
    trailer_plate: '',
    trailer_country: '',
    person_last_name: '',
    person_first_name: '',
    person_dob: '',
    person_id_number: '',
    person_nationality: '',
    license_categories: '',
    license_expiry: '',
    license_categories_detail: [],
    driven_category: '',
    category_check_passed: null,
    category_check_note: '',
    is_violation: false,
    stop_reason: '',
    findings: '',
    measures_taken: '',
    remarks: '',
    checklist_answers: {},
  };
}

const ControlContext = createContext<ControlContextValue | null>(null);

export function ControlProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState<ControlDraft>(freshDraft);
  const [currentProtocolId, setCurrentProtocolId] = useState<string | null>(null);

  const updateDraft = (partial: Partial<ControlDraft>) => {
    setDraft(prev => ({ ...prev, ...partial }));
  };

  /** Apply data from the driver's license scan (Führerausweis) */
  const applyScannedLicense = (data: ScannedLicenseData) => {
    setDraft(prev => ({
      ...prev,
      // DOB from field 3 (not the category exam dates)
      person_dob: data.date_of_birth ?? prev.person_dob,
      // Names if present on front side
      person_last_name:  data.last_name  ?? prev.person_last_name,
      person_first_name: data.first_name ?? prev.person_first_name,
      // License expiry (field 4b)
      license_expiry: data.expiry_date ?? prev.license_expiry,
      // Categories with exam dates (field 10)
      license_categories_detail: data.categories.length > 0 ? data.categories : prev.license_categories_detail,
      // Keep flat list for backwards compat
      license_categories: data.categories.length > 0
        ? data.categories.map(c => c.code).join(', ')
        : prev.license_categories,
    }));
  };

  /** Apply data from the vehicle registration scan (Fahrzeugausweis) */
  const applyScannedVehicle = (data: ScannedVehicleData) => {
    setDraft(prev => ({
      ...prev,
      license_plate:        data.license_plate        ?? prev.license_plate,
      vehicle_make:         data.vehicle_make         ?? prev.vehicle_make,
      vehicle_model:        data.vehicle_model        ?? prev.vehicle_model,
      vehicle_class:        data.vehicle_class        ?? prev.vehicle_class,
      registration_country: data.registration_country ?? prev.registration_country,
      holder_name:          data.holder_name          ?? prev.holder_name,
      holder_address:       data.holder_address       ?? prev.holder_address,
      holder_zip_city:      data.holder_zip_city      ?? prev.holder_zip_city,
    }));
  };

  /** Apply data from the ID card / passport scan (Personalausweis) */
  const applyScannedId = (data: ScannedIdData) => {
    setDraft(prev => ({
      ...prev,
      person_last_name:  data.last_name   ?? prev.person_last_name,
      person_first_name: data.first_name  ?? prev.person_first_name,
      person_dob:        data.date_of_birth ?? prev.person_dob,
      person_id_number:  data.id_number   ?? prev.person_id_number,
      person_nationality: data.nationality ?? prev.person_nationality,
    }));
  };

  /**
   * Compare the driven category against the scanned license categories.
   * Writes the result and auto-generated protocol note into the draft.
   */
  const runCategoryCheck = (drivenCategory: string) => {
    setDraft(prev => {
      const cats = prev.license_categories_detail;
      const match = cats.find(c => c.code.toUpperCase() === drivenCategory.toUpperCase());
      const passed = !!match;

      let note: string;
      if (passed) {
        const examStr = match?.examDate
          ? ` (Prüfung am ${formatIsoDate(match.examDate)})`
          : '';
        note = `Fahrberechtigung für Kategorie ${drivenCategory} vorhanden${examStr}.`;
      } else {
        const catList = cats.map(c => c.code).join(', ') || 'keine';
        note = `FESTSTELLUNG: Person führt Fahrzeug der Kategorie ${drivenCategory} OHNE entsprechende Fahrberechtigung. Vorhandene Kategorien: ${catList}`;
      }

      // Prepend the auto-note to findings
      const existingFindings = prev.findings.trim();
      const newFindings = existingFindings ? `${note}\n\n${existingFindings}` : note;

      return {
        ...prev,
        driven_category:       drivenCategory,
        category_check_passed: passed,
        category_check_note:   note,
        is_violation:          !passed,
        findings:              newFindings,
        // If mismatch, mark as violation in measures
        measures_taken: !passed && !prev.measures_taken
          ? `Widerhandlung: Fahren ohne entsprechende Fahrberechtigung (Kategorie ${drivenCategory}). Massnahmen ausstehend.`
          : prev.measures_taken,
      };
    });
  };

  const resetDraft = () => {
    setDraft(freshDraft());
    setCurrentProtocolId(null);
  };

  return (
    <ControlContext.Provider value={{
      draft, updateDraft,
      applyScannedLicense, applyScannedId, applyScannedVehicle,
      runCategoryCheck,
      resetDraft,
      currentProtocolId, setCurrentProtocolId,
    }}>
      {children}
    </ControlContext.Provider>
  );
}

export function useControl() {
  const ctx = useContext(ControlContext);
  if (!ctx) throw new Error('useControl must be used within ControlProvider');
  return ctx;
}

function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
