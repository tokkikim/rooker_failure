'use client';

import { useState } from 'react';
import { MessageSquare, RotateCcw, FileText, User } from 'lucide-react';
import type { ActionLog } from '@/lib/db';

const ACTION_CONFIG: Record<string, { icon: React.ElementType; label: string; color: string }> = {
  status_change: { icon: RotateCcw, label: '상태 변경', color: 'text-blue-400' },
  note_added:    { icon: FileText,  label: '메모 수정', color: 'text-yellow-400' },
  assigned:      { icon: User,      label: '담당자 지정', color: 'text-purple-400' },
  comment:       { icon: MessageSquare, label: '코멘트', color: 'text-green-400' },
};

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '방금 전';
  if (mins < 60) return `${mins}분 전`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

function describeAction(log: ActionLog): string {
  switch (log.action_type) {
    case 'status_change':
      return `${log.old_value || '신규'} → ${log.new_value}`;
    case 'note_added':
      return log.new_value.length > 60 ? log.new_value.slice(0, 60) + '…' : log.new_value;
    case 'assigned':
      return log.new_value ? `${log.new_value}에게 할당` : '담당자 해제';
    case 'comment':
      return log.new_value.length > 80 ? log.new_value.slice(0, 80) + '…' : log.new_value;
    default:
      return log.new_value;
  }
}

interface Props {
  failureId: number;
  initialLogs: ActionLog[];
  actor?: string;
}

export default function ActionTimeline({ failureId, initialLogs, actor }: Props) {
  const [logs, setLogs] = useState<ActionLog[]>(initialLogs);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  async function addComment() {
    const text = comment.trim();
    if (!text) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/failures/${failureId}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: text, actor: actor || '익명' }),
      });
      if (res.ok) {
        // 최신 로그 다시 불러오기
        const updated = await fetch(`/api/failures/${failureId}/actions`).then(r => r.json());
        setLogs(updated);
        setComment('');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-500">조치 이력</h5>

      {/* 코멘트 입력 */}
      <div className="flex gap-2">
        <input
          type="text"
          value={comment}
          onChange={e => setComment(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addComment(); } }}
          placeholder="코멘트 추가..."
          className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500 placeholder:text-slate-600"
        />
        <button
          onClick={addComment}
          disabled={saving || !comment.trim()}
          className="px-3 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-black rounded-xl transition-all"
        >
          {saving ? '…' : '추가'}
        </button>
      </div>

      {/* 타임라인 */}
      {logs.length === 0 ? (
        <p className="text-[10px] text-slate-600 italic">조치 이력 없음</p>
      ) : (
        <div className="space-y-2 max-h-48 overflow-y-auto">
          {logs.map(log => {
            const cfg = ACTION_CONFIG[log.action_type] ?? ACTION_CONFIG.comment;
            const Icon = cfg.icon;
            return (
              <div key={log.id} className="flex gap-2.5 items-start">
                <div className={`mt-0.5 p-1 rounded-lg bg-slate-900 border border-slate-800 shrink-0 ${cfg.color}`}>
                  <Icon className="w-3 h-3" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-black text-slate-400">{log.actor}</span>
                    <span className={`text-[9px] font-bold uppercase ${cfg.color}`}>{cfg.label}</span>
                    <span className="text-[9px] text-slate-600 ml-auto">{relativeTime(log.created_at)}</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5 break-words">{describeAction(log)}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
