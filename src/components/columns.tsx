import type { Column } from './DataTable';
import type { EnrichedRecord } from '../data/types';
import { useStore } from '../state/store';
import { fmtNum, fmtPct } from '../data/format';
import { Badge, instockTone, LinkText, PriorityBadge } from './ui';
import type { GroupRow } from '../data/metrics';

type C = Column<EnrichedRecord>;

const n = (v: number | null, d = 0) => (v === null ? <span className="text-ink-4">N/A</span> : fmtNum(v, d));

/** Reusable record-level columns; every column shows its source field or formula in the header tooltip. */
export function useRecordColumns(): Record<string, C> {
  const { openDrawer, thresholds: t } = useStore();
  const cols: C[] = [
    { id: 'title', header: 'Product', minW: '220px', sticky: true, tip: 'Title', value: (r) => r.title,
      render: (r) => <LinkText onClick={() => openDrawer({ kind: 'sku', fsn: r.fsn })} className="font-medium text-ink hover:text-info">{r.title}</LinkText> },
    { id: 'fsn', header: 'FSN', tip: 'FSN (SKU identifier)', value: (r) => r.fsn,
      render: (r) => <LinkText onClick={() => openDrawer({ kind: 'sku', fsn: r.fsn })} className="font-mono text-[12px]">{r.fsn}</LinkText> },
    { id: 'brand', header: 'Brand', tip: 'brand', value: (r) => r.brand, hidden: true },
    { id: 'category', header: 'Category', tip: 'analytic_vertical', value: (r) => r.category },
    { id: 'zone', header: 'Zone', tip: 'Zone', value: (r) => r.zone, hidden: true },
    { id: 'city', header: 'City', tip: 'City', value: (r) => r.city, render: (r) => <LinkText onClick={() => openDrawer({ kind: 'city', city: r.city })}>{r.city}</LinkText> },
    { id: 'fc', header: 'FC_Code', tip: 'FC_Code (original code; no expansion is assumed)', value: (r) => r.fcCode,
      render: (r) => <LinkText onClick={() => openDrawer({ kind: 'fc', fc: r.fcCode })} className="font-mono text-[12px]">{r.fcCode}</LinkText> },
    { id: 'qoh', header: 'Hub QOH', align: 'right', tip: 'QOH — sourcing hub quantity on hand', value: (r) => r.qoh, render: (r) => n(r.qoh) },
    { id: 'hubAtp', header: 'Hub ATP', align: 'right', tip: 'ATP_Current — sourcing hub available-to-promise', value: (r) => r.hubAtp, render: (r) => n(r.hubAtp) },
    { id: 'dsAtp', header: 'DS ATP', align: 'right', tip: 'DS_atp — dark-store available-to-promise', value: (r) => r.dsAtp,
      render: (r) => <LinkText onClick={() => openDrawer({ kind: 'record', key: r.key })} className="tnum">{fmtNum(r.dsAtp)}</LinkText> },
    { id: 'gap', header: 'Hub−DS gap', align: 'right', tip: 'ATP_Current − DS_atp', value: (r) => r.m.gap,
      render: (r) => <span className={r.m.gap !== null && r.m.gap > 0 ? 'text-warn' : ''}>{n(r.m.gap)}</span> },
    { id: 'openPo', header: 'Open PO', align: 'right', tip: 'Open_PO — open purchase orders (not stock)', value: (r) => r.openPo, render: (r) => n(r.openPo) },
    { id: 'totalDs', header: 'Mapped obs.', align: 'right', tip: 'Total_DS_Count — SKU-store observations (not unique physical stores)', value: (r) => r.totalDs, render: (r) => n(r.totalDs) },
    { id: 'instockDs', header: 'In stock', align: 'right', tip: 'Instock_DS_Count', value: (r) => r.instockDs, render: (r) => n(r.instockDs) },
    { id: 'oosDs', header: 'OOS', align: 'right', tip: 'OOS_DS_Count — click for availability detail', value: (r) => r.oosDs,
      render: (r) => (r.oosDs ? <LinkText onClick={() => openDrawer({ kind: 'record', key: r.key })} className="tnum font-medium text-bad">{fmtNum(r.oosDs)}</LinkText> : n(r.oosDs)) },
    { id: 'instockPct', header: 'Instock %', align: 'right', tip: 'Instock_DS_Count ÷ Total_DS_Count × 100', value: (r) => r.m.instockPct,
      render: (r) => <Badge tone={instockTone(r.m.instockPct, t.healthyInstockPct, t.severeInstockPct)}>{fmtPct(r.m.instockPct)}</Badge> },
    { id: 'dsShare', header: 'DS share', align: 'right', tip: 'Dark Store Share of Combined ATP = DS_atp ÷ (ATP_Current + DS_atp) × 100 — click for calculation', value: (r) => r.m.dsShare,
      render: (r) => <LinkText onClick={() => openDrawer({ kind: 'list', title: `Dark Store Share — ${r.title}`, keys: [r.key], metric: 'dsShare' })} className="tnum">{fmtPct(r.m.dsShare)}</LinkText> },
    { id: 'hubShare', header: 'Hub share', align: 'right', hidden: true, tip: 'ATP_Current ÷ (ATP_Current + DS_atp) × 100', value: (r) => r.m.hubShare, render: (r) => fmtPct(r.m.hubShare) },
    { id: 'combined', header: 'Combined ATP', align: 'right', hidden: true, tip: 'ATP_Current + DS_atp (availability measure, not physical stock)', value: (r) => r.m.combinedAtp, render: (r) => n(r.m.combinedAtp) },
    { id: 'oosPct', header: 'OOS %', align: 'right', hidden: true, tip: 'OOS_DS_Count ÷ Total_DS_Count × 100', value: (r) => r.m.oosPct, render: (r) => fmtPct(r.m.oosPct) },
    { id: 'atpDoh', header: 'ATP DOH', tip: 'ATP_DOH_Bucket (workbook)', value: (r) => r.atpDohBucket },
    { id: 'qohDoh', header: 'QOH DOH', tip: 'QOH_DOH_Bucket (workbook)', value: (r) => r.qohDohBucket },
    { id: 'storeDoh', header: 'Store ATP DOH', hidden: true, tip: 'Store_ATP_Doh_Bucket (workbook)', value: (r) => r.storeAtpDohBucket },
    { id: 'drr7d', header: 'DRR 7D', align: 'right', tip: 'DRR_7D (validated = mean of last 7 Sales_ days)', value: (r) => r.drr7d, render: (r) => n(r.drr7d, 2) },
    { id: 'fdrr', header: 'Rolled FDRR', align: 'right', hidden: true, tip: 'Total_rolled_fdrr (forecast rate)', value: (r) => r.rolledFdrr, render: (r) => n(r.rolledFdrr, 2) },
    { id: 'po7d', header: 'PO raised 7D', align: 'right', tip: 'Total_PO_Raised_7D', value: (r) => r.totalPoRaised7d, render: (r) => n(r.totalPoRaised7d) },
    { id: 'sales', header: 'Sales (all days)', align: 'right', hidden: true, tip: 'Σ Sales_* columns', value: (r) => r.m.salesTotal, render: (r) => n(r.m.salesTotal) },
    { id: 'pendingShDs', header: 'SH→DS pending', align: 'right', hidden: true, tip: 'sh_ds_final_iwit_pending', value: (r) => r.shDsIwitPending, render: (r) => n(r.shDsIwitPending) },
    { id: 'priority', header: 'Priority', tip: 'Redistribution screening category (see Redistribution Opportunities)', value: (r) => r.cls.priority, render: (r) => <PriorityBadge p={r.cls.priority} /> },
    { id: 'remarks', header: 'remarks', hidden: true, tip: 'remarks (verbatim)', value: (r) => r.remarks },
    { id: 'waterfall', header: 'Waterfall loss', hidden: true, tip: 'Waterfall_Loss_Primary (verbatim)', value: (r) => r.waterfallPrimary },
  ];
  return Object.fromEntries(cols.map((c) => [c.id, c]));
}

export function pick(all: Record<string, C>, ids: string[], hide: string[] = []): C[] {
  // listed ids are shown in the given order; ids in `hide` start hidden but stay available in the Columns menu
  return ids.filter((id) => all[id]).map((id) => ({ ...all[id], hidden: hide.includes(id) }));
}

/** Columns for aggregated group rows (city / FC / SKU matrices). */
export function groupColumns(labelHeader: string, onLabel: (g: GroupRow) => void, extra: Column<GroupRow>[] = [], t = { healthy: 80, severe: 40 }): Column<GroupRow>[] {
  return [
    { id: 'label', header: labelHeader, sticky: true, minW: '180px', value: (g) => g.label,
      render: (g) => (
        <div className="min-w-0">
          <LinkText onClick={() => onLabel(g)} className="font-medium text-ink hover:text-info">{g.label}</LinkText>
          {g.sub && <div className="truncate font-mono text-[11px] text-ink-3">{g.sub}</div>}
        </div>
      ) },
    ...extra,
    { id: 'records', header: 'SKU-FC records', align: 'right', value: (g) => g.records, render: (g) => fmtNum(g.records) },
    { id: 'totalDs', header: 'Mapped obs.', align: 'right', tip: 'Σ Total_DS_Count', value: (g) => g.totalDs, render: (g) => fmtNum(g.totalDs) },
    { id: 'instockDs', header: 'In stock', align: 'right', tip: 'Σ Instock_DS_Count', value: (g) => g.instockDs, render: (g) => fmtNum(g.instockDs) },
    { id: 'oosDs', header: 'OOS', align: 'right', tip: 'Σ OOS_DS_Count', value: (g) => g.oosDs, render: (g) => <span className={g.oosDs ? 'font-medium text-bad' : ''}>{fmtNum(g.oosDs)}</span> },
    { id: 'qoh', header: 'Hub QOH', align: 'right', tip: 'Σ QOH', value: (g) => g.qoh, render: (g) => fmtNum(g.qoh) },
    { id: 'hubAtp', header: 'Hub ATP', align: 'right', tip: 'Σ ATP_Current', value: (g) => g.hubAtp, render: (g) => fmtNum(g.hubAtp) },
    { id: 'dsAtp', header: 'DS ATP', align: 'right', tip: 'Σ DS_atp', value: (g) => g.dsAtp, render: (g) => fmtNum(g.dsAtp) },
    { id: 'openPo', header: 'Open PO', align: 'right', tip: 'Σ Open_PO', value: (g) => g.openPo, render: (g) => fmtNum(g.openPo) },
    { id: 'gap', header: 'Hub−DS gap', align: 'right', hidden: true, tip: 'Σ ATP_Current − Σ DS_atp', value: (g) => g.gap, render: (g) => fmtNum(g.gap) },
    { id: 'instockPct', header: 'Instock %', align: 'right', tip: 'Σ Instock_DS_Count ÷ Σ Total_DS_Count × 100 (weighted)', value: (g) => g.instockPct,
      render: (g) => <Badge tone={instockTone(g.instockPct, t.healthy, t.severe)}>{fmtPct(g.instockPct)}</Badge> },
    { id: 'dsShare', header: 'DS ATP share', align: 'right', tip: 'Σ DS_atp ÷ (Σ ATP_Current + Σ DS_atp) × 100', value: (g) => g.dsShare, render: (g) => fmtPct(g.dsShare) },
  ];
}
