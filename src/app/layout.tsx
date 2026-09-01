import type { Metadata } from 'next';
import './globals.css';
import './dashboard.css';

export const metadata: Metadata = {
  title: 'Workflow Studio — Governed Codex Agent Workflows',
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
  })();` }} /></head><body>{children}</body></html>;
}
