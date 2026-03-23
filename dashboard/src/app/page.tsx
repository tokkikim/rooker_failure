import { getFailures, getFailuresCount, getFailuresCountRecent, getDailyTrendFiltered, getShopStats, getStats, getStatusCounts, DB_EXISTS, PAGE_SIZE } from '@/lib/db';
import { ShieldAlert, Layers, DatabaseZap, ChevronLeft, ChevronRight } from 'lucide-react';
import FailureTable from '@/components/FailureTable';
import NavBar from '@/components/NavBar';
import ScrapePanel from '@/components/ScrapePanel';
import ScrapeHistory from '@/components/ScrapeHistory';
import ActivityFeed from '@/components/ActivityFeed';
import WeeklyMiniChart from '@/components/WeeklyMiniChart';
import Link from 'next/link';

const STATUS_COLORS: Record<string, string> = {
  '신규':     'text-red-400 border-red-500/30',
  '확인중':   'text-yellow-400 border-yellow-500/30',
  '조치완료': 'text-green-400 border-green-500/30',
  '종료':     'text-slate-500 border-slate-700',
};

interface PageProps {
  searchParams: { page?: string };
}

export default async function Dashboard({ searchParams }: PageProps) {
  const page = Math.max(1, parseInt(searchParams.page ?? '1') || 1);
  const totalCount  = getFailuresCount();
  const totalPages  = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  const failures      = getFailures(currentPage);
  const shopStats     = await getShopStats();
  const summary       = await getStats();
  const statusCounts  = await getStatusCounts();
  const recent7       = getFailuresCountRecent(7);

  // 오늘 기준 7일 트렌드 (로컬 날짜 기준으로 생성)
  const trendRaw      = getDailyTrendFiltered('global', '', 7);
  const trendMap      = new Map(trendRaw.map(d => [d.date, d.count]));
  const weeklyTrend   = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { date: ds, count: trendMap.get(ds) ?? 0 };
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 font-sans selection:bg-blue-500/30">
      <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-10">

        <NavBar />

        {/* DB 없음 안내 */}
        {!DB_EXISTS && (
          <div className="flex items-start gap-4 p-6 bg-amber-500/10 border border-amber-500/30 rounded-3xl text-amber-400">
            <DatabaseZap className="w-6 h-6 shrink-0 mt-0.5" />
            <div>
              <p className="font-black text-sm uppercase tracking-widest">데이터베이스 없음</p>
              <p className="text-xs mt-1 text-amber-400/70">
                <code className="font-mono">slack_failures.db</code> 파일이 존재하지 않습니다.{' '}
                프로젝트 루트에서 <code className="font-mono">python slack_scraper.py</code>를 실행하여 데이터를 수집하세요.
              </p>
            </div>
          </div>
        )}

        {/* 수동 갱신 패널 */}
        <ScrapePanel />
        <ScrapeHistory />

        {/* 상태별 요약 */}
        {statusCounts.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {statusCounts.map(({ status, count }) => (
              <div
                key={status}
                className={`flex items-center gap-2 px-4 py-2 bg-slate-900 border rounded-2xl ${STATUS_COLORS[status] ?? 'text-slate-400 border-slate-700'}`}
              >
                <span className="text-xs font-black uppercase tracking-widest">{status}</span>
                <span className="text-sm font-black">{count}</span>
              </div>
            ))}
          </div>
        )}

        {/* Hero Card */}
        <div className="p-8 bg-slate-900 border border-slate-800 rounded-[2.5rem] flex flex-col gap-4 hover:border-blue-500/30 transition-all duration-500 group relative overflow-hidden shadow-2xl">
          <div className="absolute top-0 right-0 p-10 opacity-5 group-hover:scale-110 transition-transform duration-700">
            <ShieldAlert className="w-48 h-48" />
          </div>
          <div className="relative z-10 flex items-start justify-between">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">최근 7일 장애</span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-6xl font-black text-white tracking-tighter leading-none">{recent7}</span>
                <span className="text-sm font-black text-slate-400">건</span>
              </div>
              <span className="text-xs text-slate-600 mt-1 block">전체 누적: {summary.total}건</span>
            </div>
            <Link href="/analytics" className="px-4 py-2 bg-blue-600 text-white text-xs font-black uppercase tracking-widest rounded-2xl hover:bg-blue-500 transition-all shadow-lg shrink-0">
              분석 →
            </Link>
          </div>
          <div className="relative z-10">
            <WeeklyMiniChart data={weeklyTrend} />
          </div>
        </div>

        {/* Main Layout */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-20">
          {/* 매장 목록 + 최근 활동 */}
          <div className="lg:col-span-4 space-y-8">
            <div className="flex items-center justify-between mb-6 px-2">
              <h2 className="text-sm font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2">
                <Layers className="w-4 h-4" /> Store Nodes
              </h2>
              <Link href="/analytics" className="text-[10px] font-black text-blue-500 uppercase tracking-widest hover:text-blue-400 transition-colors">
                전체 분석 →
              </Link>
            </div>
            <div className="space-y-3 max-h-[900px] overflow-y-auto pr-2">
              {shopStats.map((shop) => (
                <Link
                  key={shop.shop_name}
                  href={`/shops/${encodeURIComponent(shop.shop_name)}`}
                  className="block p-6 bg-slate-900 border border-slate-800 rounded-3xl hover:bg-slate-800 transition-all cursor-pointer group hover:border-blue-500/30 shadow-lg"
                >
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-sm font-black text-white/80 group-hover:text-white transition-colors uppercase tracking-tight truncate max-w-[180px]">
                      {shop.shop_name || 'Unknown'}
                    </span>
                    <span className="px-3 py-1 bg-blue-500/10 text-blue-500 text-[10px] font-black rounded-lg border border-blue-500/20 group-hover:bg-blue-500 group-hover:text-white transition-all">
                      {shop.count}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-bold truncate italic block">
                    {shop.booths || '—'}
                  </span>
                </Link>
              ))}
            </div>
            <ActivityFeed />
          </div>

          {/* 장애 테이블 */}
          <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-[3rem] overflow-hidden shadow-2xl">
            <div className="p-8 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black text-white tracking-tight">Incident Feed</h3>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                  클릭하여 원본 메시지 확인
                </p>
              </div>
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, totalCount)} / {totalCount}건
              </span>
            </div>
            <FailureTable failures={failures} />
            {/* 페이지 네비게이션 */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 p-6 border-t border-slate-800">
                <Link
                  href={`/?page=${currentPage - 1}`}
                  className={`p-2 rounded-xl border transition-all ${currentPage <= 1 ? 'border-slate-800 text-slate-700 pointer-events-none' : 'border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Link>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2)
                  .reduce<(number | '...')[]>((acc, p, i, arr) => {
                    if (i > 0 && (p as number) - (arr[i - 1] as number) > 1) acc.push('...');
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, i) =>
                    p === '...'
                      ? <span key={`e${i}`} className="text-slate-600 text-xs px-1">…</span>
                      : <Link
                          key={p}
                          href={`/?page=${p}`}
                          className={`w-8 h-8 flex items-center justify-center rounded-xl text-xs font-black border transition-all ${
                            p === currentPage
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-white'
                          }`}
                        >{p}</Link>
                  )}
                <Link
                  href={`/?page=${currentPage + 1}`}
                  className={`p-2 rounded-xl border transition-all ${currentPage >= totalPages ? 'border-slate-800 text-slate-700 pointer-events-none' : 'border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
