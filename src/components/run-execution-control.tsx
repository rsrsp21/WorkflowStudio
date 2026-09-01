'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { WorkflowRunStatus } from '@/src/domain/runtime';

export default function RunExecutionControl({ runId, status, active, interrupted, pending, latestError }: { runId: string; status: WorkflowRunStatus; active: boolean; interrupted: boolean; pending: number; latestError?: string }) {
  const router = useRouter();
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState('');
  const terminal = ['completed', 'failed', 'cancelled'].includes(status);
  const disabled = executing || active || terminal || status === 'paused' || pending === 0;
  const label = executing ? 'Executing node…' : active ? 'Node running' : status === 'paused' ? 'Approval required' : status === 'completed' ? 'Run completed' : status === 'failed' ? 'Run failed' : status === 'cancelled' ? 'Run cancelled' : 'Run next node';

  async function post(endpoint: 'execute' | 'recover') {
    setExecuting(true);
    setError('');
    try {
      const response = await fetch(`/api/runs/${encodeURIComponent(runId)}/${endpoint}`, { method: 'POST' });
      const result = await response.json() as { error?: string; transition?: { kind?: string; nodeRun?: { error?: string } } };
      if (!response.ok) throw new Error(result.error || `The run could not ${endpoint}.`);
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
