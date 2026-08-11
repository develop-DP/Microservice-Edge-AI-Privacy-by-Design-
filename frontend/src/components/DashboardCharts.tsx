import { Link } from 'react-router-dom'
import {
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

export type LatencyPoint = {
  name: string
  latence: number
  cible: number
}

export type DonutPoint = {
  name: string
  value: number
}

const DONUT_COLORS = ['#7a5af8', '#9b8afb', '#0d9488', '#94a3b8']

const tooltipStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: '10px',
  fontSize: '0.82rem',
}

type Props = {
  latencyLine: LatencyPoint[]
  donutData: DonutPoint[]
  latencyMeta: string
  channelMeta: string
}

export default function DashboardCharts({
  latencyLine,
  donutData,
  latencyMeta,
  channelMeta,
}: Props) {
  return (
    <>
      <article className="dash-panel">
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">Évolution latence</h2>
          <span className="dash-panel-meta">{latencyMeta}</span>
        </div>
        <ResponsiveContainer width="100%" height={190}>
          <LineChart data={latencyLine} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
            <XAxis
              dataKey="name"
              tick={{ fill: 'var(--text-3)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--border-2)' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: 'var(--text-3)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip formatter={(v: number) => [`${v} ms`]} contentStyle={tooltipStyle} />
            <Line
              type="monotone"
              dataKey="latence"
              stroke="#7a5af8"
              strokeWidth={2.5}
              dot={{ r: 3, fill: '#7a5af8', strokeWidth: 0 }}
            />
            <Line
              type="monotone"
              dataKey="cible"
              stroke="#c4b5fd"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
        <Link to="/benchmark" className="dash-panel-link">
          Ouvrir le benchmark →
        </Link>
      </article>

      <article className="dash-panel">
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">
            {channelMeta === 'Exemple' ? 'Répartition par canal (exemple)' : 'Répartition par canal'}
          </h2>
          <span className="dash-panel-meta">{channelMeta}</span>
        </div>
        <ResponsiveContainer width="100%" height={210}>
          <PieChart>
            <Pie
              data={donutData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={46}
              outerRadius={72}
              paddingAngle={2}
              strokeWidth={0}
            >
              {donutData.map((entry, i) => (
                <Cell key={entry.name} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v: number) => [`${v} %`]} contentStyle={tooltipStyle} />
            <Legend
              verticalAlign="middle"
              align="right"
              layout="vertical"
              iconType="circle"
              iconSize={9}
              formatter={(value: string) => (
                <span style={{ color: 'var(--text-3)', fontSize: '0.82rem' }}>{value}</span>
              )}
            />
          </PieChart>
        </ResponsiveContainer>
      </article>
    </>
  )
}
