import path from 'node:path';
import { NextResponse } from 'next/server';
import { createProject, validateProject, type Project } from '@/src/domain/workspace';
import { inspectProjectFolder, projectFolderErrorStatus } from '@/src/storage/project-folders';
import { createWorkspaceStores } from '@/src/storage/workspace-stores';

export const dynamic = 'force-dynamic';

const dataDirectory = process.env.WORKFLOW_STUDIO_DATA_DIR ?? path.join(process.cwd(), 'data');
const store = createWorkspaceStores(dataDirectory).projects;

function sameRoot(left: string, right: string): boolean {
  const normalize = (value: string) => {
    const normalized = path.resolve(value);
    return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
  };
  return normalize(left) === normalize(right);
}

export async function GET() {
  return NextResponse.json({ projects: await store.readAll() });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { name?: unknown; rootPath?: unknown };
    if (typeof body.name !== 'string' || !body.name.trim() || typeof body.rootPath !== 'string') {
      return NextResponse.json({ errors: ['Project name and root path are required.'] }, { status: 400 });
    }
    const inspection = await inspectProjectFolder(body.rootPath);
    const existing = (await store.readAll()).find((project) => sameRoot(project.rootPath, inspection.rootPath));
    if (existing) return NextResponse.json({ project: existing, inspection, created: false });
    const project: Project = createProject({ name: body.name, rootPath: inspection.rootPath, workspaceKind: inspection.workspaceKind });
    const errors = validateProject(project);
    if (errors.length) return NextResponse.json({ errors }, { status: 400 });
    await store.upsert(project);
    return NextResponse.json({ project, inspection, created: true }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Project confirmation failed.' }, { status: projectFolderErrorStatus(error) });
  }
}
