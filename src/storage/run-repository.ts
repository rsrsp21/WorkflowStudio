import { hydrateWorkflowRun, validateWorkflowRun, type WorkflowRun } from '@/src/domain/runtime';
import { getDatabase } from './async-database';

type RunRow = { id: string; payload: string };

export class RunRepository {
  async readAll(userId: string): Promise<WorkflowRun[]> {
    return await this.hydrateRows(userId, await (await getDatabase()).all<RunRow>('SELECT id, payload FROM runs WHERE user_id = ? ORDER BY updated_at DESC', [userId]));
  }

  async readPage(userId: string, limit = 50, offset = 0): Promise<WorkflowRun[]> {
    const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
    const safeOffset = Math.max(0, Math.trunc(offset));
    return await this.hydrateRows(userId, await (await getDatabase()).all<RunRow>('SELECT id, payload FROM runs WHERE user_id = ? ORDER BY updated_at DESC LIMIT ? OFFSET ?', [userId, safeLimit, safeOffset]));
  }

  async count(userId: string): Promise<number> {
    return Number((await (await getDatabase()).get<{ count: number | string }>('SELECT COUNT(*) AS count FROM runs WHERE user_id = ?', [userId]))?.count ?? 0);
  }

  async read(userId: string, id: string): Promise<WorkflowRun | null> {
    const row = await (await getDatabase()).get<{ payload: string }>('SELECT payload FROM runs WHERE id = ? AND user_id = ?', [id, userId]);
    if (!row) return null;
    try { return hydrateWorkflowRun(JSON.parse(row.payload) as WorkflowRun); }
    catch { await this.quarantine(userId, id, row.payload); return null; }
  }

  async upsert(userId: string, run: WorkflowRun): Promise<WorkflowRun> {
    if (run.userId !== userId) throw new Error('Run owner does not match the authenticated user.');
    await (await getDatabase()).transaction(async (db) => {
      const row = await db.get<{ user_id: string; payload: string }>('SELECT user_id, payload FROM runs WHERE id = ? FOR UPDATE', [run.id]);
      if (row && row.user_id !== userId) throw new Error('Run owner does not match the authenticated user.');
      if (row) {
        let existing: WorkflowRun;
        try { existing = hydrateWorkflowRun(JSON.parse(row.payload) as WorkflowRun); }
        catch { throw new Error('Existing run state is corrupt and cannot be overwritten.'); }
        if (run.events.length < existing.events.length || existing.events.some((event, index) => JSON.stringify(run.events[index]) !== JSON.stringify(event))) {
          throw new Error('Run event journal is append-only and cannot be rewritten.');
        }
        const validationErrors = validateWorkflowRun(run);
        if (validationErrors.length) throw new Error(`Run persistence rejected invalid state: ${validationErrors.join(' ')}`);
        await db.run('UPDATE runs SET assignment_id = ?, payload = ?, status = ?, updated_at = ? WHERE id = ? AND user_id = ?', [run.assignmentId, JSON.stringify(run), run.status, run.updatedAt, run.id, userId]);
      } else {
        const validationErrors = validateWorkflowRun(run);
        if (validationErrors.length) throw new Error(`Run persistence rejected invalid state: ${validationErrors.join(' ')}`);
        await db.run('INSERT INTO runs (id, user_id, assignment_id, payload, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [run.id, userId, run.assignmentId, JSON.stringify(run), run.status, run.createdAt, run.updatedAt]);
      }
    });
    await (await getDatabase()).run("SELECT pg_notify('workflow_studio_user_events', ?)", [`run:${userId}:${run.id}`]).catch(() => undefined);
    return run;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const db = await getDatabase();
    return await db.transaction(async (tx) => {
      await tx.run('DELETE FROM runtime_tool_approvals WHERE user_id = ? AND run_id = ?', [userId, id]);
      const deleted = Boolean((await tx.run('DELETE FROM runs WHERE id = ? AND user_id = ?', [id, userId])).changes);
      if (deleted) await tx.run("SELECT pg_notify('workflow_studio_user_events', ?)", [`run:${userId}:${id}`]);
      return deleted;
    });
  }

  async pruneTerminalHistory(userId: string, olderThan: Date): Promise<string[]> {
    const removable = (await this.readAll(userId)).filter((run) => ['completed', 'failed', 'cancelled'].includes(run.status) && Date.parse(run.updatedAt) < olderThan.getTime());
    for (const run of removable) await this.delete(userId, run.id);
    return removable.map((run) => run.id);
  }

  private async hydrateRows(userId: string, rows: RunRow[]) {
    const runs: WorkflowRun[] = [];
    for (const row of rows) {
      try { runs.push(hydrateWorkflowRun(JSON.parse(row.payload) as WorkflowRun)); }
      catch { await this.quarantine(userId, row.id, row.payload); }
    }
    return runs;
  }

  private async quarantine(userId: string, id: string, payload: string) {
    await (await getDatabase()).run(`INSERT INTO corrupt_records (table_name, record_id, user_id, payload, detected_at) VALUES ('runs', ?, ?, ?, ?)
      ON CONFLICT(table_name, record_id) DO UPDATE SET payload = excluded.payload, detected_at = excluded.detected_at`, [id, userId, payload, new Date().toISOString()]);
  }
}
