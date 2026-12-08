import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useStore, type DrawerSpec } from '../state/store';
import type { EnrichedRecord } from '../data/types';
import { aggregate, aggregateBy, FORMULAS, type Aggregate } from '../data/metrics';
import { fmtNum, fmtPct } from '../data/format';
import { Badge, Card, cx, Formula, instockTone, LinkText, Meter, PriorityBadge, Stat } from './ui';
import { DataTable } from './DataTable';
import { pick, useRecordColumns, groupColumns } from './columns';
import { C, Trend } from './charts';
import { PRIORITY_DESCRIPTIONS } from '../data/rules';

export function AggregateStrip({ a, compact }: { a: Aggregate; compact?: boolean }) {
  const { thresholds: t } = useStore();
  return (
    <div className={cx('grid gap-4', compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4 xl:grid-cols-8')}>
      <Stat label="Hub QOH" value={fmtNum(a.qoh)} />
      <Stat label="Hub ATP" value={fmtNum(a.hubAtp)} />
      <Stat label="DS ATP" value={fmtNum(a.dsAtp)} />
      <Stat label="Open PO" value={fmtNum(a.openPo)} sub="not stock" />
      <Stat label="Mapped obs." value={fmtNum(a.totalDs)} />
      <Stat label="OOS obs." value={fmtNum(a.oosDs)} tone={a.oosDs ? 'bad' : undefined} />
      <Stat label="Instock %" value={fmtPct(a.instockPct)} tone={instockTone(a.instockPct, t.healthyInstockPct, t.severeInstockPct) === 'neutral' ? undefined : (instockTone(a.instockPct, t.healthyInstockPct, t.severeInstockPct) as 'good' | 'warn' | 'bad')} />
      <Stat label="DS share of ATP" value={fmtPct(a.dsShare)} />
    </div>
  );
}

/** Upstream vs downstream split bar (Hub ATP | DS ATP). */
export function SplitBar({ hub, ds }: { hub: number | null; ds: number | null }) {
  const tot = (hub ?? 0) + (ds ?? 0);
  const h = tot ? ((hub ?? 0) / tot) * 100 : 0;
  return (
    <div>
      <div className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full bg-line-2">
        {tot > 0 && <div className="h-full rounded-l-full" style={{ width: `${h}%`, background: C.s1 }} />}
        {tot > 0 && <div className="h-full rounded-r-full" style={{ width: `${100 - h}%`, background: C.s2 }} />}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-ink-3">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: C.s1 }} />Hub ATP {fmtNum(hub)} · {tot ? fmtPct(h) : 'N/A'}</span>
        <span className="flex items-center gap-1">DS ATP {fmtNum(ds)} · {tot ? fmtPct(100 - h) : 'N/A'}<span className="h-2 w-2 rounded-full" style={{ background: C.s2 }} /></span>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h4 className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.05em] text-ink-3">{title}</h4>
      {children}
    </section>
  );
}

function KV({ rows }: { rows: [string, ReactNode, string?][] }) {
  return (
    <dl className="divide-y divide-line-2 rounded-xl border border-line">
      {rows.map(([k, v, src]) => (
        <div key={k} className="flex items-start justify-between gap-4 px-3.5 py-2 text-[13px]">
          <dt className="text-ink-3">
            {k}
            {src && <span className="ml-1.5 font-mono text-[10px] text-ink-4">{src}</span>}
          </dt>
          <dd className="tnum text-right font-medium text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function salesSeries(rs: EnrichedRecord[]) {
  const m = new Map<string, number>();
  rs.forEach((r) => r.sales.forEach((s) => m.set(s.date, (m.get(s.date) ?? 0) + (s.value ?? 0))));
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, sales: v }));
}

function RecordTable({ rows, exportName }: { rows: EnrichedRecord[]; exportName: string }) {
  const all = useRecordColumns();
  const { openDrawer } = useStore();
  return (
    <DataTable
      rows={rows}
      rowKey={(r) => r.key}
      onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })}
      columns={pick(all, ['title', 'city', 'fc', 'hubAtp', 'dsAtp', 'gap', 'openPo', 'totalDs', 'oosDs', 'instockPct', 'dsShare', 'priority', 'qoh', 'fsn', 'atpDoh'], ['qoh', 'fsn', 'atpDoh'])}
      initialSort={{ id: 'oosDs', dir: 'desc' }}
      pageSize={10}
      exportName={exportName}
    />
  );
}

function SkuView({ fsn }: { fsn: string }) {
  const { all } = useStore();
  const rs = useMemo(() => all.filter((r) => r.fsn === fsn), [all, fsn]);
  if (!rs.length) return <p className="text-ink-3">FSN {fsn} not found.</p>;
  const a = aggregate(rs);
  const r0 = rs[0];
  const waterfall = [...new Set(rs.map((r) => r.waterfallPrimary).filter(Boolean))];
  return (
    <>
      <Header kicker="SKU" title={r0.title} sub={<><span className="font-mono">{fsn}</span> · {r0.brand} · {r0.category} · {a.cities} cities · {a.fcs} FCs</>} />
      <Card className="mb-6"><AggregateStrip a={a} /></Card>
      <Section title="Upstream vs downstream ATP"><SplitBar hub={a.hubAtp} ds={a.dsAtp} /></Section>
      <Section title={`Daily sales — all FCs (${rs[0].sales.length} days)`}>
        <Trend data={salesSeries(rs)} series={[{ key: 'sales', label: 'Units sold', color: C.s1 }]} height={170} area />
      </Section>
      <Section title="Every city & FC where this SKU is recorded"><RecordTable rows={rs} exportName={`sku_${fsn}`} /></Section>
      {waterfall.length > 0 && <Section title="Waterfall loss classifications (verbatim)"><div className="flex flex-wrap gap-1.5">{waterfall.map((w) => <Badge key={w} tone="neutral" dot={false}>{w} · {rs.filter((r) => r.waterfallPrimary === w).length}</Badge>)}</div></Section>}
    </>
  );
}

function CityView({ city }: { city: string }) {
  const { all, openDrawer, thresholds: t } = useStore();
  const rs = useMemo(() => all.filter((r) => r.city === city), [all, city]);
  const fcs = useMemo(() => aggregateBy(rs, (r) => r.fcCode, (_i, k) => ({ label: `${city} · ${k}`, sub: k })), [rs, city]);
  if (!rs.length) return <p className="text-ink-3">City {city} not found.</p>;
  const a = aggregate(rs);
  return (
    <>
      <Header kicker={`City · ${rs[0].zone} zone`} title={city} sub={`${a.fcs} fulfilment centres · ${a.uniqueSkus} SKUs · ${a.records} SKU-FC records`} />
      <Card className="mb-6"><AggregateStrip a={a} /></Card>
      <Section title="Fulfilment centres">
        <DataTable rows={fcs} rowKey={(g) => g.id} columns={groupColumns('FC', (g) => openDrawer({ kind: 'fc', fc: g.id }), [], { healthy: t.healthyInstockPct, severe: t.severeInstockPct })} onRowClick={(g) => openDrawer({ kind: 'fc', fc: g.id })} searchable={false} pageSize={10} initialSort={{ id: 'oosDs', dir: 'desc' }} />
      </Section>
      <Section title="SKUs and their FCs"><RecordTable rows={rs} exportName={`city_${city}`} /></Section>
    </>
  );
}

function FcView({ fc }: { fc: string }) {
  const { all, openDrawer } = useStore();
  const rs = useMemo(() => all.filter((r) => r.fcCode === fc), [all, fc]);
  const served = useMemo(() => all.filter((r) => r.fallbackFc === fc && r.fcCode !== fc), [all, fc]);
  if (!rs.length) return <p className="text-ink-3">FC {fc} not found.</p>;
  const a = aggregate(rs);
  const fallbacks = [...new Set(rs.map((r) => r.fallbackFc).filter((f) => f && f !== fc))];
  return (
    <>
      <Header kicker={`Fulfilment centre · ${rs[0].city}`} title={`${rs[0].city} · ${fc}`} sub={<>Original FC_Code <span className="font-mono">{fc}</span> · {a.uniqueSkus} SKUs · Buying type: {[...new Set(rs.map((r) => r.buyingType))].join(', ')}</>} />
      <Card className="mb-6"><AggregateStrip a={a} /></Card>
      {(fallbacks.length > 0 || served.length > 0) && (
        <Section title="Fallback relationships (from fallback_fc)">
          <div className="space-y-1.5 text-[13px] text-ink-2">
            {fallbacks.map((f) => <div key={f}>Uses fallback FC <LinkText onClick={() => openDrawer({ kind: 'fc', fc: f })} className="font-mono">{f}</LinkText> for {rs.filter((r) => r.fallbackFc === f).length} SKUs.</div>)}
            {served.length > 0 && <div>Is the fallback FC for {served.length} SKU-FC records at: {[...new Set(served.map((r) => r.fcCode))].map((f, i) => <span key={f}>{i ? ', ' : ''}<LinkText onClick={() => openDrawer({ kind: 'fc', fc: f })} className="font-mono">{f}</LinkText></span>)}.</div>}
          </div>
        </Section>
      )}
      <Section title="SKUs handled by this FC"><RecordTable rows={rs} exportName={`fc_${fc}`} /></Section>
    </>
  );
}

function RecordView({ k }: { k: string }) {
  const { byKey, dataset, openDrawer, thresholds: t } = useStore();
  const [showRaw, setShowRaw] = useState(false);
  const r = byKey.get(k);
  if (!r) return <p className="text-ink-3">Record not found.</p>;
  const exc = dataset?.exceptions.find((e) => e.key === k);
  const m = r.m;
  const tone = instockTone(m.instockPct, t.healthyInstockPct, t.severeInstockPct);
  return (
    <>
      <Header
        kicker="SKU-FC record"
        title={r.title}
        sub={<>
          <LinkText onClick={() => openDrawer({ kind: 'sku', fsn: r.fsn })} className="font-mono">{r.fsn}</LinkText> ·{' '}
          <LinkText onClick={() => openDrawer({ kind: 'city', city: r.city })}>{r.city}</LinkText> ({r.zone}) ·{' '}
          <LinkText onClick={() => openDrawer({ kind: 'fc', fc: r.fcCode })} className="font-mono">{r.fcCode}</LinkText> · Sheet1 row {r.rowNumber}
        </>}
      />
      <Card className="mb-6">
        <div className="mb-2 flex items-center gap-2"><PriorityBadge p={r.cls.priority} /><span className="text-[12px] text-ink-3">{PRIORITY_DESCRIPTIONS[r.cls.priority]}</span></div>
        <ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-2">{r.cls.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
        {r.cls.priority !== 'Healthy' && r.cls.priority !== 'Replenishment required' && (
          <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[12px] text-warn">Potential redistribution opportunity — manual validation required. No transfer quantity is prescribed: the workbook has no store-level stock, store-level demand or transfer constraints.</p>
        )}
      </Card>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <Section title="Inventory distribution">
            <SplitBar hub={r.hubAtp} ds={r.dsAtp} />
            <div className="mt-3"><KV rows={[
              ['Hub QOH', fmtNum(r.qoh), 'QOH'],
              ['Hub ATP', fmtNum(r.hubAtp), 'ATP_Current'],
              ['Dark-store ATP', fmtNum(r.dsAtp), 'DS_atp'],
              ['overall_ds_atp', <span className={r.overallDsAtp !== r.dsAtp ? 'text-warn' : ''}>{fmtNum(r.overallDsAtp)}{r.overallDsAtp !== r.dsAtp ? ' ≠ DS_atp' : ''}</span>, 'overall_ds_atp'],
              ['Hub−DS ATP gap', fmtNum(m.gap), 'ATP_Current − DS_atp'],
              ['Combined ATP', fmtNum(m.combinedAtp), 'ATP_Current + DS_atp'],
              ['Dark Store Share of Combined ATP', fmtPct(m.dsShare), 'DS ÷ (Hub + DS)'],
              ['Hub ATP share', fmtPct(m.hubShare)],
              ['Open PO (not stock)', fmtNum(r.openPo), 'Open_PO'],
              ['Fallback FC', r.fallbackFc === r.fcCode ? 'Self' : <LinkText onClick={() => openDrawer({ kind: 'fc', fc: r.fallbackFc })} className="font-mono">{r.fallbackFc}</LinkText>, 'fallback_fc'],
              ['Fallback FC ATP (reference)', fmtNum(r.fallbackAtp), 'fallback_atp'],
            ]} /></div>
          </Section>
          <Section title="Coverage (workbook DOH buckets)">
            <KV rows={[
              ['QOH DOH', r.qohDohBucket || 'N/A', 'QOH_DOH_Bucket'],
              ['ATP DOH', r.atpDohBucket || 'N/A', 'ATP_DOH_Bucket'],
              ['ATP + scheduled DOH', r.atpSchedDohBucket || 'N/A', 'ATP_Sched_DOH_Bucket'],
              ['ATP + PO DOH', r.atpPoDohBucket || 'N/A', 'ATP_PO_DOH_Bucket'],
              ['Store ATP DOH', r.storeAtpDohBucket || 'N/A', 'Store_ATP_Doh_Bucket'],
            ]} />
          </Section>
        </div>
        <div>
          <Section title="Dark-store availability">
            <div className="mb-2 flex items-center justify-between text-[13px]"><span className="text-ink-3">Store instock</span><Badge tone={tone}>{fmtPct(m.instockPct)}</Badge></div>
            <Meter value={m.instockPct} tone={tone} />
            <div className="mt-3"><KV rows={[
              ['Mapped SKU-store observations', fmtNum(r.totalDs), 'Total_DS_Count'],
              ['In stock', fmtNum(r.instockDs), 'Instock_DS_Count'],
              ['OOS', <span className={r.oosDs ? 'text-bad' : ''}>{fmtNum(r.oosDs)}</span>, 'OOS_DS_Count'],
              ['OOS %', fmtPct(m.oosPct)],
              ['Instock bucket', r.instockBucket || 'N/A', 'Instock_DS_Bucket'],
              ['DS norm', fmtNum(r.dsNorm), 'DS_Norm'],
              ['Total deficit (definition not documented)', fmtNum(r.totalDeficit), 'Total_deficit'],
            ]} /></div>
          </Section>
          <Section title="Demand, PO & movement">
            <KV rows={[
              ['DRR 7D', fmtNum(r.drr7d, 2), 'DRR_7D'],
              ['Rolled FDRR (forecast)', fmtNum(r.rolledFdrr, 2), 'Total_rolled_fdrr'],
              ['Sales, all days', fmtNum(m.salesTotal), 'Σ Sales_*'],
              ['PO raised 7D / 45D', `${fmtNum(r.totalPoRaised7d)} / ${fmtNum(r.totalPoRaised45d)}`],
              ['IRN 7D / 45D', `${fmtNum(r.totalIrn7d)} / ${fmtNum(r.totalIrn45d)}`],
              ['PO excess', fmtNum(r.poExcess), 'PO_Excess'],
              ['Scheduling qty / priority', `${fmtNum(r.schedulingQty)} / ${r.schedulingPriority || '—'}`],
              ['SH→DS IWIT pending', fmtNum(r.shDsIwitPending), 'sh_ds_final_iwit_pending'],
              ['SH→SH IWIT pending', fmtNum(r.shShIwitPending), 'sh_sh_final_iwit_pending'],
            ]} />
          </Section>
        </div>
      </div>
      <Section title={`Daily sales (${r.sales.length} days)`}>
        <Trend data={r.sales.map((s) => ({ date: s.date, sales: s.value }))} series={[{ key: 'sales', label: 'Units sold', color: C.s1 }]} height={150} area />
      </Section>
      <Section title="Source remarks (verbatim)">
        <KV rows={[
          ['remarks', r.remarks || '—'], ['po_remarks', r.poRemarks || '—'], ['Sched_Remark', r.schedRemark || '—'],
          ['Waterfall_Loss_Primary', r.waterfallPrimary || '—'], ['Waterfall_Sub_Remark', <span className="font-normal">{r.waterfallSub || '—'}</span>],
          ['Comments', r.comments || <span className="text-ink-4">blank</span>], ['po_error', r.poError || <span className="text-ink-4">blank</span>],
        ]} />
        <p className="mt-2 text-[12px] text-ink-3">{exc ? `Also listed in Sheet2 (row ${exc.rowNumber}) — the waterfall exception reference view.` : 'Not listed in Sheet2.'}</p>
      </Section>
      <Section title="All source fields">
        <button onClick={() => setShowRaw((s) => !s)} className="text-[13px] font-medium text-info hover:underline">{showRaw ? 'Hide' : 'Show'} all {Object.keys(r.raw).length} Sheet1 fields</button>
        {showRaw && (
          <div className="scroll-thin mt-2 max-h-96 overflow-auto rounded-xl border border-line">
            <table className="w-full text-[12px]">
              <tbody>
                {Object.entries(r.raw).map(([key, v]) => (
                  <tr key={key} className="border-b border-line-2"><td className="px-3 py-1.5 font-mono text-ink-3">{key}</td><td className="px-3 py-1.5 text-right">{v === null ? <span className="text-ink-4">blank</span> : String(v)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}

function ListView({ spec }: { spec: Extract<DrawerSpec, { kind: 'list' }> }) {
  const { byKey } = useStore();
  const rs = useMemo(() => spec.keys.map((k) => byKey.get(k)).filter((r): r is EnrichedRecord => !!r), [spec.keys, byKey]);
  const a = aggregate(rs);
  return (
    <>
      <Header kicker="Drill-down" title={spec.title} sub={spec.description} />
      {spec.formula && <div className="mb-4"><Formula>{spec.formula}</Formula></div>}
      {spec.metric === 'dsShare' && (
        <Card className="mb-6">
          <p className="mb-3 text-[13px] text-ink-2">Dark Store Share of Combined ATP shows what percentage of the combined available inventory (hub ATP + dark-store ATP) is already downstream. It is <strong>not</strong> an order fill rate.</p>
          <Formula>{FORMULAS.dsShare}<br />= {fmtNum(a.dsAtp)} ÷ ({fmtNum(a.hubAtp)} + {fmtNum(a.dsAtp)}) × 100 = <strong>{fmtPct(a.dsShare, 2)}</strong></Formula>
          <div className="mt-4"><SplitBar hub={a.hubAtp} ds={a.dsAtp} /></div>
        </Card>
      )}
      {spec.metric === 'instock' && (
        <Card className="mb-6"><Formula>{FORMULAS.instockPct}<br />= {fmtNum(a.instockDs)} ÷ {fmtNum(a.totalDs)} × 100 = <strong>{fmtPct(a.instockPct, 2)}</strong></Formula></Card>
      )}
      {spec.metric === 'dsAtp' && (
        <Card className="mb-6"><AggregateStrip a={a} compact /><div className="mt-4"><SplitBar hub={a.hubAtp} ds={a.dsAtp} /></div></Card>
      )}
      {!spec.metric && rs.length > 1 && <Card className="mb-6"><AggregateStrip a={a} compact /></Card>}
      <RecordTable rows={rs} exportName={spec.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()} />
    </>
  );
}

function Header({ kicker, title, sub }: { kicker: string; title: string; sub?: ReactNode }) {
  return (
    <div className="mb-5">
      <div className="text-[12px] font-medium uppercase tracking-[0.05em] text-info">{kicker}</div>
      <h2 className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.02em]">{title}</h2>
      {sub && <div className="mt-1 text-[13px] text-ink-3">{sub}</div>}
    </div>
  );
}

export function DetailDrawer() {
  const { drawer, closeDrawer, backDrawer } = useStore();
  const spec = drawer[drawer.length - 1];
  useEffect(() => {
    if (!spec) return;
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') closeDrawer(); };
    window.addEventListener('keydown', on);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', on); document.body.style.overflow = ''; };
  }, [spec, closeDrawer]);
  if (!spec) return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="anim-fade absolute inset-0 bg-black/25 backdrop-blur-[2px]" onClick={closeDrawer} />
      <div className="anim-slide scroll-thin absolute inset-y-0 right-0 w-full overflow-y-auto bg-[#fbfbfd] shadow-[var(--shadow-pop)] sm:w-[92vw] lg:w-[min(1080px,80vw)]" role="dialog" aria-modal="true">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-[#fbfbfd]/85 px-5 py-3 backdrop-blur sm:px-8">
          <div className="flex items-center gap-2">
            {drawer.length > 1 && <button onClick={backDrawer} className="rounded-full px-2.5 py-1 text-[13px] font-medium text-info hover:bg-info-bg">‹ Back</button>}
            <span className="text-[12px] text-ink-3">{drawer.length > 1 ? `${drawer.length} levels deep` : 'Detail'}</span>
          </div>
          <button onClick={closeDrawer} className="flex h-7 w-7 items-center justify-center rounded-full bg-line-2 text-ink-2 hover:bg-line" aria-label="Close">×</button>
        </div>
        <div className="px-5 py-6 sm:px-8" key={drawer.length}>
          {spec.kind === 'sku' && <SkuView fsn={spec.fsn} />}
          {spec.kind === 'city' && <CityView city={spec.city} />}
          {spec.kind === 'fc' && <FcView fc={spec.fc} />}
          {spec.kind === 'record' && <RecordView k={spec.key} />}
          {spec.kind === 'list' && <ListView spec={spec} />}
        </div>
      </div>
    </div>
  );
}

