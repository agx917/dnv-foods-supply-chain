import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { groupBy, sortBuckets, sumNullable } from '../data/metrics';
import { num } from '../data/parser';
import { fmtNum } from '../data/format';
import { Card, CardHeader, PageHeader, Pill, Segmented, cx, Unavailable } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';
import { pick, useRecordColumns } from '../components/columns';
import { C, VBars } from '../components/charts';
import type { EnrichedRecord } from '../data/types';

type Field = 'qohDohBucket' | 'atpDohBucket' | 'atpSchedDohBucket' | 'atpPoDohBucket' | 'storeAtpDohBucket';
const FIELDS: { id: Field; label: string; src: string; desc: string }[] = [
  { id: 'qohDohBucket', label: 'QOH DOH', src: 'QOH_DOH_Bucket', desc: 'Coverage of hub physical stock (QOH).' },
  { id: 'atpDohBucket', label: 'ATP DOH', src: 'ATP_DOH_Bucket', desc: 'Coverage of hub available-to-promise stock (ATP_Current).' },
  { id: 'atpSchedDohBucket', label: 'ATP + Sched', src: 'ATP_Sched_DOH_Bucket', desc: 'Hub ATP plus scheduled inbound.' },
  { id: 'atpPoDohBucket', label: 'ATP + PO', src: 'ATP_PO_DOH_Bucket', desc: 'Hub ATP plus open PO.' },
  { id: 'storeAtpDohBucket', label: 'Store ATP', src: 'Store_ATP_Doh_Bucket', desc: 'Coverage of dark-store ATP.' },
];

function bucketColor(label: string, low: string | undefined, high: string | undefined) {
  if (label === low) return C.bad;
  if (label === high) return C.warn;
  return C.s1;
}

export function DohAnalysis() {
  const { filtered: rs, openDrawer, dataset } = useStore();
  const [field, setField] = useState<Field>('atpDohBucket');
  const [bucket, setBucket] = useState<string | null>(null);
  const [geo, setGeo] = useState<'city' | 'fc'>('city');
  const cols = useRecordColumns();
  const f = FIELDS.find((x) => x.id === field)!;

  const buckets = useMemo(() => sortBuckets(FIELDS.flatMap((x) => rs.map((r) => r[x.id]))), [rs]);
  const low = buckets[0];
  const high = buckets[buckets.length - 1];

  const dist = buckets.map((b) => {
    const items = rs.filter((r) => r[field] === b);
    return { id: b, label: b, value: items.length, color: bucketColor(b, low, high), extra: [{ label: 'Hub QOH', value: fmtNum(sumNullable(items.map((r) => r.qoh))) }, { label: 'Hub ATP', value: fmtNum(sumNullable(items.map((r) => r.hubAtp))) }] };
  });

  const cross = useMemo(() => buckets.map((q) => buckets.map((a) => rs.filter((r) => r.qohDohBucket === q && r.atpDohBucket === a).length)), [rs, buckets]);
  const geoRows = useMemo(() => [...groupBy(rs, (r) => (geo === 'city' ? r.city : r.fcCode)).entries()].sort(([x], [y]) => x.localeCompare(y)), [rs, geo]);

  const tableRows = bucket ? rs.filter((r) => r[field] === bucket) : rs;
  const lowList = rs.filter((r) => r.atpDohBucket === low);
  const highList = rs.filter((r) => r.atpDohBucket === high && (r.hubAtp ?? 0) > 0);
  const ageing = rs.filter((r) => r.qohDohBucket === high && (r.qoh ?? 0) > 0);
  const hasExcessCols = dataset?.sheet1Headers.includes('City_excess');
  const excess = rs.filter((r) => (r.cityExcess ?? 0) > 0 || (r.zonalExcess ?? 0) > 0 || (r.nationalExcess ?? 0) > 0 || (num(r.raw, 'ATP_Excess') ?? 0) > 0 || /excess/i.test(r.remarks));
  const inwardBlank = dataset?.profiles.find((p) => p.name === 'Last Inwarding date')?.inferredType === 'empty';

  const excessCols: Column<EnrichedRecord>[] = [
    ...pick(cols, ['title', 'city', 'fc', 'qoh', 'hubAtp']),
    { id: 'atpEx', header: 'ATP_Excess', align: 'right', tip: 'ATP_Excess (workbook)', value: (r) => num(r.raw, 'ATP_Excess'), render: (r) => fmtNum(num(r.raw, 'ATP_Excess')) },
    { id: 'cityEx', header: 'City_excess', align: 'right', value: (r) => r.cityExcess, render: (r) => fmtNum(r.cityExcess, 2) },
    { id: 'zonalEx', header: 'Zonal_excess', align: 'right', value: (r) => r.zonalExcess, render: (r) => fmtNum(r.zonalExcess, 2) },
    { id: 'natEx', header: 'National_excess', align: 'right', value: (r) => r.nationalExcess, render: (r) => fmtNum(r.nationalExcess, 2) },
    { id: 'rem', header: 'remarks', value: (r) => r.remarks },
    ...pick(cols, ['atpDoh', 'qohDoh']),
  ];

  return (
    <>
      <PageHeader title="DOH & Excess Inventory" subtitle="Stock coverage uses the workbook’s own DOH bucket fields; no new DOH formula is introduced and DOH values are never summed. QOH DOH (physical stock) and ATP DOH (available stock) are shown separately." />

      <Card className="mb-6">
        <CardHeader title="Stock coverage distribution" subtitle={`${f.src} — ${f.desc} Click a bucket to filter the table.`} right={<Segmented size="sm" value={field} onChange={(v) => { setField(v); setBucket(null); }} options={FIELDS.map((x) => ({ value: x.id, label: x.label }))} />} />
        <VBars data={dist} selected={bucket} onSelect={setBucket} height={230} />
        <p className="mt-2 text-[12px] text-ink-3">Bars count SKU-FC records. Red = lowest bucket ({low}); amber = highest bucket ({high}).</p>
      </Card>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="QOH DOH vs ATP DOH" subtitle="Records per bucket pair. Off-diagonal cells show where available stock covers fewer days than physical stock." />
          <div className="scroll-thin overflow-auto">
            <table className="w-full text-[12px]">
              <thead><tr><th className="p-2 text-left font-medium text-ink-3">QOH ↓ / ATP →</th>{buckets.map((b) => <th key={b} className="p-2 text-right font-medium text-ink-3">{b}</th>)}</tr></thead>
              <tbody>
                {buckets.map((q, i) => (
                  <tr key={q} className="border-t border-line-2">
                    <td className="p-2 font-medium text-ink-2">{q}</td>
                    {cross[i].map((n, j) => (
                      <td key={j} className="p-1 text-right">
                        <button disabled={!n} onClick={() => openDrawer({ kind: 'list', title: `QOH ${q} · ATP ${buckets[j]}`, keys: rs.filter((r) => r.qohDohBucket === q && r.atpDohBucket === buckets[j]).map((r) => r.key) })}
                          className={cx('tnum w-full rounded-md px-2 py-1.5', n ? (i === j ? 'bg-info-bg font-semibold text-info hover:bg-info hover:text-white' : 'bg-warn-bg font-semibold text-warn hover:bg-warn-fill hover:text-white') : 'text-ink-4')}>
                          {n || '·'}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title={`${geo === 'city' ? 'City' : 'FC'}-wise ATP DOH distribution`} subtitle="Records per ATP_DOH_Bucket. Click a row to drill down." right={<Segmented size="sm" value={geo} onChange={setGeo} options={[{ value: 'city', label: 'City' }, { value: 'fc', label: 'FC' }]} />} />
          <div className="scroll-thin max-h-[340px] overflow-auto">
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-surface"><tr><th className="p-2 text-left font-medium text-ink-3">{geo === 'city' ? 'City' : 'FC_Code'}</th>{buckets.map((b) => <th key={b} className="p-2 text-right font-medium text-ink-3">{b}</th>)}</tr></thead>
              <tbody>
                {geoRows.map(([k, items]) => (
                  <tr key={k} className="cursor-pointer border-t border-line-2 hover:bg-[#f7f9fd]" onClick={() => openDrawer(geo === 'city' ? { kind: 'city', city: k } : { kind: 'fc', fc: k })}>
                    <td className={cx('p-2 text-ink-2', geo === 'fc' && 'font-mono text-[11px]')}>{k}</td>
                    {buckets.map((b) => {
                      const n = items.filter((r) => r.atpDohBucket === b).length;
                      const op = items.length ? n / items.length : 0;
                      return <td key={b} className="p-1 text-right"><span className="tnum inline-block min-w-8 rounded-md px-1.5 py-1" style={{ background: n ? `rgba(${b === low ? '255,59,48' : b === high ? '255,159,10' : '37,125,224'},${0.1 + op * 0.45})` : 'transparent', color: n ? '#1d1d1f' : '#c7c7cc' }}>{n || '·'}</span></td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <DataTable title={`Low DOH — ATP_DOH_Bucket ${low ?? ''}`} subtitle={`${lowList.length} records; ${lowList.filter((r) => (r.hubAtp ?? 0) <= 0).length} with zero hub ATP.`} rows={lowList} rowKey={(r) => r.key}
            columns={pick(cols, ['title', 'city', 'fc', 'hubAtp', 'dsAtp', 'drr7d', 'openPo', 'instockPct'])} onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'drr7d', dir: 'desc' }} pageSize={8} exportName="low_doh" searchable={false} />
        </Card>
        <Card>
          <DataTable title={`High DOH — ATP_DOH_Bucket ${high ?? ''}`} subtitle={`${highList.length} records with hub ATP > 0 in the highest coverage bucket.`} rows={highList} rowKey={(r) => r.key}
            columns={pick(cols, ['title', 'city', 'fc', 'qoh', 'hubAtp', 'drr7d', 'openPo', 'qohDoh'])} onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'hubAtp', dir: 'desc' }} pageSize={8} exportName="high_doh" searchable={false} />
        </Card>
      </div>

      <Card className="mb-6">
        <DataTable title="Excess stock identification" subtitle="Records with a positive City_excess, Zonal_excess, National_excess or ATP_Excess value, or a remark containing “excess”. Values are as stored in the workbook; their computation is not documented in it."
          rows={excess} rowKey={(r) => r.key} columns={excessCols} onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'atpEx', dir: 'desc' }} exportName="excess_inventory" />
        {!hasExcessCols && <Unavailable field="City_excess / Zonal_excess / National_excess" note="columns not present" />}
      </Card>

      <Card className="mb-6">
        <DataTable title="Potential ageing-risk inventory" subtitle={`Screen: QOH_DOH_Bucket = ${high} and QOH > 0 (${ageing.length} records, ${fmtNum(sumNullable(ageing.map((r) => r.qoh)))} units QOH). This is a coverage-based risk signal only.`}
          rows={ageing} rowKey={(r) => r.key} columns={pick(cols, ['title', 'city', 'fc', 'qoh', 'hubAtp', 'drr7d', 'sales', 'qohDoh', 'atpDoh', 'remarks'])} onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'qoh', dir: 'desc' }} exportName="ageing_risk" pageSize={10} />
        {inwardBlank && <div className="mt-3"><Unavailable field="Last Inwarding date" note="blank for every record, and the workbook has no batch or expiry data — actual inventory age cannot be calculated." /></div>}
      </Card>

      <Card>
        <DataTable title="All records" toolbar={bucket ? <Pill onRemove={() => setBucket(null)}>{f.src}: {bucket}</Pill> : undefined} rows={tableRows} rowKey={(r) => r.key}
          columns={pick(cols, ['title', 'city', 'fc', 'qoh', 'hubAtp', 'dsAtp', 'qohDoh', 'atpDoh', 'storeDoh', 'drr7d', 'fdrr'])} onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })} initialSort={{ id: 'hubAtp', dir: 'desc' }} exportName="doh_records" />
      </Card>
    </>
  );
}
