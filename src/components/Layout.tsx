import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  ShieldCheck, Plus, FileText, Settings, Moon, Sun, LogOut,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { fetchOrgSettings } from '../lib/org-settings';

interface LayoutProps { children: React.ReactNode }

export default function Layout({ children }: LayoutProps) {
  const { profile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [orgName, setOrgName] = useState('VERKEHRSKONTROLLE');
  const [orgLogo, setOrgLogo] = useState<string | null>(null);

  useEffect(() => {
    fetchOrgSettings().then(s => {
      setOrgName(s.org_name?.toUpperCase() || 'VERKEHRSKONTROLLE');
      setOrgLogo(s.logo_data_url);
    });
  }, []);

  const navItems = [
    { to: '/dashboard', icon: ShieldCheck, label: 'Dashboard' },
    { to: '/protokolle', icon: FileText, label: 'Protokolle' },
    ...(profile?.role === 'admin' ? [{ to: '/admin', icon: Settings, label: 'Admin' }] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col">
      {/* Top header */}
      <header className="sticky top-0 z-40 bg-police-800 dark:bg-slate-950 text-white safe-top">
        <div className="flex items-center h-14 px-4 gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {orgLogo ? (
              <img src={orgLogo} alt={orgName} className="w-7 h-7 rounded object-contain bg-white shrink-0" />
            ) : (
              <ShieldCheck className="w-6 h-6 text-police-300 shrink-0" />
            )}
            <div className="min-w-0">
              <span className="font-bold text-sm tracking-wide truncate block leading-tight">VERKEHRSKONTROLLE</span>
              {orgName !== 'VERKEHRSKONTROLLE' && (
                <span className="text-[10px] text-police-300 truncate block leading-tight">{orgName}</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg hover:bg-white/10 transition-colors"
              aria-label="Erscheinungsbild umschalten"
            >
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              onClick={() => navigate('/settings')}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/10 transition-colors"
            >
              <div className="w-7 h-7 rounded-full bg-police-500 flex items-center justify-center text-xs font-bold">
                {profile?.full_name?.charAt(0) ?? '?'}
              </div>
            </button>
          </div>
        </div>
        {/* Officer info strip */}
        <div className="flex items-center gap-2 px-4 pb-2 text-xs text-police-200">
          <span className="font-medium">{profile?.full_name ?? '—'}</span>
          <span className="text-police-400">•</span>
          <span>Nr. {profile?.badge_number ?? '—'}</span>
          {profile?.rank && <><span className="text-police-400">•</span><span>{profile.rank}</span></>}
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 pb-24 page-enter">
        {children}
      </main>

      {/* Floating action button */}
      <button
        onClick={() => navigate('/kontrolle/neu')}
        className="fixed right-5 bottom-20 z-40 w-14 h-14 rounded-full bg-police-700 hover:bg-police-800 active:scale-95 text-white shadow-lg shadow-police-700/40 flex items-center justify-center transition-all"
        aria-label="Neue Kontrolle"
      >
        <Plus className="w-7 h-7" />
      </button>

      {/* Bottom navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 safe-bottom">
        <div className="flex">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'text-police-700 dark:text-police-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={`w-5 h-5 ${isActive ? 'text-police-700 dark:text-police-400' : ''}`} />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
          <button
            onClick={async () => { await signOut(); navigate('/login'); }}
            className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span>Abmelden</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
