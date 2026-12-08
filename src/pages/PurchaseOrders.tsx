import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { aggregate, aggregateBy, groupBy, seriesTotals, sumNullable } from '../data/metrics';
import { num } from '../data/parser';
import { fmtNum } from '../data/format';
import { Card, CardHeader, PageHeader, Pill, Unavailable } from '../components/ui';
import { KpiCard } from '../components/KpiCard';
import { C, GroupedBars, HBars, VBars } from '../components/charts';
import { DataTable, type Column } from '../components/DataTable';
import { pick, useRecordColumns } from '../components/columns';
import type { EnrichedRecord } from '../data/types';
import type { GroupRow } from '../data/metrics';

const PO_FIELDS = ['last_received_po_qty', 'last_ordered_po_qty', 'last_received_irn_po_qty', 'Last Inwarding date', 'po_error', 'Not_supplied_PO_post_Rx', 'Receiving_Bucket'];

export function PurchaseOrders() {
  const { filtered: rs, dataset, openDrawer, ctx } = useStore();
  const [remark, setRemark] = useState<string | null>(null);
  const cols = useRecordColumns();
  const a = useMemo(() => aggregate(rs), [rs]);

  const poTrend = useMemo(() => {
    const po = seriesTotals(rs, (r) => r.poRaised);
    const irn = seriesTotals(rs, (r) => r.irn);
    const dates = [...new Set([...po.map((p) => p.date), ...irn.map((p) => p.date)])].sort();
    return dates.map((d) => ({ date: d, po: po.find((p) => p.date === d)?.value ?? null, irn: irn.find((p) => p.date === d)?.value ?? null }));
  }, [rs]);

  const remarks = useMemo(() => [...groupBy(rs, (r) => r.poRemarks || '(blank)').entries()].map(([k, items]) => ({ id: k, label: k, value: items.length, extra: [{ label: 'Open PO', value: fmtNum(sumNullable(items.map((r) => r.openPo))) }] })).sort((x, y) => y.value - x.value), [rs]);
  const recv = useMemo(() => [...groupBy(rs, (r) => r.receivingBucket || '(blank)').entries()].map(([k, items]) => ({ id: k, label: k, value: items.length })), [rs]);
  const fcs = useMemo(() => aggregateBy(rs, (r) => r.fcCode, (items, k) => ({ label: `${items[0].city} · ${k}`, sub: k })).sort((x, y) => (y.openPo ?? 0) - (x.openPo ?? 0)), [rs]);
  const skus = useMemo(() => aggregateBy(rs, (r) => r.fsn, (items) => ({ label: items[0].title })), [rs]);

  const profiles = dataset?.profiles ?? [];
  const blank = PO_FIELDS.filter((f) => profiles.find((p) => p.sheet === 'Sheet1' && p.name === f)?.inferredType === 'empty');
  const missing = PO_FIELDS.filter((f) => !dataset?.sheet1Headers.includes(f));
  const notSupplied = profiles.find((p) => p.name === 'Not_supplied_PO_post_Rx');

  const fillRate0 = rs.filter((r) => /fill rate 0%/i.test(r.waterfallSub)).length;
  const reviewBuy = rs.filter((r) => (r.openPo ?? 0) > 0 && ((r.poExcess ?? 0) > 0 || (ctx?.highAtpBucket && r.atpDohBucket === ctx.highAtpBucket)));
  const exceptions = rs.filter((r) => (r.poExcess ?? 0) > 0 || r.poError || (remark ? r.poRemarks === remark : false));
  const tableRows = remark ? rs.filter((r) => (r.poRemarks || '(blank)') === remark) : rs.filter((r) => (r.openPo ?? 0) > 0);

  const poCols: Column<EnrichedRecord>[] = [
    ...pick(cols, ['title', 'city', 'fc', 'openPo', 'po7d']),
    { id: 'po45', header: 'PO raised 45D', align: 'right', tip: 'Total_PO_Raised_45D', value: (r) => r.totalPoRaised45d, render: (r) => fmtNum(r.totalPoRaised45d) },
    { id: 'irn7', header: 'IRN 7D', align: 'right', tip: 'Total_IRN_7D', value: (r) => r.totalIrn7d, render: (r) => fmtNum(r.totalIrn7d) },
    { id: 'irn45', header: 'IRN 45D', align: 'right', tip: 'Total_IRN_45D', value: (r) => r.totalIrn45d, render: (r) => fmtNum(r.totalIrn45d) },
    { id: 'poEx', header: 'PO_Excess', align: 'right', value: (r) => r.poExcess, render: (r) => <span className={(r.poExcess ?? 0) > 0 ? 'font-medium text-warn' : ''}>{fmtNum(r.poExcess)}</span> },
    { id: 'schedEx', header: 'Sched_Excess', align: 'right', hidden: true, value: (r) => r.schedExcess, render: (r) => fmtNum(r.schedExcess) },
    { id: 'schedShort', header: 'Sched_Shortfall', align: 'right', value: (r) => r.schedShortfall, render: (r) => fmtNum(r.schedShortfall, 2) },
    { id: 'poRem', header: 'po_remarks', value: (r) => r.poRemarks },
    { id: 'recv', header: 'Receiving_Bucket', hidden: true, value: (r) => r.receivingBucket },
    { id: 'fr', header: 'Last3PO fill rate', align: 'right', hidden: true, tip: 'Last3PO (as stored)', value: (r) => num(r.raw, 'Last3PO'), render: (r) => (num(r.raw, 'Last3PO') === null ? <span className="text-ink-4">blank</span> : fmtNum(num(r.raw, 'Last3PO'), 2)) },
    ...pick(cols, ['hubAtp', 'atpDoh'], ['atpDoh']),
  ];

  const skuCols: Column<GroupRow>[] = [
    { id: 'label', header: 'SKU', sticky: true, minW: '200px', value: (g) => g.label, render: (g) => <button className="text-left font-medium hover:text-info" onClick={(e) => { e.stopPropagation(); openDrawer({ kind: 'sku', fsn: g.id }); }}>{g.label}</button> },
    { id: 'openPo', header: 'Open PO', align: 'right', value: (g) => g.openPo, render: (g) => fmtNum(g.openPo) },
    { id: 'po7', header: 'PO raised 7D', align: 'right', value: (g) => g.poRaised7d, render: (g) => fmtNum(g.poRaised7d) },
    { id: 'po45', header: 'PO raised 45D', align: 'right', value: (g) => g.poRaised45d, render: (g) => fmtNum(g.poRaised45d) },
    { id: 'irn45', header: 'IRN 45D', align: 'right', value: (g) => g.irn45d, render: (g) => fmtNum(g.irn45d) },
    { id: 'pend', header: 'Raised 45D − IRN 45D', align: 'right', tip: 'Σ Total_PO_Raised_45D − Σ Total_IRN_45D (not received in window)', value: (g) => (g.poRaised45d !== null && g.irn45d !== null ? g.poRaised45d - g.irn45d : null), render: (g) => fmtNum(g.poRaised45d !== null && g.irn45d !== null ? g.poRaised45d - g.irn45d : null) },
    { id: 'hubAtp', header: 'Hub ATP', align: 'right', value: (g) => g.hubAtp, render: (g) => fmtNum(g.hubAtp) },
    { id: 'poEx', header: 'PO excess', align: 'right', value: (g) => g.poExcess, render: (g) => fmtNum(g.poExcess) },
  ];

  return (
    <>
      <PageHeader title="Purchase Orders & Inwarding" subtitle="Open purchase orders are ordered quantities, not received stock. IRN (inward receipt) fields show what was actually received." />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Open PO" value={fmtNum(a.openPo)} explanation="Σ Open_PO — not available stock." comparison={`${rs.filter((r) => (r.openPo ?? 0) > 0).length} records`} />
        <KpiCard label="PO raised 7D" value={fmtNum(a.poRaised7d)} explanation="Σ Total_PO_Raised_7D." />
        <KpiCard label="PO raised 45D" value={fmtNum(a.poRaised45d)} explanation="Σ Total_PO_Raised_45D." />
        <KpiCard label="IRN 45D" value={fmtNum(a.irn45d)} tone={a.irn45d === 0 && (a.poRaised45d ?? 0) > 0 ? 'bad' : undefined} explanation="Σ Total_IRN_45D — units inwarded." comparison={`IRN 7D: ${fmtNum(a.irn7d)}`} />
        <KpiCard label="PO excess" value={fmtNum(a.poExcess)} tone={(a.poExcess ?? 0) > 0 ? 'warn' : undefined} explanation="Σ PO_Excess (workbook)." comparison={`${rs.filter((r) => (r.poExcess ?? 0) > 0).length} records`} onClick={() => openDrawer({ kind: 'list', title: 'Records with PO_Excess > 0', keys: rs.filter((r) => (r.poExcess ?? 0) > 0).map((r) => r.key) })} />
        <KpiCard label="Sched shortfall" value={fmtNum(a.schedShortfall)} explanation="Σ Sched_Shortfall (workbook)." />
      </div>

      {(a.poRaised45d ?? 0) > 0 && a.irn45d === 0 && (
        <div className="mb-6 rounded-2xl border border-bad/20 bg-bad-bg px-5 py-4 text-[13px] text-bad">
          <strong>No inwarding recorded:</strong> {fmtNum(a.poRaised45d)} units were raised on PO in 45 days, but Total_IRN_45D is 0 for every record in this selection.{fillRate0 > 0 && <> {fillRate0} records carry a Waterfall_Sub_Remark of the form “Fill rate 0% (last 3 expired POs)”.</>} Interpretation (not stated in the workbook): POs are not being fulfilled by the supplier — confirm with the source system before acting.
        </div>
      )}

      <div className="mb-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="PO raised vs IRN by date" subtitle={`Daily PO_Raised_ and IRN_ columns present in the workbook (${poTrend.length} dates). Click a bar to see that day’s POs.`} />
          <GroupedBars data={poTrend} series={[{ key: 'po', label: 'PO raised', color: C.s1 }, { key: 'irn', label: 'IRN (inwarded)', color: C.s2 }]} height={250}
            onSelect={(d) => { const ks = rs.filter((r) => (r.poRaised.find((p) => p.date === d)?.value ?? 0) > 0).map((r) => r.key); if (ks.length) openDrawer({ kind: 'list', title: `PO raised on ${d}`, keys: ks }); }} />
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="po_remarks" subtitle="Records per remark (verbatim). Click to filter the table." right={remark ? <Pill onRemove={() => setRemark(null)}>{remark}</Pill> : undefined} />
          <VBars data={remarks} selected={remark} onSelect={setRemark} height={250} color={C.s1} />
        </Card>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="FC-wise open PO" subtitle="Σ Open_PO. Click to drill down." />
          <HBars data={fcs.filter((f) => (f.openPo ?? 0) > 0).slice(0, 15).map((f) => ({ id: f.id, label: f.label, value: f.openPo, extra: [{ label: 'Hub ATP', value: fmtNum(f.hubAtp) }] }))} onSelect={(id) => id && openDrawer({ kind: 'fc', fc: id })} labelWidth={190} rowHeight={22} />
        </Card>
        <Card>
          <CardHeader title="Receiving & supply data availability" />
          <VBars data={recv} height={150} color={C.s1} />
          <div className="mt-3 space-y-2">
            {blank.map((f) => <Unavailable key={f} field={f} />)}
            {missing.map((f) => <Unavailable key={f} field={f} note="column not present in Sheet1" />)}
            {notSupplied && notSupplied.inferredType !== 'empty' && (
              <p className="text-[12px] text-ink-3">Not_supplied_PO_post_Rx is populated for {notSupplied.nonBlank} of {notSupplied.nonBlank + notSupplied.blank} records ({notSupplied.distinct} distinct value{notSupplied.distinct === 1 ? '' : 's'}: {notSupplied.sample}).</p>
            )}
          </div>
        </Card>
      </div>

      <Card className="mb-6">
        <DataTable title="SKU-wise pending PO analysis" subtitle="Aggregated across FCs. “Raised 45D − IRN 45D” is quantity raised but not inwarded in the 45-day window." rows={skus} rowKey={(g) => g.id} columns={skuCols} onRowClick={(g) => openDrawer({ kind: 'sku', fsn: g.id })} initialSort={{ id: 'openPo', dir: 'desc' }} exportName="sku_pending_po" searchable={false} />
      </Card>

      <Card className="mb-6">
        <DataTable title="Additional procurement may need review" subtitle={`Open_PO > 0 AND (PO_Excess > 0 OR ATP_DOH_Bucket = ${ctx?.highAtpBucket ?? 'highest'}) — existing upstream stock or workbook-flagged PO excess.`} rows={reviewBuy} rowKey={(r) => r.key} columns={poCols} onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'openPo', dir: 'desc' }} exportName="po_review" />
      </Card>

      <Card className="mb-6">
        <DataTable title="PO exceptions" subtitle="PO_Excess > 0 or po_error populated." rows={exceptions.filter((r) => (r.poExcess ?? 0) > 0 || r.poError)} rowKey={(r) => r.key} columns={poCols} onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'poEx', dir: 'desc' }} exportName="po_exceptions" searchable={false} />
      </Card>

      <Card>
        <DataTable title={remark ? `Records with po_remarks = ${remark}` : 'Records with open PO'} rows={tableRows} rowKey={(r) => r.key} columns={poCols} onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'openPo', dir: 'desc' }} exportName="open_po" />
      </Card>
    </>
  );
}
