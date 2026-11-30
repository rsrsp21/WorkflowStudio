import { NextResponse } from 'next/server';
import { existsSync } from 'node:fs';
import path from 'node:path';

export const dynamic = 'force-dynamic';

const publicReleaseRoot = 'https://github.com/rsrsp21/WorkflowStudio/releases/download';
const previousWindowsZip = `${publicReleaseRoot}/companion-v0.2.0-r1/Workflow-Studio-Companion-0.2.0-win-x64.zip`;
const fixedWindowsZip = `${publicReleaseRoot}/companion-v0.2.1/Workflow-Studio-Companion-0.2.1-win-x64.zip`;

export function GET() {
  const configured = process.env.WORKFLOW_STUDIO_COMPANION_DOWNLOAD_URL;
  if (!configured) {
    if (existsSync(path.join(process.cwd(), 'public', 'downloads', 'workflow-studio-companion.zip'))) return NextResponse.json({ available: true, url: '/downloads/workflow-studio-companion.zip', checksumUrl: '/downloads/workflow-studio-companion.zip.sha256', ...(existsSync(path.join(process.cwd(), 'public', 'downloads', 'workflow-studio-companion.zip.sig.json')) ? { signatureUrl: '/downloads/workflow-studio-companion.zip.sig.json', publicKeyUrl: '/downloads/workflow-studio-companion.public.pem' } : {}) });
    return NextResponse.json({ available: false, message: 'Your administrator has not published the companion download yet.' });
  }
  try {
    const url = new URL(configured);
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) || url.username || url.password) throw new Error('Invalid download URL');
    const integrityUrl = (name: string) => { const value = process.env[name]; if (!value) return undefined; try { const parsed = new URL(value); return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : undefined; } catch { return undefined; } };
    const checksumUrl = integrityUrl('WORKFLOW_STUDIO_COMPANION_CHECKSUM_URL');
    const signatureUrl = integrityUrl('WORKFLOW_STUDIO_COMPANION_SIGNATURE_URL');
    const publicKeyUrl = integrityUrl('WORKFLOW_STUDIO_COMPANION_PUBLIC_KEY_URL');
    // Replace the complete legacy release configuration on the hosted site.
    if (process.env.RENDER_EXTERNAL_HOSTNAME === 'workflowstudio.onrender.com'
      && url.href === previousWindowsZip
      && checksumUrl === `${previousWindowsZip}.sha256`
      && signatureUrl === `${previousWindowsZip}.sig.json`
      && publicKeyUrl === `${previousWindowsZip}.public.pem`) {
      return NextResponse.json({
        available: true,
        url: fixedWindowsZip,
        checksumUrl: `${fixedWindowsZip}.sha256`,
        signatureUrl: `${fixedWindowsZip}.sig.json`,
        publicKeyUrl: `${fixedWindowsZip}.public.pem`
      });
    }
    return NextResponse.json({ available: true, url: url.href, checksumUrl, signatureUrl, publicKeyUrl });
  } catch { return NextResponse.json({ available: false, message: 'Ask your administrator to configure a valid HTTPS companion download.' }); }
}
