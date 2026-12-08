import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { DEFAULT_THRESHOLDS, isOpportunity, PRIORITY_DESCRIPTIONS, PRIORITY_ORDER, type Thresholds } from '../data/rules';
import { fmtNum, fmtPct } from '../data/format';
import { Button, Card, CardHeader, cx, PageHeader, PriorityBadge, priorityTone, Pill } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';
import { pick, useRecordColumns } from '../components/columns';
import type { EnrichedRecord, Priority } from '../data/types';
import { bucketOrder } from '../data/metrics';

const RANK_ORDER: Priority[] = ['Critical', 'High', 'Medium', 'Review required', 'Replenishment required', 'Healthy'];

export function Redistribution() {
  const { filtered: rs, thresholds, setThresholds, openDrawer, ctx } = useStore();
  const [draft, setDraft] = useState<Thresholds>(thresholds);
  const [pri, setPri] = useState<Priority | null>(null);
  const [onlyOpps, setOnlyOpps] = useState(true);
  const all = useRecordColumns();

  const counts = useMemo(() => Object.fromEntries(PRIORITY_ORDER.map((p) => [p, rs.filter((r) => r.cls.priority === p).length])) as Record<Priority, number>, [rs]);

  // transparent ranking: category, then OOS observations, then positive hub-to-DS gap, then DRR_7D
  const ranked = useMemo(() => {
    const base = rs.filter((r) => (pri ? r.cls.priority === pri : onlyOpps ? isOpportunity(r.cls.priority) || r.cls.priority === 'Review required' : true));
    return [...base].sort((a, b) =>
      RANK_ORDER.indexOf(a.cls.priority) - RANK_ORDER.indexOf(b.cls.priority) ||
      (b.oosDs ?? 0) - (a.oosDs ?? 0) ||
      (b.m.gap ?? -Infinity) - (a.m.gap ?? -Infinity) ||
      (b.drr7d ?? 0) - (a.drr7d ?? 0));
  }, [rs, pri, onlyOpps]);
  const rank = new Map(ranked.map((r, i) => [r.key, i + 1]));

  // evidence for why no transfer quantity is prescribed
  const deficitCheck = useMemo(() => {
    const comparable = rs.filter((r) => r.totalDeficit !== null && r.dsNorm !== null && r.dsAtp !== null);
    const eq = comparable.filter((r) => r.totalDeficit === Math.max(0, (r.dsNorm as number) - (r.dsAtp as number))).length;
    return { eq, n: comparable.length };
  }, [rs]);

  const cols: Column<EnrichedRecord>[] = [
    { id: 'rank', header: '#', align: 'right', value: (r) => rank.get(r.key) ?? null },
    { ...all.priority },
    { id: 'reason', header: 'Why', minW: '320px', value: (r) => r.cls.reasons.join(' '), render: (r) => <span className="block max-w-[420px] text-[12px] leading-snug text-ink-2">{r.cls.reasons.join(' ')}</span> },
    ...pick(all, ['title', 'city', 'fc', 'hubAtp', 'dsAtp', 'gap', 'dsShare', 'oosDs', 'instockPct', 'drr7d']),
    { ...all.atpDoh, sortValue: (r) => (r.atpDohBucket ? bucketOrder(r.atpDohBucket) : null) },
    ...pick(all, ['openPo', 'pendingShDs']),
    { id: 'sched', header: 'Scheduling qty', align: 'right', tip: 'scheduling_qty', value: (r) => r.schedulingQty, render: (r) => fmtNum(r.schedulingQty) },
    { id: 'qty', header: 'Suggested transfer', tip: 'No defensible calculation is possible from the workbook', value: (r) => (isOpportunity(r.cls.priority) || r.cls.priority === 'Review required' ? 'Manual validation required' : '—'),
      render: (r) => (isOpportunity(r.cls.priority) || r.cls.priority === 'Review required' ? <span className="whitespace-nowrap text-[12px] text-warn">Manual validation required</span> : <span className="text-ink-4">—</span>) },
  ];

  const changed = JSON.stringify(draft) !== JSON.stringify(thresholds);
  const field = (k: keyof Thresholds, label: string, hint: string, suffix = '%', scale = 1) => (
    <label className="block">
      <span className="text-[12px] font-medium text-ink-2">{label}</span>
      <div className="mt-1 flex items-center gap-1.5">
        <input type="number" min={0} max={100} step={scale === 1 ? 1 : 5} value={Math.round(draft[k] * scale)} onChange={(e) => setDraft({ ...draft, [k]: Number(e.target.value) / scale })}
          className="tnum h-9 w-20 rounded-[10px] border border-line px-2.5 text-[13px] outline-none focus:border-info" />
        <span className="text-[12px] text-ink-3">{suffix}</span>
      </div>
      <span className="mt-1 block text-[11px] leading-snug text-ink-3">{hint}</span>
    </label>
  );

  return (
    <>
      <PageHeader title="Inventory Redistribution Opportunities" subtitle="Screens every SKU-FC record for upstream stock that may need to move downstream. Each record gets one category with the exact reason. Results are potential opportunities only — manual validation is required." />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {RANK_ORDER.map((p) => (
          <button key={p} onClick={() => { setPri(pri === p ? null : p); }} className={cx('rounded-2xl border bg-surface p-4 text-left shadow-[var(--shadow-card)] transition-all hover:-translate-y-px', pri === p ? 'border-info ring-4 ring-info/10' : 'border-line')}>
            <PriorityBadge p={p} />
            <div className={cx('tnum mt-2 text-[26px] font-semibold tracking-[-0.03em]', priorityTone(p) === 'bad' ? 'text-bad' : priorityTone(p) === 'warn' ? 'text-warn' : priorityTone(p) === 'good' ? 'text-good' : 'text-ink')}>{counts[p]}</div>
            <p className="mt-1 text-[11.5px] leading-snug text-ink-3">{PRIORITY_DESCRIPTIONS[p]}</p>
          </button>
        ))}
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="How records are screened" subtitle="Rules are evaluated top to bottom; the first match assigns the category." />
          <ol className="space-y-2 text-[13px] leading-relaxed text-ink-2">
            <li><strong className="text-ink">1 · Healthy</strong> — store instock % (Instock_DS_Count ÷ Total_DS_Count) ≥ {thresholds.healthyInstockPct}%.</li>
            <li><strong className="text-ink">2 · Replenishment required</strong> — ATP_Current ≤ 0: nothing upstream to move.</li>
            <li><strong className="text-ink">3 · Review required</strong> — sh_ds_final_iwit_pending &gt; 0: stock is already moving SH→DS.</li>
            <li><strong className="text-ink">4 · Lowest hub DOH bucket</strong> — ATP_DOH_Bucket = {ctx?.lowAtpBucket ?? 'lowest bucket'}: if dark stores hold &lt; {thresholds.lowDsSharePct}% of combined ATP the signals conflict → <em>Review required</em>; otherwise → <em>Replenishment required</em>.</li>
            <li><strong className="text-ink">5 · Critical</strong> — store instock % &lt; {thresholds.severeInstockPct}% with usable hub stock.</li>
            <li><strong className="text-ink">6 · High</strong> — Dark Store Share of Combined ATP &lt; {thresholds.lowDsSharePct}%.</li>
            <li><strong className="text-ink">7 · Medium</strong> — any other record below {thresholds.healthyInstockPct}% instock with usable hub stock.</li>
          </ol>
          <p className="mt-3 text-[12px] text-ink-3">Ranking within the list: category (above order) → OOS_DS_Count (desc) → hub-to-DS ATP gap (desc) → DRR_7D (desc).</p>
          <div className="mt-4 rounded-xl bg-warn-bg px-4 py-3 text-[12.5px] leading-relaxed text-warn">
            <strong>No transfer quantity is prescribed.</strong> The workbook has no store-level stock, store-level demand, target norm definition or transfer constraints. The hub-to-DS ATP gap is <em>not</em> a transferable quantity. Total_deficit equals max(DS_Norm − DS_atp, 0) for only {deficitCheck.eq} of {deficitCheck.n} records, so its definition cannot be inferred and it is shown for reference only.
          </div>
        </Card>
        <Card>
          <CardHeader title="Screening thresholds" subtitle="Analyst-defined, not from the workbook. DOH buckets come from the workbook." />
          <div className="space-y-4">
            {field('healthyInstockPct', 'Healthy store instock ≥', 'Default 80 — matches the workbook’s top Instock_DS_Bucket (80-100%).')}
            {field('severeInstockPct', 'Severe OOS: instock <', 'Default 40.')}
            {field('lowDsSharePct', 'Low DS share of combined ATP <', 'Default 30.')}
            {field('highDemandPercentile', 'High demand: DRR_7D ≥ percentile', 'Used by the Decision Matrix. Default P75 of non-zero DRR_7D.', 'th pct', 100)}
          </div>
          <div className="mt-5 flex gap-2">
            <Button variant="primary" disabled={!changed} onClick={() => setThresholds(draft)}>Apply</Button>
            <Button onClick={() => { setDraft(DEFAULT_THRESHOLDS); setThresholds(DEFAULT_THRESHOLDS); }}>Reset defaults</Button>
          </div>
        </Card>
      </div>

      <Card>
        <DataTable
          title="Ranked screening results"
          subtitle={`${ranked.length} records · Hub ATP ${fmtNum(ranked.reduce((s, r) => s + (r.hubAtp ?? 0), 0))} · DS ATP ${fmtNum(ranked.reduce((s, r) => s + (r.dsAtp ?? 0), 0))} · OOS obs. ${fmtNum(ranked.reduce((s, r) => s + (r.oosDs ?? 0), 0))}`}
          toolbar={
            <div className="flex items-center gap-2">
              {pri ? <Pill onRemove={() => setPri(null)}>{pri}</Pill> : (
                <label className="flex items-center gap-1.5 text-[12px] text-ink-2"><input type="checkbox" className="accent-[#0071e3]" checked={onlyOpps} onChange={(e) => setOnlyOpps(e.target.checked)} />Opportunities &amp; review only</label>
              )}
            </div>
          }
          rows={ranked}
          rowKey={(r) => r.key}
          columns={cols}
          onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })}
          initialSort={{ id: 'rank', dir: 'asc' }}
          exportName="redistribution_opportunities"
          exportNotes={[
            'Potential redistribution opportunity — manual validation required.',
            `Thresholds: healthy instock ≥ ${thresholds.healthyInstockPct}%, severe < ${thresholds.severeInstockPct}%, low DS share < ${thresholds.lowDsSharePct}%. Lowest ATP DOH bucket: ${ctx?.lowAtpBucket}.`,
            'The hub-to-DS ATP gap is not a transferable quantity; no transfer quantities are prescribed.',
          ]}
          emptyText="No records in this category for the current filters"
        />
        <p className="mt-3 text-[12px] text-ink-3">Dark Store Share of Combined ATP and instock % are per record here; {fmtPct(null)} means the denominator is zero.</p>
      </Card>
    </>
  );
}
