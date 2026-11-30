import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
vi.mock('node:fs', () => ({ existsSync: vi.fn() }));
import { GET } from '@/src/app/api/runtime/companion-download/route';

afterEach(() => vi.unstubAllEnvs());
beforeEach(() => vi.mocked(existsSync).mockReturnValue(false));
it('advertises the packaged ZIP served by this website', async () => {
  vi.stubEnv('WORKFLOW_STUDIO_COMPANION_DOWNLOAD_URL', '');
  vi.mocked(existsSync).mockImplementation((file) => !String(file).endsWith('.sig.json'));
  expect(await GET().json()).toEqual({ available: true, url: '/downloads/workflow-studio-companion.zip', checksumUrl: '/downloads/workflow-studio-companion.zip.sha256' });
});
it('does not advertise an unpublished or unsafe installer URL', async () => {
  for (const value of ['', 'file:///tmp/installer.exe', 'http://example.com/setup.exe', 'https://user:secret@example.com/setup.exe']) {
    vi.stubEnv('WORKFLOW_STUDIO_COMPANION_DOWNLOAD_URL', value);
    expect(await GET().json()).toMatchObject({ available: false });
  }
});
it('advertises the administrator-published HTTPS companion package', async () => {
  vi.stubEnv('WORKFLOW_STUDIO_COMPANION_DOWNLOAD_URL', 'https://downloads.example.com/companion.zip');
  vi.stubEnv('WORKFLOW_STUDIO_COMPANION_CHECKSUM_URL', 'https://downloads.example.com/companion.zip.sha256');
  vi.stubEnv('WORKFLOW_STUDIO_COMPANION_SIGNATURE_URL', 'https://downloads.example.com/companion.sig.json');
  vi.stubEnv('WORKFLOW_STUDIO_COMPANION_PUBLIC_KEY_URL', 'https://downloads.example.com/companion.pem');
  expect(await GET().json()).toEqual({ available: true, url: 'https://downloads.example.com/companion.zip', checksumUrl: 'https://downloads.example.com/companion.zip.sha256', signatureUrl: 'https://downloads.example.com/companion.sig.json', publicKeyUrl: 'https://downloads.example.com/companion.pem' });
});

const previousZip = 'https://github.com/rsrsp21/WorkflowStudio/releases/download/companion-v0.2.0-r1/Workflow-Studio-Companion-0.2.0-win-x64.zip';

function configurePreviousRelease() {
  vi.stubEnv('WORKFLOW_STUDIO_COMPANION_DOWNLOAD_URL', previousZip);
  vi.stubEnv('WORKFLOW_STUDIO_COMPANION_CHECKSUM_URL', `${previousZip}.sha256`);
  vi.stubEnv('WORKFLOW_STUDIO_COMPANION_SIGNATURE_URL', `${previousZip}.sig.json`);
  vi.stubEnv('WORKFLOW_STUDIO_COMPANION_PUBLIC_KEY_URL', `${previousZip}.public.pem`);
}

it('serves the fixed Windows ZIP and matching integrity files on the public Render site', async () => {
  configurePreviousRelease();
  vi.stubEnv('RENDER_EXTERNAL_HOSTNAME', 'workflowstudio.onrender.com');
  const zip = 'https://github.com/rsrsp21/WorkflowStudio/releases/download/companion-v0.2.1/Workflow-Studio-Companion-0.2.1-win-x64.zip';
  expect(await GET().json()).toEqual({
    available: true, url: zip, checksumUrl: `${zip}.sha256`, signatureUrl: `${zip}.sig.json`, publicKeyUrl: `${zip}.public.pem`
  });
});

it('honors the configured release and signing key for a separate deployment or a custom configuration', async () => {
  configurePreviousRelease();
  vi.stubEnv('RENDER_EXTERNAL_HOSTNAME', 'other-studio.onrender.com');
  expect(await GET().json()).toMatchObject({ url: previousZip, publicKeyUrl: `${previousZip}.public.pem` });

  vi.stubEnv('RENDER_EXTERNAL_HOSTNAME', 'workflowstudio.onrender.com');
  vi.stubEnv('WORKFLOW_STUDIO_COMPANION_PUBLIC_KEY_URL', 'https://downloads.example.com/companion.pem');
  expect(await GET().json()).toMatchObject({ url: previousZip, publicKeyUrl: 'https://downloads.example.com/companion.pem' });
});
