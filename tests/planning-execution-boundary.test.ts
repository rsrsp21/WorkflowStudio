import { describe, expect, it } from 'vitest';
import { CodexCliAdapter } from '@/src/adapters/codex-cli-adapter';

describe('planning execution boundary', () => {
  it('cannot run a focused execution task through the planning adapter', async () => {
    const adapter = new CodexCliAdapter();
    await expect(adapter.runFocusedTask({ runId: 'run-1', taskId: 'task-1', prompt: 'Modify files.', workspacePath: 'C:\\projects\\demo' })).rejects.toThrow('not configured in the planning adapter');
  });
});
