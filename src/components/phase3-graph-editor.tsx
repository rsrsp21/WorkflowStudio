'use client';

import { type DragEvent, useMemo, useState } from 'react';
import { validateWorkflowGraph, type NodeType, type WorkflowEdge, type WorkflowNode, type WorkflowPlan } from '@/src/domain/models';
import type { ProjectWorkflow, Skill } from '@/src/domain/workspace';
import BackButton from './back-button';
import UiIcon from './ui-icon';

const NODE_WIDTH = 184;
const NODE_HEIGHT = 86;
const NODE_TYPES: NodeType[] = ['agent', 'codex', 'tool', 'validation', 'approval', 'loop', 'success', 'failure'];

function values(value: string) {
  return value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean);
}

function NodeContractEditor({ node, onUpdate }: { node: WorkflowNode; onUpdate: (patch: Partial<WorkflowNode>) => void }) {
  const schemas = Object.entries(node.outputSchemas ?? {}).map(([key, type]) => `${key}=${type}`).join('\n');
  return <section><h3>Output contract</h3><label htmlFor="graph-node-schemas">Output types</label><textarea id="graph-node-schemas" rows={3} value={schemas} placeholder="report=object" onChange={(event) => onUpdate({ outputSchemas: Object.fromEntries(event.target.value.split('\n').map((line) => line.split('=')).filter(([key, type]) => key?.trim() && ['string', 'number', 'boolean', 'object', 'array', 'null'].includes(type?.trim())).map(([key, type]) => [key.trim(), type.trim()])) as WorkflowNode['outputSchemas'] })} /><p className="field-help">One declared output per line: key=string, number, boolean, object, array, or null.</p><label htmlFor="graph-node-artifacts">Required artifact labels</label><textarea id="graph-node-artifacts" rows={3} value={(node.requiredArtifacts ?? []).join('\n')} placeholder="Validated report" onChange={(event) => onUpdate({ requiredArtifacts: values(event.target.value) })} /></section>;
}

function HarnessContractEditor({ plan, onChange }: { plan: WorkflowPlan; onChange: (plan: WorkflowPlan) => void }) {
  const update = (patch: Partial<WorkflowPlan>) => onChange({ ...plan, ...patch, status: 'draft' });
  const updateHarness = (patch: Partial<WorkflowPlan['harness']>) => update({ harness: { ...plan.harness, ...patch } });
  return <section><h3>Harness contracts</h3><label htmlFor="graph-concurrency">Concurrency</label><input id="graph-concurrency" type="number" min="1" max="10" value={plan.harness.maxConcurrentNodes} onChange={(event) => updateHarness({ maxConcurrentNodes: Number(event.target.value) })} /><label htmlFor="graph-tools">Allowed tools</label><textarea id="graph-tools" rows={3} value={plan.harness.allowedTools.join('\n')} placeholder="One tool per line" onChange={(event) => updateHarness({ allowedTools: values(event.target.value) })} /><label className="approval-check"><input type="checkbox" checked={plan.harness.requireApprovalForDestructiveActions} onChange={(event) => updateHarness({ requireApprovalForDestructiveActions: event.target.checked })} />Require destructive-action approval</label><label htmlFor="graph-completion-criteria">Completion criteria</label><textarea id="graph-completion-criteria" rows={3} value={plan.completionCriteria.join('\n')} onChange={(event) => update({ completionCriteria: values(event.target.value) })} /><label htmlFor="graph-required-outputs">Required completion outputs</label><textarea id="graph-required-outputs" rows={2} value={(plan.completionContract?.requiredOutputKeys ?? []).join('\n')} onChange={(event) => update({ completionContract: { requiredOutputKeys: values(event.target.value), requiredArtifacts: plan.completionContract?.requiredArtifacts ?? [] } })} /><label htmlFor="graph-required-artifacts">Required completion artifacts</label><textarea id="graph-required-artifacts" rows={2} value={(plan.completionContract?.requiredArtifacts ?? []).join('\n')} onChange={(event) => update({ completionContract: { requiredOutputKeys: plan.completionContract?.requiredOutputKeys ?? [], requiredArtifacts: values(event.target.value) } })} /></section>;
}

function NodeInspector({ node, skills, assignment, onUpdate, onRemove, onOpenSkill, onCreateSkill, onAddSkill }: {
  node: WorkflowNode;
  skills: Skill[];
  assignment?: ProjectWorkflow;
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
  return <section><h3>Selected node</h3><code>{node.id}</code><label htmlFor="graph-node-name">Name</label><input id="graph-node-name" value={node.name} onChange={(event) => onUpdate({ name: event.target.value })} /><label htmlFor="graph-node-type">Type</label><select id="graph-node-type" value={node.type} onChange={(event) => onUpdate({ type: event.target.value as NodeType })}>{NODE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}</select><label htmlFor="graph-node-prompt">Instructions</label><textarea id="graph-node-prompt" rows={5} value={node.prompt} onChange={(event) => onUpdate({ prompt: event.target.value })} /><label htmlFor="graph-node-inputs">Inputs</label><input id="graph-node-inputs" value={node.inputKeys.join(', ')} onChange={(event) => onUpdate({ inputKeys: values(event.target.value) })} /><label htmlFor="graph-node-outputs">Outputs</label><input id="graph-node-outputs" value={node.outputKeys.join(', ')} onChange={(event) => onUpdate({ outputKeys: values(event.target.value) })} /><div className="two-fields"><div><label htmlFor="graph-node-retry">Retries</label><input id="graph-node-retry" type="number" min="0" value={node.retryLimit} onChange={(event) => onUpdate({ retryLimit: Number(event.target.value) })} /></div><label className="approval-check"><input type="checkbox" checked={node.requiresApproval} onChange={(event) => onUpdate({ requiresApproval: event.target.checked })} />Human approval</label></div><div className="node-skills"><label>Assignment skills</label>{skillActionError && <p className="dash-field-error">{skillActionError}</p>}{availableSkills.map((skill) => <label className="skill-check" key={skill.id}><input type="checkbox" checked={node.skillIds.includes(skill.id)} onChange={(event) => onUpdate({ skillIds: event.target.checked ? [...node.skillIds, skill.id] : node.skillIds.filter((id) => id !== skill.id) })} /><span><strong>{skill.name}</strong><small>Version {skill.version} · available</small></span></label>)}{node.skillIds.filter((id) => !availableSkills.some((skill) => skill.id === id)).map((id) => { const skill = skills.find((candidate) => candidate.id === id); const canAdd = Boolean(assignment && skill?.status === 'published'); return <div className="unavailable-skill" key={id}><strong>{skill?.name ?? 'Missing skill'}</strong><span>{!skill ? 'The skill record is missing.' : skill.status === 'draft' ? 'This generated skill needs review and publishing before it can be assigned.' : skill.status === 'archived' ? 'This skill is archived and cannot be assigned.' : 'This published version is not selected for this project assignment.'}</span><div><button type="button" onClick={() => onUpdate({ skillIds: node.skillIds.filter((skillId) => skillId !== id) })}>Remove from node</button>{skill ? <button type="button" onClick={() => onOpenSkill(id)}>{skill.status === 'draft' ? 'Review and publish' : 'Review skill'}</button> : <button type="button" onClick={() => onCreateSkill(id)}>Create skill</button>}{canAdd && <button type="button" onClick={() => void addSkill(id)}>Add to assignment</button>}</div></div>; })}</div><button className="danger-text" type="button" onClick={onRemove}>Remove node</button></section>;
}

export default function Phase3GraphEditor({ workflow, skills, assignment, onBack, onSave, onApprove, onOpenSkill, onCreateSkill, onAddSkill }: {
  workflow: WorkflowPlan;
  skills: Skill[];
  assignment?: ProjectWorkflow;
  onBack: () => void;
  onSave: (workflow: WorkflowPlan) => Promise<WorkflowPlan | void>;
  onApprove: (workflow: WorkflowPlan) => Promise<void>;
  onOpenSkill: (id: string) => void;
  onCreateSkill: (name: string) => void;
  onAddSkill: (id: string) => Promise<void>;
}) {
  const [plan, setPlan] = useState(workflow);
  const [selectedId, setSelectedId] = useState(workflow.nodes[0]?.id ?? '');
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>(() => Object.fromEntries(workflow.nodes.map((node, index) => [node.id, { x: 28 + (index % 3) * 224, y: 34 + Math.floor(index / 3) * 126 }])));
  const [from, setFrom] = useState(workflow.nodes[0]?.id ?? '');
  const [to, setTo] = useState(workflow.nodes[1]?.id ?? workflow.nodes[0]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [message, setMessage] = useState('');
  const [view, setView] = useState<'canvas' | 'steps'>('canvas');
  const selected = plan.nodes.find((node) => node.id === selectedId);
  const validation = useMemo(() => validateWorkflowGraph(plan, skills, assignment), [assignment, plan, skills]);
  const canApprove = validation.errors.length === 0;

  function updateNode(patch: Partial<WorkflowNode>) {
    setPlan((current) => ({ ...current, nodes: current.nodes.map((node) => node.id === selectedId ? { ...node, ...patch } : node), status: 'draft', updatedAt: new Date().toISOString() }));
  }

  function addNode() {
    const id = `node_${crypto.randomUUID().slice(0, 8)}`;
    const node: WorkflowNode = { id, name: 'New workflow step', type: 'agent', prompt: '', skillIds: [], inputKeys: [], outputKeys: [], retryLimit: plan.harness.maxRetries, requiresApproval: false };
    setPlan((current) => ({ ...current, nodes: [...current.nodes, node], status: 'draft', updatedAt: new Date().toISOString() }));
    setPositions((current) => ({ ...current, [id]: { x: 36, y: 48 + plan.nodes.length * 28 } })); setSelectedId(id); setFrom(id);
  }

  function removeNode() {
    if (!selected) return;
    const remaining = plan.nodes.filter((node) => node.id !== selected.id);
    setPlan((current) => ({ ...current, nodes: remaining, edges: current.edges.filter((edge) => edge.from !== selected.id && edge.to !== selected.id), status: 'draft', updatedAt: new Date().toISOString() }));
    setSelectedId(remaining[0]?.id ?? '');
  }

  function dropNode(event: DragEvent<HTMLDivElement>) {
    event.preventDefault(); const id = event.dataTransfer.getData('application/workflow-node'); if (!id) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPositions((current) => ({ ...current, [id]: { x: Math.max(8, Math.min(event.clientX - rect.left - NODE_WIDTH / 2, rect.width - NODE_WIDTH - 8)), y: Math.max(8, Math.min(event.clientY - rect.top - NODE_HEIGHT / 2, rect.height - NODE_HEIGHT - 8)) } }));
  }

  function addConnection() {
    if (!from || !to || from === to || plan.edges.some((edge) => edge.from === from && edge.to === to)) return;
    setPlan((current) => ({ ...current, edges: [...current.edges, { from, to, condition: '' }], status: 'draft', updatedAt: new Date().toISOString() }));
  }

  async function save() {
    setSaving(true); setMessage('');
    try { await onSave(plan); setMessage('Draft saved.'); }
    catch (caught) { setMessage(caught instanceof Error ? caught.message : 'Workflow could not be saved.'); }
    finally { setSaving(false); }
  }

  async function approve() {
    if (!canApprove) return;
    setApproving(true); setMessage('');
    try { const saved = plan.status === 'approved' ? plan : await onSave(plan); await onApprove(saved ?? plan); setPlan((current) => ({ ...current, status: 'approved' })); setMessage(assignment ? 'Graph approved for this project assignment.' : 'Reusable workflow graph approved.'); }
    catch (caught) { setMessage(caught instanceof Error ? caught.message : 'Graph could not be approved.'); }
    finally { setApproving(false); }
  }

  return <section className="graph-editor phase3-graph-editor">
    <header><div><BackButton onClick={onBack}>Workflow library</BackButton><h2>{plan.name}</h2><p>{assignment ? `Assignment ${assignment.id} · pinned workflow v${assignment.workflowVersion}` : 'Reusable graph editing. Approve the definition before assigning it to a project.'}</p></div><div className="graph-header-actions"><span className={validation.errors.length ? 'review-state blocked' : 'review-state clear'}>{validation.errors.length ? `${validation.errors.length} issues` : 'Graph valid'}</span><button className="dash-button secondary" type="button" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save draft'}</button><button className="dash-button primary" type="button" disabled={!canApprove || approving} title={validation.errors[0]} onClick={() => void approve()}>{approving ? 'Approving…' : assignment?.status === 'ready' || (!assignment && plan.status === 'approved') ? 'Approved' : 'Approve graph'}</button></div></header>
    {message && <p className="route-banner">{message}</p>}
    <div className="graph-editor-layout"><div className="graph-main"><div className="graph-toolbar"><span>{plan.nodes.length} nodes · {plan.edges.length} connections</span><div className="segmented-control"><button type="button" className={view === 'canvas' ? 'active' : ''} onClick={() => setView('canvas')}>Canvas</button><button type="button" className={view === 'steps' ? 'active' : ''} onClick={() => setView('steps')}>Step list</button></div><button className="dash-button secondary" type="button" onClick={addNode}><UiIcon name="plus" />Add node</button></div>
      {view === 'canvas' ? <div className="graph-scroll"><div className="graph-canvas" onDragOver={(event) => event.preventDefault()} onDrop={dropNode}><svg aria-hidden="true">{plan.edges.map((edge, index) => { const start = positions[edge.from]; const end = positions[edge.to]; return start && end ? <g key={`${edge.from}-${edge.to}-${index}`}><line x1={start.x + NODE_WIDTH} y1={start.y + NODE_HEIGHT / 2} x2={end.x} y2={end.y + NODE_HEIGHT / 2} /><circle cx={end.x} cy={end.y + NODE_HEIGHT / 2} r="4" /></g> : null; })}</svg>{plan.nodes.map((node) => <button key={node.id} draggable type="button" className={node.id === selectedId ? `canvas-node selected type-${node.type}` : `canvas-node type-${node.type}`} style={{ left: positions[node.id]?.x ?? 20, top: positions[node.id]?.y ?? 20 }} onDragStart={(event) => event.dataTransfer.setData('application/workflow-node', node.id)} onClick={() => setSelectedId(node.id)}><span>{node.type}</span><strong>{node.name}</strong><small>{node.inputKeys.length} in · {node.outputKeys.length} out</small></button>)}</div></div> : <ol className="readable-step-list">{plan.nodes.map((node, index) => <li key={node.id} role="button" tabIndex={0} className={selectedId === node.id ? 'selected' : ''} onClick={() => setSelectedId(node.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedId(node.id); } }}><span>{String(index + 1).padStart(2, '0')}</span><div><strong>{node.name}</strong><small>{node.type} · {node.id}</small><p>{node.prompt || 'Instructions missing.'}</p><dl><div><dt>Inputs</dt><dd>{node.inputKeys.join(', ') || 'None'}</dd></div><div><dt>Outputs</dt><dd>{node.outputKeys.join(', ') || 'None'}</dd></div></dl></div></li>)}</ol>}
      <div className="connections"><div className="connection-builder"><select aria-label="Connection source" value={from} onChange={(event) => setFrom(event.target.value)}>{plan.nodes.map((node) => <option key={node.id} value={node.id}>{node.name}</option>)}</select><span>to</span><select aria-label="Connection target" value={to} onChange={(event) => setTo(event.target.value)}>{plan.nodes.map((node) => <option key={node.id} value={node.id}>{node.name}</option>)}</select><button className="dash-button secondary" type="button" onClick={addConnection}>Add connection</button></div><div className="connection-list">{plan.edges.map((edge, index) => <div key={`${edge.from}-${edge.to}-${index}`}><span>{plan.nodes.find((node) => node.id === edge.from)?.name ?? edge.from}</span><b>→</b><span>{plan.nodes.find((node) => node.id === edge.to)?.name ?? edge.to}</span><input aria-label="Connection condition" value={edge.condition ?? ''} placeholder="Condition" onChange={(event) => setPlan((current) => ({ ...current, edges: current.edges.map((candidate, candidateIndex): WorkflowEdge => candidateIndex === index ? { ...candidate, condition: event.target.value } : candidate), status: 'draft' }))} /><button className="dash-icon-button destructive-icon-button" type="button" aria-label="Remove connection" onClick={() => setPlan((current) => ({ ...current, edges: current.edges.filter((_, candidateIndex) => candidateIndex !== index), status: 'draft' }))}><UiIcon name="remove" /></button></div>)}</div></div>
    </div><aside className="graph-rail"><section className={validation.errors.length ? 'validation-summary error' : 'validation-summary clear'}><h3>{validation.errors.length ? 'Approval blocked' : 'Validation passed'}</h3>{validation.errors.map((error) => <p key={error}>{error}</p>)}{validation.warnings.map((warning) => <p className="warning" key={warning}>{warning}</p>)}</section>
      <section><h3>Harness</h3><label htmlFor="graph-sandbox">Sandbox</label><select id="graph-sandbox" value={plan.harness.sandboxMode} onChange={(event) => setPlan((current) => ({ ...current, harness: { ...current.harness, sandboxMode: event.target.value as WorkflowPlan['harness']['sandboxMode'] }, status: 'draft' }))}><option value="read-only">Read-only</option><option value="workspace">Workspace write</option><option value="isolated">Isolated</option></select><div className="two-fields"><div><label htmlFor="graph-retries">Retries</label><input id="graph-retries" type="number" min="0" value={plan.harness.maxRetries} onChange={(event) => setPlan((current) => ({ ...current, harness: { ...current.harness, maxRetries: Number(event.target.value) }, status: 'draft' }))} /></div><div><label htmlFor="graph-loops">Loop limit</label><input id="graph-loops" type="number" min="1" value={plan.harness.maxLoopIterations} onChange={(event) => setPlan((current) => ({ ...current, harness: { ...current.harness, maxLoopIterations: Number(event.target.value) }, status: 'draft' }))} /></div></div></section>
      <HarnessContractEditor plan={plan} onChange={setPlan} />
      {selected && <><NodeContractEditor node={selected} onUpdate={updateNode} /><NodeInspector node={selected} skills={skills} assignment={assignment} onUpdate={updateNode} onRemove={removeNode} onOpenSkill={onOpenSkill} onCreateSkill={onCreateSkill} onAddSkill={onAddSkill} /></>}
    </aside></div>
  </section>;
}
