import type { WorkflowPlan } from './models';
import type { PlanningSkillSummary } from './planning';
import type { Skill } from './workspace';

const STOP_WORDS = new Set(['about', 'after', 'also', 'and', 'any', 'app', 'based', 'build', 'codex', 'create', 'for', 'from', 'into', 'local', 'needed', 'skill', 'skills', 'that', 'the', 'this', 'tool', 'use', 'using', 'when', 'with', 'workflow']);
export function workspaceSkillAsPlanningSummary(skill: Skill): PlanningSkillSummary {
  return { id: skill.id, name: skill.name, description: [skill.description, ...skill.triggers].filter(Boolean).join(' '),
    source: 'workspace-registry', scope: skill.scope, version: skill.version, familyId: skill.familyId, inputs: skill.inputs, outputs: skill.outputs };
}

export function skillAvailableForWorkflow(skill: PlanningSkillSummary, workflowId?: string): boolean {
  return !skill.scope || skill.scope.kind === 'global' || skill.scope.kind === 'workflow' && skill.scope.workflowId === workflowId;
}

function roots(value: string): Set<string> {
  return new Set(value.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z0-9]+/g)?.filter((word) => !STOP_WORDS.has(word)).map((word) => word.length > 5 ? word.slice(0, 5) : word).filter((word) => word.length > 2) ?? []);
}

function shouldAttach(nodeText: string, skill: PlanningSkillSummary, explicitlySelected = false): boolean {
  const nodeTokens = roots(nodeText);
  const identityTokens = roots(`${skill.id} ${skill.name}`);
  const skillTokens = roots(`${skill.id} ${skill.name} ${skill.description}`);
  const shared = Array.from(skillTokens).filter((token) => nodeTokens.has(token));
  const identityShared = Array.from(identityTokens).filter((token) => nodeTokens.has(token));
  return explicitlySelected && shared.length >= 3 || shared.length >= 2 && identityShared.length >= 1
    && (identityShared.length >= 2 || identityShared.length / Math.max(1, identityTokens.size) >= 0.5 || shared.length >= 3);
}

export function attachMatchingSkills(plan: WorkflowPlan, availableSkills: PlanningSkillSummary[]): { plan: WorkflowPlan; attached: Array<{ nodeId: string; skillId: string }> } {
  const attached: Array<{ nodeId: string; skillId: string }> = [];
  const availableById = new Map(availableSkills.map((skill) => [skill.id, skill]));
  const eligible = availableSkills.filter((skill) => skillAvailableForWorkflow(skill, plan.id));
  const nodes = plan.nodes.map((node) => {
    if (!['agent', 'codex', 'tool', 'validation'].includes(node.type)) return node;
    const text = `${node.name} ${node.prompt} ${node.inputKeys.join(' ')} ${node.outputKeys.join(' ')}`;
    const families = new Map<string, PlanningSkillSummary>();
    for (const skill of eligible.filter((skill) => shouldAttach(text, skill, node.skillIds.includes(skill.id)))) {
      const family = skill.familyId ?? skill.id;
      const previous = families.get(family);
      if (!previous || node.skillIds.includes(skill.id) || !node.skillIds.includes(previous.id) && (skill.version ?? 1) > (previous.version ?? 1)) families.set(family, skill);
    }
    const matchedSkills = [...families.values()];
    const matched = matchedSkills.map((skill) => skill.id);
    const compatibleProposals = node.skillIds.filter((skillId) => {
      const available = availableById.get(skillId);
      if (available) return skillAvailableForWorkflow(available, plan.id) && shouldAttach(text, available, true);
      // Replace an invented duplicate only when its capability is covered.
      // Distinct custom capabilities remain proposals for human review.
      const proposal = roots(skillId);
      return !matchedSkills.some((skill) => {
        const capability = roots(`${skill.id} ${skill.name} ${skill.description}`);
        const shared = [...proposal].filter((token) => capability.has(token));
        return shared.length >= 2 && shared.length === proposal.size;
      });
    });
    const skillIds = Array.from(new Set([...compatibleProposals, ...matched]));
    for (const skillId of matched) if (!node.skillIds.includes(skillId)) attached.push({ nodeId: node.id, skillId });
    return { ...node, skillIds };
  });
  return { plan: { ...plan, nodes }, attached };
}
