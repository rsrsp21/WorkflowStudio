import path from 'node:path';
import type { Project, ProjectWorkflow, Skill, Workflow } from '@/src/domain/workspace';
import { JsonStore } from './json-store';

export interface WorkspaceStores {
  projects: JsonStore<Project>;
  workflows: JsonStore<Workflow>;
  projectWorkflows: JsonStore<ProjectWorkflow>;
  skills: JsonStore<Skill>;
}

export function createWorkspaceStores(dataDirectory: string): WorkspaceStores {
  return {
    projects: new JsonStore<Project>(path.join(dataDirectory, 'projects.json')),
    workflows: new JsonStore<Workflow>(path.join(dataDirectory, 'workflow-definitions.json')),
    projectWorkflows: new JsonStore<ProjectWorkflow>(path.join(dataDirectory, 'project-workflows.json')),
    skills: new JsonStore<Skill>(path.join(dataDirectory, 'skills.json'))
  };
}
