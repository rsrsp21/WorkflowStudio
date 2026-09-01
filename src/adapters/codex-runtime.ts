import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface CodexInvocation {
  executable: string;
  args: string[];
}

/**
 * Prefer the project-pinned Codex runtime so shared builds do not depend on a
 * global npm install. Fall back to the legacy global locations for development.
 */
export function resolveCodexInvocation(cliArgs: string[]): CodexInvocation {
  const localEntrypoints = [
    path.join(process.cwd(), 'node_modules', '@openai', 'codex', 'bin', 'codex.js'),
    path.join(process.cwd(), '.next', 'standalone', 'node_modules', '@openai', 'codex', 'bin', 'codex.js')
  ];
  const localEntrypoint = localEntrypoints.find((candidate) => existsSync(candidate));
  if (localEntrypoint) return { executable: process.execPath, args: [localEntrypoint, ...cliArgs] };

  if (process.platform === 'win32') {
    const globalEntrypoint = path.join(
      process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'),
      'npm', 'node_modules', '@openai', 'codex', 'bin', 'codex.js'
    );
    return { executable: process.execPath, args: [globalEntrypoint, ...cliArgs] };
  }

  return { executable: 'codex', args: cliArgs };
}
