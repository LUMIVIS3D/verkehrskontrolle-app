import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Eye, EyeOff, UserPlus, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const PASSWORD_REGEX = /^(?=.*[0-9])(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{12,}$/;

export default function SignupPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    email: '', password: '', confirmPassword: '',
    badge: '', fullName: '', rank: '', department: '',
  });
  const [showPw, setShowPw]   = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [done, setDone]       = useState(false);

  const pwOk = PASSWORD_REGEX.test(form.password);

  const update = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!pwOk) { setError('Passwort erfüllt nicht die Anforderungen (min. 12 Zeichen, Zahl, Sonderzeichen).'); return; }
    if (form.password !== form.confirmPassword) { setError('Passwörter stimmen nicht überein.'); return; }

    setLoading(true);
    const { error: err } = await signUp(form.email, form.password, form.badge, form.fullName, form.rank, form.department);
    setLoading(false);

    if (err) { setError(err); return; }
    setDone(true);
  };

  if (done) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mb-4">
          <CheckCircle2 className="w-9 h-9 text-green-600 dark:text-green-400" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-2">Konto erstellt</h2>
        <p className="text-slate-500 dark:text-slate-400 text-sm max-w-xs mb-6">
          Ihr Konto wurde erfolgreich angelegt. Sie erhalten eine Bestätigungs-E-Mail.
        </p>
        <button onClick={() => navigate('/login')} className="btn-primary">
          Zur Anmeldung
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 pb-12">
      <div className="bg-police-800 dark:bg-slate-950 px-6 pt-12 pb-10 text-white">
        <div className="flex items-center gap-3 mb-4">
          <ShieldCheck className="w-8 h-8 text-police-300" />
          <h1 className="text-xl font-bold">Registrierung</h1>
        </div>
        <p className="text-police-200 text-sm">Neues Beamten-Konto erstellen</p>
      </div>

      <div className="px-4 -mt-4">
        <div className="card p-6 max-w-sm mx-auto shadow-xl">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-3">
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
              <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
            </div>
          )}

          <form onSubmit={submit} className="space-y-4">
            <p className="section-title">Persönliche Angaben</p>

            <div>
              <label className="label">Vollständiger Name *</label>
              <input className="input" type="text" placeholder="Max Mustermann" value={form.fullName} onChange={update('fullName')} required />
            </div>
            <div>
              <label className="label">Dienstnummer (Badge) *</label>
              <input className="input" type="text" placeholder="KP-12345" value={form.badge} onChange={update('badge')} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Dienstgrad</label>
                <input className="input" type="text" placeholder="Korporal" value={form.rank} onChange={update('rank')} />
              </div>
              <div>
                <label className="label">Abteilung</label>
                <input className="input" type="text" placeholder="Verkehr" value={form.department} onChange={update('department')} />
              </div>
            </div>

            <p className="section-title pt-2">Zugangsdaten</p>

            <div>
              <label className="label">Dienst-E-Mail *</label>
              <input className="input" type="email" placeholder="vorname.nachname@police.ch" value={form.email} onChange={update('email')} autoComplete="email" required />
            </div>
            <div>
              <label className="label">Passwort *</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  className="input pr-12"
                  placeholder="Min. 12 Zeichen, Zahl, Sonderzeichen"
                  value={form.password}
                  onChange={update('password')}
                  autoComplete="new-password"
                  required
                />
                <button type="button" onClick={() => setShowPw(s => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" tabIndex={-1}>
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {form.password && (
                <p className={`text-xs mt-1 ${pwOk ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>
                  {pwOk ? '✓ Passwort sicher' : '✗ Min. 12 Zeichen, mind. 1 Zahl & 1 Sonderzeichen erforderlich'}
                </p>
              )}
            </div>
            <div>
              <label className="label">Passwort bestätigen *</label>
              <input
                type="password"
                className="input"
                placeholder="Passwort wiederholen"
                value={form.confirmPassword}
                onChange={update('confirmPassword')}
                autoComplete="new-password"
                required
              />
            </div>

            <button type="submit" className="btn-primary w-full mt-2" disabled={loading}>
              {loading ? <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <UserPlus className="w-4 h-4" />}
              Konto erstellen
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400 mt-5">
            Bereits registriert?{' '}
            <Link to="/login" className="text-police-700 dark:text-police-400 font-medium hover:underline">Anmelden</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
