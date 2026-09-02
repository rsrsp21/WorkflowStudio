'use client';

import type { AuthUser } from '@/src/auth/auth';
import { useEffect, useRef } from 'react';
import SignOutButton from './sign-out-button';

export function HeaderThemeToggle({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  return <button className="dash-header-theme-toggle" type="button" aria-label={dark ? 'Use light mode' : 'Use dark mode'} onClick={onToggleTheme}><svg className="dash-icon" viewBox="0 0 24 24" aria-hidden="true">{dark ? <path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z" /> : <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>}</svg></button>;
}

export default function ProfileMenu({ user }: { user: AuthUser }) {
  const menuRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(event: PointerEvent) { if (menuRef.current?.open && !menuRef.current.contains(event.target as Node)) menuRef.current.removeAttribute('open'); }
    function closeOnEscape(event: KeyboardEvent) { if (event.key === 'Escape') menuRef.current?.removeAttribute('open'); }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeOnEscape); };
  }, []);
  return <details className="dash-profile-menu" ref={menuRef}>
    <summary aria-label="Open account menu">
      <span className="dash-user"><strong>{user.name}</strong><small>{user.role}</small></span>
      <svg className="dash-profile-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
    </summary>
    <div className="dash-profile-popover">
      <SignOutButton className="dash-profile-signout" />
    </div>
  </details>;
}
