import { NextResponse } from 'next/server';

export function GET() {
  return NextResponse.json({ status: 'ok', service: 'workflow-studio', schemaVersion: 1 });
}
