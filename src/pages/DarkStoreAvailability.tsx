import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { aggregate, aggregateBy, FORMULAS, sortBuckets } from '../data/metrics';
import { fmtNum, fmtPct } from '../data/format';
import { Card, CardHeader, PageHeader, Pill, Segmented, Badge, instockTone } from '../components/ui';
import { KpiCard } from '../components/KpiCard';
import { C, Donut, HBars, Heatmap, toneColor, VBars } from '../components/charts';
import { DataTable } from '../components/DataTable';
import { pick, useRecordColumns } from '../components/columns';
import type { EnrichedRecord } from '../data/types';

interface Sel { status?: 'in' | 'oos'; city?: string; fc?: string; fsn?: string; bucket?: string }

export function DarkStoreAvailability() {
  const { filtered: rs, openDrawer, thresholds: t } = useStore();
  const [sel, setSel] = useState<Sel>({});
  const [heatBy, setHeatBy] = useState<'city' | 'fc'>('city');
  const cols = useRecordColumns();
  const tt = { healthy: t.healthyInstockPct, severe: t.severeInstockPct };

  const a = useMemo(() => aggregate(rs), [rs]);
  const cities = useMemo(() => aggregateBy(rs, (r) => r.city), [rs]);
  const fcs = useMemo(() => aggregateBy(rs, (r) => r.fcCode, (items, k) => ({ label: `${items[0].city} · ${k}`, sub: k })), [rs]);
  const skus = useMemo(() => aggregateBy(rs, (r) => r.fsn, (items, k) => ({ label: items[0].title, sub: k })), [rs]);
  const buckets = useMemo(() => {
    const labels = sortBuckets(rs.map((r) => r.instockBucket));
    const ordered = rs.some((r) => r.instockBucket === 'OOS') ? ['OOS', ...labels.filter((l) => l !== 'OOS')] : labels;
    return ordered.map((b) => ({ id: b, label: b, value: rs.filter((r) => r.instockBucket === b).length }));
  }, [rs]);

  const tableRows = useMemo(() => rs.filter((r: EnrichedRecord) => {
    if (sel.status === 'oos' && !(r.oosDs && r.oosDs > 0)) return false;
    if (sel.status === 'in' && !(r.instockDs && r.instockDs > 0)) return false;
    if (sel.city && r.city !== sel.city) return false;
    if (sel.fc && r.fcCode !== sel.fc) return false;
    if (sel.fsn && r.fsn !== sel.fsn) return false;
    if (sel.bucket && r.instockBucket !== sel.bucket) return false;
    return true;
  }), [rs, sel]);

  const oosTotal = a.oosDs ?? 0;
  const oosByCity = [...cities].sort((x, y) => (y.oosDs ?? 0) - (x.oosDs ?? 0));
  const top3Share = oosTotal ? (oosByCity.slice(0, 3).reduce((s, c) => s + (c.oosDs ?? 0), 0) / oosTotal) * 100 : null;
  const skuRank = [...skus].sort((x, y) => (x.instockPct ?? 101) - (y.instockPct ?? 101));

  const heatCols = heatBy === 'city' ? [...cities].sort((x, y) => x.label.localeCompare(y.label)) : [...fcs].sort((x, y) => x.label.localeCompare(y.label));
  const cellIndex = useMemo(() => {
    const m = new Map<string, EnrichedRecord[]>();
    rs.forEach((r) => {
      const k = `${r.fsn}|${heatBy === 'city' ? r.city : r.fcCode}`;
      m.set(k, [...(m.get(k) ?? []), r]);
    });
    return m;
  }, [rs, heatBy]);

  const chips: [string, () => void][] = [];
  if (sel.status) chips.push([sel.status === 'oos' ? 'Records with OOS observations' : 'Records with in-stock observations', () => setSel((s) => ({ ...s, status: undefined }))]);
  if (sel.city) chips.push([`City: ${sel.city}`, () => setSel((s) => ({ ...s, city: undefined }))]);
  if (sel.fc) chips.push([`FC: ${sel.fc}`, () => setSel((s) => ({ ...s, fc: undefined }))]);
  if (sel.fsn) chips.push([`SKU: ${skus.find((s) => s.id === sel.fsn)?.label ?? sel.fsn}`, () => setSel((s) => ({ ...s, fsn: undefined }))]);
  if (sel.bucket) chips.push([`Instock bucket: ${sel.bucket}`, () => setSel((s) => ({ ...s, bucket: undefined }))]);

  const scrollToTable = () => setTimeout(() => document.getElementById('avail-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  const pickSel = (patch: Sel) => { setSel((s) => ({ ...s, ...patch })); scrollToTable(); };

  return (
    <>
      <PageHeader title="Dark Store Availability" subtitle="Availability is measured in SKU-store observations (Total_DS_Count). The workbook has no dark-store IDs, so the number of unique physical stores cannot be determined and is not shown." />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Mapped SKU-store observations" value={fmtNum(a.totalDs)} explanation="Σ Total_DS_Count." />
        <KpiCard label="In-stock observations" value={fmtNum(a.instockDs)} tone="good" explanation="Σ Instock_DS_Count." comparison={fmtPct(a.instockPct) + ' of mapped'} onClick={() => pickSel({ status: 'in' })} />
        <KpiCard label="OOS observations" value={fmtNum(a.oosDs)} tone="bad" explanation="Σ OOS_DS_Count." comparison={fmtPct(a.oosPct) + ' of mapped'} onClick={() => pickSel({ status: 'oos' })} />
        <KpiCard label="Weighted instock %" value={fmtPct(a.instockPct)} explanation="Ratio of sums at the current filter level." formula={FORMULAS.instockPct} tone={instockTone(a.instockPct, tt.healthy, tt.severe) === 'neutral' ? undefined : instockTone(a.instockPct, tt.healthy, tt.severe)} />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title="In stock vs OOS" subtitle="Click a segment to filter the table below." />
          <Donut data={[{ id: 'in', label: 'In stock', value: a.instockDs ?? 0, color: C.good }, { id: 'oos', label: 'Out of stock', value: a.oosDs ?? 0, color: C.bad }]}
            center={fmtPct(a.instockPct, 0)} centerSub="instock" selected={sel.status ?? null} onSelect={(id) => pickSel({ status: (id as 'in' | 'oos' | null) ?? undefined })} height={180} />
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Records by Instock_DS_Bucket" subtitle="Workbook bucket per SKU-FC record. Click a bar to filter." />
          <VBars data={buckets.map((b) => ({ ...b, color: b.id === 'OOS' || b.id.startsWith('0-') ? C.bad : b.id.startsWith('80') ? C.good : b.id.startsWith('60') || b.id.startsWith('40') ? C.warn : C.bad }))} selected={sel.bucket ?? null} onSelect={(id) => pickSel({ bucket: id ?? undefined })} height={210} />
        </Card>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="City-wise instock %" subtitle="Click to filter the table." />
          <HBars data={[...cities].sort((x, y) => (x.instockPct ?? 0) - (y.instockPct ?? 0)).map((c) => ({ id: c.id, label: c.label, value: c.instockPct, color: toneColor(c.instockPct, tt.healthy, tt.severe), extra: [{ label: 'OOS obs.', value: fmtNum(c.oosDs) }, { label: 'Mapped obs.', value: fmtNum(c.totalDs) }] }))}
            format={(v) => fmtPct(v, 0)} domainMax={100} refLine={{ value: tt.healthy, label: `${tt.healthy}%` }} selected={sel.city ?? null} onSelect={(id) => pickSel({ city: id ?? undefined })} labelWidth={96} />
        </Card>
        <Card>
          <CardHeader title="FC-wise instock %" subtitle="Click to filter the table." />
          <HBars data={[...fcs].sort((x, y) => (x.instockPct ?? 0) - (y.instockPct ?? 0)).map((c) => ({ id: c.id, label: c.label, value: c.instockPct, color: toneColor(c.instockPct, tt.healthy, tt.severe), extra: [{ label: 'OOS obs.', value: fmtNum(c.oosDs) }] }))}
            format={(v) => fmtPct(v, 0)} domainMax={100} refLine={{ value: tt.healthy, label: `${tt.healthy}%` }} selected={sel.fc ?? null} onSelect={(id) => pickSel({ fc: id ?? undefined })} labelWidth={190} rowHeight={22} />
        </Card>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="SKU-wise OOS ranking" subtitle="Σ OOS_DS_Count per SKU. Click to filter." />
          <HBars data={[...skus].sort((x, y) => (y.oosDs ?? 0) - (x.oosDs ?? 0)).map((s) => ({ id: s.id, label: s.label, value: s.oosDs, extra: [{ label: 'Instock %', value: fmtPct(s.instockPct) }, { label: 'Mapped obs.', value: fmtNum(s.totalDs) }] }))}
            color={C.bad} selected={sel.fsn ?? null} onSelect={(id) => pickSel({ fsn: id ?? undefined })} labelWidth={200} />
        </Card>
        <Card>
          <CardHeader title="OOS concentration by city" subtitle={`Top 3 cities hold ${fmtPct(top3Share)} of all OOS observations in the selection.`} />
          <HBars data={oosByCity.map((c) => ({ id: c.id, label: c.label, value: oosTotal ? ((c.oosDs ?? 0) / oosTotal) * 100 : null, extra: [{ label: 'OOS obs.', value: fmtNum(c.oosDs) }] }))}
            format={(v) => fmtPct(v, 1)} color={C.s1} selected={sel.city ?? null} onSelect={(id) => pickSel({ city: id ?? undefined })} labelWidth={96} />
        </Card>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        {[{ title: 'Worst-performing SKUs', rows: skuRank.slice(0, 5) }, { title: 'Best-performing SKUs', rows: [...skuRank].reverse().filter((s) => s.instockPct !== null).slice(0, 5) }].map((blk) => (
          <Card key={blk.title}>
            <CardHeader title={blk.title} subtitle="Weighted instock % across all FCs of the SKU." />
            <div className="divide-y divide-line-2">
              {blk.rows.map((s) => (
                <button key={s.id} onClick={() => openDrawer({ kind: 'sku', fsn: s.id })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-[#fafafc]">
                  <span className="min-w-0"><span className="block truncate text-[13px] font-medium">{s.label}</span><span className="text-[11px] text-ink-3">{fmtNum(s.instockDs)} / {fmtNum(s.totalDs)} observations in stock · {s.fcs} FCs</span></span>
                  <Badge tone={instockTone(s.instockPct, tt.healthy, tt.severe)}>{fmtPct(s.instockPct)}</Badge>
                </button>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <Card className="mb-6">
        <CardHeader title={`SKU availability heatmap — SKU × ${heatBy === 'city' ? 'City' : 'FC'}`} subtitle="Cell = weighted instock % of that SKU at that location. Click a cell for the records; click a row or column label to drill down." right={<Segmented size="sm" value={heatBy} onChange={setHeatBy} options={[{ value: 'city', label: 'Cities' }, { value: 'fc', label: 'FCs' }]} />} />
        <Heatmap
          rows={skuRank.map((s) => ({ id: s.id, label: s.label, onClick: () => openDrawer({ kind: 'sku', fsn: s.id }) }))}
          cols={heatCols.map((c) => ({ id: c.id, label: heatBy === 'city' ? c.label : c.id, onClick: () => openDrawer(heatBy === 'city' ? { kind: 'city', city: c.id } : { kind: 'fc', fc: c.id }) }))}
          mid={tt.severe + (tt.healthy - tt.severe) / 2}
          cell={(fsn, loc) => {
            const items = cellIndex.get(`${fsn}|${loc}`);
            if (!items) return { value: null };
            const ag = aggregate(items);
            return { value: ag.instockPct, sub: `${fmtNum(ag.oosDs)} OOS of ${fmtNum(ag.totalDs)}`, onClick: () => (items.length === 1 ? openDrawer({ kind: 'record', key: items[0].key }) : openDrawer({ kind: 'list', title: `${items[0].title} · ${loc}`, keys: items.map((r) => r.key), metric: 'instock' })) };
          }}
        />
      </Card>

      <Card>
        <div id="avail-table" className="scroll-mt-28" />
        <DataTable
          title="Availability detail"
          subtitle={chips.length ? undefined : 'Click any chart element above to filter this table.'}
          toolbar={chips.length ? <div className="flex flex-wrap gap-1.5">{chips.map(([l, rm]) => <Pill key={l} onRemove={rm}>{l}</Pill>)}<button onClick={() => setSel({})} className="text-[12px] text-info hover:underline">Clear</button></div> : undefined}
          rows={tableRows}
          rowKey={(r) => r.key}
          onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })}
          columns={pick(cols, ['title', 'city', 'fc', 'totalDs', 'instockDs', 'oosDs', 'instockPct', 'hubAtp', 'dsAtp', 'dsShare', 'priority', 'fsn', 'storeDoh'], ['fsn', 'storeDoh'])}
          initialSort={{ id: 'oosDs', dir: 'desc' }}
          exportName="dark_store_availability"
          exportNotes={[FORMULAS.instockPct, 'Observations are SKU-store pairs, not unique physical stores.']}
        />
      </Card>
    </>
  );
}
