'use client';

import { DeviceStat } from '@/lib/db';

interface Props { data: DeviceStat[] }

const COLORS = ['#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#ec4899'];

export default function DeviceStats({ data }: Props) {
  const max = Math.max(...data.map(d => d.count), 1);
  return (
    <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl">
      <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-2">기기별 장애 건수</h3>
      <p className="text-[10px] text-slate-600 mb-6">문제 기기 빠른 식별</p>
      <div className="space-y-3">
        {data.map((d, i) => (
          <div key={d.device_name} className="flex items-center gap-3 group">
            <span className="text-[10px] font-mono text-slate-500 w-5 shrink-0">{String(i + 1).padStart(2, '0')}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-300 truncate max-w-[180px]">{d.device_name}</span>
                <span className="text-xs font-black text-white ml-2 shrink-0">{d.count}건</span>
              </div>
              <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${(d.count / max) * 100}%`, background: COLORS[Math.min(i, COLORS.length - 1)] }}
                />
              </div>
            </div>
          </div>
        ))}
        {data.length === 0 && (
          <p className="text-slate-600 text-sm text-center py-4">데이터 없음</p>
        )}
      </div>
    </div>
  );
}
