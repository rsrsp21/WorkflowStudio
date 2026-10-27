import { describe, expect, it } from 'vitest';
import { createSkill } from '@/src/domain/workspace';
import { attachMatchingSkills } from '@/src/domain/skill-matching';
import { materializeWorkflowSkillDrafts } from '@/src/domain/generated-skills';
import { buildPlanningSkillCatalog } from '@/src/storage/codex-skill-catalog';
import { validPlan } from './fixtures';

function capability() {
  return createSkill({ id: 'expense-review', name: 'Expense policy review', description: 'Review expense claims against policy.', instructions: 'Review expense evidence.', status: 'published' });
}
function expensePlan() {
  const plan = validPlan();
  plan.nodes = [{ ...plan.nodes[0], name: 'Expense policy review', prompt: 'Review expense claims against policy.', skillIds: [], outputKeys: ['expenseFindings'] }];
  return plan;
}

describe('reuse-first skills', () => {
  it('does not revive an installed skill from an old companion home during save fallback', () => {
    const result = materializeWorkflowSkillDrafts(expensePlan(), [{ ...capability(), source: 'Installed Codex skill' }]);
    expect(result.plan.nodes[0].skillIds).not.toContain('expense-review');
    expect(result.drafts).toHaveLength(1);
  });

  it('keeps a planner-selected generic skill name when its description matches the capability', () => {
    const plan = expensePlan(); plan.nodes[0].skillIds = ['specialist'];
    const skill = { id: 'specialist', name: 'Specialist', description: 'Review expense claims against policy.', source: 'workspace-registry' as const };
    expect(attachMatchingSkills(plan, [skill]).plan.nodes[0].skillIds).toEqual(['specialist']);
  });

  it('offers published global skills and same-workflow skills, excluding drafts, archived and unrelated scopes', async () => {
    const skills = [capability(), createSkill({ ...capability(), id: 'draft', status: 'draft' }), createSkill({ ...capability(), id: 'archived', status: 'archived' }),
      createSkill({ ...capability(), id: 'scoped', scope: { kind: 'workflow', workflowId: 'old-workflow' } }),
      createSkill({ ...capability(), id: 'project-only', scope: { kind: 'project', projectId: 'project-one' } })];
    expect((await buildPlanningSkillCatalog(skills, [])).map((skill) => skill.id)).toEqual(['expense-review']);
    expect((await buildPlanningSkillCatalog(skills, [], { workflowId: 'old-workflow' })).map((skill) => skill.id)).toEqual(['expense-review', 'scoped']);
  });

  it('reuses a domain-neutral capability on save instead of creating a node-specific duplicate', () => {
    const plan = expensePlan();
    plan.nodes[0].skillIds = ['expense-policy-review'];
    const result = materializeWorkflowSkillDrafts(plan, [capability()]);
    expect(result.plan.nodes[0].skillIds).toEqual(['expense-review']);
    expect(result.drafts).toEqual([]);
  });

  it('retains a distinct uncovered capability while reusing an existing one', () => {
    const plan = expensePlan(); plan.nodes[0].skillIds = ['expense-fraud-investigation'];
    const result = materializeWorkflowSkillDrafts(plan, [capability()]);
    expect(result.plan.nodes[0].skillIds).toEqual(expect.arrayContaining(['expense-review', 'expense-fraud-investigation']));
    expect(result.drafts.map((skill) => skill.id)).toEqual(['expense-fraud-investigation']);
  });

  it('prefers the latest published family version and respects an explicit older reference', () => {
    const plan = expensePlan();
    const old = { ...capability(), familyId: 'expense', version: 1 };
    const latest = { ...old, id: 'expense-review-v2', version: 2 };
    const catalog = [old, latest].map((skill) => ({ ...skill, source: 'workspace-registry' as const }));
    expect(attachMatchingSkills(plan, catalog).plan.nodes[0].skillIds).toEqual([latest.id]);
    plan.nodes[0].skillIds = [old.id];
    expect(attachMatchingSkills(plan, catalog).plan.nodes[0].skillIds).toEqual([old.id]);
  });

  it('never attaches a foreign workflow skill or silently broadens its scope', () => {
    const plan = expensePlan();
    const restricted = createSkill({ ...capability(), scope: { kind: 'workflow', workflowId: 'old-workflow' } });
    expect(attachMatchingSkills(plan, [{ ...restricted, source: 'workspace-registry' }]).plan.nodes[0].skillIds).toEqual([]);
    plan.nodes[0].skillIds = [restricted.id];
    expect(() => materializeWorkflowSkillDrafts(plan, [restricted])).toThrow('restricted');
    expect(restricted.scope).toEqual({ kind: 'workflow', workflowId: 'old-workflow' });
  });
});
