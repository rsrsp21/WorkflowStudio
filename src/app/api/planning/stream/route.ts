import { NextResponse } from 'next/server';
import path from 'node:path';
import { createCodexPlanningAdapter } from '@/src/adapters/codex-app-server-adapter';
import { attachMatchingSkills } from '@/src/domain/skill-matching';
import { validatePlanningRequest, type PlanningError, type PlanningRequest } from '@/src/domain/planning';
import { buildPlanningSkillCatalog } from '@/src/storage/codex-skill-catalog';
import { createWorkspaceStores } from '@/src/storage/workspace-stores';

export const dynamic = 'force-dynamic';
const codexAdapter = createCodexPlanningAdapter();
const dataDirectory = process.env.WORKFLOW_STUDIO_DATA_DIR ?? path.join(process.cwd(), 'data');
const stores = createWorkspaceStores(dataDirectory);

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { const error: PlanningError = { code: 'INVALID_REQUEST', message: 'Planning request must contain valid JSON.' }; return NextResponse.json({ error }, { status: 400 }); }
  const fieldErrors = validatePlanningRequest(body);
  if (Object.keys(fieldErrors).length) { const error: PlanningError = { code: 'INVALID_REQUEST', message: 'Planning request validation failed.', fieldErrors }; return NextResponse.json({ error }, { status: 400 }); }

  const requestWithSkills: PlanningRequest = { ...(body as PlanningRequest), availableSkills: await buildPlanningSkillCatalog(await stores.skills.readAll()) };
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      const send = (event: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      void (async () => {
        send({ type: 'planning.started', message: 'Codex App Server planning started.' });
        const result = await codexAdapter.createPlanningThread(requestWithSkills, (event) => send(event));
        if (result.ok) {
          const matched = attachMatchingSkills(result.value.plan, requestWithSkills.availableSkills ?? []);
          send({ type: 'planning.completed', result: { ...result.value, plan: { ...matched.plan, openQuestions: result.value.openQuestions, questionResponses: requestWithSkills.questionResponses ?? matched.plan.questionResponses ?? [] }, skillMatches: matched.attached } });
        } else send({ type: 'planning.failed', error: result.error });
        controller.close();
      })().catch((error) => { send({ type: 'planning.failed', error: { code: 'PROVIDER_FAILURE', message: error instanceof Error ? error.message : 'Planning failed.' } }); controller.close(); });
    }
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' } });
}
