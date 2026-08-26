import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { supabase, type OfficerProfile } from '../lib/supabase';
import { DEMO_OFFICER_EMAIL } from '../lib/demo';
import type { Session, User } from '@supabase/supabase-js';
import type { LicenseCategoryDetail } from '../lib/ocr';

async function ensureDemoProtocols(userId: string) {
  const { count } = await supabase
    .from('protocols')
    .select('id', { count: 'exact', head: true })
    .eq('officer_id', userId);
  if ((count ?? 0) > 0) return;

  const now = new Date();
  const isoFrom = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  const expiryFrom = (h: number) => new Date(now.getTime() - h * 3600_000 + 72 * 3600_000).toISOString();

  const cat = (code: string, examDate: string | null = null): LicenseCategoryDetail =>
    ({ code, examDate, expiryDate: null, restrictions: null });

  const protocols = [
    { id: 'cc100000-0000-0000-0000-000000000001', plate: 'ZH 456 789', make: 'Volkswagen', model: 'Golf', year: 2020, color: 'Silber', ln: 'Weber', fn: 'Laura', dob: '1992-03-14', cats: [cat('B', '2011-08-22'), cat('A1', '2010-05-03')], driven: 'B', passed: true, reason: 'Routinekontrolle auf der Bahnhofstrasse', findings: 'Fahrberechtigung für Kategorie B vorhanden (Prüfung am 22.08.2011). Alle Dokumente in Ordnung.', measures: 'Keine Massnahmen erforderlich.', remarks: 'Fahrerin kooperativ.', status: 'sent', isViolation: false, ageH: 1, emailSent: true },
    { id: 'cc200000-0000-0000-0000-000000000002', plate: 'ZH 112 233', make: 'Skoda', model: 'Octavia', year: 2018, color: 'Dunkelblau', ln: 'Keller', fn: 'Thomas', dob: '1985-11-02', cats: [cat('B', '2004-06-11'), cat('BE', '2009-03-27'), cat('C1', '2012-10-05')], driven: 'B', passed: true, reason: 'Fahrzeugkontrolle wegen defekter Beleuchtung', findings: 'Fahrberechtigung für Kategorie B vorhanden (Prüfung am 11.06.2004). Beleuchtung hinten links defekt.', measures: 'Mängelprotokoll ausgestellt. Frist 10 Tage.', remarks: 'Fahrer hat Mangel anerkannt.', status: 'completed', isViolation: false, ageH: 12, emailSent: false },
    { id: 'cc300000-0000-0000-0000-000000000003', plate: 'ZH 998 877', make: 'Yamaha', model: 'MT-07', year: 2022, color: 'Schwarz/Grau', ln: 'Ricci', fn: 'Sandro', dob: '2001-06-27', cats: [cat('B', '2020-09-15')], driven: 'A', passed: false, reason: 'Zweiradkontrolle – Kategorienverdacht', findings: 'FESTSTELLUNG: Person führt Fahrzeug der Kategorie A OHNE entsprechende Fahrberechtigung. Vorhandene Kategorien: B', measures: 'Widerhandlung: Fahren ohne entsprechende Fahrberechtigung (Kategorie A). Fahrzeug sichergestellt. Verzeigung Art. 95 SVG.', remarks: 'Motorrad gehört dem Bruder.', status: 'completed', isViolation: true, ageH: 36, emailSent: false },
    { id: 'cc400000-0000-0000-0000-000000000004', plate: 'ZH 334 455', make: 'Toyota', model: 'Yaris', year: 2016, color: 'Rot', ln: 'Baumann', fn: 'Nina', dob: '1978-01-09', cats: [cat('B', '1997-04-18'), cat('D1', '2005-11-30')], driven: 'B', passed: true, reason: 'Allgemeine Fahrzeugkontrolle – Abendkontrolle', findings: 'Fahrberechtigung für Kategorie B vorhanden (Prüfung am 18.04.1997). Alkoholtest durchgeführt: negativ.', measures: 'Keine Massnahmen erforderlich.', remarks: 'Routinekontrolle Langstrasse.', status: 'sent', isViolation: false, ageH: 65, emailSent: true },
  ];

  const rows = protocols.map(p => ({
    id: p.id,
    officer_id: userId,
    stop_date: isoFrom(p.ageH).slice(0, 10),
    stop_time: isoFrom(p.ageH).slice(11, 19),
    gps_address: 'Zürich',
    license_plate: p.plate,
    vehicle_make: p.make,
    vehicle_model: p.model,
    vehicle_year: p.year,
    vehicle_color: p.color,
    person_last_name: p.ln,
    person_first_name: p.fn,
    person_dob: p.dob,
    person_nationality: 'CHE',
    license_categories: p.cats.map(c => c.code),
    license_categories_detail: p.cats,
    driven_category: p.driven,
    category_check_passed: p.passed,
    is_violation: p.isViolation,
    stop_reason: p.reason,
    findings: p.findings,
    measures_taken: p.measures,
    remarks: p.remarks,
    status: p.status,
    email_sent: p.emailSent,
    email_sent_at: p.emailSent ? isoFrom(p.ageH - 1) : null,
    pdf_generated: true,
    expires_at: expiryFrom(p.ageH),
    created_at: isoFrom(p.ageH),
    updated_at: isoFrom(p.ageH),
  }));

  await supabase.from('protocols').upsert(rows, { onConflict: 'id' });
}

interface AuthContextValue {
  user: User | null;
  profile: OfficerProfile | null;
  session: Session | null;
  loading: boolean;
  pendingTotp: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null; needsTotp: boolean }>;
  signUp: (email: string, password: string, badge: string, fullName: string, rank: string, dept: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  completeTotpVerification: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const INACTIVITY_MS = 10 * 60 * 1000; // 10 minutes

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser]           = useState<User | null>(null);
  const [profile, setProfile]     = useState<OfficerProfile | null>(null);
  const [session, setSession]     = useState<Session | null>(null);
  const [loading, setLoading]     = useState(true);
  const [pendingTotp, setPendingTotp] = useState(false);
  const inactivityTimer = useRef<ReturnType<typeof setTimeout>>();

  const resetTimer = useCallback(() => {
    clearTimeout(inactivityTimer.current);
    inactivityTimer.current = setTimeout(async () => {
      await supabase.auth.signOut();
    }, INACTIVITY_MS);
  }, []);

  const fetchProfile = async (userId: string): Promise<OfficerProfile | null> => {
    const { data } = await supabase
      .from('officer_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    return data as OfficerProfile | null;
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      (async () => {
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          const p = await fetchProfile(session.user.id);
          setProfile(p);
          resetTimer();
        }
        setLoading(false);
      })();
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      (async () => {
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          const p = await fetchProfile(session.user.id);
          setProfile(p);
          if (event === 'SIGNED_IN') resetTimer();
        } else {
          setProfile(null);
          clearTimeout(inactivityTimer.current);
        }
        setLoading(false);
      })();
    });

    const events = ['mousedown', 'mousemove', 'keydown', 'touchstart', 'scroll'];
    events.forEach(e => window.addEventListener(e, resetTimer, { passive: true }));

    return () => {
      subscription.unsubscribe();
      clearTimeout(inactivityTimer.current);
      events.forEach(e => window.removeEventListener(e, resetTimer));
    };
  }, [resetTimer]);

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message, needsTotp: false };

    if (email === DEMO_OFFICER_EMAIL) {
      await ensureDemoProtocols(data.user.id);
    }

    const p = await fetchProfile(data.user.id);
    if (p?.totp_enabled) {
      // Store session temporarily; require TOTP verification before granting access
      setPendingTotp(true);
      return { error: null, needsTotp: true };
    }
    return { error: null, needsTotp: false };
  };

  const signUp = async (email: string, password: string, badge: string, fullName: string, rank: string, dept: string) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message };
    if (!data.user) return { error: 'Registrierung fehlgeschlagen.' };

    const { error: profileError } = await supabase.from('officer_profiles').insert({
      id: data.user.id,
      badge_number: badge,
      full_name: fullName,
      rank,
      department: dept,
      role: 'officer',
    });
    if (profileError) return { error: profileError.message };
    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setPendingTotp(false);
  };

  const refreshProfile = async () => {
    if (user) {
      const p = await fetchProfile(user.id);
      setProfile(p);
    }
  };

  const completeTotpVerification = () => {
    setPendingTotp(false);
  };

  return (
    <AuthContext.Provider value={{ user, profile, session, loading, pendingTotp, signIn, signUp, signOut, refreshProfile, completeTotpVerification }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
