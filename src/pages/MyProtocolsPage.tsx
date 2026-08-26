import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  FileText, Download, Send, Printer, AlertCircle,
  Loader2, Clock, CheckCircle2, Search, Eye,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase, type Protocol, type OfficerProfile } from '../lib/supabase';
import { isDemoAccount } from '../lib/demo';
import CountdownBadge from '../components/CountdownBadge';
import EmailPreviewModal from '../components/EmailPreviewModal';

interface ChecklistItem { id: string; position: number; question: string; type: string; is_active: boolean; }

export default function MyProtocolsPage() {
  const { profile, user } = useAuth();
  const location    = useLocation();
  const newId       = (location.state as { newId?: string })?.newId;

  const [protocols, setProtocols]     = useState<Protocol[]>([]);
  const [checklist, setChecklist]     = useState<ChecklistItem[]>([]);
  const [loading, setLoading]         = useState(true);
  const [search, setSearch]           = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toast, setToast]             = useState<{ msg: string; ok: boolean } | null>(null);

  // Demo email preview
  const [previewProtocol, setPreviewProtocol] = useState<Protocol | null>(null);

  // Hidden iframe for printing
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => { loadData(); }, []);

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    const [{ data: protos }, { data: cl }] = await Promise.all([
      supabase
        .from('protocols')
        .select('*')
        .eq('officer_id', profile?.id ?? '')
        .is('deleted_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false }),
      supabase.from('checklist_items').select('*').eq('is_active', true).order('position'),
    ]);
    setProtocols((protos ?? []) as Protocol[]);
    setChecklist((cl ?? []) as ChecklistItem[]);
    setLoading(false);
  };

  const previewPdf = async (p: Protocol) => {
    if (!profile) return;
    setActionLoading(p.id + '-preview');
    try {
      const { generateProtocolPdf } = await import('../lib/pdf-generator');
      const bytes = await generateProtocolPdf(p, profile as OfficerProfile, checklist as never);
      const blob  = new Blob([bytes], { type: 'application/pdf' });
      const url   = URL.createObjectURL(blob);
      window.open(url, '_blank');
      // Revoke after short delay so the tab can load it
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch { showToast('Fehler beim Generieren der Vorschau', false); }
    setActionLoading(null);
  };

  const downloadPdf = async (p: Protocol) => {
    if (!profile) return;
    setActionLoading(p.id + '-dl');
    try {
      const { generateProtocolPdf } = await import('../lib/pdf-generator');
      const bytes = await generateProtocolPdf(p, profile as OfficerProfile, checklist as never);
      const blob  = new Blob([bytes], { type: 'application/pdf' });
      const url   = URL.createObjectURL(blob);
      const a     = document.createElement('a');
      a.href      = url;
      a.download  = `Protokoll_${p.id.slice(-8)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      await supabase.from('audit_logs').insert({ officer_id: profile.id, action: 'protocol_downloaded', protocol_id: p.id, metadata: {} });
      showToast('PDF heruntergeladen');
    } catch { showToast('Fehler beim Erstellen des PDFs', false); }
    setActionLoading(null);
  };

  const printProtocol = async (p: Protocol) => {
    if (!profile) return;
    setActionLoading(p.id + '-print');
    try {
      const { generateProtocolPdf } = await import('../lib/pdf-generator');
      const bytes = await generateProtocolPdf(p, profile as OfficerProfile, checklist as never);
      const blob  = new Blob([bytes], { type: 'application/pdf' });
      const url   = URL.createObjectURL(blob);

      // Use a hidden iframe so the browser prints the actual PDF
      if (printFrameRef.current) {
        document.body.removeChild(printFrameRef.current);
      }
      const iframe = document.createElement('iframe');
      iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;';
      iframe.src = url;
      iframe.onload = () => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      };
      document.body.appendChild(iframe);
      printFrameRef.current = iframe;

      await supabase.from('audit_logs').insert({ officer_id: profile.id, action: 'protocol_printed', protocol_id: p.id, metadata: {} });
    } catch { showToast('Fehler beim Drucken', false); }
    setActionLoading(null);
  };

  const resendEmail = async (p: Protocol) => {
    // Demo mode: show in-app preview instead of real send
    if (isDemoAccount(user?.email ?? null)) {
      setPreviewProtocol(p);
      return;
    }

    setActionLoading(p.id + '-send');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-protocol`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session?.access_token ?? import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify({ protocolId: p.id }),
        }
      );
      if (!res.ok) throw new Error('Sendefehler');
      await supabase.from('audit_logs').insert({ officer_id: profile!.id, action: 'protocol_resent', protocol_id: p.id, metadata: {} });
      showToast('Protokoll erneut gesendet');
      loadData();
    } catch { showToast('Fehler beim Senden', false); }
    setActionLoading(null);
  };

  const handleEmailSent = (p: Protocol) => {
    setPreviewProtocol(null);
    showToast('E-Mail gesendet (Demo-Modus)');
    // Update local state to reflect sent status
    setProtocols(prev => prev.map(pr => pr.id === p.id ? { ...pr, status: 'sent', email_sent: true } : pr));
  };

  const filtered = protocols.filter(p => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      p.license_plate?.toLowerCase().includes(q) ||
      p.person_last_name?.toLowerCase().includes(q) ||
      p.person_first_name?.toLowerCase().includes(q) ||
      p.stop_date?.includes(q)
    );
  });

  const statusMap: Record<string, { label: string; cls: string; icon: React.ElementType }> = {
    draft:     { label: 'Entwurf',       cls: 'badge-slate', icon: Clock },
    completed: { label: 'Abgeschlossen', cls: 'badge-blue',  icon: CheckCircle2 },
    sent:      { label: 'Gesendet',      cls: 'badge-green', icon: Send },
  };

  return (
    <div className="px-4 pt-6 pb-4 max-w-lg mx-auto">
      {previewProtocol && profile && (
        <EmailPreviewModal
          protocol={previewProtocol}
          officer={profile as OfficerProfile}
          checklistItems={checklist as never}
          recipientEmail={user?.email ?? 'demo@polizei-demo.ch'}
          onClose={() => setPreviewProtocol(null)}
          onSent={() => handleEmailSent(previewProtocol)}
        />
      )}
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl px-4 py-3 shadow-lg text-sm font-medium text-white transition-all ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Meine Protokolle</h1>
        <span className="badge-blue">{protocols.length}</span>
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          className="input pl-10"
          placeholder="Suchen nach Kennzeichen, Name…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => <div key={i} className="card h-32 animate-pulse bg-slate-100 dark:bg-slate-700" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-12 text-center">
          <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <p className="font-medium text-slate-600 dark:text-slate-300 mb-1">
            {search ? 'Keine Treffer' : 'Keine Protokolle'}
          </p>
          <p className="text-sm text-slate-400 dark:text-slate-500">
            {search ? 'Suchbegriff anpassen' : 'Starten Sie eine neue Verkehrskontrolle'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(p => {
            const s    = statusMap[p.status] ?? statusMap.completed;
            const isNew = p.id === newId;
            return (
              <div
                key={p.id}
                className={`card p-4 ${isNew ? 'ring-2 ring-police-600 dark:ring-police-500' : ''}`}
              >
                {isNew && (
                  <div className="flex items-center gap-1.5 mb-2">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    <span className="text-xs font-semibold text-green-600 dark:text-green-400">Neues Protokoll erstellt</span>
                  </div>
                )}

                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                      {p.license_plate || '—'} · {[p.person_first_name, p.person_last_name].filter(Boolean).join(' ') || 'Unbekannt'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {p.stop_date} um {p.stop_time?.slice(0, 5)}
                      {p.vehicle_make && ` · ${p.vehicle_make} ${p.vehicle_model ?? ''}`}
                    </p>
                  </div>
                  <span className={s.cls}>{s.label}</span>
                </div>

                {p.is_violation && (
                  <div className="mb-2 flex items-center gap-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 px-2.5 py-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                    <span className="text-xs font-medium text-red-700 dark:text-red-300">Widerhandlung protokolliert</span>
                  </div>
                )}

                <CountdownBadge expiresAt={p.expires_at} className="mb-3" />

                {/* Action buttons — 2-row layout on small screens */}
                <div className="grid grid-cols-2 gap-2">
                  <ActionBtn
                    icon={Eye}
                    label="Vorschau"
                    loading={actionLoading === p.id + '-preview'}
                    onClick={() => previewPdf(p)}
                  />
                  <ActionBtn
                    icon={Download}
                    label="Download"
                    loading={actionLoading === p.id + '-dl'}
                    onClick={() => downloadPdf(p)}
                  />
                  <ActionBtn
                    icon={Send}
                    label="Senden"
                    loading={actionLoading === p.id + '-send'}
                    onClick={() => resendEmail(p)}
                  />
                  <ActionBtn
                    icon={Printer}
                    label="Drucken"
                    loading={actionLoading === p.id + '-print'}
                    onClick={() => printProtocol(p)}
                  />
                </div>

                <p className="text-xs text-slate-400 dark:text-slate-500 mt-2 font-mono">
                  Nr. {p.id.slice(-8).toUpperCase()}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-xs text-center text-slate-400 dark:text-slate-600 mt-6">
        Protokolle werden nach 72 Stunden automatisch und unwiderruflich gelöscht.
        <br />
        Konform mit dem Schweizer revDSG.
      </p>
    </div>
  );
}

function ActionBtn({ icon: Icon, label, loading, onClick }: {
  icon: React.ElementType; label: string; loading: boolean; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-medium border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
    >
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icon className="w-3.5 h-3.5" />}
      {label}
    </button>
  );
}
