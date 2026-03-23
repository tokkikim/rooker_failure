'use client';

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';

interface Props {
  data: { date: string; count: number }[];
}

const today = new Date().toISOString().split('T')[0];

export default function WeeklyMiniChart({ data }: Props) {
  const max = Math.max(...data.map(d => d.count), 1);

  return (
    <ResponsiveContainer width="100%" height={90}>
      <BarChart data={data} margin={{ top: 4, right: 0, left: -32, bottom: 0 }} barCategoryGap="20%">
        <XAxis
          dataKey="date"
          tickFormatter={d => d.slice(5)}
          tick={{ fill: '#475569', fontSize: 9, fontWeight: 700 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis hide domain={[0, max]} />
        <Tooltip
          contentStyle={{ background: '#1e293b', border: '1px solid #475569', borderRadius: 10, fontSize: 12 }}
          labelStyle={{ color: '#94a3b8', fontWeight: 700 }}
          itemStyle={{ color: '#f1f5f9', fontWeight: 900 }}
          formatter={(v) => [v, '장애']}
          labelFormatter={l => l}
          cursor={{ fill: 'rgba(255,255,255,0.06)' }}
        />
        <Bar dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={28}>
          {data.map((d) => (
            <Cell
              key={d.date}
              fill={d.count === 0 ? '#1e293b' : d.date === today ? '#60a5fa' : '#3b82f6'}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
