import { NextRequest, NextResponse } from 'next/server';
import { getFailureCountByPeriod } from '@/lib/db';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const start1 = p.get('start1') || '';
  const end1   = p.get('end1')   || '';
  const start2 = p.get('start2') || '';
  const end2   = p.get('end2')   || '';
  const groupBy = (p.get('groupBy') || 'shop_name') as 'shop_name' | 'booth_name' | 'error_type';

  if (!start1 || !end1 || !start2 || !end2) {
    return NextResponse.json({ error: 'start1, end1, start2, end2 are required' }, { status: 400 });
  }

  const period1 = getFailureCountByPeriod(start1, end1, groupBy);
  const period2 = getFailureCountByPeriod(start2, end2, groupBy);

  // 두 기간의 모든 dimension 합집합
  const allDimensions = Array.from(new Set([
    ...period1.map(r => r.dimension),
    ...period2.map(r => r.dimension),
  ]));

  const p1Map = Object.fromEntries(period1.map(r => [r.dimension, r.count]));
  const p2Map = Object.fromEntries(period2.map(r => [r.dimension, r.count]));

  const comparison = allDimensions.map(dim => {
    const c1 = p1Map[dim] || 0;
    const c2 = p2Map[dim] || 0;
    const changePct = c1 === 0 ? (c2 > 0 ? 100 : 0) : Math.round(((c2 - c1) / c1) * 100);
    return { dimension: dim, period1_count: c1, period2_count: c2, change_pct: changePct };
  }).sort((a, b) => b.period1_count - a.period1_count);

  return NextResponse.json({ comparison, period1, period2 });
}
