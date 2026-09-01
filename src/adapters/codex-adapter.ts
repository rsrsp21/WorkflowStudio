import type { PlanningRequest, PlanningResult } from '@/src/domain/planning';

export type CodexPlanningRequest = PlanningRequest;

/** Deliberately separate from planning so execution cannot consume planning input accidentally. */
export interface CodexFocusedTaskRequest {
  runId: string;
  taskId: string;
  prompt: string;
  workspacePath: string;
}

export interface CodexAdapter {
  createPlanningThread(request: CodexPlanningRequest, onEvent?: (event: CodexEvent) => void): Promise<PlanningResult>;
  runFocusedTask(request: CodexFocusedTaskRequest): Promise<unknown>;
}

export interface CodexEvent {
  type: string;
  message?: string;
  threadId?: string;
  stream?: 'stdout' | 'stderr';
  raw?: string;
}

/** @deprecated Use CodexEvent. Kept for compatibility with the legacy CLI adapter. */
export type CodexCliEvent = CodexEvent;

/** Fallback used when the local Codex CLI is unavailable or not yet configured. */
export class LocalCodexAdapter implements CodexAdapter {
  async createPlanningThread(): Promise<PlanningResult> {
    return { ok: false, error: { code: 'PROVIDER_FAILURE', message: 'Codex CLI is not configured or could not be started.' } };
  }

  async runFocusedTask(): Promise<never> { throw new Error('Focused Codex execution is not configured in the planning adapter.'); }
}
