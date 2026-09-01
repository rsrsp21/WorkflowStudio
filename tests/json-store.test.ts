import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { JsonStore } from '@/src/storage/json-store';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('JsonStore deletion', () => {
  it('removes only the requested record and returns it', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'workflow-studio-store-'));
    temporaryDirectories.push(directory);
    const store = new JsonStore<{ id: string; name: string }>(path.join(directory, 'records.json'));
    await store.writeAll([{ id: 'keep', name: 'Keep' }, { id: 'delete', name: 'Delete' }]);

    await expect(store.remove('delete')).resolves.toEqual({ id: 'delete', name: 'Delete' });
    await expect(store.readAll()).resolves.toEqual([{ id: 'keep', name: 'Keep' }]);
  });

  it('does not rewrite the collection when the record is missing', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'workflow-studio-store-'));
    temporaryDirectories.push(directory);
    const store = new JsonStore<{ id: string; name: string }>(path.join(directory, 'records.json'));
    await store.writeAll([{ id: 'keep', name: 'Keep' }]);

    await expect(store.remove('missing')).resolves.toBeNull();
    await expect(store.readAll()).resolves.toEqual([{ id: 'keep', name: 'Keep' }]);
  });
});

describe('JsonStore recovery and atomic writes', () => {
  it('recovers an empty store and preserves it as a corrupt diagnostic file on the next write', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'workflow-studio-store-empty-'));
    temporaryDirectories.push(directory);
    const filePath = path.join(directory, 'records.json');
    const store = new JsonStore<{ id: string; name: string }>(filePath);
    await writeFile(filePath, '', 'utf8');

    await expect(store.readAll()).resolves.toEqual([]);
    await store.writeAll([{ id: 'restored', name: 'Restored' }]);

    await expect(store.readAll()).resolves.toEqual([{ id: 'restored', name: 'Restored' }]);
    expect((await readdir(directory)).some((name) => name.startsWith('records.json.corrupt-'))).toBe(true);
  });

  it('falls back to the last valid backup when the current file is malformed', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'workflow-studio-store-backup-'));
    temporaryDirectories.push(directory);
    const filePath = path.join(directory, 'records.json');
    const store = new JsonStore<{ id: string; name: string }>(filePath);
    await store.writeAll([{ id: 'first', name: 'First' }]);
    await store.writeAll([{ id: 'second', name: 'Second' }]);
    await writeFile(filePath, '{"incomplete":', 'utf8');

    await expect(store.readAll()).resolves.toEqual([{ id: 'first', name: 'First' }]);
  });

  it('serializes concurrent mutations without losing records', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'workflow-studio-store-concurrent-'));
    temporaryDirectories.push(directory);
    const store = new JsonStore<{ id: string; name: string }>(path.join(directory, 'records.json'));
    await Promise.all(Array.from({ length: 12 }, (_, index) => store.upsert({ id: `record-${index}`, name: `Record ${index}` })));

    const records = await store.readAll();
    expect(records).toHaveLength(12);
    expect(new Set(records.map((record) => record.id)).size).toBe(12);
  });
});
