import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const writeQueues = new Map<string, Promise<void>>();

function recordsFromJson<T>(content: string): T[] | null {
  if (!content.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(content);
    return Array.isArray(parsed) ? parsed as T[] : null;
  } catch {
    return null;
  }
}

async function readIfPresent(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export class JsonStore<T extends { id: string }> {
  constructor(private readonly filePath: string) {}

  async readAll(): Promise<T[]> {
    const content = await readIfPresent(this.filePath);
    if (content !== null) {
      const records = recordsFromJson<T>(content);
      if (records) return records;
    }

    const backup = await readIfPresent(`${this.filePath}.bak`);
    const recovered = backup === null ? null : recordsFromJson<T>(backup);
    if (recovered) return recovered;

    // Empty and malformed stores are treated as recoverable empty stores. The
    // next write preserves the bad file with a .corrupt-* suffix for diagnosis.
    return [];
  }

  async writeAll(records: T[]): Promise<void> {
    await this.enqueue(() => this.writeAtomically(records));
  }

  async upsert(record: T): Promise<T> {
    await this.enqueue(async () => {
      const records = await this.readAll();
      const index = records.findIndex((item) => item.id === record.id);
      if (index === -1) records.push(record);
      else records[index] = record;
      await this.writeAtomically(records);
    });
    return record;
  }

  async remove(id: string): Promise<T | null> {
    let removed: T | null = null;
    await this.enqueue(async () => {
      const records = await this.readAll();
      removed = records.find((item) => item.id === id) ?? null;
      if (removed) await this.writeAtomically(records.filter((item) => item.id !== id));
    });
    return removed;
  }

  private async enqueue(operation: () => Promise<void>): Promise<void> {
    const previous = writeQueues.get(this.filePath) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(operation);
    writeQueues.set(this.filePath, current);
    try {
      await current;
    } finally {
      if (writeQueues.get(this.filePath) === current) writeQueues.delete(this.filePath);
    }
  }

  private async writeAtomically(records: T[]): Promise<void> {
    const directory = path.dirname(this.filePath);
    const temporaryPath = path.join(directory, `.${path.basename(this.filePath)}.${randomUUID()}.tmp`);
    const backupPath = `${this.filePath}.bak`;
    await mkdir(directory, { recursive: true });
    await writeFile(temporaryPath, `${JSON.stringify(records, null, 2)}\n`, 'utf8');

    const existing = await readIfPresent(this.filePath);
    let stagedPath: string | null = null;
    try {
      if (existing !== null) {
        if (recordsFromJson<T>(existing)) {
          await rm(backupPath, { force: true });
          stagedPath = backupPath;
        } else {
          stagedPath = `${this.filePath}.corrupt-${Date.now()}`;
        }
        await rename(this.filePath, stagedPath);
      }
      await rename(temporaryPath, this.filePath);
    } catch (error) {
      await rm(temporaryPath, { force: true });
      if (stagedPath && await readIfPresent(this.filePath) === null) await rename(stagedPath, this.filePath).catch(() => undefined);
      throw error;
    }
  }
}
