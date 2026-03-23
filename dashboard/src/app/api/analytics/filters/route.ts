import { NextResponse } from 'next/server';
import { getShopStats, getErrorTypeStats } from '@/lib/db';

export async function GET() {
  const shops = getShopStats().map(s => s.shop_name);
  const errorTypes = getErrorTypeStats().map(s => s.type);
  return NextResponse.json({ shops, errorTypes });
}
