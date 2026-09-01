import { validateWorkflowGraph, type HarnessPolicy, type NodeType, type WorkflowEdge, type WorkflowPlan } from './models';
import type { ProjectWorkflow, Skill, SkillVersionReference } from './workspace';

export const RUN_SCHEMA_VERSION = 1;
export const COMPILED_WORKFLOW_SCHEMA_VERSION = 1;

export type WorkflowRunStatus = 'compiled' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
export type NodeRunStatus = 'pending' | 'running' | 'waiting-approval' | 'completed' | 'failed' | 'skipped';

export interface CompiledWorkflowNode {
  id: string;
  name: string;
  type: NodeType;
  focusedPrompt: string;
  skillVersions: SkillVersionReference[];
  inputKeys: string[];
  outputKeys: string[];
  retryLimit: number;
  requiresApproval: boolean;
}

export interface CompiledWorkflow {
  schemaVersion: number;
  sourcePlanId: string;
  workflowId: string;
  workflowVersion: number;
  assignmentId: string;
  projectId: string;
  rootPath: string;
  entryNodeIds: string[];
  nodes: CompiledWorkflowNode[];
  edges: WorkflowEdge[];
  harness: HarnessPolicy;
  maxLoopIterations: number;
  compiledAt: string;
}

export interface NodeRun {
  nodeId: string;
  taskId: string;
  status: NodeRunStatus;
  attempt: number;
  startedAt?: string;
  completedAt?: string;
  output?: Record<string, unknown>;
  error?: string;
}

export interface WorkflowRun {
  id: string;
  schemaVersion: number;
  userId: string;
  projectId: string;
  workflowId: string;
  workflowVersion: number;
  assignmentId: string;
  sourcePlanId: string;
  rootPath: string;
  status: WorkflowRunStatus;
  compiledWorkflow: CompiledWorkflow;
  nodeRuns: NodeRun[];
  createdAt: string;
  updatedAt: string;
}

export interface CompilationResult { run?: WorkflowRun; errors: string[]; warnings: string[] }

function normalized(value: string) {
  return value.trim().replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/\/$/, '').toLowerCase();
}

function withinRoot(candidate: string, root: string) {
  const child = normalized(candidate);
  const parent = normalized(root);
  return child === parent || child.startsWith(`${parent}/`);
}

export function compileWorkflowRun(userId: string, plan: WorkflowPlan, assignment: ProjectWorkflow, skills: Skill[]): CompilationResult {
  const errors: string[] = [];
  if (assignment.status !== 'ready') errors.push('Only a ready project assignment can be compiled.');
  if (assignment.workflowId !== plan.id) errors.push('Assignment workflow does not match the source plan.');
  if (!assignment.permissions.allowedWorkspacePaths.length) errors.push('At least one approved workspace path is required.');
  for (const allowedPath of assignment.permissions.allowedWorkspacePaths) if (!withinRoot(allowedPath, assignment.rootPath)) errors.push(`Runtime workspace path is outside the approved root: ${allowedPath}.`);
  const graph = validateWorkflowGraph(plan, skills, assignment);
  errors.push(...graph.errors);
  if (errors.length) return { errors: Array.from(new Set(errors)), warnings: graph.warnings };

  const selected = new Map(assignment.selectedSkills.map((reference) => [reference.skillId, reference]));
  const incoming = new Set(plan.edges.map((edge) => edge.to));
  const timestamp = new Date().toISOString();
  const runId = `run_${crypto.randomUUID()}`;
  const compiledWorkflow: CompiledWorkflow = {
    schemaVersion: COMPILED_WORKFLOW_SCHEMA_VERSION,
    sourcePlanId: plan.id,
    workflowId: assignment.workflowId,
    workflowVersion: assignment.workflowVersion,
    assignmentId: assignment.id,
    projectId: assignment.projectId,
    rootPath: assignment.rootPath,
    entryNodeIds: plan.nodes.filter((node) => !incoming.has(node.id)).map((node) => node.id),
    nodes: plan.nodes.map((node) => ({
      id: node.id,
      name: node.name,
      type: node.type,
      focusedPrompt: node.prompt,
      skillVersions: node.skillIds.flatMap((skillId) => selected.get(skillId) ? [{ ...selected.get(skillId) as SkillVersionReference }] : []),
      inputKeys: [...node.inputKeys],
      outputKeys: [...node.outputKeys],
      retryLimit: node.retryLimit,
      requiresApproval: node.requiresApproval
    })),
    edges: plan.edges.map((edge) => ({ ...edge })),
    harness: structuredClone(plan.harness),
    maxLoopIterations: plan.harness.maxLoopIterations,
    compiledAt: timestamp
  };
  return {
    errors: [],
    warnings: graph.warnings,
    run: {
      id: runId,
      schemaVersion: RUN_SCHEMA_VERSION,
      userId,
      projectId: assignment.projectId,
      workflowId: assignment.workflowId,
      workflowVersion: assignment.workflowVersion,
      assignmentId: assignment.id,
      sourcePlanId: plan.id,
      rootPath: assignment.rootPath,
      status: 'compiled',
      compiledWorkflow,
      nodeRuns: compiledWorkflow.nodes.map((node) => ({ nodeId: node.id, taskId: `${runId}:${node.id}`, status: 'pending', attempt: 0 })),
      createdAt: timestamp,
      updatedAt: timestamp
    }
  };
}

export function validateWorkflowRun(value: WorkflowRun): string[] {
  const errors: string[] = [];
  if (!value.id?.startsWith('run_')) errors.push('Run id is invalid.');
  if (value.schemaVersion !== RUN_SCHEMA_VERSION) errors.push('Run schema version is invalid.');
  if (!value.userId || !value.projectId || !value.workflowId || !value.assignmentId || !value.sourcePlanId) errors.push('Run identity is incomplete.');
  if (!['compiled', 'running', 'paused', 'completed', 'failed', 'cancelled'].includes(value.status)) errors.push('Run status is invalid.');
  if (value.compiledWorkflow.nodes.length !== value.nodeRuns.length) errors.push('Every compiled node requires a node-run record.');
  if (value.compiledWorkflow.maxLoopIterations < 1) errors.push('Compiled loop limit must be positive.');
  return errors;
}
