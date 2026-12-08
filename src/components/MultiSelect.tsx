import { useEffect, useMemo, useRef, useState } from 'react';
import { cx } from './ui';

export function MultiSelect({ label, options, value, onChange, mono }: { label: string; options: { value: string; label?: string; count?: number }[]; value: string[]; onChange: (v: string[]) => void; mono?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [open]);
  const shown = useMemo(() => options.filter((o) => (o.label ?? o.value).toLowerCase().includes(q.toLowerCase())), [options, q]);
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={cx(
          'flex h-9 w-full items-center justify-between gap-2 rounded-[10px] border px-3 text-left text-[13px] transition-colors',
          value.length ? 'border-info/40 bg-info-bg text-info' : 'border-line bg-surface text-ink-2 hover:border-ink-4',
        )}
      >
        <span className="truncate">
          <span className={value.length ? 'font-medium' : ''}>{label}</span>
          {value.length > 0 && <span className="ml-1">· {value.length === 1 ? (options.find((o) => o.value === value[0])?.label ?? value[0]) : `${value.length} selected`}</span>}
        </span>
        <span className="text-[10px] opacity-60">▼</span>
      </button>
      {open && (
        <div className="anim-fade absolute left-0 z-40 mt-1 w-72 rounded-xl border border-line bg-surface p-2 shadow-[var(--shadow-pop)]">
          {options.length > 8 && (
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${label.toLowerCase()}`} className="mb-1.5 h-8 w-full rounded-lg border border-line px-2.5 text-[13px] outline-none focus:border-info" />
          )}
          <div className="scroll-thin max-h-64 overflow-auto">
            {shown.map((o) => (
              <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-line-2">
                <input type="checkbox" className="accent-[#0071e3]" checked={value.includes(o.value)} onChange={() => toggle(o.value)} />
                <span className={cx('flex-1 truncate', mono && 'font-mono text-[12px]')}>{o.label ?? o.value}</span>
                {o.count !== undefined && <span className="tnum text-[11px] text-ink-4">{o.count}</span>}
              </label>
            ))}
            {!shown.length && <p className="px-2 py-3 text-[12px] text-ink-3">No options</p>}
          </div>
          {value.length > 0 && (
            <button onClick={() => onChange([])} className="mt-1 w-full rounded-lg px-2 py-1.5 text-left text-[12px] text-info hover:bg-info-bg">
              Clear {label.toLowerCase()}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
