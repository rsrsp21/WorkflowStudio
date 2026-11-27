import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  run: { id: 'run', status: 'running', nodeRuns: [{ nodeId: 'draft', status: 'running', attempt: 1, iteration: 0 }], runtimeWaiting: { nodeId: 'draft' } },
  jobs: [] as Array<{ jobId: string; nodeId: string; attempt: number; iteration: number; status: string }>,
  cancel: vi.fn(), save: vi.fn(), recover: vi.fn(), release: vi.fn(), takeover: vi.fn()
}));
vi.mock('@/src/auth/auth', () => ({ getRequestUser: async () => ({ id: 'owner' }) }));
vi.mock('@/src/storage/run-repository', () => ({ RunRepository: class {
  async read() { return state.run; }
  async upsert(_owner: string, run: unknown) { state.save(run); return run; }
} }));
vi.mock('@/src/storage/run-execution-lock', () => ({ acquireRunExecutionLock: async () => null, acquireRunRecoveryLock: (...args: unknown[]) => { state.takeover(...args); return 'recovery-lease'; }, renewRunExecutionLock: async () => true, releaseRunExecutionLock: (...args: unknown[]) => state.release(...args) }));
vi.mock('@/src/storage/runtime-connection-repository', () => ({ cancelRuntimeJob: (...args: unknown[]) => state.cancel(...args), listRuntimeJobDiagnosticsForRun: async () => state.jobs }));
vi.mock('@/src/domain/runtime-engine', () => ({ SequentialRuntime: class {}, recoverInterruptedRun: (run: typeof state.run) => { state.recover(); return { run: { ...run, nodeRuns: [{ ...run.nodeRuns[0], status: 'pending' }] } }; } }));

import { POST } from '@/src/app/api/runs/[runId]/recover/route';
const request = (body: Record<string, unknown>) => POST(new Request('http://localhost/api/runs/run/recover', { method: 'POST', body: JSON.stringify({ expectedNode: { nodeId: 'draft', attempt: 1, iteration: 0 }, ...body }) }), { params: Promise.resolve({ runId: 'run' }) });

beforeEach(() => {
  vi.clearAllMocks();
  state.run = { id: 'run', status: 'running', nodeRuns: [{ nodeId: 'draft', status: 'running', attempt: 1, iteration: 0 }], runtimeWaiting: { nodeId: 'draft' } };
  state.jobs = [{ jobId: 'orphan', nodeId: 'draft', attempt: 1, iteration: 0, status: 'leased' }];
});

describe('explicit interrupted-step restart', () => {
  it('requires confirmation that local work is stopped before cancelling anything', async () => {
    expect((await request({ mode: 'restart-interrupted' })).status).toBe(400);
    expect(state.cancel).not.toHaveBeenCalled();
    expect(state.takeover).not.toHaveBeenCalled();
  });
  it('cancels only the interrupted attempt and clears its wait without resetting earlier steps', async () => {
    state.jobs.push({ jobId: 'previous-attempt', nodeId: 'draft', attempt: 0, iteration: 0, status: 'completed' });
    const response = await request({ mode: 'restart-interrupted', localWorkStopped: true });
    expect(response.status).toBe(200);
    expect(state.takeover).toHaveBeenCalledExactlyOnceWith('owner', 'run', { nodeId: 'draft', attempt: 1, iteration: 0 });
    expect(state.cancel).toHaveBeenCalledExactlyOnceWith('owner', 'orphan');
    expect(state.save).toHaveBeenCalledWith(expect.objectContaining({ runtimeWaiting: undefined, nodeRuns: [expect.objectContaining({ status: 'pending', attempt: 1 })] }));
  });
  it('preserves completed receipts for reconciliation instead of restarting their work', async () => {
    state.jobs[0].status = 'completed';
    expect((await request({ mode: 'restart-interrupted', localWorkStopped: true })).status).toBe(409);
    expect(state.cancel).not.toHaveBeenCalled();
    expect(state.recover).not.toHaveBeenCalled();
  });
  it('rejects ambiguous parallel restarts and releases the execution lock', async () => {
    state.run.nodeRuns.push({ nodeId: 'other', status: 'running', attempt: 1, iteration: 0 });
    expect((await request({ mode: 'restart-interrupted', localWorkStopped: true })).status).toBe(409);
    expect(state.cancel).not.toHaveBeenCalled();
    expect(state.release).toHaveBeenCalled();
  });
  it('rejects a stale attempt before cancelling the task now running', async () => {
    expect((await request({ mode: 'restart-interrupted', localWorkStopped: true, expectedNode: { nodeId: 'draft', attempt: 0, iteration: 0 } })).status).toBe(409);
    expect(state.cancel).not.toHaveBeenCalled();
  });
});
