'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import type { AuthUser } from '@/src/auth/auth';
import ProfileMenu, { HeaderThemeToggle } from './profile-menu';
import ProductFooter from './product-footer';

const THEME_STORAGE_KEY = 'workflow-studio-theme';

export default function StudioPageShell({ children }: { children: ReactNode }) {
  const [darkMode, setDarkMode] = useState<boolean | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      setDarkMode(stored ? stored === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);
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
      <Link className="dash-brand" href="/studio" aria-label="Workflow Studio dashboard"><Image src="/workflow-studio-logo.png" alt="" width={48} height={30} priority /><span><strong>Workflow Studio</strong></span></Link>
      <div className="dash-header-actions">{user && <ProfileMenu user={user} />}<HeaderThemeToggle dark={Boolean(darkMode)} onToggleTheme={() => setDarkMode((current) => !current)} /></div>
    </header>
    <main className="dash-main routed-main">{children}</main>
    <ProductFooter />
  </div>;
}
