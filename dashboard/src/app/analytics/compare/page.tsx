'use client';

import { useState, useEffect, useCallback } from 'react';
import NavBar from '@/components/NavBar';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  ReferenceLine, CartesianGrid,
} from 'recharts';
import { Plus, Trash2, TrendingDown, TrendingUp, Minus, Flag } from 'lucide-react';

interface DailyTrend {
  date: string;
  count: number;
}

interface Intervention {
  id: number;
  date: string;
  title: string;
  scope: string;
  scope_value: string;
  created_at: string;
}

const SCOPE_OPTIONS = [
  { value: 'global',     label: '전체' },
  { value: 'shop',       label: '매장별' },
  { value: 'error_type', label: '오류유형별' },
] as const;
type ScopeType = 'global' | 'shop' | 'error_type';

const CHART_DAYS = 7;

const INTERVENTION_COLORS = [
  '#f59e0b', '#a78bfa', '#34d399', '#f87171',
  '#60a5fa', '#fb923c', '#e879f9', '#4ade80',
];

// Before/after window (days each side) for avg calculation
const WINDOW = 14;

function avg(trend: DailyTrend[], from: string, to: string): number {
  const rows = trend.filter(d => d.date >= from && d.date <= to);
  if (!rows.length) return 0;
  return Math.round((rows.reduce((s, d) => s + d.count, 0) / rows.length) * 10) / 10;
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + n);
  return d.toISOString().split('T')[0];
}

export default function ComparePage() {
  const [scope, setScope]           = useState<ScopeType>('global');
  const [scopeValue, setScopeValue] = useState('');
  const [trend, setTrend]           = useState<DailyTrend[]>([]);
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [shops, setShops]           = useState<string[]>([]);
  const [errorTypes, setErrorTypes] = useState<string[]>([]);
  const [loading, setLoading]       = useState(false);

  // New intervention form
  const [newDate,  setNewDate]  = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newScope, setNewScope] = useState<ScopeType>('global');
  const [newScopeValue, setNewScopeValue] = useState('');
  const [saving, setSaving]     = useState(false);

  // Load filter options once
  useEffect(() => {
    fetch('/api/analytics/filters')
      .then(r => r.json())
      .then(({ shops, errorTypes }) => {
        setShops(shops);
        setErrorTypes(errorTypes);
      })
      .catch(() => {});
  }, []);

  const fetchTrend = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        scope,
        scopeValue: scope === 'global' ? '' : scopeValue,
        days: String(CHART_DAYS),
      });
      const res = await fetch(`/api/analytics/trend?${params}`);
      setTrend(await res.json());
    } finally {
      setLoading(false);
    }
  }, [scope, scopeValue]);

  const fetchInterventions = useCallback(async () => {
    const res = await fetch('/api/interventions');
    setInterventions(await res.json());
  }, []);

  useEffect(() => { fetchTrend(); }, [fetchTrend]);
  useEffect(() => { fetchInterventions(); }, [fetchInterventions]);

  // When scope changes, reset scopeValue
  useEffect(() => { setScopeValue(''); }, [scope]);

  // Filter interventions relevant to current scope view
  const relevantInterventions = interventions.filter(iv => {
    if (iv.scope === 'global') return true;
    if (iv.scope === scope && (scope === 'global' || iv.scope_value === scopeValue || scopeValue === ''))
      return true;
    return false;
  });

  const toLocalStr = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // 오늘 기준 최근 7일 고정 (장애 없는 날 0으로 채움)
  const chartData = (() => {
    const map = new Map(trend.map(d => [d.date, d.count]));
    return Array.from({ length: CHART_DAYS }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (CHART_DAYS - 1 - i));
      const ds = toLocalStr(d);
      return { date: ds, count: map.get(ds) ?? 0 };
    });
  })();

  // Per-intervention stats
  const ivStats = relevantInterventions.map((iv, i) => {
    const before = avg(trend, addDays(iv.date, -WINDOW), addDays(iv.date, -1));
    const after  = avg(trend, iv.date, addDays(iv.date, WINDOW));
    const delta  = before === 0 ? null : Math.round(((after - before) / before) * 100);
    return { ...iv, before, after, delta, color: INTERVENTION_COLORS[i % INTERVENTION_COLORS.length] };
  });

  async function addIntervention() {
    if (!newDate || !newTitle) return;
    setSaving(true);
    try {
      await fetch('/api/interventions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: newDate,
          title: newTitle,
          scope: newScope,
          scope_value: newScope === 'global' ? '' : newScopeValue,
        }),
      });
      setNewDate('');
      setNewTitle('');
      setNewScopeValue('');
      await fetchInterventions();
    } finally {
      setSaving(false);
    }
  }

  async function deleteIntervention(id: number) {
    await fetch(`/api/interventions/${id}`, { method: 'DELETE' });
    await fetchInterventions();
  }

  const totalCount = trend.reduce((s, d) => s + d.count, 0);
  const avgDaily   = trend.length ? Math.round((totalCount / trend.length) * 10) / 10 : 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 font-sans">
      <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-8">
        <NavBar />

        {/* Header */}
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Flag className="w-6 h-6 text-amber-400" />
            <h2 className="text-2xl font-black tracking-tighter text-white">개선 추적</h2>
          </div>
          <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">
            조치 시점과 장애 빈도 추이를 함께 확인합니다
          </p>
        </div>

        {/* Filters */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl flex flex-wrap gap-4 items-end">
          {/* Scope toggle */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">범위</label>
            <div className="flex gap-1.5">
              {SCOPE_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setScope(opt.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all border ${
                    scope === opt.value
                      ? 'bg-blue-600 text-white border-blue-500'
                      : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scope value selector */}
          {scope !== 'global' && (
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                {scope === 'shop' ? '매장' : '오류유형'}
              </label>
              <select
                value={scopeValue}
                onChange={e => setScopeValue(e.target.value)}
                className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
              >
                <option value="">전체</option>
                {(scope === 'shop' ? shops : errorTypes).map(v => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
          )}

        </div>

        {/* KPI row */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">총 장애</p>
            <p className="text-3xl font-black text-white tracking-tighter">{totalCount}</p>
          </div>
          <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">일평균 장애</p>
            <p className="text-3xl font-black text-white tracking-tighter">{avgDaily}</p>
          </div>
          <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">등록된 조치</p>
            <p className="text-3xl font-black text-amber-400 tracking-tighter">{relevantInterventions.length}</p>
          </div>
        </div>

        {/* Timeline chart */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl">
          <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-5">일별 장애 빈도 타임라인</h3>
          {loading ? (
            <div className="h-64 flex items-center justify-center text-slate-600 text-xs font-black uppercase tracking-widest">
              로딩 중…
            </div>
          ) : chartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-slate-600 text-xs font-black uppercase tracking-widest">
              데이터 없음
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: '#475569', fontSize: 9, fontWeight: 700 }}
                  tickFormatter={d => d.slice(5)} /* MM-DD */
                  interval={Math.max(1, Math.floor(chartData.length / 12))}
                />
                <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    background: '#0f172a',
                    border: '1px solid #1e293b',
                    borderRadius: 12,
                    fontSize: 11,
                  }}
                  formatter={(v) => [v, '장애 건수']}
                />
                {ivStats.map(iv => (
                  <ReferenceLine
                    key={iv.id}
                    x={iv.date}
                    stroke={iv.color}
                    strokeWidth={2}
                    strokeDasharray="4 2"
                    label={{
                      value: iv.title.length > 8 ? iv.title.slice(0, 8) + '…' : iv.title,
                      position: 'top',
                      fill: iv.color,
                      fontSize: 9,
                      fontWeight: 700,
                    }}
                  />
                ))}
                <Bar dataKey="count" fill="#3b82f6" radius={[2, 2, 0, 0]} maxBarSize={12} />
              </BarChart>
            </ResponsiveContainer>
          )}

          {/* Legend for interventions */}
          {ivStats.length > 0 && (
            <div className="flex flex-wrap gap-3 mt-4 pt-4 border-t border-slate-800">
              {ivStats.map(iv => (
                <div key={iv.id} className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: iv.color }} />
                  <span className="text-[10px] font-bold text-slate-400">{iv.date} — {iv.title}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Per-intervention before/after */}
        {ivStats.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
              조치별 전후 비교 (±{WINDOW}일 일평균)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ivStats.map(iv => (
                <div
                  key={iv.id}
                  className="p-4 bg-slate-900 border border-slate-800 rounded-2xl flex items-start gap-4"
                >
                  <div
                    className="w-1 self-stretch rounded-full shrink-0"
                    style={{ background: iv.color }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <p className="text-sm font-black text-white truncate">{iv.title}</p>
                      <button
                        onClick={() => deleteIntervention(iv.id)}
                        className="text-slate-600 hover:text-red-400 transition-colors shrink-0"
                        title="삭제"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-500 font-bold mb-3">
                      {iv.date}
                      {iv.scope !== 'global' && (
                        <span className="ml-2 text-slate-600">
                          [{iv.scope === 'shop' ? '매장' : '오류유형'}: {iv.scope_value}]
                        </span>
                      )}
                    </p>
                    <div className="flex items-center gap-3">
                      <div className="text-center">
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-600 mb-0.5">조치 전</p>
                        <p className="text-lg font-black text-slate-300">{iv.before}</p>
                      </div>
                      <div className="flex items-center">
                        {iv.delta === null ? (
                          <Minus className="w-4 h-4 text-slate-600" />
                        ) : iv.delta < 0 ? (
                          <TrendingDown className="w-4 h-4 text-green-400" />
                        ) : (
                          <TrendingUp className="w-4 h-4 text-red-400" />
                        )}
                      </div>
                      <div className="text-center">
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-600 mb-0.5">조치 후</p>
                        <p className="text-lg font-black text-slate-300">{iv.after}</p>
                      </div>
                      {iv.delta !== null && (
                        <div className={`ml-auto text-right ${iv.delta < 0 ? 'text-green-400' : 'text-red-400'}`}>
                          <p className="text-base font-black">
                            {iv.delta > 0 ? '+' : ''}{iv.delta}%
                          </p>
                          <p className="text-[9px] font-black uppercase tracking-widest">
                            {iv.delta < 0 ? '감소' : '증가'}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Add intervention form */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl">
          <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-4">조치 등록</h3>
          <div className="flex flex-wrap gap-3 items-end">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">날짜</label>
              <input
                type="date"
                value={newDate}
                onChange={e => setNewDate(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="space-y-1.5 flex-1 min-w-40">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">조치 내용</label>
              <input
                type="text"
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="예: 카메라 펌웨어 업데이트"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-amber-500 placeholder:text-slate-600"
                onKeyDown={e => e.key === 'Enter' && addIntervention()}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">범위</label>
              <select
                value={newScope}
                onChange={e => { setNewScope(e.target.value as ScopeType); setNewScopeValue(''); }}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-amber-500"
              >
                {SCOPE_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            {newScope !== 'global' && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                  {newScope === 'shop' ? '매장' : '오류유형'}
                </label>
                <select
                  value={newScopeValue}
                  onChange={e => setNewScopeValue(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-amber-500"
                >
                  <option value="">선택</option>
                  {(newScope === 'shop' ? shops : errorTypes).map(v => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>
            )}
            <button
              onClick={addIntervention}
              disabled={!newDate || !newTitle || saving}
              className="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              등록
            </button>
          </div>
        </div>

        {/* All interventions list */}
        {interventions.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-800">
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">전체 조치 목록</h3>
            </div>
            <div className="divide-y divide-slate-800/50">
              {interventions.map(iv => (
                <div key={iv.id} className="flex items-center gap-4 px-5 py-3 hover:bg-white/[0.02] transition-colors">
                  <span className="text-xs font-black text-slate-500 w-24 shrink-0">{iv.date}</span>
                  <span className="flex-1 text-sm font-bold text-slate-300 truncate">{iv.title}</span>
                  {iv.scope !== 'global' && (
                    <span className="text-[10px] font-black text-slate-600 shrink-0">
                      {iv.scope === 'shop' ? '매장' : '오류유형'}: {iv.scope_value}
                    </span>
                  )}
                  <button
                    onClick={() => deleteIntervention(iv.id)}
                    className="text-slate-600 hover:text-red-400 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
