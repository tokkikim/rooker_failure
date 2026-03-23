import { getFailures, getShopStats, getStats, getStatusCounts } from '@/lib/db';
import { ShieldAlert, ShoppingBag, Terminal, Layers } from 'lucide-react';
import FailureTable from '@/components/FailureTable';
import NavBar from '@/components/NavBar';
import ScrapePanel from '@/components/ScrapePanel';
import ScrapeHistory from '@/components/ScrapeHistory';
import ActivityFeed from '@/components/ActivityFeed';
import Link from 'next/link';

const STATUS_COLORS: Record<string, string> = {
  '신규':     'text-red-400 border-red-500/30',
  '확인중':   'text-yellow-400 border-yellow-500/30',
  '조치완료': 'text-green-400 border-green-500/30',
  '종료':     'text-slate-500 border-slate-700',
};

export default async function Dashboard() {
  const failures     = await getFailures();
  const shopStats    = await getShopStats();
  const summary      = await getStats();
  const statusCounts = await getStatusCounts();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 font-sans selection:bg-blue-500/30">
      <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-10">

        <NavBar />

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

        {/* Hero Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="md:col-span-2 p-8 bg-slate-900 border border-slate-800 rounded-[2.5rem] flex flex-col justify-between hover:border-blue-500/30 transition-all duration-500 group relative overflow-hidden shadow-2xl">
            <div className="absolute top-0 right-0 p-10 opacity-5 group-hover:scale-110 transition-transform duration-700">
              <ShieldAlert className="w-48 h-48" />
            </div>
            <div className="relative z-10">
              <span className="px-3 py-1 bg-blue-500/10 text-blue-500 text-[10px] font-black uppercase tracking-widest rounded-full border border-blue-500/20">Intelligence</span>
              <h3 className="text-4xl font-black mt-4 tracking-tighter leading-none text-white whitespace-pre-line group-hover:translate-x-1 transition-transform">
                Infrastructure{'\n'}Report Insight
              </h3>
            </div>
            <div className="mt-12 flex items-end justify-between relative z-10">
              <div>
                <span className="block text-6xl font-black text-white tracking-tighter leading-none">{summary.total}</span>
                <span className="text-[10px] text-slate-400 font-black uppercase mt-2 block tracking-widest italic opacity-60">Confirmed Failures</span>
              </div>
              <Link href="/analytics" className="px-5 py-2.5 bg-blue-600 text-white text-xs font-black uppercase tracking-widest rounded-2xl hover:bg-blue-500 transition-all shadow-lg">
                분석 보기 →
              </Link>
            </div>
          </div>

          <div className="p-8 bg-slate-900 border border-slate-800 rounded-[2.5rem] hover:border-orange-500/30 transition-all group shadow-xl">
            <div className="w-12 h-12 bg-orange-500/10 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
              <ShoppingBag className="w-6 h-6 text-orange-500" />
            </div>
            <span className="text-6xl font-black text-white tracking-tighter">{summary.uniqueShops}</span>
            <p className="text-xs text-slate-400 font-black uppercase mt-3 tracking-widest">Monitored Shops</p>
          </div>

          <div className="p-8 bg-blue-600 rounded-[2.5rem] shadow-xl flex flex-col justify-between relative overflow-hidden group border border-white/10">
            <div className="absolute -bottom-8 -right-8 opacity-10 group-hover:rotate-12 transition-transform duration-700">
              <Terminal className="w-40 h-40 text-white" />
            </div>
            <span className="text-2xl font-black text-white tracking-tight leading-7 relative z-10">
              Last Sync{'\n'}Event
            </span>
            <p className="text-sm font-mono text-blue-100 font-bold mt-4 relative z-10 break-all">
              {summary.latestError || 'N/A'}
            </p>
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
          </div>

          {/* 최근 활동 피드 */}
          <ActivityFeed />

          {/* 장애 테이블 */}
          <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-[3rem] overflow-hidden shadow-2xl">
            <div className="p-8 border-b border-slate-800">
              <h3 className="text-xl font-black text-white tracking-tight">Incident Feed</h3>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                클릭하여 원본 메시지 확인
              </p>
            </div>
            <FailureTable failures={failures} />
          </div>
        </section>
      </div>
    </div>
  );
}
