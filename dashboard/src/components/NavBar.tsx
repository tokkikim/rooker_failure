'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, BarChart3, Home, Settings, TrendingDown } from 'lucide-react';

const links = [
  { href: '/', label: 'Overview', icon: Home },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/analytics/compare', label: '개선 추적', icon: TrendingDown },
  { href: '/settings', label: '설정', icon: Settings },
];

export default function NavBar() {
  const pathname = usePathname();
  return (
    <header className="flex items-center justify-between border-b border-white/10 pb-8">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg border border-blue-400/20">
          <Activity className="w-7 h-7 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-black tracking-tighter text-white">System Monitor</h1>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Global Network Active</p>
          </div>
        </div>
      </div>
      <nav className="flex items-center gap-2">
        {links.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all border ${
                active
                  ? 'bg-blue-600 text-white border-blue-500 shadow-lg'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
