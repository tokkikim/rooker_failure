'use client';

import React, { useState, useMemo } from 'react';
import { Failure } from '@/lib/db';
import { ChevronDown, ChevronUp, Terminal, Code, Info, Search, X } from 'lucide-react';

const ERROR_COLORS: Record<string, string> = {
  '카메라': 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  '프린터': 'text-orange-400 bg-orange-500/10 border-orange-500/20',
  '카드': 'text-purple-400 bg-purple-500/10 border-purple-500/20',
  'Connected': 'text-green-400 bg-green-500/10 border-green-500/20',
  'Exception': 'text-red-400 bg-red-500/10 border-red-500/20',
};

function getErrorColor(content: string) {
  for (const [key, cls] of Object.entries(ERROR_COLORS)) {
    if (content.includes(key)) return cls;
  }
  return 'text-red-400 bg-red-500/10 border-red-500/20';
}

interface Props {
  failures: Failure[];
  initialFilter?: string;
}

export default function FailureTable({ failures, initialFilter = '' }: Props) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [search, setSearch] = useState(initialFilter);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return failures;
    return failures.filter(f =>
      f.shop_name?.toLowerCase().includes(q) ||
      f.booth_name?.toLowerCase().includes(q) ||
      f.device_name?.toLowerCase().includes(q) ||
      f.error_content?.toLowerCase().includes(q) ||
      f.date?.includes(q)
    );
  }, [failures, search]);

  const formatJson = (jsonStr?: string) => {
    if (!jsonStr) return 'No raw log available';
    try { return JSON.stringify(JSON.parse(jsonStr), null, 2); }
    catch { return jsonStr; }
  };

  return (
    <div>
      {/* Search Bar */}
      <div className="p-6 border-b border-slate-800 flex gap-3 items-center">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="매장명, 부스, 기기, 오류 내용으로 검색..."
            className="w-full bg-slate-950 border border-slate-800 rounded-2xl pl-11 pr-10 py-3 text-sm text-slate-300 focus:outline-none focus:border-blue-500 transition-all placeholder:text-slate-600"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-600 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <span className="text-xs text-slate-500 font-bold whitespace-nowrap">
          {filtered.length} / {failures.length} 건
        </span>
      </div>

      <div className="overflow-x-auto max-h-[800px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-slate-900/95 backdrop-blur-md text-[10px] uppercase font-black text-slate-500 tracking-[0.2em] border-b border-slate-800 z-20">
            <tr>
              <th className="px-8 py-5">매장 / 부스</th>
              <th className="px-8 py-5 text-center">날짜 / 시간</th>
              <th className="px-8 py-5">오류 내용</th>
              <th className="px-4 py-5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/50">
            {filtered.map((f) => {
              const isExpanded = expandedId === f.id;
              const errColor = getErrorColor(f.error_content);
              return (
                <React.Fragment key={f.id}>
                  <tr
                    className={`group hover:bg-white/[0.02] transition-all cursor-pointer ${isExpanded ? 'bg-white/[0.03]' : ''}`}
                    onClick={() => setExpandedId(isExpanded ? null : f.id)}
                  >
                    <td className="px-8 py-6">
                      <div className="flex flex-col gap-1.5">
                        <span className="text-sm font-black text-white/90 group-hover:text-blue-400 transition-colors uppercase tracking-tighter leading-none">
                          {f.shop_name}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 bg-slate-800 rounded text-[9px] font-black text-slate-500 uppercase tracking-widest self-start border border-slate-700/50">
                          {f.booth_name || '—'}
                        </span>
                      </div>
                    </td>
                    <td className="px-8 py-6 whitespace-nowrap">
                      <div className="flex flex-col items-center gap-1 font-mono text-center">
                        <span className="text-xs font-black text-slate-300">{f.date}</span>
                        <span className="text-[10px] text-slate-600 font-bold">{f.time}</span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className={`px-4 py-3 rounded-2xl border max-w-sm ${errColor} bg-opacity-5`}>
                        <p className="text-xs leading-relaxed font-semibold line-clamp-2">
                          {f.error_content}
                        </p>
                        <span className="text-[9px] font-mono opacity-60 mt-1 block">{f.device_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-6 text-center">
                      <div className="text-slate-700 group-hover:text-blue-400 transition-colors">
                        {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </div>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="bg-slate-950/80">
                      <td colSpan={4} className="p-0 border-b border-blue-500/20">
                        <div className="p-8 space-y-4 animate-in slide-in-from-top-2 duration-200">
                          <div className="flex items-center gap-3">
                            <div className="p-2 bg-blue-500/10 rounded-lg">
                              <Terminal className="w-4 h-4 text-blue-500" />
                            </div>
                            <h4 className="text-xs font-black uppercase tracking-widest text-slate-400">Raw Message Payload</h4>
                            <div className="h-px flex-1 bg-slate-800/50" />
                          </div>
                          <div className="p-6 bg-[#0a0c12] border border-slate-800 rounded-3xl max-h-[500px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
                            <pre className="text-[11px] font-mono leading-relaxed text-blue-100/70 whitespace-pre-wrap break-all">
                              {formatJson(f.raw_json)}
                            </pre>
                          </div>
                          <div className="flex gap-3 flex-wrap">
                            <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/50 border border-slate-800 rounded-xl">
                              <Info className="w-3 h-3 text-slate-600" />
                              <span className="text-[9px] font-bold text-slate-500 uppercase">Slack Raw Relay</span>
                            </div>
                            <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/50 border border-slate-800 rounded-xl">
                              <Code className="w-3 h-3 text-slate-600" />
                              <span className="text-[9px] font-bold text-slate-500 uppercase">ID: {f.id}</span>
                            </div>
                            <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/50 border border-slate-800 rounded-xl">
                              <span className="text-[9px] font-bold text-slate-500 uppercase">{f.device_info}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="py-20 text-center text-slate-600 font-black uppercase tracking-widest text-sm">
                  검색 결과 없음
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
