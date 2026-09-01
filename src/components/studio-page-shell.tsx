'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import type { AuthUser } from '@/src/auth/auth';
import SignOutButton from './sign-out-button';

const THEME_STORAGE_KEY = 'workflow-studio-theme';

function ThemeIcon({ dark }: { dark: boolean }) {
  return <svg className="dash-icon" viewBox="0 0 24 24" aria-hidden="true">{dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></> : <path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z" />}</svg>;
}

export default function StudioPageShell({ children }: { children: ReactNode }) {
  const [darkMode, setDarkMode] = useState<boolean | null>(null);
  const [serviceOnline, setServiceOnline] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      setDarkMode(stored ? stored === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);
      void fetch('/api/health').then((response) => response.json()).then((result) => setServiceOnline(result.status === 'ok')).catch(() => setServiceOnline(false));
      void fetch('/api/auth/me').then((response) => response.ok ? response.json() : null).then((result) => setUser(result?.user ?? null)).catch(() => setUser(null));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (darkMode === null) return;
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
    window.localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
  }, [darkMode]);

  return <div className="dash-app routed-page">
    <header className="dash-header">
      <Link className="dash-brand" href="/studio" aria-label="Workflow Studio dashboard"><Image src="/workflow-studio-logo.png" alt="" width={48} height={30} priority /><span><strong>Workflow Studio</strong><small>Agent workflow engineering</small></span></Link>
      <div className="dash-header-actions"><span className="runtime-state"><i className={serviceOnline ? 'online' : ''} />{serviceOnline ? 'Local runtime ready' : 'Runtime unavailable'}</span><button className="dash-icon-button" type="button" aria-label="Toggle theme" onClick={() => setDarkMode((current) => !current)}><ThemeIcon dark={Boolean(darkMode)} /></button>{user && <><span className="dash-user"><strong>{user.name}</strong><small>{user.role}</small></span><SignOutButton className="dash-signout" /></>}<span className="dash-avatar">{user ? user.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() : 'WS'}</span></div>
    </header>
    <main className="dash-main routed-main">{children}</main>
  </div>;
}
