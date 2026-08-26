import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, Shield, Smartphone, Save,
  CheckCircle2, AlertCircle, Loader2, QrCode,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { generateTotpSecret, verifyTotpToken } from '../lib/totp';

export default function SettingsPage() {
  const { profile, user, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'profile' | 'security'>('profile');
  const [form, setForm] = useState({
    full_name:   profile?.full_name   ?? '',
    badge_number: profile?.badge_number ?? '',
    rank:        profile?.rank        ?? '',
    department:  profile?.department  ?? '',
  });
  const [saving, setSaving]     = useState(false);
  const [toast, setToast]       = useState<{ msg: string; ok: boolean } | null>(null);

  // TOTP setup
  const [totpState, setTotpState] = useState<{ secret: string; uri: string } | null>(null);
  const [totpCode, setTotpCode]   = useState('');
  const [totpLoading, setTotpLoading] = useState(false);

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  };

  const saveProfile = async () => {
    if (!profile) return;
    setSaving(true);
    const { error } = await supabase.from('officer_profiles').update({
      full_name:    form.full_name.trim(),
      badge_number: form.badge_number.trim(),
      rank:         form.rank.trim() || null,
      department:   form.department.trim() || null,
      updated_at:   new Date().toISOString(),
    }).eq('id', profile.id);
    setSaving(false);
    if (error) { showToast('Fehler beim Speichern', false); return; }
    await refreshProfile();
    showToast('Profil gespeichert');
  };

  const initTotpSetup = () => {
    const data = generateTotpSecret(profile?.full_name ?? 'Officer');
    setTotpState(data);
    setTotpCode('');
  };

  const confirmTotp = async () => {
    if (!totpState || !profile) return;
    setTotpLoading(true);
    const valid = verifyTotpToken(totpState.secret, totpCode);
    if (!valid) {
      setTotpLoading(false);
      showToast('Ungültiger Code', false);
      return;
    }
    const { error } = await supabase.from('officer_profiles').update({
      totp_secret:  totpState.secret,
      totp_enabled: true,
    }).eq('id', profile.id);
    setTotpLoading(false);
    if (error) { showToast('Fehler beim Aktivieren', false); return; }
    await refreshProfile();
    setTotpState(null);
    showToast('Zwei-Faktor-Authentifizierung aktiviert');
  };

  const disableTotp = async () => {
    if (!profile || !confirm('2FA wirklich deaktivieren?')) return;
    await supabase.from('officer_profiles').update({ totp_secret: null, totp_enabled: false }).eq('id', profile.id);
    await refreshProfile();
    showToast('2FA deaktiviert');
  };

  return (
    <div className="px-4 pt-6 pb-6 max-w-lg mx-auto">
      {toast && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl px-4 py-3 shadow-lg text-sm font-medium text-white ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(-1)} className="p-2 -ml-2 btn-ghost rounded-xl">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Einstellungen</h1>
      </div>

      <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-6">
        {([['profile', 'Profil'], ['security', 'Sicherheit']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex-1 rounded-lg py-2 text-sm font-medium transition-all ${
              tab === key
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="space-y-4">
          {/* Avatar */}
          <div className="card p-4 flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-police-700 flex items-center justify-center text-white text-2xl font-bold shrink-0">
              {profile?.full_name?.charAt(0) ?? '?'}
            </div>
            <div>
              <p className="font-bold text-slate-800 dark:text-slate-100">{profile?.full_name}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">{user?.email}</p>
              <span className={`badge mt-1 ${profile?.role === 'admin' ? 'badge-red' : 'badge-blue'}`}>
                {profile?.role === 'admin' ? 'Administrator' : 'Beamter/in'}
              </span>
            </div>
          </div>

          <div className="card p-4 space-y-4">
            <p className="section-title">Persönliche Angaben</p>
            {([
              ['Vollständiger Name', 'full_name', 'text', 'Max Mustermann'],
              ['Dienstnummer', 'badge_number', 'text', 'KP-12345'],
              ['Dienstgrad', 'rank', 'text', 'Korporal'],
              ['Abteilung', 'department', 'text', 'Verkehrspolizei'],
            ] as const).map(([label, key, type, placeholder]) => (
              <div key={key}>
                <label className="label">{label}</label>
                <input
                  className="input"
                  type={type}
                  placeholder={placeholder}
                  value={form[key as keyof typeof form]}
                  onChange={e => setForm(prev => ({ ...prev, [key]: e.target.value }))}
                />
              </div>
            ))}

            <button onClick={saveProfile} className="btn-primary w-full" disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Speichern
            </button>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="space-y-4">
          {/* 2FA */}
          <div className="card p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-police-100 dark:bg-police-900/30 flex items-center justify-center">
                <Shield className="w-5 h-5 text-police-700 dark:text-police-400" />
              </div>
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm">Zwei-Faktor-Authentifizierung</p>
                <p className={`text-xs font-medium ${profile?.totp_enabled ? 'text-green-600 dark:text-green-400' : 'text-slate-400'}`}>
                  {profile?.totp_enabled ? '✓ Aktiv' : 'Nicht aktiv'}
                </p>
              </div>
            </div>

            {!profile?.totp_enabled && !totpState && (
              <button onClick={initTotpSetup} className="btn-primary w-full text-sm">
                <Smartphone className="w-4 h-4" /> 2FA einrichten
              </button>
            )}

            {totpState && (
              <div className="space-y-3">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-700 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <QrCode className="w-4 h-4 text-police-600 dark:text-police-400" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">TOTP Secret</p>
                  </div>
                  <p className="font-mono text-xs text-slate-600 dark:text-slate-300 break-all select-all bg-white dark:bg-slate-800 rounded-lg p-2">
                    {totpState.secret}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">
                    Diesen Code in Ihre Authenticator-App (Google Authenticator, Authy) eingeben.
                  </p>
                </div>
                <div>
                  <label className="label">Verifizierungscode (6-stellig)</label>
                  <input
                    className="input font-mono text-center text-lg tracking-widest"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="000000"
                    value={totpCode}
                    onChange={e => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setTotpState(null)} className="btn-secondary flex-1 text-sm">Abbrechen</button>
                  <button onClick={confirmTotp} className="btn-primary flex-1 text-sm" disabled={totpLoading || totpCode.length !== 6}>
                    {totpLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    Bestätigen
                  </button>
                </div>
              </div>
            )}

            {profile?.totp_enabled && !totpState && (
              <button onClick={disableTotp} className="btn-danger w-full text-sm">
                2FA deaktivieren
              </button>
            )}
          </div>

          <div className="card p-4">
            <p className="section-title">Sitzung</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Automatische Abmeldung nach <span className="font-semibold">10 Minuten</span> Inaktivität.
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
              Angemeldet als: {user?.email}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
