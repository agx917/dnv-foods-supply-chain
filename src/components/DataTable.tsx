import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx, Empty } from './ui';
import { exportCsv, exportXlsx, type ExportCell } from '../data/export';

export interface Column<T> {
  id: string;
  header: string;
  value: (r: T) => string | number | null;
  /** optional sort key when display/export value should not drive ordering (e.g. DOH bucket labels) */
  sortValue?: (r: T) => string | number | null;
  render?: (r: T) => ReactNode;
  align?: 'left' | 'right' | 'center';
  hidden?: boolean; // hidden by default (user can show)
  sortable?: boolean;
  tip?: string; // header tooltip (source field / formula)
  minW?: string;
  sticky?: boolean;
}

export interface SortPreset {
  label: string;
  id: string;
  dir: 'asc' | 'desc';
}

interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  onRowClick?: (r: T) => void;
  initialSort?: { id: string; dir: 'asc' | 'desc' };
  pageSize?: number;
  exportName?: string;
  exportNotes?: string[];
  title?: ReactNode;
  subtitle?: ReactNode;
  toolbar?: ReactNode;
  sortPresets?: SortPreset[];
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  maxHeight?: string;
  rowTone?: (r: T) => string | undefined;
}

function cmp(a: string | number | null, b: string | number | null, dir: 'asc' | 'desc'): number {
  // blanks always sort last regardless of direction
  if (a === null || a === '') return b === null || b === '' ? 0 : 1;
  if (b === null || b === '') return -1;
  const d = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true });
  return dir === 'asc' ? d : -d;
}

export function DataTable<T>(p: Props<T>) {
  const [sort, setSort] = useState(p.initialSort ?? null);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(p.pageSize ?? 15);
  const [q, setQ] = useState('');
  const [visible, setVisible] = useState<Set<string>>(() => new Set(p.columns.filter((c) => !c.hidden).map((c) => c.id)));
  const [colMenu, setColMenu] = useState(false);
  const [expMenu, setExpMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!colMenu && !expMenu) return;
    const on = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) { setColMenu(false); setExpMenu(false); } };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [colMenu, expMenu]);

  const cols = p.columns.filter((c) => visible.has(c.id));

  const searched = useMemo(() => {
    if (!q.trim()) return p.rows;
    const t = q.trim().toLowerCase();
    return p.rows.filter((r) => p.columns.some((c) => String(c.value(r) ?? '').toLowerCase().includes(t)));
  }, [p.rows, p.columns, q]);

  const sorted = useMemo(() => {
    if (!sort) return searched;
    const col = p.columns.find((c) => c.id === sort.id);
    if (!col) return searched;
    const key = col.sortValue ?? col.value;
    return [...searched].sort((a, b) => cmp(key(a), key(b), sort.dir));
  }, [searched, sort, p.columns]);

  useEffect(() => setPage(0), [p.rows, q, sort, size]);

  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const view = sorted.slice(page * size, page * size + size);

  const toggleSort = (id: string) => {
    setSort((s) => (s && s.id === id ? { id, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { id, dir: 'desc' }));
  };

  const exportTable = () => ({
    columns: cols.map((c) => c.header),
    rows: sorted.map((r) => cols.map((c) => c.value(r) as ExportCell)),
  });

  const presetValue = sort ? `${sort.id}:${sort.dir}` : '';

  return (
    <div>
      {(p.title || p.toolbar || p.searchable !== false || p.exportName) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            {p.title && <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{p.title}</h3>}
            {p.subtitle && <p className="mt-0.5 text-[13px] text-ink-3">{p.subtitle}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2" ref={menuRef}>
            {p.toolbar}
            {p.searchable !== false && (
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={p.searchPlaceholder ?? 'Search table'}
                className="h-8 w-40 rounded-full border border-line bg-surface px-3 text-[13px] outline-none placeholder:text-ink-4 focus:border-info sm:w-52"
              />
            )}
            {p.sortPresets && (
              <select
                value={presetValue}
                onChange={(e) => {
                  const [id, dir] = e.target.value.split(':');
                  if (id) setSort({ id, dir: dir as 'asc' | 'desc' });
                }}
                className="h-8 rounded-full border border-line bg-surface px-3 text-[13px] text-ink outline-none focus:border-info"
                aria-label="Sort by"
              >
                <option value="">Sort by…</option>
                {p.sortPresets.map((s) => (
                  <option key={s.label} value={`${s.id}:${s.dir}`}>{s.label}</option>
                ))}
              </select>
            )}
            <div className="relative">
              <button onClick={() => { setColMenu((o) => !o); setExpMenu(false); }} className="h-8 rounded-full border border-line bg-surface px-3 text-[13px] text-ink hover:bg-line-2">
                Columns
              </button>
              {colMenu && (
                <div className="anim-fade scroll-thin absolute right-0 z-30 mt-1 max-h-80 w-60 overflow-auto rounded-xl border border-line bg-surface p-2 shadow-[var(--shadow-pop)]">
                  {p.columns.map((c) => (
                    <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-line-2">
                      <input
                        type="checkbox"
                        className="accent-[#0071e3]"
                        checked={visible.has(c.id)}
                        onChange={() => setVisible((v) => { const n = new Set(v); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })}
                      />
                      {c.header}
                    </label>
                  ))}
                </div>
              )}
            </div>
            {p.exportName && (
              <div className="relative">
                <button onClick={() => { setExpMenu((o) => !o); setColMenu(false); }} className="h-8 rounded-full border border-line bg-surface px-3 text-[13px] text-ink hover:bg-line-2">
                  Export
                </button>
                {expMenu && (
                  <div className="anim-fade absolute right-0 z-30 mt-1 w-56 rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow-pop)]">
                    <button className="w-full rounded-lg px-3 py-2 text-left text-[13px] hover:bg-line-2" onClick={() => { exportCsv(exportTable(), p.exportName as string); setExpMenu(false); }}>
                      CSV ({sorted.length} rows)
                    </button>
                    <button className="w-full rounded-lg px-3 py-2 text-left text-[13px] hover:bg-line-2" onClick={() => { void exportXlsx(exportTable(), p.exportName as string, 'Data', p.exportNotes); setExpMenu(false); }}>
                      Excel .xlsx ({sorted.length} rows)
                    </button>
                    <p className="px-3 pb-1.5 pt-1 text-[11px] text-ink-3">Exports visible columns of the filtered, sorted table.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {sorted.length === 0 ? (
        <Empty title={p.emptyText} />
      ) : (
        <div className="scroll-thin overflow-auto rounded-xl border border-line" style={{ maxHeight: p.maxHeight }}>
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 z-10 bg-[#fafafc]">
              <tr>
                {cols.map((c) => {
                  const active = sort?.id === c.id;
                  return (
                    <th
                      key={c.id}
                      title={c.tip}
                      style={{ minWidth: c.minW }}
                      className={cx(
                        'whitespace-nowrap border-b border-line px-3 py-2.5 text-[12px] font-medium text-ink-3',
                        c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left',
                        c.sticky && 'sticky left-0 z-20 bg-[#fafafc]',
                      )}
                    >
                      {c.sortable === false ? (
                        c.header
                      ) : (
                        <button onClick={() => toggleSort(c.id)} className={cx('inline-flex items-center gap-1 hover:text-ink', active && 'text-ink')}>
                          {c.header}
                          <span className={cx('text-[10px]', active ? 'opacity-100' : 'opacity-0')}>{sort?.dir === 'asc' ? '▲' : '▼'}</span>
                        </button>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {view.map((r) => (
                <tr
                  key={p.rowKey(r)}
                  onClick={p.onRowClick ? () => p.onRowClick?.(r) : undefined}
                  className={cx('group border-b border-line-2 last:border-0', p.onRowClick && 'cursor-pointer hover:bg-[#f7f9fd]', p.rowTone?.(r))}
                >
                  {cols.map((c) => (
                    <td
                      key={c.id}
                      className={cx(
                        'px-3 py-2.5 align-middle',
                        c.align === 'right' ? 'tnum text-right' : c.align === 'center' ? 'text-center' : 'text-left',
                        c.sticky && 'sticky left-0 z-[5] bg-surface group-hover:bg-[#f7f9fd]',
                      )}
                    >
                      {c.render ? c.render(r) : (c.value(r) ?? <span className="text-ink-4">—</span>)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sorted.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-3">
          <span className="tnum">
            {page * size + 1}–{Math.min(sorted.length, (page + 1) * size)} of {sorted.length}
            {sorted.length !== p.rows.length && ` (filtered from ${p.rows.length})`}
          </span>
          <div className="flex items-center gap-2">
            <select value={size} onChange={(e) => setSize(Number(e.target.value))} className="h-7 rounded-full border border-line bg-surface px-2 text-[12px]" aria-label="Rows per page">
              {[10, 15, 25, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
            </select>
            <button disabled={page === 0} onClick={() => setPage((x) => x - 1)} className="h-7 rounded-full border border-line px-3 disabled:opacity-30">‹ Prev</button>
            <span className="tnum">{page + 1} / {pages}</span>
            <button disabled={page >= pages - 1} onClick={() => setPage((x) => x + 1)} className="h-7 rounded-full border border-line px-3 disabled:opacity-30">Next ›</button>
          </div>
        </div>
      )}
    </div>
  );
}
