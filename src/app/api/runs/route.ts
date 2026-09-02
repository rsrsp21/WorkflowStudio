import path from 'node:path';
import { createHash } from 'node:crypto';
import { realpath, stat } from 'node:fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { LocalMastraAdapter } from '@/src/adapters/mastra-adapter';
import { getRequestUser } from '@/src/auth/auth';
import { isWithinWorkspaceRoot } from '@/src/domain/workspace-boundary';
import { validateWorkflowRun } from '@/src/domain/runtime';
import { evaluateLifecycleTransition } from '@/src/domain/lifecycle-policy';
import { validateProjectWorkflow } from '@/src/domain/workspace';
import { RunRepository } from '@/src/storage/run-repository';
import { WorkflowRepository } from '@/src/storage/workflow-repository';
import { createWorkspaceStores } from '@/src/storage/workspace-stores';
import { requestFingerprint } from '@/src/server/request-fingerprint';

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
  const parsed = await request.json().catch(() => null);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return NextResponse.json({ errors: ['Compile request body must be a JSON object.'] }, { status: 400 });
  const body = parsed as { assignmentId?: unknown; idempotencyKey?: unknown };
  if (typeof body.assignmentId !== 'string' || !body.assignmentId.trim()) return NextResponse.json({ errors: ['Assignment id is required.'] }, { status: 400 });
  if (body.idempotencyKey !== undefined && (typeof body.idempotencyKey !== 'string' || !body.idempotencyKey.trim() || body.idempotencyKey.length > 128)) return NextResponse.json({ errors: ['Compile idempotency key is invalid.'] }, { status: 400 });

  const assignment = (await stores.projectWorkflows.readAll()).find((candidate) => candidate.id === body.assignmentId);
  if (!assignment || workflows.ownerId(assignment.workflowId) !== user.id) return NextResponse.json({ error: 'Assignment was not found.' }, { status: 404 });
  const definitionPlan = workflows.readAll(user.id).find((candidate) => candidate.id === assignment.workflowId);
  const sourcePlan = assignment.graphOverride ?? definitionPlan;
  if (!sourcePlan) return NextResponse.json({ errors: ['The approved workflow plan was not found.'] }, { status: 400 });
  const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : undefined;
  const idempotencyFingerprint = requestFingerprint({ assignmentId: assignment.id, workflowId: assignment.workflowId, workflowVersion: assignment.workflowVersion, configurationVersion: assignment.configurationVersion ?? 1, graph: sourcePlan, inputs: assignment.inputOverrides, permissions: assignment.permissions, selectedSkills: assignment.selectedSkills });
  const requestedRunId = idempotencyKey ? `run_${createHash('sha256').update(`${user.id}:${assignment.id}:${idempotencyKey}`).digest('hex').slice(0, 32)}` : undefined;
  if (requestedRunId) {
    const replay = runs.read(user.id, requestedRunId);
    if (replay && replay.idempotencyKey === idempotencyKey) {
      if (replay.idempotencyFingerprint && replay.idempotencyFingerprint !== idempotencyFingerprint) return NextResponse.json({ errors: ['Compile idempotency key was already used for a different approved assignment state.'] }, { status: 409 });
      return NextResponse.json({ run: replay, warnings: [], idempotentReplay: true });
    }
  }

  const [projects, definitions, skills] = await Promise.all([stores.projects.readAll(), stores.workflows.readAll(), stores.skills.readAll()]);
  if (!definitionPlan) return NextResponse.json({ errors: ['The approved reusable workflow definition was not found.'] }, { status: 400 });
  const assignmentErrors = validateProjectWorkflow(assignment, { projects, workflows: definitions, skills });
  if (assignmentErrors.length) return NextResponse.json({ errors: assignmentErrors }, { status: 400 });
  try {
    const rootInfo = await stat(assignment.rootPath);
    if (!rootInfo.isDirectory()) throw new Error('Approved project root is not a directory.');
    const [resolvedRoot, resolvedAllowedRoot] = await Promise.all([realpath(assignment.rootPath), realpath(assignment.permissions.allowedWorkspacePaths[0])]);
    if (!isWithinWorkspaceRoot(resolvedRoot, resolvedAllowedRoot) || !isWithinWorkspaceRoot(resolvedAllowedRoot, resolvedRoot)) throw new Error('Approved workspace path resolves outside the project root.');
  } catch (error) {
    return NextResponse.json({ errors: [error instanceof Error ? `Project root is unavailable: ${error.message}` : 'Project root is unavailable.'] }, { status: 409 });
  }
  const lifecycle = evaluateLifecycleTransition({ action: 'compile', workflow: definitionPlan, graph: sourcePlan, assignment, skills });
  if (!lifecycle.allowed) return NextResponse.json({ errors: lifecycle.errors, warnings: lifecycle.warnings }, { status: 400 });
  const result = await compiler.compile(user.id, sourcePlan, assignment, skills, requestedRunId);
  if (!result.run || result.errors.length) return NextResponse.json({ errors: result.errors, warnings: result.warnings }, { status: 400 });
  result.run.idempotencyKey = idempotencyKey;
  result.run.idempotencyFingerprint = idempotencyKey ? idempotencyFingerprint : undefined;
  const runErrors = validateWorkflowRun(result.run);
  if (runErrors.length) return NextResponse.json({ errors: runErrors }, { status: 400 });

  runs.upsert(user.id, result.run);
  await stores.projectWorkflows.upsert({ ...assignment, runIds: [...new Set([...assignment.runIds, result.run.id])], updatedAt: new Date().toISOString() });
  return NextResponse.json({ run: result.run, warnings: result.warnings }, { status: 201 });
}
