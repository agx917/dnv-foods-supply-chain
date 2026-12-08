import type { Classification, EnrichedRecord, Priority, SkuRecord, DerivedMetrics } from './types';
import { fmtNum, fmtPct } from './format';

/**
 * Screening thresholds. These are ANALYST-DEFINED review thresholds, not values
 * from the workbook. They are shown in the UI and can be changed by the user.
 * The DOH buckets themselves come from the workbook (ATP_DOH_Bucket etc.).
 */
export interface Thresholds {
  /** store instock % at or above which downstream availability is "healthy"; default 80 aligns with the workbook's top Instock_DS_Bucket (80-100%) */
  healthyInstockPct: number;
  /** store instock % below which downstream OOS is "severe" */
  severeInstockPct: number;
  /** Dark Store Share of Combined ATP below which stock is considered concentrated upstream */
  lowDsSharePct: number;
  /** DRR_7D percentile (among records with DRR_7D > 0) at or above which demand is "high" */
  highDemandPercentile: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  healthyInstockPct: 80,
  severeInstockPct: 40,
  lowDsSharePct: 30,
  highDemandPercentile: 0.75,
};

/** Dataset-level context the rules need (derived from the data, not assumed). */
export interface RuleContext {
  lowAtpBucket: string | null; // lowest ATP_DOH_Bucket label present, e.g. "<2DOH"
  highAtpBucket: string | null; // highest ATP_DOH_Bucket label present, e.g. ">20DOH"
  lowStoreBucket: string | null; // lowest Store_ATP_Doh_Bucket label present
  highDemandDrr: number | null; // DRR_7D value at highDemandPercentile
}

export const PRIORITY_ORDER: Priority[] = ['Critical', 'High', 'Medium', 'Review required', 'Replenishment required', 'Healthy'];

export const PRIORITY_DESCRIPTIONS: Record<Priority, string> = {
  Critical: 'Hub stock is not critically low, yet store instock % is below the severe-OOS threshold.',
  High: 'Downstream availability below healthy and dark stores hold a small share of combined ATP (considerable upstream concentration).',
  Medium: 'Downstream availability below healthy with a moderate hub-to-DS gap; some downstream stock exists.',
  Healthy: 'Store instock % at or above the healthy threshold.',
  'Replenishment required': 'Downstream availability below healthy and the hub itself has no ATP, or sits in the lowest ATP DOH bucket while dark stores already hold most of the combined ATP.',
  'Review required': 'Conflicting signals — SH→DS movement already pending, or hub holds most of combined ATP while the workbook ATP DOH bucket is the lowest — or missing inputs. Investigate before acting.',
};

export function classify(r: SkuRecord, m: DerivedMetrics, t: Thresholds, ctx: RuleContext): Classification {
  const missing: string[] = [];
  if (r.hubAtp === null) missing.push('ATP_Current');
  if (r.dsAtp === null) missing.push('DS_atp');
  if (m.instockPct === null) missing.push('Total_DS_Count / Instock_DS_Count');
  if (missing.length) {
    return { priority: 'Review required', reasons: [`Missing or zero-denominator inputs: ${missing.join(', ')} — cannot be screened.`] };
  }
  const ip = m.instockPct as number;
  const hub = r.hubAtp as number;
  const ds = r.dsAtp as number;
  const avail = `Store instock ${fmtPct(ip)} (${fmtNum(r.instockDs)} of ${fmtNum(r.totalDs)} mapped observations; ${fmtNum(r.oosDs)} OOS)`;

  if (ip >= t.healthyInstockPct) {
    return { priority: 'Healthy', reasons: [`${avail} ≥ ${t.healthyInstockPct}% healthy threshold.`] };
  }
  if (hub <= 0) {
    return { priority: 'Replenishment required', reasons: [`${avail} below ${t.healthyInstockPct}%.`, `Hub ATP_Current = ${fmtNum(hub)} — no upstream stock available to move; review procurement (Open_PO ${fmtNum(r.openPo)}).`] };
  }
  if ((r.shDsIwitPending ?? 0) > 0) {
    return { priority: 'Review required', reasons: [`${avail} below ${t.healthyInstockPct}%.`, `${fmtNum(r.shDsIwitPending)} units already pending SH→DS (sh_ds_final_iwit_pending) — validate in-transit stock before additional movement.`, `Hub ATP ${fmtNum(hub)} vs DS ATP ${fmtNum(ds)}.`] };
  }
  const share = m.dsShare;
  const shareTxt = share === null ? 'N/A' : fmtPct(share);
  if (ctx.lowAtpBucket && r.atpDohBucket === ctx.lowAtpBucket) {
    if (share !== null && share < t.lowDsSharePct) {
      return { priority: 'Review required', reasons: [`${avail} below ${t.healthyInstockPct}%.`, `Conflicting signals: hub holds ${fmtNum(hub)} units (${fmtPct(m.hubShare)} of combined ATP) but the workbook places hub ATP in the lowest coverage bucket (${r.atpDohBucket}). Validate hub demand cover before moving stock.`] };
    }
    return { priority: 'Replenishment required', reasons: [`${avail} below ${t.healthyInstockPct}%.`, `Hub ATP_DOH_Bucket is ${r.atpDohBucket} (lowest coverage bucket in workbook) and dark stores already hold ${shareTxt} of combined ATP — hub stock (ATP ${fmtNum(hub)}) is itself low.`] };
  }
  if (ip < t.severeInstockPct) {
    return { priority: 'Critical', reasons: [`${avail} below the ${t.severeInstockPct}% severe threshold.`, `Hub ATP ${fmtNum(hub)} (ATP_DOH_Bucket ${r.atpDohBucket || 'n/a'}) vs DS ATP ${fmtNum(ds)}; DS share of combined ATP ${shareTxt}.`] };
  }
  if (share !== null && share < t.lowDsSharePct) {
    return { priority: 'High', reasons: [`${avail} below ${t.healthyInstockPct}%.`, `Dark stores hold only ${shareTxt} of combined ATP (< ${t.lowDsSharePct}%); hub-to-DS gap ${fmtNum(m.gap)} units.`] };
  }
  return { priority: 'Medium', reasons: [`${avail} below ${t.healthyInstockPct}%.`, `DS share of combined ATP ${shareTxt} (≥ ${t.lowDsSharePct}%); hub-to-DS gap ${fmtNum(m.gap)} units.`] };
}

export function isOpportunity(p: Priority): boolean {
  return p === 'Critical' || p === 'High' || p === 'Medium';
}

// ---------------------------------------------------------------------------
// Management decision matrix
// ---------------------------------------------------------------------------

export type DecisionPriority = 'Critical' | 'High' | 'Medium';

export interface DecisionRule {
  id: string;
  situation: string;
  evidence: string;
  action: string;
  fields: string[];
  logic: (t: Thresholds, ctx: RuleContext) => string;
}

export interface DecisionItem {
  rule: DecisionRule;
  record: EnrichedRecord;
  priority: DecisionPriority;
  evidence: string;
  impact: string;
}

export const DECISION_RULES: DecisionRule[] = [
  {
    id: 'upstream-concentration',
    situation: 'High hub ATP + low DS ATP',
    evidence: 'Large positive ATP gap',
    action: 'Review downstream stock movement',
    fields: ['ATP_Current', 'DS_atp', 'OOS_DS_Count'],
    logic: (t) => `ATP_Current > DS_atp AND Dark Store Share of Combined ATP < ${t.lowDsSharePct}%`,
  },
  {
    id: 'oos-with-hub-stock',
    situation: 'High OOS + sufficient hub stock',
    evidence: 'Low instock %, positive hub ATP',
    action: 'Investigate replenishment and allocation',
    fields: ['Instock_DS_Count', 'Total_DS_Count', 'ATP_Current', 'ATP_DOH_Bucket'],
    logic: (t, c) => `Store instock % < ${t.healthyInstockPct}% AND ATP_Current > 0 AND ATP_DOH_Bucket ≠ ${c.lowAtpBucket ?? 'lowest bucket'}`,
  },
  {
    id: 'excess-coverage',
    situation: 'High hub stock + high DOH',
    evidence: 'Excessive stock coverage',
    action: 'Review stock liquidation',
    fields: ['ATP_Current', 'ATP_DOH_Bucket', 'QOH_DOH_Bucket', 'remarks'],
    logic: (_t, c) => `ATP_Current > 0 AND ATP_DOH_Bucket = ${c.highAtpBucket ?? 'highest bucket'}`,
  },
  {
    id: 'upstream-shortage',
    situation: 'Low hub ATP + low DS ATP',
    evidence: 'Upstream shortage',
    action: 'Review procurement / replenishment',
    fields: ['ATP_Current', 'ATP_DOH_Bucket', 'Store_ATP_Doh_Bucket', 'Open_PO'],
    logic: (_t, c) => `(ATP_Current = 0 OR ATP_DOH_Bucket = ${c.lowAtpBucket ?? 'lowest'}) AND Store_ATP_Doh_Bucket = ${c.lowStoreBucket ?? 'lowest'}`,
  },
  {
    id: 'incoming-excess',
    situation: 'High open PO + existing stock',
    evidence: 'Potential incoming excess',
    action: 'Review additional buying',
    fields: ['Open_PO', 'PO_Excess', 'ATP_Current', 'ATP_DOH_Bucket', 'ATP_PO_DOH_Bucket'],
    logic: (_t, c) => `Open_PO > 0 AND (PO_Excess > 0 OR ATP_DOH_Bucket = ${c.highAtpBucket ?? 'highest'})`,
  },
  {
    id: 'demand-availability-mismatch',
    situation: 'High demand + low DS availability',
    evidence: 'Sales and availability mismatch',
    action: 'Prioritise downstream availability',
    fields: ['DRR_7D', 'Sales_*', 'Instock_DS_Count', 'Total_DS_Count'],
    logic: (t, c) => `DRR_7D ≥ ${c.highDemandDrr === null ? 'N/A' : c.highDemandDrr.toFixed(2)} (P${Math.round(t.highDemandPercentile * 100)} of non-zero DRR_7D) AND store instock % < ${t.healthyInstockPct}%`,
  },
  {
    id: 'pending-movement',
    situation: 'Pending SH-to-DS movement',
    evidence: 'Movement pending fields positive',
    action: 'Investigate movement delays',
    fields: ['sh_ds_final_iwit_pending', 'sh_sh_final_iwit_pending', 'SH_DS_IWIT_7D_Avg'],
    logic: () => 'sh_ds_final_iwit_pending > 0 OR sh_sh_final_iwit_pending > 0',
  },
];

function impactText(r: EnrichedRecord): string {
  const parts: string[] = [];
  if (r.totalDs !== null) parts.push(`${fmtNum(r.oosDs)} of ${fmtNum(r.totalDs)} mapped store observations OOS`);
  if (r.m.salesTotal !== null) parts.push(`${fmtNum(r.m.salesTotal)} units sold over ${r.sales.length} sales days`);
  return parts.join('; ') || 'Insufficient data to describe impact';
}

export function evaluateDecisions(rs: EnrichedRecord[], t: Thresholds, ctx: RuleContext): DecisionItem[] {
  const out: DecisionItem[] = [];
  const rule = (id: string) => DECISION_RULES.find((d) => d.id === id) as DecisionRule;
  for (const r of rs) {
    const ip = r.m.instockPct;
    const hub = r.hubAtp;
    const ds = r.dsAtp;
    const impact = impactText(r);
    const lowAvail = ip !== null && ip < t.healthyInstockPct;
    const severe = ip !== null && ip < t.severeInstockPct;

    if (hub !== null && ds !== null && hub > ds && r.m.dsShare !== null && r.m.dsShare < t.lowDsSharePct) {
      out.push({ rule: rule('upstream-concentration'), record: r, priority: (r.oosDs ?? 0) > 0 ? 'High' : 'Medium', impact,
        evidence: `Hub ATP ${fmtNum(hub)} vs DS ATP ${fmtNum(ds)} (gap ${fmtNum(r.m.gap)}); DS share ${fmtPct(r.m.dsShare)}` });
    }
    if (lowAvail && hub !== null && hub > 0 && r.atpDohBucket !== ctx.lowAtpBucket) {
      out.push({ rule: rule('oos-with-hub-stock'), record: r, priority: severe ? 'Critical' : 'High', impact,
        evidence: `Instock ${fmtPct(ip)} with hub ATP ${fmtNum(hub)} (ATP_DOH_Bucket ${r.atpDohBucket})` });
    }
    if (hub !== null && hub > 0 && ctx.highAtpBucket && r.atpDohBucket === ctx.highAtpBucket) {
      const excessRemark = /excess/i.test(r.remarks);
      out.push({ rule: rule('excess-coverage'), record: r, priority: excessRemark ? 'High' : 'Medium', impact: `${fmtNum(r.qoh)} units QOH (QOH_DOH_Bucket ${r.qohDohBucket})`,
        evidence: `ATP ${fmtNum(hub)} in ${r.atpDohBucket}; remarks "${r.remarks}"` });
    }
    if ((hub === 0 || (ctx.lowAtpBucket && r.atpDohBucket === ctx.lowAtpBucket)) && ctx.lowStoreBucket && r.storeAtpDohBucket === ctx.lowStoreBucket) {
      out.push({ rule: rule('upstream-shortage'), record: r, priority: severe ? 'Critical' : 'High', impact,
        evidence: `Hub ATP ${fmtNum(hub)} (${r.atpDohBucket}); store ATP DOH ${r.storeAtpDohBucket}; Open_PO ${fmtNum(r.openPo)}` });
    }
    if ((r.openPo ?? 0) > 0 && ((r.poExcess ?? 0) > 0 || (ctx.highAtpBucket && r.atpDohBucket === ctx.highAtpBucket))) {
      out.push({ rule: rule('incoming-excess'), record: r, priority: (r.poExcess ?? 0) > 0 ? 'High' : 'Medium', impact: `${fmtNum(r.openPo)} units on open PO`,
        evidence: `Open_PO ${fmtNum(r.openPo)}; PO_Excess ${fmtNum(r.poExcess)}; ATP ${fmtNum(hub)} (${r.atpDohBucket}); ATP+PO DOH ${r.atpPoDohBucket}` });
    }
    if (ctx.highDemandDrr !== null && r.drr7d !== null && r.drr7d > 0 && r.drr7d >= ctx.highDemandDrr && lowAvail) {
      out.push({ rule: rule('demand-availability-mismatch'), record: r, priority: severe ? 'Critical' : 'High', impact,
        evidence: `DRR_7D ${r.drr7d.toFixed(2)} (≥ ${ctx.highDemandDrr.toFixed(2)}) with instock ${fmtPct(ip)}` });
    }
    if ((r.shDsIwitPending ?? 0) > 0 || (r.shShIwitPending ?? 0) > 0) {
      out.push({ rule: rule('pending-movement'), record: r, priority: (r.oosDs ?? 0) > 0 && (r.shDsIwitPending ?? 0) > 0 ? 'High' : 'Medium', impact,
        evidence: `SH→DS pending ${fmtNum(r.shDsIwitPending)}; SH→SH pending ${fmtNum(r.shShIwitPending)}; SH_DS_IWIT_7D_Avg ${fmtNum(r.shDsIwit7dAvg, 2)}` });
    }
  }
  const pr: Record<DecisionPriority, number> = { Critical: 0, High: 1, Medium: 2 };
  return out.sort((a, b) => pr[a.priority] - pr[b.priority] || (b.record.oosDs ?? 0) - (a.record.oosDs ?? 0));
}
