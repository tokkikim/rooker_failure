'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import { DailyTrend } from '@/lib/db';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface Props {
  data: DailyTrend[];
  activeDate?: string;
}

export default function DailyTrendChart({ data, activeDate }: Props) {
  const router = useRouter();

  if (data.length === 0) {
    return (
      <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl flex items-center justify-center h-48">
        <p className="text-slate-600 text-sm font-bold">날짜 확인된 데이터 없음 — 재스크래핑 필요</p>
      </div>
    );
  }

  const formatted = data.map(d => ({ ...d, label: d.date.slice(5) })); // MM-DD

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function handleBarClick(payload: any) {
    const entry = payload?.activePayload?.[0] as { payload?: DailyTrend } | undefined;
    if (!entry?.payload) return;
    const clickedDate = entry.payload.date;
    if (activeDate === clickedDate) {
      router.push('/analytics');
    } else {
      router.push(`/analytics?date=${encodeURIComponent(clickedDate)}`);
    }
  }

  function navigateDate(direction: 'prev' | 'next') {
    if (!activeDate) return;
    const idx = data.findIndex(d => d.date === activeDate);
    if (direction === 'prev' && idx > 0) {
      router.push(`/analytics?date=${encodeURIComponent(data[idx - 1].date)}`);
    } else if (direction === 'next' && idx < data.length - 1) {
      router.push(`/analytics?date=${encodeURIComponent(data[idx + 1].date)}`);
    }
  }

  const activeDateIdx = activeDate ? data.findIndex(d => d.date === activeDate) : -1;
  const canGoPrev = activeDateIdx > 0;
  const canGoNext = activeDateIdx >= 0 && activeDateIdx < data.length - 1;

  return (
    <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl">
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">날짜별 장애 추이</h3>
        {activeDate && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => navigateDate('prev')}
              disabled={!canGoPrev}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              aria-label="이전 날짜"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-[10px] font-black text-blue-400 px-2">{activeDate}</span>
            <button
              onClick={() => navigateDate('next')}
              disabled={!canGoNext}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              aria-label="다음 날짜"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => router.push('/analytics')}
              className="ml-1 p-1 rounded-lg text-slate-500 hover:text-white hover:bg-slate-800 transition-all"
              aria-label="날짜 필터 해제"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
      <p className="text-[10px] text-slate-600 mb-6">
        {activeDate ? `${activeDate} 선택됨 — 바를 클릭해 날짜 변경` : '바를 클릭해 날짜 필터'}
      </p>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart
          data={formatted}
          margin={{ top: 0, right: 0, left: -20, bottom: 0 }}
          onClick={handleBarClick}
          style={{ cursor: 'pointer' }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
          <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#475569' }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 9, fill: '#475569' }} tickLine={false} axisLine={false} />
          <Tooltip
            contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 10, fontSize: 11 }}
            cursor={{ fill: 'rgba(59,130,246,0.08)' }}
            formatter={(v) => [`${v}건`, '장애']}
          />
          <Bar dataKey="count" radius={[3, 3, 0, 0]}>
            {formatted.map((entry, i) => {
              const isActive = activeDate === entry.date;
              const isDimmed = activeDate && !isActive;
              return (
                <Cell
                  key={i}
                  fill={isActive ? '#60a5fa' : '#3b82f6'}
                  opacity={isDimmed ? 0.3 : 1}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
