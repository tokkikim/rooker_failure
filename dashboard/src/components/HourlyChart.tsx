'use client';

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { HourlyStat } from '@/lib/db';

interface Props { data: HourlyStat[] }

export default function HourlyChart({ data }: Props) {
  const max = Math.max(...data.map(d => d.count), 1);
  return (
    <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl">
      <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-2">시간대별 장애 발생</h3>
      <p className="text-[10px] text-slate-600 mb-6">언제 장애가 집중되는지 확인</p>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
          <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#475569' }} tickLine={false} axisLine={false}
            interval={2} />
          <YAxis tick={{ fontSize: 9, fill: '#475569' }} tickLine={false} axisLine={false} />
          <Tooltip
            contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 10, fontSize: 11 }}
            cursor={{ fill: 'rgba(255,255,255,0.03)' }}
            formatter={(v) => [`${v}건`, '장애']}
          />
          <Bar dataKey="count" radius={[4, 4, 0, 0]}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.count === max ? '#3b82f6' : d.count > max * 0.5 ? '#1d4ed8' : '#1e293b'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
