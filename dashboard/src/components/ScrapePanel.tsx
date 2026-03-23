'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface Channel { name: string; url: string; }
interface LogLine { type: string; msg: string; }
interface ScrapeStatus {
  running: boolean;
  startedAt: string | null;
  channelUrl: string | null;
  logs: LogLine[];
}

function formatLastUpdated(iso: string | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  const now = new Date();
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const abs = `${d.getFullYear()}.${pad(d.getMonth()+1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (diff < 60) return `${abs} (방금 전)`;
  if (diff < 3600) return `${abs} (${Math.floor(diff/60)}분 전)`;
  if (diff < 86400) return `${abs} (${Math.floor(diff/3600)}시간 전)`;
  return `${abs} (${Math.floor(diff/86400)}일 전)`;
}

function logColor(type: string) {
  if (type === 'error') return 'text-red-400';
  if (type === 'warn') return 'text-yellow-400';
  if (type === 'info') return 'text-blue-400';
  if (type === 'extract') return 'text-emerald-400';
  if (type === 'done') return 'text-emerald-300 font-semibold';
  return 'text-slate-300';
}

export default function ScrapePanel() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selected, setSelected] = useState('');
  const [lastUpdated, setLastUpdated] = useState<string | undefined>();
  const [status, setStatus] = useState<ScrapeStatus>({ running: false, startedAt: null, channelUrl: null, logs: [] });
  const [open, setOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const readerRef = useRef<ReadableStreamDefaultReader | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // 로그 자동 스크롤
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [status.logs]);

  // 페이지 이탈 경고
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (status.running) {
        e.preventDefault();
        e.returnValue = '크롤링이 진행 중입니다. 페이지를 떠나도 백그라운드에서 계속 실행됩니다.';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [status.running]);

  // 초기 상태 조회 + 설정 로드
  useEffect(() => {
    Promise.all([
      fetch('/api/scrape').then(r => r.json()),
      fetch('/api/config').then(r => r.json()),
    ]).then(([scrapeStatus, config]) => {
      setStatus(scrapeStatus);
      setChannels(config.channels || []);
      if (config.channels?.length > 0) setSelected(config.channels[0].url);
      setLastUpdated(config.last_updated);

      // 서버에서 이미 실행 중이면 SSE 재연결
      if (scrapeStatus.running) {
        setOpen(true);
        connectSSE(scrapeStatus.channelUrl);
      }
    });
  }, []);

  // 폴링으로 상태 동기화 (SSE 끊긴 후 백업)
  const startPolling = useCallback(() => {
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      const s: ScrapeStatus = await fetch('/api/scrape').then(r => r.json());
      setStatus(s);
      if (!s.running) {
        clearInterval(pollRef.current!);
        pollRef.current = null;
        if (s.logs.some(l => l.type === 'done')) {
          fetch('/api/config').then(r => r.json()).then(d => setLastUpdated(d.last_updated));
        }
      }
    }, 2000);
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }, []);

  // SSE 연결
  const connectSSE = useCallback(async (channelUrl: string | null, body?: object) => {
    // 기존 reader 정리
    try { await readerRef.current?.cancel(); } catch {}

    const method = body ? 'POST' : 'GET';
    const res = body
      ? await fetch('/api/scrape', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      : null;

    // POST가 409면 이미 실행 중 → 폴링으로 전환
    if (res && res.status === 409) { startPolling(); return; }
    // POST가 실패면 종료
    if (res && !res.ok) { setStatus(s => ({ ...s, running: false })); return; }

    const response = res ?? await fetch('/api/scrape'); // GET은 상태 JSON이므로 SSE 재연결은 POST만
    if (!response.body) { startPolling(); return; }

    const reader = response.body.getReader();
    readerRef.current = reader;
    const decoder = new TextDecoder();
    let buf = '';

    stopPolling();

    const read = async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const parts = buf.split('\n\n');
          buf = parts.pop() || '';
          for (const part of parts) {
            const raw = part.replace(/^data: /, '').trim();
            if (!raw) continue;
            try {
              const entry: LogLine = JSON.parse(raw);
              setStatus(s => ({ ...s, running: entry.type !== 'done' && entry.type !== 'error', logs: [...s.logs, entry] }));
              if (entry.type === 'done') {
                fetch('/api/config').then(r => r.json()).then(d => setLastUpdated(d.last_updated));
              }
            } catch {}
          }
        }
      } catch {
        // SSE 끊김 → 폴링으로 전환
        startPolling();
      } finally {
        readerRef.current = null;
      }
    };
    read();
  }, [startPolling, stopPolling]);

  const startScrape = async () => {
    if (status.running || !selected) return;
    setStatus({ running: true, startedAt: new Date().toISOString(), channelUrl: selected, logs: [] });
    setOpen(true);
    await connectSSE(selected, { channelUrl: selected });
  };

  const stopScrape = async () => {
    setStopping(true);
    await fetch('/api/scrape', { method: 'DELETE' });
    setStopping(false);
    setStatus(s => ({ ...s, running: false }));
    stopPolling();
  };

  if (channels.length === 0) {
    return (
      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5 flex items-center justify-between">
        <p className="text-slate-400 text-sm">크롤링 채널이 설정되지 않았습니다.</p>
        <a href="/settings" className="text-blue-400 text-sm hover:underline">설정하기 →</a>
      </div>
    );
  }

  const isDone = status.logs.some(l => l.type === 'done');
  const hasError = status.logs.some(l => l.type === 'error');

  return (
    <div className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden">
      <div className="p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-white font-semibold text-sm">슬랙 데이터 수동 갱신</h3>
            {status.running && (
              <span className="flex items-center gap-1 text-xs text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-pulse" />
                수집 중
              </span>
            )}
          </div>
          <p className="text-slate-400 text-xs mt-0.5">채널을 선택하고 크롤링을 시작하면 최신 메시지를 수집합니다.</p>
          {lastUpdated && !status.running && (
            <p className="text-slate-500 text-xs mt-1">
              마지막 갱신: <span className="text-slate-400">{formatLastUpdated(lastUpdated)}</span>
            </p>
          )}
          {status.running && status.startedAt && (
            <p className="text-blue-400/70 text-xs mt-1">
              시작: {new Date(status.startedAt).toLocaleTimeString('ko-KR')}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={selected}
            onChange={e => setSelected(e.target.value)}
            disabled={status.running}
            className="flex-1 sm:flex-none bg-slate-800 border border-slate-700 text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500 disabled:opacity-50"
          >
            {channels.map(ch => <option key={ch.url} value={ch.url}>{ch.name}</option>)}
          </select>

          {status.running ? (
            <button
              onClick={stopScrape}
              disabled={stopping}
              className="bg-red-600/80 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors whitespace-nowrap"
            >
              {stopping ? '중단 중...' : '중단'}
            </button>
          ) : (
            <button
              onClick={startScrape}
              disabled={!selected}
              className="bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-medium px-5 py-2 rounded-lg transition-colors whitespace-nowrap"
            >
              크롤링 시작
            </button>
          )}

          {status.logs.length > 0 && (
            <button
              onClick={() => setOpen(o => !o)}
              className="text-slate-400 hover:text-slate-200 text-xs px-3 py-2 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              {open ? '로그 닫기' : '로그 보기'}
            </button>
          )}
        </div>
      </div>

      {open && status.logs.length > 0 && (
        <div
          ref={logRef}
          className="border-t border-slate-800 bg-black/40 px-5 py-4 h-64 overflow-y-auto font-mono"
        >
          {status.logs.map((l, i) => (
            <div key={i} className={`text-xs leading-5 ${logColor(l.type)}`}>{l.msg}</div>
          ))}
          {status.running && <div className="text-slate-500 text-xs animate-pulse">▌</div>}
          {(isDone || hasError) && !status.running && (
            <div className="mt-3 pt-3 border-t border-slate-700 flex gap-3">
              {isDone && (
                <button
                  onClick={() => window.location.reload()}
                  className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-4 py-1.5 rounded-lg transition-colors"
                >
                  페이지 새로고침
                </button>
              )}
              <button
                onClick={() => setStatus(s => ({ ...s, logs: [] }))}
                className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded-lg hover:bg-slate-700 transition-colors"
              >
                로그 지우기
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
