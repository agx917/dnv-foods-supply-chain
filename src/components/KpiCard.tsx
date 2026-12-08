import type { ReactNode } from 'react';
import { cx, InfoTip, type Tone } from './ui';

export function KpiCard({ label, value, explanation, comparison, tone, onClick, formula, unit }: {
  label: string;
  value: string;
  explanation: string;
  comparison?: ReactNode;
  tone?: Tone;
  onClick?: () => void;
  formula?: string;
  unit?: string;
}) {
  const valueColor = tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : tone === 'good' ? 'text-good' : 'text-ink';
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => { if (onClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(); } }}
      className={cx(
        'group relative flex flex-col rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)] transition-all',
        onClick && 'cursor-pointer hover:-translate-y-px hover:border-[#d2d2d7] hover:shadow-[0_2px_4px_rgba(0,0,0,0.04),0_10px_28px_rgba(0,0,0,0.07)] focus:outline-none focus-visible:ring-4 focus-visible:ring-info/20',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12px] font-medium leading-snug text-ink-3">{label}</span>
        {formula && <InfoTip><span className="font-mono">{formula}</span></InfoTip>}
      </div>
      <div className={cx('tnum mt-1.5 text-[26px] font-semibold leading-none tracking-[-0.03em]', valueColor)}>
        {value}
        {unit && <span className="ml-1 text-[13px] font-medium tracking-normal text-ink-3">{unit}</span>}
      </div>
      {comparison && <div className="mt-2 text-[12px] font-medium text-ink-2">{comparison}</div>}
      <p className="mt-1.5 text-[12px] leading-snug text-ink-3">{explanation}</p>
      {onClick && <span className="absolute bottom-3 right-3.5 text-[12px] text-info opacity-0 transition-opacity group-hover:opacity-100">Explore ›</span>}
    </div>
  );
}
