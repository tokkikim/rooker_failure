import {
  getErrorTypeStats,
  getHourlyStats,
  getDailyTrend,
  getDeviceStats,
  getShopStats,
  getStats,
  getFailuresByType,
  getFailuresByDate,
  getRecurringFailures,
} from '@/lib/db';
import NavBar from '@/components/NavBar';
import ErrorTypeChart from '@/components/ErrorTypeChart';
import HourlyChart from '@/components/HourlyChart';
import DailyTrendChart from '@/components/DailyTrendChart';
import DeviceStats from '@/components/DeviceStats';
import RecurringFailures from '@/components/RecurringFailures';
import FailureTable from '@/components/FailureTable';
import Link from 'next/link';
import { TrendingUp, Store, Filter, CalendarDays } from 'lucide-react';

interface PageProps {
  searchParams: { type?: string; date?: string };
}

export default async function AnalyticsPage({ searchParams }: PageProps) {
  const activeType = searchParams.type ?? null;
  const activeDate = searchParams.date ?? null;

  const [errorTypes, hourly, daily, devices, shopStats, summary, recurring] = await Promise.all([
    getErrorTypeStats(),
    getHourlyStats(),
    getDailyTrend(),
    getDeviceStats(),
    getShopStats(),
    getStats(),
    getRecurringFailures(),
  ]);

  // Fetch filtered failures only when a filter is active
  const filteredFailures =
    activeType
      ? getFailuresByType(activeType)
      : activeDate
        ? getFailuresByDate(activeDate)
        : null;

  const peakHour = hourly.reduce((a, b) => (a.count > b.count ? a : b), hourly[0]);
  const topError = errorTypes[0];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 font-sans">
      <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-10">
        <NavBar />

        {/* 요약 KPI */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: '전체 장애', value: summary.total, unit: '건', color: 'text-white' },
            { label: '모니터링 매장', value: summary.uniqueShops, unit: '개', color: 'text-orange-400' },
            { label: '최다 오류 유형', value: topError?.type ?? '—', unit: '', color: 'text-red-400' },
            { label: '피크 시간대', value: peakHour ? peakHour.label : '—', unit: `${peakHour?.count ?? 0}건`, color: 'text-blue-400' },
          ].map(({ label, value, unit, color }) => (
            <div key={label} className="p-6 bg-slate-900 border border-slate-800 rounded-3xl">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3">{label}</p>
              <p className={`text-2xl font-black ${color} tracking-tighter`}>{value}</p>
              {unit && <p className="text-[10px] text-slate-600 mt-1">{unit}</p>}
            </div>
          ))}
        </div>

        {/* 차트 상단 행 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ErrorTypeChart data={errorTypes} activeType={activeType ?? undefined} />
          <HourlyChart data={hourly} />
        </div>

        {/* 차트 하단 행 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <DailyTrendChart data={daily} activeDate={activeDate ?? undefined} />
          <DeviceStats data={devices} />
        </div>

        {/* 필터된 장애 목록 */}
        {filteredFailures !== null && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl shadow-xl overflow-hidden">
            <div className="px-8 pt-8 pb-4 flex items-center gap-3">
              {activeType ? (
                <>
                  <div className="p-2 bg-blue-500/10 rounded-xl">
                    <Filter className="w-4 h-4 text-blue-400" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                      유형 필터: <span className="text-blue-400">{activeType}</span>
                    </h3>
                    <p className="text-[10px] text-slate-600 mt-0.5">{filteredFailures.length}건 표시 중</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="p-2 bg-blue-500/10 rounded-xl">
                    <CalendarDays className="w-4 h-4 text-blue-400" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                      날짜 필터: <span className="text-blue-400">{activeDate}</span>
                    </h3>
                    <p className="text-[10px] text-slate-600 mt-0.5">{filteredFailures.length}건 표시 중</p>
                  </div>
                </>
              )}
            </div>
            <FailureTable failures={filteredFailures} />
          </div>
        )}

        {/* 반복 장애 현황 */}
        <RecurringFailures data={recurring} />

        {/* 매장별 장애 순위 */}
        <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">매장별 장애 순위</h3>
              <p className="text-[10px] text-slate-600 mt-1">클릭하면 매장 상세 페이지로 이동</p>
            </div>
            <Store className="w-4 h-4 text-slate-600" />
          </div>
          <div className="space-y-3">
            {shopStats.map((shop, i) => {
              const pct = Math.round((shop.count / summary.total) * 100);
              return (
                <Link
                  key={shop.shop_name}
                  href={`/shops/${encodeURIComponent(shop.shop_name)}`}
                  className="flex items-center gap-4 group hover:bg-slate-800/50 p-3 rounded-2xl transition-all"
                >
                  <span className="text-xs font-black text-slate-600 w-6 shrink-0">#{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-sm font-black text-slate-300 group-hover:text-blue-400 transition-colors truncate">
                        {shop.shop_name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        <span className="text-[10px] text-slate-500">{pct}%</span>
                        <span className="text-xs font-black text-white">{shop.count}건</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all group-hover:bg-blue-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <TrendingUp className="w-4 h-4 text-slate-700 group-hover:text-blue-400 transition-colors shrink-0" />
                </Link>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
