'use client';

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { ErrorTypeStat } from '@/lib/db';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';

const COLORS = ['#3b82f6', '#f97316', '#a855f7', '#22c55e', '#ef4444', '#eab308', '#06b6d4'];

interface Props {
  data: ErrorTypeStat[];
  activeType?: string;
}

export default function ErrorTypeChart({ data, activeType }: Props) {
  const router = useRouter();
  const total = data.reduce((s, d) => s + d.count, 0);

  function handleTypeClick(type: string) {
    if (activeType === type) {
      router.push('/analytics');
    } else {
      router.push(`/analytics?type=${encodeURIComponent(type)}`);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function handlePieClick(entry: any) {
    const type = entry?.type ?? entry?.name;
    if (type) handleTypeClick(type as string);
  }

  return (
    <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">오류 유형 분포</h3>
        {activeType && (
          <button
            onClick={() => router.push('/analytics')}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500/10 border border-blue-500/30 rounded-xl text-[10px] font-black text-blue-400 hover:bg-blue-500/20 transition-all"
          >
            <X className="w-3 h-3" />
            필터 해제
          </button>
        )}
      </div>
      <div className="flex flex-col lg:flex-row items-center gap-6">
        <ResponsiveContainer width={220} height={220}>
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="type"
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={95}
              paddingAngle={3}
              strokeWidth={0}
              onClick={(entry) => handlePieClick(entry)}
              style={{ cursor: 'pointer' }}
            >
              {data.map((d, i) => (
                <Cell
                  key={i}
                  fill={COLORS[i % COLORS.length]}
                  opacity={activeType && activeType !== d.type ? 0.3 : 1}
                  stroke={activeType === d.type ? '#fff' : 'none'}
                  strokeWidth={activeType === d.type ? 2 : 0}
                />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, fontSize: 11 }}
              formatter={(v) => [`${Number(v)}건 (${((Number(v) / total) * 100).toFixed(1)}%)`, '']}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="flex-1 space-y-2 w-full">
          {data.map((d, i) => {
            const isActive = activeType === d.type;
            const isDimmed = activeType && !isActive;
            return (
              <button
                key={d.type}
                onClick={() => handleTypeClick(d.type)}
                className={`
                  w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl transition-all text-left
                  ${isActive
                    ? 'bg-white/[0.06] ring-1 ring-white/20'
                    : 'hover:bg-white/[0.03]'
                  }
                  ${isDimmed ? 'opacity-40' : ''}
                `}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: COLORS[i % COLORS.length] }}
                  />
                  <span className="text-xs font-bold text-slate-300 truncate">{d.type}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(d.count / total) * 100}%`,
                        background: COLORS[i % COLORS.length],
                      }}
                    />
                  </div>
                  <span className="text-xs font-black text-white w-8 text-right">{d.count}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
