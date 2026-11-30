import type { WorkflowRun } from '@/src/domain/runtime';
import { isTerminalRunStatus } from '@/src/domain/run-timing';

export function runStepProgress({ nodeRuns, status }: Pick<WorkflowRun, 'nodeRuns' | 'status'>) {
  const completed = nodeRuns.filter((node) => node.status === 'completed').length;
  const skipped = nodeRuns.filter((node) => node.status === 'skipped').length;
  const stepsInPath = nodeRuns.length - skipped;
  const completion = isTerminalRunStatus(status) ? `${completed} completed` : `${completed} of ${stepsInPath} completed`;
  return { completed, stepsInPath, label: `${completion} · ${skipped} skipped` };
}
