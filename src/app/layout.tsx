import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import './globals.css';
import './dashboard.css';
import './studio.css';

export const metadata: Metadata = {
  title: { default: 'Workflow Studio', template: '%s | Workflow Studio' },
  description: 'Design, govern, and run traceable Codex agent workflows on real projects.',
  icons: {
    icon: [{ url: '/workflow-studio-favicon.png', type: 'image/png' }],
    shortcut: '/workflow-studio-favicon.png'
  }
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const preference = (await cookies()).get('workflow-studio-theme')?.value;
  const initialTheme = preference === 'light' || preference === 'dark' ? preference : undefined;
  return <html lang="en" data-theme={initialTheme} suppressHydrationWarning><head><link rel="preload" href="/fonts/InterVariable.woff2" as="font" type="font/woff2" crossOrigin="anonymous" /><meta name="color-scheme" content="dark light" /></head><body>
    <a className="skip-link" href="#main-content">Skip to main content</a>
    {children}
  </body></html>;
}
