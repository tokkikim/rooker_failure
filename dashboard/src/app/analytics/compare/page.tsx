'use client';

import { useState, useEffect, useCallback } from 'react';
import NavBar from '@/components/NavBar';
import { TrendingDown, TrendingUp, Minus, ArrowRight } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, Cell } from 'recharts';

interface ComparisonRow {
  dimension: string;
  period1_count: number;
  period2_count: number;
  change_pct: number;
}

function formatDateForInput(date: Date): string {
  return date.toISOString().split('T')[0];
}

function getDefaultDates() {
  const today = new Date();
  const thisMonday = new Date(today);
  thisMonday.setDate(today.getDate() - today.getDay() + (today.getDay() === 0 ? -6 : 1));

  const lastMonday = new Date(thisMonday);
  lastMonday.setDate(thisMonday.getDate() - 7);
  const lastSunday = new Date(thisMonday);
  lastSunday.setDate(thisMonday.getDate() - 1);

  const thisSunday = new Date(thisMonday);
  thisSunday.setDate(thisMonday.getDate() + 6);

  return {
    start1: formatDateForInput(lastMonday),
    end1: formatDateForInput(lastSunday),
    start2: formatDateForInput(thisMonday),
    end2: formatDateForInput(thisSunday),
  };
}

const GROUP_OPTIONS = [
  { value: 'shop_name', label: '매장별' },
  { value: 'booth_name', label: '부스별' },
  { value: 'error_type', label: '오류유형별' },
] as const;

export default function ComparePage() {
  const defaults = getDefaultDates();
  const [start1, setStart1] = useState(defaults.start1);
  const [end1,   setEnd1]   = useState(defaults.end1);
  const [start2, setStart2] = useState(defaults.start2);
  const [end2,   setEnd2]   = useState(defaults.end2);
  const [groupBy, setGroupBy] = useState<'shop_name' | 'booth_name' | 'error_type'>('shop_name');
  const [data, setData] = useState<ComparisonRow[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchData = useCallback(async () => {
    if (!start1 || !end1 || !start2 || !end2) return;
    setLoading(true);
    try {
      const url = `/api/analytics/compare?start1=${start1}&end1=${end1}&start2=${start2}&end2=${end2}&groupBy=${groupBy}`;
      const res = await fetch(url);
      const json = await res.json();
      setData(json.comparison || []);
    } finally {
      setLoading(false);
    }
  }, [start1, end1, start2, end2, groupBy]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const totalP1 = data.reduce((s, r) => s + r.period1_count, 0);
  const totalP2 = data.reduce((s, r) => s + r.period2_count, 0);
  const totalChange = totalP1 === 0 ? 0 : Math.round(((totalP2 - totalP1) / totalP1) * 100);

  const chartData = data.slice(0, 15).map(r => ({
    name: r.dimension.length > 8 ? r.dimension.slice(0, 8) + '…' : r.dimension,
    fullName: r.dimension,
    기간1: r.period1_count,
    기간2: r.period2_count,
  }));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 font-sans">
      <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-10">
        <NavBar />

        {/* 제목 */}
        <div>
          <div className="flex items-center gap-3 mb-1">
            <TrendingDown className="w-6 h-6 text-green-400" />
            <h2 className="text-2xl font-black tracking-tighter text-white">개선 추적</h2>
          </div>
          <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">
            두 기간의 장애 건수를 비교하여 개선 여부를 확인합니다
          </p>
        </div>

        {/* 필터 */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-3xl space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 기간 1 */}
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">기간 1 (비교 대상)</label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={start1}
                  onChange={e => setStart1(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
                />
                <ArrowRight className="w-3 h-3 text-slate-600 shrink-0" />
                <input
                  type="date"
                  value={end1}
                  onChange={e => setEnd1(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
            {/* 기간 2 */}
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">기간 2 (개선 확인)</label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={start2}
                  onChange={e => setStart2(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
                />
                <ArrowRight className="w-3 h-3 text-slate-600 shrink-0" />
                <input
                  type="date"
                  value={end2}
                  onChange={e => setEnd2(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* 그룹 기준 */}
          <div className="flex gap-2 flex-wrap">
            {GROUP_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => setGroupBy(opt.value)}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all border ${
                  groupBy === opt.value
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 요약 KPI */}
        <div className="grid grid-cols-3 gap-4">
          <div className="p-6 bg-slate-900 border border-slate-800 rounded-3xl">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">기간 1 총 장애</p>
            <p className="text-3xl font-black text-white tracking-tighter">{totalP1}</p>
          </div>
          <div className="p-6 bg-slate-900 border border-slate-800 rounded-3xl">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">기간 2 총 장애</p>
            <p className="text-3xl font-black text-white tracking-tighter">{totalP2}</p>
          </div>
          <div className={`p-6 border rounded-3xl ${
            totalChange < 0 ? 'bg-green-500/10 border-green-500/30' :
            totalChange > 0 ? 'bg-red-500/10 border-red-500/30' :
            'bg-slate-900 border-slate-800'
          }`}>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">증감률</p>
            <div className="flex items-center gap-2">
              {totalChange < 0 ? <TrendingDown className="w-6 h-6 text-green-400" /> :
               totalChange > 0 ? <TrendingUp className="w-6 h-6 text-red-400" /> :
               <Minus className="w-6 h-6 text-slate-500" />}
              <p className={`text-3xl font-black tracking-tighter ${
                totalChange < 0 ? 'text-green-400' : totalChange > 0 ? 'text-red-400' : 'text-slate-400'
              }`}>
                {totalChange > 0 ? '+' : ''}{totalChange}%
              </p>
            </div>
            {totalChange < 0 && <p className="text-[10px] text-green-400 mt-1 font-bold">개선됨</p>}
            {totalChange > 0 && <p className="text-[10px] text-red-400 mt-1 font-bold">악화됨</p>}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-20 text-slate-600 font-black uppercase tracking-widest text-sm">
            데이터 로딩 중…
          </div>
        ) : data.length === 0 ? (
          <div className="text-center py-20 text-slate-600 font-black uppercase tracking-widest text-sm">
            해당 기간에 데이터가 없습니다
          </div>
        ) : (
          <>
            {/* 차트 */}
            <div className="p-6 bg-slate-900 border border-slate-800 rounded-3xl">
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-6">
                기간 비교 차트 (상위 15개)
              </h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 60 }}>
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }}
                    angle={-35}
                    textAnchor="end"
                  />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, fontSize: 11 }}
                    formatter={(value, name) => [value, name === '기간1' ? '기간 1' : '기간 2']}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 11, fontWeight: 700, paddingTop: 8 }}
                    formatter={v => v === '기간1' ? '기간 1' : '기간 2'}
                  />
                  <Bar dataKey="기간1" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="기간2" fill="#22c55e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* 상세 테이블 */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-800">
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">상세 비교</h3>
              </div>
              <div className="divide-y divide-slate-800/50">
                {data.map(row => {
                  const improved = row.change_pct < 0;
                  const worsened = row.change_pct > 0;
                  return (
                    <div key={row.dimension} className="flex items-center gap-4 px-6 py-4 hover:bg-white/[0.02] transition-colors">
                      <span className="flex-1 text-sm font-black text-slate-300 truncate">{row.dimension}</span>
                      <span className="text-xs font-bold text-slate-500 w-12 text-right">{row.period1_count}</span>
                      <span className="text-slate-700 text-xs">→</span>
                      <span className="text-xs font-bold text-slate-300 w-12 text-right">{row.period2_count}</span>
                      <div className={`flex items-center gap-1 w-20 justify-end shrink-0 ${
                        improved ? 'text-green-400' : worsened ? 'text-red-400' : 'text-slate-500'
                      }`}>
                        {improved ? <TrendingDown className="w-3.5 h-3.5" /> :
                         worsened ? <TrendingUp className="w-3.5 h-3.5" /> :
                         <Minus className="w-3.5 h-3.5" />}
                        <span className="text-xs font-black">
                          {row.change_pct > 0 ? '+' : ''}{row.change_pct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
