'use client';

import { useEffect, useState } from 'react';
import NavBar from '@/components/NavBar';
import { Plus, X, Save, ChevronDown, ChevronUp } from 'lucide-react';

interface Channel { name: string; url: string; }
interface Config {
  channels: Channel[];
  max_iterations: number;
  load_wait: number;
  python_cmd: string;
  headless: boolean;
}
interface ErrorType { name: string; patterns: string[]; }

export default function SettingsPage() {
  const [config, setConfig] = useState<Config>({
    channels: [], max_iterations: 100, load_wait: 2.5, python_cmd: 'python', headless: true,
  });
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl]   = useState('');
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  // 오류 유형
  const [errorTypes, setErrorTypes] = useState<ErrorType[]>([]);
  const [etSaved, setEtSaved] = useState(false);
  const [etExpanded, setEtExpanded] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypePattern, setNewTypePattern] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/config').then(r => r.json()),
      fetch('/api/config/error-types').then(r => r.json()),
    ]).then(([cfg, et]) => {
      setConfig(cfg);
      setErrorTypes(et.types ?? []);
      setLoading(false);
    });
  }, []);

  const save = async (updated: Config) => {
    await fetch('/api/config', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
    setConfig(updated);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const saveErrorTypes = async (types: ErrorType[]) => {
    await fetch('/api/config/error-types', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ types }),
    });
    setEtSaved(true);
    setTimeout(() => setEtSaved(false), 2000);
  };

  const addChannel = () => {
    if (!newName.trim() || !newUrl.trim()) return;
    save({ ...config, channels: [...config.channels, { name: newName.trim(), url: newUrl.trim() }] });
    setNewName(''); setNewUrl('');
  };
  const removeChannel = (i: number) =>
    save({ ...config, channels: config.channels.filter((_, idx) => idx !== i) });

  const addErrorType = () => {
    if (!newTypeName.trim() || !newTypePattern.trim()) return;
    const updated = [...errorTypes, { name: newTypeName.trim(), patterns: [newTypePattern.trim()] }];
    setErrorTypes(updated);
    saveErrorTypes(updated);
    setNewTypeName(''); setNewTypePattern('');
  };
  const removeErrorType = (i: number) => {
    const updated = errorTypes.filter((_, idx) => idx !== i);
    setErrorTypes(updated);
    saveErrorTypes(updated);
  };
  const addPattern = (typeIdx: number, pattern: string) => {
    if (!pattern.trim()) return;
    const updated = errorTypes.map((et, i) =>
      i === typeIdx ? { ...et, patterns: [...et.patterns, pattern.trim()] } : et
    );
    setErrorTypes(updated);
    saveErrorTypes(updated);
  };
  const removePattern = (typeIdx: number, patIdx: number) => {
    const updated = errorTypes.map((et, i) =>
      i === typeIdx ? { ...et, patterns: et.patterns.filter((_, j) => j !== patIdx) } : et
    );
    setErrorTypes(updated);
    saveErrorTypes(updated);
  };

  if (loading) return (
    <div className="min-h-screen bg-slate-950">
      <div className="max-w-2xl mx-auto p-8"><NavBar /></div>
      <div className="flex items-center justify-center h-64 text-slate-400 text-sm">로딩 중...</div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 font-sans">
      <div className="max-w-2xl mx-auto p-4 md:p-8 space-y-8 pb-20">
        <NavBar />
        <h1 className="text-2xl font-black tracking-tighter text-white">설정</h1>

        {/* 채널 목록 */}
        <section className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4">
          <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">슬랙 채널</h2>
          {config.channels.length === 0 && (
            <p className="text-slate-600 text-sm">등록된 채널이 없습니다. 아래에서 추가하세요.</p>
          )}
          <div className="space-y-2">
            {config.channels.map((ch, i) => (
              <div key={i} className="flex items-center gap-3 bg-slate-800/50 rounded-2xl p-3">
                <div className="flex-1 min-w-0">
                  <p className="text-white font-black text-sm">{ch.name}</p>
                  <p className="text-slate-500 text-xs truncate">{ch.url}</p>
                </div>
                <button onClick={() => removeChannel(i)} className="text-red-400 hover:text-red-300 text-xs px-3 py-1 rounded-lg hover:bg-red-500/10 transition-colors">
                  삭제
                </button>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-800 pt-4 space-y-3">
            <p className="text-xs font-black uppercase tracking-widest text-slate-500">채널 추가</p>
            <input type="text" placeholder="채널 이름 (예: 장애알림)" value={newName} onChange={e => setNewName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-blue-500" />
            <input type="text" placeholder="Slack 채널 URL (https://app.slack.com/client/...)" value={newUrl} onChange={e => setNewUrl(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-blue-500" />
            <button onClick={addChannel} disabled={!newName.trim() || !newUrl.trim()}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-600 text-white text-sm font-black py-2 rounded-xl transition-colors">
              채널 추가
            </button>
          </div>
        </section>

        {/* 오류 유형 분류 */}
        <section className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
          <button
            onClick={() => setEtExpanded(v => !v)}
            className="w-full flex items-center justify-between p-6 text-left hover:bg-white/[0.02] transition-colors"
          >
            <div>
              <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">오류 유형 분류 규칙</h2>
              <p className="text-[10px] text-slate-600 mt-1">키워드 기반 자동 분류 규칙 — 변경 후 30초 내 반영</p>
            </div>
            <div className="flex items-center gap-2">
              {etSaved && <span className="text-[10px] font-black text-green-400 uppercase">저장됨</span>}
              {etExpanded ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
            </div>
          </button>

          {etExpanded && (
            <div className="px-6 pb-6 space-y-4 border-t border-slate-800">
              {/* 기존 유형들 */}
              <div className="space-y-3 pt-4">
                {errorTypes.map((et, ti) => (
                  <div key={ti} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-white">{et.name}</span>
                      <button onClick={() => removeErrorType(ti)} className="text-red-400 hover:text-red-300 text-[10px] px-2 py-1 rounded hover:bg-red-500/10 transition-colors">
                        유형 삭제
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {et.patterns.map((p, pi) => (
                        <div key={pi} className="flex items-center gap-1 px-2 py-1 bg-slate-800 border border-slate-700 rounded-lg group">
                          <span className="text-[10px] font-mono text-slate-300">{p}</span>
                          <button onClick={() => removePattern(ti, pi)} className="text-slate-600 hover:text-red-400 transition-colors ml-0.5">
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      <PatternInput onAdd={(p) => addPattern(ti, p)} />
                    </div>
                  </div>
                ))}
              </div>

              {/* 새 유형 추가 */}
              <div className="border-t border-slate-800 pt-4 space-y-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">새 유형 추가</p>
                <div className="flex gap-2">
                  <input type="text" placeholder="유형 이름 (예: 전원)" value={newTypeName} onChange={e => setNewTypeName(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500 placeholder:text-slate-600" />
                  <input type="text" placeholder="첫 번째 키워드" value={newTypePattern} onChange={e => setNewTypePattern(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') addErrorType(); }}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500 placeholder:text-slate-600" />
                  <button onClick={addErrorType} disabled={!newTypeName.trim() || !newTypePattern.trim()}
                    className="px-3 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-600 text-white rounded-xl transition-colors">
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 고급 설정 */}
        <section className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5">
          <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">고급 설정</h2>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-black text-slate-300">헤드리스 모드</p>
              <p className="text-xs text-slate-600 mt-0.5">백그라운드 실행. 세션 없으면 자동으로 창 표시.</p>
            </div>
            <button
              onClick={() => setConfig({ ...config, headless: !config.headless })}
              className={`relative w-12 h-6 rounded-full transition-colors ${config.headless ? 'bg-blue-600' : 'bg-slate-700'}`}
            >
              <span className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${config.headless ? 'translate-x-7' : 'translate-x-1'}`} />
            </button>
          </div>

          <div>
            <label className="text-xs font-black uppercase tracking-widest text-slate-500 block mb-2">Python 실행 명령어</label>
            <input type="text" value={config.python_cmd} onChange={e => setConfig({ ...config, python_cmd: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-white text-sm focus:outline-none focus:border-blue-500" />
            <p className="text-[10px] text-slate-600 mt-1">예: python, python3, C:\Python311\python.exe</p>
          </div>

          <div>
            <label className="text-xs font-black uppercase tracking-widest text-slate-500 block mb-2">
              최대 반복 횟수: <span className="text-white">{config.max_iterations}회</span>
            </label>
            <input type="range" min={10} max={500} step={10} value={config.max_iterations}
              onChange={e => setConfig({ ...config, max_iterations: Number(e.target.value) })} className="w-full" />
            <div className="flex justify-between text-[10px] text-slate-600 mt-1">
              <span>10 (빠름)</span><span>500 (전체)</span>
            </div>
          </div>

          <div>
            <label className="text-xs font-black uppercase tracking-widest text-slate-500 block mb-2">
              로딩 대기: <span className="text-white">{config.load_wait}초</span>
            </label>
            <input type="range" min={1} max={5} step={0.5} value={config.load_wait}
              onChange={e => setConfig({ ...config, load_wait: Number(e.target.value) })} className="w-full" />
            <div className="flex justify-between text-[10px] text-slate-600 mt-1">
              <span>1초 (빠름)</span><span>5초 (안정)</span>
            </div>
          </div>

          <button onClick={() => save(config)}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2">
            <Save className="w-4 h-4" />
            {saved ? '✅ 저장됨' : '설정 저장'}
          </button>
        </section>
      </div>
    </div>
  );
}

// 패턴 인라인 추가 입력
function PatternInput({ onAdd }: { onAdd: (p: string) => void }) {
  const [val, setVal] = useState('');
  return (
    <div className="flex items-center gap-1">
      <input
        type="text"
        value={val}
        onChange={e => setVal(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && val.trim()) { onAdd(val.trim()); setVal(''); } }}
        placeholder="+ 키워드"
        className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-slate-400 focus:outline-none focus:border-blue-500 placeholder:text-slate-700"
      />
      <button
        onClick={() => { if (val.trim()) { onAdd(val.trim()); setVal(''); } }}
        className="p-1 text-slate-600 hover:text-blue-400 transition-colors"
      >
        <Plus className="w-3 h-3" />
      </button>
    </div>
  );
}
