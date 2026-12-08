import { useState } from 'react';
import { useStore } from '../state/store';
import { FORMULAS } from '../data/metrics';
import { fmtDateTime, fmtNum } from '../data/format';
import { Badge, Button, Card, CardHeader, LinkText, PageHeader, Segmented, severityTone } from '../components/ui';
import { DataTable } from '../components/DataTable';
import type { ColumnProfile } from '../data/types';

export function DataQuality() {
  const { dataset, openDrawer, reloadBundled } = useStore();
  const [sheet, setSheet] = useState<'Sheet1' | 'Sheet2'>('Sheet1');
  if (!dataset) return null;
  const m = dataset.meta;
  const counts = { error: 0, warning: 0, info: 0, ok: 0 };
  dataset.quality.forEach((q) => counts[q.severity]++);
  const range = (d: string[]) => (d.length ? `${d[0]} → ${d[d.length - 1]} (${d.length} columns)` : 'none');

  return (
    <>
      <PageHeader title="Data Quality & Source" subtitle="How the workbook was read, how every metric is calculated, and every inconsistency found. Nothing is silently reconciled." right={m.source === 'upload' ? <Button onClick={() => void reloadBundled()}>Reload bundled workbook</Button> : undefined} />

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Source" />
          <dl className="space-y-2 text-[13px]">
            {[
              ['File', m.fileName],
              ['Size', `${fmtNum(m.fileSize / 1024, 1)} KB`],
              ['Loaded from', m.source === 'upload' ? 'User upload (this browser)' : 'Bundled workbook'],
              ['Sheets', m.sheetNames.join(', ')],
              ['Sheet1', `${m.sheet1Rows} rows × ${m.sheet1Cols} columns`],
              ['Sheet2', `${m.sheet2Rows} rows × ${m.sheet2Cols} columns`],
            ].map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-ink-3">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
          </dl>
        </Card>
        <Card>
          <CardHeader title="Freshness" subtitle="Workbook data time and load time are tracked separately." />
          <dl className="space-y-2 text-[13px]">
            <div className="flex justify-between gap-4"><dt className="text-ink-3">Data as of (last_updated_at)</dt><dd className="text-right font-medium">{m.lastUpdatedValues.length ? m.lastUpdatedValues.map((v) => <div key={v}>{fmtDateTime(v)}<div className="font-mono text-[11px] font-normal text-ink-3">{v}</div></div>) : 'N/A'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-3">Loaded into dashboard</dt><dd className="text-right font-medium">{fmtDateTime(m.loadedAt)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-3">Sales_ dates</dt><dd className="text-right">{range(m.salesDates)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-3">PO_Raised_ dates</dt><dd className="text-right">{range(m.poDates)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-3">Sched_ dates</dt><dd className="text-right">{range(m.schedDates)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-3">IRN_ dates</dt><dd className="text-right">{range(m.irnDates)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-3">SH_DS_IWIT_ dates</dt><dd className="text-right">{range(m.iwitDates)}</dd></div>
          </dl>
        </Card>
        <Card>
          <CardHeader title="Check summary" />
          <div className="grid grid-cols-2 gap-3">
            {([['error', 'Errors'], ['warning', 'Warnings'], ['info', 'Notes'], ['ok', 'Passed']] as const).map(([k, l]) => (
              <div key={k} className="rounded-xl bg-line-2 px-3 py-2.5"><div className="text-[12px] text-ink-3">{l}</div><div className="tnum text-[22px] font-semibold"><Badge tone={severityTone(k)} className="!text-[16px]">{counts[k]}</Badge></div></div>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-ink-3">Primary key: City + FC_Code + FSN. Sheet2 is matched on the same key and never added to Sheet1 totals.</p>
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader title="Data-quality findings" subtitle="Ordered by severity." />
        <div className="divide-y divide-line-2">
          {dataset.quality.map((q) => (
            <div key={q.id} className="py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={severityTone(q.severity)}>{q.severity === 'ok' ? 'Passed' : q.severity === 'info' ? 'Note' : q.severity === 'warning' ? 'Warning' : 'Error'}</Badge>
                <span className="text-[14px] font-medium">{q.title}</span>
                {q.count !== undefined && <span className="tnum text-[12px] text-ink-3">({q.count})</span>}
                {q.recordKeys?.length ? <LinkText onClick={() => openDrawer({ kind: 'list', title: q.title, description: q.detail, keys: q.recordKeys ?? [] })} className="text-[12px]">View records ›</LinkText> : null}
              </div>
              <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{q.detail}</p>
              {q.sample && (
                <div className="scroll-thin mt-2 max-h-56 overflow-auto rounded-lg border border-line">
                  <table className="w-full text-[12px]">
                    <thead className="sticky top-0 bg-[#fafafc]"><tr>{q.sample.columns.map((c) => <th key={c} className="px-3 py-1.5 text-left font-medium text-ink-3">{c}</th>)}</tr></thead>
                    <tbody>{q.sample.rows.map((r, i) => <tr key={i} className="border-t border-line-2">{r.map((v, j) => <td key={j} className="tnum px-3 py-1.5">{v ?? '—'}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card className="mb-6">
        <CardHeader title="Total reconciliation" subtitle="Each total is summed twice: directly from the raw sheet cells, and from the typed records the dashboard uses. They must match exactly." />
        <div className="scroll-thin overflow-auto rounded-xl border border-line">
          <table className="w-full text-[13px]">
            <thead className="bg-[#fafafc] text-[12px] text-ink-3"><tr><th className="px-3 py-2 text-left font-medium">Field</th><th className="px-3 py-2 text-right font-medium">Raw sheet sum</th><th className="px-3 py-2 text-right font-medium">Engine sum</th><th className="px-3 py-2 text-right font-medium">Status</th></tr></thead>
            <tbody>
              {dataset.reconciliation.map((r) => (
                <tr key={r.field} className="border-t border-line-2"><td className="px-3 py-2 font-mono text-[12px]">{r.field}</td><td className="tnum px-3 py-2 text-right">{fmtNum(r.sourceSum, Number.isInteger(r.sourceSum ?? 0) ? 0 : 2)}</td><td className="tnum px-3 py-2 text-right">{fmtNum(r.engineSum, Number.isInteger(r.engineSum ?? 0) ? 0 : 2)}</td><td className="px-3 py-2 text-right"><Badge tone={r.match ? 'good' : 'bad'}>{r.match ? 'Match' : 'Mismatch'}</Badge></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mb-6">
        <CardHeader title="Metric definitions & aggregation rules" />
        <div className="grid gap-x-8 gap-y-2 text-[13px] text-ink-2 md:grid-cols-2">
          {Object.values(FORMULAS).map((f) => <p key={f} className="font-mono text-[12px]">{f}</p>)}
          <p>QOH (physical hub stock), ATP_Current (hub available), DS_atp (dark-store available) and Open_PO (ordered, not stock) are always reported separately.</p>
          <p>Ratios are computed as ratio-of-sums at the displayed level; percentages and DOH values are never summed or averaged across rows. A zero denominator shows N/A.</p>
          <p>Total_DS_Count, Instock_DS_Count and OOS_DS_Count are SKU-store observations, not unique physical stores (no store IDs exist in the workbook).</p>
          <p>DRR_7D, Total_rolled_fdrr and Mins_FDRR are per-record rates and are not summed. Aggregate demand uses Sales_ columns directly.</p>
          <p>fallback_atp / fallback_open_po reference another FC’s row and are not added to hub totals.</p>
          <p>DOH uses the workbook bucket fields as-is. The only custom formula is “Observed DS cover” on the Sales page, labelled where used.</p>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[15px] font-semibold">Column profile</h3>
          <Segmented size="sm" value={sheet} onChange={setSheet} options={[{ value: 'Sheet1', label: `Sheet1 (${m.sheet1Cols})` }, { value: 'Sheet2', label: `Sheet2 (${m.sheet2Cols})` }]} />
        </div>
        <DataTable<ColumnProfile>
          rows={dataset.profiles.filter((p) => p.sheet === sheet)}
          rowKey={(p) => `${p.sheet}.${p.name}`}
          columns={[
            { id: 'index', header: '#', align: 'right', value: (p) => p.index },
            { id: 'name', header: 'Column (original name)', value: (p) => p.name, render: (p) => <span className="font-mono text-[12px]">{p.name}</span> },
            { id: 'type', header: 'Detected type', value: (p) => p.inferredType, render: (p) => <Badge tone={p.inferredType === 'empty' ? 'neutral' : p.inferredType === 'mixed' ? 'warn' : 'info'} dot={false}>{p.inferredType}</Badge> },
            { id: 'nonBlank', header: 'Non-blank', align: 'right', value: (p) => p.nonBlank },
            { id: 'blank', header: 'Blank', align: 'right', value: (p) => p.blank },
            { id: 'distinct', header: 'Distinct', align: 'right', value: (p) => p.distinct },
            { id: 'sample', header: 'Sample value', value: (p) => p.sample, render: (p) => <span className="block max-w-[360px] truncate text-[12px] text-ink-2">{p.sample || '—'}</span> },
          ]}
          initialSort={{ id: 'index', dir: 'asc' }}
          pageSize={25}
          exportName={`column_profile_${sheet}`}
        />
      </Card>
    </>
  );
}
