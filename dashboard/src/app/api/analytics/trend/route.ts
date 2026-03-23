import { NextRequest, NextResponse } from 'next/server';
import { getDailyTrendFiltered } from '@/lib/db';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const scope      = p.get('scope')      ?? 'global';
  const scopeValue = p.get('scopeValue') ?? '';
  const days       = Math.min(365, Math.max(7, parseInt(p.get('days') ?? '90') || 90));

  return NextResponse.json(getDailyTrendFiltered(scope, scopeValue, days));
}
