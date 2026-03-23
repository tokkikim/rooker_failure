import { NextRequest, NextResponse } from 'next/server';
import { getRecentActions } from '@/lib/db';

export async function GET(req: NextRequest) {
  const limit = parseInt(req.nextUrl.searchParams.get('limit') || '15');
  const actions = getRecentActions(Math.min(limit, 50));
  return NextResponse.json(actions);
}
