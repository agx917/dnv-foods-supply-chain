import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Priority, Severity } from '../data/types';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function Card({ children, className, pad = true }: { children: ReactNode; className?: string; pad?: boolean }) {
  return <div className={cx('rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]', pad && 'p-5', className)}>{children}</div>;
}

export function CardHeader({ title, subtitle, right }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[13px] leading-snug text-ink-3">{subtitle}</p>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[32px]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[15px] leading-relaxed text-ink-3">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'neutral';

const toneClasses: Record<Tone, string> = {
  good: 'bg-good-bg text-good',
  warn: 'bg-warn-bg text-warn',
  bad: 'bg-bad-bg text-bad',
  info: 'bg-info-bg text-info',
  neutral: 'bg-line-2 text-ink-2',
};

const toneDot: Record<Tone, string> = {
  good: 'bg-good-fill',
  warn: 'bg-warn-fill',
  bad: 'bg-bad-fill',
  info: 'bg-info-fill',
  neutral: 'bg-ink-4',
};

export function Badge({ tone = 'neutral', children, dot = true, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium', toneClasses[tone], className)}>
      {dot && <span className={cx('h-1.5 w-1.5 rounded-full', toneDot[tone])} aria-hidden />}
      {children}
    </span>
  );
}

export function priorityTone(p: Priority): Tone {
  switch (p) {
    case 'Critical': return 'bad';
    case 'High': return 'warn';
    case 'Medium': return 'info';
    case 'Healthy': return 'good';
    case 'Replenishment required': return 'bad';
    case 'Review required': return 'neutral';
  }
}

export function PriorityBadge({ p }: { p: Priority }) {
  return <Badge tone={priorityTone(p)}>{p}</Badge>;
}

export function instockTone(pct: number | null, healthy = 80, severe = 40): Tone {
  if (pct === null) return 'neutral';
  if (pct >= healthy) return 'good';
  if (pct >= severe) return 'warn';
  return 'bad';
}

export function severityTone(s: Severity): Tone {
  return s === 'error' ? 'bad' : s === 'warning' ? 'warn' : s === 'info' ? 'info' : 'good';
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex rounded-[10px] bg-line-2 p-0.5" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'rounded-[8px] font-medium transition-all',
            size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1.5 text-[13px]',
            value === o.value ? 'bg-surface text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-ink-3 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Button({ children, onClick, variant = 'secondary', className, title, disabled, type = 'button' }: { children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost'; className?: string; title?: string; disabled?: boolean; type?: 'button' | 'submit' }) {
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-40',
        variant === 'primary' && 'bg-[#0071e3] text-white hover:bg-[#0077ed]',
        variant === 'secondary' && 'border border-line bg-surface text-ink hover:bg-line-2',
        variant === 'ghost' && 'text-info hover:bg-info-bg',
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Small (i) explanation popover. */
export function InfoTip({ children, label = 'How is this calculated?' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-ink-4 text-[10px] font-semibold leading-none text-ink-3 hover:border-ink-2 hover:text-ink"
      >
        i
      </button>
      {open && (
        <span onClick={(e) => e.stopPropagation()} className="anim-fade absolute left-1/2 top-6 z-40 w-72 -translate-x-1/2 rounded-xl border border-line bg-surface p-3 text-left text-[12px] font-normal leading-relaxed text-ink-2 shadow-[var(--shadow-pop)]">
          {children}
        </span>
      )}
    </span>
  );
}

export function Empty({ title = 'No records match the current filters', hint }: { title?: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 py-10 text-center">
      <p className="text-[14px] font-medium text-ink-2">{title}</p>
      {hint && <p className="mt-1 max-w-md text-[13px] text-ink-3">{hint}</p>}
    </div>
  );
}

export function Unavailable({ field, note }: { field: string; note?: string }) {
  return (
    <div className="rounded-xl bg-line-2 px-4 py-3 text-[13px] text-ink-3">
      <span className="font-medium text-ink-2">Not available in workbook:</span> <code className="font-mono text-[12px]">{field}</code>
      {note ? ` — ${note}` : ' is blank for every record, so this metric cannot be shown.'}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] font-medium text-ink-3">{label}</div>
      <div className={cx('tnum mt-0.5 text-[20px] font-semibold tracking-[-0.02em]', tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : tone === 'good' ? 'text-good' : 'text-ink')}>{value}</div>
      {sub && <div className="mt-0.5 text-[12px] text-ink-3">{sub}</div>}
    </div>
  );
}

/** Horizontal proportion bar for a single ratio (e.g. instock %). */
export function Meter({ value, tone = 'info', className }: { value: number | null; tone?: Tone; className?: string }) {
  const w = value === null ? 0 : Math.max(0, Math.min(100, value));
  const fill = tone === 'good' ? 'bg-good-fill' : tone === 'warn' ? 'bg-warn-fill' : tone === 'bad' ? 'bg-bad-fill' : tone === 'neutral' ? 'bg-ink-4' : 'bg-info-fill';
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-line-2', className)}>
      <div className={cx('h-full rounded-full transition-all', fill)} style={{ width: `${w}%` }} />
    </div>
  );
}

export function Pill({ children, onRemove }: { children: ReactNode; onRemove?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-info-bg py-0.5 pl-2.5 pr-1 text-[12px] font-medium text-info">
      {children}
      {onRemove && (
        <button onClick={onRemove} aria-label="Remove filter" className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full hover:bg-info hover:text-white">
          ×
        </button>
      )}
    </span>
  );
}

export function LinkText({ children, onClick, className }: { children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={cx('text-left text-info decoration-info/40 underline-offset-2 hover:underline', className)}
    >
      {children}
    </button>
  );
}

export function Formula({ children }: { children: ReactNode }) {
  return <code className="block rounded-lg bg-line-2 px-3 py-2 font-mono text-[12px] leading-relaxed text-ink-2">{children}</code>;
}
