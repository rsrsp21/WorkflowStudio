import type { Metadata } from 'next';
import { requirePageUser } from '@/src/auth/auth';
import StudioHome from '@/src/components/studio-home';
import { RunRepository } from '@/src/storage/run-repository';
import { WorkflowRepository } from '@/src/storage/workflow-repository';
import { listRunsWithPendingToolApprovals } from '@/src/storage/runtime-connection-repository';
import { canPerformGovernedAction } from '@/src/domain/authorization';

export const metadata: Metadata = { title: 'Studio' };

export default async function StudioPage() {
  const user = await requirePageUser();
  const [runs, workflows, actionRunIds] = await Promise.all([
    new RunRepository().readOpenRuns(user.id),
    new WorkflowRepository().readAll(user.id),
    listRunsWithPendingToolApprovals(user.id)
  ]);
  const names = new Map(workflows.map((workflow) => [workflow.id, workflow.name]));
  const canDecide = canPerformGovernedAction(user, 'decide-workflow-gate');
  return <StudioHome user={user} runs={runs.map((run) => {
    const approval = run.nodeRuns.find((node) => node.status === 'waiting-approval');
    const decision = approval && run.approvalRecords.findLast((record) => record.nodeId === approval.nodeId && !record.resumedAt);
    const active = run.nodeRuns.find((node) => node.status === 'running');
    const stepName = run.compiledWorkflow.nodes.find((node) => node.id === (run.pendingInput?.nodeId ?? approval?.nodeId ?? active?.nodeId))?.name;
    return {
      id: run.id,
      name: names.get(run.workflowId) ?? run.workflowId,
      stepName,
      status: run.status,
      needsInput: Boolean(run.pendingInput),
      needsDecision: canDecide && Boolean(approval && !decision?.decision),
      readyToResume: canDecide && Boolean(decision?.decision),
      waitingForReviewer: !canDecide && Boolean(approval),
      needsPermission: actionRunIds.has(run.id),
      waitingForRuntime: Boolean(run.runtimeWaiting)
    };
  })} />;
}
