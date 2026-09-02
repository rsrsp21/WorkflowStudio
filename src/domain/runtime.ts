import { boundedLoopBackEdgeKeys, validateWorkflowGraph, type HarnessPolicy, type NodeType, type WorkflowCompletionContract, type WorkflowEdge, type WorkflowPlan, type WorkflowValueType } from './models';
import type { ProjectWorkflow, Skill, SkillVersionReference } from './workspace';
import { assertRuntimeWorkspaceBoundary, canonicalWorkspacePath, isWithinWorkspaceRoot } from './workspace-boundary';

export const RUN_SCHEMA_VERSION = 1;
export const COMPILED_WORKFLOW_SCHEMA_VERSION = 1;

export type WorkflowRunStatus = 'compiled' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
export type NodeRunStatus = 'pending' | 'running' | 'waiting-approval' | 'completed' | 'failed' | 'skipped';
export type RuntimeFailureKind = 'validation' | 'tool' | 'human-rejection' | 'missing-context' | 'blocked-action';
export type EdgeRunStatus = 'pending' | 'selected' | 'rejected';
export type RunEventType =
  | 'run.compiled'
  | 'node.started'
  | 'node.waiting-approval'
  | 'node.completed'
  | 'node.retry-scheduled'
  | 'node.failed'
  | 'node.recovered'
  | 'route.selected'
  | 'loop.iterated'
  | 'loop.exhausted'
  | 'run.completed'
  | 'run.failed';

export interface CompiledWorkflowNode {
  id: string;
  name: string;
  type: NodeType;
  focusedPrompt: string;
  skillVersions: SkillVersionReference[];
  inputKeys: string[];
  outputKeys: string[];
  outputSchemas?: Record<string, WorkflowValueType>;
  requiredArtifacts?: string[];
  retryLimit: number;
  requiresApproval: boolean;
}

export interface CompiledWorkflow {
  schemaVersion: number;
  sourcePlanId: string;
  workflowId: string;
  workflowVersion: number;
  assignmentId: string;
  assignmentConfigurationVersion: number;
  projectId: string;
  rootPath: string;
  assignmentInputs: Record<string, string>;
  entryNodeIds: string[];
  nodes: CompiledWorkflowNode[];
  edges: WorkflowEdge[];
  harness: HarnessPolicy;
  maxLoopIterations: number;
  completionContract?: WorkflowCompletionContract;
  compiledAt: string;
}

export interface NodeRun {
  nodeId: string;
  taskId: string;
  status: NodeRunStatus;
  attempt: number;
  iteration: number;
  input?: Record<string, unknown>;
  startedAt?: string;
  completedAt?: string;
  output?: Record<string, unknown>;
  selectedCondition?: string;
  summary?: string;
  artifactIds: string[];
  providerThreadId?: string;
  error?: string;
  failureKind?: RuntimeFailureKind;
}

export interface EdgeRun {
  edgeIndex: number;
  from: string;
  to: string;
  condition: string;
  status: EdgeRunStatus;
  traversalCount: number;
}

export interface RunArtifact {
  id: string;
  runId: string;
  nodeId: string;
  taskId: string;
  path: string;
  description: string;
  rootPath: string;
  sandboxMode: HarnessPolicy['sandboxMode'];
  writeAllowed: boolean;
  createdAt: string;
}

export interface RunEvent {
  id: string;
  sequence: number;
  runId: string;
  type: RunEventType;
  timestamp: string;
  nodeId?: string;
  taskId?: string;
  message: string;
  data?: Record<string, unknown>;
}

export interface WorkflowRun {
  id: string;
  schemaVersion: number;
  userId: string;
  projectId: string;
  workflowId: string;
  workflowVersion: number;
  assignmentId: string;
  assignmentConfigurationVersion: number;
  sourcePlanId: string;
  rootPath: string;
  status: WorkflowRunStatus;
  compiledWorkflow: CompiledWorkflow;
  nodeRuns: NodeRun[];
  edgeRuns: EdgeRun[];
  loopIterations: Record<string, number>;
  artifacts: RunArtifact[];
  events: RunEvent[];
  idempotencyKey?: string;
  idempotencyFingerprint?: string;
  processedActionKeys?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CompilationResult { run?: WorkflowRun; errors: string[]; warnings: string[] }

export function appendRunEvent(run: WorkflowRun, event: Omit<RunEvent, 'id' | 'sequence' | 'runId'>): RunEvent {
  const sequence = run.events.length + 1;
  const record: RunEvent = { ...event, id: `${run.id}:event:${sequence}`, sequence, runId: run.id };
  run.events.push(record);
  return record;
}

export function hydrateWorkflowRun(value: WorkflowRun): WorkflowRun {
  const run = structuredClone(value);
  run.nodeRuns = run.nodeRuns.map((node) => ({ ...node, iteration: node.iteration ?? 0, artifactIds: node.artifactIds ?? [] }));
  run.edgeRuns ??= run.compiledWorkflow.edges.map((edge, edgeIndex) => ({ edgeIndex, from: edge.from, to: edge.to, condition: edge.condition?.trim() ?? '', status: 'pending', traversalCount: 0 }));
  run.loopIterations ??= {};
  run.compiledWorkflow.assignmentInputs ??= {};
  run.compiledWorkflow.assignmentConfigurationVersion ??= run.assignmentConfigurationVersion ?? 1;
  run.assignmentConfigurationVersion ??= run.compiledWorkflow.assignmentConfigurationVersion;
  run.compiledWorkflow.completionContract ??= { requiredOutputKeys: [], requiredArtifacts: [] };
  run.compiledWorkflow.nodes = run.compiledWorkflow.nodes.map((node) => ({ ...node, outputSchemas: node.outputSchemas ?? {}, requiredArtifacts: node.requiredArtifacts ?? [] }));
  run.artifacts ??= [];
  run.events ??= [{ id: `${run.id}:event:1`, sequence: 1, runId: run.id, type: 'run.compiled', timestamp: run.createdAt, message: 'Approved assignment compiled into a durable run.' }];
  run.processedActionKeys ??= [];
  return run;
}

export function compileWorkflowRun(userId: string, plan: WorkflowPlan, assignment: ProjectWorkflow, skills: Skill[], requestedRunId?: string): CompilationResult {
  const errors: string[] = [];
  if (assignment.status !== 'ready') errors.push('Only a ready project assignment can be compiled.');
  if (!assignment.approval) errors.push('Only an explicitly approved project assignment can be compiled.');
  if (assignment.workflowId !== plan.id) errors.push('Assignment workflow does not match the source plan.');
  if (!assignment.permissions.allowedWorkspacePaths.length) errors.push('At least one approved workspace path is required.');
  for (const allowedPath of assignment.permissions.allowedWorkspacePaths) if (!isWithinWorkspaceRoot(allowedPath, assignment.rootPath)) errors.push(`Runtime workspace path is outside the approved root: ${allowedPath}.`);
  try {
    const approvedRoot = canonicalWorkspacePath(assignment.rootPath);
    const onlyAllowedPath = assignment.permissions.allowedWorkspacePaths[0] ?? '';
    const exactRoot = isWithinWorkspaceRoot(onlyAllowedPath, approvedRoot) && isWithinWorkspaceRoot(approvedRoot, onlyAllowedPath);
    if (assignment.permissions.allowedWorkspacePaths.length !== 1 || !exactRoot) {
      errors.push('Runtime workspace access must contain only the approved project root.');
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : 'Runtime workspace path is invalid.');
  }
  const graph = validateWorkflowGraph(plan, skills, assignment);
  errors.push(...graph.errors);
  if (errors.length) return { errors: Array.from(new Set(errors)), warnings: graph.warnings };

  const selected = new Map(assignment.selectedSkills.map((reference) => [reference.skillId, reference]));
  const loopBackEdges = boundedLoopBackEdgeKeys(plan);
  const incoming = new Set(plan.edges.filter((edge) => !loopBackEdges.has(`${edge.from}->${edge.to}`)).map((edge) => edge.to));
  const timestamp = new Date().toISOString();
  const runId = requestedRunId ?? `run_${crypto.randomUUID()}`;
  const approvedRoot = canonicalWorkspacePath(assignment.rootPath);
  const compiledHarness: HarnessPolicy = {
    ...structuredClone(plan.harness),
    sandboxMode: assignment.permissions.sandboxMode,
    allowedTools: [...assignment.permissions.allowedTools],
    allowedWorkspacePaths: [approvedRoot],
    requireApprovalForDestructiveActions: assignment.permissions.requireApprovalForDestructiveActions
  };
  const compiledWorkflow: CompiledWorkflow = {
    schemaVersion: COMPILED_WORKFLOW_SCHEMA_VERSION,
    sourcePlanId: plan.id,
    workflowId: assignment.workflowId,
    workflowVersion: assignment.workflowVersion,
    assignmentId: assignment.id,
    assignmentConfigurationVersion: assignment.configurationVersion ?? 1,
    projectId: assignment.projectId,
    rootPath: approvedRoot,
    assignmentInputs: structuredClone(assignment.inputOverrides),
    entryNodeIds: plan.nodes.filter((node) => !incoming.has(node.id)).map((node) => node.id),
    nodes: plan.nodes.map((node) => ({
      id: node.id,
      name: node.name,
      type: node.type,
      focusedPrompt: node.prompt,
      skillVersions: node.skillIds.flatMap((skillId) => selected.get(skillId) ? [{ ...selected.get(skillId) as SkillVersionReference }] : []),
      inputKeys: [...node.inputKeys],
      outputKeys: [...node.outputKeys],
      outputSchemas: structuredClone(node.outputSchemas ?? {}),
      requiredArtifacts: [...(node.requiredArtifacts ?? [])],
      retryLimit: node.retryLimit,
      requiresApproval: node.requiresApproval
    })),
    edges: plan.edges.map((edge) => ({ ...edge })),
    harness: compiledHarness,
    maxLoopIterations: plan.harness.maxLoopIterations,
    completionContract: structuredClone(plan.completionContract ?? { requiredOutputKeys: [], requiredArtifacts: [] }),
    compiledAt: timestamp
  };
  const run: WorkflowRun = {
      id: runId,
      schemaVersion: RUN_SCHEMA_VERSION,
      userId,
      projectId: assignment.projectId,
      workflowId: assignment.workflowId,
      workflowVersion: assignment.workflowVersion,
      assignmentId: assignment.id,
      assignmentConfigurationVersion: assignment.configurationVersion ?? 1,
      sourcePlanId: plan.id,
      rootPath: approvedRoot,
      status: 'compiled',
      compiledWorkflow,
      nodeRuns: compiledWorkflow.nodes.map((node) => ({ nodeId: node.id, taskId: `${runId}:${node.id}`, status: 'pending', attempt: 0, iteration: 0, artifactIds: [] })),
      edgeRuns: compiledWorkflow.edges.map((edge, edgeIndex) => ({ edgeIndex, from: edge.from, to: edge.to, condition: edge.condition?.trim() ?? '', status: 'pending', traversalCount: 0 })),
      loopIterations: {},
      artifacts: [],
      events: [],
      processedActionKeys: [],
      createdAt: timestamp,
      updatedAt: timestamp
  };
  appendRunEvent(run, { type: 'run.compiled', timestamp, message: 'Approved assignment compiled into a durable run.' });
  return {
    errors: [],
    warnings: graph.warnings,
    run
  };
}

export function validateWorkflowRun(value: WorkflowRun): string[] {
  const errors: string[] = [];
  if (!value.id?.startsWith('run_')) errors.push('Run id is invalid.');
  if (value.schemaVersion !== RUN_SCHEMA_VERSION) errors.push('Run schema version is invalid.');
  if (!value.userId || !value.projectId || !value.workflowId || !value.assignmentId || !value.sourcePlanId) errors.push('Run identity is incomplete.');
  if (!Number.isInteger(value.assignmentConfigurationVersion) || value.assignmentConfigurationVersion < 1 || value.compiledWorkflow.assignmentConfigurationVersion !== value.assignmentConfigurationVersion) errors.push('Run assignment configuration version is invalid.');
  if (!isWithinWorkspaceRoot(value.rootPath, value.compiledWorkflow.rootPath) || !isWithinWorkspaceRoot(value.compiledWorkflow.rootPath, value.rootPath)) errors.push('Run root does not match its compiled project root.');
  try { assertRuntimeWorkspaceBoundary(value.compiledWorkflow.rootPath, value.compiledWorkflow.harness); }
  catch (error) { errors.push(error instanceof Error ? error.message : 'Compiled runtime workspace boundary is invalid.'); }
  if (!['compiled', 'running', 'paused', 'completed', 'failed', 'cancelled'].includes(value.status)) errors.push('Run status is invalid.');
  if (value.compiledWorkflow.nodes.length !== value.nodeRuns.length) errors.push('Every compiled node requires a node-run record.');
  if (!value.compiledWorkflow.assignmentInputs || typeof value.compiledWorkflow.assignmentInputs !== 'object' || Array.isArray(value.compiledWorkflow.assignmentInputs)) errors.push('Compiled assignment inputs are invalid.');
  if (value.compiledWorkflow.edges.length !== value.edgeRuns.length) errors.push('Every compiled edge requires an edge-run record.');
  if (value.compiledWorkflow.maxLoopIterations < 1) errors.push('Compiled loop limit must be positive.');
  if (!value.compiledWorkflow.completionContract || !Array.isArray(value.compiledWorkflow.completionContract.requiredOutputKeys) || !Array.isArray(value.compiledWorkflow.completionContract.requiredArtifacts)) errors.push('Compiled completion contract is invalid.');
  const compiledIds = new Set(value.compiledWorkflow.nodes.map((node) => node.id));
  const nodeRunIds = new Set(value.nodeRuns.map((node) => node.nodeId));
  if (compiledIds.size !== value.compiledWorkflow.nodes.length || nodeRunIds.size !== value.nodeRuns.length) errors.push('Run node identities must be unique.');
  if ([...compiledIds].some((id) => !nodeRunIds.has(id))) errors.push('Every compiled node must have a matching node run.');
  if (value.nodeRuns.some((node) => !['pending', 'running', 'waiting-approval', 'completed', 'failed', 'skipped'].includes(node.status))) errors.push('Node run status is invalid.');
  if (value.nodeRuns.some((node) => !Number.isInteger(node.attempt) || node.attempt < 0)) errors.push('Node attempts must be non-negative integers.');
  if (value.nodeRuns.some((node) => !Number.isInteger(node.iteration) || node.iteration < 0)) errors.push('Node iterations must be non-negative integers.');
  if (value.nodeRuns.some((node) => !Array.isArray(node.artifactIds))) errors.push('Node artifact references are invalid.');
  if (value.nodeRuns.some((node) => node.failureKind !== undefined && !['validation', 'tool', 'human-rejection', 'missing-context', 'blocked-action'].includes(node.failureKind))) errors.push('Node failure classification is invalid.');
  if (value.edgeRuns.some((edge) => !['pending', 'selected', 'rejected'].includes(edge.status) || !Number.isInteger(edge.traversalCount) || edge.traversalCount < 0)) errors.push('Edge run state is invalid.');
  if (Object.values(value.loopIterations).some((count) => !Number.isInteger(count) || count < 0 || count > value.compiledWorkflow.maxLoopIterations)) errors.push('Loop iteration state is invalid.');
  if (!Array.isArray(value.artifacts) || value.artifacts.length > 1000 || value.artifacts.some((artifact) => artifact.runId !== value.id || !compiledIds.has(artifact.nodeId) || !artifact.id || !artifact.path || artifact.rootPath !== value.rootPath)) errors.push('Run artifacts are invalid.');
  if (!Array.isArray(value.events) || value.events.length > 100_000 || value.events.some((event, index) => event.runId !== value.id || event.sequence !== index + 1 || event.id !== `${value.id}:event:${index + 1}` || !event.timestamp || !event.message)) errors.push('Run event journal is invalid.');
  if (value.idempotencyKey !== undefined && (typeof value.idempotencyKey !== 'string' || !value.idempotencyKey.trim() || value.idempotencyKey.length > 128)) errors.push('Run idempotency key is invalid.');
  if (value.idempotencyFingerprint !== undefined && (typeof value.idempotencyFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(value.idempotencyFingerprint))) errors.push('Run idempotency fingerprint is invalid.');
  if (value.processedActionKeys !== undefined && (!Array.isArray(value.processedActionKeys) || value.processedActionKeys.length > 10_000 || new Set(value.processedActionKeys).size !== value.processedActionKeys.length || value.processedActionKeys.some((key) => typeof key !== 'string' || !key.trim() || key.length > 128))) errors.push('Run action idempotency keys are invalid.');
  const artifactIds = new Set(value.artifacts.map((artifact) => artifact.id));
  if (value.nodeRuns.some((node) => node.artifactIds.some((id) => !artifactIds.has(id)))) errors.push('Node references an unavailable run artifact.');
  if (value.nodeRuns.filter((node) => node.status === 'running' || node.status === 'waiting-approval').length > 1) errors.push('Sequential runs cannot have more than one active node.');
  return errors;
}
