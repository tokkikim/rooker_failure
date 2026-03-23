'use client';

import { useEffect, useState } from 'react';
import NavBar from '@/components/NavBar';

interface Channel {
  name: string;
  url: string;
}

interface Config {
  channels: Channel[];
  max_iterations: number;
  load_wait: number;
  python_cmd: string;
  headless: boolean;
}

export default function SettingsPage() {
  const [config, setConfig] = useState<Config>({
    channels: [],
    max_iterations: 100,
    load_wait: 2.5,
    python_cmd: 'python',
    headless: true,
  });
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/config').then(r => r.json()).then(data => {
      setConfig(data);
      setLoading(false);
    });
  }, []);

  const save = async (updated: Config) => {
    await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
    setConfig(updated);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const addChannel = () => {
    if (!newName.trim() || !newUrl.trim()) return;
    const updated = { ...config, channels: [...config.channels, { name: newName.trim(), url: newUrl.trim() }] };
    save(updated);
    setNewName('');
    setNewUrl('');
  };

  const removeChannel = (i: number) => {
    const updated = { ...config, channels: config.channels.filter((_, idx) => idx !== i) };
    save(updated);
  };

  if (loading) return (
    <div className="min-h-screen bg-[#0a0f1e]">
      <NavBar />
      <div className="flex items-center justify-center h-64 text-slate-400">로딩 중...</div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0a0f1e]">
      <NavBar />
      <div className="max-w-2xl mx-auto p-8 space-y-8">
        <h1 className="text-2xl font-bold text-white">크롤링 설정</h1>

        {/* 채널 목록 */}
        <section className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-200">슬랙 채널</h2>

          {config.channels.length === 0 && (
            <p className="text-slate-500 text-sm">등록된 채널이 없습니다. 아래에서 추가하세요.</p>
          )}

          <div className="space-y-2">
            {config.channels.map((ch, i) => (
              <div key={i} className="flex items-center gap-3 bg-slate-800/50 rounded-xl p-3">
                <div className="flex-1 min-w-0">
                  <p className="text-white font-medium text-sm">{ch.name}</p>
                  <p className="text-slate-400 text-xs truncate">{ch.url}</p>
                </div>
                <button
                  onClick={() => removeChannel(i)}
                  className="text-red-400 hover:text-red-300 text-xs px-3 py-1 rounded-lg hover:bg-red-500/10 transition-colors"
                >
                  삭제
                </button>
              </div>
            ))}
          </div>

          {/* 채널 추가 */}
          <div className="border-t border-slate-700 pt-4 space-y-3">
            <p className="text-sm text-slate-400 font-medium">채널 추가</p>
            <input
              type="text"
              placeholder="채널 이름 (예: 장애알림)"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
            <input
              type="text"
              placeholder="Slack 채널 URL (https://app.slack.com/client/...)"
              value={newUrl}
              onChange={e => setNewUrl(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              onClick={addChannel}
              disabled={!newName.trim() || !newUrl.trim()}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-medium py-2 rounded-lg transition-colors"
            >
              채널 추가
            </button>
          </div>
        </section>

        {/* 고급 설정 */}
        <section className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-200">고급 설정</h2>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-300 font-medium">헤드리스 모드</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  백그라운드 실행 (세션 파일 있을 때만 작동). 세션 없으면 자동으로 창 표시.
                </p>
              </div>
              <button
                onClick={() => setConfig({ ...config, headless: !config.headless })}
                className={`relative w-12 h-6 rounded-full transition-colors ${config.headless ? 'bg-blue-600' : 'bg-slate-600'}`}
              >
                <span className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${config.headless ? 'translate-x-7' : 'translate-x-1'}`} />
              </button>
            </div>

            <div>
              <label className="text-sm text-slate-400 block mb-1">Python 실행 명령어</label>
              <input
                type="text"
                value={config.python_cmd}
                onChange={e => setConfig({ ...config, python_cmd: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-white text-sm focus:outline-none focus:border-blue-500"
              />
              <p className="text-xs text-slate-500 mt-1">예: python, python3, C:\Python311\python.exe</p>
            </div>

            <div>
              <label className="text-sm text-slate-400 block mb-1">
                최대 반복 횟수: <span className="text-white">{config.max_iterations}회</span>
              </label>
              <input
                type="range" min={10} max={500} step={10}
                value={config.max_iterations}
                onChange={e => setConfig({ ...config, max_iterations: Number(e.target.value) })}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-slate-500 mt-1">
                <span>10 (빠름)</span><span>500 (전체)</span>
              </div>
            </div>

            <div>
              <label className="text-sm text-slate-400 block mb-1">
                로딩 대기 시간: <span className="text-white">{config.load_wait}초</span>
              </label>
              <input
                type="range" min={1} max={5} step={0.5}
                value={config.load_wait}
                onChange={e => setConfig({ ...config, load_wait: Number(e.target.value) })}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-slate-500 mt-1">
                <span>1초 (빠름)</span><span>5초 (안정)</span>
              </div>
            </div>
          </div>

          <button
            onClick={() => save(config)}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium py-2 rounded-lg transition-colors"
          >
            {saved ? '✅ 저장됨' : '설정 저장'}
          </button>
        </section>
      </div>
    </div>
  );
}
