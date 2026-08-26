import { useState } from 'react';
import {
  CheckCircle2, AlertTriangle, Plus, Trash2, ChevronRight,
  ShieldCheck, ShieldX, CalendarDays,
} from 'lucide-react';
import { useControl } from '../contexts/ControlContext';
import { ALL_SWISS_CATEGORIES, type LicenseCategoryDetail } from '../lib/ocr';

type Phase = 'review' | 'select' | 'result';

interface Props {
  /** Called when the officer has completed the full check and acknowledged any warnings */
  onNext: () => void;
}

export default function CategoryCheckStep({ onNext }: Props) {
  const { draft, updateDraft, runCategoryCheck } = useControl();

  const [phase, setPhase]   = useState<Phase>('review');
  const [cats, setCats]     = useState<(LicenseCategoryDetail & { confirmed: boolean })[]>(() =>
    draft.license_categories_detail.map(c => ({ ...c, confirmed: true }))
  );
  const [selected, setSelected] = useState<string>(draft.driven_category ?? '');
  const [showWarningModal, setShowWarningModal] = useState(false);

  // ── Add / edit state ──────────────────────────────────────────────────
  const [addCode, setAddCode]   = useState('');
  const [addDate, setAddDate]   = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // ─── Phase 1: Review detected categories ──────────────────────────────

  const confirmReview = () => {
    const confirmed = cats.filter(c => c.confirmed);
    updateDraft({
      license_categories_detail: confirmed,
      license_categories: confirmed.map(c => c.code).join(', '),
    });
    setPhase('select');
  };

  const toggleCat = (code: string) =>
    setCats(prev => prev.map(c => c.code === code ? { ...c, confirmed: !c.confirmed } : c));

  const removeCat = (code: string) =>
    setCats(prev => prev.filter(c => c.code !== code));

  const addCat = () => {
    const code = addCode.trim().toUpperCase();
    if (!code) return;
    if (cats.some(c => c.code === code)) return;
    const newCat: LicenseCategoryDetail & { confirmed: boolean } = {
      code,
      examDate:     addDate || null,
      expiryDate:   null,
      restrictions: null,
      confirmed:    true,
    };
    setCats(prev => [...prev, newCat]);
    setAddCode(''); setAddDate(''); setShowAddForm(false);
  };

  // ─── Phase 2: Select driven category ──────────────────────────────────

  const confirmSelection = () => {
    if (!selected) return;
    runCategoryCheck(selected);
    const confirmedCats = cats.filter(c => c.confirmed);
    const passed = confirmedCats.some(c => c.code.toUpperCase() === selected.toUpperCase());
    if (!passed) {
      setShowWarningModal(true);
    }
    setPhase('result');
  };

  // ─── Phase 3: Result ──────────────────────────────────────────────────

  const acknowledgeAndProceed = () => {
    setShowWarningModal(false);
    onNext();
  };

  const confirmedCats = cats.filter(c => c.confirmed);
  const passed = draft.category_check_passed;

  // ─────────────────────────────────────────────────────────────────────
  return (
    <div className="p-4 max-w-lg mx-auto space-y-4 pb-6">
      {/* Warning modal (mismatch) */}
      {showWarningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden">
            <div className="bg-red-600 px-5 py-4 text-white text-center">
              <AlertTriangle className="w-10 h-10 mx-auto mb-2" />
              <h2 className="text-xl font-bold">ACHTUNG</h2>
            </div>
            <div className="px-5 py-5 space-y-3 text-center">
              <p className="text-lg font-bold text-red-700 dark:text-red-400">
                Person besitzt Kategorie {selected} NICHT!
              </p>
              <div className="rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-3 text-sm text-red-700 dark:text-red-300 text-left">
                <p className="font-semibold mb-1">Automatisch protokolliert:</p>
                <p className="text-xs leading-relaxed">{draft.category_check_note}</p>
              </div>
              {confirmedCats.length > 0 && (
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Vorhandene Kategorien:</p>
                  <div className="flex flex-wrap gap-1.5 justify-center">
                    {confirmedCats.map(c => (
                      <span key={c.code} className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold px-2 py-0.5 rounded">
                        {c.code}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Diese Feststellung wird als <strong>Widerhandlung</strong> im Protokoll vermerkt.
              </p>
            </div>
            <div className="px-5 pb-5">
              <button
                onClick={acknowledgeAndProceed}
                className="btn-danger w-full"
              >
                <ShieldX className="w-4 h-4" />
                Bestätigt – Widerhandlung protokollieren
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Phase 1: Review ─────────────────────────────────────────────── */}
      {phase === 'review' && (
        <>
          <div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">
              Erkannte Führerscheinkategorien
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Bitte prüfen und korrigieren Sie die OCR-Ergebnisse. Aktivieren Sie nur die tatsächlich vorhandenen Kategorien.
            </p>
          </div>

          {cats.length === 0 && !showAddForm && (
            <div className="card p-6 text-center">
              <ShieldCheck className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-slate-500 dark:text-slate-400 text-sm mb-3">
                Keine Kategorien erkannt – bitte manuell erfassen.
              </p>
              <button onClick={() => setShowAddForm(true)} className="btn-secondary text-sm">
                <Plus className="w-4 h-4" /> Kategorie hinzufügen
              </button>
            </div>
          )}

          <div className="space-y-2">
            {cats.map(cat => (
              <div
                key={cat.code}
                className={`card p-3 flex items-center gap-3 transition-opacity ${!cat.confirmed ? 'opacity-40' : ''}`}
              >
                {/* Toggle checkbox */}
                <button
                  onClick={() => toggleCat(cat.code)}
                  className={`w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                    cat.confirmed
                      ? 'bg-police-600 border-police-600'
                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                  }`}
                >
                  {cat.confirmed && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                </button>

                {/* Category badge */}
                <span className="bg-police-100 dark:bg-police-900/40 text-police-800 dark:text-police-200 text-sm font-bold px-2.5 py-1 rounded-lg shrink-0 w-12 text-center">
                  {cat.code}
                </span>

                {/* Dates */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <CalendarDays className="w-3 h-3 shrink-0" />
                    {cat.examDate ? (
                      <span>
                        Prüfung: <span className="font-semibold text-slate-700 dark:text-slate-200">{formatDate(cat.examDate)}</span>
                        {cat.expiryDate && (
                          <> · Ablauf: <span className="font-semibold text-slate-700 dark:text-slate-200">{formatDate(cat.expiryDate)}</span></>
                        )}
                      </span>
                    ) : (
                      <span className="italic">Prüfungsdatum nicht erkannt</span>
                    )}
                  </div>
                  {cat.restrictions && (
                    <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">Code: {cat.restrictions}</p>
                  )}
                </div>

                {/* Delete */}
                <button onClick={() => removeCat(cat.code)} className="text-slate-300 dark:text-slate-600 hover:text-red-500 p-1 shrink-0">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Add form */}
          {showAddForm ? (
            <div className="card p-4 space-y-3 border-police-200 dark:border-police-800">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Kategorie hinzufügen</p>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="label text-xs">Kategorie</label>
                  <select className="input text-sm" value={addCode} onChange={e => setAddCode(e.target.value)}>
                    <option value="">Wählen…</option>
                    {ALL_SWISS_CATEGORIES.filter(c => !cats.some(x => x.code === c)).map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="flex-1">
                  <label className="label text-xs">Prüfungsdatum (field 10)</label>
                  <input className="input text-sm" type="date" value={addDate} onChange={e => setAddDate(e.target.value)} />
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => { setShowAddForm(false); setAddCode(''); setAddDate(''); }} className="btn-secondary flex-1 text-sm">Abbrechen</button>
                <button onClick={addCat} className="btn-primary flex-1 text-sm" disabled={!addCode}><Plus className="w-3.5 h-3.5" /> Hinzufügen</button>
              </div>
            </div>
          ) : (
            cats.length > 0 && (
              <button onClick={() => setShowAddForm(true)} className="btn-ghost w-full text-sm border border-dashed border-slate-300 dark:border-slate-600 rounded-xl py-2.5">
                <Plus className="w-4 h-4" /> Kategorie hinzufügen
              </button>
            )
          )}

          {/* Summary */}
          <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400 px-1">
            <span>{confirmedCats.length} Kategorie{confirmedCats.length !== 1 ? 'n' : ''} bestätigt</span>
          </div>

          <button onClick={confirmReview} className="btn-primary w-full">
            Kategorien bestätigen <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}

      {/* ── Phase 2: Select driven category ────────────────────────────── */}
      {phase === 'select' && (
        <>
          <div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">
              Gefahrene Fahrzeugkategorie
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Mit welcher Fahrzeugkategorie ist die Person unterwegs?
            </p>
          </div>

          {/* Category grid – large touch targets */}
          <div className="grid grid-cols-4 gap-2">
            {ALL_SWISS_CATEGORIES.map(cat => {
              const hasLicense = confirmedCats.some(c => c.code === cat);
              const isSelected = selected === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelected(cat)}
                  className={`relative rounded-xl py-4 font-bold text-sm transition-all active:scale-95 ${
                    isSelected
                      ? 'bg-police-700 text-white shadow-lg shadow-police-700/30'
                      : hasLicense
                      ? 'bg-green-50 dark:bg-green-900/20 border-2 border-green-400 dark:border-green-700 text-green-700 dark:text-green-300'
                      : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                  }`}
                >
                  {cat}
                  {hasLicense && !isSelected && (
                    <span className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border border-white dark:border-slate-900" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500 px-1">
            <div className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-green-500 border border-slate-300" />
              <span>Im Führerausweis vorhanden</span>
            </div>
          </div>

          {selected && (
            <div className="card p-3 flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-police-100 dark:bg-police-900/30 flex items-center justify-center font-bold text-police-700 dark:text-police-300 text-sm shrink-0">
                {selected}
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                Kategorie <strong>{selected}</strong> ausgewählt
              </p>
            </div>
          )}

          <button
            onClick={confirmSelection}
            className="btn-primary w-full"
            disabled={!selected}
          >
            Fahrkategorie prüfen <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}

      {/* ── Phase 3: Result ──────────────────────────────────────────────── */}
      {phase === 'result' && !showWarningModal && (
        <>
          {passed === true && (
            <>
              <div className="rounded-2xl bg-green-50 dark:bg-green-900/20 border-2 border-green-400 dark:border-green-700 p-5 text-center">
                <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-3" />
                <h2 className="text-xl font-bold text-green-700 dark:text-green-300 mb-1">
                  Fahrberechtigung vorhanden
                </h2>
                <p className="text-green-600 dark:text-green-400 font-semibold text-lg mb-2">
                  ✓ Kategorie {selected} bestätigt
                </p>
                {(() => {
                  const cat = confirmedCats.find(c => c.code === selected);
                  return cat?.examDate ? (
                    <p className="text-green-600 dark:text-green-400 text-sm">
                      Prüfung am {formatDate(cat.examDate)}
                      {cat.expiryDate && ` · Gültig bis ${formatDate(cat.expiryDate)}`}
                    </p>
                  ) : null;
                })()}
              </div>

              <div className="card p-3 border-green-200 dark:border-green-800">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">Automatisch ins Protokoll eingetragen:</p>
                <p className="text-xs text-slate-700 dark:text-slate-200">{draft.category_check_note}</p>
              </div>

              <button onClick={onNext} className="btn-primary w-full">
                Weiter: Ausweis scannen <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}

          {passed === false && (
            <>
              <div className="rounded-2xl bg-red-50 dark:bg-red-900/20 border-2 border-red-500 dark:border-red-700 p-5 text-center">
                <ShieldX className="w-12 h-12 text-red-500 mx-auto mb-3" />
                <h2 className="text-xl font-bold text-red-700 dark:text-red-400 mb-1">
                  Widerhandlung – Keine Fahrberechtigung
                </h2>
                <p className="text-red-600 dark:text-red-400 font-semibold text-lg mb-2">
                  ✗ Kategorie {selected} NICHT vorhanden
                </p>
                {confirmedCats.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 justify-center mt-2">
                    {confirmedCats.map(c => (
                      <span key={c.code} className="bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-bold px-2 py-0.5 rounded">
                        {c.code}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="card p-3 border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/10">
                <p className="text-xs font-semibold text-red-700 dark:text-red-400 mb-1">
                  Widerhandlung – Automatisch ins Protokoll eingetragen:
                </p>
                <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed">{draft.category_check_note}</p>
              </div>

              <button onClick={onNext} className="btn-danger w-full">
                <ShieldX className="w-4 h-4" /> Weiter: Ausweis scannen
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
