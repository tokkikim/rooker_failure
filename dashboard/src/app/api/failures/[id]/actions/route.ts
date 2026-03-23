import { NextRequest, NextResponse } from 'next/server';
import { getActionLogs, addActionLog, getFailureById } from '@/lib/db';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const id = parseInt(params.id);
  if (isNaN(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const logs = getActionLogs(id);
  return NextResponse.json(logs);
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const id = parseInt(params.id);
  if (isNaN(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const failure = getFailureById(id);
  if (!failure) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = await req.json() as { comment: string; actor?: string };
  if (!body.comment?.trim()) {
    return NextResponse.json({ error: 'comment is required' }, { status: 400 });
  }

  addActionLog(id, 'comment', body.actor || '익명', '', body.comment.trim());
  return NextResponse.json({ ok: true });
}
