import { describe, expect, it } from 'vitest';
import { validateWorkflowGraph, type WorkflowPlan } from '@/src/domain/models';
import { STARTER_WORKFLOWS } from '@/src/domain/starter-workflows';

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
    plan.nodes.push({ id: 'orphan', name: 'Orphan step', type: 'agent', prompt: 'Do work.', skillIds: [], inputKeys: [], outputKeys: [], retryLimit: 1, requiresApproval: false });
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
    expect(validateWorkflowGraph(plan).errors.join(' ')).toContain('cycle outside a bounded loop');
    plan.nodes[0].type = 'loop';
    expect(validateWorkflowGraph(plan).errors.join(' ')).not.toContain('cycle outside a bounded loop');
  });
});
