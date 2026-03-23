'use client';

import { useEffect, useState } from 'react';
import type { HistoryEntry } from '@/lib/history';

function formatDuration(sec: number) {
  if (sec < 60) return `${sec}초`;
  return `${Math.floor(sec / 60)}분 ${sec % 60}초`;
}

function formatDate(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth()+1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const STATUS_STYLE: Record<string, string> = {
  success: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  error:   'bg-red-500/10 text-red-400 border-red-500/20',
  cancelled: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
};
const STATUS_LABEL: Record<string, string> = {
  success: '✅ 성공',
  error:   '❌ 실패',
  cancelled: '⛔ 중단',
};

export default function ScrapeHistory({ refreshTrigger }: { refreshTrigger?: number }) {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = () =>
    fetch('/api/history').then(r => r.json()).then(setHistory);

  useEffect(() => { load(); }, [refreshTrigger]);

  if (history.length === 0) return null;

  return (
    <div className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
        <h3 className="text-white font-semibold text-sm">크롤링 이력</h3>
        <span className="text-slate-500 text-xs">{history.length}건</span>
      </div>

      <div className="divide-y divide-slate-800">
        {history.map(entry => (
          <div key={entry.id}>
            <button
              onClick={() => setExpanded(e => e === entry.id ? null : entry.id)}
              className="w-full px-5 py-3 flex items-center gap-4 hover:bg-slate-800/30 transition-colors text-left"
            >
              {/* 상태 배지 */}
              <span className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${STATUS_STYLE[entry.status]}`}>
                {STATUS_LABEL[entry.status]}
              </span>

              {/* 날짜/채널 */}
              <div className="flex-1 min-w-0">
                <p className="text-slate-200 text-xs font-medium">{formatDate(entry.startedAt)}</p>
                <p className="text-slate-500 text-xs truncate">{entry.channelName}</p>
              </div>

              {/* 결과 요약 */}
              {entry.status === 'success' && (
                <div className="text-right hidden sm:block">
                  <p className="text-emerald-400 text-xs font-medium">+{entry.failureNew}건</p>
                  <p className="text-slate-500 text-xs">누적 {entry.totalFailures}건</p>
                </div>
              )}
              {entry.status === 'error' && entry.errorMessage && (
                <p className="text-red-400 text-xs truncate max-w-[180px] hidden sm:block">{entry.errorMessage}</p>
              )}

              {/* 소요 시간 */}
              <span className="text-slate-500 text-xs whitespace-nowrap">{formatDuration(entry.durationSec)}</span>

              {/* 토글 화살표 */}
              <span className="text-slate-600 text-xs">{expanded === entry.id ? '▲' : '▼'}</span>
            </button>

            {/* 상세 펼치기 */}
            {expanded === entry.id && (
              <div className="px-5 py-4 bg-black/20 border-t border-slate-800/50 text-xs space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-slate-800/50 rounded-lg p-3">
                    <p className="text-slate-500">시작</p>
                    <p className="text-slate-200 mt-1">{formatDate(entry.startedAt)}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-3">
                    <p className="text-slate-500">완료</p>
                    <p className="text-slate-200 mt-1">{formatDate(entry.finishedAt)}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-3">
                    <p className="text-slate-500">신규 수집</p>
                    <p className="text-slate-200 mt-1">메시지 {entry.rawNew}건</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-3">
                    <p className="text-slate-500">장애 신규/누적</p>
                    <p className="text-slate-200 mt-1">{entry.failureNew}건 / {entry.totalFailures}건</p>
                  </div>
                </div>
                {entry.errorMessage && (
                  <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-3 text-red-400">
                    {entry.errorMessage}
                  </div>
                )}
                <p className="text-slate-600 truncate">채널: {entry.channelUrl}</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
