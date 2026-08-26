import { useEffect, useRef, useState } from 'react';
import { X, Download, Mail, Send, CheckCircle2, AlertCircle, Loader2, FileText } from 'lucide-react';
import type { Protocol, OfficerProfile, ChecklistItem } from '../lib/supabase';

interface Props {
  protocol: Protocol;
  officer: OfficerProfile;
  checklistItems: ChecklistItem[];
  recipientEmail: string;
  onClose: () => void;
  /** Called after the simulated send succeeds (or a real send if wired up). */
  onSent?: () => void;
}

/**
 * Sends the protocol email.
 * In demo mode this just simulates a 1.5s delay.
 * To wire up real Resend sending, replace this single function.
 */
async function sendProtocolEmail(_protocolId: string, _recipientEmail: string): Promise<void> {
  // Real implementation: POST to edge function with auth header
  // const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-protocol`, {
  //   method: 'POST',
  //   headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  //   body: JSON.stringify({ protocolId: _protocolId }),
  // });
  // if (!res.ok) throw new Error('Sendefehler');
  await new Promise(resolve => setTimeout(resolve, 1500));
}

export default function EmailPreviewModal({ protocol, officer, checklistItems, recipientEmail, onClose, onSent }: Props) {
  const [pdfUrl, setPdfUrl]       = useState<string | null>(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [sending, setSending]     = useState(false);
  const [sent, setSent]           = useState(false);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { generateProtocolPdf } = await import('../lib/pdf-generator');
        const bytes = await generateProtocolPdf(protocol, officer, checklistItems);
        if (cancelled) return;
        const blob  = new Blob([bytes], { type: 'application/pdf' });
        const url   = URL.createObjectURL(blob);
        urlRef.current = url;
        setPdfUrl(url);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'PDF-Fehler');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  const download = () => {
    if (!pdfUrl) return;
    const a = document.createElement('a');
    a.href     = pdfUrl;
    a.download = `Protokoll_${protocol.id.slice(-8).toUpperCase()}.pdf`;
    a.click();
  };

  const handleSend = async () => {
    setSending(true);
    try {
      await sendProtocolEmail(protocol.id, recipientEmail);
      setSent(true);
      setTimeout(() => {
        onSent?.();
        onClose();
      }, 1200);
    } catch {
      setError('Fehler beim Senden der E-Mail');
    } finally {
      setSending(false);
    }
  };

  const protNum = protocol.id.slice(-8).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/60 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget && !sending) onClose(); }}
    >
      <div className="m-auto w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-700 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-slate-800 dark:text-slate-100 text-sm">E-Mail-Vorschau (Demo-Modus)</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              An: <span className="font-medium">{recipientEmail}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={sending}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sent success overlay */}
        {sent && (
          <div className="mx-5 mt-4 flex items-center gap-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 px-4 py-3 shrink-0">
            <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 shrink-0" />
            <p className="text-sm font-semibold text-green-700 dark:text-green-300">E-Mail gesendet (Demo-Modus)</p>
          </div>
        )}

        {/* Demo banner (hidden once sent) */}
        {!sent && (
          <div className="mx-5 mt-4 flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 px-4 py-3 shrink-0">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-700 dark:text-amber-300">
              <strong>Demo-Modus:</strong> Es wird <strong>keine</strong> echte E-Mail gesendet.
              Klicken Sie auf &ldquo;Senden&rdquo; um den Ablauf zu simulieren.
            </p>
          </div>
        )}

        {/* Simulated email body */}
        <div className="mx-5 mt-4 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0">
          <div className="bg-slate-50 dark:bg-slate-800 px-4 py-3 border-b border-slate-200 dark:border-slate-700 space-y-1 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex gap-2"><span className="font-medium w-14">Von:</span> <span>noreply@police.ch</span></div>
            <div className="flex gap-2"><span className="font-medium w-14">An:</span>  <span>{recipientEmail}</span></div>
            <div className="flex gap-2">
              <span className="font-medium w-14">Betreff:</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Verkehrskontroll-Protokoll Nr. {protNum} vom {protocol.stop_date}
              </span>
            </div>
          </div>
          <div className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300 space-y-2">
            <p>Guten Tag {officer.full_name},</p>
            <p>anbei das Protokoll der Verkehrskontrolle vom {protocol.stop_date}.</p>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-700 px-3 py-2 text-xs space-y-1">
              <p><span className="font-medium">Kennzeichen:</span> {protocol.license_plate || '—'}</p>
              <p><span className="font-medium">Person:</span> {[protocol.person_first_name, protocol.person_last_name].filter(Boolean).join(' ') || '—'}</p>
              <p><span className="font-medium">Standort:</span> {protocol.gps_address || '—'}</p>
              {protocol.is_violation && (
                <p className="font-semibold text-red-600 dark:text-red-400">Widerhandlung: protokolliert</p>
              )}
            </div>
            <p className="text-slate-400 dark:text-slate-500 italic text-xs">
              Dieses Protokoll wird nach 72 Stunden automatisch gelöscht.
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <FileText className="w-3.5 h-3.5" />
              <span>Anhang: Protokoll_{protNum}.pdf</span>
            </div>
          </div>
        </div>

        {/* PDF preview */}
        <div className="flex-1 overflow-auto min-h-0 mx-5 mt-4 mb-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex flex-col" style={{ minHeight: 200 }}>
          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 py-12">
              <Loader2 className="w-8 h-8 animate-spin text-police-600 dark:text-police-400" />
              <span className="text-sm text-slate-500 dark:text-slate-400">PDF wird generiert…</span>
            </div>
          )}
          {error && !loading && (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center px-4">
              <AlertCircle className="w-8 h-8 text-red-400" />
              <p className="text-sm text-slate-600 dark:text-slate-300">{error}</p>
            </div>
          )}
          {pdfUrl && !loading && (
            <object
              data={pdfUrl}
              type="application/pdf"
              className="w-full flex-1"
              style={{ minHeight: 260 }}
            >
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center px-4">
                <FileText className="w-10 h-10 text-slate-400 dark:text-slate-500" />
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  PDF-Vorschau nicht verfügbar.<br />
                  Bitte herunterladen.
                </p>
              </div>
            </object>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex gap-2 px-5 py-4 shrink-0 border-t border-slate-100 dark:border-slate-700">
          <button onClick={onClose} disabled={sending} className="btn-secondary flex-1 text-sm">
            Schliessen
          </button>
          <button onClick={download} disabled={!pdfUrl || sending} className="btn-secondary flex-none px-3 text-sm">
            <Download className="w-4 h-4" />
          </button>
          <button
            onClick={handleSend}
            disabled={!pdfUrl || sending || sent}
            className="btn-primary flex-1 text-sm"
          >
            {sending
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Senden…</>
              : sent
                ? <><CheckCircle2 className="w-4 h-4" /> Gesendet</>
                : <><Send className="w-4 h-4" /> Per E-Mail senden</>
            }
          </button>
        </div>
      </div>
    </div>
  );
}
