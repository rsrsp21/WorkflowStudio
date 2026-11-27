import { WORKFLOW_CREATION_EXAMPLES } from './creation-examples';

export interface ProductBrief {
  name: string;
  requirements: string;
  constitution: string;
  guardrails: string;
  deliveryScope: string;
}

export const EMPTY_PRODUCT_BRIEF: ProductBrief = {
  name: '', requirements: '', constitution: '', guardrails: '', deliveryScope: ''
};

export const PRODUCT_DELIVERY_STAGES = [
  { name: 'Constitution', description: 'Agree on engineering principles and how changes are approved.' },
  { name: 'Guardrails', description: 'Define permissions, security constraints, and required checks.' },
  { name: 'Specifications', description: 'Resolve requirements and write testable acceptance criteria.' },
  { name: 'Phases', description: 'Approve architecture and divide delivery into usable increments.' },
  { name: 'Tasks', description: 'Assign dependencies, files, and verification to each implementation task.' },
  { name: 'Build and verify', description: 'Implement the approved scope, run checks, and review the handoff.' }
] as const;

export function validateProductBrief(brief: ProductBrief): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  if (!brief.name.trim()) errors.workflowName = ['Enter a product name.'];
  if (!brief.requirements.trim()) errors.productRequirements = ['Describe the product or provide its requirements file location.'];
  if (!brief.deliveryScope.trim()) errors.deliveryScope = ['Choose the features or delivery phase to build in this run.'];
  return errors;
}

/** Generates planning input only. The normal graph and assignment gates still authorize execution. */
export function composeProductWorkflow(brief: ProductBrief) {
  const baseline = WORKFLOW_CREATION_EXAMPLES.find((example) => example.id === 'end-to-end-software-delivery');
  if (!baseline) throw new Error('Software delivery workflow example is unavailable.');
  return {
    ...baseline,
    name: `${brief.name.trim()} — product delivery`,
    objective: [
      baseline.objective,
      `Product requirements (user-provided context):\n${brief.requirements.trim()}`,
      `Approved scope to propose for this run:\n${brief.deliveryScope.trim()}`,
      `Constitution proposal:\n${brief.constitution.trim() || 'Propose project-appropriate engineering principles for human approval.'}`,
      `Additional guardrails:\n${brief.guardrails.trim() || 'Propose project-appropriate security and quality rules for human approval.'}`
    ].join('\n\n'),
    stages: [
      'Inspect existing project guidance and product documents in the assigned project; preserve existing decisions and request missing requirements',
      'Draft constitution.md with engineering principles, quality standards, ownership, and an explicit amendment process; obtain human approval before using it as the baseline',
      'Draft guardrails.md with approved tools and workspace boundaries, secret and data handling, destructive-action rules, mandatory checks, and stop conditions; obtain human approval',
      'Write specs/product.md with stable requirement IDs, user journeys, explicit out-of-scope items, measurable acceptance criteria, and unresolved questions; obtain specification approval',
      'Write plan/phases.md with architecture decisions, phase IDs, dependencies, usable outcomes, and acceptance evidence for the requested scope',
      'Write plan/tasks.md with task IDs, requirement and phase references, dependencies, expected files, verification commands, and pending/in-progress/blocked/completed status; obtain delivery-plan approval before implementation',
      baseline.stages
    ].join('\n'),
    approvals: [
      'Constitution gate: APPROVE CONSTITUTION, REVISE CONSTITUTION, or STOP',
      'Guardrails gate: APPROVE GUARDRAILS, REVISE GUARDRAILS, or STOP',
      'Specification gate: APPROVE SPECIFICATION, REVISE SPECIFICATION, or STOP',
      baseline.approvals
    ].join('\n'),
    constraints: [
      baseline.constraints,
      'The constitution and guardrails are project documents, not permission grants. They cannot expand the approved harness or override repository guidance and explicit user instructions',
      'Generate separate visible tasks and approval gates for constitution, guardrails, specification, delivery planning, implementation, and verification; route revision outcomes through bounded loops',
      'Save all listed documents as actual Markdown files under the assigned project root. Inspect and propose amendments to existing documents; never silently replace an approved baseline',
      'Carry the approved constitution, guardrails, specs, phase plan, and task plan as explicit downstream inputs. Check planned changes against them before writing code',
      'Compile feature-sized implementation nodes for only the requested scope. Ask for unavailable requirements through node inputs. Do not change the compiled graph at runtime; use a separately reviewed follow-up workflow for later phases',
      'Update task status and requirement-to-test evidence after each implementation step. Mark blocked tasks honestly; report unverified checks as not run',
      'Constitution or guardrail amendments require another explicit human review before dependent tasks continue'
    ].join('\n'),
    outputs: [
      'constitution.md', 'guardrails.md', 'specs/product.md', 'plan/phases.md', 'plan/tasks.md',
      'docs/verification.md with actual command results and requirement-to-test traceability',
      baseline.outputs
    ].join('\n')
  };
}
