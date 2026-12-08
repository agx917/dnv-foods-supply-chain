import { useMemo } from 'react';
import { useStore } from '../state/store';
import { aggregate, aggregateBy, FORMULAS } from '../data/metrics';
import { fmtNum, fmtPct, fmtDateTime } from '../data/format';
import { isOpportunity, PRIORITY_ORDER } from '../data/rules';
import { KpiCard } from '../components/KpiCard';
import { Card, CardHeader, PageHeader, PriorityBadge, priorityTone, LinkText, Badge } from '../components/ui';
import { C, Donut, HBars, toneColor } from '../components/charts';
import { SplitBar } from '../components/Drawer';

export function ExecutiveOverview() {
  const { filtered: rs, all, openDrawer, setPage, setFilter, ctx, thresholds: t, dataset } = useStore();
  const a = useMemo(() => aggregate(rs), [rs]);
  const keys = (pred: (r: (typeof rs)[number]) => boolean) => rs.filter(pred).map((r) => r.key);

  const lowAvailWithHub = rs.filter((r) => (r.hubAtp ?? 0) > 0 && r.m.instockPct !== null && r.m.instockPct < t.healthyInstockPct);
  const lowAvail = rs.filter((r) => r.m.instockPct !== null && r.m.instockPct < t.healthyInstockPct);
  const lowAvailNoHub = lowAvail.filter((r) => (r.hubAtp ?? 0) <= 0);
  const withOos = rs.filter((r) => (r.oosDs ?? 0) > 0);
  const lowDoh = ctx?.lowAtpBucket ? rs.filter((r) => r.atpDohBucket === ctx.lowAtpBucket) : [];
  const opps = rs.filter((r) => isOpportunity(r.cls.priority));
  const review = rs.filter((r) => r.cls.priority === 'Review required');
  const pct = (n: number, d: number) => (d ? fmtPct((n / d) * 100) : 'N/A');

  const cities = useMemo(() => aggregateBy(rs, (r) => r.city).sort((x, y) => (x.instockPct ?? 0) - (y.instockPct ?? 0)), [rs]);
  const skus = useMemo(() => aggregateBy(rs, (r) => r.fsn, (items) => ({ label: items[0].title })).sort((x, y) => (y.oosDs ?? 0) - (x.oosDs ?? 0)), [rs]);
  const priorities = PRIORITY_ORDER.map((p) => ({ p, n: rs.filter((r) => r.cls.priority === p).length })).filter((x) => x.n > 0);

  if (!rs.length) return <><PageHeader title="Executive Overview" /><Card>No records match the current filters.</Card></>;

  const worstCity = cities[0];
  const topOosSku = skus[0];

  return (
    <>
      <PageHeader
        title="Executive Overview"
        subtitle={<>Inventory position across sourcing hubs and dark stores. Data as of <strong className="font-medium text-ink-2">{dataset?.meta.lastUpdatedValues[0] ? fmtDateTime(dataset.meta.lastUpdatedValues[0]) : 'N/A'}</strong> (last_updated_at).{rs.length !== all.length && <> Filtered view: {rs.length} of {all.length} records.</>}</>}
      />

      {/* Key insights — every sentence is computed from the current selection */}
      <Card className="mb-6">
        <CardHeader title="What the data says" subtitle="Generated from the current selection; each statement links to its records." />
        <ul className="grid gap-3 text-[14px] leading-relaxed text-ink-2 md:grid-cols-2">
          <li className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-bad-fill" />
            <span><strong className="text-ink">{fmtNum(a.oosDs)}</strong> of {fmtNum(a.totalDs)} mapped SKU-store observations are out of stock — weighted instock <strong className="text-ink">{fmtPct(a.instockPct)}</strong>.{' '}
              <LinkText onClick={() => setPage('availability')}>Availability ›</LinkText></span></li>
          <li className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-warn-fill" />
            <span>Of {lowAvail.length} records below {t.healthyInstockPct}% instock, <strong className="text-ink">{lowAvailNoHub.length}</strong> have zero hub ATP — for these the constraint is upstream supply, not hub-to-store distribution.{' '}
              <LinkText onClick={() => openDrawer({ kind: 'list', title: 'Low availability with zero hub ATP', keys: lowAvailNoHub.map((r) => r.key) })}>View ›</LinkText></span></li>
          <li className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-info-fill" />
            <span>Dark stores hold <strong className="text-ink">{fmtPct(a.dsShare)}</strong> of combined ATP ({fmtNum(a.dsAtp)} of {fmtNum(a.combinedAtp)} units); hubs hold {fmtPct(a.hubShare)}.{' '}
              <LinkText onClick={() => setPage('distribution')}>Distribution ›</LinkText></span></li>
          {worstCity && <li className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-bad-fill" />
            <span>Lowest city instock: <LinkText onClick={() => openDrawer({ kind: 'city', city: worstCity.id })}>{worstCity.label}</LinkText> at <strong className="text-ink">{fmtPct(worstCity.instockPct)}</strong> ({fmtNum(worstCity.oosDs)} OOS observations across {worstCity.records} SKU-FC records).</span></li>}
          {topOosSku && <li className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-bad-fill" />
            <span>Most OOS observations: <LinkText onClick={() => openDrawer({ kind: 'sku', fsn: topOosSku.id })}>{topOosSku.label}</LinkText> — {fmtNum(topOosSku.oosDs)} of {fmtNum(topOosSku.totalDs)} ({fmtPct(topOosSku.oosPct)}).</span></li>}
          <li className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-4" />
            <span>Open PO of <strong className="text-ink">{fmtNum(a.openPo)}</strong> units is {a.hubAtp ? `${(((a.openPo ?? 0) / a.hubAtp)).toFixed(1)}×` : 'N/A ×'} current hub ATP; IRN (inwarding) recorded in the last 45 days: {fmtNum(a.irn45d)}.{' '}
              <LinkText onClick={() => setPage('po')}>Purchase orders ›</LinkText></span></li>
        </ul>
      </Card>

      <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-3">Scope</h2>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="SKU-FC records" value={fmtNum(a.records)} explanation="Sheet1 rows; one SKU at one City + FC_Code." comparison={rs.length !== all.length ? `${pct(rs.length, all.length)} of ${all.length} in workbook` : 'Key City+FC_Code+FSN validated unique'} onClick={() => setPage('sku')} />
        <KpiCard label="Unique SKUs" value={fmtNum(a.uniqueSkus)} explanation="Distinct FSN values (FSN = SKU identifier)." comparison={`${a.uniqueSkus ? (a.records / a.uniqueSkus).toFixed(1) : 'N/A'} FC records per SKU on average`} onClick={() => setPage('sku')} />
        <KpiCard label="Cities" value={fmtNum(a.cities)} explanation="Distinct City values." comparison={`Across ${a.zones} zones`} onClick={() => setPage('cityfc')} />
        <KpiCard label="Fulfilment centres" value={fmtNum(a.fcs)} explanation="Distinct FC_Code values; codes are not assumed to be the same warehouse." comparison={`${a.cities ? (a.fcs / a.cities).toFixed(1) : 'N/A'} FCs per city on average`} onClick={() => setPage('cityfc')} />
      </div>

      <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-3">Inventory — kept separate, never combined into one number</h2>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Sourcing hub QOH" value={fmtNum(a.qoh)} unit="units" explanation="Σ QOH — physical quantity on hand at the hub." comparison={`Hub ATP is ${pct(a.hubAtp ?? 0, a.qoh ?? 0)} of QOH`} onClick={() => openDrawer({ kind: 'list', title: 'Hub QOH by record', keys: keys((r) => (r.qoh ?? 0) > 0), description: 'Records with QOH > 0.' })} />
        <KpiCard label="Sourcing hub ATP" value={fmtNum(a.hubAtp)} unit="units" explanation="Σ ATP_Current — hub available-to-promise." comparison={`${fmtPct(a.hubShare)} of combined ATP`} formula={FORMULAS.hubShare} onClick={() => openDrawer({ kind: 'list', title: 'Hub ATP vs dark-store ATP', keys: rs.map((r) => r.key), metric: 'dsAtp' })} />
        <KpiCard label="Dark-store ATP" value={fmtNum(a.dsAtp)} unit="units" explanation="Σ DS_atp — downstream available-to-promise." comparison={<>Dark Store Share of Combined ATP <span className="text-info">{fmtPct(a.dsShare)}</span></>} formula={FORMULAS.dsShare} onClick={() => openDrawer({ kind: 'list', title: 'Dark Store Share of Combined ATP', keys: rs.map((r) => r.key), metric: 'dsShare' })} />
        <KpiCard label="Open purchase orders" value={fmtNum(a.openPo)} unit="units" explanation="Σ Open_PO — ordered, not yet available stock." comparison={`${rs.filter((r) => (r.openPo ?? 0) > 0).length} records with an open PO`} onClick={() => setPage('po')} />
      </div>

      <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-3">Dark-store availability (SKU-store observations, not unique stores)</h2>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Mapped SKU-store observations" value={fmtNum(a.totalDs)} explanation="Σ Total_DS_Count. A store mapped to 5 SKUs counts 5 times." comparison={`${a.records ? ((a.totalDs ?? 0) / a.records).toFixed(1) : 'N/A'} per SKU-FC record`} onClick={() => setPage('availability')} />
        <KpiCard label="In-stock observations" value={fmtNum(a.instockDs)} tone="good" explanation="Σ Instock_DS_Count." comparison={`${pct(a.instockDs ?? 0, a.totalDs ?? 0)} of mapped`} onClick={() => openDrawer({ kind: 'list', title: 'Store instock calculation', keys: rs.map((r) => r.key), metric: 'instock' })} />
        <KpiCard label="OOS observations" value={fmtNum(a.oosDs)} tone="bad" explanation="Σ OOS_DS_Count." comparison={`${pct(a.oosDs ?? 0, a.totalDs ?? 0)} of mapped`} onClick={() => openDrawer({ kind: 'list', title: 'Records with OOS observations', keys: withOos.map((r) => r.key) })} />
        <KpiCard label="Weighted instock %" value={fmtPct(a.instockPct)} tone={a.instockPct !== null && a.instockPct >= t.healthyInstockPct ? 'good' : a.instockPct !== null && a.instockPct >= t.severeInstockPct ? 'warn' : 'bad'} explanation="Ratio of sums, not an average of row percentages." formula={FORMULAS.instockPct} comparison={`Healthy threshold ${t.healthyInstockPct}%`} onClick={() => openDrawer({ kind: 'list', title: 'Store instock calculation', keys: rs.map((r) => r.key), metric: 'instock' })} />
      </div>

      <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-3">Attention signals</h2>
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Hub ATP > 0 but low store availability" value={fmtNum(lowAvailWithHub.length)} tone="warn" explanation={`ATP_Current > 0 and store instock < ${t.healthyInstockPct}%.`} comparison={`${pct(lowAvailWithHub.length, rs.length)} of records`} onClick={() => openDrawer({ kind: 'list', title: 'Positive hub ATP, low dark-store availability', keys: lowAvailWithHub.map((r) => r.key), description: `ATP_Current > 0 AND Instock_DS_Count ÷ Total_DS_Count < ${t.healthyInstockPct}%` })} />
        <KpiCard label="Records with OOS dark stores" value={fmtNum(withOos.length)} tone="bad" explanation="OOS_DS_Count > 0." comparison={`${pct(withOos.length, rs.length)} of records`} onClick={() => openDrawer({ kind: 'list', title: 'Records with OOS dark stores', keys: withOos.map((r) => r.key) })} />
        <KpiCard label={`Low ATP DOH (${ctx?.lowAtpBucket ?? 'N/A'})`} value={fmtNum(lowDoh.length)} tone="warn" explanation="ATP_DOH_Bucket equals the lowest bucket in the workbook." comparison={`${pct(lowDoh.length, rs.length)} of records`} onClick={() => setPage('doh')} />
        <KpiCard label="Potential redistribution opportunities" value={fmtNum(opps.length)} tone={opps.length ? 'warn' : undefined} explanation="Critical + High + Medium screening categories. Manual validation required." comparison={`+ ${review.length} need review`} onClick={() => setPage('redistribution')} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title="Store observations" subtitle="Click a segment to open the records." />
          <Donut
            data={[{ id: 'in', label: 'In stock', value: a.instockDs ?? 0, color: C.good }, { id: 'oos', label: 'Out of stock', value: a.oosDs ?? 0, color: C.bad }]}
            center={fmtPct(a.instockPct, 0)}
            centerSub="instock"
            onSelect={(id) => { if (id === 'oos') openDrawer({ kind: 'list', title: 'Records with OOS observations', keys: withOos.map((r) => r.key) }); if (id === 'in') openDrawer({ kind: 'list', title: 'Records with in-stock observations', keys: keys((r) => (r.instockDs ?? 0) > 0) }); }}
            height={180}
          />
          <div className="mt-5 border-t border-line-2 pt-4">
            <div className="mb-2 text-[12px] font-medium text-ink-3">Combined ATP split</div>
            <SplitBar hub={a.hubAtp} ds={a.dsAtp} />
          </div>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Weighted instock % by city" subtitle="Lowest first. Click a bar to open the city." right={<LinkText onClick={() => setPage('cityfc')}>All cities ›</LinkText>} />
          <HBars
            data={cities.slice(0, 10).map((c) => ({ id: c.id, label: c.label, value: c.instockPct, color: toneColor(c.instockPct, t.healthyInstockPct, t.severeInstockPct), extra: [{ label: 'OOS obs.', value: fmtNum(c.oosDs) }, { label: 'Mapped obs.', value: fmtNum(c.totalDs) }] }))}
            format={(v) => fmtPct(v, 0)}
            domainMax={100}
            refLine={{ value: t.healthyInstockPct, label: `${t.healthyInstockPct}%` }}
            onSelect={(id) => id && openDrawer({ kind: 'city', city: id })}
            labelWidth={96}
          />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Redistribution screening" subtitle="Every record is assigned one category with its reasons." right={<LinkText onClick={() => setPage('redistribution')}>Open module ›</LinkText>} />
          <div className="space-y-2">
            {priorities.map(({ p, n }) => (
              <button key={p} onClick={() => { setFilter('priority', [p]); setPage('redistribution'); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-line-2">
                <span className="w-48 shrink-0"><PriorityBadge p={p} /></span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-line-2">
                  <span className="block h-full rounded-full" style={{ width: `${(n / rs.length) * 100}%`, background: { bad: C.bad, warn: C.warn, info: C.info, good: C.good, neutral: '#8e8e93' }[priorityTone(p)] }} />
                </span>
                <span className="tnum w-16 text-right text-[13px] font-semibold">{n}</span>
              </button>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="SKUs with most OOS observations" subtitle="Σ OOS_DS_Count across all FCs." right={<LinkText onClick={() => setPage('availability')}>Availability ›</LinkText>} />
          <div className="divide-y divide-line-2">
            {skus.slice(0, 6).map((s) => (
              <button key={s.id} onClick={() => openDrawer({ kind: 'sku', fsn: s.id })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-[#fafafc]">
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">{s.label}</span>
                  <span className="text-[11px] text-ink-3">{s.records} FC records · DS share {fmtPct(s.dsShare)}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tnum text-[13px] font-semibold text-bad">{fmtNum(s.oosDs)}</span>
                  <Badge tone={s.instockPct !== null && s.instockPct >= t.healthyInstockPct ? 'good' : s.instockPct !== null && s.instockPct >= t.severeInstockPct ? 'warn' : 'bad'}>{fmtPct(s.instockPct, 0)}</Badge>
                </span>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
