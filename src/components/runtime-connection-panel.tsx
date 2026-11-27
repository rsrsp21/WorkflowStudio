'use client';

import { useCallback, useEffect, useState } from 'react';
import type { RuntimeConnection, RuntimePairing } from '@/src/domain/runtime-connection';
import UiIcon from './ui-icon';

type RuntimeResponse = { connections?: RuntimeConnection[]; mode?: 'local' | 'paired'; errors?: string[] };

async function fetchRuntimeConnections() {
  const response = await fetch('/api/runtime/connections', { cache: 'no-store' });
  const result = await response.json() as RuntimeResponse;
  if (!response.ok) throw new Error(result.errors?.[0] || 'Runtime status is unavailable.');
  return result;
}

export default function RuntimeConnectionPanel() {
  const [connections, setConnections] = useState<RuntimeConnection[]>([]);
  const [mode, setMode] = useState<RuntimeResponse['mode']>();
  const [checking, setChecking] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [pairing, setPairing] = useState<RuntimePairing | null>(null);
  const [download, setDownload] = useState<{ available: boolean; url?: string; message?: string }>({ available: false });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const updateStatus = useCallback((result: RuntimeResponse) => {
    setConnections(result.connections ?? []);
    setMode(result.mode);
  }, []);

  async function refresh() {
    updateStatus(await fetchRuntimeConnections());
  }

  useEffect(() => {
    let active = true;
    void fetchRuntimeConnections().then((result) => { if (active) updateStatus(result); })
      .catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : 'Connection status is unavailable.'); })
      .finally(() => { if (active) setChecking(false); });
    void fetch('/api/runtime/companion-download').then((response) => response.json()).then(setDownload).catch(() => setDownload({ available: false, message: 'The companion download is unavailable. Contact your administrator.' }));
    const events = new EventSource('/api/runtime/connections/events');
    let offlineTimer: number | undefined;
    events.addEventListener('update', (event) => {
      const result = JSON.parse((event as MessageEvent).data) as RuntimeResponse;
      const next = result.connections ?? [];
      updateStatus(result);
      setChecking(false);
      setReconnecting(false);
      if (offlineTimer) window.clearTimeout(offlineTimer);
      if (next.some((connection) => connection.status === 'online')) {
        offlineTimer = window.setTimeout(() => setConnections((current) => current.map((connection) => connection.status === 'online' ? { ...connection, status: 'offline' } : connection)), 46_000);
      }
    });
    events.onerror = () => setReconnecting(true);
    return () => { active = false; if (offlineTimer) window.clearTimeout(offlineTimer); events.close(); };
  }, [updateStatus]);

  const active = connections.find((connection) => connection.status === 'online' && connection.authMode === 'chatgpt')
    ?? connections.find((connection) => connection.status === 'online' || connection.status === 'offline');
  const connected = active?.status === 'online' && active.authMode === 'chatgpt';
  async function createPairing() {
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/runtime/connections', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'My local Codex runtime' }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.errors?.[0] || 'Pairing could not start.');
      setPairing(result.pairing as RuntimePairing);
      setMessage('Paste this code into Workflow Studio Companion. It expires in 10 minutes.');
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Pairing could not start.'); }
    finally { setBusy(false); }
  }

  async function disconnect(connectionId: string) {
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/runtime/connections?id=${encodeURIComponent(connectionId)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.errors?.[0] || 'Runtime could not be disconnected.');
      setPairing(null); setMessage('Local runtime disconnected.'); await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Runtime could not be disconnected.'); }
    finally { setBusy(false); }
  }

  async function copyCode() {
    if (!pairing) return;
    try { await navigator.clipboard.writeText(pairing.pairingCode); setMessage('Pairing code copied.'); }
    catch { setMessage('Select and copy the pairing code shown above.'); }
  }

  const status = checking ? 'Checking connection…' : !mode ? 'Connection status unavailable' : connected ? 'Connected to Codex' : active?.status === 'online' ? 'Codex sign-in needed' : active ? 'Companion offline' : 'No companion connected';
  return <>
    <section className="profile-settings-section runtime-connection-panel">
      <h3>Connection status</h3>
      {mode === 'local' ? <p>This Studio server runs Codex directly. Pair a companion when the server is configured for paired mode.</p> : <>
        <div className={`runtime-connection-state ${connected ? 'online' : ''}`}>
          <span aria-hidden="true" />
          <div><strong>{status}</strong>{active && <small>{active.hostname || active.name}{active.codexAccountLabel ? ` · ${active.codexAccountLabel}` : ''}</small>}</div>
        </div>
        {reconnecting && <p className="settings-help" role="status">Reconnecting to live status…</p>}
        {!checking && mode === 'paired' && !active && !pairing && <>
          <p>Open the companion and sign in to Codex, then generate a pairing code.</p>
          <button className="dash-button primary runtime-pair-button" type="button" disabled={busy} onClick={() => void createPairing()}><UiIcon name="link" />{busy ? 'Preparing…' : 'Generate pairing code'}</button>
        </>}
        {active && !connected && <p>{active.status === 'online' ? 'Finish signing in to Codex in your companion window.' : 'Open the companion on your computer to reconnect.'}</p>}
        {active && <details className="studio-disclosure">
          <summary>Connection details</summary>
          <div className="runtime-connection-details">
            <strong>Approved folders</strong>
            {active.allowedRoots.length ? <ul>{active.allowedRoots.map((root) => <li key={root}><code>{root}</code></li>)}</ul> : <p>No project folders reported.</p>}
            <button className="dash-button danger" type="button" disabled={busy} onClick={() => void disconnect(active.id)}>Disconnect companion</button>
          </div>
        </details>}
        {pairing && !connected && <div className="runtime-pairing-command">
          <div><span>One-time pairing code</span><strong>{pairing.pairingCode}</strong></div>
          <p>Enter this server address and the pairing code in your companion.</p>
          <code>{window.location.origin}</code>
          <button className="dash-button secondary" type="button" onClick={() => void copyCode()}><UiIcon name="copy" />Copy pairing code</button>
          <button className="text-button" type="button" disabled={busy} onClick={() => void createPairing()}>Generate a new code</button>
        </div>}
      </>}
      {message && <p className="profile-form-message" role="status">{message}</p>}
    </section>
    {mode !== 'local' && <section className="profile-settings-section">
      <h3>Set up the companion</h3>
      <p className="settings-help">Codex stays signed in on your computer. Studio uses only the folders you approve.</p>
      <ol className="runtime-setup-steps">
        <li>{download.available && download.url ? <a className="intent-link" href={download.url}>Download the companion for Windows</a> : (download.message || 'Get the companion package from your administrator.')} and extract the ZIP.</li>
        <li>Open PowerShell in the extracted folder and run <code>&amp; &quot;.\app\tools\node\node.exe&quot; &quot;.\start.cjs&quot;</code>.</li>
        <li>Choose a folder, sign in to Codex, and enter the pairing code from this page. Keep the companion running during workflows.</li>
      </ol>
    </section>}
  </>;
}
