import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ connect: vi.fn(), query: vi.fn(), on: vi.fn(), end: vi.fn(), clientQuery: vi.fn(), release: vi.fn() }));
vi.mock('pg', () => ({ Pool: class {
  connect = mocks.connect; query = mocks.query; on = mocks.on; end = mocks.end;
}, types: { setTypeParser: vi.fn() } }));
vi.mock('@/scripts/postgres-config.cjs', () => ({ postgresConfig: () => ({ host: 'localhost', port: 5432 }) }));

beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv('NODE_ENV', 'production');
  mocks.connect.mockResolvedValue({ query: mocks.clientQuery, release: mocks.release });
  mocks.clientQuery.mockResolvedValue({ rows: [], rowCount: 0 });
  mocks.query.mockResolvedValue({ rows: [{ ok: 1 }], rowCount: 1 });
  mocks.end.mockResolvedValue(undefined);
});
afterEach(async () => {
  const { resetDatabaseForTests } = await import('@/src/storage/async-database');
  await resetDatabaseForTests(); vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.resetModules();
});

describe('PostgreSQL startup recovery', () => {
  it('initializes lazily, shares initialization, and recovers after a connection timeout', async () => {
    const { getDatabase } = await import('@/src/storage/async-database');
    const db = await getDatabase();
    expect(mocks.connect).not.toHaveBeenCalled();
    mocks.connect.mockRejectedValueOnce(new Error('Connection timeout'));
    await expect(db.get('SELECT 1')).rejects.toThrow('Connection timeout');
    await expect(db.get('SELECT 1')).rejects.toThrow('Connection timeout');
    expect(mocks.connect).toHaveBeenCalledTimes(1);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5001);
    await expect(Promise.all([db.get('SELECT 1'), db.get('SELECT 1')])).resolves.toEqual([{ ok: 1 }, { ok: 1 }]);
    expect(mocks.connect).toHaveBeenCalledTimes(2);
    expect(mocks.clientQuery).toHaveBeenCalledTimes(1);
  });

  it('rolls back and discards a failed schema session before retrying', async () => {
    const { getDatabase } = await import('@/src/storage/async-database');
    const db = await getDatabase();
    mocks.clientQuery.mockRejectedValueOnce(new Error('Schema connection interrupted'));
    await expect(db.run('SELECT 1')).rejects.toThrow('Schema connection interrupted');
    expect(mocks.clientQuery).toHaveBeenLastCalledWith('ROLLBACK');
    expect(mocks.release).toHaveBeenCalledWith(true);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5001);
    await expect(db.run('SELECT 1')).resolves.toEqual({ changes: 1 });
    expect(mocks.release).toHaveBeenLastCalledWith(false);
  });

  it('handles idle connection errors and never automatically replays a failed application write', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { getDatabase } = await import('@/src/storage/async-database');
    const db = await getDatabase();
    const handler = mocks.on.mock.calls.find(([event]) => event === 'error')![1];
    handler(new Error('private connection details'));
    expect(warn).toHaveBeenCalledWith('PostgreSQL idle connection was lost. Subsequent requests will reconnect.');
    mocks.query.mockRejectedValueOnce(new Error('Write connection lost'));
    await expect(db.run('INSERT INTO example VALUES (?)', ['value'])).rejects.toThrow('Write connection lost');
    expect(mocks.query).toHaveBeenCalledTimes(1);
  });
});
