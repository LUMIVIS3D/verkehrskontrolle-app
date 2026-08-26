import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, AlertCircle, Smartphone } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { verifyTotpToken } from '../lib/totp';
import { supabase } from '../lib/supabase';

export default function TwoFactorVerifyPage() {
  const { profile, completeTotpVerification, signOut } = useAuth();
  const navigate = useNavigate();

  const [code, setCode]       = useState(['', '', '', '', '', '']);
  const [error, setError]     = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const handleDigit = (idx: number, val: string) => {
    if (!/^\d?$/.test(val)) return;
    const next = [...code];
    next[idx] = val;
    setCode(next);
    if (val && idx < 5) inputs.current[idx + 1]?.focus();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !code[idx] && idx > 0) {
      inputs.current[idx - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      setCode(pasted.split(''));
      inputs.current[5]?.focus();
    }
  };

  const verify = async () => {
    const token = code.join('');
    if (token.length !== 6) return;
    if (!profile?.totp_secret) { setError('Kein TOTP-Secret konfiguriert.'); return; }

    setLoading(true);
    setError(null);

    const valid = verifyTotpToken(profile.totp_secret, token);
    if (!valid) {
      setLoading(false);
      setError('Ungültiger Code. Bitte erneut versuchen.');
      setCode(['', '', '', '', '', '']);
      inputs.current[0]?.focus();
      return;
    }

    // Log the successful 2FA verification
    await supabase.from('audit_logs').insert({
      officer_id: profile.id,
      action: 'totp_verified',
      metadata: { timestamp: new Date().toISOString() },
    });

    completeTotpVerification();
    navigate('/dashboard', { replace: true });
  };

  const cancel = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-police-100 dark:bg-police-900/30 flex items-center justify-center mx-auto mb-4">
            <Smartphone className="w-8 h-8 text-police-700 dark:text-police-400" />
          </div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Zwei-Faktor-Authentifizierung</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-2">
            Geben Sie den 6-stelligen Code aus Ihrer Authenticator-App ein.
          </p>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-3">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
            <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
          </div>
        )}

        <div className="card p-6">
          <div className="flex gap-2 justify-center mb-6" onPaste={handlePaste}>
            {code.map((d, i) => (
              <input
                key={i}
                ref={el => { inputs.current[i] = el; }}
                type="text"
                inputMode="numeric"
                pattern="\d"
                maxLength={1}
                value={d}
                onChange={e => handleDigit(i, e.target.value)}
                onKeyDown={e => handleKeyDown(i, e)}
                className="w-11 h-14 text-center text-xl font-bold rounded-xl border-2 border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-police-600 focus:outline-none focus:ring-2 focus:ring-police-600/20 transition-all"
              />
            ))}
          </div>

          <button
            onClick={verify}
            className="btn-primary w-full"
            disabled={loading || code.join('').length !== 6}
          >
            {loading ? (
              <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            Bestätigen
          </button>

          <button onClick={cancel} className="btn-ghost w-full mt-2 text-sm">
            Abbrechen & Abmelden
          </button>
        </div>

        <p className="text-center text-xs text-slate-400 dark:text-slate-600 mt-4">
          Authenticator-App (z.B. Google Authenticator, Authy)
        </p>
      </div>
    </div>
  );
}
