import { appendRunEvent, type CompiledWorkflowNode, type EdgeRun, type NodeRun, type RunArtifact, type RuntimeFailureKind, type WorkflowRun } from './runtime';
import { assertRuntimeWorkspaceBoundary, isWithinWorkspaceRoot, resolveArtifactPath } from './workspace-boundary';

export interface FocusedNodeTask {
  runId: string;
  taskId: string;
  node: CompiledWorkflowNode;
  input: Record<string, unknown>;
  edgeConditions: string[];
  harness: WorkflowRun['compiledWorkflow']['harness'];
  context: {
    userId: string;
    projectId: string;
    workflowId: string;
    workflowVersion: number;
    assignmentId: string;
    sourcePlanId: string;
    rootPath: string;
  };
}

export interface NodeExecutionResult {
  output: Record<string, unknown>;
  selectedCondition?: string;
  summary?: string;
  artifacts?: Array<Pick<RunArtifact, 'path' | 'description' | 'rootPath' | 'sandboxMode' | 'writeAllowed'>>;
  providerThreadId?: string;
}

export interface NodeTaskExecutor {
  execute(task: FocusedNodeTask): Promise<NodeExecutionResult>;
}

export interface RuntimeTransition {
  run: WorkflowRun;
  nodeRun?: NodeRun;
  task?: FocusedNodeTask;
  kind: 'started' | 'waiting-approval' | 'retried' | 'completed' | 'branched' | 'looped' | 'run-completed' | 'run-failed';
}

export interface RunStateStore {
  read(userId: string, id: string): WorkflowRun | null;
  upsert(userId: string, run: WorkflowRun): WorkflowRun;
}

const finishedNodeStatuses = new Set<NodeRun['status']>(['completed', 'failed', 'skipped']);
export const DEFAULT_EDGE_CONDITION = '__default__';

class RuntimeContractError extends Error {
  readonly failureKind: RuntimeFailureKind = 'validation';
}

function classifyExecutionError(error: unknown): RuntimeFailureKind {
  if (error instanceof RuntimeContractError) return error.failureKind;
  const message = error instanceof Error ? error.message.toLowerCase() : '';
  if (message.includes('missing context') || message.includes('context is missing')) return 'missing-context';
  if (message.includes('outside the approved') || message.includes('permission') || message.includes('workspace boundary') || message.includes('blocked action')) return 'blocked-action';
  if (message.includes('focused node output') || message.includes('codex returned invalid json') || message.includes('schema')) return 'validation';
  if (message.includes('rejected by human') || message.includes('human rejection')) return 'human-rejection';
  return 'tool';
}

function copyRun(run: WorkflowRun): WorkflowRun {
  const copy = structuredClone(run);
  copy.edgeRuns ??= copy.compiledWorkflow.edges.map((edge, edgeIndex) => ({ edgeIndex, from: edge.from, to: edge.to, condition: edge.condition?.trim() ?? '', status: 'pending', traversalCount: 0 }));
  copy.loopIterations ??= {};
  copy.nodeRuns = copy.nodeRuns.map((node) => ({ ...node, iteration: node.iteration ?? 0 }));
  return copy;
}

function at(run: WorkflowRun, timestamp: string) {
  run.updatedAt = timestamp;
  return run;
}

function nodeDefinition(run: WorkflowRun, nodeId: string) {
  const node = run.compiledWorkflow.nodes.find((candidate) => candidate.id === nodeId);
  if (!node) throw new Error(`Compiled node was not found: ${nodeId}.`);
  return node;
}

function nodeState(run: WorkflowRun, nodeId: string) {
  const state = run.nodeRuns.find((candidate) => candidate.nodeId === nodeId);
  if (!state) throw new Error(`Node run was not found: ${nodeId}.`);
  return state;
}

function outgoing(run: WorkflowRun, nodeId: string) {
  return run.edgeRuns.filter((edge) => edge.from === nodeId);
}

function incoming(run: WorkflowRun, nodeId: string) {
  return run.edgeRuns.filter((edge) => edge.to === nodeId);
}

function graphPath(run: WorkflowRun, from: string, to: string): string[] | null {
  const queue: Array<{ id: string; path: string[] }> = [{ id: from, path: [from] }];
  const visited = new Set<string>();
  while (queue.length) {
    const current = queue.shift() as { id: string; path: string[] };
    if (current.id === to) return current.path;
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    for (const edge of run.compiledWorkflow.edges.filter((candidate) => candidate.from === current.id)) queue.push({ id: edge.to, path: [...current.path, edge.to] });
  }
  return null;
}

function isBackEdge(run: WorkflowRun, edge: Pick<EdgeRun, 'from' | 'to'>) {
  return graphPath(run, edge.to, edge.from) !== null;
}

function activeAncestorIds(run: WorkflowRun, nodeId: string) {
  const ancestors = new Set<string>();
  const queue = incoming(run, nodeId).filter((edge) => edge.status === 'selected').map((edge) => edge.from);
  while (queue.length) {
    const id = queue.shift() as string;
    if (ancestors.has(id)) continue;
    ancestors.add(id);
    queue.push(...incoming(run, id).filter((edge) => edge.status === 'selected').map((edge) => edge.from));
  }
  return ancestors;
}

export function resolveNodeInput(run: WorkflowRun, nodeId: string): Record<string, unknown> {
  const node = nodeDefinition(run, nodeId);
  const ancestors = activeAncestorIds(run, nodeId);
  const available = new Map<string, unknown>(Object.entries(run.compiledWorkflow.assignmentInputs ?? {}));
  for (const compiledNode of run.compiledWorkflow.nodes) {
    if (!ancestors.has(compiledNode.id)) continue;
    const output = nodeState(run, compiledNode.id).output;
    if (!output) continue;
    for (const [key, value] of Object.entries(output)) available.set(key, value);
  }
  const input: Record<string, unknown> = {};
  for (const key of node.inputKeys) if (available.has(key)) input[key] = available.get(key);
  return input;
}

function dependenciesResolved(run: WorkflowRun, nodeId: string) {
  const edges = incoming(run, nodeId);
  if (!edges.length) return true;
  if (!edges.some((edge) => edge.status === 'selected')) return false;
  return edges.filter((edge) => !isBackEdge(run, edge)).every((edge) => edge.status !== 'pending');
}

function rejectSkippedPaths(run: WorkflowRun) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const state of run.nodeRuns) {
      if (state.status !== 'pending') continue;
      const edges = incoming(run, state.nodeId);
      if (!edges.length || edges.some((edge) => edge.status === 'pending' || edge.status === 'selected')) continue;
      state.status = 'skipped';
      for (const edge of outgoing(run, state.nodeId)) if (edge.status === 'pending') edge.status = 'rejected';
      changed = true;
    }
  }
}

export function nextRunnableNode(source: WorkflowRun): CompiledWorkflowNode | null {
  const run = copyRun(source);
  rejectSkippedPaths(run);
  if (run.nodeRuns.some((node) => node.status === 'running' || node.status === 'waiting-approval')) return null;
  return run.compiledWorkflow.nodes.find((node) => nodeState(run, node.id).status === 'pending' && dependenciesResolved(run, node.id)) ?? null;
}

function focusedTask(run: WorkflowRun, node: CompiledWorkflowNode, state: NodeRun): FocusedNodeTask {
  const edges = outgoing(run, node.id);
  const conditions = edges.map((edge) => edge.condition).filter(Boolean);
  if (conditions.length && edges.some((edge) => !edge.condition)) conditions.push(DEFAULT_EDGE_CONDITION);
  return {
    runId: run.id,
    taskId: state.taskId,
    node: structuredClone(node),
    input: structuredClone(state.input ?? {}),
    edgeConditions: conditions,
    harness: structuredClone(run.compiledWorkflow.harness),
    context: {
      userId: run.userId,
      projectId: run.projectId,
      workflowId: run.workflowId,
      workflowVersion: run.workflowVersion,
      assignmentId: run.assignmentId,
      sourcePlanId: run.sourcePlanId,
      rootPath: run.rootPath
    }
  };
}

export function startNextNode(source: WorkflowRun, timestamp = new Date().toISOString()): RuntimeTransition {
  if (!['compiled', 'running'].includes(source.status)) throw new Error(`Run cannot advance from ${source.status}.`);
  const run = copyRun(source);
  rejectSkippedPaths(run);
  const node = nextRunnableNode(run);
  if (!node) {
    const unresolved = run.nodeRuns.some((candidate) => !finishedNodeStatuses.has(candidate.status));
    if (unresolved) throw new Error('No node is runnable while unfinished nodes remain.');
    run.status = run.nodeRuns.some((candidate) => candidate.status === 'failed') ? 'failed' : 'completed';
    return { run: at(run, timestamp), kind: run.status === 'failed' ? 'run-failed' : 'run-completed' };
  }

  const state = nodeState(run, node.id);
  state.attempt += 1;
  state.input = resolveNodeInput(run, node.id);
  state.startedAt = timestamp;
  state.completedAt = undefined;
  state.output = undefined;
  state.selectedCondition = undefined;
  state.summary = undefined;
  state.artifactIds = [];
  state.providerThreadId = undefined;
  state.error = undefined;
  state.failureKind = undefined;
  if (node.requiresApproval || node.type === 'approval') {
    state.status = 'waiting-approval';
    run.status = 'paused';
    appendRunEvent(run, { type: 'node.waiting-approval', timestamp, nodeId: node.id, taskId: state.taskId, message: `${node.name} is waiting for human approval.`, data: { attempt: state.attempt, iteration: state.iteration } });
    return { run: at(run, timestamp), nodeRun: structuredClone(state), task: focusedTask(run, node, state), kind: 'waiting-approval' };
  }
  state.status = 'running';
  run.status = 'running';
  appendRunEvent(run, { type: 'node.started', timestamp, nodeId: node.id, taskId: state.taskId, message: `${node.name} started.`, data: { attempt: state.attempt, iteration: state.iteration } });
  return { run: at(run, timestamp), nodeRun: structuredClone(state), task: focusedTask(run, node, state), kind: 'started' };
}

function finishRunAtTerminal(run: WorkflowRun, node: CompiledWorkflowNode) {
  if (node.type !== 'success' && node.type !== 'failure') return false;
  for (const state of run.nodeRuns) if (state.status === 'pending') state.status = 'skipped';
  for (const edge of run.edgeRuns) if (edge.status === 'pending') edge.status = 'rejected';
  run.status = node.type === 'success' ? 'completed' : 'failed';
  return true;
}

function validateOutput(node: CompiledWorkflowNode, output: Record<string, unknown>) {
  let serialized: string | undefined;
  try { serialized = JSON.stringify(output); }
  catch { throw new RuntimeContractError('Node output must be JSON serializable.'); }
  if (serialized === undefined) throw new RuntimeContractError('Node output must be a JSON object.');
  if (Buffer.byteLength(serialized, 'utf8') > 1_000_000) throw new RuntimeContractError('Node output exceeds the 1 MB limit.');
  const missing = node.outputKeys.filter((key) => !Object.hasOwn(output, key));
  if (missing.length) throw new RuntimeContractError(`Node output is missing required keys: ${missing.join(', ')}.`);
  const unexpected = Object.keys(output).filter((key) => !node.outputKeys.includes(key));
  if (unexpected.length) throw new RuntimeContractError(`Node output contains undeclared keys: ${unexpected.join(', ')}.`);
  for (const [key, expected] of Object.entries(node.outputSchemas ?? {})) {
    const value = output[key];
    const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
    if (actual !== expected) throw new RuntimeContractError(`Node output ${key} must be ${expected}; received ${actual}.`);
  }
}

function persistArtifacts(run: WorkflowRun, node: CompiledWorkflowNode, state: NodeRun, result: NodeExecutionResult, timestamp: string) {
  const artifacts = result.artifacts ?? [];
  if (artifacts.length > 50 || run.artifacts.length + artifacts.length > 1000) throw new RuntimeContractError('Artifact limit exceeded for this node or run.');
  const missing = (node.requiredArtifacts ?? []).filter((label) => !artifacts.some((artifact) => artifact.description.trim().toLowerCase() === label.trim().toLowerCase()));
  if (missing.length) throw new RuntimeContractError(`Node artifacts are missing required labels: ${missing.join(', ')}.`);
  if (!artifacts.length) return;
  const boundary = assertRuntimeWorkspaceBoundary(run.rootPath, run.compiledWorkflow.harness);
  for (const artifact of artifacts) {
    if (!artifact.description.trim()) throw new RuntimeContractError('Focused node artifact description is required.');
    if (!isWithinWorkspaceRoot(artifact.rootPath, boundary.rootPath) || !isWithinWorkspaceRoot(boundary.rootPath, artifact.rootPath)) throw new Error('Focused node artifact root does not match the approved project root.');
    if (artifact.sandboxMode !== run.compiledWorkflow.harness.sandboxMode || artifact.writeAllowed !== boundary.writeAllowed) throw new Error('Focused node artifact permissions do not match the compiled harness.');
    const id = `${run.id}:artifact:${run.artifacts.length + 1}`;
    run.artifacts.push({ ...artifact, id, runId: run.id, nodeId: node.id, taskId: state.taskId, path: resolveArtifactPath(artifact.path, boundary.rootPath), rootPath: boundary.rootPath, createdAt: timestamp });
    state.artifactIds.push(id);
  }
}

function validateCompletionContract(run: WorkflowRun) {
  const contract = run.compiledWorkflow.completionContract ?? { requiredOutputKeys: [], requiredArtifacts: [] };
  const availableOutputs = new Set(run.nodeRuns.filter((state) => state.status === 'completed').flatMap((state) => Object.keys(state.output ?? {})));
  const missingOutputs = contract.requiredOutputKeys.filter((key) => !availableOutputs.has(key));
  if (missingOutputs.length) throw new RuntimeContractError(`Workflow completion is missing required outputs: ${missingOutputs.join(', ')}.`);
  const artifactLabels = new Set(run.artifacts.map((artifact) => artifact.description.trim().toLowerCase()));
  const missingArtifacts = contract.requiredArtifacts.filter((label) => !artifactLabels.has(label.trim().toLowerCase()));
  if (missingArtifacts.length) throw new RuntimeContractError(`Workflow completion is missing required artifacts: ${missingArtifacts.join(', ')}.`);
}

function selectOutgoingEdges(run: WorkflowRun, nodeId: string, selectedCondition: string) {
  const edges = outgoing(run, nodeId);
  const conditioned = edges.filter((edge) => edge.condition);
  const normalizedSelection = selectedCondition.trim().toLowerCase();
  const hasDefault = edges.some((edge) => !edge.condition);
  if (normalizedSelection && normalizedSelection !== DEFAULT_EDGE_CONDITION && !conditioned.some((edge) => edge.condition.toLowerCase() === normalizedSelection)) throw new Error(`Selected condition is not an outgoing edge: ${selectedCondition}.`);
  if (normalizedSelection === DEFAULT_EDGE_CONDITION && !hasDefault) throw new Error(`Selected condition is not an outgoing edge: ${selectedCondition}.`);
  if (!normalizedSelection && conditioned.length && !edges.some((edge) => !edge.condition)) throw new Error(`Node ${nodeId} must select one explicit outgoing condition.`);
  for (const edge of edges) {
    const selected = conditioned.length
      ? normalizedSelection ? normalizedSelection === DEFAULT_EDGE_CONDITION ? !edge.condition : edge.condition.toLowerCase() === normalizedSelection : !edge.condition
      : true;
    edge.status = selected ? 'selected' : 'rejected';
    if (selected) edge.traversalCount += 1;
  }
}

function resetLoop(run: WorkflowRun, triggeringEdge: EdgeRun, timestamp: string): 'looped' | 'exhausted' {
  const path = graphPath(run, triggeringEdge.to, triggeringEdge.from);
  if (!path) return 'looped';
  const loopNode = run.compiledWorkflow.nodes.find((node) => path.includes(node.id) && node.type === 'loop');
  if (!loopNode) throw new Error(`Selected edge closes a cycle without a loop node: ${triggeringEdge.from} -> ${triggeringEdge.to}.`);
  const currentCount = run.loopIterations[loopNode.id] ?? 0;
  if (currentCount >= run.compiledWorkflow.maxLoopIterations) {
    const loopState = nodeState(run, loopNode.id);
    loopState.status = 'failed';
    loopState.error = `Loop limit exhausted after ${run.compiledWorkflow.maxLoopIterations} iterations.`;
    loopState.completedAt = timestamp;
    for (const state of run.nodeRuns) if (state.status === 'pending') state.status = 'skipped';
    for (const edge of run.edgeRuns) if (edge.status === 'pending') edge.status = 'rejected';
    run.status = 'failed';
    return 'exhausted';
  }
  run.loopIterations[loopNode.id] = currentCount + 1;

  const cycleIds = new Set(path);
  for (const id of cycleIds) {
    const state = nodeState(run, id);
    state.status = 'pending';
    state.attempt = 0;
    state.iteration += 1;
    state.input = undefined;
    state.startedAt = undefined;
    state.completedAt = undefined;
    state.error = undefined;
    state.failureKind = undefined;
    state.selectedCondition = undefined;
  }
  for (const edge of run.edgeRuns) {
    if (cycleIds.has(edge.from)) edge.status = 'pending';
    else if (cycleIds.has(edge.to) && edge.status === 'selected') edge.status = 'rejected';
  }
  triggeringEdge.status = 'selected';
  return 'looped';
}

function routeCompletedNode(run: WorkflowRun, nodeId: string, selectedCondition: string, timestamp: string): 'completed' | 'branched' | 'looped' | 'exhausted' {
  const edges = outgoing(run, nodeId);
  if (!edges.length) return 'completed';
  selectOutgoingEdges(run, nodeId, selectedCondition);
  const selected = edges.filter((edge) => edge.status === 'selected');
  const backEdge = nodeDefinition(run, nodeId).type === 'loop' ? selected.find((edge) => isBackEdge(run, edge)) : undefined;
  if (backEdge) return resetLoop(run, backEdge, timestamp);
  rejectSkippedPaths(run);
  return edges.some((edge) => edge.status === 'rejected') ? 'branched' : 'completed';
}

export function completeNode(source: WorkflowRun, nodeId: string, output: Record<string, unknown>, selectedCondition = '', timestamp = new Date().toISOString(), execution: Omit<NodeExecutionResult, 'output' | 'selectedCondition'> = {}): RuntimeTransition {
  const run = copyRun(source);
  const node = nodeDefinition(run, nodeId);
  const state = nodeState(run, nodeId);
  if (state.status !== 'running' && state.status !== 'waiting-approval') throw new Error(`Node ${nodeId} is not active.`);
  validateOutput(node, output);
  state.status = 'completed';
  state.output = structuredClone(output);
  state.selectedCondition = selectedCondition.trim() || undefined;
  state.summary = execution.summary?.trim() || undefined;
  state.providerThreadId = execution.providerThreadId?.trim() || undefined;
  persistArtifacts(run, node, state, { output, selectedCondition, ...execution }, timestamp);
  state.error = undefined;
  state.failureKind = undefined;
  state.completedAt = timestamp;
  appendRunEvent(run, { type: 'node.completed', timestamp, nodeId: node.id, taskId: state.taskId, message: `${node.name} completed.`, data: { outputKeys: Object.keys(output), artifactIds: [...state.artifactIds], ...(state.selectedCondition ? { selectedCondition: state.selectedCondition } : {}) } });
  if (finishRunAtTerminal(run, node)) {
    if (run.status === 'completed') validateCompletionContract(run);
    appendRunEvent(run, { type: run.status === 'completed' ? 'run.completed' : 'run.failed', timestamp, nodeId: node.id, taskId: state.taskId, message: run.status === 'completed' ? 'Workflow run completed successfully.' : 'Workflow run reached a failure outcome.' });
    return { run: at(run, timestamp), nodeRun: structuredClone(state), kind: run.status === 'completed' ? 'run-completed' : 'run-failed' };
  }
  const routed = routeCompletedNode(run, nodeId, selectedCondition, timestamp);
  const selectedRoutes = outgoing(run, nodeId).filter((edge) => edge.status === 'selected').map((edge) => ({ to: edge.to, condition: edge.condition || DEFAULT_EDGE_CONDITION }));
  if (selectedRoutes.length) appendRunEvent(run, { type: 'route.selected', timestamp, nodeId: node.id, taskId: state.taskId, message: `${node.name} selected ${selectedRoutes.length} outgoing route${selectedRoutes.length === 1 ? '' : 's'}.`, data: { routes: selectedRoutes } });
  if (routed === 'exhausted') {
    appendRunEvent(run, { type: 'loop.exhausted', timestamp, nodeId: node.id, taskId: state.taskId, message: `Loop limit exhausted after ${run.compiledWorkflow.maxLoopIterations} iterations.` });
    appendRunEvent(run, { type: 'run.failed', timestamp, nodeId: node.id, taskId: state.taskId, message: 'Workflow run failed because its loop limit was exhausted.' });
    return { run: at(run, timestamp), nodeRun: structuredClone(nodeState(run, nodeId)), kind: 'run-failed' };
  }
  if (routed === 'looped') appendRunEvent(run, { type: 'loop.iterated', timestamp, nodeId: node.id, taskId: state.taskId, message: `${node.name} started revision iteration ${run.loopIterations[node.id] ?? 1}.`, data: { iteration: run.loopIterations[node.id] ?? 1 } });
  run.status = run.nodeRuns.every((candidate) => finishedNodeStatuses.has(candidate.status)) ? 'completed' : 'running';
  if (run.status === 'completed') appendRunEvent(run, { type: 'run.completed', timestamp, nodeId: node.id, taskId: state.taskId, message: 'Workflow run completed.' });
  const kind = routed === 'looped' ? 'looped' : routed === 'branched' ? 'branched' : run.status === 'completed' ? 'run-completed' : 'completed';
  return { run: at(run, timestamp), nodeRun: structuredClone(nodeState(run, nodeId)), kind };
}

export function failNode(source: WorkflowRun, nodeId: string, error: string, timestamp = new Date().toISOString(), failureKind: RuntimeFailureKind = 'tool'): RuntimeTransition {
  const run = copyRun(source);
  const node = nodeDefinition(run, nodeId);
  const state = nodeState(run, nodeId);
  if (state.status !== 'running') throw new Error(`Node ${nodeId} is not running.`);
  state.error = error.trim() || 'Node execution failed.';
  state.failureKind = failureKind;
  state.completedAt = timestamp;
  if (state.attempt <= node.retryLimit) {
    state.status = 'pending';
    run.status = 'running';
    appendRunEvent(run, { type: 'node.retry-scheduled', timestamp, nodeId: node.id, taskId: state.taskId, message: `${node.name} failed and is ready to retry.`, data: { attempt: state.attempt, error: state.error, failureKind } });
    return { run: at(run, timestamp), nodeRun: structuredClone(state), kind: 'retried' };
  }
  state.status = 'failed';
  for (const candidate of run.nodeRuns) if (candidate.status === 'pending') candidate.status = 'skipped';
  for (const edge of run.edgeRuns) if (edge.status === 'pending') edge.status = 'rejected';
  run.status = 'failed';
  appendRunEvent(run, { type: 'node.failed', timestamp, nodeId: node.id, taskId: state.taskId, message: `${node.name} failed.`, data: { attempt: state.attempt, error: state.error, failureKind } });
  appendRunEvent(run, { type: 'run.failed', timestamp, nodeId: node.id, taskId: state.taskId, message: 'Workflow run failed after node retries were exhausted.' });
  return { run: at(run, timestamp), nodeRun: structuredClone(state), kind: 'run-failed' };
}

export function recoverInterruptedRun(source: WorkflowRun, timestamp = new Date().toISOString()): RuntimeTransition {
  const run = copyRun(source);
  const state = run.nodeRuns.find((node) => node.status === 'running');
  if (!state) throw new Error('Run has no interrupted node to recover.');
  const node = nodeDefinition(run, state.nodeId);
  state.status = 'pending';
  state.input = undefined;
  state.startedAt = undefined;
  state.completedAt = undefined;
  state.output = undefined;
  state.selectedCondition = undefined;
  state.summary = undefined;
  state.providerThreadId = undefined;
  state.artifactIds = [];
  state.error = 'Execution was interrupted before completion and is ready to resume.';
  state.failureKind = 'tool';
  run.status = 'running';
  appendRunEvent(run, { type: 'node.recovered', timestamp, nodeId: node.id, taskId: state.taskId, message: `${node.name} was recovered after an interrupted execution.`, data: { attempt: state.attempt } });
  return { run: at(run, timestamp), nodeRun: structuredClone(state), kind: 'retried' };
}

export class SequentialRuntime {
  constructor(private readonly store: RunStateStore) {}

  startNext(userId: string, runId: string, timestamp = new Date().toISOString()) {
    const transition = startNextNode(this.requireRun(userId, runId), timestamp);
    this.store.upsert(userId, transition.run);
    return transition;
  }

  complete(userId: string, runId: string, nodeId: string, result: NodeExecutionResult, timestamp = new Date().toISOString()) {
    const transition = completeNode(this.requireRun(userId, runId), nodeId, result.output, result.selectedCondition, timestamp, { summary: result.summary, artifacts: result.artifacts, providerThreadId: result.providerThreadId });
    this.store.upsert(userId, transition.run);
    return transition;
  }

  recover(userId: string, runId: string, timestamp = new Date().toISOString()) {
    const transition = recoverInterruptedRun(this.requireRun(userId, runId), timestamp);
    this.store.upsert(userId, transition.run);
    return transition;
  }

  fail(userId: string, runId: string, nodeId: string, error: string, timestamp = new Date().toISOString(), failureKind: RuntimeFailureKind = 'tool') {
    const transition = failNode(this.requireRun(userId, runId), nodeId, error, timestamp, failureKind);
    this.store.upsert(userId, transition.run);
    return transition;
  }

  async executeNext(userId: string, runId: string, executor: NodeTaskExecutor): Promise<RuntimeTransition> {
    const started = this.startNext(userId, runId);
    if (started.kind !== 'started' || !started.task || !started.nodeRun) return started;
    try {
      const result = await executor.execute(started.task);
      return this.complete(userId, runId, started.nodeRun.nodeId, result);
    } catch (error) {
      return this.fail(userId, runId, started.nodeRun.nodeId, error instanceof Error ? error.message : 'Node execution failed.', undefined, classifyExecutionError(error));
    }
  }

  private requireRun(userId: string, runId: string) {
    const run = this.store.read(userId, runId);
    if (!run) throw new Error('Run was not found.');
    return run;
  }
}
