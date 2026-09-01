import { describe, expect, it } from 'vitest';
import { validateWorkflowGraph, workflowExternalInputKeys, type WorkflowPlan } from '@/src/domain/models';
import { STARTER_WORKFLOWS } from '@/src/domain/starter-workflows';
import { createProject, createProjectWorkflow, createWorkflow } from '@/src/domain/workspace';

function graph(): WorkflowPlan {
  return structuredClone(STARTER_WORKFLOWS[0]);
}

describe('Phase 3 graph approval validation', () => {
  it('accepts a reachable graph with explicit success and failure outcomes', () => {
    expect(validateWorkflowGraph(graph()).errors).toEqual([]);
  });

  it('catches missing inputs, unreachable nodes, and incomplete paths', () => {
    const plan = graph();
    plan.nodes[1].inputKeys = ['missing-report'];
    plan.edges = plan.edges.filter((edge) => edge.to !== plan.nodes[2].id);
    plan.nodes.push({ id: 'orphan', name: 'Orphan step', type: 'agent', prompt: 'Do work.', skillIds: [], inputKeys: [], outputKeys: ['missing-report'], retryLimit: 1, requiresApproval: false });
    plan.nodes.push({ id: 'dead-end', name: 'Dead end', type: 'agent', prompt: 'Stop too early.', skillIds: [], inputKeys: [], outputKeys: [], retryLimit: 1, requiresApproval: false });
    plan.edges.push({ from: 'orphan', to: plan.nodes[2].id }, { from: plan.nodes[2].id, to: 'orphan' }, { from: plan.nodes[0].id, to: 'dead-end' });
    const errors = validateWorkflowGraph(plan).errors.join(' ');
    expect(errors).toContain('missing input');
    expect(errors).toContain('unreachable');
    expect(errors).toContain('incomplete');
    expect(errors).toContain('reachable failure node');
  });

  it('rejects cycles outside a bounded loop node', () => {
    const plan = graph();
    plan.edges.push({ from: plan.nodes[1].id, to: plan.nodes[0].id, condition: 'retry' });
    const unboundedErrors = validateWorkflowGraph(plan).errors.join(' ');
    expect(unboundedErrors).toContain('cycle outside a bounded loop');
    expect(unboundedErrors).not.toContain('Node is unreachable');
    plan.nodes[1].type = 'loop';
    expect(validateWorkflowGraph(plan).errors.join(' ')).not.toContain('cycle outside a bounded loop');
  });

  it('treats bounded revision edges as backedges and validates only true assignment inputs', () => {
    const timestamp = '2026-09-01T00:00:00.000Z';
    const plan: WorkflowPlan = {
      id: 'loop-aware-review', schemaVersion: 1, name: 'Loop-aware review', description: 'Review with supplied context.', planningPrompt: 'Review requirements.', workspacePath: 'C:\\projects\\review', constraints: [], openQuestions: [], completionCriteria: ['Approved.'],
      nodes: [
        { id: 'inspect', name: 'Inspect requirements', type: 'agent', prompt: 'Inspect.', skillIds: [], inputKeys: ['requirementsSources', 'contextResponse'], outputKeys: ['review'], retryLimit: 0, requiresApproval: false },
        { id: 'context', name: 'Receive context', type: 'approval', prompt: 'Receive context.', skillIds: [], inputKeys: ['review'], outputKeys: ['contextResponse'], retryLimit: 0, requiresApproval: true },
        { id: 'decision', name: 'Reassess', type: 'loop', prompt: 'Choose a route.', skillIds: [], inputKeys: ['review', 'contextResponse'], outputKeys: ['decision'], retryLimit: 0, requiresApproval: false },
        { id: 'success', name: 'Approved', type: 'success', prompt: 'Finish.', skillIds: [], inputKeys: ['decision'], outputKeys: ['result'], retryLimit: 0, requiresApproval: false },
        { id: 'failure', name: 'Blocked', type: 'failure', prompt: 'Stop.', skillIds: [], inputKeys: ['decision'], outputKeys: ['reason'], retryLimit: 0, requiresApproval: false }
      ],
      edges: [
        { from: 'inspect', to: 'context' }, { from: 'context', to: 'decision' }, { from: 'decision', to: 'inspect', condition: 'revise' },
        { from: 'decision', to: 'success', condition: 'accepted' }, { from: 'decision', to: 'failure', condition: 'blocked' }
      ],
      harness: { sandboxMode: 'read-only', maxRetries: 0, maxLoopIterations: 2, maxConcurrentNodes: 1, allowedTools: [], allowedWorkspacePaths: ['C:\\projects\\review'], requireApprovalForDestructiveActions: true },
      status: 'approved', createdAt: timestamp, updatedAt: timestamp
    };
    expect(workflowExternalInputKeys(plan)).toEqual(['requirementsSources']);
    expect(validateWorkflowGraph(plan).errors).toEqual([]);

    const project = createProject({ id: 'review-project', name: 'Review', rootPath: plan.workspacePath, workspaceKind: 'workspace' });
    const workflow = createWorkflow({ id: plan.id, name: plan.name, domain: 'Review', status: 'published' });
    const missingInput = createProjectWorkflow({ project, workflow, graphOverride: plan, permissions: { allowedWorkspacePaths: [project.rootPath] } });
    expect(validateWorkflowGraph(plan, [], missingInput).errors).toEqual(['Assignment input is required: requirementsSources.']);

    const ready = createProjectWorkflow({ project, workflow, graphOverride: plan, inputOverrides: { requirementsSources: project.rootPath }, permissions: { allowedWorkspacePaths: [project.rootPath] } });
    expect(validateWorkflowGraph(plan, [], ready).errors).toEqual([]);
  });
});
