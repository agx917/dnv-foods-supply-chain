import { useMemo } from 'react';
import { useStore } from '../state/store';
import { aggregateBy, detectGrain, EXCESS_GRAINS, groupBy, seriesTotals, sumAtGrain, sumNullable } from '../data/metrics';
import { fmtNum } from '../data/format';
import { Card, CardHeader, PageHeader, LinkText } from '../components/ui';
import { KpiCard } from '../components/KpiCard';
import { GroupedBars, HBars, C } from '../components/charts';
import { DataTable, type Column } from '../components/DataTable';
import { pick, useRecordColumns } from '../components/columns';
import type { EnrichedRecord } from '../data/types';

const S3 = '#00b894'; // categorical slot 3 of the validated palette

export function StockMovement() {
  const { filtered: rs, all, openDrawer } = useStore();
  const cols = useRecordColumns();

  const trend = useMemo(() => {
    const a = seriesTotals(rs, (r) => r.shDsIwit);
    const b = seriesTotals(rs, (r) => r.shOwnDsIwit);
    const c = seriesTotals(rs, (r) => r.shShIwit);
    const dates = [...new Set([...a, ...b, ...c].map((p) => p.date))].sort();
    return dates.map((d) => ({ date: d, shds: a.find((p) => p.date === d)?.value ?? null, own: b.find((p) => p.date === d)?.value ?? null, shsh: c.find((p) => p.date === d)?.value ?? null }));
  }, [rs]);

  const pendDs = sumNullable(rs.map((r) => r.shDsIwitPending));
  const pendSh = sumNullable(rs.map((r) => r.shShIwitPending));
  const sameMv = rs.every((r) => r.shShIwitPending === r.fallbackShIwitMovement);
  const avgDs = sumNullable(rs.map((r) => r.shDsIwit7dAvg));
  const avgSh = sumNullable(rs.map((r) => r.shShIwit7dAvg));

  // grain detection on the full dataset so filtering cannot change the interpretation
  const gN = useMemo(() => detectGrain(all, (r) => r.nationalExcess, EXCESS_GRAINS.national), [all]);
  const gZ = useMemo(() => detectGrain(all, (r) => r.zonalExcess, EXCESS_GRAINS.zonal), [all]);
  const gC = useMemo(() => detectGrain(all, (r) => r.cityExcess, EXCESS_GRAINS.city), [all]);
  const exN = sumAtGrain(rs, (r) => r.nationalExcess, gN);
  const exZ = sumAtGrain(rs, (r) => r.zonalExcess, gZ);
  const exC = sumAtGrain(rs, (r) => r.cityExcess, gC);

  const excessRows = useMemo(() => [...groupBy(rs, (r) => r.fsn).entries()].map(([fsn, items]) => ({
    fsn, title: items[0].title,
    national: sumAtGrain(items, (r) => r.nationalExcess, gN),
    zonal: sumAtGrain(items, (r) => r.zonalExcess, gZ),
    city: sumAtGrain(items, (r) => r.cityExcess, gC),
    zones: [...new Set(items.filter((r) => (r.zonalExcess ?? 0) > 0).map((r) => r.zone))].join(', '),
    cities: [...new Set(items.filter((r) => (r.cityExcess ?? 0) > 0).map((r) => r.city))].join(', '),
  })).filter((x) => (x.national ?? 0) > 0 || (x.zonal ?? 0) > 0 || (x.city ?? 0) > 0), [rs, gN, gZ, gC]);

  const pendingFcs = aggregateBy(rs.filter((r) => (r.shDsIwitPending ?? 0) > 0), (r) => r.fcCode, (items, k) => ({ label: `${items[0].city} · ${k}` }))
    .map((g) => ({ id: g.id, label: g.label, value: sumNullable(g.items.map((r) => r.shDsIwitPending)), extra: [{ label: 'Records', value: String(g.records) }, { label: 'OOS obs.', value: fmtNum(g.oosDs) }] }))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  const mvCols: Column<EnrichedRecord>[] = [
    ...pick(cols, ['title', 'city', 'fc']),
    { id: 'pds', header: 'SH→DS pending', align: 'right', tip: 'sh_ds_final_iwit_pending', value: (r) => r.shDsIwitPending, render: (r) => fmtNum(r.shDsIwitPending) },
    { id: 'psh', header: 'SH→SH pending', align: 'right', tip: 'sh_sh_final_iwit_pending', value: (r) => r.shShIwitPending, render: (r) => fmtNum(r.shShIwitPending) },
    { id: 'fbm', header: 'fallback_sh_iwit_movement', align: 'right', hidden: sameMv, value: (r) => r.fallbackShIwitMovement, render: (r) => fmtNum(r.fallbackShIwitMovement) },
    { id: 'ds7', header: 'SH_DS_IWIT_7D_Avg', align: 'right', value: (r) => r.shDsIwit7dAvg, render: (r) => fmtNum(r.shDsIwit7dAvg, 2) },
    { id: 'sh7', header: 'SH_SH_IWIT_7D_Avg', align: 'right', value: (r) => r.shShIwit7dAvg, render: (r) => fmtNum(r.shShIwit7dAvg, 2) },
    ...pick(cols, ['hubAtp', 'dsAtp', 'oosDs', 'instockPct']),
    { id: 'fallback', header: 'fallback_fc', value: (r) => r.fallbackFc, render: (r) => <span className="font-mono text-[11px]">{r.fallbackFc}</span>, hidden: true },
    { id: 'rem', header: 'remarks', value: (r) => r.remarks },
    { id: 'wf', header: 'Waterfall_Loss_Primary', value: (r) => r.waterfallPrimary },
  ];
  const moving = rs.filter((r) => (r.shDsIwitPending ?? 0) > 0 || (r.shShIwitPending ?? 0) > 0);

  return (
    <>
      <PageHeader title="Stock Movement" subtitle="In-warehouse-in-transit (IWIT) movement from sourcing hubs to dark stores (SH→DS) and between hubs (SH→SH), plus city, zonal and national excess as stored in the workbook." />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Pending SH→DS movement" value={fmtNum(pendDs)} unit="units" explanation="Σ sh_ds_final_iwit_pending." comparison={`${rs.filter((r) => (r.shDsIwitPending ?? 0) > 0).length} records`} onClick={() => openDrawer({ kind: 'list', title: 'Pending SH→DS movement', keys: rs.filter((r) => (r.shDsIwitPending ?? 0) > 0).map((r) => r.key) })} />
        <KpiCard label="Pending SH→SH movement" value={fmtNum(pendSh)} unit="units" explanation={sameMv ? 'Σ sh_sh_final_iwit_pending (identical to fallback_sh_iwit_movement in every record; not added).' : 'Σ sh_sh_final_iwit_pending.'} comparison={`${rs.filter((r) => (r.shShIwitPending ?? 0) > 0).length} records`} onClick={() => openDrawer({ kind: 'list', title: 'Pending SH→SH movement', keys: rs.filter((r) => (r.shShIwitPending ?? 0) > 0).map((r) => r.key) })} />
        <KpiCard label="SH→DS IWIT, 7-day avg" value={fmtNum(avgDs, 1)} unit="/day" explanation="Σ SH_DS_IWIT_7D_Avg across selected records." />
        <KpiCard label="SH→SH IWIT, 7-day avg" value={fmtNum(avgSh, 1)} unit="/day" explanation="Σ SH_SH_IWIT_7D_Avg across selected records." />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Daily movement" subtitle={`IWIT daily columns present in the workbook (${trend.length} dates). Units across selected records.`} />
          <GroupedBars data={trend} height={250} series={[{ key: 'shds', label: 'SH→DS IWIT', color: C.s1 }, { key: 'own', label: 'SH own→DS IWIT', color: C.s2 }, { key: 'shsh', label: 'SH→SH IWIT', color: S3 }]} />
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Pending SH→DS by FC" subtitle="Σ sh_ds_final_iwit_pending. Click to drill down." />
          {pendingFcs.length ? <HBars data={pendingFcs.slice(0, 12)} onSelect={(id) => id && openDrawer({ kind: 'fc', fc: id })} labelWidth={170} rowHeight={22} /> : <p className="text-[13px] text-ink-3">No pending SH→DS movement in the selection.</p>}
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader title="City, zonal & national excess" subtitle="These fields repeat across records, so they are counted once per group rather than summed per row." />
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[['National excess', exN, gN?.name], ['Zonal excess', exZ, gZ?.name], ['City excess', exC, gC?.name]].map(([l, v, g]) => (
            <div key={l as string} className="rounded-xl bg-line-2 px-4 py-3">
              <div className="text-[12px] font-medium text-ink-3">{l as string}</div>
              <div className="tnum text-[22px] font-semibold tracking-[-0.02em]">{fmtNum(v as number | null, 1)}</div>
              <div className="text-[11px] text-ink-3">{g ? `Counted once per ${g}` : 'Varies per record — summed per row'}</div>
            </div>
          ))}
        </div>
        <DataTable rows={excessRows} rowKey={(x) => x.fsn} searchable={false} pageSize={10} exportName="excess_by_sku"
          columns={[
            { id: 'title', header: 'SKU', value: (x) => x.title, render: (x) => <LinkText onClick={() => openDrawer({ kind: 'sku', fsn: x.fsn })}>{x.title}</LinkText> },
            { id: 'nat', header: 'National_excess', align: 'right', value: (x) => x.national, render: (x) => fmtNum(x.national, 2) },
            { id: 'zon', header: 'Zonal_excess (Σ zones)', align: 'right', value: (x) => x.zonal, render: (x) => fmtNum(x.zonal, 2) },
            { id: 'zl', header: 'Zones', value: (x) => x.zones },
            { id: 'cty', header: 'City_excess (Σ cities)', align: 'right', value: (x) => x.city, render: (x) => fmtNum(x.city, 2) },
            { id: 'cl', header: 'Cities', value: (x) => x.cities },
          ]} initialSort={{ id: 'cty', dir: 'desc' }} />
      </Card>

      <Card>
        <DataTable title="SKU-wise movement and exception explanations" subtitle="Records with pending SH→DS or SH→SH movement. Remarks are verbatim from the workbook." rows={moving} rowKey={(r) => r.key} columns={mvCols} onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'pds', dir: 'desc' }} exportName="stock_movement" />
      </Card>
    </>
  );
}
