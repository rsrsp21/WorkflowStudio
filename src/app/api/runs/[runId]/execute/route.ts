import path from 'node:path';
import { NextResponse } from 'next/server';
import { createCodexPlanningAdapter } from '@/src/adapters/codex-app-server-adapter';
import { CodexNodeExecutor } from '@/src/adapters/codex-node-executor';
import { getRequestUser } from '@/src/auth/auth';
import { SequentialRuntime } from '@/src/domain/runtime-engine';
import { RunRepository } from '@/src/storage/run-repository';
import { createWorkspaceStores } from '@/src/storage/workspace-stores';

export const dynamic = 'force-dynamic';
const dataDirectory = process.env.WORKFLOW_STUDIO_DATA_DIR ?? path.join(process.cwd(), 'data');
const stores = createWorkspaceStores(dataDirectory);
const runs = new RunRepository();

export async function POST(request: Request, context: { params: Promise<{ runId: string }> }) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { runId } = await context.params;
  if (!runs.read(user.id, runId)) return NextResponse.json({ error: 'Run was not found.' }, { status: 404 });

  try {
    const executor = new CodexNodeExecutor(createCodexPlanningAdapter(), await stores.skills.readAll());
    const transition = await new SequentialRuntime(runs).executeNext(user.id, runId, executor);
    return NextResponse.json({ run: transition.run, transition: { kind: transition.kind, nodeRun: transition.nodeRun } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Run could not advance.' }, { status: 409 });
  }
}
