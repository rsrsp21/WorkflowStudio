import Link from 'next/link';
import type { AuthUser } from '@/src/auth/auth';
import type { WorkflowRunStatus } from '@/src/domain/runtime';
import CompanionDownload from './companion-download';
import ReviewQueue from './review-queue';
import StudioPageShell from './studio-page-shell';
import UiIcon from './ui-icon';

export interface HomeRun {
  id: string;
  name: string;
  status: WorkflowRunStatus;
  stepName?: string;
  needsInput: boolean;
  needsDecision: boolean;
  readyToResume: boolean;
  waitingForReviewer: boolean;
  needsPermission: boolean;
  waitingForRuntime: boolean;
}

function runState(run: HomeRun) {
  if (run.needsPermission) return 'Local action to review';
  if (run.needsDecision) return 'Decision needed';
  if (run.needsInput) return 'Input needed';
  if (run.readyToResume) return 'Decision recorded · ready to resume';
  if (run.waitingForReviewer) return 'Waiting for a reviewer';
  if (run.waitingForRuntime) return 'Waiting for local runtime';
  if (run.status === 'compiled') return 'Ready to start';
  if (run.status === 'paused') return 'Paused';
  return 'In progress';
}

function RunList({ runs }: { runs: HomeRun[] }) {
  return <ul className="home-run-list">
    {runs.slice(0, 4).map((run) => <li key={run.id}>
      <Link href={`/runs/${encodeURIComponent(run.id)}`}>
        <div><strong>{run.name}</strong>{run.stepName && <small>{run.stepName}</small>}</div>
        <span>{runState(run)}</span><UiIcon name="arrow-right" />
      </Link>
    </li>)}
  </ul>;
}

export default function StudioHome({ user, runs = [] }: { user?: AuthUser; runs?: HomeRun[] }) {
  const needsAttention = (run: HomeRun) => run.needsInput || run.needsDecision || run.needsPermission;
  const attention = runs.filter(needsAttention);
  const active = runs.filter((run) => !needsAttention(run));
  const canReview = user?.role === 'reviewer' || user?.role === 'administrator';

  return <StudioPageShell initialUser={user} currentPath="/studio" className="studio-home">
    <section className="home-welcome" aria-labelledby="studio-title">
      <div>
        <h1 id="studio-title">Workflow Studio</h1>
        <p>Turn a repeatable task into steps your team can review, run, and verify.</p>
        <div className="home-start-actions">
          <Link className="dash-button primary" href="/workflows/new"><UiIcon name="plus" />Start new work</Link>
          <Link className="dash-button secondary" href="/workflows">Use an existing workflow<UiIcon name="arrow-right" /></Link>
        </div>
      </div>
      <div className="home-journey" aria-label="How a workflow runs">
        <span><UiIcon name="file" />Describe</span>
        <UiIcon name="arrow-right" />
        <span><UiIcon name="workflow" />Review</span>
        <UiIcon name="arrow-right" />
        <span><UiIcon name="activity" />Run</span>
      </div>
    </section>
    <div className="home-panels">
      <section className="intent-panel" aria-labelledby="home-decisions">
        <div className="intent-heading"><span><UiIcon name="lock" /></span><h2 id="home-decisions">Needs your attention</h2></div>
        {attention.length ? <RunList runs={attention} /> : <p className="intent-empty">Your runs have no pending inputs, approvals, or permission requests.</p>}
        {canReview && <details className="studio-disclosure"><summary>Review requests from your team</summary><ReviewQueue /></details>}
        {attention.length > 4 && <Link className="intent-link" href="/runs">View all runs <UiIcon name="arrow-right" /></Link>}
      </section>
      <section className="intent-panel" aria-labelledby="home-continue">
        <div className="intent-heading"><span><UiIcon name="activity" /></span><h2 id="home-continue">Continue a run</h2></div>
        {active.length ? <RunList runs={active} /> : <p className="intent-empty">Runs you prepare or start appear here.</p>}
        <Link className="intent-link" href="/runs">Find past runs and results <UiIcon name="arrow-right" /></Link>
      </section>
    </div>
    <div className="home-utilities">
      <div><strong>Building a software product?</strong><p>Start with requirements, a delivery plan, and review checkpoints.</p><Link className="intent-link" href="/products/new">Create end-to-end product <UiIcon name="arrow-right" /></Link></div>
      <div><strong>Connect your computer</strong><p>The companion lets workflows use the project folders you approve.</p><CompanionDownload /></div>
    </div>
  </StudioPageShell>;
}
