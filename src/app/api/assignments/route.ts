import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/src/auth/auth';
import { validateWorkflowGraph, validateWorkflowPlan, workflowExternalInputKeys } from '@/src/domain/models';
import {
  createProjectWorkflow,
  createWorkflow,
  validateProjectWorkflow,
  type AssignmentPermissions,
  type ProjectWorkflow
} from '@/src/domain/workspace';
import { WorkflowRepository } from '@/src/storage/workflow-repository';
import { createWorkspaceStores } from '@/src/storage/workspace-stores';

export const dynamic = 'force-dynamic';

const dataDirectory = process.env.WORKFLOW_STUDIO_DATA_DIR ?? path.join(process.cwd(), 'data');
const stores = createWorkspaceStores(dataDirectory);
const planStore = new WorkflowRepository();

async function catalog() {
  const [projects, workflows, skills] = await Promise.all([stores.projects.readAll(), stores.workflows.readAll(), stores.skills.readAll()]);
  return { projects, workflows, skills };
}

async function ensureWorkflowDefinition(userId: string, workflowId: string) {
  if (planStore.ownerId(workflowId) !== userId) return null;
  const existing = (await stores.workflows.readAll()).find((workflow) => workflow.id === workflowId);
  const plan = planStore.readAll(userId).find((candidate) => candidate.id === workflowId);
  if (existing) return existing;
  if (!plan) return null;
  const skills = await stores.skills.readAll();
  const definition = createWorkflow({
    id: plan.id,
    name: plan.name,
    description: plan.description,
    domain: plan.domain ?? 'General',
    version: plan.version ?? 1,
    status: plan.status === 'approved' ? 'published' : 'draft',
    requiredInputs: workflowExternalInputKeys(plan),
    outputs: Array.from(new Set(plan.nodes.flatMap((node) => node.outputKeys))),
    defaultSkillVersions: Array.from(new Set(plan.nodes.flatMap((node) => node.skillIds))).flatMap((skillId) => {
      const skill = skills.find((candidate) => candidate.id === skillId);
      return skill ? [{ skillId, version: skill.version }] : [];
    }),
    createdAt: plan.createdAt
  });
  await stores.workflows.upsert(definition);
  return definition;
}

export async function GET(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const projectId = request.nextUrl.searchParams.get('projectId');
  const workflowId = request.nextUrl.searchParams.get('workflowId');
  const id = request.nextUrl.searchParams.get('id');
  const ownedWorkflowIds = new Set(planStore.readAll(user.id).map((workflow) => workflow.id));
  const assignments = (await stores.projectWorkflows.readAll()).filter((assignment) => ownedWorkflowIds.has(assignment.workflowId) &&
    (!id || assignment.id === id) && (!projectId || assignment.projectId === projectId) && (!workflowId || assignment.workflowId === workflowId)
  );
  return NextResponse.json({ assignments });
}

export async function POST(request: Request) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const body = (await request.json()) as {
    projectId?: string;
    workflowId?: string;
    selectedSkillIds?: string[];
    inputOverrides?: Record<string, string>;
    permissions?: Partial<AssignmentPermissions>;
  };
  if (!body.projectId || !body.workflowId) return NextResponse.json({ errors: ['Project and workflow are required.'] }, { status: 400 });
  const workflow = await ensureWorkflowDefinition(user.id, body.workflowId);
  const currentCatalog = await catalog();
  const project = currentCatalog.projects.find((candidate) => candidate.id === body.projectId);
  if (!project || !workflow) return NextResponse.json({ errors: ['Project or reusable workflow was not found.'] }, { status: 404 });
  const sourcePlan = planStore.readAll(user.id).find((plan) => plan.id === workflow.id);
  const requiredInputs = sourcePlan ? workflowExternalInputKeys(sourcePlan) : workflow.requiredInputs;
  const selectedSkills = (body.selectedSkillIds ?? []).flatMap((id) => {
    const skill = currentCatalog.skills.find((candidate) => candidate.id === id && candidate.status === 'published');
    return skill ? [skill] : [];
  });
  if (selectedSkills.length !== (body.selectedSkillIds ?? []).length) {
    return NextResponse.json({ errors: ['Only active published skill versions can be selected.'] }, { status: 400 });
  }
  const assignment = createProjectWorkflow({
    project,
    workflow,
    selectedSkills,
    inputOverrides: {
      ...Object.fromEntries(requiredInputs.map((key) => [key, project.rootPath])),
      ...(body.inputOverrides ?? {})
    },
    permissions: { ...body.permissions, allowedWorkspacePaths: body.permissions?.allowedWorkspacePaths ?? [project.rootPath] }
  });
  const errors = validateProjectWorkflow(assignment, currentCatalog);
  if (errors.length) return NextResponse.json({ errors }, { status: 400 });
  await stores.projectWorkflows.upsert(assignment);
  return NextResponse.json({ assignment }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const body = (await request.json()) as Partial<ProjectWorkflow> & { id?: string; selectedSkillIds?: string[] };
  if (!body.id) return NextResponse.json({ errors: ['Assignment id is required.'] }, { status: 400 });
  const current = (await stores.projectWorkflows.readAll()).find((assignment) => assignment.id === body.id);
  if (!current || planStore.ownerId(current.workflowId) !== user.id) return NextResponse.json({ error: 'Assignment was not found.' }, { status: 404 });
  const currentCatalog = await catalog();
  const selectedSkills = body.selectedSkillIds
    ? body.selectedSkillIds.flatMap((id) => currentCatalog.skills.find((skill) => skill.id === id && skill.status === 'published') ?? [])
    : null;
  if (body.selectedSkillIds && selectedSkills?.length !== body.selectedSkillIds.length) {
    return NextResponse.json({ errors: ['Only active published skill versions can be selected.'] }, { status: 400 });
  }
  const updated: ProjectWorkflow = {
    ...current,
    status: body.status ?? current.status,
    inputOverrides: body.inputOverrides ? { ...body.inputOverrides } : current.inputOverrides,
    permissions: body.permissions ? { ...current.permissions, ...body.permissions } : current.permissions,
    selectedSkills: selectedSkills ? selectedSkills.map((skill) => ({ skillId: skill.id, version: skill.version })) : current.selectedSkills,
    graphOverride: body.graphOverride ? structuredClone(body.graphOverride) : current.graphOverride,
    updatedAt: new Date().toISOString()
  };
  const errors = validateProjectWorkflow(updated, currentCatalog);
  if (updated.graphOverride) errors.push(...validateWorkflowPlan(updated.graphOverride));
  if (updated.status === 'ready') {
    const plan = updated.graphOverride ?? planStore.readAll(user.id).find((candidate) => candidate.id === updated.workflowId);
    if (!plan) errors.push('The workflow graph was not found.');
    else errors.push(...validateWorkflowGraph(plan, currentCatalog.skills, updated).errors);
  }
  if (errors.length) return NextResponse.json({ errors: Array.from(new Set(errors)) }, { status: 400 });
  await stores.projectWorkflows.upsert(updated);
  return NextResponse.json({ assignment: updated });
}

export async function DELETE(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const id = request.nextUrl.searchParams.get('id')?.trim();
  if (!id) return NextResponse.json({ error: 'Assignment id is required.' }, { status: 400 });
  const existing = (await stores.projectWorkflows.readAll()).find((assignment) => assignment.id === id);
  if (!existing || planStore.ownerId(existing.workflowId) !== user.id) return NextResponse.json({ error: 'Assignment was not found.' }, { status: 404 });
  const assignment = await stores.projectWorkflows.remove(id);
  return NextResponse.json({ assignment });
}
