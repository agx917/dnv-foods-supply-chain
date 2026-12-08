import { useState, type ReactNode } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine,
} from 'recharts';
import { fmtDateShort, fmtNum, fmtPct } from '../data/format';
import { cx } from './ui';

export const C = {
  good: '#34c759',
  warn: '#ff9f0a',
  bad: '#ff3b30',
  info: '#0a84ff',
  s1: '#257de0',
  s2: '#f47230',
  neutral: '#c7c7cc',
  grid: '#efeff4',
  axis: '#8e8e93',
};

export function toneColor(pct: number | null, healthy: number, severe: number): string {
  if (pct === null) return C.neutral;
  return pct >= healthy ? C.good : pct >= severe ? C.warn : C.bad;
}

const axisProps = { tick: { fill: C.axis, fontSize: 11 }, tickLine: false, axisLine: false } as const;

interface TipRow { label: string; value: string; color?: string }
export function TipBox({ title, rows, foot }: { title: ReactNode; rows: TipRow[]; foot?: string }) {
  return (
    <div className="pointer-events-none min-w-44 rounded-xl border border-line bg-white/95 px-3 py-2 text-[12px] shadow-[var(--shadow-pop)] backdrop-blur">
      <div className="mb-1 font-semibold text-ink">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-4 text-ink-2">
          <span className="flex items-center gap-1.5">
            {r.color && <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />}
            {r.label}
          </span>
          <span className="tnum font-medium text-ink">{r.value}</span>
        </div>
      ))}
      {foot && <div className="mt-1 text-[11px] text-ink-3">{foot}</div>}
    </div>
  );
}

type Payload = { payload?: Record<string, unknown> };

// ---------------------------------------------------------------------------
export interface DonutDatum { id: string; label: string; value: number; color: string }

export function Donut({ data, center, centerSub, onSelect, selected, height = 220 }: { data: DonutDatum[]; center: string; centerSub: string; onSelect?: (id: string | null) => void; selected?: string | null; height?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="label"
              innerRadius="68%"
              outerRadius="96%"
              paddingAngle={1.2}
              stroke="#fff"
              strokeWidth={2}
              cornerRadius={4}
              isAnimationActive={false}
              onClick={(d: Payload) => onSelect?.(selected === (d.payload?.id as string) ? null : ((d.payload?.id as string) ?? null))}
              style={{ cursor: onSelect ? 'pointer' : 'default' }}
            >
              {data.map((d) => (
                <Cell key={d.id} fill={d.color} fillOpacity={selected && selected !== d.id ? 0.3 : 1} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                const p = (payload?.[0] as Payload | undefined)?.payload as DonutDatum | undefined;
                if (!active || !p) return null;
                return <TipBox title={p.label} rows={[{ label: 'Observations', value: fmtNum(p.value), color: p.color }, { label: 'Share', value: fmtPct(total ? (p.value / total) * 100 : null) }]} foot={onSelect ? 'Click to filter the table' : undefined} />;
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="tnum text-[24px] font-semibold tracking-[-0.02em]">{center}</div>
          <div className="text-[11px] text-ink-3">{centerSub}</div>
        </div>
      </div>
      <div className="w-full space-y-2">
        {data.map((d) => (
          <button
            key={d.id}
            onClick={() => onSelect?.(selected === d.id ? null : d.id)}
            className={cx('flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-line-2', selected === d.id && 'bg-line-2')}
          >
            <span className="flex items-center gap-2 whitespace-nowrap text-[13px] text-ink-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
              {d.label}
            </span>
            <span className="tnum whitespace-nowrap text-[13px] font-semibold">
              {fmtNum(d.value)} <span className="font-normal text-ink-3">· {fmtPct(total ? (d.value / total) * 100 : null)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
export interface BarDatum { id: string; label: string; value: number | null; color?: string; extra?: TipRow[] }

/** Horizontal bars — ranked categories (cities, FCs, SKUs). */
export function HBars({ data, format = (v) => fmtNum(v), onSelect, selected, color = C.s1, domainMax, refLine, labelWidth = 120, rowHeight = 26 }: {
  data: BarDatum[]; format?: (v: number | null) => string; onSelect?: (id: string | null) => void; selected?: string | null; color?: string; domainMax?: number; refLine?: { value: number; label: string }; labelWidth?: number; rowHeight?: number;
}) {
  const h = Math.max(80, data.length * rowHeight + 24);
  return (
    <div style={{ height: h }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 48, left: 4, bottom: 4 }} barCategoryGap={4}>
          <CartesianGrid horizontal={false} stroke={C.grid} />
          <XAxis type="number" {...axisProps} domain={[0, domainMax ?? 'auto']} tickFormatter={(v: number) => format(v)} />
          <YAxis type="category" dataKey="label" width={labelWidth} {...axisProps} tick={{ fill: '#3a3a3c', fontSize: 11 }} interval={0} />
          {refLine && <ReferenceLine x={refLine.value} stroke="#8e8e93" strokeDasharray="3 3" label={{ value: refLine.label, position: 'top', fill: '#6e6e73', fontSize: 10 }} />}
          <Tooltip
            cursor={{ fill: 'rgba(0,0,0,0.03)' }}
            content={({ active, payload }) => {
              const p = (payload?.[0] as Payload | undefined)?.payload as BarDatum | undefined;
              if (!active || !p) return null;
              return <TipBox title={p.label} rows={[{ label: 'Value', value: format(p.value) }, ...(p.extra ?? [])]} foot={onSelect ? 'Click to filter' : undefined} />;
            }}
          />
          <Bar
            dataKey="value"
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
            onClick={(d: Payload) => onSelect?.(selected === (d.payload?.id as string) ? null : ((d.payload?.id as string) ?? null))}
            style={{ cursor: onSelect ? 'pointer' : 'default' }}
            label={{ position: 'right', fill: '#3a3a3c', fontSize: 11, formatter: (v: unknown) => format(v as number | null) }}
          >
            {data.map((d) => (
              <Cell key={d.id} fill={d.color ?? color} fillOpacity={selected && selected !== d.id ? 0.3 : 1} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Vertical bars — ordered buckets. */
export function VBars({ data, format = (v) => fmtNum(v), onSelect, selected, color = C.s1, height = 220 }: {
  data: BarDatum[]; format?: (v: number | null) => string; onSelect?: (id: string | null) => void; selected?: string | null; color?: string; height?: number;
}) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 20, right: 8, left: -12, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="label" {...axisProps} interval={0} />
          <YAxis {...axisProps} tickFormatter={(v: number) => format(v)} />
          <Tooltip
            cursor={{ fill: 'rgba(0,0,0,0.03)' }}
            content={({ active, payload }) => {
              const p = (payload?.[0] as Payload | undefined)?.payload as BarDatum | undefined;
              if (!active || !p) return null;
              return <TipBox title={p.label} rows={[{ label: 'Value', value: format(p.value) }, ...(p.extra ?? [])]} foot={onSelect ? 'Click to filter' : undefined} />;
            }}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}
            onClick={(d: Payload) => onSelect?.(selected === (d.payload?.id as string) ? null : ((d.payload?.id as string) ?? null))}
            style={{ cursor: onSelect ? 'pointer' : 'default' }}
            label={{ position: 'top', fill: '#3a3a3c', fontSize: 11, formatter: (v: unknown) => format(v as number | null) }}
          >
            {data.map((d) => (
              <Cell key={d.id} fill={d.color ?? color} fillOpacity={selected && selected !== d.id ? 0.3 : 1} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Grouped vertical bars for 2 series on the same unit (e.g. PO raised vs IRN). */
export function GroupedBars({ data, series, height = 240, onSelect }: { data: Record<string, string | number | null>[]; series: { key: string; label: string; color: string }[]; height?: number; onSelect?: (date: string) => void }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={2} barCategoryGap="24%">
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="date" {...axisProps} tickFormatter={(d: string) => fmtDateShort(d)} />
          <YAxis {...axisProps} tickFormatter={(v: number) => fmtNum(v)} />
          <Tooltip
            cursor={{ fill: 'rgba(0,0,0,0.03)' }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              return <TipBox title={fmtDateShort(String(label))} rows={series.map((s) => ({ label: s.label, color: s.color, value: fmtNum((payload.find((p) => p.dataKey === s.key)?.value as number) ?? null) }))} />;
            }}
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: '#515154' }} />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} isAnimationActive={false}
              onClick={(d: Payload) => onSelect?.(String(d.payload?.date ?? ''))} style={{ cursor: onSelect ? 'pointer' : 'default' }} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Time series line/area with crosshair tooltip. */
export function Trend({ data, series, height = 240, area = false, onSelect, selected }: {
  data: Record<string, string | number | null>[]; series: { key: string; label: string; color: string }[]; height?: number; area?: boolean; onSelect?: (date: string) => void; selected?: string | null;
}) {
  const tip = ({ active, payload, label }: { active?: boolean; payload?: readonly { dataKey?: unknown; value?: unknown }[]; label?: unknown }) => {
    if (!active || !payload?.length) return null;
    return <TipBox title={fmtDateShort(String(label))} rows={series.map((s) => ({ label: s.label, color: s.color, value: fmtNum((payload.find((p) => p.dataKey === s.key)?.value as number) ?? null) }))} foot={onSelect ? 'Click a point to filter by date' : undefined} />;
  };
  const common = {
    data,
    margin: { top: 12, right: 16, left: -12, bottom: 0 },
    onClick: (e: unknown) => {
      const lbl = (e as { activeLabel?: string } | null)?.activeLabel;
      if (lbl && onSelect) onSelect(lbl);
    },
  };
  const children = (
    <>
      <CartesianGrid vertical={false} stroke={C.grid} />
      <XAxis dataKey="date" {...axisProps} tickFormatter={(d: string) => fmtDateShort(d)} />
      <YAxis {...axisProps} tickFormatter={(v: number) => fmtNum(v)} />
      <Tooltip content={tip} cursor={{ stroke: '#c7c7cc', strokeWidth: 1 }} />
      {selected && <ReferenceLine x={selected} stroke="#0060c7" strokeDasharray="3 3" />}
      {series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: '#515154' }} />}
    </>
  );
  return (
    <div style={{ height }} className={onSelect ? 'cursor-pointer' : ''}>
      <ResponsiveContainer>
        {area ? (
          <AreaChart {...common}>
            {children}
            {series.map((s) => (
              <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={0.08} dot={{ r: 3, strokeWidth: 0, fill: s.color }} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
            ))}
          </AreaChart>
        ) : (
          <LineChart {...common}>
            {children}
            {series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: s.color }} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
            ))}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------------------
export interface HeatCell { value: number | null; sub?: string; onClick?: () => void }

/** Instock-% heatmap: diverging red → neutral → green, midpoint at `mid`. */
export function heatColor(v: number | null, mid: number): string {
  if (v === null) return 'transparent';
  const lerp = (a: number[], b: number[], t: number) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
  const red = [215, 0, 21];
  const neutral = [242, 242, 247];
  const green = [31, 154, 66];
  const rgb = v < mid ? lerp(red, neutral, Math.max(0, v) / mid) : lerp(neutral, green, Math.min(1, (v - mid) / (100 - mid)));
  return `rgb(${rgb.join(',')})`;
}

export function Heatmap({ rows, cols, cell, mid = 60, rowLabelWidth = 220 }: {
  rows: { id: string; label: string; onClick?: () => void }[];
  cols: { id: string; label: string; onClick?: () => void }[];
  cell: (rowId: string, colId: string) => HeatCell;
  mid?: number;
  rowLabelWidth?: number;
}) {
  const [hover, setHover] = useState<{ r: string; c: string } | null>(null);
  return (
    <div>
      <div className="scroll-thin overflow-auto">
        <table className="border-separate" style={{ borderSpacing: 2 }}>
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-surface" style={{ minWidth: rowLabelWidth }} />
              {cols.map((c) => (
                <th key={c.id} className="h-24 w-9 min-w-9 align-bottom">
                  <button onClick={c.onClick} className="origin-bottom-left translate-x-4 -rotate-45 whitespace-nowrap text-left text-[11px] font-medium text-ink-3 hover:text-info">
                    {c.label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th className="sticky left-0 z-10 bg-surface pr-2 text-right">
                  <button onClick={r.onClick} className={cx('max-w-full truncate text-[12px] font-normal text-ink-2 hover:text-info', hover?.r === r.id && 'text-ink')} style={{ maxWidth: rowLabelWidth }}>
                    {r.label}
                  </button>
                </th>
                {cols.map((c) => {
                  const v = cell(r.id, c.id);
                  const dark = v.value !== null && (v.value < mid * 0.45 || v.value > mid + (100 - mid) * 0.6);
                  return (
                    <td key={c.id} className="p-0">
                      <button
                        disabled={v.value === null}
                        onClick={v.onClick}
                        onMouseEnter={() => setHover({ r: r.id, c: c.id })}
                        onMouseLeave={() => setHover(null)}
                        title={v.value === null ? `${r.label} · ${c.label}: not recorded` : `${r.label} · ${c.label}: ${fmtPct(v.value)}${v.sub ? ` (${v.sub})` : ''}`}
                        className={cx('tnum flex h-8 w-9 items-center justify-center rounded-[5px] text-[10px] font-medium transition-transform', v.value === null ? 'border border-dashed border-line-2' : 'hover:scale-110 hover:shadow')}
                        style={{ background: heatColor(v.value, mid), color: dark ? '#fff' : '#1d1d1f' }}
                      >
                        {v.value === null ? '' : Math.round(v.value)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-ink-3">
        <span>Instock %</span>
        <div className="flex items-center gap-1">
          <span>0</span>
          <div className="h-2 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${heatColor(0, mid)}, ${heatColor(mid, mid)}, ${heatColor(100, mid)})` }} />
          <span>100</span>
        </div>
        <span>Neutral midpoint {mid}%</span>
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-[3px] border border-dashed border-line" /> not recorded</span>
      </div>
    </div>
  );
}
