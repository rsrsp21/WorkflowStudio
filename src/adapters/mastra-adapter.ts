import type { WorkflowPlan } from '@/src/domain/models';
import { compileWorkflowRun, type CompilationResult } from '@/src/domain/runtime';
import type { ProjectWorkflow, Skill } from '@/src/domain/workspace';

export interface MastraAdapter {
  compile(userId: string, plan: WorkflowPlan, assignment: ProjectWorkflow, skills: Skill[], requestedRunId?: string): Promise<CompilationResult>;
  execute(runId: string): Promise<unknown>;
}

export class LocalMastraAdapter implements MastraAdapter {
  async compile(userId: string, plan: WorkflowPlan, assignment: ProjectWorkflow, skills: Skill[], requestedRunId?: string): Promise<CompilationResult> {
    return compileWorkflowRun(userId, plan, assignment, skills, requestedRunId);
  }

  async execute(): Promise<never> {
    throw new Error('Mastra execution adapter is not configured yet.');
  }
}
