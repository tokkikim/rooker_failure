import { NextResponse } from 'next/server';
import { deleteIntervention } from '@/lib/db';

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  deleteIntervention(Number(params.id));
  return NextResponse.json({ ok: true });
}
