export type WorkflowStatus = 'draft' | 'approved' | 'running' | 'paused' | 'completed' | 'failed';
import type { ProjectWorkflow, Skill } from './workspace';

export type NodeType = 'agent' | 'codex' | 'tool' | 'validation' | 'approval' | 'loop' | 'success' | 'failure';

export interface HarnessPolicy {
  sandboxMode: 'workspace' | 'read-only' | 'isolated';
  maxRetries: number;
  maxLoopIterations: number;
  maxConcurrentNodes: number;
  allowedTools: string[];
  allowedWorkspacePaths: string[];
  requireApprovalForDestructiveActions: boolean;
}

export interface WorkflowNode {
  id: string;
  name: string;
  type: NodeType;
  prompt: string;
  skillIds: string[];
  inputKeys: string[];
  outputKeys: string[];
  retryLimit: number;
  requiresApproval: boolean;
}

export interface WorkflowEdge {
  from: string;
  to: string;
  condition?: string;
}

export interface WorkflowQuestionResponse {
  question: string;
  answer: string;
}

export interface WorkflowPlan {
  id: string;
  schemaVersion: number;
  name: string;
  description: string;
  domain?: string;
  version?: number;
  starter?: boolean;
  planningPrompt: string;
  workspacePath: string;
  constraints: string[];
  openQuestions: string[];
  questionResponses?: WorkflowQuestionResponse[];
  completionCriteria: string[];
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  harness: HarnessPolicy;
  status: WorkflowStatus;
  createdAt: string;
  updatedAt: string;
}

export const WORKFLOW_SCHEMA_VERSION = 1;

export const DEFAULT_HARNESS_POLICY: HarnessPolicy = {
  sandboxMode: 'read-only',
  maxRetries: 2,
  maxLoopIterations: 3,
  maxConcurrentNodes: 1,
  allowedTools: [],
  allowedWorkspacePaths: [],
  requireApprovalForDestructiveActions: true
};

export type WorkflowDraftInput = Partial<WorkflowPlan> & Pick<WorkflowPlan, 'planningPrompt' | 'workspacePath'>;

export function createWorkflowDraft(input: WorkflowDraftInput): WorkflowPlan {
  const now = new Date().toISOString();
  return {
    id: input.id ?? `workflow_${crypto.randomUUID()}`,
    schemaVersion: WORKFLOW_SCHEMA_VERSION,
    name: input.name?.trim() || 'Untitled workflow',
    description: input.description?.trim() || '',
    domain: input.domain?.trim() || 'General',
    version: input.version ?? 1,
    starter: input.starter,
    planningPrompt: input.planningPrompt.trim(),
    workspacePath: input.workspacePath.trim(),
    constraints: input.constraints ?? [],
    openQuestions: input.openQuestions ?? [],
    questionResponses: input.questionResponses?.map((response) => ({ question: response.question.trim(), answer: response.answer.trim() })) ?? [],
    completionCriteria: input.completionCriteria ?? [],
    nodes: input.nodes ?? [],
    edges: input.edges ?? [],
    harness: { ...DEFAULT_HARNESS_POLICY, ...(input.harness ?? {}) },
    status: input.status ?? 'draft',
    createdAt: input.createdAt ?? now,
    updatedAt: now
  };
}

export function validateWorkflowPlan(plan: unknown): string[] {
  const value = plan as Partial<WorkflowPlan> | null;
  const errors: string[] = [];
  const nodeTypes: NodeType[] = ['agent', 'codex', 'tool', 'validation', 'approval', 'loop', 'success', 'failure'];
  const statuses: WorkflowStatus[] = ['draft', 'approved', 'running', 'paused', 'completed', 'failed'];
  if (!value || typeof value !== 'object') return ['Workflow plan must be an object.'];
  if (!value.id) errors.push('Workflow plan is missing an id.');
  if (value.schemaVersion !== WORKFLOW_SCHEMA_VERSION) errors.push(`Unsupported workflow schema version: ${value.schemaVersion}.`);
  if (!value.name?.trim()) errors.push('Workflow name is required.');
  if (value.domain !== undefined && !value.domain.trim()) errors.push('Workflow domain cannot be empty.');
  if (value.version !== undefined && (!Number.isInteger(value.version) || value.version < 1)) errors.push('Workflow version must be a positive integer.');
  if (!value.planningPrompt?.trim()) errors.push('Planning prompt is required.');
  if (!value.workspacePath?.trim()) errors.push('Workspace path is required.');
  if (!Array.isArray(value.nodes)) errors.push('Nodes must be an array.');
  if (!Array.isArray(value.edges)) errors.push('Edges must be an array.');
  if (value.questionResponses !== undefined && (!Array.isArray(value.questionResponses) || value.questionResponses.some((response) => !response || typeof response.question !== 'string' || !response.question.trim() || typeof response.answer !== 'string'))) errors.push('Question responses must contain a question and answer string.');
  if (!value.harness) errors.push('Harness policy is required.');
  if (value.status && !statuses.includes(value.status)) errors.push(`Unsupported workflow status: ${value.status}.`);
  if (value.harness) {
    if (!['workspace', 'read-only', 'isolated'].includes(value.harness.sandboxMode)) errors.push('Harness sandbox mode is invalid.');
    if (!Number.isInteger(value.harness.maxRetries) || value.harness.maxRetries < 0) errors.push('Maximum retries must be a non-negative integer.');
    if (!Number.isInteger(value.harness.maxLoopIterations) || value.harness.maxLoopIterations < 1) errors.push('Maximum loop iterations must be a positive integer.');
    if (!Number.isInteger(value.harness.maxConcurrentNodes) || value.harness.maxConcurrentNodes < 1) errors.push('Maximum concurrency must be a positive integer.');
    if (!Array.isArray(value.harness.allowedTools)) errors.push('Allowed tools must be an array.');
    if (!Array.isArray(value.harness.allowedWorkspacePaths)) errors.push('Allowed workspace paths must be an array.');
    if (typeof value.harness.requireApprovalForDestructiveActions !== 'boolean') errors.push('Destructive-action approval policy must be a boolean.');
  }
  if (Array.isArray(value.nodes)) {
    const ids = new Set<string>();
    value.nodes.forEach((node, index) => {
      if (!node || typeof node !== 'object') { errors.push(`Node ${index + 1} must be an object.`); return; }
      const candidate = node as Partial<WorkflowNode>;
      if (!candidate.id?.trim()) errors.push(`Node ${index + 1} is missing an id.`);
      else if (ids.has(candidate.id)) errors.push(`Node id is duplicated: ${candidate.id}.`);
      else ids.add(candidate.id);
      if (!candidate.name?.trim()) errors.push(`Node ${candidate.id ?? index + 1} is missing a name.`);
      if (!nodeTypes.includes(candidate.type as NodeType)) errors.push(`Node ${candidate.id ?? index + 1} has an invalid type.`);
      if (typeof candidate.prompt !== 'string') errors.push(`Node ${candidate.id ?? index + 1} is missing a prompt.`);
      if (!Array.isArray(candidate.skillIds) || !Array.isArray(candidate.inputKeys) || !Array.isArray(candidate.outputKeys)) errors.push(`Node ${candidate.id ?? index + 1} has invalid key or skill arrays.`);
      if (!Number.isInteger(candidate.retryLimit) || (candidate.retryLimit as number) < 0) errors.push(`Node ${candidate.id ?? index + 1} has an invalid retry limit.`);
      if (typeof candidate.requiresApproval !== 'boolean') errors.push(`Node ${candidate.id ?? index + 1} has an invalid approval flag.`);
    });
    if (Array.isArray(value.edges)) value.edges.forEach((edge, index) => {
      if (!edge || typeof edge !== 'object') { errors.push(`Edge ${index + 1} must be an object.`); return; }
      const candidate = edge as Partial<WorkflowEdge>;
      if (!candidate.from || !ids.has(candidate.from)) errors.push(`Edge ${index + 1} references an unknown source node.`);
      if (!candidate.to || !ids.has(candidate.to)) errors.push(`Edge ${index + 1} references an unknown target node.`);
      if (candidate.condition !== undefined && typeof candidate.condition !== 'string') errors.push(`Edge ${index + 1} has an invalid condition.`);
    });
  }
  return errors;
}

export function validateWorkflowQuestionsResolved(plan: Pick<WorkflowPlan, 'openQuestions' | 'questionResponses'>): string[] {
  const errors: string[] = [];
  if (plan.openQuestions.some((question) => question.trim())) errors.push('Answer every open question before adding the workflow to the library.');
  const incompleteResponses = (plan.questionResponses ?? []).filter((response) => !response.question.trim() || !response.answer.trim());
  if (incompleteResponses.length) errors.push('Every planning question requires a non-empty answer.');
  return errors;
}

export interface GraphValidationResult {
  errors: string[];
  warnings: string[];
  reachableNodeIds: string[];
}

const TERMINAL_NODE_TYPES = new Set<NodeType>(['success', 'failure']);
const EXECUTABLE_NODE_TYPES = new Set<NodeType>(['agent', 'codex', 'tool', 'validation', 'loop']);

function reachableFrom(entryIds: string[], edges: WorkflowEdge[]): Set<string> {
  const reachable = new Set(entryIds);
  const queue = [...entryIds];
  while (queue.length) {
    const current = queue.shift() as string;
    for (const edge of edges.filter((candidate) => candidate.from === current)) {
      if (reachable.has(edge.to)) continue;
      reachable.add(edge.to);
      queue.push(edge.to);
    }
  }
  return reachable;
}

function edgeKey(edge: Pick<WorkflowEdge, 'from' | 'to'>): string {
  return `${edge.from}->${edge.to}`;
}

function pathExists(from: string, to: string, edges: WorkflowEdge[], excluded?: WorkflowEdge): boolean {
  const queue = [from];
  const visited = new Set<string>();
  while (queue.length) {
    const current = queue.shift() as string;
    if (current === to) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    queue.push(...edges.filter((edge) => edge !== excluded && edge.from === current).map((edge) => edge.to));
  }
  return false;
}

export function boundedLoopBackEdgeKeys(plan: Pick<WorkflowPlan, 'nodes' | 'edges'>): Set<string> {
  const nodes = new Map(plan.nodes.map((node) => [node.id, node]));
  return new Set(plan.edges.filter((edge) => nodes.get(edge.from)?.type === 'loop' && pathExists(edge.to, edge.from, plan.edges, edge)).map(edgeKey));
}

export function workflowExternalInputKeys(plan: Pick<WorkflowPlan, 'nodes'>): string[] {
  const produced = new Set(plan.nodes.flatMap((node) => node.outputKeys));
  return Array.from(new Set(plan.nodes.flatMap((node) => node.inputKeys).filter((key) => !produced.has(key))));
}

function hasUnboundedCycle(plan: WorkflowPlan): boolean {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const path: string[] = [];
  const nodes = new Map(plan.nodes.map((node) => [node.id, node]));
  const outgoing = new Map<string, string[]>();
  for (const edge of plan.edges) outgoing.set(edge.from, [...(outgoing.get(edge.from) ?? []), edge.to]);

  function visit(id: string): boolean {
    if (visiting.has(id)) {
      const cycleStart = path.indexOf(id);
      const cycle = path.slice(cycleStart);
      return !cycle.some((nodeId) => nodes.get(nodeId)?.type === 'loop');
    }
    if (visited.has(id)) return false;
    visiting.add(id); path.push(id);
    for (const target of outgoing.get(id) ?? []) if (visit(target)) return true;
    path.pop(); visiting.delete(id); visited.add(id);
    return false;
  }
  return plan.nodes.some((node) => visit(node.id));
}

export function validateWorkflowGraph(plan: WorkflowPlan, skills: Skill[] = [], assignment?: ProjectWorkflow): GraphValidationResult {
  const errors = validateWorkflowPlan(plan);
  const warnings: string[] = [];
  if (errors.length) return { errors, warnings, reachableNodeIds: [] };

  const incoming = new Map(plan.nodes.map((node) => [node.id, 0]));
  const outgoing = new Map(plan.nodes.map((node) => [node.id, 0]));
  const edgeKeys = new Set<string>();
  const loopBackEdges = boundedLoopBackEdgeKeys(plan);
  for (const edge of plan.edges) {
    const key = `${edge.from}->${edge.to}`;
    if (edge.from === edge.to) errors.push(`Self connection is not allowed: ${edge.from}.`);
    if (edgeKeys.has(key)) errors.push(`Connection is duplicated: ${key}.`);
    edgeKeys.add(key);
    if (!loopBackEdges.has(key)) incoming.set(edge.to, (incoming.get(edge.to) ?? 0) + 1);
    outgoing.set(edge.from, (outgoing.get(edge.from) ?? 0) + 1);
  }

  const entries = plan.nodes.filter((node) => (incoming.get(node.id) ?? 0) === 0).map((node) => node.id);
  if (!entries.length && plan.nodes.length) errors.push('Graph has no entry node.');
  if (entries.length > 1) warnings.push(`Graph has ${entries.length} entry nodes; confirm that parallel starts are intentional.`);
  const forwardEdges = plan.edges.filter((edge) => !loopBackEdges.has(edgeKey(edge)));
  const reachable = entries.length ? reachableFrom(entries, plan.edges) : new Set<string>();
  const externalInputs = new Set(workflowExternalInputKeys(plan));
  if (assignment) {
    for (const key of externalInputs) if (!assignment.inputOverrides[key]?.trim()) errors.push(`Assignment input is required: ${key}.`);
  }
  for (const node of plan.nodes) {
    if (entries.length && !reachable.has(node.id)) errors.push(`Node is unreachable: ${node.name}.`);
    if (EXECUTABLE_NODE_TYPES.has(node.type) && !node.prompt.trim()) errors.push(`Node instructions are required: ${node.name}.`);
    if (!TERMINAL_NODE_TYPES.has(node.type) && (outgoing.get(node.id) ?? 0) === 0) errors.push(`Workflow path is incomplete after: ${node.name}.`);
    const ancestors = new Set<string>();
    const queue = forwardEdges.filter((edge) => edge.to === node.id).map((edge) => edge.from);
    while (queue.length) {
      const ancestorId = queue.shift() as string;
      if (ancestors.has(ancestorId)) continue;
      ancestors.add(ancestorId);
      queue.push(...forwardEdges.filter((edge) => edge.to === ancestorId).map((edge) => edge.from));
    }
    const availableInputs = new Set(plan.nodes.filter((candidate) => ancestors.has(candidate.id)).flatMap((candidate) => candidate.outputKeys));
    const carriedInputs = new Set<string>();
    for (const edge of plan.edges.filter((candidate) => candidate.to === node.id && loopBackEdges.has(edgeKey(candidate)))) {
      const cycleReachable = reachableFrom([edge.to], forwardEdges);
      for (const output of plan.nodes.filter((candidate) => cycleReachable.has(candidate.id) && pathExists(candidate.id, edge.from, forwardEdges)).flatMap((candidate) => candidate.outputKeys)) carriedInputs.add(output);
    }
    for (const inputKey of node.inputKeys) if (!availableInputs.has(inputKey) && !externalInputs.has(inputKey) && !carriedInputs.has(inputKey)) errors.push(`Node ${node.name} is missing input: ${inputKey}.`);
  }
  if (entries.length && !plan.nodes.some((node) => node.type === 'success' && reachable.has(node.id))) errors.push('Graph needs a reachable success node.');
  if (entries.length && !plan.nodes.some((node) => node.type === 'failure' && reachable.has(node.id))) errors.push('Graph needs a reachable failure node.');
  if (hasUnboundedCycle(plan)) errors.push('Graph contains a cycle outside a bounded loop node.');

  const selectedReferences = assignment?.selectedSkills ?? [];
  const selectedIds = new Set(selectedReferences.map((reference) => reference.skillId));
  for (const node of plan.nodes) {
    for (const skillId of node.skillIds) {
      const skill = skills.find((candidate) => candidate.id === skillId);
      if (!skill) errors.push(`Node ${node.name} references an unavailable skill: ${skillId}.`);
      else if (assignment && !selectedIds.has(skillId)) errors.push(`Node ${node.name} uses a skill not selected for this assignment: ${skill.name}.`);
    }
  }
  for (const reference of selectedReferences) {
    const skill = skills.find((candidate) => candidate.id === reference.skillId && candidate.version === reference.version);
    if (!skill) errors.push(`Pinned skill version is unavailable: ${reference.skillId}@${reference.version}.`);
    else {
      if (skill.status !== 'published') errors.push(`Pinned skill is not active: ${skill.name}@${skill.version}.`);
      const unavailablePermissions = skill.requiredPermissions.filter((permission) => !assignment?.permissions.allowedTools.includes(permission));
      if (unavailablePermissions.length) errors.push(`${skill.name} needs unavailable permissions: ${unavailablePermissions.join(', ')}.`);
      if (skill.estimatedContextTokens > 4000) warnings.push(`${skill.name} has a large context estimate (${skill.estimatedContextTokens.toLocaleString()} tokens).`);
      if (Date.now() - Date.parse(skill.updatedAt) > 180 * 24 * 60 * 60 * 1000) warnings.push(`${skill.name} has not been updated in more than 180 days.`);
    }
  }
  const instructionOwners = new Map<string, string>();
  for (const skill of skills.filter((candidate) => selectedIds.has(candidate.id))) {
    const normalized = skill.instructions.toLowerCase().replace(/\s+/g, ' ').trim();
    const owner = instructionOwners.get(normalized);
    if (owner) warnings.push(`${skill.name} overlaps substantially with ${owner}.`);
    else instructionOwners.set(normalized, skill.name);
  }
  if (!assignment) warnings.push('Choose a project and create an assignment before approval.');
  return { errors: Array.from(new Set(errors)), warnings: Array.from(new Set(warnings)), reachableNodeIds: Array.from(reachable) };
}
