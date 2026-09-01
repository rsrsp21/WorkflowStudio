import { NextResponse } from 'next/server';
import { getRequestUser } from '@/src/auth/auth';
import { SequentialRuntime } from '@/src/domain/runtime-engine';
import { RunRepository } from '@/src/storage/run-repository';

export const dynamic = 'force-dynamic';
const runs = new RunRepository();

export async function POST(request: Request, context: { params: Promise<{ runId: string }> }) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { runId } = await context.params;
  if (!runs.read(user.id, runId)) return NextResponse.json({ error: 'Run was not found.' }, { status: 404 });
  try {
    const transition = new SequentialRuntime(runs).recover(user.id, runId);
    return NextResponse.json({ run: transition.run, transition: { kind: transition.kind, nodeRun: transition.nodeRun } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Run could not be recovered.' }, { status: 409 });
  }
}
