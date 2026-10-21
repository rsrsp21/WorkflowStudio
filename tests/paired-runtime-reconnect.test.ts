import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  online: vi.fn(), connections: vi.fn(), enqueue: vi.fn(), job: vi.fn(), cancel: vi.fn(), events: vi.fn()
}));
vi.mock('@/src/storage/runtime-connection-repository', () => ({
  getOnlineRuntimeConnection: mocks.online, listRuntimeConnections: mocks.connections,
  enqueueRuntimeJob: mocks.enqueue, getRuntimeJob: mocks.job, cancelRuntimeJob: mocks.cancel,
  listRuntimeJobEvents: mocks.events
}));
vi.mock('@/src/server/runtime-job-events', () => ({ subscribeRuntimeJobUpdates: async () => () => {} }));
import { dispatchPairedRuntimeJob } from '@/src/adapters/paired-runtime-adapter';

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  mocks.online.mockResolvedValue({ id: 'runtime_a', status: 'online', authMode: 'chatgpt' });
  mocks.connections.mockResolvedValue([{ id: 'runtime_a', status: 'online' }]);
  mocks.enqueue.mockResolvedValue({ id: 'runtime_job_a' });
  mocks.events.mockResolvedValue([]);
  mocks.job.mockResolvedValue({ id: 'runtime_job_a', connectionId: 'runtime_a', status: 'queued' });
});
afterEach(() => vi.useRealTimers());

it('defers offline dispatch without queueing or cancelling work', async () => {
  mocks.online.mockResolvedValue(null);
  await expect(dispatchPairedRuntimeJob('user_a', 'focused-task', {})).rejects.toMatchObject({ code: 'RUNTIME_UNAVAILABLE' });
  expect(mocks.enqueue).not.toHaveBeenCalled();
  expect(mocks.cancel).not.toHaveBeenCalled();
});

it('retains the existing job on disconnect and consumes its saved result on reconnect', async () => {
  mocks.connections.mockResolvedValue([{ id: 'runtime_a', status: 'offline' }]);
  const payload = { metadata: { workflow_studio_run_id: 'run_a', workflow_studio_attempt: '1' } };
  await expect(dispatchPairedRuntimeJob('user_a', 'focused-task', payload)).rejects.toMatchObject({ code: 'RUNTIME_UNAVAILABLE' });
  expect(mocks.cancel).not.toHaveBeenCalled();
  mocks.connections.mockResolvedValue([{ id: 'runtime_a', status: 'online' }]);
  mocks.job.mockResolvedValue({ id: 'runtime_job_a', connectionId: 'runtime_a', status: 'completed', result: { raw: 'saved output' } });
  await expect(dispatchPairedRuntimeJob('user_a', 'focused-task', payload)).resolves.toMatchObject({ raw: 'saved output', runtimeJobId: 'runtime_job_a' });
  expect(mocks.enqueue.mock.calls[0]).toEqual(mocks.enqueue.mock.calls[1]);
});

it('still times out actual online work instead of waiting indefinitely', async () => {
  const outcome = expect(dispatchPairedRuntimeJob('user_a', 'focused-task', {}, { timeoutMs: 100 })).rejects.toMatchObject({ code: 'JOB_TIMEOUT' });
  await vi.advanceTimersByTimeAsync(101);
  await outcome;
  expect(mocks.cancel).toHaveBeenCalledWith('user_a', 'runtime_job_a');
});
