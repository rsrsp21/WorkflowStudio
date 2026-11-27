'use client';

import Image from 'next/image';
import Link, { useLinkStatus } from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { AuthUser } from '@/src/auth/auth';
import ProfileMenu from './profile-menu';
import ProductFooter from './product-footer';
import UiIcon, { type UiIconName } from './ui-icon';

const navigation: { href: string; label: string; icon: UiIconName }[] = [
  { href: '/studio', label: 'Home', icon: 'home' },
  { href: '/workflows', label: 'Workflows', icon: 'workflow' },
  { href: '/runs', label: 'Runs', icon: 'activity' },
  { href: '/skills', label: 'Skills', icon: 'skill' }
];
const reviewerNavigation = [...navigation, { href: '/settings/reviews', label: 'Reviews', icon: 'eye' as const }];

let lastActiveTab: { index: number; bounds: DOMRect } | undefined;

function NavigationProgress() {
  const { pending } = useLinkStatus();
  return <span className="studio-navigation-progress" data-pending={pending || undefined} aria-hidden="true" />;
}

export default function StudioPageShell({ children, initialUser, className = '', currentPath }: {
  children: ReactNode;
  initialUser?: AuthUser;
  className?: string;
  currentPath: string;
}) {
  const [loadedUser, setLoadedUser] = useState<AuthUser | null>(null);
  const user = initialUser ?? loadedUser;
  const activeIndicator = useRef<HTMLSpanElement>(null);
  const currentSection = currentPath.split('?')[0];
  const links = user?.role === 'reviewer' || user?.role === 'administrator' ? reviewerNavigation : navigation;
  const activeTab = links.findIndex(({ href }) => currentSection === href || currentSection.startsWith(`${href}/`) || href === '/workflows' && currentSection.startsWith('/products/'));

  useLayoutEffect(() => {
    const indicator = activeIndicator.current;
    if (!indicator) { lastActiveTab = undefined; return; }
    const previous = lastActiveTab;
    const bounds = indicator.getBoundingClientRect();
    lastActiveTab = { index: activeTab, bounds };
    if (!previous || previous.index === activeTab || bounds.width === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = indicator.animate([
      { transform: `translateX(${previous.bounds.left - bounds.left}px) scaleX(${previous.bounds.width / bounds.width})` },
      { transform: 'none' }
    ], { duration: 290, easing: 'cubic-bezier(.2, .75, .25, 1)' });
    return () => animation.cancel();
  }, [activeTab]);

  useEffect(() => {
    if (initialUser) return;
    let mounted = true;
    const timer = window.setTimeout(() => {
      void fetch('/api/auth/me').then((response) => response.ok ? response.json() : null)
        .then((result) => { if (mounted) setLoadedUser(result?.user ?? null); }).catch(() => undefined);
    }, 0);
    return () => { mounted = false; window.clearTimeout(timer); };
  }, [initialUser]);

  return <div className={`dash-app routed-page studio-shell ${className}`}>
    <header className="dash-header studio-header">
      <Link className="dash-brand" href="/studio" aria-label="Workflow Studio dashboard"><Image src="/workflow-studio-logo.png" alt="" width={48} height={30} priority /><span><strong>Workflow Studio</strong></span></Link>
      <nav className="studio-navigation" aria-label="Studio navigation">
        {links.map(({ href, label, icon }, index) => {
          const active = index === activeTab;
          return <Link key={href} href={href} className={active ? 'current' : undefined} aria-current={active ? currentSection === href ? 'page' : 'location' : undefined}>
            {active && <span className="studio-navigation-indicator" ref={activeIndicator} aria-hidden="true" />}
            <UiIcon name={icon} />{label}<NavigationProgress />
          </Link>;
        })}
      </nav>
      <div className="dash-header-actions">{user && <ProfileMenu user={user} />}</div>
    </header>
    <main id="main-content" tabIndex={-1} className="dash-main routed-main">{children}</main>
    <ProductFooter />
  </div>;
}
