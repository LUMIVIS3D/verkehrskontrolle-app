import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, X, ClipboardList, Car, Send,
  CreditCard, Scan, ShieldCheck, Loader2, AlertCircle,
  CheckCircle2, MapPin, FileText, KeyRound, Lock,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useControl, STREET_TYPES, VEHICLE_CLASSES, TRANSPORT_TYPES } from '../contexts/ControlContext';
import { supabase, type ChecklistItem, type Protocol, type OfficerProfile } from '../lib/supabase';
import Scanner from '../components/Scanner';
import CategoryCheckStep from './CategoryCheckStep';
import EmailPreviewModal from '../components/EmailPreviewModal';
import { isDemoAccount, hasUnrestrictedAccess } from '../lib/demo';
import { fetchOrgSettings, isDemoMode } from '../lib/org-settings';
import { LICENSE_PRICING } from '../lib/license';
import type { ScannedLicenseData, ScannedIdData, ScannedVehicleData } from '../lib/ocr';

// ─── Step definitions ─────────────────────────────────────────────────────────
const STEPS = [
  { key: 'license',    icon: CreditCard,    label: 'Führerschein'    },
  { key: 'categories', icon: ShieldCheck,   label: 'Kategorien'      },
  { key: 'id',         icon: Scan,          label: 'Ausweis'         },
  { key: 'vehicle',    icon: FileText,      label: 'Fahrzeugausweis' },
  { key: 'checklist',  icon: ClipboardList, label: 'Checkliste'      },
  { key: 'form',       icon: Car,           label: 'Daten'           },
  { key: 'review',     icon: Send,          label: 'Abschliessen'    },
] as const;

const CATEGORY_STEP = 1; // index of 'categories' step

export default function NewControlPage() {
  const { profile, user } = useAuth();
  const { draft, updateDraft, applyScannedLicense, applyScannedId, applyScannedVehicle, resetDraft, setCurrentProtocolId } = useControl();
  const navigate = useNavigate();

  const [step, setStep]               = useState(0);
  const [scannerMode, setScannerMode] = useState<'license' | 'id' | 'vehicle' | null>(null);
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);
  const [submitting, setSubmitting]   = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [previewProtocol, setPreviewProtocol] = useState<Protocol | null>(null);
  const [previewOfficer,  setPreviewOfficer]  = useState<OfficerProfile | null>(null);
  const [licenseChecked, setLicenseChecked] = useState(false);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (hasUnrestrictedAccess(user?.email)) {
      setLocked(false);
      setLicenseChecked(true);
      return;
    }
    fetchOrgSettings().then(org => {
      setLocked(isDemoMode(org));
      setLicenseChecked(true);
    });
  }, [user?.email]);

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(pos => {
      updateDraft({ gps_lat: pos.coords.latitude, gps_lng: pos.coords.longitude });
    });
  }, []);

  useEffect(() => {
    supabase.from('checklist_items').select('*').eq('is_active', true).order('position').then(({ data }) => {
      setChecklistItems((data ?? []) as ChecklistItem[]);
    });
  }, []);

  const next = () => setStep(s => Math.min(s + 1, STEPS.length - 1));
  const prev = () => setStep(s => Math.max(s - 1, 0));

  const handleLicenseScan = (data: ScannedLicenseData) => {
    applyScannedLicense(data);
    setScannerMode(null);
  };
  const handleIdScan = (data: ScannedIdData) => {
    applyScannedId(data);
    setScannerMode(null);
  };
  const handleVehicleScan = (data: ScannedVehicleData) => {
    applyScannedVehicle(data);
    setScannerMode(null);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const cats = draft.license_categories_detail;
      const payload = {
        officer_id:                  profile!.id,
        stop_date:                   draft.stop_date,
        stop_time:                   draft.stop_time + ':00',
        gps_lat:                     draft.gps_lat,
        gps_lng:                     draft.gps_lng,
        gps_address:                 draft.gps_address,
        license_plate:               draft.license_plate || null,
        vehicle_make:                draft.vehicle_make  || null,
        vehicle_model:               draft.vehicle_model || null,
        vehicle_year:                draft.vehicle_year ? parseInt(draft.vehicle_year) : null,
        vehicle_color:               draft.vehicle_color || null,
        vehicle_class:               draft.vehicle_class || null,
        registration_country:        draft.registration_country || null,
        control_location:            draft.control_location || null,
        time_begin:                  draft.time_begin || null,
        time_end:                    draft.time_end || null,
        street_type:                 draft.street_type || null,
        transport_type:              draft.transport_type || null,
        holder_name:                 draft.holder_name || null,
        holder_address:              draft.holder_address || null,
        holder_zip_city:             draft.holder_zip_city || null,
        holder_country:              draft.holder_country || null,
        trailer_plate:               draft.trailer_plate || null,
        trailer_country:             draft.trailer_country || null,
        person_last_name:            draft.person_last_name  || null,
        person_first_name:           draft.person_first_name || null,
        person_dob:                  draft.person_dob    || null,
        person_id_number:            draft.person_id_number  || null,
        person_nationality:          draft.person_nationality || null,
        license_categories:          cats.length ? cats.map(c => c.code) : (draft.license_categories ? draft.license_categories.split(',').map(s => s.trim()).filter(Boolean) : null),
        license_expiry:              draft.license_expiry || null,
        license_categories_detail:   cats.length ? cats : null,
        driven_category:             draft.driven_category || null,
        category_check_passed:       draft.category_check_passed,
        is_violation:                draft.is_violation,
        stop_reason:                 draft.stop_reason   || null,
        findings:                    draft.findings      || null,
        measures_taken:              draft.measures_taken || null,
        remarks:                     draft.remarks       || null,
        checklist_answers:           draft.checklist_answers,
        status:                      'completed',
      };

      const { data, error } = await supabase.from('protocols').insert(payload).select().maybeSingle();
      if (error) throw new Error(error.message);

      await supabase.from('audit_logs').insert({
        officer_id: profile!.id, action: 'protocol_created',
        protocol_id: data.id,
        metadata: { stop_date: draft.stop_date, license_plate: draft.license_plate, is_violation: draft.is_violation },
      });

      setCurrentProtocolId(data.id);

      if (isDemoAccount(user?.email ?? null)) {
        await supabase.from('protocols').update({ status: 'sent', email_sent: true, email_sent_at: new Date().toISOString() }).eq('id', data.id);
        setPreviewProtocol(data as Protocol);
        setPreviewOfficer(profile as OfficerProfile);
        setSubmitting(false);
        return;
      }

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-protocol`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ protocolId: data.id }),
      });
      if (res.ok) {
        await supabase.from('protocols').update({ status: 'sent', email_sent: true, email_sent_at: new Date().toISOString() }).eq('id', data.id);
      }

      navigate('/protokolle', { state: { newId: data.id } });
    } catch (e: unknown) {
      setSubmitError(e instanceof Error ? e.message : 'Unbekannter Fehler');
    } finally {
      setSubmitting(false);
    }
  };

  const currentStep = STEPS[step];
  const isCategoryStep = step === CATEGORY_STEP;
  const isReviewStep   = step === STEPS.length - 1;

  if (!licenseChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <Loader2 className="w-8 h-8 text-police-600 animate-spin" />
      </div>
    );
  }

  if (locked) {
    return <LicenseRequiredScreen onBack={() => navigate('/dashboard')} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col">
      {/* Scanner overlays */}
      {scannerMode === 'license' && (
        <Scanner mode="license" onScanned={handleLicenseScan} onClose={() => setScannerMode(null)} />
      )}
      {scannerMode === 'id' && (
        <Scanner mode="id" onScanned={handleIdScan} onClose={() => setScannerMode(null)} />
      )}
      {scannerMode === 'vehicle' && (
        <Scanner mode="vehicle" onScanned={handleVehicleScan} onClose={() => setScannerMode(null)} />
      )}

      {/* Demo email preview */}
      {previewProtocol && previewOfficer && (
        <EmailPreviewModal
          protocol={previewProtocol}
          officer={previewOfficer}
          checklistItems={checklistItems}
          recipientEmail={user?.email ?? 'test@polizei-demo.ch'}
          onClose={() => {
            setPreviewProtocol(null);
            navigate('/protokolle', { state: { newId: previewProtocol.id } });
          }}
        />
      )}

      {/* Header */}
      <div className="bg-police-800 dark:bg-slate-950 px-4 pt-4 pb-5 text-white shrink-0">
        <div className="flex items-center justify-between mb-4">
          <button onClick={() => navigate(-1)} className="p-2 -ml-2 rounded-lg hover:bg-white/10">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="text-center">
            <h1 className="font-bold text-sm">{currentStep.label}</h1>
            <p className="text-police-300 text-xs">Schritt {step + 1} von {STEPS.length}</p>
          </div>
          <button onClick={() => { resetDraft(); navigate('/dashboard'); }} className="p-2 -mr-2 rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress bar with step icons */}
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const state = i === step ? 'current' : i < step ? 'done' : 'future';
            return (
              <React.Fragment key={s.key}>
                <button
                  onClick={() => i < step && setStep(i)}
                  disabled={i >= step}
                  className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg shrink-0 transition-all ${
                    state === 'current' ? 'bg-white text-police-800' :
                    state === 'done'    ? 'bg-white/25 text-white cursor-pointer hover:bg-white/30' :
                                         'bg-white/10 text-white/30 cursor-default'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-medium leading-none whitespace-nowrap">{s.label}</span>
                </button>
                {i < STEPS.length - 1 && (
                  <div className={`h-0.5 flex-1 min-w-2 rounded-full ${i < step ? 'bg-white/60' : 'bg-white/15'}`} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Step content */}
      <div className="flex-1 overflow-y-auto">
        {step === 0 && (
          <LicenseScanStep onScan={() => setScannerMode('license')} />
        )}
        {step === 1 && (
          <CategoryCheckStep onNext={next} />
        )}
        {step === 2 && (
          <IdScanStep onScan={() => setScannerMode('id')} />
        )}
        {step === 3 && (
          <VehicleScanStep onScan={() => setScannerMode('vehicle')} />
        )}
        {step === 4 && (
          <ChecklistStep items={checklistItems} />
        )}
        {step === 5 && (
          <FormStep />
        )}
        {step === 6 && (
          <ReviewStep items={checklistItems} submitError={submitError} />
        )}
      </div>

      {/* Bottom navigation – hidden for category step (it has its own) */}
      {!isCategoryStep && (
        <div className="sticky bottom-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 px-4 py-3 safe-bottom flex gap-3 shrink-0">
          {step > 0 && (
            <button onClick={prev} className="btn-secondary flex-1">
              <ChevronLeft className="w-4 h-4" /> Zurück
            </button>
          )}
          {!isReviewStep ? (
            <button onClick={next} className="btn-primary flex-1">
              Weiter <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button onClick={handleSubmit} className="btn-primary flex-1" disabled={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Abschliessen & Senden
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Step: Scan driver's licence ──────────────────────────────────────────────
function LicenseScanStep({ onScan }: { onScan: () => void }) {
  const { draft } = useControl();
  const hasCats = draft.license_categories_detail.length > 0;

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">Führerausweis scannen</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Scannen Sie die <strong>Rückseite</strong> des Führerausweises (Kreditkartenformat) für die Kategorienerfassung.
          Vorderseite für Personalien und Geburtsdatum.
        </p>
      </div>

      {hasCats ? (
        <div className="card p-4 border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/10">
          <div className="flex items-center gap-2 mb-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400" />
            <span className="font-semibold text-green-700 dark:text-green-300 text-sm">
              {draft.license_categories_detail.length} Kategorie{draft.license_categories_detail.length !== 1 ? 'n' : ''} erkannt
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {draft.license_categories_detail.map(c => (
              <div key={c.code} className="bg-white dark:bg-slate-800 border border-green-300 dark:border-green-700 rounded-lg px-2 py-1 text-xs">
                <span className="font-bold text-police-700 dark:text-police-300">{c.code}</span>
                {c.examDate && <span className="text-slate-400 ml-1">{formatDate(c.examDate)}</span>}
              </div>
            ))}
          </div>
          {draft.person_dob && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Geburtsdatum (Feld 3): <span className="font-semibold">{draft.person_dob}</span>
            </p>
          )}
          <button onClick={onScan} className="btn-secondary w-full mt-3 text-sm">
            Erneut scannen
          </button>
        </div>
      ) : (
        <button
          onClick={onScan}
          className="w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-police-400 dark:hover:border-police-600 p-8 flex flex-col items-center gap-3 transition-colors"
        >
          <div className="w-14 h-14 rounded-2xl bg-police-50 dark:bg-police-900/20 flex items-center justify-center">
            <CreditCard className="w-7 h-7 text-police-700 dark:text-police-400" />
          </div>
          <div className="text-center">
            <p className="font-semibold text-slate-700 dark:text-slate-200">Führerausweis scannen</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Rückseite für Kategorien · Vorderseite für Personalien</p>
          </div>
        </button>
      )}

      <div className="card p-3 flex items-start gap-2">
        <MapPin className="w-4 h-4 text-police-600 dark:text-police-400 mt-0.5 shrink-0" />
        <div className="text-xs">
          <p className="font-medium text-slate-700 dark:text-slate-200">GPS-Standort</p>
          <p className="text-slate-500 dark:text-slate-400">
            {draft.gps_lat ? `${draft.gps_lat.toFixed(5)}, ${draft.gps_lng?.toFixed(5)}` : 'Wird ermittelt…'}
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-400 dark:text-slate-500 text-center">
        Scan kann übersprungen werden – Kategorien im nächsten Schritt manuell erfassen
      </p>
    </div>
  );
}

// ─── Step: Scan ID card ───────────────────────────────────────────────────────
function IdScanStep({ onScan }: { onScan: () => void }) {
  const { draft } = useControl();
  const hasScan = draft.person_last_name || draft.person_id_number;

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">Personalausweis scannen</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Scannen Sie CH-ID, Pass oder Aufenthaltsbewilligung. OCR läuft lokal – kein Bild wird gespeichert.
        </p>
      </div>

      {hasScan ? (
        <div className="card p-4 border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/10">
          <div className="flex items-center gap-2 mb-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400" />
            <span className="font-semibold text-green-700 dark:text-green-300 text-sm">Ausweis-Daten erkannt</span>
          </div>
          <div className="space-y-1 text-xs">
            {draft.person_last_name  && <ScanRow label="Nachname"    value={draft.person_last_name} />}
            {draft.person_first_name && <ScanRow label="Vorname"     value={draft.person_first_name} />}
            {draft.person_dob        && <ScanRow label="Geburtsdatum" value={draft.person_dob} />}
            {draft.person_id_number  && <ScanRow label="Ausweis-Nr." value={draft.person_id_number} />}
          </div>
          <button onClick={onScan} className="btn-secondary w-full mt-3 text-sm">Erneut scannen</button>
        </div>
      ) : (
        <button
          onClick={onScan}
          className="w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-police-400 dark:hover:border-police-600 p-8 flex flex-col items-center gap-3 transition-colors"
        >
          <div className="w-14 h-14 rounded-2xl bg-police-50 dark:bg-police-900/20 flex items-center justify-center">
            <Scan className="w-7 h-7 text-police-700 dark:text-police-400" />
          </div>
          <div className="text-center">
            <p className="font-semibold text-slate-700 dark:text-slate-200">Ausweis / Pass scannen</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">CH-ID · Pass · Aufenthaltsbewilligung</p>
          </div>
        </button>
      )}

      <p className="text-xs text-slate-400 dark:text-slate-500 text-center">
        Scan kann übersprungen und die Felder manuell ausgefüllt werden.
      </p>
    </div>
  );
}

// ─── Step: Scan vehicle registration (Fahrzeugausweis) ────────────────────────
function VehicleScanStep({ onScan }: { onScan: () => void }) {
  const { draft } = useControl();
  const hasScan = draft.license_plate || draft.vehicle_make || draft.holder_name;

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">Fahrzeugausweis scannen</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Kontrollschild, Marke/Typ, Fahrzeugart und Halterangaben werden automatisch erkannt.
          OCR läuft lokal – kein Bild wird gespeichert.
        </p>
      </div>

      {hasScan ? (
        <div className="card p-4 border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/10">
          <div className="flex items-center gap-2 mb-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400" />
            <span className="font-semibold text-green-700 dark:text-green-300 text-sm">Fahrzeugdaten erfasst</span>
          </div>
          <div className="space-y-1 text-xs">
            {draft.license_plate  && <ScanRow label="Kontrollschild" value={draft.license_plate} />}
            {draft.vehicle_make   && <ScanRow label="Marke"          value={draft.vehicle_make} />}
            {draft.vehicle_model  && <ScanRow label="Typ/Modell"     value={draft.vehicle_model} />}
            {draft.vehicle_class  && <ScanRow label="Fahrzeugart"    value={draft.vehicle_class} />}
            {draft.holder_name    && <ScanRow label="Halter/in"      value={draft.holder_name} />}
            {draft.holder_zip_city && <ScanRow label="PLZ/Ort"       value={draft.holder_zip_city} />}
          </div>
          <button onClick={onScan} className="btn-secondary w-full mt-3 text-sm">Erneut scannen</button>
        </div>
      ) : (
        <button
          onClick={onScan}
          className="w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-police-400 dark:hover:border-police-600 p-8 flex flex-col items-center gap-3 transition-colors"
        >
          <div className="w-14 h-14 rounded-2xl bg-police-50 dark:bg-police-900/20 flex items-center justify-center">
            <FileText className="w-7 h-7 text-police-700 dark:text-police-400" />
          </div>
          <div className="text-center">
            <p className="font-semibold text-slate-700 dark:text-slate-200">Fahrzeugausweis scannen</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Kontrollschild · Marke/Typ · Fahrzeugart · Halter</p>
          </div>
        </button>
      )}

      <p className="text-xs text-slate-400 dark:text-slate-500 text-center">
        Scan kann übersprungen und die Felder manuell ausgefüllt werden.
      </p>
    </div>
  );
}

function ScanRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="font-medium text-slate-800 dark:text-slate-200">{value}</span>
    </div>
  );
}

// ─── Step: Checklist ──────────────────────────────────────────────────────────
function ChecklistStep({ items }: { items: ChecklistItem[] }) {
  const { draft, updateDraft } = useControl();

  const setAnswer = (id: string, answer: boolean | string, note?: string) => {
    updateDraft({
      checklist_answers: {
        ...draft.checklist_answers,
        [id]: { answer, ...(note !== undefined ? { note } : {}) },
      },
    });
  };

  const answered = Object.keys(draft.checklist_answers).length;

  return (
    <div className="p-4 max-w-lg mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Checkliste</h2>
        <span className="badge-blue">{answered}/{items.length}</span>
      </div>
      <div className="space-y-3">
        {items.map(item => {
          const ans = draft.checklist_answers[item.id];
          return (
            <div key={item.id} className="card p-4">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100 mb-3">
                <span className="text-slate-400 mr-1.5 font-mono text-xs">{item.position}.</span>
                {item.question}
                {item.required && <span className="text-red-500 ml-1">*</span>}
              </p>
              {item.type === 'yes_no' && (
                <div className="flex gap-2">
                  {([true, false] as const).map(v => (
                    <button key={String(v)} onClick={() => setAnswer(item.id, v)}
                      className={`flex-1 rounded-xl py-2.5 text-sm font-semibold border-2 transition-all ${
                        ans?.answer === v
                          ? v ? 'bg-green-600 border-green-600 text-white' : 'bg-red-600 border-red-600 text-white'
                          : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                      }`}>
                      {v ? 'Ja' : 'Nein'}
                    </button>
                  ))}
                </div>
              )}
              {item.type === 'text' && (
                <input className="input text-sm" placeholder="Eingabe…"
                  value={typeof ans?.answer === 'string' ? ans.answer : ''}
                  onChange={e => setAnswer(item.id, e.target.value)} />
              )}
              {item.type === 'select' && item.options && (
                <select className="input text-sm" value={typeof ans?.answer === 'string' ? ans.answer : ''}
                  onChange={e => setAnswer(item.id, e.target.value)}>
                  <option value="">Bitte wählen…</option>
                  {item.options.map((opt: string) => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              )}
              {item.type === 'yes_no' && ans !== undefined && (
                <input className="input text-xs mt-2" placeholder="Bemerkung (optional)…"
                  value={ans.note ?? ''}
                  onChange={e => setAnswer(item.id, ans.answer, e.target.value)} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Step: Form ───────────────────────────────────────────────────────────────
function FormStep() {
  const { draft, updateDraft } = useControl();
  const u = (k: keyof typeof draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    updateDraft({ [k]: e.target.value } as Partial<typeof draft>);

  return (
    <div className="p-4 max-w-lg mx-auto space-y-6">
      <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Daten ergänzen</h2>

      {/* Violation banner */}
      {draft.is_violation && (
        <div className="rounded-xl bg-red-50 dark:bg-red-900/20 border-2 border-red-400 dark:border-red-700 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-red-700 dark:text-red-300">Widerhandlung protokolliert</p>
            <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">{draft.category_check_note}</p>
          </div>
        </div>
      )}

      <section>
        <p className="section-title">Kontrolle</p>
        <div className="card p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Datum *"   type="date" value={draft.stop_date}  onChange={u('stop_date')} />
            <Field label="Uhrzeit *" type="time" value={draft.stop_time}  onChange={u('stop_time')} />
          </div>
          <Field label="Kontrollort" value={draft.control_location} onChange={u('control_location')} placeholder="z.B. Herisau, Kasernenstrasse" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Beginn" type="time" value={draft.time_begin} onChange={u('time_begin')} />
            <Field label="Ende"   type="time" value={draft.time_end}   onChange={u('time_end')} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Art der Strasse"    value={draft.street_type}    onChange={u('street_type')}    options={STREET_TYPES} />
            <Select label="Art des Transports" value={draft.transport_type} onChange={u('transport_type')} options={TRANSPORT_TYPES} />
          </div>
          <Field label="Grund der Kontrolle" value={draft.stop_reason} onChange={u('stop_reason')} placeholder="z.B. Geschwindigkeitskontrolle…" />
        </div>
      </section>

      <section>
        <p className="section-title">Fahrzeug</p>
        <div className="card p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kennzeichen" value={draft.license_plate} onChange={u('license_plate')} placeholder="ZH 123456" />
            <Field label="Zulassungsland" value={draft.registration_country} onChange={u('registration_country')} placeholder="CH" />
          </div>
          <Select label="Fahrzeugklasse" value={draft.vehicle_class} onChange={u('vehicle_class')} options={VEHICLE_CLASSES} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Marke"  value={draft.vehicle_make}  onChange={u('vehicle_make')}  placeholder="BMW" />
            <Field label="Modell" value={draft.vehicle_model} onChange={u('vehicle_model')} placeholder="320i" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jahrgang" type="number" value={draft.vehicle_year}  onChange={u('vehicle_year')}  placeholder="2020" />
            <Field label="Farbe"              value={draft.vehicle_color} onChange={u('vehicle_color')} placeholder="Schwarz" />
          </div>
        </div>
      </section>

      <section>
        <p className="section-title">Halter/in (Fahrzeugausweis)</p>
        <div className="card p-4 space-y-4">
          <Field label="Fahrzeughalter/in" value={draft.holder_name} onChange={u('holder_name')} placeholder="Name oder Firma" />
          <Field label="Adresse" value={draft.holder_address} onChange={u('holder_address')} placeholder="Strasse Nr." />
          <div className="grid grid-cols-2 gap-3">
            <Field label="PLZ / Ort" value={draft.holder_zip_city} onChange={u('holder_zip_city')} placeholder="9100 Herisau" />
            <Field label="Land"      value={draft.holder_country}  onChange={u('holder_country')}  placeholder="CH" />
          </div>
        </div>
      </section>

      <section>
        <p className="section-title">Anhänger (falls vorhanden)</p>
        <div className="card p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kontrollschild" value={draft.trailer_plate}   onChange={u('trailer_plate')}   placeholder="ZH 9999" />
            <Field label="Zulassungsland" value={draft.trailer_country} onChange={u('trailer_country')} placeholder="CH" />
          </div>
        </div>
      </section>

      <section>
        <p className="section-title">Kontrollierte Person</p>
        <div className="card p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nachname" value={draft.person_last_name}  onChange={u('person_last_name')} />
            <Field label="Vorname"  value={draft.person_first_name} onChange={u('person_first_name')} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Geburtsdatum" type="date" value={draft.person_dob} onChange={u('person_dob')} />
            <Field label="Nationalität" value={draft.person_nationality} onChange={u('person_nationality')} placeholder="CHE" />
          </div>
          <Field label="Ausweis-Nr." value={draft.person_id_number} onChange={u('person_id_number')} placeholder="A1234567" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="FS-Ablaufdatum" type="date" value={draft.license_expiry} onChange={u('license_expiry')} />
            <Field label="Gefahrene Kategorie" value={draft.driven_category} onChange={u('driven_category')} placeholder="B" />
          </div>
        </div>
      </section>

      <section>
        <p className="section-title">Feststellungen & Massnahmen</p>
        <div className="card p-4 space-y-4">
          <TextArea label="Feststellungen" value={draft.findings} onChange={u('findings')} placeholder="Beschreibung der Feststellungen…" />
          <TextArea label="Massnahmen"     value={draft.measures_taken} onChange={u('measures_taken')} placeholder="Ergriffene Massnahmen…" />
          <TextArea label="Bemerkungen"    value={draft.remarks} onChange={u('remarks')} placeholder="Weitere Bemerkungen…" />
        </div>
      </section>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', placeholder }: {
  label: string; value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string; placeholder?: string;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <input className="input" type={type} value={value} onChange={onChange} placeholder={placeholder} />
    </div>
  );
}
function Select({ label, value, onChange, options }: {
  label: string; value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  options: ReadonlyArray<string>;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <select className="input" value={value} onChange={onChange}>
        <option value="">Bitte wählen…</option>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}
function TextArea({ label, value, onChange, placeholder }: {
  label: string; value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void; placeholder?: string;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <textarea className="input h-24 py-3 resize-none" value={value} onChange={onChange} placeholder={placeholder} />
    </div>
  );
}

// ─── Step: Review ─────────────────────────────────────────────────────────────
function ReviewStep({ items, submitError }: { items: ChecklistItem[]; submitError: string | null }) {
  const { draft } = useControl();
  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">Zusammenfassung</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Prüfen Sie alle Angaben vor dem Versand.</p>
      </div>

      {submitError && (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-3">
          <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
          <p className="text-xs text-red-700 dark:text-red-300">{submitError}</p>
        </div>
      )}

      {/* Violation highlight */}
      {draft.is_violation && (
        <div className="rounded-xl bg-red-50 dark:bg-red-900/20 border-2 border-red-500 dark:border-red-700 p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
            <p className="font-bold text-red-700 dark:text-red-300 text-sm">WIDERHANDLUNG</p>
          </div>
          <p className="text-xs text-red-600 dark:text-red-400">{draft.category_check_note}</p>
        </div>
      )}

      <ReviewSection title="Führerscheinprüfung">
        <ReviewRow label="Gefahrene Kategorie" value={draft.driven_category} />
        <ReviewRow label="Prüfungsergebnis"
          value={draft.category_check_passed === null ? '—' : draft.category_check_passed ? '✓ Berechtigt' : '✗ NICHT berechtigt'} />
        <ReviewRow label="Vorhandene Kategorien"
          value={draft.license_categories_detail.map(c => c.code).join(', ') || draft.license_categories || '—'} />
      </ReviewSection>

      <ReviewSection title="Kontrolldaten">
        <ReviewRow label="Datum"       value={draft.stop_date} />
        <ReviewRow label="Uhrzeit"     value={draft.stop_time} />
        <ReviewRow label="Kontrollort" value={draft.control_location} />
        <ReviewRow label="Strassenart" value={draft.street_type} />
        <ReviewRow label="Kennzeichen" value={draft.license_plate} />
        <ReviewRow label="Fahrzeugklasse" value={draft.vehicle_class} />
        <ReviewRow label="Halter/in"   value={draft.holder_name} />
        <ReviewRow label="Grund"       value={draft.stop_reason} />
      </ReviewSection>

      <ReviewSection title="Person">
        <ReviewRow label="Name"         value={[draft.person_first_name, draft.person_last_name].filter(Boolean).join(' ')} />
        <ReviewRow label="Geburtsdatum" value={draft.person_dob} />
        <ReviewRow label="Ausweis-Nr."  value={draft.person_id_number} />
      </ReviewSection>

      <ReviewSection title={`Checkliste (${Object.keys(draft.checklist_answers).length}/${items.length})`}>
        {items.slice(0, 5).map(item => {
          const ans = draft.checklist_answers[item.id];
          const val = ans ? (typeof ans.answer === 'boolean' ? (ans.answer ? 'Ja' : 'Nein') : ans.answer as string) : '—';
          return <ReviewRow key={item.id} label={item.question.slice(0, 40)} value={val} />;
        })}
        {items.length > 5 && <p className="text-xs text-slate-400 dark:text-slate-500">… und {items.length - 5} weitere</p>}
      </ReviewSection>

      <div className="card p-4 bg-police-50 dark:bg-police-900/10 border-police-200 dark:border-police-800">
        <p className="text-sm font-semibold text-police-800 dark:text-police-200 mb-1">Nach dem Abschliessen:</p>
        <ul className="text-xs text-police-700 dark:text-police-300 space-y-1 list-disc list-inside">
          <li>PDF wird generiert und an Ihre Dienst-E-Mail gesendet</li>
          <li>Protokoll steht 72 Stunden in «Meine Protokolle» zur Verfügung</li>
          <li>Nach 72 Stunden automatische und unwiderrufliche Löschung</li>
        </ul>
      </div>
    </div>
  );
}

function ReviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card p-4">
      <p className="section-title mb-2">{title}</p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}
function ReviewRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
      <span className="font-medium text-slate-800 dark:text-slate-100 text-right">{value || '—'}</span>
    </div>
  );
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

// ─── Sperre ohne aktive Lizenz ─────────────────────────────────────────────────
function LicenseRequiredScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col">
      <div className="bg-police-800 dark:bg-slate-950 px-4 pt-4 pb-5 text-white shrink-0">
        <div className="flex items-center justify-between">
          <button onClick={onBack} className="p-2 -ml-2 rounded-lg hover:bg-white/10">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="font-bold text-sm">Lizenz erforderlich</h1>
          <div className="w-9" />
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
          <Lock className="w-8 h-8 text-amber-600 dark:text-amber-400" />
        </div>
        <div className="max-w-sm space-y-2">
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
            Diese Installation läuft im Demo-Modus
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Neue Kontrollen mit echten Personendaten können erst erfasst werden, wenn Ihr Korps
            eine Jahreslizenz aktiviert hat. Die vorinstallierten Beispielprotokolle bleiben
            jederzeit einsehbar.
          </p>
        </div>

        <div className="w-full max-w-sm space-y-2">
          {LICENSE_PRICING.map(p => (
            <div key={p.tier} className="flex items-center justify-between rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-3">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{p.label}</span>
              <span className="font-bold text-police-700 dark:text-police-400">CHF {p.priceChf}.–/Jahr</span>
            </div>
          ))}
        </div>

        <Link to="/admin" className="btn-primary">
          <KeyRound className="w-4 h-4" /> Lizenz-Key aktivieren
        </Link>
        <p className="text-xs text-slate-400 dark:text-slate-500">
          Nur Admin-Konten können unter Admin → Lizenz einen Key eingeben.
        </p>
      </div>
    </div>
  );
}
