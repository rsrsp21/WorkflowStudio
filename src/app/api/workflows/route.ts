import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/src/auth/auth';
import { materializeWorkflowSkillDrafts } from '@/src/domain/generated-skills';
import { createWorkflowDraft, validateWorkflowPlan, validateWorkflowQuestionsResolved, type WorkflowDraftInput } from '@/src/domain/models';
import { createSkill, createWorkflow, validateSkill } from '@/src/domain/workspace';
import { discoverInstalledCodexSkills, installedSkillAsWorkspaceSkill } from '@/src/storage/codex-skill-catalog';
import { WorkflowRepository } from '@/src/storage/workflow-repository';
import { createWorkspaceStores } from '@/src/storage/workspace-stores';

export const dynamic = 'force-dynamic';
const dataDirectory = process.env.WORKFLOW_STUDIO_DATA_DIR ?? path.join(process.cwd(), 'data');
const store = new WorkflowRepository();
const workspaceStores = createWorkspaceStores(dataDirectory);
const skillStore = workspaceStores.skills;

export async function GET(request: Request) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const saved = store.readAll(user.id);
  return NextResponse.json({ workflows: saved });
}

export async function POST(request: Request) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const body = (await request.json()) as WorkflowDraftInput & { acknowledgeOpenQuestions?: boolean };
  const draft = createWorkflowDraft(body);
  const ownerId = store.ownerId(draft.id);
  if (ownerId && ownerId !== user.id) return NextResponse.json({ error: 'Workflow was not found.' }, { status: 404 });
  const errors = [...validateWorkflowPlan(draft), ...(body.acknowledgeOpenQuestions === true ? [] : validateWorkflowQuestionsResolved(draft))];
  if (errors.length) return NextResponse.json({ errors }, { status: 400 });
  const existingSkills = await skillStore.readAll();
  const referencedSkillIds = new Set(draft.nodes.flatMap((node) => node.skillIds));
  const existingSkillIds = new Set(existingSkills.map((skill) => skill.id));
  const attachedSkills = (await discoverInstalledCodexSkills())
    .filter((skill) => referencedSkillIds.has(skill.id) && !existingSkillIds.has(skill.id))
    .map(installedSkillAsWorkspaceSkill);
  const availableSkills = [...existingSkills, ...attachedSkills];
  const materialized = materializeWorkflowSkillDrafts(draft, availableSkills);
  const createdSkills = materialized.drafts.map((skill) => createSkill(skill));
  const skillErrors = [...attachedSkills, ...createdSkills].flatMap((skill) => validateSkill(skill).map((error) => `${skill.name}: ${error}`));
  if (skillErrors.length) return NextResponse.json({ errors: skillErrors }, { status: 400 });
  if (attachedSkills.length || createdSkills.length) await skillStore.writeAll([...availableSkills, ...createdSkills]);
  try {
    store.upsert(user.id, materialized.plan);
    await workspaceStores.workflows.upsert(createWorkflow({
      id: materialized.plan.id,
      name: materialized.plan.name,
      description: materialized.plan.description,
      domain: materialized.plan.domain ?? 'General',
      version: materialized.plan.version ?? 1,
      status: materialized.plan.status === 'approved' ? 'published' : 'draft',
      requiredInputs: Array.from(new Set(materialized.plan.nodes.flatMap((node) => node.inputKeys))),
      outputs: Array.from(new Set(materialized.plan.nodes.flatMap((node) => node.outputKeys))),
      defaultSkillVersions: materialized.plan.nodes.flatMap((node) => node.skillIds).filter((id, index, all) => all.indexOf(id) === index).flatMap((skillId) => {
        const skill = [...availableSkills, ...createdSkills].find((candidate) => candidate.id === skillId);
        return skill ? [{ skillId, version: skill.version }] : [];
      }),
      createdAt: materialized.plan.createdAt
    }));
  } catch (error) {
    if (attachedSkills.length || createdSkills.length) await skillStore.writeAll(existingSkills);
    throw error;
  }
  return NextResponse.json({ workflow: materialized.plan, createdSkills, attachedSkills }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const id = request.nextUrl.searchParams.get('id')?.trim();
  if (!id) return NextResponse.json({ error: 'Workflow id is required.' }, { status: 400 });
  const workflow = store.remove(user.id, id);
  if (!workflow) return NextResponse.json({ error: 'Workflow was not found.' }, { status: 404 });
  await workspaceStores.workflows.remove(id);
  const assignments = await workspaceStores.projectWorkflows.readAll();
  const removedAssignmentIds = assignments.filter((assignment) => assignment.workflowId === id).map((assignment) => assignment.id);
  if (removedAssignmentIds.length) await workspaceStores.projectWorkflows.writeAll(assignments.filter((assignment) => assignment.workflowId !== id));
  return NextResponse.json({ workflow, removedAssignmentIds });
}
