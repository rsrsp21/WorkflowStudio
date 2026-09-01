import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { validPlan } from './fixtures';

let directory = '';

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'workflow-studio-auth-'));
  vi.stubEnv('WORKFLOW_STUDIO_DATA_DIR', directory);
  vi.resetModules();
});

afterEach(async () => {
  const { resetDatabaseForTests } = await import('@/src/storage/sqlite');
  resetDatabaseForTests();
  vi.unstubAllEnvs();
  vi.resetModules();
  await rm(directory, { recursive: true, force: true });
});

async function signup(email: string, name: string) {
  const route = await import('@/src/app/api/auth/signup/route');
  const response = await route.POST(new Request('http://localhost/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email, password: 'password-123', role: 'builder' }) }));
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  expect(response.status).toBe(201);
  expect(cookie).toContain('workflow_studio_session=');
  return { 'content-type': 'application/json', cookie: cookie as string };
}

function resolvedPlan(id: string, name: string) {
  const plan = validPlan();
  return { ...plan, id, name, openQuestions: [], questionResponses: [] };
}

describe('SQLite authentication and workflow ownership', () => {
  it('creates sessions without storing plaintext passwords', async () => {
    const headers = await signup('owner@example.com', 'Workflow Owner');
    const meRoute = await import('@/src/app/api/auth/me/route');
    const me = await (await meRoute.GET(new Request('http://localhost/api/auth/me', { headers }))).json();
    expect(me.user).toMatchObject({ name: 'Workflow Owner', email: 'owner@example.com', role: 'builder' });

    const { getDatabase } = await import('@/src/storage/sqlite');
    const stored = getDatabase().prepare('SELECT password_hash FROM users WHERE email = ?').get('owner@example.com') as { password_hash: string };
    expect(stored.password_hash).not.toContain('password-123');
    expect(stored.password_hash.split(':')).toHaveLength(2);
  });

  it('isolates workflow lists and prevents cross-user overwrite or deletion', async () => {
    const ownerHeaders = await signup('owner@example.com', 'Owner');
    const otherHeaders = await signup('other@example.com', 'Other User');
    const route = await import('@/src/app/api/workflows/route');
    const ownerPlan = resolvedPlan('owner-workflow', 'Owner workflow');
    const otherPlan = resolvedPlan('other-workflow', 'Other workflow');

    expect((await route.POST(new Request('http://localhost/api/workflows', { method: 'POST', headers: ownerHeaders, body: JSON.stringify(ownerPlan) }))).status).toBe(201);
    expect((await route.POST(new Request('http://localhost/api/workflows', { method: 'POST', headers: otherHeaders, body: JSON.stringify(otherPlan) }))).status).toBe(201);

    const ownerList = await (await route.GET(new Request('http://localhost/api/workflows', { headers: ownerHeaders }))).json();
    const otherList = await (await route.GET(new Request('http://localhost/api/workflows', { headers: otherHeaders }))).json();
    expect(ownerList.workflows.map((workflow: { id: string }) => workflow.id)).toEqual(['owner-workflow']);
    expect(otherList.workflows.map((workflow: { id: string }) => workflow.id)).toEqual(['other-workflow']);

    const overwrite = await route.POST(new Request('http://localhost/api/workflows', { method: 'POST', headers: otherHeaders, body: JSON.stringify({ ...ownerPlan, name: 'Stolen' }) }));
    const deletion = await route.DELETE(new (await import('next/server')).NextRequest('http://localhost/api/workflows?id=owner-workflow', { method: 'DELETE', headers: otherHeaders }));
    expect(overwrite.status).toBe(404);
    expect(deletion.status).toBe(404);
  });
});
