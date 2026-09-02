import type { Metadata } from 'next';
import localFont from 'next/font/local';
import ScreenTransition from '@/src/components/screen-transition';
import SelectEnhancer from '@/src/components/select-enhancer';
import './globals.css';
import './dashboard.css';

const davaSans = localFont({
  src: '../../DavaSans/DavaSans-Regular.ttf',
  display: 'swap',
  variable: '--font-dava',
  weight: '400'
});

export const metadata: Metadata = {
  title: { default: 'Workflow Studio by Endava', template: '%s | Workflow Studio' },
  description: 'Design, govern, and run traceable Codex agent workflows on real projects.',
  icons: {
    icon: [{ url: '/workflow-studio-favicon.png', type: 'image/png' }],
    shortcut: '/workflow-studio-favicon.png'
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: `(() => {
    try {
      const stored = localStorage.getItem('workflow-studio-theme');
      const theme = stored || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      document.documentElement.dataset.theme = theme;
    } catch {}
  })();` }} /></head><body className={davaSans.variable}><ScreenTransition /><SelectEnhancer />{children}</body></html>;
}
