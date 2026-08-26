import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, Eye, EyeOff, LogIn, AlertCircle, FlaskConical } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DEMO_CREDENTIALS } from '../lib/demo';

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } })?.from?.pathname ?? '/dashboard';

  const [email, setEmail]     = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw]   = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const fillDemo = async () => {
    setError(null);
    const { email: e, password: p } = DEMO_CREDENTIALS.officer;
    setEmail(e);
    setPassword(p);
    setLoading(true);
    const { error: err, needsTotp } = await signIn(e, p);
    setLoading(false);
    if (err) { setError(err); return; }
    if (needsTotp) { navigate('/totp-verify', { replace: true }); return; }
    navigate(from, { replace: true });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error: err, needsTotp } = await signIn(email, password);
    setLoading(false);
    if (err) { setError(err); return; }
    if (needsTotp) { navigate('/totp-verify', { replace: true }); return; }
    navigate(from, { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col">
      {/* Hero header */}
      <div className="bg-police-800 dark:bg-slate-950 px-6 pt-16 pb-12 text-white text-center">
        <div className="w-16 h-16 rounded-2xl bg-police-600 flex items-center justify-center mx-auto mb-4 shadow-xl">
          <ShieldCheck className="w-9 h-9 text-white" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Verkehrskontrolle</h1>
        <p className="text-police-200 text-sm mt-1">Kantonspolizei – Digitales Protokollsystem</p>
      </div>

      {/* Form card */}
      <div className="flex-1 px-4 -mt-6">
        <div className="card p-6 max-w-sm mx-auto shadow-xl">
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">Anmelden</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
            Nur für autorisiertes Polizeipersonal
          </p>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-3">
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
              <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
            </div>
          )}

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label">Dienst-E-Mail</label>
              <input
                type="email"
                className="input"
                placeholder="vorname.nachname@police.ch"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
            <div>
              <label className="label">Passwort</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  className="input pr-12"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw(s => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  tabIndex={-1}
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary w-full mt-2" disabled={loading}>
              {loading ? (
                <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              Anmelden
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400 mt-6">
            Noch kein Konto?{' '}
            <Link to="/signup" className="text-police-700 dark:text-police-400 font-medium hover:underline">
              Registrieren
            </Link>
          </p>

          {/* ── Demo-Login ── */}
          <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-700">
            <button
              type="button"
              onClick={fillDemo}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/30 active:scale-[0.98] text-amber-700 dark:text-amber-400 py-3 text-sm font-semibold transition-all disabled:opacity-50"
            >
              <FlaskConical className="w-4 h-4" />
              Demo-Login (Nur für Testzwecke)
            </button>
            <p className="text-center text-xs text-slate-400 dark:text-slate-500 mt-2">
              Meldet sich als <code className="font-mono">test@polizei-demo.ch</code> an –&nbsp;kein echtes Konto erforderlich
            </p>
          </div>
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-slate-400 dark:text-slate-600 mt-6 px-4">
          Zugang nur für autorisiertes Personal. Alle Zugriffe werden protokolliert.
          <br />
          <Link to="/datenschutz" className="hover:underline">Datenschutzerklärung</Link>
        </p>
      </div>
    </div>
  );
}
