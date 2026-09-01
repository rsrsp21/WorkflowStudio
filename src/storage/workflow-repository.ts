import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { WorkflowPlan } from '@/src/domain/models';
import { getDatabase } from './sqlite';

type WorkflowRow = { id: string; user_id: string; payload: string };

export class WorkflowRepository {
  readAll(userId: string): WorkflowPlan[] {
    return getDatabase().prepare('SELECT payload FROM workflows WHERE user_id = ? ORDER BY updated_at ASC').all(userId).flatMap((row) => {
      try { return [JSON.parse((row as { payload: string }).payload) as WorkflowPlan]; } catch { return []; }
    });
  }

  ownerId(id: string): string | null {
    return (getDatabase().prepare('SELECT user_id FROM workflows WHERE id = ?').get(id) as Pick<WorkflowRow, 'user_id'> | undefined)?.user_id ?? null;
  }

  upsert(userId: string, workflow: WorkflowPlan): boolean {
    const owner = this.ownerId(workflow.id);
    if (owner && owner !== userId) return false;
    getDatabase().prepare(`INSERT INTO workflows (id, user_id, payload, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at WHERE workflows.user_id = excluded.user_id`)
      .run(workflow.id, userId, JSON.stringify(workflow), workflow.createdAt, workflow.updatedAt);
    return true;
  }

  remove(userId: string, id: string): WorkflowPlan | null {
    const row = getDatabase().prepare('SELECT payload FROM workflows WHERE id = ? AND user_id = ?').get(id, userId) as Pick<WorkflowRow, 'payload'> | undefined;
    if (!row) return null;
    getDatabase().prepare('DELETE FROM workflows WHERE id = ? AND user_id = ?').run(id, userId);
    try { return JSON.parse(row.payload) as WorkflowPlan; } catch { return null; }
  }

  removeSkillReference(userId: string, skillId: string): string[] {
    const workflows = this.readAll(userId);
    const updatedIds: string[] = [];
    for (const workflow of workflows) {
      if (!workflow.nodes.some((node) => node.skillIds.includes(skillId))) continue;
      updatedIds.push(workflow.id);
      this.upsert(userId, { ...workflow, nodes: workflow.nodes.map((node) => ({ ...node, skillIds: node.skillIds.filter((id) => id !== skillId) })), updatedAt: new Date().toISOString() });
    }
    return updatedIds;
  }
}

export function importLegacyWorkflowsForFirstUser(userId: string) {
  const db = getDatabase();
  const userCount = (db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number }).count;
  const workflowCount = (db.prepare('SELECT COUNT(*) AS count FROM workflows').get() as { count: number }).count;
  if (userCount !== 1 || workflowCount !== 0) return 0;
  const dataDirectory = process.env.WORKFLOW_STUDIO_DATA_DIR ?? path.join(process.cwd(), 'data');
  try {
    const parsed = JSON.parse(readFileSync(path.join(dataDirectory, 'workflows.json'), 'utf8')) as unknown;
    if (!Array.isArray(parsed)) return 0;
    const repository = new WorkflowRepository();
    return parsed.filter((item): item is WorkflowPlan => Boolean(item && typeof item === 'object' && 'id' in item)).filter((workflow) => repository.upsert(userId, workflow)).length;
  } catch { return 0; }
}
