'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { WorkflowRun, WorkflowRunStatus } from '@/src/domain/runtime';

export default function RunExecutionControl({ runId, status, active, interrupted, pending, latestError, autoStartKey = 0, onRunUpdated }: { runId: string; status: WorkflowRunStatus; active: boolean; interrupted: boolean; pending: number; latestError?: string; autoStartKey?: number; onRunUpdated?: (run: WorkflowRun) => void }) {
  const router = useRouter();
  const [executing, setExecuting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const actionKeys = useRef<Partial<Record<'execute' | 'recover', string>>>({});
  const stopRequested = useRef(false);
  const terminal = ['completed', 'failed', 'cancelled'].includes(status);
  const disabled = executing || active || terminal || status === 'paused' || pending === 0;
  const label = executing ? 'Running workflow…' : active ? 'Node running' : status === 'paused' ? 'Decision required' : status === 'completed' ? 'Run completed' : status === 'failed' ? 'Run failed' : status === 'cancelled' ? 'Run cancelled' : 'Run workflow';

  async function post(endpoint: 'execute' | 'recover') {
    const idempotencyKey = actionKeys.current[endpoint] ?? crypto.randomUUID();
    actionKeys.current[endpoint] = idempotencyKey;
    const response = await fetch(`/api/runs/${encodeURIComponent(runId)}/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idempotencyKey }) });
    const result = await response.json() as { error?: string; errors?: string[]; run?: WorkflowRun; transition?: { kind?: string; nodeRun?: { error?: string } } };
    if (!response.ok) throw new Error(result.errors?.join(' ') || result.error || `The run could not ${endpoint}.`);
    actionKeys.current[endpoint] = undefined;
    if (result.transition?.kind === 'retried' && endpoint === 'execute') setError(result.transition.nodeRun?.error || 'The node failed and is ready to retry.');
    if (result.run) onRunUpdated?.(result.run);
    router.refresh();
    return result;
  }

  async function runUntilGate() {
    setExecuting(true);
    setStopping(false);
    stopRequested.current = false;
    setError('');
    try {
      for (let transitionCount = 0; transitionCount < 1000 && !stopRequested.current; transitionCount += 1) {
        const result = await post('execute');
        const nextRun = result.run;
        if (!nextRun || ['paused', 'completed', 'failed', 'cancelled'].includes(nextRun.status)) break;
        if (result.transition?.kind === 'retried' || nextRun.nodeRuns.some((node) => node.status === 'running' || node.status === 'waiting-approval')) break;
        if (!nextRun.nodeRuns.some((node) => node.status === 'pending')) break;
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The workflow could not continue.');
    } finally {
      setExecuting(false);
      setStopping(false);
      stopRequested.current = false;
    }
  }

  async function recover() {
    setExecuting(true);
    setError('');
    try { await post('recover'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'The interrupted node could not be recovered.'); }
    finally { setExecuting(false); }
  }

  async function cancelRun() {
    if (!window.confirm('Cancel this workflow run? Active local work will be interrupted and unfinished stages will not run.')) return;
    setCancelling(true);
    setError('');
    try {
      const response = await fetch(`/api/runs/${encodeURIComponent(runId)}/cancel`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reason: 'Cancelled from the live run workspace.' }) });
      const result = await response.json() as { run?: WorkflowRun; errors?: string[]; error?: string };
      if (!response.ok || !result.run) throw new Error(result.errors?.join(' ') || result.error || 'The run could not be cancelled.');
      stopRequested.current = true;
      onRunUpdated?.(result.run);
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The run could not be cancelled.'); }
    finally { setCancelling(false); }
  }

  useEffect(() => {
    if (autoStartKey <= 0 || active || terminal || status === 'paused' || pending === 0) return;
    const timer = window.setTimeout(() => { void runUntilGate(); }, 0);
    return () => window.clearTimeout(timer);
    // autoStartKey is an explicit one-shot continuation signal from a resolved gate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartKey]);

  return <section className="execution-lock"><strong>{terminal ? 'Execution finished' : 'Workflow runner'}</strong><p>{terminal ? 'This run has reached a terminal state.' : 'Runs focused specialist stages in order and pauses automatically at a decision, blocked action, failure, or completion.'}</p>{(error || latestError) && <p className="run-execution-error" role="alert">{error || latestError}</p>}{interrupted && !executing && <button className="dash-button secondary" type="button" onClick={() => void recover()}>Recover interrupted node</button>}{executing && <button className="dash-button secondary" type="button" disabled={stopping} onClick={() => { stopRequested.current = true; setStopping(true); }}>{stopping ? 'Stopping after this stage…' : 'Stop after current stage'}</button>}<button className="dash-button primary" type="button" disabled={disabled} onClick={() => void runUntilGate()}>{label}</button>{!terminal && <button className="dash-button danger" type="button" disabled={cancelling} onClick={() => void cancelRun()}>{cancelling ? 'Cancelling…' : 'Cancel workflow'}</button>}</section>;
}
