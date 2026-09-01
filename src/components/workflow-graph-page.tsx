'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { WorkflowPlan } from '@/src/domain/models';
import type { ProjectWorkflow, Skill } from '@/src/domain/workspace';
import Phase3GraphEditor from './phase3-graph-editor';
import StudioPageShell from './studio-page-shell';

export default function WorkflowGraphPage({ workflowId, assignmentId }: { workflowId: string; assignmentId?: string }) {
  const router = useRouter();
  const [workflow, setWorkflow] = useState<WorkflowPlan | null>(null);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [assignment, setAssignment] = useState<ProjectWorkflow | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [compiling, setCompiling] = useState(false);
  const [compileError, setCompileError] = useState('');

  useEffect(() => {
    const assignmentRequest = assignmentId ? fetch(`/api/assignments?id=${encodeURIComponent(assignmentId)}`) : Promise.resolve(null);
    void Promise.all([fetch('/api/workflows'), fetch('/api/skills'), assignmentRequest])
      .then(async ([workflowResponse, skillResponse, assignmentResponse]) => {
        const [workflowData, skillData, assignmentData] = await Promise.all([workflowResponse.json(), skillResponse.json(), assignmentResponse?.json()]);
        const selected = (workflowData.workflows as WorkflowPlan[] | undefined)?.find((candidate) => candidate.id === workflowId);
        if (!selected) throw new Error('Workflow was not found.');
        const selectedAssignment = (assignmentData?.assignments as ProjectWorkflow[] | undefined)?.[0];
        if (assignmentId && (!selectedAssignment || selectedAssignment.workflowId !== workflowId)) throw new Error('Workflow assignment was not found.');
        setWorkflow(selectedAssignment?.graphOverride ?? selected);
        setSkills(skillData.skills ?? []);
        setAssignment(selectedAssignment);
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Workflow could not be loaded.'))
      .finally(() => setLoading(false));
  }, [assignmentId, workflowId]);

  async function save(plan: WorkflowPlan) {
    if (assignment) {
      const response = await fetch('/api/assignments', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: assignment.id, graphOverride: plan, status: 'draft' }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.errors?.[0] || 'Assignment graph could not be saved.');
      setAssignment(result.assignment);
      setWorkflow(result.assignment.graphOverride);
      setCompileError('');
      return result.assignment.graphOverride as WorkflowPlan;
    }
    const response = await fetch('/api/workflows', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(plan) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.errors?.[0] || 'Workflow could not be saved.');
    setWorkflow(result.workflow);
    const skillResponse = await fetch('/api/skills');
    const skillData = await skillResponse.json();
    setSkills(skillData.skills ?? []);
    return result.workflow as WorkflowPlan;
  }

  async function approve() {
    if (!assignment) throw new Error('Create a project assignment before approval.');
    const response = await fetch('/api/assignments', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: assignment.id, status: 'ready' }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.errors?.[0] || 'Assignment could not be approved.');
    setAssignment(result.assignment);
  }

  async function addSkillToAssignment(skillId: string) {
    if (!assignment) throw new Error('Create a project assignment before selecting assignment skills.');
    const selectedSkillIds = [...assignment.selectedSkills.map((reference) => reference.skillId), skillId].filter((id, index, all) => all.indexOf(id) === index);
    const response = await fetch('/api/assignments', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: assignment.id, selectedSkillIds, status: 'draft' }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.errors?.[0] || 'Skill could not be added to the assignment.');
    setAssignment(result.assignment);
  }

  async function compileRun() {
    if (!assignment) return;
    setCompiling(true);
    setCompileError('');
    try {
      const response = await fetch('/api/runs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ assignmentId: assignment.id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.errors?.join(' ') || result.error || 'Run could not be compiled.');
      router.push(`/runs/${encodeURIComponent(result.run.id)}`);
    } catch (caught) {
      setCompileError(caught instanceof Error ? caught.message : 'Run could not be compiled.');
      setCompiling(false);
    }
  }

  const graphReturnTo = `/workflows/${workflowId}/graph${assignmentId ? `?assignmentId=${assignmentId}` : ''}`;
  if (loading) return <StudioPageShell><div className="route-state"><strong>Loading graph…</strong><p>Preparing the workflow editor.</p></div></StudioPageShell>;
  if (error || !workflow) return <StudioPageShell><div className="route-state error"><strong>Graph unavailable</strong><p>{error}</p><button className="dash-button secondary" type="button" onClick={() => router.push('/studio')}>Return to studio</button></div></StudioPageShell>;

  return <StudioPageShell>
    {assignment?.status === 'ready' && <section className="compile-bar"><div><span>Approved assignment</span><strong>Compile the last saved and approved graph into a durable run.</strong><p>Unsaved editor changes are not included. Saving changes returns the assignment to review.</p></div><button className="dash-button primary" type="button" disabled={compiling} onClick={() => void compileRun()}>{compiling ? 'Compiling…' : 'Compile run'}</button></section>}
    {compileError && <p className="route-banner error">{compileError}</p>}
    <Phase3GraphEditor key={`${workflow.updatedAt}-${assignment?.updatedAt ?? 'definition'}`} workflow={workflow} skills={skills} assignment={assignment} onBack={() => router.push('/studio')} onSave={save} onApprove={approve} onOpenSkill={(id) => router.push(`/skills/${encodeURIComponent(id)}/edit?returnTo=${encodeURIComponent(graphReturnTo)}`)} onCreateSkill={(name) => router.push(`/skills/new?name=${encodeURIComponent(name)}&returnTo=${encodeURIComponent(graphReturnTo)}`)} onAddSkill={addSkillToAssignment} />
  </StudioPageShell>;
}
