'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const STATUS_CONFIG: Record<string, { label: string; cls: string }> = {
  '신규':   { label: '신규',   cls: 'text-red-400 bg-red-500/10 border-red-500/30' },
  '확인중': { label: '확인중', cls: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30' },
  '조치완료': { label: '조치완료', cls: 'text-green-400 bg-green-500/10 border-green-500/30' },
  '종료':   { label: '종료',   cls: 'text-slate-500 bg-slate-800 border-slate-700' },
};
const STATUS_ORDER = ['신규', '확인중', '조치완료', '종료'];

interface Props {
  failureId: number;
  currentStatus: string;
  actor?: string;
}

export default function StatusBadge({ failureId, currentStatus, actor }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const status = currentStatus || '신규';
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG['신규'];

  async function changeStatus(newStatus: string) {
    if (newStatus === status) { setOpen(false); return; }
    setLoading(true);
    setOpen(false);
    try {
      await fetch(`/api/failures/${failureId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus, actor: actor || '익명' }),
      });
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative" onClick={e => e.stopPropagation()}>
      <button
        onClick={() => setOpen(o => !o)}
        disabled={loading}
        className={`px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${cfg.cls} ${loading ? 'opacity-50' : 'hover:opacity-80 cursor-pointer'}`}
      >
        {loading ? '…' : cfg.label}
      </button>
      {open && (
        <div className="absolute top-full mt-1 left-0 z-50 bg-slate-900 border border-slate-700 rounded-xl shadow-xl overflow-hidden min-w-[100px]">
          {STATUS_ORDER.map(s => {
            const c = STATUS_CONFIG[s];
            return (
              <button
                key={s}
                onClick={() => changeStatus(s)}
                className={`w-full px-3 py-2 text-left text-[10px] font-black uppercase tracking-widest transition-colors hover:bg-slate-800 ${s === status ? 'opacity-50 cursor-default' : ''} ${c.cls} border-0 bg-transparent`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
