import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { groupBy, salesInWindow, seriesTotals, sumNullable, safeDiv } from '../data/metrics';
import { fmtDateShort, fmtNum, fmtPct } from '../data/format';
import { Card, CardHeader, PageHeader, Pill, Segmented, Badge, instockTone, Formula } from '../components/ui';
import { KpiCard } from '../components/KpiCard';
import { C, HBars, Trend } from '../components/charts';
import { DataTable, type Column } from '../components/DataTable';
import { pick, useRecordColumns } from '../components/columns';
import type { EnrichedRecord } from '../data/types';

export function SalesAnalysis() {
  const { filtered: rs, dataset, filters, setFilter, openDrawer, thresholds: t } = useStore();
  const dates = dataset?.meta.salesDates ?? [];
  const from = filters.salesFrom || dates[0];
  const to = filters.salesTo || dates[dates.length - 1];
  const days = dates.filter((d) => d >= from && d <= to).length;
  const [day, setDay] = useState<string | null>(null);
  const [geo, setGeo] = useState<'city' | 'fc'>('city');
  const cols = useRecordColumns();

  const trend = useMemo(() => seriesTotals(rs, (r) => r.sales, from, to).map((p) => ({ date: p.date, sales: p.value })), [rs, from, to]);
  const win = (r: EnrichedRecord) => (day ? r.sales.find((s) => s.date === day)?.value ?? null : salesInWindow(r, from, to));
  const total = sumNullable(rs.map(win));
  const peak = [...trend].sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0))[0];
  const avgDaily = safeDiv(sumNullable(rs.map((r) => salesInWindow(r, from, to))), days);

  const bySku = useMemo(() => [...groupBy(rs, (r) => r.fsn).entries()].map(([fsn, items]) => ({ id: fsn, label: items[0].title, value: sumNullable(items.map(win)) ?? 0, items })).sort((a, b) => b.value - a.value), [rs, day, from, to]);
  const byGeo = useMemo(() => [...groupBy(rs, (r) => (geo === 'city' ? r.city : r.fcCode)).entries()].map(([k, items]) => ({ id: k, label: geo === 'city' ? k : `${items[0].city} · ${k}`, value: sumNullable(items.map(win)) ?? 0 })).sort((a, b) => b.value - a.value), [rs, geo, day, from, to]);

  // concentration: cumulative share of SKUs
  let cum = 0;
  const pareto = bySku.map((s, i) => { cum += s.value; return { ...s, rank: i + 1, cumPct: total ? (cum / total) * 100 : null }; });
  const top3 = pareto[Math.min(2, pareto.length - 1)]?.cumPct ?? null;
  const n80 = pareto.findIndex((p) => (p.cumPct ?? 0) >= 80) + 1;

  const mismatch = rs.filter((r) => (salesInWindow(r, from, to) ?? 0) > 0 && r.m.instockPct !== null && r.m.instockPct < t.healthyInstockPct);

  const coverCols: Column<EnrichedRecord>[] = [
    ...pick(cols, ['title', 'city', 'fc']),
    { id: 'win', header: `Sales ${fmtDateShort(from)}–${fmtDateShort(to)}`, align: 'right', tip: 'Σ Sales_ columns in the selected window', value: (r) => salesInWindow(r, from, to), render: (r) => fmtNum(salesInWindow(r, from, to)) },
    { id: 'avg', header: 'Avg daily (window)', align: 'right', tip: 'Window sales ÷ days in window', value: (r) => safeDiv(salesInWindow(r, from, to), days), render: (r) => fmtNum(safeDiv(salesInWindow(r, from, to), days), 2) },
    ...pick(cols, ['drr7d', 'fdrr', 'dsAtp', 'hubAtp']),
    { id: 'dsCover', header: 'Observed DS cover (days)', align: 'right', tip: 'Custom: DS_atp ÷ avg daily window sales. Assumes future demand equals the window average.', value: (r) => safeDiv(r.dsAtp, safeDiv(salesInWindow(r, from, to), days)), render: (r) => { const v = safeDiv(r.dsAtp, safeDiv(salesInWindow(r, from, to), days)); return v === null ? <span className="text-ink-4">N/A</span> : fmtNum(v, 1); } },
    { ...cols.instockPct },
  ];

  return (
    <>
      <PageHeader title="Sales & Demand" subtitle={`Daily Sales_ columns from ${dates[0] ? fmtDateShort(dates[0]) : 'N/A'} to ${dates[dates.length - 1] ? fmtDateShort(dates[dates.length - 1]) : 'N/A'}. DRR_7D and Total_rolled_fdrr are kept as separate per-record rates and are never summed.`}
        right={
          <div className="flex items-center gap-2 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[13px]">
            <span className="text-ink-3">Window</span>
            <select value={filters.salesFrom} onChange={(e) => setFilter('salesFrom', e.target.value)} className="bg-transparent outline-none" aria-label="From">
              <option value="">{dates[0] ? fmtDateShort(dates[0]) : '—'}</option>{dates.map((d) => <option key={d} value={d}>{fmtDateShort(d)}</option>)}
            </select>
            <span>–</span>
            <select value={filters.salesTo} onChange={(e) => setFilter('salesTo', e.target.value)} className="bg-transparent outline-none" aria-label="To">
              <option value="">{dates[dates.length - 1] ? fmtDateShort(dates[dates.length - 1]) : '—'}</option>{dates.map((d) => <option key={d} value={d}>{fmtDateShort(d)}</option>)}
            </select>
          </div>
        } />

      {!dates.length ? <Card>No Sales_ columns found in the workbook.</Card> : <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Units sold (window)" value={fmtNum(sumNullable(rs.map((r) => salesInWindow(r, from, to))))} explanation={`Σ Sales_ columns, ${days} days.`} />
        <KpiCard label="Observed avg daily sales" value={fmtNum(avgDaily, 1)} explanation="Window units ÷ days. Computed from Sales_ columns, not by summing DRR." />
        <KpiCard label="Peak day" value={peak ? fmtNum(peak.sales) : 'N/A'} explanation={peak ? `${fmtDateShort(peak.date)} — highest daily total in window.` : ''} onClick={peak ? () => setDay(peak.date) : undefined} />
        <KpiCard label="Sales with low DS availability" value={fmtNum(mismatch.length)} tone="warn" explanation={`Records with sales in window but store instock < ${t.healthyInstockPct}%.`} onClick={() => openDrawer({ kind: 'list', title: 'Observed sales, low dark-store availability', keys: mismatch.map((r) => r.key) })} />
      </div>

      <Card className="mb-6">
        <CardHeader title="Daily sales trend" subtitle="Σ units across selected records. Click a day to focus the SKU and location rankings on it." right={day ? <Pill onRemove={() => setDay(null)}>Day: {fmtDateShort(day)}</Pill> : undefined} />
        <Trend data={trend} series={[{ key: 'sales', label: 'Units sold', color: C.s1 }]} height={260} area onSelect={(d) => setDay(d === day ? null : d)} selected={day} />
      </Card>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={`SKU-wise sales${day ? ` — ${fmtDateShort(day)}` : ''}`} subtitle={`Top 3 SKUs = ${fmtPct(top3)} of units; ${n80 || 'N/A'} of ${pareto.length} SKUs make up 80%.`} />
          <HBars data={bySku.map((s) => ({ id: s.id, label: s.label, value: s.value, extra: [{ label: 'Share', value: fmtPct(total ? (s.value / total) * 100 : null) }] }))} onSelect={(id) => id && openDrawer({ kind: 'sku', fsn: id })} labelWidth={200} />
        </Card>
        <Card>
          <CardHeader title={`${geo === 'city' ? 'City' : 'FC'}-wise demand${day ? ` — ${fmtDateShort(day)}` : ''}`} subtitle="Σ Sales_ units recorded against each location." right={<Segmented size="sm" value={geo} onChange={setGeo} options={[{ value: 'city', label: 'City' }, { value: 'fc', label: 'FC' }]} />} />
          <HBars data={byGeo.slice(0, 18)} color={C.s1} onSelect={(id) => id && openDrawer(geo === 'city' ? { kind: 'city', city: id } : { kind: 'fc', fc: id })} labelWidth={geo === 'city' ? 96 : 190} rowHeight={geo === 'city' ? 26 : 22} />
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader title="Sales concentration" subtitle="Cumulative share of units by SKU rank." />
        <div className="space-y-1.5">
          {pareto.map((p) => (
            <button key={p.id} onClick={() => openDrawer({ kind: 'sku', fsn: p.id })} className="flex w-full items-center gap-3 rounded-lg px-1 py-1 text-left text-[12px] hover:bg-line-2">
              <span className="tnum w-6 text-right text-ink-3">{p.rank}</span>
              <span className="w-56 truncate text-ink-2">{p.label}</span>
              <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-line-2">
                <span className="absolute inset-y-0 left-0 rounded-full bg-[#b9d5f6]" style={{ width: `${p.cumPct ?? 0}%` }} />
                <span className="absolute inset-y-0 rounded-full" style={{ left: `${Math.max(0, (p.cumPct ?? 0) - (total ? (p.value / total) * 100 : 0))}%`, width: `${total ? (p.value / total) * 100 : 0}%`, background: C.s1 }} />
              </span>
              <span className="tnum w-14 text-right font-medium">{fmtNum(p.value)}</span>
              <span className="tnum w-14 text-right text-ink-3">{fmtPct(p.cumPct, 0)}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="mb-6">
        <DataTable title="Demand vs inventory coverage" subtitle={<>DRR_7D and Total_rolled_fdrr shown separately. <span className="text-ink-2">Observed DS cover is a custom metric:</span></>}
          toolbar={<span className="hidden xl:block"><Formula>DS cover = DS_atp ÷ (window sales ÷ {days} days)</Formula></span>}
          rows={rs} rowKey={(r) => r.key} columns={coverCols} onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'win', dir: 'desc' }} exportName="demand_vs_coverage"
          exportNotes={['Observed DS cover (days) = DS_atp ÷ (Σ window sales ÷ days in window). Assumes future demand equals the window average; N/A when no sales in window.', 'DRR_7D validated as the mean of the last 7 Sales_ columns.']} />
      </Card>

      <Card>
        <DataTable title="Low dark-store availability despite observed sales" subtitle={`Sales in window > 0 and store instock < ${t.healthyInstockPct}%.`} rows={mismatch} rowKey={(r) => r.key}
          columns={[...pick(cols, ['title', 'city', 'fc']), { id: 'win', header: 'Window sales', align: 'right', value: (r) => salesInWindow(r, from, to), render: (r) => fmtNum(salesInWindow(r, from, to)) }, ...pick(cols, ['drr7d', 'oosDs', 'instockPct', 'hubAtp', 'dsAtp', 'priority'])]}
          onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'win', dir: 'desc' }} exportName="sales_low_availability" />
        <div className="mt-3 flex flex-wrap gap-2 text-[12px] text-ink-3">Instock legend: <Badge tone={instockTone(90, t.healthyInstockPct, t.severeInstockPct)}>≥ {t.healthyInstockPct}%</Badge><Badge tone="warn">{t.severeInstockPct}–{t.healthyInstockPct}%</Badge><Badge tone="bad">&lt; {t.severeInstockPct}%</Badge></div>
      </Card>
      </>}
    </>
  );
}
