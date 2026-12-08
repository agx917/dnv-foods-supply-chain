import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { aggregateBy, bucketOrder, FORMULAS, type GroupRow } from '../data/metrics';
import { fmtNum } from '../data/format';
import { Card, PageHeader, Segmented } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';
import { groupColumns, pick, useRecordColumns } from '../components/columns';

export function SkuExplorer() {
  const { filtered: rs, openDrawer, thresholds: t } = useStore();
  const [view, setView] = useState<'records' | 'skus'>('records');
  const all = useRecordColumns();

  // ATP DOH sorts by bucket order, not alphabetically
  const atpDoh = { ...all.atpDoh, sortValue: (r: (typeof rs)[number]) => (r.atpDohBucket ? bucketOrder(r.atpDohBucket) : null) };
  const qohDoh = { ...all.qohDoh, sortValue: (r: (typeof rs)[number]) => (r.qohDohBucket ? bucketOrder(r.qohDohBucket) : null) };
  const cols = [
    ...pick(all, ['title', 'fsn', 'brand', 'category', 'city', 'fc', 'qoh', 'hubAtp', 'dsAtp', 'openPo', 'totalDs', 'instockDs', 'oosDs', 'instockPct', 'dsShare']),
    atpDoh,
    qohDoh,
    ...pick(all, ['drr7d', 'po7d', 'gap', 'priority', 'zone', 'fdrr', 'sales', 'remarks', 'waterfall'], ['gap', 'priority', 'zone', 'fdrr', 'sales', 'remarks', 'waterfall']),
  ];

  const skus = useMemo(() => aggregateBy(rs, (r) => r.fsn, (items, k) => ({ label: items[0].title, sub: k })), [rs]);
  const skuCols: Column<GroupRow>[] = groupColumns('SKU', (g) => openDrawer({ kind: 'sku', fsn: g.id }), [
    { id: 'category', header: 'Category', value: (g) => g.items[0].category },
    { id: 'fcsN', header: 'FCs', align: 'right', value: (g) => g.fcs },
    { id: 'citiesN', header: 'Cities', align: 'right', value: (g) => g.cities },
  ], { healthy: t.healthyInstockPct, severe: t.severeInstockPct });
  skuCols.push({ id: 'sales', header: 'Sales (window)', align: 'right', tip: 'Σ Sales_* across FCs', value: (g) => g.salesTotal, render: (g) => fmtNum(g.salesTotal) });

  return (
    <>
      <PageHeader title="SKU Intelligence" subtitle="Every product at every city and fulfilment centre. Use the global search (title, FSN, city, FC, brand, category) or the table search; click a product for its full intelligence page." />
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-ink-3">{rs.length} SKU-FC records · {skus.length} unique SKUs (FSN)</p>
          <Segmented value={view} onChange={setView} options={[{ value: 'records', label: 'SKU × FC records' }, { value: 'skus', label: 'SKU summary' }]} />
        </div>
        {view === 'records' ? (
          <DataTable
            rows={rs}
            rowKey={(r) => r.key}
            columns={cols}
            onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })}
            initialSort={{ id: 'hubAtp', dir: 'desc' }}
            sortPresets={[
              { label: 'Highest hub ATP', id: 'hubAtp', dir: 'desc' },
              { label: 'Lowest dark-store ATP', id: 'dsAtp', dir: 'asc' },
              { label: 'Highest hub-to-DS ATP gap', id: 'gap', dir: 'desc' },
              { label: 'Highest OOS count', id: 'oosDs', dir: 'desc' },
              { label: 'Lowest instock %', id: 'instockPct', dir: 'asc' },
              { label: 'Highest open PO', id: 'openPo', dir: 'desc' },
              { label: 'Lowest ATP DOH', id: 'atpDoh', dir: 'asc' },
            ]}
            searchPlaceholder="Title, FSN, city, FC, brand…"
            exportName="sku_explorer"
            exportNotes={[FORMULAS.instockPct, FORMULAS.dsShare]}
            pageSize={25}
          />
        ) : (
          <DataTable
            rows={skus}
            rowKey={(g) => g.id}
            columns={skuCols}
            onRowClick={(g) => openDrawer({ kind: 'sku', fsn: g.id })}
            initialSort={{ id: 'oosDs', dir: 'desc' }}
            exportName="sku_summary"
            exportNotes={['Ratios are weighted across all FC records of the SKU.', FORMULAS.instockPct, FORMULAS.dsShare]}
          />
        )}
        <p className="mt-3 text-[12px] text-ink-3">DRR_7D is shown per record and never summed. Instock % and DS share in the SKU summary are ratios of sums across the SKU's FCs; N/A when the denominator is zero. “Lowest ATP DOH” sorts by the workbook bucket order (&lt;2DOH first).</p>
      </Card>
    </>
  );
}
