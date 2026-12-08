import { useMemo } from 'react';
import { useStore, type Filters, ALL_PRIORITIES } from '../state/store';
import { MultiSelect } from './MultiSelect';
import { Pill, cx } from './ui';
import { sortBuckets } from '../data/metrics';
import { fmtDateShort } from '../data/format';
import type { EnrichedRecord } from '../data/types';

type ListKey = Exclude<keyof Filters, 'search' | 'salesFrom' | 'salesTo'>;

const DEFS: { key: ListKey; label: string; get: (r: EnrichedRecord) => string; mono?: boolean; order?: 'bucket' | 'priority' }[] = [
  { key: 'zone', label: 'Zone', get: (r) => r.zone },
  { key: 'city', label: 'City', get: (r) => r.city },
  { key: 'fc', label: 'FC_Code', get: (r) => r.fcCode, mono: true },
  { key: 'title', label: 'SKU title', get: (r) => r.title },
  { key: 'fsn', label: 'FSN', get: (r) => r.fsn, mono: true },
  { key: 'brand', label: 'Brand', get: (r) => r.brand },
  { key: 'category', label: 'Category', get: (r) => r.category },
  { key: 'dohBucket', label: 'ATP DOH bucket', get: (r) => r.atpDohBucket, order: 'bucket' },
  { key: 'instockBucket', label: 'Instock status', get: (r) => r.instockBucket, order: 'bucket' },
  { key: 'priority', label: 'Priority', get: (r) => r.cls.priority, order: 'priority' },
  { key: 'waterfall', label: 'Waterfall remark', get: (r) => r.waterfallPrimary },
];

export function FilterPanel({ open }: { open: boolean }) {
  const { all, filters, setFilter, clearFilters, activeFilterCount, dataset, filtered } = useStore();

  // option counts = number of SKU-FC records per value in the full (unfiltered) dataset
  const options = useMemo(() => {
    const out: Record<string, { value: string; count: number }[]> = {};
    for (const d of DEFS) {
      const counts = new Map<string, number>();
      for (const r of all) {
        const v = d.get(r);
        if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      let keys = [...counts.keys()];
      if (d.order === 'bucket') {
        const b = sortBuckets(keys);
        keys = keys.includes('OOS') ? ['OOS', ...b.filter((x) => x !== 'OOS')] : b;
      } else if (d.order === 'priority') keys = ALL_PRIORITIES.filter((p) => counts.has(p));
      else keys.sort((a, b) => a.localeCompare(b));
      out[d.key] = keys.map((k) => ({ value: k, count: counts.get(k) ?? 0 }));
    }
    return out;
  }, [all]);

  const dates = dataset?.meta.salesDates ?? [];
  const chips: { label: string; onRemove: () => void }[] = [];
  for (const d of DEFS) for (const v of filters[d.key]) chips.push({ label: `${d.label}: ${v}`, onRemove: () => setFilter(d.key, filters[d.key].filter((x) => x !== v)) });
  if (filters.search) chips.push({ label: `Search: “${filters.search}”`, onRemove: () => setFilter('search', '') });
  if (filters.salesFrom || filters.salesTo) chips.push({ label: `Sales window: ${filters.salesFrom ? fmtDateShort(filters.salesFrom) : 'start'} – ${filters.salesTo ? fmtDateShort(filters.salesTo) : 'end'}`, onRemove: () => { setFilter('salesFrom', ''); setFilter('salesTo', ''); } });

  return (
    <div>
      {open && (
        <div className="anim-fade border-b border-line bg-surface/80 px-4 py-4 backdrop-blur sm:px-8">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {DEFS.map((d) => (
              <MultiSelect key={d.key} label={d.label} mono={d.mono} options={options[d.key] ?? []} value={filters[d.key]} onChange={(v) => setFilter(d.key, v)} />
            ))}
            {dates.length > 0 && (
              <div className="flex h-9 items-center gap-1 rounded-[10px] border border-line bg-surface px-2 text-[12px] text-ink-2" title="Applies to sales metrics (Sales_ columns)">
                <span className="shrink-0 text-ink-3">Sales</span>
                <select value={filters.salesFrom} onChange={(e) => setFilter('salesFrom', e.target.value)} className="min-w-0 flex-1 bg-transparent outline-none" aria-label="Sales from">
                  <option value="">{fmtDateShort(dates[0])}</option>
                  {dates.map((d) => <option key={d} value={d}>{fmtDateShort(d)}</option>)}
                </select>
                <span>–</span>
                <select value={filters.salesTo} onChange={(e) => setFilter('salesTo', e.target.value)} className="min-w-0 flex-1 bg-transparent outline-none" aria-label="Sales to">
                  <option value="">{fmtDateShort(dates[dates.length - 1])}</option>
                  {dates.map((d) => <option key={d} value={d}>{fmtDateShort(d)}</option>)}
                </select>
              </div>
            )}
          </div>
        </div>
      )}
      {activeFilterCount > 0 && (
        <div className={cx('flex flex-wrap items-center gap-1.5 border-b border-line bg-[#fbfbfd] px-4 py-2 sm:px-8')}>
          <span className="tnum mr-1 text-[12px] text-ink-3">
            {filtered.length} of {all.length} SKU-FC records
          </span>
          {chips.map((c) => <Pill key={c.label} onRemove={c.onRemove}>{c.label}</Pill>)}
          <button onClick={clearFilters} className="ml-1 text-[12px] font-medium text-info hover:underline">Clear all</button>
        </div>
      )}
    </div>
  );
}
