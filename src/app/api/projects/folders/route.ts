import { NextRequest, NextResponse } from 'next/server';
import { createEmptyProjectFolder, listProjectFolders, projectFolderErrorStatus } from '@/src/storage/project-folders';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const rootPath = request.nextUrl.searchParams.get('path');
    if (!rootPath) return NextResponse.json({ error: 'An absolute folder path is required.' }, { status: 400 });
    return NextResponse.json({ listing: await listProjectFolders(rootPath) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Folder listing failed.' }, { status: projectFolderErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { parentPath?: unknown; folderName?: unknown };
    if (typeof body.parentPath !== 'string' || typeof body.folderName !== 'string') {
      return NextResponse.json({ error: 'Parent path and folder name are required.' }, { status: 400 });
    }
    return NextResponse.json({ inspection: await createEmptyProjectFolder(body.parentPath, body.folderName) }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Folder creation failed.' }, { status: projectFolderErrorStatus(error) });
  }
}
