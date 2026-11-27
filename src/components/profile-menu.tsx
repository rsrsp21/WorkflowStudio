'use client';

import type { AuthUser } from '@/src/auth/auth';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { accountInitials } from './account-initials';
import SignOutButton from './sign-out-button';
import UiIcon from './ui-icon';

export default function ProfileMenu({ user }: { user: AuthUser }) {
  const menuRef = useRef<HTMLDetailsElement>(null);
  const triggerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    function closeOutside(event: PointerEvent) { if (menuRef.current?.open && !menuRef.current.contains(event.target as Node)) menuRef.current.removeAttribute('open'); }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !menuRef.current?.open) return;
      menuRef.current.open = false;
      triggerRef.current?.focus();
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeOnEscape); };
  }, []);

  function closeMenu() {
    if (menuRef.current) menuRef.current.open = false;
  }

  return (
    <details className="dash-profile-menu" ref={menuRef}>
      <summary ref={triggerRef} aria-label="Open account menu">
        <span className="account-avatar" aria-hidden="true">{accountInitials(user.name)}</span>
        <span className="dash-user"><strong>{user.name}</strong><small>{user.position}</small></span>
        <svg className="dash-profile-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
      </summary>
      <div className="dash-profile-popover">
        <Link href="/settings" onClick={closeMenu}><UiIcon name="user" /><span>Profile &amp; settings</span></Link>
        <Link href="/settings/runtime" onClick={closeMenu}><UiIcon name="system" /><span>Local runtime</span></Link>
        <SignOutButton className="dash-profile-signout"><UiIcon name="sign-out" /><span>Sign out</span></SignOutButton>
      </div>
    </details>
  );
}
