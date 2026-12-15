import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { formatCurrency, formatMonthShort } from '@/lib/format'

/** Paleta: verde escuro da marca, esmeralda (positivo), âmbar (pendente), vermelho (atraso). */
export const CHART_COLORS = {
  brand: '#10503f',
  positive: '#10b981',
  pending: '#f59e0b',
  negative: '#ef4444',
  muted: '#cbd5e1',
  series: ['#10503f', '#10b981', '#46997c', '#f59e0b', '#0ea5e9', '#94a3b8'],
}

const axis = { stroke: '#94a3b8', fontSize: 12, tickLine: false, axisLine: false } as const
const compactCurrency = (v: number) =>
  new Intl.NumberFormat('pt-BR', { notation: 'compact', style: 'currency', currency: 'BRL', maximumFractionDigits: 1 }).format(v)

const tooltipStyle = {
  contentStyle: { borderRadius: 12, border: '1px solid #e5ebe8', boxShadow: '0 4px 12px rgb(0 0 0 / 0.06)', fontSize: 13 },
}

export function ContributionsTrendChart({ data }: { data: Array<{ month: string; expected: number; confirmed: number }> }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="gConfirmed" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART_COLORS.positive} stopOpacity={0.25} />
            <stop offset="100%" stopColor={CHART_COLORS.positive} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#eef2f0" />
        <XAxis dataKey="month" tickFormatter={formatMonthShort} {...axis} />
        <YAxis tickFormatter={compactCurrency} width={70} {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(l) => formatMonthShort(String(l))} formatter={(v) => formatCurrency(Number(v))} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Area type="monotone" name="Previsto" dataKey="expected" stroke={CHART_COLORS.brand} strokeDasharray="4 4" fill="none" strokeWidth={2} />
        <Area type="monotone" name="Confirmado" dataKey="confirmed" stroke={CHART_COLORS.positive} fill="url(#gConfirmed)" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function MonthlyBarChart({ data }: { data: Array<{ month: string; confirmed: number }> }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#eef2f0" />
        <XAxis dataKey="month" tickFormatter={formatMonthShort} {...axis} />
        <YAxis tickFormatter={compactCurrency} width={70} {...axis} />
        <Tooltip {...tooltipStyle} cursor={{ fill: '#f1f5f3' }} labelFormatter={(l) => formatMonthShort(String(l))} formatter={(v) => formatCurrency(Number(v))} />
        <Bar dataKey="confirmed" name="Arrecadação confirmada" fill={CHART_COLORS.brand} radius={[6, 6, 0, 0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function DonutChart({ data, valueFormatter = (v: number) => String(v), centerLabel, centerValue }: {
  data: Array<{ name: string; value: number; color: string }>
  valueFormatter?: (v: number) => string
  centerLabel?: string
  centerValue?: string
}) {
  const total = data.reduce((a, d) => a + d.value, 0)
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative size-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={total > 0 ? data : [{ name: 'Sem dados', value: 1, color: CHART_COLORS.muted }]} dataKey="value" nameKey="name"
              innerRadius="68%" outerRadius="100%" isAnimationActive={false} paddingAngle={total > 0 ? 2 : 0} stroke="none">
              {(total > 0 ? data : [{ color: CHART_COLORS.muted }]).map((d, i) => <Cell key={i} fill={d.color} />)}
            </Pie>
            {total > 0 && <Tooltip {...tooltipStyle} formatter={(v) => valueFormatter(Number(v))} />}
          </PieChart>
        </ResponsiveContainer>
        {centerValue && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="tabular text-xl font-semibold text-slate-900">{centerValue}</span>
            {centerLabel && <span className="text-xs text-slate-500">{centerLabel}</span>}
          </div>
        )}
      </div>
      <ul className="w-full space-y-2 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-slate-600"><span className="size-2.5 rounded-full" style={{ background: d.color }} />{d.name}</span>
            <span className="tabular font-medium text-slate-900">{valueFormatter(d.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
