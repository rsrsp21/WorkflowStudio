'use client';

import { useCallback, useEffect, useState } from 'react';
import type { WorkflowApprovalOption, WorkflowPlan } from '@/src/domain/models';
import type { ProjectWorkflow } from '@/src/domain/workspace';
import UiIcon from './ui-icon';

type ReviewItem = {
  kind: 'definition' | 'assignment' | 'run-gate'; id: string; name: string; version: number; updatedAt: string;
  owner?: { id: string; name: string; email: string }; errors?: string[]; nodeId?: string; nodeName?: string; approvalId?: string;
  options?: WorkflowApprovalOption[];
  workflow?: WorkflowPlan;
  assignment?: ProjectWorkflow;
  instructions?: string;
  decisionInputs?: Array<{ key: string; preview: string }>;
  artifacts?: Array<{ id: string; description: string }>;
};

async function fetchReviewItems() {
  const response = await fetch('/api/reviews', { cache: 'no-store' });
  if (!response.ok) throw new Error('Review queue is unavailable.');
  const result = await response.json() as { reviews?: ReviewItem[] };
  return result.reviews ?? [];
}

function reviewLabel(item: ReviewItem) {
  if (item.kind === 'run-gate') return item.nodeName || item.name;
  return item.workflow?.name || item.name;
}

export default function ReviewQueue() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    try { setItems(await fetchReviewItems()); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Review queue is unavailable.'); }
  }, []);
  useEffect(() => {
    let active = true;
    void fetchReviewItems().then((result) => { if (active) setItems(result); })
      .catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : 'Review queue is unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function decide(item: ReviewItem, choice?: { keyword?: string; decision?: string }) {
    setBusy(`${item.kind}:${item.id}`); setMessage('');
    try {
      const response = await fetch('/api/reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: item.kind, id: item.id, ownerUserId: item.owner?.id, expectedUpdatedAt: item.updatedAt, nodeId: item.nodeId, approvalId: item.approvalId, feedback: feedback[`${item.kind}:${item.approvalId ?? item.id}`], ...choice }) });
      const result = await response.json() as { error?: string; errors?: string[] };
      if (!response.ok) throw new Error(result.errors?.join(' ') || result.error || 'Review decision failed.');
      setMessage(item.kind === 'run-gate'
        ? `Decision recorded for ${reviewLabel(item)}.`
        : `${reviewLabel(item)} approved. The owner can ${item.kind === 'definition' ? 'set up a project' : 'prepare a run'}.`);
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Review decision failed.'); }
    finally { setBusy(''); }
  }

  return <section className="profile-settings-section review-inbox">
    <div className="profile-section-heading"><UiIcon name="lock" /><div><h3>Review queue</h3><p>Open an item to see what you’re being asked to approve.</p></div></div>
    {message && <p className="profile-form-message" role="status">{message}</p>}
    {loading && <p role="status">Loading decisions…</p>}
    {!loading && !items.length && !message && <p className="profile-review-empty">No items are waiting for review.</p>}
    <div className="review-inbox-items">{items.map((item) => {
      const key = `${item.kind}:${item.approvalId ?? item.id}`;
      const invalid = Boolean(item.errors?.length);
      const permissions = item.assignment?.permissions;
      const label = reviewLabel(item);
      const feedbackMissing = !feedback[key]?.trim();
      return <details className="studio-disclosure" key={key}>
        <summary>{label} · {item.kind === 'definition' ? 'Workflow draft' : item.kind === 'assignment' ? 'Project setup' : 'Run decision'}</summary>
        <div>
          <p>Requested by {item.owner?.name ?? 'unknown owner'} · Version {item.version}</p>
          {item.workflow && <><p>{item.workflow.description}</p><ol>{item.workflow.nodes.map((step) => <li key={step.id}>{step.name}</li>)}</ol><p>Approval makes these steps available to reuse in a project setup.</p></>}
          {permissions && <div className="review-permissions"><strong>Execution permissions</strong>
            <p>{permissions.sandboxMode === 'workspace' ? 'Read and write' : permissions.sandboxMode === 'isolated' ? 'Isolated' : 'Read-only'} · {permissions.allowedWorkspacePaths.join(', ')}</p>
            <p>Allowed tools: {permissions.allowedTools.join(', ') || 'None'}. Destructive-action approval: {permissions.requireApprovalForDestructiveActions ? 'Required' : 'Not required'}.</p>
            <p>Approval lets the owner prepare a run with this setup.</p>
          </div>}
          {item.instructions && <p className="approval-instructions">{item.instructions}</p>}
          {Boolean(item.decisionInputs?.length) && <div className="review-decision-inputs"><strong>Provided for this decision</strong><dl>{item.decisionInputs?.map(({ key, preview }) => <div key={key}><dt>{key.replaceAll('_', ' ')}</dt><dd>{preview}</dd></div>)}</dl></div>}
          {item.kind === 'run-gate' && <p>Your decision selects the next route for {item.name}.</p>}
          {item.artifacts?.map((artifact) => <a className="intent-link" key={artifact.id} href={`/api/reviews/artifacts?ownerUserId=${encodeURIComponent(item.owner?.id ?? '')}&runId=${encodeURIComponent(item.id)}&artifactId=${encodeURIComponent(artifact.id)}`} target="_blank" rel="noreferrer">Review {artifact.description || artifact.id}</a>)}
          {invalid && <p className="profile-review-error">{item.errors?.[0]}</p>}
          {item.kind === 'run-gate' && <label>Decision feedback (required to revise or stop)<textarea rows={2} value={feedback[key] ?? ''} onChange={(event) => setFeedback((current) => ({ ...current, [key]: event.target.value }))} /></label>}
          <div className="profile-review-actions">
            {item.kind !== 'run-gate' && <button className="dash-button primary" type="button" disabled={Boolean(busy) || invalid} onClick={() => void decide(item)}>{busy === key ? 'Approving…' : item.kind === 'definition' ? 'Approve workflow' : 'Approve project setup'}</button>}
            {item.kind === 'run-gate' && item.options?.map((option) => <button className={`dash-button ${option.action === 'continue' ? 'primary' : option.action === 'stop' ? 'danger' : 'secondary'}`} type="button" key={option.id} disabled={Boolean(busy) || option.action !== 'continue' && feedbackMissing} onClick={() => void decide(item, { keyword: option.keyword })}>
              {option.label} · {option.action === 'continue' ? 'Continue' : option.action === 'revise' ? 'Revise' : 'Stop'}
            </button>)}
            {item.kind === 'run-gate' && !item.options?.length && <>
              <button className="dash-button primary" type="button" disabled={Boolean(busy)} onClick={() => void decide(item, { decision: 'approved' })}>Approve and continue</button>
              <button className="dash-button secondary" type="button" disabled={Boolean(busy) || feedbackMissing} onClick={() => void decide(item, { decision: 'revision-requested' })}>Request revision</button>
              <button className="dash-button danger" type="button" disabled={Boolean(busy) || feedbackMissing} onClick={() => void decide(item, { decision: 'rejected' })}>Reject and stop</button>
            </>}
          </div>
        </div>
      </details>;
    })}</div>
  </section>;
}
