import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck, Plus, FileText, Clock, CheckCircle2,
  MapPin, AlertTriangle, WifiOff,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useControl } from '../contexts/ControlContext';
import { supabase, type Protocol } from '../lib/supabase';
import CountdownBadge from '../components/CountdownBadge';

export default function DashboardPage() {
  const { user, profile } = useAuth();
  const { resetDraft } = useControl();
  const navigate = useNavigate();
  const [protocols, setProtocols]   = useState<Protocol[]>([]);
  const [loading, setLoading]       = useState(true);
  const [online, setOnline]         = useState(navigator.onLine);

  useEffect(() => {
    const h = () => setOnline(navigator.onLine);
    window.addEventListener('online', h);
    window.addEventListener('offline', h);
    return () => { window.removeEventListener('online', h); window.removeEventListener('offline', h); };
  }, []);

  const loadProtocols = async (userId: string) => {
    setLoading(true);
    const { data, error } = await supabase
      .from('protocols')
      .select('*')
      .eq('officer_id', userId)
      .is('deleted_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(5);
    if (error) {
      console.error('[Dashboard] Error loading protocols:', error.message);
    }
    setProtocols((data ?? []) as Protocol[]);
    setLoading(false);
  };

  useEffect(() => {
    if (user?.id) {
      loadProtocols(user.id);
    } else {
      setProtocols([]);
      setLoading(false);
    }
  }, [user?.id]);

  const startNewControl = () => {
    resetDraft();
    navigate('/kontrolle/neu');
  };

  const activeCount = protocols.length;
  const today = new Date().toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="px-4 pt-6 pb-4 max-w-lg mx-auto space-y-6">
      {/* Greeting */}
      <div>
        <p className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wider">{today}</p>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-0.5">
          Guten Tag, {profile?.full_name?.split(' ')[0] ?? 'Beamter'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Dienstnummer {profile?.badge_number ?? '—'}{profile?.rank ? ` · ${profile.rank}` : ''}
        </p>
      </div>

      {/* Offline banner */}
      {!online && (
        <div className="flex items-center gap-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 px-4 py-3">
          <WifiOff className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">Offline-Modus</p>
            <p className="text-xs text-amber-600 dark:text-amber-400">Kontrollen werden lokal gespeichert und beim nächsten Verbindungsaufbau synchronisiert.</p>
          </div>
        </div>
      )}

      {/* Main CTA */}
      <button
        onClick={startNewControl}
        className="w-full rounded-2xl bg-police-700 hover:bg-police-800 active:scale-[0.98] text-white p-5 flex items-center gap-4 transition-all shadow-lg shadow-police-700/30"
      >
        <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
          <Plus className="w-7 h-7" />
        </div>
        <div className="text-left">
          <p className="font-bold text-lg leading-tight">Neue Kontrolle</p>
          <p className="text-police-200 text-sm">Verkehrskontrolle starten</p>
        </div>
        <div className="ml-auto">
          <ShieldCheck className="w-6 h-6 text-police-300" />
        </div>
      </button>

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard icon={FileText} label="Aktive Protokolle" value={activeCount} color="blue" />
        <StatCard icon={CheckCircle2} label="Heute abgeschlossen" value={protocols.filter(p => p.status === 'sent' && p.created_at.startsWith(new Date().toISOString().slice(0,10))).length} color="green" />
        <StatCard icon={Clock} label="Letzte Kontrolle" value={protocols[0] ? protocols[0].stop_time?.slice(0,5) ?? '—' : '—'} color="amber" small />
      </div>

      {/* Recent protocols */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <p className="section-title mb-0">Aktive Protokolle</p>
          <button onClick={() => navigate('/protokolle')} className="text-xs text-police-600 dark:text-police-400 hover:underline font-medium">
            Alle anzeigen
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1,2].map(i => <div key={i} className="card h-20 animate-pulse bg-slate-100 dark:bg-slate-700" />)}
          </div>
        ) : protocols.length === 0 ? (
          <div className="card p-8 text-center">
            <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-slate-500 dark:text-slate-400 text-sm">Keine aktiven Protokolle</p>
          </div>
        ) : (
          <div className="space-y-3">
            {protocols.slice(0, 4).map(p => (
              <ProtocolCard key={p.id} protocol={p} onClick={() => navigate('/protokolle')} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color, small }: {
  icon: React.ElementType; label: string; value: number | string; color: string; small?: boolean;
}) {
  const colors: Record<string, string> = {
    blue:  'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300',
    green: 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300',
    amber: 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300',
  };
  return (
    <div className="card p-3 flex flex-col gap-1">
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${colors[color]}`}>
        <Icon className="w-4 h-4" />
      </div>
      <p className={`font-bold ${small ? 'text-base' : 'text-xl'} text-slate-800 dark:text-slate-100 leading-none mt-1`}>{value}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400 leading-tight">{label}</p>
    </div>
  );
}

function ProtocolCard({ protocol, onClick }: { protocol: Protocol; onClick: () => void }) {
  const statusMap: Record<string, { label: string; cls: string }> = {
    draft:     { label: 'Entwurf',        cls: 'badge-slate' },
    completed: { label: 'Abgeschlossen',  cls: 'badge-blue' },
    sent:      { label: 'Gesendet',       cls: 'badge-green' },
  };
  const s = statusMap[protocol.status] ?? statusMap.completed;
  const personName = [protocol.person_first_name, protocol.person_last_name].filter(Boolean).join(' ') || 'Unbekannt';
  return (
    <button
      onClick={onClick}
      className="card w-full p-4 flex items-start gap-3 text-left hover:border-police-200 dark:hover:border-police-800 transition-colors active:scale-[0.99]"
    >
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${protocol.is_violation ? 'bg-red-50 dark:bg-red-900/20' : 'bg-police-50 dark:bg-police-900/20'}`}>
        {protocol.is_violation
          ? <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
          : <FileText className="w-5 h-5 text-police-700 dark:text-police-400" />
        }
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
          <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm truncate">
            {protocol.license_plate || '—'} · {personName}
          </p>
          {protocol.is_violation && (
            <span className="badge-red text-xs shrink-0">Widerhandlung</span>
          )}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 flex-wrap">
          <Clock className="w-3 h-3 shrink-0" />
          {protocol.stop_date} {protocol.stop_time?.slice(0,5)}
          {protocol.gps_address && <><span className="mx-1">·</span><MapPin className="w-3 h-3 shrink-0" /><span className="truncate max-w-[140px]">{protocol.gps_address}</span></>}
        </p>
        <p className="text-xs text-slate-400 dark:text-slate-500 font-mono mt-0.5">
          Nr. {protocol.id.slice(-8).toUpperCase()}
        </p>
        <div className="mt-2">
          <CountdownBadge expiresAt={protocol.expires_at} />
        </div>
      </div>
      <span className={`${s.cls} shrink-0`}>{s.label}</span>
    </button>
  );
}
