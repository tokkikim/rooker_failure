import { NextResponse } from 'next/server';
import { readHistory } from '@/lib/history';

export type { HistoryEntry } from '@/lib/history';

export async function GET() {
  return NextResponse.json(readHistory());
}
