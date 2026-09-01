import React from 'react';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RunSummaryPage from '@/src/components/run-summary-page';
import { compileWorkflowRun } from '@/src/domain/runtime';
import { STARTER_WORKFLOWS } from '@/src/domain/starter-workflows';
import { createProject, createProjectWorkflow, createWorkflow } from '@/src/domain/workspace';

function compiledRun() {
  const plan = structuredClone(STARTER_WORKFLOWS[0]);
  plan.planningPrompt = 'Private planning prompt that must not appear in compiled task UI.';
  const project = createProject({ id: 'ui-project', name: 'UI project', rootPath: 'C:\\projects\\ui', workspaceKind: 'workspace' });
  const workflow = createWorkflow({ id: plan.id, name: plan.name, domain: plan.domain ?? 'General', status: 'published' });
  const assignment = createProjectWorkflow({ id: 'ui-assignment', project, workflow, status: 'ready', graphOverride: plan, permissions: { sandboxMode: 'read-only', allowedWorkspacePaths: [project.rootPath], requireApprovalForDestructiveActions: true } });
  const result = compileWorkflowRun('ui-user', plan, assignment, []);
  if (!result.run) throw new Error(result.errors.join(' '));
  return { run: result.run, planningPrompt: plan.planningPrompt };
}

describe('Phase 4 compilation UI', () => {
  it('shows a frozen run summary while keeping execution locked', () => {
    const { run, planningPrompt } = compiledRun();
    const html = renderToStaticMarkup(<RunSummaryPage run={run} />);
    expect(html).toContain('Compiled run');
    expect(html).toContain('Execution identity');
    expect(html).toContain('Compiled node tasks');
    expect(html).toContain('Execution locked');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Start execution<\/button>/);
    expect(html).toContain(run.compiledWorkflow.nodes[0].focusedPrompt);
    expect(html).not.toContain(planningPrompt);
  });

  it('connects approved graph compilation to the protected run route', async () => {
    const [graphPage, runRoute] = await Promise.all([
      readFile(path.join(process.cwd(), 'src/components/workflow-graph-page.tsx'), 'utf8'),
      readFile(path.join(process.cwd(), 'src/app/runs/[runId]/page.tsx'), 'utf8')
    ]);
    expect(graphPage).toContain("fetch('/api/runs'");
    expect(graphPage).toContain('Compile run');
    expect(graphPage).toContain('Unsaved editor changes are not included');
    expect(graphPage).toContain('router.push(`/runs/${encodeURIComponent(result.run.id)}`)');
    expect(runRoute).toContain('requirePageUser()');
    expect(runRoute).toContain('new RunRepository().read(user.id, runId)');
  });
});
