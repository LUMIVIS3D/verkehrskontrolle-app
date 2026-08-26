import { useEffect, useRef, useState } from 'react';
import {
  Settings, Plus, Trash2, GripVertical, CheckSquare,
  Users, AlertCircle, CheckCircle2, Loader2, Shield,
  FileText, Upload, CheckCircle, Image, Building2, KeyRound,
  ShieldCheck, ShieldAlert, Copy,
} from 'lucide-react';
import { supabase, type ChecklistItem, type OfficerProfile } from '../lib/supabase';
import {
  buildMappingOptions, listPdfFormFields, suggestMapping,
  type PdfTemplate, type DetectedPdfField,
} from '../lib/pdf-template';
import { fetchOrgSettings, updateOrgSettings, activateLicenseKey, isDemoMode, fileToLogoDataUrl, type OrgSettings } from '../lib/org-settings';
import { LICENSE_PRICING, formatLicenseDate } from '../lib/license';
import { hasUnrestrictedAccess } from '../lib/demo';
import { useAuth } from '../contexts/AuthContext';

export default function AdminPage() {
  const { profile, user } = useAuth();
  const [tab, setTab] = useState<'checklist' | 'template' | 'org' | 'license' | 'officers'>('checklist');
  const [items, setItems]     = useState<ChecklistItem[]>([]);
  const [officers, setOfficers] = useState<OfficerProfile[]>([]);
  const [templates, setTemplates] = useState<PdfTemplate[]>([]);
  const [orgSettings, setOrgSettings] = useState<OrgSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [toast, setToast]     = useState<{ msg: string; ok: boolean } | null>(null);

  const [newQuestion, setNewQuestion] = useState('');
  const [newType, setNewType]         = useState<'yes_no' | 'text' | 'select'>('yes_no');

  useEffect(() => { loadData(); }, []);

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  };

  const loadData = async () => {
    setLoading(true);
    const [{ data: cl }, { data: off }, { data: tpl }, org] = await Promise.all([
      supabase.from('checklist_items').select('*').order('position'),
      supabase.from('officer_profiles').select('*').order('full_name'),
      supabase.from('pdf_templates').select('*').order('created_at', { ascending: false }),
      fetchOrgSettings(),
    ]);
    setItems((cl ?? []) as ChecklistItem[]);
    setOfficers((off ?? []) as OfficerProfile[]);
    setTemplates((tpl ?? []) as PdfTemplate[]);
    setOrgSettings(org);
    setLoading(false);
  };

  const addItem = async () => {
    if (!newQuestion.trim()) return;
    setSaving(true);
    const pos = items.length + 1;
    const { error } = await supabase.from('checklist_items').insert({
      position: pos, question: newQuestion.trim(), type: newType, required: false, is_active: true,
      created_by: profile?.id,
    });
    if (error) { showToast('Fehler beim Hinzufügen', false); }
    else { showToast('Frage hinzugefügt'); setNewQuestion(''); await loadData(); }
    setSaving(false);
  };

  const toggleActive = async (item: ChecklistItem) => {
    const { error } = await supabase.from('checklist_items').update({ is_active: !item.is_active }).eq('id', item.id);
    if (!error) setItems(prev => prev.map(i => i.id === item.id ? { ...i, is_active: !i.is_active } : i));
  };

  const deleteItem = async (id: string) => {
    if (!confirm('Frage wirklich löschen?')) return;
    const { error } = await supabase.from('checklist_items').delete().eq('id', id);
    if (!error) setItems(prev => prev.filter(i => i.id !== id));
    else showToast('Fehler beim Löschen', false);
  };

  const updateOfficerRole = async (officerId: string, role: 'officer' | 'admin') => {
    if (officerId === profile?.id) { showToast('Eigene Rolle kann nicht geändert werden', false); return; }
    const { error } = await supabase.from('officer_profiles').update({ role }).eq('id', officerId);
    if (!error) { setOfficers(prev => prev.map(o => o.id === officerId ? { ...o, role } : o)); showToast('Rolle aktualisiert'); }
    else showToast('Fehler', false);
  };

  return (
    <div className="px-4 pt-6 pb-4 max-w-lg mx-auto">
      {toast && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl px-4 py-3 shadow-lg text-sm font-medium text-white ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-police-100 dark:bg-police-900/30 flex items-center justify-center">
          <Settings className="w-5 h-5 text-police-700 dark:text-police-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Administration</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Checklisten & Benutzer verwalten</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-6">
        {[
          { key: 'checklist', icon: CheckSquare, label: 'Checkliste' },
          { key: 'template',  icon: FileText,    label: 'PDF-Vorlage' },
          { key: 'org',       icon: Building2,   label: 'Korps' },
          { key: 'license',   icon: KeyRound,    label: 'Lizenz' },
          { key: 'officers',  icon: Users,       label: 'Beamte' },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as typeof tab)}
            className={`flex-1 flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-all ${
              tab === t.key
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-police-600" />
        </div>
      ) : tab === 'checklist' ? (
        <ChecklistTab
          items={items}
          newQuestion={newQuestion}
          setNewQuestion={setNewQuestion}
          newType={newType}
          setNewType={setNewType}
          onAdd={addItem}
          onToggle={toggleActive}
          onDelete={deleteItem}
          saving={saving}
        />
      ) : tab === 'template' ? (
        <TemplateTab
          templates={templates}
          checklistItems={items}
          adminId={profile?.id}
          showToast={showToast}
          onChanged={loadData}
        />
      ) : tab === 'org' ? (
        <OrgTab
          orgSettings={orgSettings}
          showToast={showToast}
          onChanged={loadData}
        />
      ) : tab === 'license' ? (
        <LicenseTab
          orgSettings={orgSettings}
          officerCount={officers.length}
          unrestricted={hasUnrestrictedAccess(user?.email)}
          showToast={showToast}
          onChanged={loadData}
        />
      ) : (
        <OfficersTab officers={officers} onRoleChange={updateOfficerRole} currentId={profile?.id} />
      )}
    </div>
  );
}

function ChecklistTab({ items, newQuestion, setNewQuestion, newType, setNewType, onAdd, onToggle, onDelete, saving }: {
  items: ChecklistItem[];
  newQuestion: string; setNewQuestion: (v: string) => void;
  newType: 'yes_no' | 'text' | 'select'; setNewType: (v: 'yes_no' | 'text' | 'select') => void;
  onAdd: () => void; onToggle: (i: ChecklistItem) => void; onDelete: (id: string) => void;
  saving: boolean;
}) {
  return (
    <div className="space-y-4">
      {/* Add new item */}
      <div className="card p-4 space-y-3">
        <p className="section-title">Neue Frage hinzufügen</p>
        <input
          className="input"
          placeholder="Frage eingeben…"
          value={newQuestion}
          onChange={e => setNewQuestion(e.target.value)}
        />
        <div className="flex gap-2">
          <select
            className="input flex-1"
            value={newType}
            onChange={e => setNewType(e.target.value as typeof newType)}
          >
            <option value="yes_no">Ja / Nein</option>
            <option value="text">Text</option>
            <option value="select">Auswahl</option>
          </select>
          <button onClick={onAdd} className="btn-primary px-4" disabled={saving || !newQuestion.trim()}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* List */}
      <p className="section-title">{items.length} Fragen</p>
      <div className="space-y-2">
        {items.map(item => (
          <div
            key={item.id}
            className={`card p-3 flex items-center gap-3 ${!item.is_active ? 'opacity-50' : ''}`}
          >
            <GripVertical className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
            <span className="text-xs font-mono text-slate-400 w-5 shrink-0">{item.position}</span>
            <p className="flex-1 text-sm text-slate-700 dark:text-slate-200 truncate">{item.question}</p>
            <span className="badge-slate text-xs">{item.type}</span>
            <button
              onClick={() => onToggle(item)}
              className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${
                item.is_active
                  ? 'bg-police-600 border-police-600'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
            >
              {item.is_active && <CheckSquare className="w-3 h-3 text-white" />}
            </button>
            <button onClick={() => onDelete(item.id)} className="text-red-400 hover:text-red-600 p-1">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function OfficersTab({ officers, onRoleChange, currentId }: {
  officers: OfficerProfile[]; onRoleChange: (id: string, role: 'officer' | 'admin') => void; currentId?: string;
}) {
  return (
    <div className="space-y-3">
      <p className="section-title">{officers.length} Beamte</p>
      {officers.map(o => (
        <div key={o.id} className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-police-100 dark:bg-police-900/30 flex items-center justify-center font-bold text-police-700 dark:text-police-400 shrink-0">
            {o.full_name.charAt(0)}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm truncate">
              {o.full_name}
              {o.id === currentId && <span className="text-xs text-slate-400 ml-2">(Sie)</span>}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nr. {o.badge_number}{o.rank ? ` · ${o.rank}` : ''}
            </p>
          </div>
          <select
            value={o.role}
            onChange={e => onRoleChange(o.id, e.target.value as 'officer' | 'admin')}
            disabled={o.id === currentId}
            className="input w-28 text-xs py-1.5 min-h-0 h-8"
          >
            <option value="officer">Beamter</option>
            <option value="admin">Admin</option>
          </select>
          {o.role === 'admin' && <Shield className="w-4 h-4 text-police-600 dark:text-police-400 shrink-0" />}
        </div>
      ))}
    </div>
  );
}

// ─── Lizenzverwaltung ───────────────────────────────────────────────────────────

function LicenseTab({ orgSettings, officerCount, unrestricted, showToast, onChanged }: {
  orgSettings: OrgSettings | null;
  officerCount: number;
  unrestricted: boolean;
  showToast: (msg: string, ok?: boolean) => void;
  onChanged: () => Promise<void> | void;
}) {
  const [key, setKey] = useState('');
  const [activating, setActivating] = useState(false);

  const orgIsDemo = !orgSettings || isDemoMode(orgSettings);
  const demo = !unrestricted && orgIsDemo;

  const activate = async () => {
    if (!key.trim()) return;
    setActivating(true);
    const { error } = await activateLicenseKey(key);
    setActivating(false);
    if (error) { showToast(error, false); return; }
    setKey('');
    showToast('Lizenz aktiviert – echte Kontrollen sind jetzt möglich');
    await onChanged();
  };

  const copyKey = () => {
    if (!orgSettings?.license_key) return;
    navigator.clipboard.writeText(orgSettings.license_key);
    showToast('Lizenz-Key kopiert');
  };

  return (
    <div className="space-y-4">
      {/* Status */}
      <div className={`card p-4 border-2 ${demo ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/10' : 'border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-900/10'}`}>
        <div className="flex items-center gap-2 mb-2">
          {demo ? (
            <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-green-600 dark:text-green-400" />
          )}
          <p className={`font-bold text-sm ${demo ? 'text-amber-700 dark:text-amber-400' : 'text-green-700 dark:text-green-400'}`}>
            {demo ? 'Demo-Modus – keine echten Kontrollen möglich' : unrestricted && orgIsDemo ? 'Demo-Konto – uneingeschränkter Zugriff' : 'Lizenz aktiv'}
          </p>
        </div>
        {demo ? (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Ohne gültige Lizenz können nur die vorinstallierten Beispielprotokolle angeschaut werden.
            Neue Kontrollen mit echten Personendaten sind gesperrt, bis ein Lizenz-Key aktiviert wird.
          </p>
        ) : unrestricted && orgIsDemo ? (
          <p className="text-xs text-green-700 dark:text-green-300">
            Dieses Demo-Konto darf unabhängig vom Lizenzstatus der Installation immer alles –
            ideal für Präsentationen und Verkaufsdemos. Die Installation selbst läuft
            weiterhin im Demo-Modus (andere Konten sind gesperrt, bis ein Lizenz-Key aktiviert wird).
          </p>
        ) : (
          <div className="text-xs text-green-700 dark:text-green-300 space-y-1">
            <p>Korps: <strong>{orgSettings?.license_corps_name}</strong></p>
            <p>Tarif: <strong>{LICENSE_PRICING.find(p => p.tier === orgSettings?.license_tier)?.label ?? orgSettings?.license_tier}</strong></p>
            <p>Personenlimit: <strong>{(orgSettings?.license_max_officers ?? 0) >= 999999 ? 'unbeschränkt' : orgSettings?.license_max_officers}</strong> ({officerCount} aktuell registriert)</p>
            <p>Gültig bis: <strong>{formatLicenseDate(orgSettings?.license_expires_at ?? undefined)}</strong></p>
          </div>
        )}
      </div>

      {/* Key-Aktivierung */}
      <div className="card p-4 space-y-3">
        <p className="section-title">Lizenz-Key aktivieren</p>
        <textarea
          className="input font-mono text-xs h-20 py-2 resize-none"
          placeholder="Lizenz-Key einfügen…"
          value={key}
          onChange={e => setKey(e.target.value)}
        />
        <button onClick={activate} className="btn-primary w-full" disabled={activating || !key.trim()}>
          {activating ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
          Aktivieren
        </button>
        {!demo && orgSettings?.license_key && (
          <button onClick={copyKey} className="btn-ghost w-full text-xs text-slate-500 dark:text-slate-400">
            <Copy className="w-3.5 h-3.5" /> Aktuellen Key kopieren
          </button>
        )}
      </div>

      {/* Preistabelle */}
      <div className="card p-4 space-y-3">
        <p className="section-title">Lizenzpreise (Jahreslizenz)</p>
        {LICENSE_PRICING.map(p => (
          <div key={p.tier} className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5">
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{p.label}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">pro Jahr</p>
            </div>
            <p className="text-lg font-bold text-police-700 dark:text-police-400">CHF {p.priceChf}.–</p>
          </div>
        ))}
        <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
          Lizenz erwerben oder verlängern: Kontaktieren Sie Ihren Ansprechpartner für die Beschaffung.
          Nach Zahlungseingang erhalten Sie den Lizenz-Key für Ihr Korps.
        </p>
      </div>
    </div>
  );
}

// ─── Korps-Branding (Logo & Name) ──────────────────────────────────────────────

function OrgTab({ orgSettings, showToast, onChanged }: {
  orgSettings: OrgSettings | null;
  showToast: (msg: string, ok?: boolean) => void;
  onChanged: () => Promise<void> | void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(orgSettings?.org_name ?? 'Kantonspolizei');
  const [logo, setLogo] = useState<string | null>(orgSettings?.logo_data_url ?? null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving]       = useState(false);

  useEffect(() => {
    setName(orgSettings?.org_name ?? 'Kantonspolizei');
    setLogo(orgSettings?.logo_data_url ?? null);
  }, [orgSettings]);

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('Bitte eine Bilddatei auswählen (PNG, JPG, SVG)', false);
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await fileToLogoDataUrl(file);
      setLogo(dataUrl);
      const { error } = await updateOrgSettings({ logo_data_url: dataUrl });
      if (error) throw new Error(error);
      showToast('Logo gespeichert');
      await onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Logo konnte nicht gespeichert werden', false);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const removeLogo = async () => {
    setLogo(null);
    await updateOrgSettings({ logo_data_url: null });
    showToast('Logo entfernt');
    await onChanged();
  };

  const saveName = async () => {
    setSaving(true);
    const { error } = await updateOrgSettings({ org_name: name.trim() || 'Kantonspolizei' });
    setSaving(false);
    if (error) showToast('Fehler beim Speichern', false);
    else { showToast('Name gespeichert'); await onChanged(); }
  };

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-3">
        <p className="section-title">Logo des Korps</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Erscheint im App-Header und im Kopfbereich des generierten Standard-Protokolls
          (nur relevant, solange keine eigene PDF-Vorlage aktiv ist).
        </p>

        {logo ? (
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-xl bg-white border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
              <img src={logo} alt="Korps-Logo" className="max-w-full max-h-full object-contain" />
            </div>
            <div className="flex-1 flex flex-col gap-2">
              <button onClick={() => fileInput.current?.click()} className="btn-secondary text-sm" disabled={uploading}>
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                Ersetzen
              </button>
              <button onClick={removeLogo} className="text-xs text-red-500 hover:text-red-600 text-left">
                Logo entfernen
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => fileInput.current?.click()}
            className="w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-police-400 dark:hover:border-police-600 p-6 flex flex-col items-center gap-2 transition-colors"
            disabled={uploading}
          >
            {uploading ? (
              <Loader2 className="w-6 h-6 text-police-600 animate-spin" />
            ) : (
              <Image className="w-6 h-6 text-police-600 dark:text-police-400" />
            )}
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Logo hochladen</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">PNG, JPG oder SVG</p>
          </button>
        )}

        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
        />
      </div>

      <div className="card p-4 space-y-3">
        <p className="section-title">Name des Korps</p>
        <input
          className="input"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="z.B. Kantonspolizei Appenzell Ausserrhoden"
        />
        <button onClick={saveName} className="btn-primary w-full" disabled={saving}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
          Speichern
        </button>
      </div>
    </div>
  );
}

// ─── PDF-Vorlagen-Verwaltung ───────────────────────────────────────────────────

function TemplateTab({ templates, checklistItems, adminId, showToast, onChanged }: {
  templates: PdfTemplate[];
  checklistItems: ChecklistItem[];
  adminId?: string;
  showToast: (msg: string, ok?: boolean) => void;
  onChanged: () => Promise<void> | void;
}) {
  const mappingOptions = buildMappingOptions(checklistItems);
  const fileInput = useRef<HTMLInputElement>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving]   = useState(false);
  const [pending, setPending] = useState<{
    file: File;
    fields: DetectedPdfField[];
    mapping: Record<string, string>;
  } | null>(null);

  const handleFile = async (file: File) => {
    setParsing(true);
    try {
      const bytes  = await file.arrayBuffer();
      const fields = await listPdfFormFields(bytes);
      if (fields.length === 0) {
        showToast('PDF enthält keine ausfüllbaren Formularfelder', false);
        return;
      }
      const mapping: Record<string, string> = {};
      for (const f of fields) mapping[f.name] = suggestMapping(f.name);
      setPending({ file, fields, mapping });
    } catch {
      showToast('PDF konnte nicht gelesen werden', false);
    } finally {
      setParsing(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const saveTemplate = async () => {
    if (!pending) return;
    setSaving(true);
    try {
      const path = `${crypto.randomUUID()}.pdf`;
      const { error: upErr } = await supabase.storage
        .from('pdf-templates')
        .upload(path, pending.file, { contentType: 'application/pdf' });
      if (upErr) throw new Error(upErr.message);

      // Nur eine Vorlage darf aktiv sein
      await supabase.from('pdf_templates').update({ is_active: false }).eq('is_active', true);

      const { error: insErr } = await supabase.from('pdf_templates').insert({
        name: pending.file.name.replace(/\.pdf$/i, ''),
        storage_path: path,
        field_mappings: pending.mapping,
        is_active: true,
        uploaded_by: adminId,
      });
      if (insErr) throw new Error(insErr.message);

      showToast('Vorlage gespeichert und aktiviert');
      setPending(null);
      await onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Fehler beim Speichern', false);
    } finally {
      setSaving(false);
    }
  };

  const activate = async (tpl: PdfTemplate) => {
    await supabase.from('pdf_templates').update({ is_active: false }).eq('is_active', true);
    const { error } = await supabase.from('pdf_templates').update({ is_active: true }).eq('id', tpl.id);
    if (error) showToast('Fehler beim Aktivieren', false);
    else { showToast(`„${tpl.name}" ist jetzt aktiv`); await onChanged(); }
  };

  const remove = async (tpl: PdfTemplate) => {
    if (!confirm(`Vorlage „${tpl.name}" wirklich löschen?`)) return;
    await supabase.storage.from('pdf-templates').remove([tpl.storage_path]);
    const { error } = await supabase.from('pdf_templates').delete().eq('id', tpl.id);
    if (error) showToast('Fehler beim Löschen', false);
    else { showToast('Vorlage gelöscht'); await onChanged(); }
  };

  const mappedCount = pending
    ? Object.values(pending.mapping).filter(Boolean).length
    : 0;

  return (
    <div className="space-y-4">
      {/* Upload */}
      <div className="card p-4 space-y-3">
        <p className="section-title">Ausfüllbare PDF-Vorlage hochladen</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Die Formularfelder der PDF werden automatisch erkannt und können den
          Protokollfeldern zugeordnet werden. Die aktive Vorlage wird beim
          Abschluss jeder Kontrolle befüllt.
        </p>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
        />
        <button
          onClick={() => fileInput.current?.click()}
          className="btn-secondary w-full"
          disabled={parsing}
        >
          {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {parsing ? 'PDF wird analysiert…' : 'PDF auswählen'}
        </button>
      </div>

      {/* Feld-Zuordnung für neue Vorlage */}
      {pending && (
        <div className="card p-4 space-y-3 border-police-200 dark:border-police-800">
          <div className="flex items-center justify-between">
            <p className="section-title mb-0">Felder zuordnen</p>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {mappedCount}/{pending.fields.length} zugeordnet
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            <FileText className="w-3 h-3 inline mr-1" />
            {pending.file.name} · {pending.fields.length} Formularfelder erkannt
          </p>

          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {pending.fields.map(f => (
              <div key={f.name} className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-mono text-slate-700 dark:text-slate-200 truncate" title={f.name}>{f.name}</p>
                  <p className="text-[10px] text-slate-400">{f.type}</p>
                </div>
                <select
                  className="input w-44 text-xs py-1.5 min-h-0 h-8 shrink-0"
                  value={pending.mapping[f.name] ?? ''}
                  onChange={e => setPending(prev => prev && ({
                    ...prev,
                    mapping: { ...prev.mapping, [f.name]: e.target.value },
                  }))}
                >
                  <option value="">— ignorieren —</option>
                  {mappingOptions.map(af => (
                    <option key={af.key} value={af.key}>{af.label}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-1">
            <button onClick={() => setPending(null)} className="btn-secondary flex-1" disabled={saving}>
              Abbrechen
            </button>
            <button onClick={saveTemplate} className="btn-primary flex-1" disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
              Speichern & aktivieren
            </button>
          </div>
        </div>
      )}

      {/* Vorhandene Vorlagen */}
      <p className="section-title">{templates.length} Vorlage{templates.length !== 1 ? 'n' : ''}</p>
      {templates.length === 0 && !pending && (
        <div className="card p-6 text-center">
          <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Keine Vorlage hinterlegt – Protokolle nutzen das Standard-Layout.
          </p>
        </div>
      )}
      <div className="space-y-2">
        {templates.map(tpl => (
          <div key={tpl.id} className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-police-100 dark:bg-police-900/30 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-police-700 dark:text-police-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm truncate">{tpl.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {Object.values(tpl.field_mappings).filter(Boolean).length} Felder zugeordnet ·{' '}
                {new Date(tpl.created_at).toLocaleDateString('de-CH')}
              </p>
            </div>
            {tpl.is_active ? (
              <span className="text-xs font-semibold text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/30 px-2 py-1 rounded-lg shrink-0">
                Aktiv
              </span>
            ) : (
              <button onClick={() => activate(tpl)} className="btn-secondary text-xs px-3 py-1.5 shrink-0">
                Aktivieren
              </button>
            )}
            <button onClick={() => remove(tpl)} className="text-red-400 hover:text-red-600 p-1 shrink-0">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
