import Link from 'next/link';
import type { WorkflowRun } from '@/src/domain/runtime';
import StudioPageShell from './studio-page-shell';

export default function RunSummaryPage({ run }: { run: WorkflowRun }) {
  const compiled = run.compiledWorkflow;
  return <StudioPageShell>
    <section className="route-heading run-heading"><div><Link className="text-button route-back" href={`/workflows/${encodeURIComponent(run.workflowId)}/graph?assignmentId=${encodeURIComponent(run.assignmentId)}`}>← Approved graph</Link><h1>Compiled run</h1><p>The approved assignment is frozen into an inspectable execution manifest. No node has started.</p></div><span className="run-status compiled">Compiled</span></section>
    <section className="run-summary">
      <div className="run-overview">
        <div className="run-metrics"><article><span>Nodes</span><strong>{compiled.nodes.length}</strong></article><article><span>Connections</span><strong>{compiled.edges.length}</strong></article><article><span>Entry points</span><strong>{compiled.entryNodeIds.length}</strong></article><article><span>Loop limit</span><strong>{compiled.maxLoopIterations}</strong></article></div>
        <section className="run-panel"><h2>Execution identity</h2><dl className="run-identity"><div><dt>Run</dt><dd>{run.id}</dd></div><div><dt>Assignment</dt><dd>{run.assignmentId}</dd></div><div><dt>Project</dt><dd>{run.projectId}</dd></div><div><dt>Workflow</dt><dd>{run.workflowId} · v{run.workflowVersion}</dd></div><div><dt>Project root</dt><dd>{run.rootPath}</dd></div><div><dt>Sandbox</dt><dd>{compiled.harness.sandboxMode}</dd></div></dl></section>
        <section className="run-panel"><div className="run-panel-heading"><div><h2>Compiled node tasks</h2><p>Each task contains its focused node instructions, not the original planning prompt.</p></div><span>{run.nodeRuns.filter((node) => node.status === 'pending').length} pending</span></div><ol className="compiled-node-list">{compiled.nodes.map((node, index) => { const nodeRun = run.nodeRuns.find((candidate) => candidate.nodeId === node.id); return <li key={node.id}><span>{String(index + 1).padStart(2, '0')}</span><div><header><strong>{node.name}</strong><small>{node.type} · {nodeRun?.status ?? 'pending'}</small></header><p>{node.focusedPrompt || 'No focused instructions.'}</p><dl><div><dt>Inputs</dt><dd>{node.inputKeys.join(', ') || 'None'}</dd></div><div><dt>Outputs</dt><dd>{node.outputKeys.join(', ') || 'None'}</dd></div><div><dt>Retries</dt><dd>{node.retryLimit}</dd></div><div><dt>Skills</dt><dd>{node.skillVersions.map((skill) => `${skill.skillId}@${skill.version}`).join(', ') || 'None'}</dd></div></dl></div></li>; })}</ol></section>
      </div>
      <aside className="run-sidebar"><section><h2>Harness lock</h2><dl><div><dt>Workspace</dt><dd>{compiled.harness.sandboxMode}</dd></div><div><dt>Allowed paths</dt><dd>{compiled.harness.allowedWorkspacePaths.length}</dd></div><div><dt>Allowed tools</dt><dd>{compiled.harness.allowedTools.length}</dd></div><div><dt>Destructive approval</dt><dd>{compiled.harness.requireApprovalForDestructiveActions ? 'Required' : 'Not required'}</dd></div></dl></section><section className="execution-lock"><strong>Execution locked</strong><p>Sequential execution will be enabled after the runtime transition engine is connected.</p><button className="dash-button primary" type="button" disabled>Start execution</button></section></aside>
    </section>
  </StudioPageShell>;
}
