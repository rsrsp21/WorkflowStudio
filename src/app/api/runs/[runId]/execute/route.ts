import path from 'node:path';
import { realpath, stat } from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { createCodexPlanningAdapter } from '@/src/adapters/codex-app-server-adapter';
import { CodexNodeExecutor } from '@/src/adapters/codex-node-executor';
import { getRequestUser } from '@/src/auth/auth';
import { SequentialRuntime } from '@/src/domain/runtime-engine';
import { evaluateLifecycleTransition } from '@/src/domain/lifecycle-policy';
import { isWithinWorkspaceRoot } from '@/src/domain/workspace-boundary';
import { validateProjectWorkflow } from '@/src/domain/workspace';
import { WorkflowRepository } from '@/src/storage/workflow-repository';
import { RunRepository } from '@/src/storage/run-repository';
import { createWorkspaceStores } from '@/src/storage/workspace-stores';
import { requestFingerprint } from '@/src/server/request-fingerprint';

export const dynamic = 'force-dynamic';
const dataDirectory = process.env.WORKFLOW_STUDIO_DATA_DIR ?? path.join(process.cwd(), 'data');
const stores = createWorkspaceStores(dataDirectory);
const runs = new RunRepository();
const workflows = new WorkflowRepository();
export const MAX_NODE_EXECUTION_MS = 15 * 60 * 1000;

async function requestBody(request: Request) {
  const raw = await request.text();
  if (!raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request, context: { params: Promise<{ runId: string }> }) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { runId } = await context.params;
  const run = runs.read(user.id, runId);
  if (!run) return NextResponse.json({ error: 'Run was not found.' }, { status: 404 });
  const body = await requestBody(request);
  if (!body) return NextResponse.json({ errors: ['Execution request body must be a JSON object.'] }, { status: 400 });
  const actionKey = body.idempotencyKey;
  if (actionKey !== undefined && (typeof actionKey !== 'string' || !actionKey.trim() || actionKey.length > 128)) return NextResponse.json({ errors: ['Execution idempotency key is invalid.'] }, { status: 400 });
  const idempotencyKey = typeof actionKey === 'string' ? actionKey.trim() : undefined;
  if (idempotencyKey && (run.processedActionKeys ?? []).includes(idempotencyKey)) return NextResponse.json({ run, idempotentReplay: true });

  try {
    const [assignments, projects, definitions, skills] = await Promise.all([stores.projectWorkflows.readAll(), stores.projects.readAll(), stores.workflows.readAll(), stores.skills.readAll()]);
    const assignment = assignments.find((candidate) => candidate.id === run.assignmentId);
    const definition = workflows.readAll(user.id).find((candidate) => candidate.id === run.workflowId);
    if (!definition || !assignment) return NextResponse.json({ errors: ['The approved workflow definition or project assignment is no longer available.'] }, { status: 409 });
    const assignmentErrors = validateProjectWorkflow(assignment, { projects, workflows: definitions, skills });
    if (assignmentErrors.length) return NextResponse.json({ errors: assignmentErrors }, { status: 409 });
    if (run.workflowVersion !== (definition.version ?? 1) || run.workflowVersion !== assignment.workflowVersion) return NextResponse.json({ errors: ['Run was compiled from an older reusable workflow version. Compile a new run before continuing.'] }, { status: 409 });
    if (run.assignmentConfigurationVersion !== (assignment.configurationVersion ?? 1)) return NextResponse.json({ errors: ['Run was compiled from an older assignment configuration. Compile a new run before continuing.'] }, { status: 409 });
    const compiledScope = requestFingerprint({ inputs: run.compiledWorkflow.assignmentInputs, sandboxMode: run.compiledWorkflow.harness.sandboxMode, allowedTools: run.compiledWorkflow.harness.allowedTools, destructiveApproval: run.compiledWorkflow.harness.requireApprovalForDestructiveActions });
    const currentScope = requestFingerprint({ inputs: assignment.inputOverrides, sandboxMode: assignment.permissions.sandboxMode, allowedTools: assignment.permissions.allowedTools, destructiveApproval: assignment.permissions.requireApprovalForDestructiveActions });
    if (compiledScope !== currentScope || !isWithinWorkspaceRoot(run.rootPath, assignment.rootPath) || !isWithinWorkspaceRoot(assignment.rootPath, run.rootPath)) return NextResponse.json({ errors: ['Assignment inputs or permissions changed after this run was compiled. Compile a new run before continuing.'] }, { status: 409 });
    const rootInfo = await stat(assignment.rootPath);
    if (!rootInfo.isDirectory()) return NextResponse.json({ errors: ['The approved project root is no longer a directory.'] }, { status: 409 });
    const [resolvedRoot, resolvedAllowedRoot] = await Promise.all([realpath(assignment.rootPath), realpath(assignment.permissions.allowedWorkspacePaths[0])]);
    if (!isWithinWorkspaceRoot(resolvedRoot, resolvedAllowedRoot) || !isWithinWorkspaceRoot(resolvedAllowedRoot, resolvedRoot)) return NextResponse.json({ errors: ['Workspace permissions drifted outside the approved project root. Approve the assignment again.'] }, { status: 409 });
    const lifecycle = evaluateLifecycleTransition({ action: 'execute', workflow: definition, graph: assignment.graphOverride ?? definition, assignment, skills });
    if (!lifecycle.allowed) return NextResponse.json({ errors: lifecycle.errors }, { status: 409 });
    if (idempotencyKey) {
      const latest = runs.read(user.id, runId);
      if (!latest) return NextResponse.json({ error: 'Run was not found.' }, { status: 404 });
      if ((latest.processedActionKeys ?? []).includes(idempotencyKey)) return NextResponse.json({ run: latest, idempotentReplay: true });
      runs.upsert(user.id, { ...latest, processedActionKeys: [...(latest.processedActionKeys ?? []), idempotencyKey], updatedAt: new Date().toISOString() });
    }
    const codexExecutor = new CodexNodeExecutor(createCodexPlanningAdapter(), skills);
    const executor = {
      execute: async (task: Parameters<typeof codexExecutor.execute>[0]) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          return await Promise.race([
            codexExecutor.execute(task),
            new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`Node execution exceeded ${MAX_NODE_EXECUTION_MS} ms.`)), MAX_NODE_EXECUTION_MS); })
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      }
    };
    const transition = await new SequentialRuntime(runs).executeNext(user.id, runId, executor);
    return NextResponse.json({ run: transition.run, transition: { kind: transition.kind, nodeRun: transition.nodeRun } });
  } catch (error) {
    if (idempotencyKey) {
      const latest = runs.read(user.id, runId);
      if (latest?.processedActionKeys?.includes(idempotencyKey)) runs.upsert(user.id, { ...latest, processedActionKeys: latest.processedActionKeys.filter((key) => key !== idempotencyKey), updatedAt: new Date().toISOString() });
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Run could not advance.' }, { status: 409 });
  }
}
