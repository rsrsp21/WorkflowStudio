import { describe, expect, it } from 'vitest';
import { parsePlanningMessage } from '@/src/adapters/codex-cli-adapter';
import { validResponse } from './fixtures';
import { validateWorkflowPlan } from '@/src/domain/models';

describe('Codex planning response parser', () => {
  it('passes a well-formed approval route defect to repair while ordinary validation still rejects it', () => {
    const response = validResponse();
    response.plan.nodes[1] = { ...response.plan.nodes[1], type: 'approval', name: 'Release owner go-live approval', skillIds: [], requiresApproval: true,
      approvalOptions: [{ id: 'approve', label: 'Approve go-live recommendation', keyword: 'approve', action: 'continue' }] };
    expect(validateWorkflowPlan(response.plan).join(' ')).toContain('condition is exactly "approve"');
    expect(parsePlanningMessage(JSON.stringify(response), 'request-runtime').ok).toBe(true);
  });

  it('preserves planning identifiers for valid structured output', () => {
    const result = parsePlanningMessage(JSON.stringify(validResponse()), 'request-runtime', 'thread-runtime');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.trace).toEqual({ planningRequestId: 'request-runtime', planningThreadId: 'thread-runtime', planId: 'plan-1' });
  });

  it('repairs a generated zero loop limit only when the plan has no loop node', () => {
    const response = validResponse();
    response.plan.harness.maxLoopIterations = 0;
    expect(parsePlanningMessage(JSON.stringify(response), 'request-runtime')).toMatchObject({
      ok: true, value: { plan: { harness: { maxLoopIterations: 1 } } }
    });
    response.plan.nodes[1].type = 'loop';
    expect(parsePlanningMessage(JSON.stringify(response), 'request-runtime')).toMatchObject({
      ok: false, error: { code: 'INVALID_PLAN', message: expect.stringContaining('Maximum loop iterations must be between 1 and 100.') }
    });
  });

  it('rejects free-form provider prose', () => {
    const result = parsePlanningMessage('Here is the plan you requested.', 'request-1');
    expect(result).toMatchObject({ ok: false, error: { code: 'MALFORMED_RESPONSE' } });
  });

  it('rejects malformed JSON', () => {
    const result = parsePlanningMessage('{"plan":', 'request-1');
    expect(result).toMatchObject({ ok: false, error: { code: 'MALFORMED_RESPONSE' } });
  });

  it('rejects responses missing warnings and openQuestions', () => {
    const result = parsePlanningMessage(JSON.stringify({ plan: validResponse().plan }), 'request-1');
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_PLAN' } });
  });
});
