import { NextRequest, NextResponse } from 'next/server';
import {
  getFailureById,
  updateFailureStatus,
  updateFailureNotes,
  updateFailureAssignee,
  addActionLog,
} from '@/lib/db';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const id = parseInt(params.id);
  if (isNaN(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const failure = getFailureById(id);
  if (!failure) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  return NextResponse.json(failure);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const id = parseInt(params.id);
  if (isNaN(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const current = getFailureById(id);
  if (!current) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = await req.json() as {
    status?: string;
    notes?: string;
    assigned_to?: string;
    actor?: string;
  };

  const actor = body.actor || '익명';
  const VALID_STATUSES = ['신규', '확인중', '조치완료', '종료'];

  if (body.status !== undefined) {
    if (!VALID_STATUSES.includes(body.status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }
    const old = current.status || '신규';
    if (old !== body.status) {
      updateFailureStatus(id, body.status);
      addActionLog(id, 'status_change', actor, old, body.status);
    }
  }

  if (body.notes !== undefined) {
    updateFailureNotes(id, body.notes);
    addActionLog(id, 'note_added', actor, current.notes || '', body.notes);
  }

  if (body.assigned_to !== undefined) {
    const old = current.assigned_to || '';
    if (old !== body.assigned_to) {
      updateFailureAssignee(id, body.assigned_to);
      addActionLog(id, 'assigned', actor, old, body.assigned_to);
    }
  }

  const updated = getFailureById(id);
  return NextResponse.json({ ok: true, failure: updated });
}
