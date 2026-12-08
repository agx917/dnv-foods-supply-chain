import { useRef, useState, type ReactNode } from 'react';
import { useStore, type PageId } from '../state/store';
import { FilterPanel } from './FilterPanel';
import { cx } from './ui';
import { fmtDateTime } from '../data/format';

const I = (d: string) => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

export const NAV: { id: PageId; label: string; icon: ReactNode; group: string }[] = [
  { id: 'overview', label: 'Executive Overview', group: 'Overview', icon: I('M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z') },
  { id: 'distribution', label: 'Inventory Distribution', group: 'Overview', icon: I('M4 7h10M4 12h16M4 17h7M17 4l3 3-3 3') },
  { id: 'sku', label: 'SKU Intelligence', group: 'Explore', icon: I('M20 7l-8-4-8 4v10l8 4 8-4zM4 7l8 4 8-4M12 11v10') },
  { id: 'cityfc', label: 'City & FC Analysis', group: 'Explore', icon: I('M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z') },
  { id: 'availability', label: 'Dark Store Availability', group: 'Explore', icon: I('M3 10l9-6 9 6v10H3zM9 20v-6h6v6') },
  { id: 'redistribution', label: 'Redistribution Opportunities', group: 'Decide', icon: I('M7 4v13M7 17l-3-3M7 17l3-3M17 20V7M17 7l-3 3M17 7l3 3') },
  { id: 'decisions', label: 'Management Decision Matrix', group: 'Decide', icon: I('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 16.5h7M16.5 13v7') },
  { id: 'doh', label: 'DOH & Excess Inventory', group: 'Operations', icon: I('M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z') },
  { id: 'sales', label: 'Sales & Demand', group: 'Operations', icon: I('M4 19l5-6 4 3 7-9M15 7h5v5') },
  { id: 'po', label: 'Purchase Orders', group: 'Operations', icon: I('M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5') },
  { id: 'movement', label: 'Stock Movement', group: 'Operations', icon: I('M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z') },
  { id: 'waterfall', label: 'Waterfall Exceptions', group: 'Operations', icon: I('M12 4v10M12 18h.01M10.3 3.9L2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z') },
  { id: 'quality', label: 'Data Quality & Source', group: 'Source', icon: I('M9 12l2 2 4-4M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z') },
];

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { page, setPage, filters, setFilter, activeFilterCount, dataset, loadFile, loading, error } = useStore();
  const [navOpen, setNavOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const groups = [...new Set(NAV.map((n) => n.group))];
  const current = NAV.find((n) => n.id === page);

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="px-5 pb-4 pt-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-gradient-to-b from-[#3a3a3c] to-[#1d1d1f] text-[13px] font-semibold text-white">D</div>
          <div>
            <div className="text-[14px] font-semibold leading-tight tracking-[-0.01em]">DNV Inventory</div>
            <div className="text-[11px] leading-tight text-ink-3">Supply Chain Intelligence</div>
          </div>
        </div>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((g) => (
          <div key={g} className="mb-3">
            <div className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-4">{g}</div>
            {NAV.filter((n) => n.group === g).map((n) => (
              <button
                key={n.id}
                onClick={() => { setPage(n.id); setNavOpen(false); }}
                className={cx(
                  'mb-0.5 flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-[7px] text-left text-[13px] transition-colors',
                  page === n.id ? 'bg-[#e8e8ed] font-medium text-ink' : 'text-ink-2 hover:bg-[#ededf0]',
                )}
              >
                <span className={page === n.id ? 'text-info' : 'text-ink-3'}>{n.icon}</span>
                {n.label}
              </button>
            ))}
          </div>
        ))}
      </div>
      {dataset && (
        <div className="border-t border-line px-5 py-4 text-[11px] leading-relaxed text-ink-3">
          <div className="font-medium text-ink-2">{dataset.meta.fileName}</div>
          <div>Data as of {dataset.meta.lastUpdatedValues[0] ? fmtDateTime(dataset.meta.lastUpdatedValues[0]) : 'N/A'}</div>
          <div>Loaded {fmtDateTime(dataset.meta.loadedAt)}</div>
        </div>
      )}
    </nav>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-line bg-[#f5f5f7]/90 backdrop-blur-xl lg:block">{sidebar}</aside>
      {navOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="anim-fade absolute inset-0 bg-black/20" onClick={() => setNavOpen(false)} />
          <aside className="anim-slide absolute inset-y-0 left-0 w-[280px] bg-[#f5f5f7] shadow-[var(--shadow-pop)]">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-20 border-b border-line bg-[#f5f5f7]/80 backdrop-blur-xl">
          <div className="flex items-center gap-2 px-4 py-2.5 sm:gap-3 sm:px-8">
            <button className="rounded-lg p-1.5 text-ink-2 hover:bg-line-2 lg:hidden" onClick={() => setNavOpen(true)} aria-label="Open navigation">
              {I('M4 6h16M4 12h16M4 18h16')}
            </button>
            <div className="hidden min-w-0 text-[13px] font-medium text-ink-2 md:block">{current?.label}</div>
            <div className="relative ml-auto w-full max-w-md">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-4">{I('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4')}</span>
              <input
                value={filters.search}
                onChange={(e) => setFilter('search', e.target.value)}
                placeholder="Search SKU, FSN, city, FC, brand, category"
                className="h-9 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-[13px] outline-none placeholder:text-ink-4 focus:border-info focus:ring-4 focus:ring-info/10"
                aria-label="Global search"
              />
            </div>
            <button
              onClick={() => setFiltersOpen((o) => !o)}
              className={cx('flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-medium', filtersOpen || activeFilterCount ? 'border-info/40 bg-info-bg text-info' : 'border-line bg-surface text-ink-2 hover:bg-line-2')}
            >
              {I('M4 6h16M7 12h10M10 18h4')}
              <span className="hidden sm:inline">Filters</span>
              {activeFilterCount > 0 && <span className="tnum rounded-full bg-info px-1.5 text-[11px] text-white">{activeFilterCount}</span>}
            </button>
            <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadFile(f); e.target.value = ''; }} />
            <button onClick={() => fileRef.current?.click()} className="flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-[#0071e3] px-3 text-[13px] font-medium text-white hover:bg-[#0077ed]" title="Upload a refreshed workbook in the same format">
              {I('M12 16V4M7 9l5-5 5 5M5 20h14')}
              <span className="hidden sm:inline">{loading ? 'Loading…' : 'Upload workbook'}</span>
            </button>
          </div>
          <FilterPanel open={filtersOpen} />
          {error && <div className="border-t border-bad/20 bg-bad-bg px-4 py-2 text-[13px] text-bad sm:px-8">Upload failed: {error} The previously loaded data is still shown.</div>}
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
