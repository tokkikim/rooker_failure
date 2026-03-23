import { getShopDetail, getFailuresByShop, DB_EXISTS } from '@/lib/db';
import NavBar from '@/components/NavBar';
import FailureTable from '@/components/FailureTable';
import { notFound } from 'next/navigation';
import { ArrowLeft, Building2, Cpu, LayoutGrid, Clock, TrendingUp, DatabaseZap } from 'lucide-react';
import Link from 'next/link';

interface Props {
  params: { name: string };
}

const ERROR_TYPE_COLORS: Record<string, string> = {
  '카메라':     'bg-blue-500/10 border-blue-500/20 text-blue-400',
  '프린터':     'bg-orange-500/10 border-orange-500/20 text-orange-400',
  '카드/결제':  'bg-purple-500/10 border-purple-500/20 text-purple-400',
  '이미지 서버':'bg-cyan-500/10 border-cyan-500/20 text-cyan-400',
  '시스템 오류':'bg-red-500/10 border-red-500/20 text-red-400',
  '네트워크':   'bg-yellow-500/10 border-yellow-500/20 text-yellow-400',
  '접속 로그':  'bg-green-500/10 border-green-500/20 text-green-400',
  '기타':       'bg-slate-800 border-slate-700 text-slate-400',
};

const BAR_COLORS = ['#3b82f6', '#f97316', '#a855f7', '#22c55e', '#ef4444', '#eab308'];

export default async function ShopDetailPage({ params }: Props) {
  const shopName = decodeURIComponent(params.name);

  if (!DB_EXISTS) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-50 font-sans">
        <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-10">
          <NavBar />
          <div className="flex items-start gap-4 p-6 bg-amber-500/10 border border-amber-500/30 rounded-3xl text-amber-400">
            <DatabaseZap className="w-6 h-6 shrink-0 mt-0.5" />
            <p className="text-xs font-black uppercase tracking-widest">
              데이터베이스 없음 — slack_failures.db 파일이 존재하지 않습니다.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const { stat, errorTypes, booths } = getShopDetail(shopName);
  const failures = getFailuresByShop(shopName);

  if (!stat) notFound();

  // 시간대별 집계
  const hourCounts: Record<number, number> = {};
  for (const f of failures) {
    const t = (f.time || '').trim();
    let h = -1;
    if (/^\d{2}:\d{2}:\d{2}/.test(t)) h = parseInt(t.substring(0, 2));
    else if (/^\d{1,2}:\d{2}/.test(t)) h = parseInt(t.split(':')[0]);
    else if (t.startsWith('오전')) { const n = parseInt(t.substring(2).trim().split(':')[0]); h = n === 12 ? 0 : n; }
    else if (t.startsWith('오후')) { const n = parseInt(t.substring(2).trim().split(':')[0]); h = n === 12 ? 12 : n + 12; }
    if (h >= 0 && h < 24) hourCounts[h] = (hourCounts[h] || 0) + 1;
  }
  const peakEntry = Object.entries(hourCounts).sort((a, b) => Number(b[1]) - Number(a[1]))[0];
  const peakHourLabel = peakEntry ? `${String(peakEntry[0]).padStart(2, '0')}시` : '—';
  const peakHourCount = peakEntry ? peakEntry[1] : 0;

  // 최근 7일 일별 추세 — 장애 없는 날도 0으로 포함
  const dayCounts: Record<string, number> = {};
  for (const f of failures) {
    if (f.date && f.date !== '날짜미확인') {
      dayCounts[f.date] = (dayCounts[f.date] || 0) + 1;
    }
  }
  const recentDays: [string, number][] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const ds = d.toISOString().split('T')[0];
    return [ds, dayCounts[ds] ?? 0];
  });
  const maxDayCount = Math.max(...recentDays.map(([, c]) => c), 1);
  const allZero = recentDays.every(([, c]) => c === 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 font-sans">
      <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-8 pb-20">
        <NavBar />

        {/* 뒤로가기 + 제목 */}
        <div className="space-y-3">
          <Link
            href="/analytics"
            className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-blue-400 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> 전체 분석
          </Link>
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-center">
              <Building2 className="w-6 h-6 text-blue-400" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Shop Detail</p>
              <h2 className="text-2xl font-black tracking-tighter text-white">{shopName}</h2>
            </div>
          </div>
        </div>

        {/* KPI */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { icon: Building2, label: '총 장애', value: stat.total, unit: '건', color: 'text-white' },
            { icon: LayoutGrid, label: '부스 수', value: stat.boothCount, unit: '개', color: 'text-orange-400' },
            { icon: Cpu, label: '기기 수', value: stat.deviceCount, unit: '대', color: 'text-purple-400' },
            { icon: Clock, label: '피크 시간대', value: peakHourLabel, unit: `${peakHourCount}건`, color: 'text-blue-400' },
          ].map(({ icon: Icon, label, value, unit, color }) => (
            <div key={label} className="p-6 bg-slate-900 border border-slate-800 rounded-3xl">
              <div className="w-8 h-8 bg-slate-800 rounded-xl flex items-center justify-center mb-4">
                <Icon className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">{label}</p>
              <p className={`text-2xl font-black tracking-tighter ${color}`}>{value}</p>
              {unit && <p className="text-[10px] text-slate-600 mt-0.5">{unit}</p>}
            </div>
          ))}
        </div>

        {/* 오류 유형 + 부스별 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 오류 유형 */}
          <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-6">오류 유형 분포</h3>
            <div className="space-y-4">
              {errorTypes.map((e, i) => {
                const pct = Math.round((e.count / stat.total) * 100);
                const colorClass = ERROR_TYPE_COLORS[e.type] ?? ERROR_TYPE_COLORS['기타'];
                return (
                  <div key={e.type} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${colorClass}`}>
                        {e.type}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-500">{pct}%</span>
                        <span className="text-xs font-black text-white">{e.count}건</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: BAR_COLORS[i % BAR_COLORS.length] }}
                      />
                    </div>
                  </div>
                );
              })}
              {errorTypes.length === 0 && (
                <p className="text-xs text-slate-600 text-center py-4">데이터 없음</p>
              )}
            </div>
          </div>

          {/* 부스별 장애 */}
          <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-6">부스별 장애 현황</h3>
            <div className="space-y-4">
              {booths.map((b, i) => {
                const pct = Math.round((b.count / stat.total) * 100);
                return (
                  <div key={b.booth_name} className="flex items-center gap-3">
                    <span className="text-[10px] font-black text-slate-600 w-5 shrink-0">#{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-black text-slate-300 truncate">{b.booth_name || '—'}</span>
                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          <span className="text-[10px] text-slate-500">{pct}%</span>
                          <span className="text-xs font-black text-white">{b.count}건</span>
                        </div>
                      </div>
                      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
              {booths.length === 0 && (
                <p className="text-xs text-slate-600 text-center py-4">데이터 없음</p>
              )}
            </div>
          </div>
        </div>

        {/* 최근 7일 일별 추세 */}
        {(
          <div className="p-6 bg-slate-900 border border-slate-800 rounded-3xl space-y-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-slate-500" />
              <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                최근 일별 추세 (최대 7일)
              </h3>
            </div>
            <div className="flex items-end gap-2 h-24">
              {recentDays.map(([date, count]) => {
                const heightPct = allZero ? 4 : Math.max(Math.round((count / maxDayCount) * 100), count > 0 ? 8 : 4);
                return (
                  <div key={date} className="flex-1 flex flex-col items-center gap-1.5 group">
                    <span className="text-[9px] font-black text-slate-500 group-hover:text-white transition-colors">
                      {count > 0 ? count : ''}
                    </span>
                    <div
                      className={`w-full rounded-t transition-colors ${count > 0 ? 'bg-blue-600 group-hover:bg-blue-400' : 'bg-slate-800'}`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[8px] font-mono text-slate-600 truncate w-full text-center">{date.slice(5)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 장애 목록 */}
        <div className="bg-slate-900 border border-slate-800 rounded-[3rem] overflow-hidden shadow-2xl">
          <div className="p-8 border-b border-slate-800">
            <h3 className="text-xl font-black text-white tracking-tight">Incident Feed</h3>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
              {shopName} · 전체 {failures.length}건
            </p>
          </div>
          <FailureTable failures={failures} />
        </div>

      </div>
    </div>
  );
}
