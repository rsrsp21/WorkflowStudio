'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { WorkflowRunStatus } from '@/src/domain/runtime';

export default function RunExecutionControl({ runId, status, active, interrupted, pending, latestError }: { runId: string; status: WorkflowRunStatus; active: boolean; interrupted: boolean; pending: number; latestError?: string }) {
  const router = useRouter();
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState('');
  const actionKeys = useRef<Partial<Record<'execute' | 'recover', string>>>({});
  const terminal = ['completed', 'failed', 'cancelled'].includes(status);
  const disabled = executing || active || terminal || status === 'paused' || pending === 0;
  const label = executing ? 'Executing node…' : active ? 'Node running' : status === 'paused' ? 'Approval required' : status === 'completed' ? 'Run completed' : status === 'failed' ? 'Run failed' : status === 'cancelled' ? 'Run cancelled' : 'Run next node';

  async function post(endpoint: 'execute' | 'recover') {
    setExecuting(true);
    setError('');
    try {
      const idempotencyKey = actionKeys.current[endpoint] ?? crypto.randomUUID();
      actionKeys.current[endpoint] = idempotencyKey;
      const response = await fetch(`/api/runs/${encodeURIComponent(runId)}/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idempotencyKey }) });
      const result = await response.json() as { error?: string; errors?: string[]; transition?: { kind?: string; nodeRun?: { error?: string } } };
      if (!response.ok) throw new Error(result.errors?.join(' ') || result.error || `The run could not ${endpoint}.`);
      actionKeys.current[endpoint] = undefined;
      if (result.transition?.kind === 'retried' && endpoint === 'execute') setError(result.transition.nodeRun?.error || 'The node failed and is ready to retry.');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `The run could not ${endpoint}.`);
    } finally {
      setExecuting(false);
    }
  }

  return <section className="execution-lock"><strong>{terminal ? 'Execution finished' : 'Focused execution'}</strong><p>{terminal ? 'This run has reached a terminal state.' : 'Runs one approved node with its focused prompt, resolved inputs, pinned skills, and locked harness context.'}</p>{(error || latestError) && <p className="run-execution-error" role="alert">{error || latestError}</p>}{interrupted && <button className="dash-button secondary" type="button" disabled={executing} onClick={() => void post('recover')}>Recover interrupted node</button>}<button className="dash-button primary" type="button" disabled={disabled} onClick={() => void post('execute')}>{label}</button></section>;
}
