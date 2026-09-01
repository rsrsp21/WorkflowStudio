import path from 'node:path';
import { NextResponse } from 'next/server';
import { inspectProjectFolder, projectFolderErrorStatus } from '@/src/storage/project-folders';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const rootPath = process.env.WORKFLOW_STUDIO_DEFAULT_PROJECT_ROOT ?? process.cwd();
    return NextResponse.json({ projectName: path.basename(rootPath), inspection: await inspectProjectFolder(rootPath) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Default project folder inspection failed.' }, { status: projectFolderErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { rootPath?: unknown };
    if (typeof body.rootPath !== 'string') return NextResponse.json({ error: 'Project folder path is required.' }, { status: 400 });
    return NextResponse.json({ inspection: await inspectProjectFolder(body.rootPath) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Project folder inspection failed.' }, { status: projectFolderErrorStatus(error) });
  }
}
