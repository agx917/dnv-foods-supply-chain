import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { groupBy, sumNullable } from '../data/metrics';
import { fmtNum } from '../data/format';
import { Badge, Card, CardHeader, LinkText, PageHeader, Pill } from '../components/ui';
import { KpiCard } from '../components/KpiCard';
import { C, HBars } from '../components/charts';
import { DataTable, type Column } from '../components/DataTable';
import type { ExceptionRecord } from '../data/types';

export function WaterfallExceptions() {
  const { dataset, filtered, all, openDrawer, byKey } = useStore();
  const [primary, setPrimary] = useState<string | null>(null);
  const [remark, setRemark] = useState<string | null>(null);

  // Sheet2 rows follow the global filters through their matching Sheet1 record
  const visibleKeys = useMemo(() => new Set(filtered.map((r) => r.key)), [filtered]);
  const filtersActive = filtered.length !== all.length;
  const ex = useMemo(() => (dataset?.exceptions ?? []).filter((e) => !filtersActive || visibleKeys.has(e.key)), [dataset, visibleKeys, filtersActive]);
  const rows = ex.filter((e) => (!primary || e.waterfallPrimary === primary) && (!remark || e.remarks === remark));

  const byPrimary = [...groupBy(ex, (e) => e.waterfallPrimary || '(blank)').entries()].map(([k, items]) => ({ id: k, label: k, value: items.length, extra: [{ label: 'Hub ATP', value: fmtNum(sumNullable(items.map((e) => e.hubAtp))) }, { label: 'DS ATP', value: fmtNum(sumNullable(items.map((e) => e.dsAtp))) }] })).sort((a, b) => b.value - a.value);
  const byRemark = [...groupBy(ex, (e) => e.remarks || '(blank)').entries()].map(([k, items]) => ({ id: k, label: k, value: items.length })).sort((a, b) => b.value - a.value);
  const bySub = [...groupBy(ex, (e) => `${e.waterfallPrimary}||${e.waterfallSub}`).entries()].map(([k, items]) => ({ primary: k.split('||')[0], sub: k.split('||')[1], n: items.length, items })).sort((a, b) => b.n - a.n);

  const cols: Column<ExceptionRecord>[] = [
    { id: 'row', header: 'Sheet2 row', align: 'right', value: (e) => e.rowNumber },
    { id: 'title', header: 'Product', sticky: true, minW: '200px', value: (e) => e.title, render: (e) => <LinkText onClick={() => openDrawer({ kind: 'sku', fsn: e.fsn })} className="font-medium text-ink hover:text-info">{e.title}</LinkText> },
    { id: 'fsn', header: 'FSN', hidden: true, value: (e) => e.fsn },
    { id: 'city', header: 'City', value: (e) => e.city },
    { id: 'fc', header: 'FC_Code', value: (e) => e.fcCode, render: (e) => <span className="font-mono text-[12px]">{e.fcCode}</span> },
    { id: 'hub', header: 'ATP_Current', align: 'right', value: (e) => e.hubAtp, render: (e) => fmtNum(e.hubAtp) },
    { id: 'ds', header: 'DS_atp', align: 'right', value: (e) => e.dsAtp, render: (e) => fmtNum(e.dsAtp) },
    { id: 'po', header: 'Open_PO', align: 'right', value: (e) => e.openPo, render: (e) => fmtNum(e.openPo) },
    { id: 'poRem', header: 'po_remarks', value: (e) => e.poRemarks },
    { id: 'rem', header: 'remarks', value: (e) => e.remarks },
    { id: 'wp', header: 'Waterfall_Loss_Primary', value: (e) => e.waterfallPrimary, render: (e) => <Badge tone={e.waterfallPrimary === 'Instock' ? 'good' : 'warn'} dot={false}>{e.waterfallPrimary}</Badge> },
    { id: 'ws', header: 'Waterfall_Sub_Remark', minW: '280px', value: (e) => e.waterfallSub, render: (e) => <span className="block max-w-[420px] text-[12px] text-ink-2">{e.waterfallSub}</span> },
    { id: 's1', header: 'Sheet1 record', value: (e) => (byKey.has(e.key) ? `Row ${byKey.get(e.key)!.rowNumber}` : 'Not found'),
      render: (e) => (byKey.has(e.key) ? <LinkText onClick={() => openDrawer({ kind: 'record', key: e.key })}>Open row {byKey.get(e.key)!.rowNumber} ›</LinkText> : <Badge tone="bad">Not in Sheet1</Badge>) },
  ];

  return (
    <>
      <PageHeader title="Waterfall Exceptions" subtitle="Sheet2 is a separate exception/reference view that overlaps with Sheet1. Its quantities are shown here only and are never added to Sheet1 totals. Each row links to its Sheet1 record via City + FC_Code + FSN." />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Sheet2 exception rows" value={fmtNum(ex.length)} explanation={`Of ${dataset?.meta.sheet2Rows ?? 0} rows in Sheet2${filtersActive ? ' (global filters applied via Sheet1 match)' : ''}.`} />
        <KpiCard label="Matched to Sheet1" value={fmtNum(ex.filter((e) => byKey.has(e.key)).length)} explanation="City + FC_Code + FSN found in Sheet1." tone="good" />
        <KpiCard label="Hub ATP in exceptions" value={fmtNum(sumNullable(ex.map((e) => e.hubAtp)))} explanation="Σ ATP_Current, Sheet2 only — a subset of the Sheet1 total, not additional stock." />
        <KpiCard label="DS ATP in exceptions" value={fmtNum(sumNullable(ex.map((e) => e.dsAtp)))} explanation="Σ DS_atp, Sheet2 only — subset of Sheet1." />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Waterfall_Loss_Primary" subtitle="Rows per classification (verbatim). Click to filter." />
          <HBars data={byPrimary} selected={primary} onSelect={setPrimary} color={C.s1} labelWidth={160} />
        </Card>
        <Card>
          <CardHeader title="remarks" subtitle="Rows per remark (verbatim). Click to filter." />
          <HBars data={byRemark} selected={remark} onSelect={setRemark} color={C.s1} labelWidth={160} />
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader title="Sub-remark explanations" subtitle="Waterfall_Sub_Remark grouped under its primary classification. Text is reproduced exactly; it is source commentary, not a conclusion drawn by this dashboard." />
        <div className="divide-y divide-line-2">
          {bySub.filter((s) => !primary || s.primary === primary).slice(0, 14).map((s) => (
            <button key={s.primary + s.sub} onClick={() => openDrawer({ kind: 'list', title: `${s.primary}: ${s.sub.slice(0, 60)}`, keys: s.items.map((e) => e.key), description: s.sub })} className="flex w-full items-start justify-between gap-4 py-2.5 text-left hover:bg-[#fafafc]">
              <span className="min-w-0"><Badge tone="neutral" dot={false} className="mr-2">{s.primary}</Badge><span className="text-[13px] text-ink-2">{s.sub || '—'}</span></span>
              <span className="tnum shrink-0 text-[13px] font-semibold">{s.n}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <DataTable title="Exception rows" toolbar={<div className="flex gap-1.5">{primary && <Pill onRemove={() => setPrimary(null)}>{primary}</Pill>}{remark && <Pill onRemove={() => setRemark(null)}>{remark}</Pill>}</div>}
          rows={rows} rowKey={(e) => `${e.rowNumber}`} columns={cols} onRowClick={(e) => byKey.has(e.key) && openDrawer({ kind: 'record', key: e.key })} initialSort={{ id: 'row', dir: 'asc' }} exportName="sheet2_waterfall_exceptions"
          exportNotes={['Sheet2 is a separate exception view; quantities are a subset of Sheet1 and must not be added to Sheet1 totals.']} />
      </Card>
    </>
  );
}
