import { describe, expect, it } from 'vitest';
import { materializeWorkflowSkillDrafts } from '@/src/domain/generated-skills';
import { createSkill } from '@/src/domain/workspace';
import { validPlan } from './fixtures';

describe('workflow skill materialization', () => {
  it('creates draft skills for Codex references and executable nodes without references', () => {
    const source = validPlan();
    const result = materializeWorkflowSkillDrafts(source, []);

    expect(result.plan.nodes.every((node) => node.skillIds.length > 0)).toBe(true);
    expect(result.drafts).toHaveLength(2);
    expect(result.drafts.every((skill) => skill.status === 'draft')).toBe(true);
    expect(result.drafts.every((skill) => skill.scope.kind === 'workflow' && skill.scope.workflowId === source.id)).toBe(true);
    expect(result.drafts.find((skill) => skill.id === 'document-review')?.instructions).toContain('Validate and summarize findings.');
  });

  it('reuses an existing skill instead of creating a duplicate', () => {
    const existing = createSkill({ id: 'document-review', name: 'Document review', instructions: 'Existing reviewed instructions.' });
    const result = materializeWorkflowSkillDrafts(validPlan(), [existing]);

    expect(result.drafts.map((skill) => skill.id)).not.toContain('document-review');
    expect(result.plan.nodes.find((node) => node.id === 'report')?.skillIds).toEqual(['document-review']);
  });

  it('does not assign generated skills to non-executable approval nodes', () => {
    const source = validPlan();
    source.nodes.push({ id: 'approve', name: 'Human approval', type: 'approval', prompt: 'Approve the report.', skillIds: [], inputKeys: ['report'], outputKeys: ['decision'], retryLimit: 0, requiresApproval: true });
    const result = materializeWorkflowSkillDrafts(source, []);

    expect(result.plan.nodes.find((node) => node.id === 'approve')?.skillIds).toEqual([]);
  });
});
