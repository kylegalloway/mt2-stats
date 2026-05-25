import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';

interface HBarChartProps {
  data: { label: string; value: number }[];
  color?: string;
  colorFn?: (label: string, index: number) => string;
  valueFormatter?: (v: number) => string;
  height?: number;
}

export default function HBarChart({
  data,
  color = '#b56cff',
  colorFn,
  valueFormatter,
  height = 260,
}: HBarChartProps) {
  if (!data.length) return <div className="empty">No data</div>;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#28234a" horizontal={false} />
        <XAxis
          type="number"
          tick={{ fill: '#7268a0', fontSize: 11, fontFamily: 'JetBrains Mono' }}
          axisLine={false}
          tickLine={false}
          tickFormatter={valueFormatter}
        />
        <YAxis
          type="category"
          dataKey="label"
          tick={{ fill: '#ccc8d8', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          width={130}
        />
        <Tooltip
          contentStyle={{ background: '#1e1a35', border: '1px solid #342d5e', borderRadius: 6 }}
          labelStyle={{ color: '#d4a0ff' }}
          itemStyle={{ color: '#ccc8d8' }}
          formatter={valueFormatter ? (v: number) => [valueFormatter(v)] : undefined}
        />
        <Bar dataKey="value" radius={[0, 3, 3, 0]}>
          {data.map((entry, i) => {
            const c = colorFn ? colorFn(entry.label, i) : color;
            return <Cell key={i} fill={`${c}bb`} stroke={c} strokeWidth={1} />;
          })}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
