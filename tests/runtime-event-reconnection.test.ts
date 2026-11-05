import { afterEach, describe, expect, it, vi } from 'vitest';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

async function waitForRuntimeEvent(server: string, token: string, accept: (type: string) => boolean, options: Record<string, unknown>) {
  const runtime = await import(/* @vite-ignore */ pathToFileURL(path.resolve('scripts/workflow-studio-runtime.mjs')).href);
  return runtime.waitForRuntimeEvent(server, token, accept, options);
}

afterEach(() => vi.unstubAllGlobals());
const event = () => new Response('event: approval-decided\ndata: {"jobId":"job","approvalId":"approval"}\n\n', { headers: { 'content-type': 'text/event-stream' } });

describe('companion notification reconnection', () => {
  it('reconnects after a network failure and delivers the existing approval decision', async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(event());
    vi.stubGlobal('fetch', fetch);
    await expect(waitForRuntimeEvent('http://localhost:3000', 'test-token', (type: string) => type === 'approval-decided', { jobId: 'job', approvalId: 'approval', retryDelayMs: 0 })).resolves.toMatchObject({ approvalId: 'approval' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(fetch.mock.calls[1][0])).toContain('approvalId=approval');
  });

  it('reopens a closed stream and retries a server outage without failing the task', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response('')).mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(event());
    vi.stubGlobal('fetch', fetch);
    await expect(waitForRuntimeEvent('http://localhost:3000', 'test-token', () => true, { retryDelayMs: 0 })).resolves.toMatchObject({ jobId: 'job' });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('stops on authorization failures instead of reconnecting indefinitely', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('', { status: 403 }));
    vi.stubGlobal('fetch', fetch);
    await expect(waitForRuntimeEvent('http://localhost:3000', 'test-token', () => true, { retryDelayMs: 0 })).rejects.toMatchObject({ status: 403 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('aborts a disconnected cancellation watcher when provider work finishes', async () => {
    const controller = new AbortController();
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => { controller.abort(new DOMException('Task finished', 'AbortError')); throw new TypeError('offline'); }));
    await expect(waitForRuntimeEvent('http://localhost:3000', 'test-token', () => true, { signal: controller.signal, retryDelayMs: 60_000 })).rejects.toMatchObject({ name: 'AbortError' });
  });
});
