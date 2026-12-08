import type { DerivedMetrics, EnrichedRecord, SkuRecord } from './types';

/**
 * Metric definitions (single source of truth; the UI shows these strings verbatim).
 * Ratios are always computed from summed numerators/denominators at the selected
 * aggregation level, never by averaging or summing row-level percentages.
 */
export const FORMULAS = {
  gap: 'Hub-to-DS ATP gap = ATP_Current − DS_atp',
  combined: 'Combined available inventory = ATP_Current + DS_atp (an availability measure, not physical stock)',
  dsShare: 'Dark Store Share of Combined ATP = Σ DS_atp ÷ (Σ ATP_Current + Σ DS_atp) × 100',
  hubShare: 'Hub ATP share = Σ ATP_Current ÷ (Σ ATP_Current + Σ DS_atp) × 100',
  instockPct: 'Weighted store instock % = Σ Instock_DS_Count ÷ Σ Total_DS_Count × 100',
  oosPct: 'Store OOS % = Σ OOS_DS_Count ÷ Σ Total_DS_Count × 100',
  avgDailySales: 'Observed avg daily sales = Σ units in the selected Sales_ date columns ÷ number of days selected',
} as const;

export function safeDiv(n: number | null, d: number | null, scale = 1): number | null {
  if (n === null || d === null || d === 0) return null;
  return (n / d) * scale;
}

export function sumNullable(values: (number | null)[]): number | null {
  let s = 0;
  let any = false;
  for (const v of values) {
    if (v !== null && v !== undefined) {
      s += v;
      any = true;
    }
  }
  return any ? s : null;
}

export function derive(r: SkuRecord): DerivedMetrics {
  const both = r.hubAtp !== null && r.dsAtp !== null;
  const combined = both ? (r.hubAtp as number) + (r.dsAtp as number) : null;
  return {
    gap: both ? (r.hubAtp as number) - (r.dsAtp as number) : null,
    combinedAtp: combined,
    dsShare: both ? safeDiv(r.dsAtp, combined, 100) : null,
    hubShare: both ? safeDiv(r.hubAtp, combined, 100) : null,
    instockPct: safeDiv(r.instockDs, r.totalDs, 100),
    oosPct: safeDiv(r.oosDs, r.totalDs, 100),
    salesTotal: sumNullable(r.sales.map((s) => s.value)),
  };
}

export interface Aggregate {
  records: number;
  uniqueSkus: number;
  cities: number;
  fcs: number;
  zones: number;
  qoh: number | null;
  hubAtp: number | null;
  dsAtp: number | null;
  overallDsAtp: number | null;
  openPo: number | null;
  totalDs: number | null;
  instockDs: number | null;
  oosDs: number | null;
  instockPct: number | null;
  oosPct: number | null;
  dsShare: number | null;
  hubShare: number | null;
  gap: number | null;
  combinedAtp: number | null;
  salesTotal: number | null;
  pendingShDs: number | null;
  pendingShSh: number | null;
  poRaised7d: number | null;
  poRaised45d: number | null;
  irn7d: number | null;
  irn45d: number | null;
  poExcess: number | null;
  schedShortfall: number | null;
  schedulingQty: number | null;
}

export function aggregate(rs: EnrichedRecord[]): Aggregate {
  const s = (f: (r: EnrichedRecord) => number | null) => sumNullable(rs.map(f));
  // share uses only records where both ATP values exist, so a blank never skews the ratio
  const paired = rs.filter((r) => r.hubAtp !== null && r.dsAtp !== null);
  const pHub = sumNullable(paired.map((r) => r.hubAtp));
  const pDs = sumNullable(paired.map((r) => r.dsAtp));
  const pComb = pHub !== null && pDs !== null ? pHub + pDs : null;
  // instock ratios use only records where Total_DS_Count exists
  const withTotal = rs.filter((r) => r.totalDs !== null);
  const totalDs = sumNullable(withTotal.map((r) => r.totalDs));
  const instockDs = s((r) => r.instockDs);
  const oosDs = s((r) => r.oosDs);
  return {
    records: rs.length,
    uniqueSkus: new Set(rs.map((r) => r.fsn)).size,
    cities: new Set(rs.map((r) => r.city)).size,
    fcs: new Set(rs.map((r) => r.fcCode)).size,
    zones: new Set(rs.map((r) => r.zone)).size,
    qoh: s((r) => r.qoh),
    hubAtp: s((r) => r.hubAtp),
    dsAtp: s((r) => r.dsAtp),
    overallDsAtp: s((r) => r.overallDsAtp),
    openPo: s((r) => r.openPo),
    totalDs,
    instockDs,
    oosDs,
    instockPct: safeDiv(sumNullable(withTotal.map((r) => r.instockDs)), totalDs, 100),
    oosPct: safeDiv(sumNullable(withTotal.map((r) => r.oosDs)), totalDs, 100),
    dsShare: safeDiv(pDs, pComb, 100),
    hubShare: safeDiv(pHub, pComb, 100),
    gap: pHub !== null && pDs !== null ? pHub - pDs : null,
    combinedAtp: pComb,
    salesTotal: s((r) => r.m.salesTotal),
    pendingShDs: s((r) => r.shDsIwitPending),
    pendingShSh: s((r) => r.shShIwitPending),
    poRaised7d: s((r) => r.totalPoRaised7d),
    poRaised45d: s((r) => r.totalPoRaised45d),
    irn7d: s((r) => r.totalIrn7d),
    irn45d: s((r) => r.totalIrn45d),
    poExcess: s((r) => r.poExcess),
    schedShortfall: s((r) => r.schedShortfall),
    schedulingQty: s((r) => r.schedulingQty),
  };
}

export function groupBy<T>(rs: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rs) {
    const k = key(r);
    const arr = m.get(k);
    if (arr) arr.push(r);
    else m.set(k, [r]);
  }
  return m;
}

export interface GroupRow extends Aggregate {
  id: string;
  label: string;
  sub?: string;
  items: EnrichedRecord[];
}

export function aggregateBy(rs: EnrichedRecord[], key: (r: EnrichedRecord) => string, label?: (items: EnrichedRecord[], k: string) => { label: string; sub?: string }): GroupRow[] {
  return [...groupBy(rs, key).entries()].map(([k, items]) => {
    const l = label ? label(items, k) : { label: k };
    return { id: k, label: l.label, sub: l.sub, items, ...aggregate(items) };
  });
}

/** Sort key for workbook DOH bucket labels such as `<2DOH`, `2-5DOH`, `>20DOH`. Unknown labels sort last. */
export function bucketOrder(label: string): number {
  const m = label.match(/(\d+(?:\.\d+)?)/);
  if (!m) return 1e9;
  const n = parseFloat(m[1]);
  if (label.trim().startsWith('<')) return n - 0.5;
  if (label.trim().startsWith('>')) return n + 0.5;
  return n;
}

export function sortBuckets(labels: Iterable<string>): string[] {
  return [...new Set(labels)].filter((l) => l !== '').sort((a, b) => bucketOrder(a) - bucketOrder(b) || a.localeCompare(b));
}

/** Lowest and highest bucket labels present for a field — e.g. `<2DOH` and `>20DOH`. */
export function bucketExtremes(rs: EnrichedRecord[], f: (r: EnrichedRecord) => string): { low: string | null; high: string | null } {
  const b = sortBuckets(rs.map(f));
  return { low: b[0] ?? null, high: b.length > 1 ? b[b.length - 1] : null };
}

/** Sum a dated series across records, per date, within an optional [from, to] window. */
export function seriesTotals(
  rs: EnrichedRecord[],
  pick: (r: EnrichedRecord) => { date: string; value: number | null }[],
  from?: string,
  to?: string,
): { date: string; value: number | null }[] {
  const m = new Map<string, (number | null)[]>();
  for (const r of rs) {
    for (const p of pick(r)) {
      if ((from && p.date < from) || (to && p.date > to)) continue;
      const arr = m.get(p.date) ?? [];
      arr.push(p.value);
      m.set(p.date, arr);
    }
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, vals]) => ({ date, value: sumNullable(vals) }));
}

export function salesInWindow(r: EnrichedRecord, from?: string, to?: string): number | null {
  return sumNullable(r.sales.filter((s) => (!from || s.date >= from) && (!to || s.date <= to)).map((s) => s.value));
}

export function percentile(values: number[], p: number): number | null {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const idx = (v.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return v[lo] + (v[hi] - v[lo]) * (idx - lo);
}

export interface Grain {
  name: string; // e.g. "FSN + Zone"
  key: (r: EnrichedRecord) => string;
}

export const EXCESS_GRAINS: Record<'national' | 'zonal' | 'city', Grain[]> = {
  national: [{ name: 'FSN', key: (r) => r.fsn }],
  zonal: [{ name: 'FSN + Zone', key: (r) => `${r.fsn}|${r.zone}` }],
  city: [{ name: 'FSN + City', key: (r) => `${r.fsn}|${r.city}` }],
};

/**
 * Returns the first candidate grain at which `get` is constant for every group
 * (i.e. the value is repeated across records), or null if it varies per record.
 */
export function detectGrain(rs: EnrichedRecord[], get: (r: EnrichedRecord) => number | null, candidates: Grain[]): Grain | null {
  for (const g of candidates) {
    const seen = new Map<string, number | null>();
    let ok = true;
    let repeated = false;
    for (const r of rs) {
      const k = g.key(r);
      const v = get(r);
      if (seen.has(k)) {
        repeated = true;
        if (seen.get(k) !== v) { ok = false; break; }
      } else seen.set(k, v);
    }
    if (ok && repeated) return g;
  }
  return null;
}

/** Sum a repeated field once per grain group (deduplicated). */
export function sumAtGrain(rs: EnrichedRecord[], get: (r: EnrichedRecord) => number | null, grain: Grain | null): number | null {
  if (!grain) return sumNullable(rs.map(get));
  const m = new Map<string, number | null>();
  rs.forEach((r) => { const k = grain.key(r); if (!m.has(k)) m.set(k, get(r)); });
  return sumNullable([...m.values()]);
}
