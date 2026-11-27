'use client';

import { type DragEvent, type ReactNode, type Ref, useMemo, useRef, useState } from 'react';
import { draftWorkflowPlan, validateWorkflowGraph, type NodeType, type WorkflowEdge, type WorkflowNode, type WorkflowPlan } from '@/src/domain/models';
import { graphEdgePath, layoutWorkflowGraph } from '@/src/domain/graph-layout';
import type { ProjectWorkflow, Skill } from '@/src/domain/workspace';
import BackButton from './back-button';
import UiIcon from './ui-icon';
import WorkflowNodeSummary from './workflow-node-summary';
import { WorkflowNodeIcon, WorkflowNodeVisual, workflowNodeTypeLabel } from './workflow-node-visual';
import ExecutionModelSettings from './execution-model-settings';

const NODE_WIDTH = 210;
const NODE_HEIGHT = 116;
const NODE_TYPES: NodeType[] = ['agent', 'codex', 'tool', 'validation', 'approval', 'loop', 'fork', 'join', 'success', 'failure'];

function ParallelNodeSettings({ node, onUpdate }: { node: WorkflowNode; onUpdate: (patch: Partial<WorkflowNode>) => void }) {
  return <section><h3>Parallel execution</h3><label className="approval-check"><input type="checkbox" checked={Boolean(node.readOnly)} onChange={(event) => onUpdate({ readOnly: event.target.checked })} />Read-only step (safe to overlap other read-only steps)</label>
    {node.type === 'join' && <><label>Join policy<select value={node.joinMode ?? 'all'} onChange={(event) => onUpdate({ joinMode: event.target.value as 'all' | 'quorum' })}><option value="all">Collect all selected branches</option><option value="quorum">Successful branch quorum</option></select></label>
      {node.joinMode === 'quorum' && <label>Required successful branches<input type="number" min="1" max="100" value={node.joinQuorum ?? 1} onChange={(event) => onUpdate({ joinQuorum: Number(event.target.value) })} /></label>}</>}
    <p>Forks use unconditional connections. Joins emit one object containing branch results. Project-wide write steps execute exclusively.</p></section>;
}

function values(value: string) {
  return value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean);
}

function NodeContractEditor({ node, onUpdate }: { node: WorkflowNode; onUpdate: (patch: Partial<WorkflowNode>) => void }) {
  const schemas = Object.entries(node.outputSchemas ?? {}).map(([key, type]) => `${key}=${type}`).join('\n');
  return <section><h3>Output contract</h3><label htmlFor="graph-node-schemas">Output types</label><textarea id="graph-node-schemas" rows={3} value={schemas} placeholder="report=object" onChange={(event) => onUpdate({ outputSchemas: Object.fromEntries(event.target.value.split('\n').map((line) => line.split('=')).filter(([key, type]) => key?.trim() && ['string', 'number', 'boolean', 'object', 'array', 'null'].includes(type?.trim())).map(([key, type]) => [key.trim(), type.trim()])) as WorkflowNode['outputSchemas'] })} /><p className="field-help">One declared output per line: key=string, number, boolean, object, array, or null.</p><label htmlFor="graph-node-artifacts">Required artifact labels</label><textarea id="graph-node-artifacts" rows={3} value={(node.requiredArtifacts ?? []).join('\n')} placeholder="Validated report" onChange={(event) => onUpdate({ requiredArtifacts: values(event.target.value) })} /></section>;
}

function ApprovalOutcomeEditor({ node, onUpdate }: { node: WorkflowNode; onUpdate: (patch: Partial<WorkflowNode>) => void }) {
  if (node.type !== 'approval') return null;
  const options = node.approvalOptions ?? [];
  const updateOption = (id: string, patch: Partial<(typeof options)[number]>) => onUpdate({ approvalOptions: options.map((option) => option.id === id ? { ...option, ...patch } : option) });
  const addOption = () => onUpdate({ approvalOptions: [...options, { id: `outcome_${crypto.randomUUID()}`, label: 'Continue', keyword: `continue-${options.length + 1}`, action: 'continue' }] });
  return <section className="approval-outcome-editor"><div className="inspector-section-heading"><div><h3>Gate outcomes</h3><p>Each button uses a custom keyword that must match an outgoing route condition.</p></div><button className="dash-button secondary compact" type="button" onClick={addOption}><UiIcon name="plus" />Add outcome</button></div>
    {options.length ? <div className="approval-outcome-list">{options.map((option) => <article key={option.id}><label>Button label<input value={option.label} onChange={(event) => updateOption(option.id, { label: event.target.value })} placeholder="Continue to design" /></label><label>Route keyword<input value={option.keyword} onChange={(event) => updateOption(option.id, { keyword: event.target.value })} placeholder="continue" /></label><label>Behavior<select value={option.action} onChange={(event) => updateOption(option.id, { action: event.target.value as typeof option.action })}><option value="continue">Continue</option><option value="revise">Revise and loop</option><option value="stop">Stop workflow</option></select></label><button className="dash-icon-button destructive-icon-button" type="button" aria-label={`Remove ${option.label} outcome`} onClick={() => onUpdate({ approvalOptions: options.filter((candidate) => candidate.id !== option.id) })}><UiIcon name="remove" /></button></article>)}</div> : <p className="field-help">Add outcomes such as Continue, Revise, Regenerate, Escalate, or Stop. You choose the words.</p>}
  </section>;
}

function WorkflowSettings({ plan, onChange, availableModels, resources, detailsRef }: { plan: WorkflowPlan; onChange: (plan: WorkflowPlan) => void; availableModels?: readonly string[]; resources?: ReactNode; detailsRef: Ref<HTMLDetailsElement> }) {
  const update = (patch: Partial<WorkflowPlan>) => onChange({ ...draftWorkflowPlan(plan), ...patch, status: 'draft' });
  const updateLimits = (patch: Partial<WorkflowPlan['harness']>) => update({ harness: { ...plan.harness, ...patch } });
  const completion = plan.completionContract;

  return <details id="workflow-settings" className="studio-disclosure workflow-settings" ref={detailsRef}>
    <summary>
      <span className="disclosure-copy"><strong>Workflow settings</strong><small>Defaults for AI steps, execution limits, and completion requirements</small></span>
      <span className="disclosure-value">{plan.modelSettings?.model ?? 'Organization or Studio default'}</span>
    </summary>
    <div className="workflow-settings-body">
      <section aria-labelledby="workflow-model-heading">
        <h3 id="workflow-model-heading">AI defaults</h3>
        <p>Steps use these settings unless you customize them on a step.</p>
        <ExecutionModelSettings id="workflow" modelLabel="Default model" availableModels={availableModels} settings={plan.modelSettings ?? {}} onChange={(modelSettings) => update({ modelSettings })} inheritLabel="Organization or Studio default" />
      </section>
      <section aria-labelledby="workflow-limits-heading">
        <h3 id="workflow-limits-heading">Execution limits</h3>
        <label htmlFor="graph-retries">Retries for new steps</label>
        <input id="graph-retries" type="number" min="0" max="10" value={plan.harness.maxRetries} aria-describedby="graph-retries-help" onChange={(event) => updateLimits({ maxRetries: Number(event.target.value) })} />
        <p id="graph-retries-help" className="field-help">To change retries on an existing step, edit that step.</p>
        <div className="two-fields">
          <div><label htmlFor="graph-loops">Repeats per loop</label><input id="graph-loops" type="number" min="1" max="100" value={plan.harness.maxLoopIterations} onChange={(event) => updateLimits({ maxLoopIterations: Number(event.target.value) })} /></div>
          <div><label htmlFor="graph-concurrency">Steps at once</label><input id="graph-concurrency" type="number" min="1" max="10" value={plan.harness.maxConcurrentNodes} onChange={(event) => updateLimits({ maxConcurrentNodes: Number(event.target.value) })} /></div>
        </div>
        <label>When a parallel step fails<select value={plan.harness.parallelFailureMode ?? 'fail-fast'} onChange={(event) => updateLimits({ parallelFailureMode: event.target.value as 'fail-fast' | 'collect-all' })}><option value="fail-fast">Stop immediately</option><option value="collect-all">Collect errors at a join</option></select></label>
      </section>
      <details className="studio-disclosure">
        <summary>Allowed tools and approvals</summary>
        <div>
          <label htmlFor="graph-tools">Allowed tools</label>
          <textarea id="graph-tools" rows={3} value={plan.harness.allowedTools.join('\n')} placeholder="One tool per line" onChange={(event) => updateLimits({ allowedTools: values(event.target.value) })} />
          <label className="approval-check"><input type="checkbox" checked={plan.harness.requireApprovalForDestructiveActions} onChange={(event) => updateLimits({ requireApprovalForDestructiveActions: event.target.checked })} />Require destructive-action approval</label>
        </div>
      </details>
      <details className="studio-disclosure">
        <summary>Completion requirements</summary>
        <div>
          <label htmlFor="graph-completion-criteria">Completion criteria</label>
          <textarea id="graph-completion-criteria" rows={3} value={plan.completionCriteria.join('\n')} onChange={(event) => update({ completionCriteria: values(event.target.value) })} />
          <label htmlFor="graph-required-outputs">Required outputs</label>
          <textarea id="graph-required-outputs" rows={2} value={(completion?.requiredOutputKeys ?? []).join('\n')} onChange={(event) => update({ completionContract: { requiredOutputKeys: values(event.target.value), requiredArtifacts: completion?.requiredArtifacts ?? [] } })} />
          <label htmlFor="graph-required-artifacts">Required artifacts</label>
          <textarea id="graph-required-artifacts" rows={2} value={(completion?.requiredArtifacts ?? []).join('\n')} onChange={(event) => update({ completionContract: { requiredOutputKeys: completion?.requiredOutputKeys ?? [], requiredArtifacts: values(event.target.value) } })} />
        </div>
      </details>
      <details className="studio-disclosure workflow-feedback">
        <summary>Suggestions from run feedback</summary>
        <div>
          <label className="approval-check"><input type="checkbox" checked={Boolean(plan.harness.adaptationEnabled)} onChange={(event) => updateLimits({ adaptationEnabled: event.target.checked })} />Suggest improvements from failures and revision feedback</label>
          {plan.harness.adaptationEnabled && <>
            <label htmlFor="graph-adaptation-scope">Collect feedback from</label>
            <select id="graph-adaptation-scope" value={plan.harness.adaptationScope ?? 'run'} onChange={(event) => updateLimits({ adaptationScope: event.target.value as NonNullable<WorkflowPlan['harness']['adaptationScope']> })}><option value="run">This run</option><option value="project">This project</option><option value="user">My workflows</option></select>
            <p className="field-help">A person reviews each suggestion before it can change a workflow or skill.</p>
          </>}
        </div>
      </details>
      {resources && <div className="workflow-resources">{resources}</div>}
    </div>
  </details>;
}

function NodeInspector({ node, skills, assignment, onUpdate, onRemove, onOpenSkill, onCreateSkill, onAddSkill, availableModels, workflowModel, onClose, onWorkflowSettings }: {
  node: WorkflowNode;
  skills: Skill[];
  assignment?: ProjectWorkflow;
  availableModels?: readonly string[];
  workflowModel?: string;
  onClose: () => void;
  onWorkflowSettings: () => void;
  onUpdate: (patch: Partial<WorkflowNode>) => void;
  onRemove: () => void;
  onOpenSkill: (id: string) => void;
  onCreateSkill: (id: string) => void;
  onAddSkill: (id: string) => Promise<void>;
}) {
  const [skillActionError, setSkillActionError] = useState('');
  const assignedIds = new Set(assignment?.selectedSkills.map((reference) => reference.skillId) ?? skills.filter((skill) => skill.status === 'published').map((skill) => skill.id));
  const availableSkills = skills.filter((skill) => assignedIds.has(skill.id));
  async function addSkill(id: string) {
    setSkillActionError('');
    try { await onAddSkill(id); }
    catch (caught) { setSkillActionError(caught instanceof Error ? caught.message : 'Skill could not be added.'); }
  }
  function changeType(type: NodeType) {
    const patch: Partial<WorkflowNode> = { type };
    if (type === 'fork') {
      Object.assign(patch, { outputKeys: [], outputSchemas: {}, skillIds: [], requiresApproval: false, readOnly: true });
    }
    if (type === 'join') {
      Object.assign(patch, { inputKeys: [], outputKeys: ['branchResults'], outputSchemas: { branchResults: 'object' }, skillIds: [], requiresApproval: false, readOnly: true, joinMode: 'all', joinQuorum: 1 });
    }
    if (type === 'approval' && !node.approvalOptions?.length) {
      patch.approvalOptions = [
        { id: `outcome_${crypto.randomUUID()}`, label: 'Continue', keyword: 'continue', action: 'continue' },
        { id: `outcome_${crypto.randomUUID()}`, label: 'Request revision', keyword: 'revise', action: 'revise' }
      ];
    }
    onUpdate(patch);
  }

  const unavailableSkills = node.skillIds.filter((id) => !availableSkills.some((skill) => skill.id === id));
  const hasModelOverride = Boolean(node.modelSettings?.model || node.modelSettings?.reasoningEffort || node.modelSettings?.verbosity);
  const modelSummary = node.type === 'approval' ? 'Human decision' : node.modelSettings?.model
    ? `Step model · ${node.modelSettings.model}`
    : workflowModel ? `Workflow default · ${workflowModel}` : 'Uses workflow default';

  return <section className="step-inspector">
    <header className="step-inspector-heading">
      <div className="step-inspector-toolbar">
        <p>Step settings</p>
        <button className="dash-icon-button" type="button" onClick={onClose} aria-label="Close step settings" title="Close step settings"><UiIcon name="close" /></button>
      </div>
      <h3 id="selected-step-heading">{node.name || 'Untitled step'}</h3>
      <small>{modelSummary}</small>
      <button className="step-settings-back" type="button" onClick={onWorkflowSettings}><UiIcon name="arrow-right" />Back to workflow settings</button>
    </header>
    <label htmlFor="graph-node-name">Name</label>
    <input id="graph-node-name" value={node.name} onChange={(event) => onUpdate({ name: event.target.value })} />
    <label htmlFor="graph-node-type">Step type</label>
    <select id="graph-node-type" value={node.type} onChange={(event) => changeType(event.target.value as NodeType)}>
      {NODE_TYPES.map((type) => <option key={type} value={type}>{workflowNodeTypeLabel(type)}</option>)}
    </select>
    <label htmlFor="graph-node-prompt">{node.type === 'approval' ? 'What should the reviewer check?' : 'Instructions'}</label>
    <textarea id="graph-node-prompt" rows={5} value={node.prompt} onChange={(event) => onUpdate({ prompt: event.target.value })} />
    <label className="approval-check">
      <input type="checkbox" checked={node.requiresApproval} onChange={(event) => onUpdate({ requiresApproval: event.target.checked })} />
      Ask for approval before this step runs
    </label>
    <ApprovalOutcomeEditor node={node} onUpdate={onUpdate} />
    <details className="studio-disclosure" open={unavailableSkills.length ? true : undefined}>
      <summary>Skills for this step <span className="disclosure-value">{node.skillIds.length} selected</span></summary>
      <div>
        <div className="node-skills">
          {!availableSkills.length && !unavailableSkills.length && <p className="field-help">No skills are available to add to this step.</p>}
          {skillActionError && <p className="dash-field-error">{skillActionError}</p>}
          {availableSkills.map((skill) => <label className="skill-check" key={skill.id}>
            <input type="checkbox" checked={node.skillIds.includes(skill.id)} onChange={(event) => onUpdate({ skillIds: event.target.checked ? [...node.skillIds, skill.id] : node.skillIds.filter((id) => id !== skill.id) })} />
            <span><strong>{skill.name}</strong><small>Version {skill.version}</small></span>
          </label>)}
          {unavailableSkills.map((id) => {
            const skill = skills.find((candidate) => candidate.id === id);
            return <div className="unavailable-skill" key={id}>
              <strong>{skill?.name ?? 'Missing skill'}</strong>
              <span>{!skill ? 'The skill record is missing.' : skill.status === 'draft' ? 'Review and publish this draft skill before using it.' : skill.status === 'archived' ? 'This skill is archived.' : 'This skill hasn’t been selected for this project setup.'}</span>
              <div>
                <button type="button" onClick={() => onUpdate({ skillIds: node.skillIds.filter((skillId) => skillId !== id) })}>Remove from step</button>
                {skill ? <button type="button" onClick={() => onOpenSkill(id)}>{skill.status === 'draft' ? 'Review and publish' : 'Review skill'}</button> :
                  <button type="button" onClick={() => onCreateSkill(id)}>Create skill</button>}
                {assignment && skill?.status === 'published' && <button type="button" onClick={() => void addSkill(id)}>Add to project setup</button>}
              </div>
            </div>;
          })}
        </div>
      </div>
    </details>
    <details className="studio-disclosure">
      <summary>{node.type === 'approval' ? 'Retries for this step' : 'Model override and retries'}{node.type !== 'approval' && hasModelOverride && <span className="disclosure-value">Customized</span>}</summary>
      <div>
        {node.type !== 'approval' && <>
          <p className="field-help">Override the workflow default only for this step.</p>
          <ExecutionModelSettings id="graph-node" modelLabel="Model for this step" availableModels={availableModels} settings={node.modelSettings ?? {}} onChange={(modelSettings) => onUpdate({ modelSettings })} inheritLabel="Use workflow default" />
        </>}
        <label htmlFor="graph-node-retry">Retries after a failure</label>
        <input id="graph-node-retry" type="number" min="0" max="10" value={node.retryLimit} onChange={(event) => onUpdate({ retryLimit: Number(event.target.value) })} />
      </div>
    </details>
    <details className="studio-disclosure step-data">
      <summary>Inputs, outputs, and parallel behavior</summary>
      <div>
        <label htmlFor="graph-node-inputs">Inputs</label>
        <input id="graph-node-inputs" value={node.inputKeys.join(', ')} onChange={(event) => onUpdate({ inputKeys: values(event.target.value) })} />
        <label htmlFor="graph-node-outputs">Outputs</label>
        <input id="graph-node-outputs" value={node.outputKeys.join(', ')} onChange={(event) => onUpdate({ outputKeys: values(event.target.value) })} />
        <NodeContractEditor node={node} onUpdate={onUpdate} />
        <ParallelNodeSettings node={node} onUpdate={onUpdate} />
      </div>
    </details>
    <button className="danger-text" type="button" onClick={onRemove}>Remove step</button>
  </section>;
}

function GraphValidationSummary({ issues, warnings, assignment, onReviewNode }: {
  issues: Array<{ error: string; node?: WorkflowNode }>;
  warnings: string[];
  assignment?: ProjectWorkflow;
  availableModels?: readonly string[];
  onReviewNode: (id: string) => void;
}) {
  const visibleWarnings = warnings.filter((warning) => !warning.includes('project') && !warning.includes('assignment'));
  const loopWarnings = visibleWarnings.filter((warning) => warning.includes('only after a loop'));
  const otherWarnings = visibleWarnings.filter((warning) => !warning.includes('only after a loop'));
  const advisoryCount = loopWarnings.length + otherWarnings.length;
  return <section className={issues.length ? 'validation-summary error' : 'validation-summary clear'}>
    <h3>{issues.length ? (assignment ? 'Project setup needs changes' : 'Workflow needs changes') : (assignment ? 'Project setup checks passed' : 'Workflow checks passed')}</h3>
    <p className="validation-guidance">{issues.length ? `${issues.length} blocking ${issues.length === 1 ? 'item must' : 'items must'} be resolved before approval.` : 'The graph structure and required data flow are valid.'}</p>
    {issues.length > 0 && <div className="validation-blockers">{issues.map(({ error, node }) => <div className="validation-issue-row" key={error}><p className="validation-issue">{error}</p>{node && <button type="button" onClick={() => onReviewNode(node.id)}>Go to step</button>}</div>)}</div>}
    {advisoryCount > 0 && <details className="validation-advisories"><summary>{advisoryCount} non-blocking {advisoryCount === 1 ? 'advisory' : 'advisories'}</summary><div>{loopWarnings.length > 0 && <article><strong>Revision-cycle context</strong><p>{loopWarnings.length} optional {loopWarnings.length === 1 ? 'value is' : 'values are'} available only during a revision pass. This is allowed and does not block approval.</p></article>}{otherWarnings.map((warning) => <p className="warning" key={warning}>{warning}</p>)}</div></details>}
  </section>;
}

export default function Phase3GraphEditor({ workflow, skills, assignment, onBack, onSave, onApprove, onOpenSkill, onCreateSkill, onAddSkill, availableModels, approvedAction, workflowResources, canReview = true }: {
  approvedAction?: ReactNode;
  workflowResources?: ReactNode;
  canReview?: boolean;
  workflow: WorkflowPlan;
  skills: Skill[];
  assignment?: ProjectWorkflow;
  availableModels?: readonly string[];
  onBack: () => void;
  onSave: (workflow: WorkflowPlan) => Promise<WorkflowPlan | void>;
  onApprove: (workflow: WorkflowPlan) => Promise<void>;
  onOpenSkill: (id: string) => void;
  onCreateSkill: (name: string) => void;
  onAddSkill: (id: string) => Promise<void>;
}) {
  const [plan, setPlan] = useState(workflow);
  const [savedPlan, setSavedPlan] = useState(workflow);
  const [selectedId, setSelectedId] = useState(workflow.nodes[0]?.id ?? '');
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>(() => layoutWorkflowGraph(workflow).positions);
  const [from, setFrom] = useState(workflow.nodes[0]?.id ?? '');
  const [to, setTo] = useState(workflow.nodes[1]?.id ?? workflow.nodes[0]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [message, setMessage] = useState('');
  const [view, setView] = useState<'canvas' | 'steps'>('canvas');
  const [zoom, setZoom] = useState(1);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const graphScrollRef = useRef<HTMLDivElement>(null);
  const graphRailRef = useRef<HTMLDivElement>(null);
  const inspectorRef = useRef<HTMLDivElement>(null);
  const workflowSettingsRef = useRef<HTMLDetailsElement>(null);
  const graphMainRef = useRef<HTMLDivElement>(null);
  const selected = plan.nodes.find((node) => node.id === selectedId);
  const validation = useMemo(() => validateWorkflowGraph(plan, skills, assignment), [assignment, plan, skills]);
  const validationIssues = validation.errors.map((error) => ({ error, node: plan.nodes.find((node) => error.startsWith(`Node ${node.name} `) || error.endsWith(`: ${node.name}.`)) }));
  const canvasSize = useMemo(() => ({ width: Math.max(920, ...Object.values(positions).map((position) => position.x + NODE_WIDTH + 42)), height: Math.max(520, ...Object.values(positions).map((position) => position.y + NODE_HEIGHT + 70)) }), [positions]);
  const connectionGroups = useMemo(() => plan.nodes.flatMap((node) => {
    const edges = plan.edges.map((edge, index) => ({ edge, index })).filter(({ edge }) => edge.from === node.id);
    return edges.length ? [{ node, edges }] : [];
  }), [plan.edges, plan.nodes]);
  const selectedOutgoingCount = plan.edges.filter((edge) => edge.from === selectedId).length;
  const canApprove = validation.errors.length === 0;
  const approved = assignment ? assignment.status === 'ready' && plan.status === 'approved' : plan.status === 'approved';

  function selectStep(id: string, focusInspector = false) {
    setSelectedId(id);
    if (workflowSettingsRef.current) workflowSettingsRef.current.open = false;
    if (!focusInspector && !window.matchMedia('(max-width: 1050px)').matches) {
      graphRailRef.current?.scrollTo({ top: 0 });
      return;
    }
    window.requestAnimationFrame(() => {
      inspectorRef.current?.focus({ preventScroll: true });
      inspectorRef.current?.scrollIntoView({ block: 'start' });
    });
  }

  function closeStepSettings() {
    const step = graphMainRef.current?.querySelector<HTMLElement>(`[data-step-id="${CSS.escape(selectedId)}"]`);
    setSelectedId('');
    step?.focus();
  }

  function openWorkflowSettings() {
    const settings = workflowSettingsRef.current;
    if (!settings) return;
    setSelectedId('');
    settings.open = true;
    settings.querySelector('summary')?.focus({ preventScroll: true });
    settings.scrollIntoView({ block: 'start' });
  }

  function updateNode(patch: Partial<WorkflowNode>) {
    setPlan((current) => ({ ...draftWorkflowPlan(current), nodes: current.nodes.map((node) => node.id === selectedId ? { ...node, ...patch } : node), status: 'draft', updatedAt: new Date().toISOString() }));
  }

  function addNode() {
    const id = `node_${crypto.randomUUID().slice(0, 8)}`;
    const node: WorkflowNode = { id, name: 'New workflow step', type: 'agent', prompt: '', skillIds: [], inputKeys: [], outputKeys: [], retryLimit: plan.harness.maxRetries, requiresApproval: false };
    setPlan((current) => ({ ...draftWorkflowPlan(current), nodes: [...current.nodes, node], status: 'draft', updatedAt: new Date().toISOString() }));
    setPositions((current) => ({ ...current, [id]: { x: 36, y: 48 + plan.nodes.length * 28 } }));
    selectStep(id, true);
    setFrom(id);
  }

  function removeNode() {
    if (!selected) return;
    const remaining = plan.nodes.filter((node) => node.id !== selected.id);
    setPlan((current) => ({ ...draftWorkflowPlan(current), nodes: remaining, edges: current.edges.filter((edge) => edge.from !== selected.id && edge.to !== selected.id), status: 'draft', updatedAt: new Date().toISOString() }));
    setSelectedId(remaining[0]?.id ?? '');
  }

  function dropNode(event: DragEvent<HTMLDivElement>) {
    event.preventDefault(); const id = event.dataTransfer.getData('application/workflow-node'); if (!id) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / zoom;
    const y = (event.clientY - rect.top) / zoom;
    setPositions((current) => ({ ...current, [id]: { x: Math.max(8, Math.min(x - NODE_WIDTH / 2, canvasSize.width - NODE_WIDTH - 8)), y: Math.max(8, Math.min(y - NODE_HEIGHT / 2, canvasSize.height - NODE_HEIGHT - 8)) } }));
  }

  function addConnection() {
    if (!from || !to || from === to || plan.edges.some((edge) => edge.from === from && edge.to === to)) return;
    setPlan((current) => ({ ...draftWorkflowPlan(current), edges: [...current.edges, { from, to, condition: '' }], status: 'draft', updatedAt: new Date().toISOString() }));
  }

  function autoLayout() { setPositions(layoutWorkflowGraph(plan).positions); }

  function changeZoom(nextZoom: number) {
    const next = Math.max(.5, Math.min(1.6, Math.round(nextZoom * 10) / 10));
    const scroll = graphScrollRef.current;
    if (!scroll || next === zoom) { setZoom(next); return; }
    const centerX = (scroll.scrollLeft + scroll.clientWidth / 2) / zoom;
    const centerY = (scroll.scrollTop + scroll.clientHeight / 2) / zoom;
    setZoom(next);
    window.requestAnimationFrame(() => scroll.scrollTo({ left: Math.max(0, centerX * next - scroll.clientWidth / 2), top: Math.max(0, centerY * next - scroll.clientHeight / 2), behavior: 'smooth' }));
  }

  function fitGraph() {
    const scroll = graphScrollRef.current;
    if (!scroll) return;
    const fitted = Math.max(.5, Math.min(1, Math.min((scroll.clientWidth - 28) / canvasSize.width, (scroll.clientHeight - 28) / canvasSize.height)));
    setZoom(Math.round(fitted * 10) / 10);
    window.requestAnimationFrame(() => scroll.scrollTo({ left: 0, top: 0, behavior: 'smooth' }));
  }

  async function save() {
    setSaving(true); setMessage('');
    try {
      const saved = await onSave(plan) ?? plan;
      setSavedPlan(saved);
      setPlan((current) => current === plan ? saved : current);
      setMessage('Draft saved.');
    }
    catch (caught) { setMessage(caught instanceof Error ? caught.message : 'Workflow could not be saved.'); }
    finally { setSaving(false); }
  }

  async function approve() {
    if (!canApprove) return;
    setApproving(true); setMessage('');
    try { await onApprove(plan); setPlan((current) => ({ ...current, status: 'approved' })); setMessage(assignment ? 'Graph approved for this project assignment.' : 'Reusable workflow graph approved.'); }
    catch (caught) { setMessage(caught instanceof Error ? caught.message : 'Graph could not be approved.'); }
    finally { setApproving(false); }
  }

  return <section className="graph-editor phase3-graph-editor">
    <header>
      <div>
        <BackButton onClick={onBack}>Workflows</BackButton>
        <h1>{plan.name}</h1>
        <p>{assignment
          ? approved ? 'Project setup approved. Prepare a run of the saved workflow.' : 'Review the steps and project permissions before approving this setup.'
          : approved ? 'Workflow approved. Choose a project to use it.' : 'Review the steps and outputs before approval.'}</p>
        {!approved && !canReview && <p>Save your draft so a reviewer can approve {assignment ? 'this project setup' : 'the workflow'} from their review queue.</p>}
      </div>
      <div className="graph-header-actions">
        <a className="dash-button secondary" href={`/api/workflows/${encodeURIComponent(plan.id)}/export`}><UiIcon name="file" />Export</a>
        {!approved && <>
          {!canReview && <button className="dash-button secondary" type="button" disabled={plan !== savedPlan || saving} onClick={() => window.location.reload()}>Check review status</button>}
          <button className={`dash-button ${canReview ? 'secondary' : 'primary'}`} type="button" onClick={() => void save()} disabled={saving || approving}>{saving ? 'Saving…' : 'Save draft'}</button>
          {canReview && <button className="dash-button primary" type="button" disabled={!canApprove || approving || saving} aria-describedby={!canApprove ? 'graph-approval-blockers' : undefined} onClick={() => void approve()}>{approving ? 'Approving…' : assignment ? 'Approve project setup' : 'Approve workflow'}</button>}
        </>}
        {approved && approvedAction}
      </div>
    </header>
    {assignment && <section className="graph-project-permissions" aria-label="Execution permissions">
      <div>
        <h2>Execution permissions</h2>
        <p>{assignment.permissions.allowedWorkspacePaths.join(', ')}</p>
      </div>
      <dl>
        <div><dt>Folder access</dt><dd>{assignment.permissions.sandboxMode === 'workspace' ? 'Read and write' : assignment.permissions.sandboxMode === 'isolated' ? 'Isolated' : 'Read-only'}</dd></div>
        <div><dt>Allowed tools</dt><dd>{assignment.permissions.allowedTools.join(', ') || 'None'}</dd></div>
        <div><dt>Destructive actions</dt><dd>{assignment.permissions.requireApprovalForDestructiveActions ? 'Approval required' : 'No approval required'}</dd></div>
      </dl>
    </section>}
    {message && <p className="route-banner" role="status">{message}</p>}
    {!canApprove && <details id="graph-approval-blockers" className="route-banner error" open><summary>Approval blocked: {validation.errors.length} issues must be resolved</summary><ul>{validation.errors.map((error, index) => <li key={index}>{error}</li>)}</ul><p>Review the items above before approving.</p></details>}
    <WorkflowSettings availableModels={availableModels} plan={plan} onChange={setPlan} resources={workflowResources} detailsRef={workflowSettingsRef} />
    <div className="graph-editor-layout"><div className="graph-main" ref={graphMainRef}><div className="graph-toolbar"><span>{plan.nodes.length} steps · {plan.edges.length} routes</span><div className="graph-toolbar-actions"><div className="segmented-control graph-view-toggle" data-view={view} role="group" aria-label="Workflow view"><button type="button" aria-pressed={view === 'canvas'} className={view === 'canvas' ? 'active' : ''} onClick={() => setView('canvas')}>Canvas</button><button type="button" aria-pressed={view === 'steps'} className={view === 'steps' ? 'active' : ''} onClick={() => setView('steps')}>Step list</button></div>{view === 'canvas' && <button className="dash-button secondary compact" type="button" onClick={autoLayout}>Auto layout</button>}<button className="dash-button secondary" type="button" onClick={addNode}><UiIcon name="plus" />Add step</button></div></div>
      {view === 'canvas' ? <div className="graph-viewport"><div className="graph-zoom-controls" aria-label="Graph zoom controls"><button type="button" aria-label="Zoom out" disabled={zoom <= .5} onClick={() => changeZoom(zoom - .1)}><UiIcon name="zoom-out" /></button><button className="zoom-value" type="button" aria-label="Reset zoom to 100 percent" onClick={() => changeZoom(1)}>{Math.round(zoom * 100)}%</button><button type="button" aria-label="Zoom in" disabled={zoom >= 1.6} onClick={() => changeZoom(zoom + .1)}><UiIcon name="zoom-in" /></button><button type="button" aria-label="Fit graph" onClick={fitGraph}><UiIcon name="fit" /><span>Fit</span></button></div><div className="graph-scroll" ref={graphScrollRef}><div className="graph-zoom-stage" style={{ width: canvasSize.width * zoom, height: canvasSize.height * zoom }}><div className="graph-canvas" style={{ width: canvasSize.width, height: canvasSize.height, transform: `scale(${zoom})` }} onDragOver={(event) => event.preventDefault()} onDrop={dropNode}><svg className="graph-edge-layer" aria-hidden="true"><defs><marker id="workflow-edge-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" /></marker></defs>{plan.edges.map((edge, index) => { const start = positions[edge.from]; const end = positions[edge.to]; const related = edge.from === selectedId || edge.to === selectedId; return start && end ? <path key={`${edge.from}-${edge.to}-${index}`} className={`${end.x <= start.x ? 'graph-edge back-edge' : 'graph-edge'}${related ? ' related' : ''}`} d={graphEdgePath(start, end, index, canvasSize.height)} markerEnd="url(#workflow-edge-arrow)" /> : null; })}</svg>{plan.nodes.map((node) => <button key={node.id} data-step-id={node.id} draggable type="button" aria-label={`${workflowNodeTypeLabel(node.type)} node: ${node.name}`} title={`${workflowNodeTypeLabel(node.type)} · ${node.name}`} aria-pressed={selectedId === node.id} className={node.id === selectedId ? `canvas-node selected type-${node.type}` : `canvas-node type-${node.type}`} style={{ left: positions[node.id]?.x ?? 20, top: positions[node.id]?.y ?? 20 }} onDragStart={(event) => event.dataTransfer.setData('application/workflow-node', node.id)} onClick={() => selectStep(node.id)}><WorkflowNodeVisual node={node} detail={`${node.inputKeys.length} in · ${node.outputKeys.length} out`} /></button>)}</div></div></div></div> : <ol className="readable-step-list">{plan.nodes.map((node, index) => <li key={node.id} data-step-id={node.id} role="button" aria-pressed={selectedId === node.id} tabIndex={0} className={selectedId === node.id ? 'selected' : ''} onClick={() => selectStep(node.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectStep(node.id); } }}><WorkflowNodeSummary node={node} index={index} skills={skills} variant="step" /></li>)}</ol>}
      <section className={connectionsOpen ? 'connections open' : 'connections'}><header className="connections-header"><div><h3>Routes and conditions</h3><p>{selected ? `${selected.name} has ${selectedOutgoingCount} outgoing ${selectedOutgoingCount === 1 ? 'route' : 'routes'}.` : `${plan.edges.length} workflow routes.`}</p></div><button className="dash-button secondary compact" type="button" aria-expanded={connectionsOpen} onClick={() => setConnectionsOpen((current) => !current)}>{connectionsOpen ? 'Close manager' : 'Manage connections'}</button></header>{connectionsOpen && <div className="connections-body"><div className="connection-builder"><label>From<select aria-label="Connection source" value={from} onChange={(event) => setFrom(event.target.value)}>{plan.nodes.map((node) => <option key={node.id} value={node.id}>{node.name}</option>)}</select></label><span className="route-connector" aria-hidden="true"><UiIcon name="arrow-right" /></span><label>To<select aria-label="Connection target" value={to} onChange={(event) => setTo(event.target.value)}>{plan.nodes.map((node) => <option key={node.id} value={node.id}>{node.name}</option>)}</select></label><button className="dash-button primary" type="button" onClick={addConnection}><UiIcon name="plus" />Add route</button></div><div className="connection-groups">{connectionGroups.map(({ node, edges }) => <section className="connection-group" key={node.id}><header><span className={`step-node-icon type-${node.type}`}><WorkflowNodeIcon type={node.type} /></span><div><strong>{node.name}</strong><small>{edges.length} outgoing {edges.length === 1 ? 'route' : 'routes'}</small></div></header><div>{edges.map(({ edge, index }) => { const target = plan.nodes.find((node) => node.id === edge.to); return <article key={`${edge.from}-${edge.to}-${index}`}><button className="route-target" type="button" onClick={() => selectStep(edge.to, true)}><span aria-hidden="true"><UiIcon name="arrow-right" /></span><span><small>Goes to</small><strong>{target?.name ?? edge.to}</strong></span></button><label>Runs when<input aria-label={`Condition from ${node.name} to ${target?.name ?? edge.to}`} value={edge.condition ?? ''} placeholder="Always" onChange={(event) => setPlan((current) => ({ ...draftWorkflowPlan(current), edges: current.edges.map((candidate, candidateIndex): WorkflowEdge => candidateIndex === index ? { ...candidate, condition: event.target.value } : candidate), status: 'draft' }))} /></label><button className="dash-icon-button destructive-icon-button" type="button" aria-label={`Remove route to ${target?.name ?? edge.to}`} onClick={() => setPlan((current) => ({ ...draftWorkflowPlan(current), edges: current.edges.filter((_, candidateIndex) => candidateIndex !== index), status: 'draft' }))}><UiIcon name="remove" /></button></article>; })}</div></section>)}</div></div>}</section>
    </div><aside className="graph-rail" aria-label="Step editor">
      <div ref={graphRailRef} className="graph-rail-content">
        <GraphValidationSummary issues={validationIssues} warnings={validation.warnings} assignment={assignment} onReviewNode={(id) => selectStep(id, true)} />
        <div ref={inspectorRef} className="step-inspector-region" tabIndex={-1} role="region" aria-labelledby={selected ? "selected-step-heading" : undefined} aria-label={selected ? undefined : "Step details"}>
          {selected ? <NodeInspector key={selected.id} availableModels={availableModels} workflowModel={plan.modelSettings?.model} node={selected} skills={skills} assignment={assignment} onUpdate={updateNode} onRemove={removeNode} onOpenSkill={onOpenSkill} onCreateSkill={onCreateSkill} onAddSkill={onAddSkill} onClose={closeStepSettings} onWorkflowSettings={openWorkflowSettings} /> :
            <p className="step-inspector-empty">{plan.nodes.length ? 'Select a step in the list or canvas to edit it.' : 'Add a step to start editing its instructions.'}</p>}
        </div>
      </div>
    </aside></div>
  </section>;
}
