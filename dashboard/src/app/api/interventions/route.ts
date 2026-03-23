import { NextResponse } from 'next/server';
import { getInterventions, addIntervention } from '@/lib/db';

export async function GET() {
  return NextResponse.json(getInterventions());
}

export async function POST(req: Request) {
  const { date, title, scope = 'global', scope_value = '' } = await req.json();
  if (!date || !title) {
    return NextResponse.json({ error: 'date and title required' }, { status: 400 });
  }
  addIntervention(date, title, scope, scope_value);
  return NextResponse.json({ ok: true });
}
