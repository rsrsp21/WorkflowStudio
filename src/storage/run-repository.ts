import { hydrateWorkflowRun, type WorkflowRun } from '@/src/domain/runtime';
import { getDatabase } from './sqlite';

export class RunRepository {
  readAll(userId: string): WorkflowRun[] {
    return getDatabase().prepare('SELECT payload FROM runs WHERE user_id = ? ORDER BY updated_at DESC').all(userId).flatMap((row) => {
      try { return [hydrateWorkflowRun(JSON.parse((row as { payload: string }).payload) as WorkflowRun)]; } catch { return []; }
    });
  }

  read(userId: string, id: string): WorkflowRun | null {
    const row = getDatabase().prepare('SELECT payload FROM runs WHERE id = ? AND user_id = ?').get(id, userId) as { payload: string } | undefined;
    if (!row) return null;
    try { return hydrateWorkflowRun(JSON.parse(row.payload) as WorkflowRun); } catch { return null; }
  }

  upsert(userId: string, run: WorkflowRun) {
    if (run.userId !== userId) throw new Error('Run owner does not match the authenticated user.');
    const existing = this.read(userId, run.id);
    if (existing) {
      if (run.events.length < existing.events.length || existing.events.some((event, index) => JSON.stringify(run.events[index]) !== JSON.stringify(event))) {
        throw new Error('Run event journal is append-only and cannot be rewritten.');
      }
    }
    getDatabase().prepare(`INSERT INTO runs (id, user_id, assignment_id, payload, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at WHERE runs.user_id = excluded.user_id`)
      .run(run.id, userId, run.assignmentId, JSON.stringify(run), run.createdAt, run.updatedAt);
    return run;
  }
}
