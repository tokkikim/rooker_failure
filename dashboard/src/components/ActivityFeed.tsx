import Link from 'next/link';
import { getRecentActions } from '@/lib/db';
import { MessageSquare, RotateCcw, FileText, User, Activity } from 'lucide-react';
import type { ActionLog } from '@/lib/db';

const ACTION_CONFIG: Record<string, { icon: React.ElementType; color: string; label: string }> = {
  status_change: { icon: RotateCcw,      color: 'text-blue-400',   label: '상태 변경' },
  note_added:    { icon: FileText,        color: 'text-yellow-400', label: '메모' },
  assigned:      { icon: User,            color: 'text-purple-400', label: '담당 지정' },
  comment:       { icon: MessageSquare,   color: 'text-green-400',  label: '코멘트' },
};

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '방금';
  if (mins < 60) return `${mins}분 전`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

function describeAction(log: ActionLog): string {
  switch (log.action_type) {
    case 'status_change': return `${log.old_value || '신규'} → ${log.new_value}`;
    case 'note_added':    return log.new_value.slice(0, 40) + (log.new_value.length > 40 ? '…' : '');
    case 'assigned':      return log.new_value || '담당자 해제';
    case 'comment':       return log.new_value.slice(0, 40) + (log.new_value.length > 40 ? '…' : '');
    default:              return log.new_value.slice(0, 40);
  }
}

export default function ActivityFeed() {
  const actions = getRecentActions(12);

  if (actions.length === 0) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-2">
        <h2 className="text-sm font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2">
          <Activity className="w-4 h-4" /> 최근 활동
        </h2>
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-lg">
        <div className="divide-y divide-slate-800/50">
          {actions.map(log => {
            const cfg = ACTION_CONFIG[log.action_type] ?? ACTION_CONFIG.comment;
            const Icon = cfg.icon;
            return (
              <div key={log.id} className="px-5 py-3 flex gap-3 items-start hover:bg-white/[0.02] transition-colors">
                <div className={`mt-0.5 p-1.5 rounded-lg bg-slate-950 border border-slate-800 shrink-0 ${cfg.color}`}>
                  <Icon className="w-3 h-3" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="text-[10px] font-black text-slate-300 truncate max-w-[120px]">
                      {log.shop_name}
                    </span>
                    <span className={`text-[9px] font-bold uppercase ${cfg.color} shrink-0`}>{cfg.label}</span>
                    <span className="text-[9px] text-slate-600 ml-auto shrink-0">{relativeTime(log.created_at)}</span>
                  </div>
                  <p className="text-[10px] text-slate-500 truncate">{describeAction(log)}</p>
                  <p className="text-[9px] text-slate-700 mt-0.5">by {log.actor}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
