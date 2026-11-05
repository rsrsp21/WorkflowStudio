import { NextResponse } from 'next/server';
import { getRequestUser } from '@/src/auth/auth';
import { recoverInterruptedRun, SequentialRuntime } from '@/src/domain/runtime-engine';
import { cancelRuntimeJob, listRuntimeJobDiagnosticsForRun } from '@/src/storage/runtime-connection-repository';
import { RunRepository } from '@/src/storage/run-repository';
import { CodexNodeExecutor } from '@/src/adapters/codex-node-executor';
import { createCodexPlanningAdapter } from '@/src/adapters/codex-app-server-adapter';
import { createWorkspaceStores } from '@/src/storage/workspace-stores';
import { studioPaths } from '@/scripts/studio-home.cjs';
import { acquireRunExecutionLock, acquireRunRecoveryLock, releaseRunExecutionLock, renewRunExecutionLock } from '@/src/storage/run-execution-lock';

export const dynamic = 'force-dynamic';
const runs = new RunRepository();

export async function POST(request: Request, context: { params: Promise<{ runId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Recovery request must be an object.' }, { status: 400 });
  if (body.mode !== undefined && body.mode !== 'restart-interrupted') return NextResponse.json({ error: 'Recovery mode is invalid.' }, { status: 400 });
  if (body.mode === 'restart-interrupted' && body.localWorkStopped !== true) return NextResponse.json({ error: 'Stop the companion runtime and inspect existing project files before explicitly restarting an interrupted step.' }, { status: 400 });
  if (body.mode === 'restart-interrupted' && (!body.expectedNode?.nodeId || !Number.isInteger(body.expectedNode.attempt) || !Number.isInteger(body.expectedNode.iteration))) return NextResponse.json({ error: 'Refresh the run to identify the interrupted attempt before restarting it.' }, { status: 400 });
  const { runId } = await context.params;
  if (!await runs.read(user.id, runId)) return NextResponse.json({ error: 'Run was not found.' }, { status: 404 });
  let lock: string | null;
  try {
    lock = body.mode === 'restart-interrupted'
      ? await acquireRunRecoveryLock(user.id, runId, body.expectedNode)
      : await acquireRunExecutionLock(user.id, runId);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Recovery ownership could not be acquired.' }, { status: 409 });
  }
  if (!lock) return NextResponse.json({ error: 'This run is actively executing. Wait for the current operation before recovering it.' }, { status: 409 });
  const renewal = setInterval(() => { void renewRunExecutionLock(user.id, runId, lock).catch(() => undefined); }, 60_000);
  renewal.unref?.();
  try {
    const runs = new RunRepository({ userId: user.id, runId, token: lock });
    const current = await runs.read(user.id, runId);
    if (!current) return NextResponse.json({ error: 'Run was not found.' }, { status: 404 });
    if (body.mode === 'restart-interrupted') {
      const active = current.nodeRuns.filter((node) => node.status === 'running');
      if (current.status !== 'running' || active.length !== 1) throw new Error('Explicit restart requires exactly one interrupted running step.');
      if (active[0].nodeId !== body.expectedNode.nodeId || active[0].attempt !== body.expectedNode.attempt || active[0].iteration !== body.expectedNode.iteration) throw new Error('The interrupted step changed. Refresh the run before restarting it.');
      const jobs = (await listRuntimeJobDiagnosticsForRun(user.id, runId)).filter((job) => job.nodeId === active[0].nodeId && job.attempt === active[0].attempt && job.iteration === active[0].iteration);
      if (jobs.some((job) => job.status === 'completed')) throw new Error('This step has a completed result; use normal recovery to reconcile it.');
      for (const job of jobs) if (job.status === 'queued' || job.status === 'leased') await cancelRuntimeJob(user.id, job.jobId);
      const recovered = recoverInterruptedRun(current).run;
      recovered.runtimeWaiting = undefined;
      const updated = await runs.upsert(user.id, recovered);
      return NextResponse.json({ run: updated, transition: { kind: 'retried' }, engine: current.mastra ? 'mastra' : 'legacy' });
    }
    if (current.mastra) {
      const stores = createWorkspaceStores(process.env.WORKFLOW_STUDIO_DATA_DIR ?? studioPaths().data, user.id);
      const skills = await stores.skills.readAll();
      const { LocalMastraAdapter } = await import('@/src/adapters/mastra-adapter');
      const codexExecutor = new CodexNodeExecutor(createCodexPlanningAdapter({ userId: user.id }), skills);
      const adapter = new LocalMastraAdapter({ executor: { execute: async (task) => {
        await runs.assertExecutionOwnership();
        return codexExecutor.execute(task);
      } }, store: runs });
      try { await adapter.recover(user.id, runId); }
      finally { await adapter.close(); }
      const updated = await runs.read(user.id, runId);
      if (!updated) throw new Error('Mastra recovery completed without durable state.');
      return NextResponse.json({ run: updated, transition: { kind: updated.status === 'paused' ? 'waiting-approval' : updated.status === 'completed' ? 'run-completed' : updated.status === 'failed' ? 'run-failed' : 'retried' }, engine: 'mastra' });
    }
    const transition = await new SequentialRuntime(runs).recover(user.id, runId);
    return NextResponse.json({ run: transition.run, transition: { kind: transition.kind, nodeRun: transition.nodeRun }, engine: 'legacy' });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Run could not be recovered.' }, { status: 409 });
  } finally { clearInterval(renewal); await releaseRunExecutionLock(user.id, runId, lock); }
}
