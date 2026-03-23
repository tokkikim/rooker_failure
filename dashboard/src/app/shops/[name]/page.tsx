import { getShopDetail, getFailuresByShop } from '@/lib/db';
import NavBar from '@/components/NavBar';
import FailureTable from '@/components/FailureTable';
import { notFound } from 'next/navigation';
import { ArrowLeft, Building2, Cpu, LayoutGrid } from 'lucide-react';
import Link from 'next/link';

interface Props {
  params: { name: string };
}

const COLORS = ['#3b82f6', '#f97316', '#a855f7', '#22c55e', '#ef4444', '#eab308'];

export default async function ShopDetailPage({ params }: Props) {
  const shopName = decodeURIComponent(params.name);
  const { stat, errorTypes, booths } = getShopDetail(shopName);
  const failures = getFailuresByShop(shopName);

  if (!stat) notFound();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 font-sans">
      <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-8">
        <NavBar />

        {/* 뒤로가기 + 제목 */}
        <div className="flex items-center gap-4">
          <Link href="/analytics" className="p-2.5 bg-slate-900 border border-slate-800 rounded-xl hover:bg-slate-800 transition-all">
            <ArrowLeft className="w-4 h-4 text-slate-400" />
          </Link>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">Shop Detail</p>
            <h2 className="text-2xl font-black tracking-tighter text-white">{shopName}</h2>
          </div>
        </div>

        {/* 요약 카드 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { icon: Building2, label: '총 장애 건수', value: stat.total, color: 'text-white' },
            { icon: LayoutGrid, label: '부스 수', value: stat.boothCount, color: 'text-orange-400' },
            { icon: Cpu, label: '기기 수', value: stat.deviceCount, color: 'text-blue-400' },
            { icon: Building2, label: '최근 날짜', value: stat.lastDate || '—', color: 'text-green-400' },
          ].map(({ icon: Icon, label, value, color }) => (
            <div key={label} className="p-6 bg-slate-900 border border-slate-800 rounded-3xl">
              <div className="w-8 h-8 bg-slate-800 rounded-xl flex items-center justify-center mb-4">
                <Icon className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">{label}</p>
              <p className={`text-2xl font-black ${color} tracking-tighter`}>{value}</p>
            </div>
          ))}
        </div>

        {/* 오류 유형 + 부스별 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 오류 유형 */}
          <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl">
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-6">오류 유형</h3>
            <div className="space-y-3">
              {errorTypes.map((e, i) => (
                <div key={e.type} className="flex items-center gap-3">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                  <span className="text-xs font-bold text-slate-300 flex-1">{e.type}</span>
                  <div className="w-24 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${(e.count / stat.total) * 100}%`, background: COLORS[i % COLORS.length] }} />
                  </div>
                  <span className="text-xs font-black text-white w-8 text-right">{e.count}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 부스별 */}
          <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl">
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-6">부스별 장애</h3>
            <div className="space-y-3">
              {booths.map((b) => (
                <div key={b.booth_name} className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-300 flex-1 truncate">{b.booth_name || '—'}</span>
                  <div className="w-24 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${(b.count / stat.total) * 100}%` }} />
                  </div>
                  <span className="text-xs font-black text-white w-8 text-right">{b.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 장애 목록 */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
          <div className="p-6 border-b border-slate-800">
            <h3 className="text-sm font-black text-white">장애 이력 ({failures.length}건)</h3>
          </div>
          <FailureTable failures={failures} />
        </div>

      </div>
    </div>
  );
}
