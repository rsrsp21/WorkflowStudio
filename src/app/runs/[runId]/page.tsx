import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requirePageUser } from '@/src/auth/auth';
import RunSummaryPage from '@/src/components/run-summary-page';
import { RunRepository } from '@/src/storage/run-repository';
import { WorkflowRepository } from '@/src/storage/workflow-repository';
import { listRuntimeToolApprovalsForRun } from '@/src/storage/runtime-connection-repository';
import { canPerformGovernedAction } from '@/src/domain/authorization';

export const metadata: Metadata = { title: 'Run details' };

export default async function RunRoute({ params }: { params: Promise<{ runId: string }> }) {
  const user = await requirePageUser();
  const { runId } = await params;
  const run = await new RunRepository().read(user.id, runId);
  if (!run) notFound();
  const [workflows, approvals] = await Promise.all([
    new WorkflowRepository().readAll(user.id),
    listRuntimeToolApprovalsForRun(user.id, runId)
  ]);
  return <RunSummaryPage run={run} workflowName={workflows.find((workflow) => workflow.id === run.workflowId)?.name} initialToolApprovals={approvals} canDecide={canPerformGovernedAction(user, 'decide-workflow-gate')} />;
}
