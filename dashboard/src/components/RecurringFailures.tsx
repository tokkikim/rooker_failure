'use client';

import { RecurringFailure } from '@/lib/db';
import { useRouter } from 'next/navigation';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  data: RecurringFailure[];
}

const ERROR_TYPE_COLORS: Record<string, string> = {
  '카메라': 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  '프린터': 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  '카드/결제': 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  '이미지 서버': 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  '접속 로그': 'bg-green-500/20 text-green-300 border-green-500/30',
  '시스템 오류': 'bg-red-500/20 text-red-300 border-red-500/30',
  '네트워크': 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  '기타': 'bg-slate-500/20 text-slate-300 border-slate-500/30',
};

function daysBetween(first: string, last: string): number {
  if (!first || !last || first === '날짜미확인' || last === '날짜미확인') return 0;
  try {
    const a = new Date(first);
    const b = new Date(last);
    const diff = Math.abs(b.getTime() - a.getTime());
    return Math.round(diff / (1000 * 60 * 60 * 24));
  } catch {
    return 0;
  }
}

function daysSince(dateStr: string): number {
  if (!dateStr || dateStr === '날짜미확인') return 9999;
  try {
    const diff = Date.now() - new Date(dateStr).getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  } catch { return 9999; }
}

function urgencyStyle(daysSinceLast: number): { border: string; badge: string; label: string } {
  if (daysSinceLast <= 7)  return { border: 'border-red-500', badge: 'bg-red-500/20 text-red-300 border-red-500/40', label: '최근 7일' };
  if (daysSinceLast <= 30) return { border: 'border-amber-500/50', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40', label: '최근 30일' };
  return { border: 'border-slate-700', badge: 'bg-slate-700/40 text-slate-500 border-slate-600/40', label: `${daysSinceLast}일 전` };
}

export default function RecurringFailures({ data }: Props) {
  const router = useRouter();

  if (data.length === 0) return null;

  return (
    <div className="p-8 bg-amber-950/20 border border-amber-500/20 rounded-3xl shadow-xl">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-500/10 rounded-xl">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h3 className="text-xs font-black uppercase tracking-widest text-amber-400">반복 장애 현황</h3>
            <p className="text-[10px] text-amber-600 mt-0.5">동일 부스에서 3회 이상 발생한 장애</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 border border-amber-500/20 rounded-xl">
          <RefreshCw className="w-3 h-3 text-amber-500" />
          <span className="text-[10px] font-black text-amber-500">{data.length}건</span>
        </div>
      </div>

      <div className="space-y-2">
        {data.map((item, i) => {
          const days = daysBetween(item.first_date, item.last_date);
          const since = daysSince(item.last_date);
          const urgency = urgencyStyle(since);
          const typeColor = ERROR_TYPE_COLORS[item.error_type] ?? ERROR_TYPE_COLORS['기타'];

          return (
            <button
              key={i}
              onClick={() => router.push(`/shops/${encodeURIComponent(item.shop_name)}`)}
              className={`w-full flex items-center gap-4 p-4 bg-slate-900/60 border-l-2 ${urgency.border} rounded-r-2xl hover:bg-slate-900/80 transition-all text-left group`}
            >
              {/* Occurrence count badge */}
              <div className="shrink-0 flex flex-col items-center justify-center w-12 h-12 bg-amber-500/10 border border-amber-500/20 rounded-xl">
                <span className="text-lg font-black text-amber-400 leading-none">{item.occurrence_count}</span>
                <span className="text-[8px] font-black text-amber-600 uppercase tracking-wider">회</span>
              </div>

              {/* Shop + booth info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-black text-white/90 group-hover:text-amber-400 transition-colors truncate">
                    {item.shop_name}
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 bg-slate-800 rounded text-[9px] font-black text-slate-400 border border-slate-700/50 shrink-0">
                    {item.booth_name || '부스 미확인'}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[9px] font-black ${typeColor}`}>
                    {item.error_type}
                  </span>
                  {days > 0 && (
                    <span className="text-[9px] text-slate-500 font-bold">{days}일간 지속</span>
                  )}
                </div>
              </div>

              {/* Recency + repeat count */}
              <div className="shrink-0 text-right space-y-1">
                <span className={`inline-block px-2 py-0.5 rounded border text-[9px] font-black ${urgency.badge}`}>
                  {urgency.label}
                </span>
                <p className="text-[9px] text-slate-600 font-bold">
                  {item.last_date && item.last_date !== '날짜미확인' ? item.last_date : '날짜미확인'}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
