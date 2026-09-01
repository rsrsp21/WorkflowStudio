import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { LocalMastraAdapter } from '@/src/adapters/mastra-adapter';
import { getRequestUser } from '@/src/auth/auth';
import { validateWorkflowRun } from '@/src/domain/runtime';
import { RunRepository } from '@/src/storage/run-repository';
import { WorkflowRepository } from '@/src/storage/workflow-repository';
import { createWorkspaceStores } from '@/src/storage/workspace-stores';

export const dynamic = 'force-dynamic';
const dataDirectory = process.env.WORKFLOW_STUDIO_DATA_DIR ?? path.join(process.cwd(), 'data');
const stores = createWorkspaceStores(dataDirectory);
const workflows = new WorkflowRepository();
const runs = new RunRepository();
const compiler = new LocalMastraAdapter();

export async function GET(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const id = request.nextUrl.searchParams.get('id')?.trim();
  if (id) {
    const run = runs.read(user.id, id);
    return run ? NextResponse.json({ run }) : NextResponse.json({ error: 'Run was not found.' }, { status: 404 });
  }
  return NextResponse.json({ runs: runs.readAll(user.id) });
}

export async function POST(request: Request) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const body = await request.json().catch(() => ({})) as { assignmentId?: unknown };
  if (typeof body.assignmentId !== 'string' || !body.assignmentId.trim()) return NextResponse.json({ errors: ['Assignment id is required.'] }, { status: 400 });

  const assignment = (await stores.projectWorkflows.readAll()).find((candidate) => candidate.id === body.assignmentId);
  if (!assignment || workflows.ownerId(assignment.workflowId) !== user.id) return NextResponse.json({ error: 'Assignment was not found.' }, { status: 404 });
  const sourcePlan = assignment.graphOverride ?? workflows.readAll(user.id).find((candidate) => candidate.id === assignment.workflowId);
  if (!sourcePlan) return NextResponse.json({ errors: ['The approved workflow plan was not found.'] }, { status: 400 });

  const skills = await stores.skills.readAll();
  const result = await compiler.compile(user.id, sourcePlan, assignment, skills);
  if (!result.run || result.errors.length) return NextResponse.json({ errors: result.errors, warnings: result.warnings }, { status: 400 });
  const runErrors = validateWorkflowRun(result.run);
  if (runErrors.length) return NextResponse.json({ errors: runErrors }, { status: 400 });

  runs.upsert(user.id, result.run);
  await stores.projectWorkflows.upsert({ ...assignment, runIds: [...assignment.runIds, result.run.id], updatedAt: new Date().toISOString() });
  return NextResponse.json({ run: result.run, warnings: result.warnings }, { status: 201 });
}
