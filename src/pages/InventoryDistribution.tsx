import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { aggregate, aggregateBy, FORMULAS, type GroupRow } from '../data/metrics';
import { fmtNum, fmtPct } from '../data/format';
import { Card, CardHeader, PageHeader, Segmented } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';
import { groupColumns, pick, useRecordColumns } from '../components/columns';
import { HBars, C } from '../components/charts';
import { SplitBar } from '../components/Drawer';

type Level = 'fc' | 'city' | 'sku' | 'record';

export function InventoryDistribution() {
  const { filtered: rs, openDrawer, thresholds: t } = useStore();
  const [level, setLevel] = useState<Level>('fc');
  const a = useMemo(() => aggregate(rs), [rs]);
  const recCols = useRecordColumns();

  const groups = useMemo<GroupRow[]>(() => {
    if (level === 'fc') return aggregateBy(rs, (r) => r.fcCode, (items, k) => ({ label: items[0].city, sub: k }));
    if (level === 'city') return aggregateBy(rs, (r) => r.city, (items) => ({ label: items[0].city, sub: items[0].zone }));
    return aggregateBy(rs, (r) => r.fsn, (items, k) => ({ label: items[0].title, sub: k }));
  }, [rs, level]);

  const onLabel = (g: GroupRow) => {
    if (level === 'fc') openDrawer({ kind: 'fc', fc: g.id });
    else if (level === 'city') openDrawer({ kind: 'city', city: g.id });
    else openDrawer({ kind: 'sku', fsn: g.id });
  };
  const extra: Column<GroupRow>[] = level === 'fc' ? [{ id: 'fcCode', header: 'FC_Code (reference)', value: (g) => g.id, render: (g) => <span className="font-mono text-[12px] text-ink-2">{g.id}</span>, hidden: true }] : [];
  const cols: Column<GroupRow>[] = [
    ...groupColumns(level === 'fc' ? 'FC / City' : level === 'city' ? 'City' : 'SKU', onLabel, extra, { healthy: t.healthyInstockPct, severe: t.severeInstockPct }),
    { id: 'hubShare', header: 'Hub ATP share', align: 'right', hidden: true, tip: FORMULAS.hubShare, value: (g) => g.hubShare, render: (g) => fmtPct(g.hubShare) },
    { id: 'combined', header: 'Combined ATP', align: 'right', hidden: true, tip: FORMULAS.combined, value: (g) => g.combinedAtp, render: (g) => fmtNum(g.combinedAtp) },
    { id: 'oosPct', header: 'OOS %', align: 'right', hidden: true, tip: FORMULAS.oosPct, value: (g) => g.oosPct, render: (g) => fmtPct(g.oosPct) },
  ];
  // show the share column as clickable explanation
  const shareIdx = cols.findIndex((c) => c.id === 'dsShare');
  cols[shareIdx] = {
    ...cols[shareIdx],
    render: (g) => (
      <button onClick={(e) => { e.stopPropagation(); openDrawer({ kind: 'list', title: `Dark Store Share — ${g.label}`, keys: g.items.map((r) => r.key), metric: 'dsShare' }); }} className="inline-flex items-center gap-2 text-info hover:underline">
        <span className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-line-2 sm:block"><span className="block h-full rounded-full" style={{ width: `${g.dsShare ?? 0}%`, background: C.s2 }} /></span>
        <span className="tnum">{fmtPct(g.dsShare)}</span>
      </button>
    ),
  };
  cols.find((c) => c.id === 'gap')!.hidden = false;

  const shareChart = useMemo(() => [...groups].filter((g) => g.dsShare !== null).sort((x, y) => (x.dsShare ?? 0) - (y.dsShare ?? 0)).slice(0, 14), [groups]);
  const gapChart = useMemo(() => [...groups].filter((g) => (g.gap ?? 0) > 0).sort((x, y) => (y.gap ?? 0) - (x.gap ?? 0)).slice(0, 14), [groups]);

  const metricCards: { k: string; label: string; v: string; f: string }[] = [
    { k: 'A', label: 'Hub-to-dark-store ATP gap', v: fmtNum(a.gap), f: FORMULAS.gap },
    { k: 'B', label: 'Combined available inventory', v: fmtNum(a.combinedAtp), f: FORMULAS.combined },
    { k: 'C', label: 'Dark Store Share of Combined ATP', v: fmtPct(a.dsShare), f: FORMULAS.dsShare },
    { k: 'D', label: 'Store instock %', v: fmtPct(a.instockPct), f: FORMULAS.instockPct },
    { k: 'E', label: 'Store OOS %', v: fmtPct(a.oosPct), f: FORMULAS.oosPct },
    { k: 'F', label: 'Hub ATP share', v: fmtPct(a.hubShare), f: FORMULAS.hubShare },
  ];

  const levelLabel = level === 'fc' ? 'FC' : level === 'city' ? 'city' : 'SKU';

  return (
    <>
      <PageHeader
        title="Downstream Availability & Inventory Distribution"
        subtitle="Where available inventory sits — sourcing hub (ATP_Current) versus dark stores (DS_atp) — and whether stores are in stock. Ratios are weighted at the selected level."
      />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {metricCards.map((m) => (
          <Card key={m.k} className="!p-4">
            <div className="flex items-center gap-2 text-[12px] font-medium text-ink-3"><span className="flex h-5 w-5 items-center justify-center rounded-md bg-line-2 text-[11px] font-semibold text-ink-2">{m.k}</span>{m.label}</div>
            <div className="tnum mt-2 text-[24px] font-semibold tracking-[-0.03em]">{m.v}</div>
            <p className="mt-1.5 font-mono text-[10.5px] leading-snug text-ink-3">{m.f}</p>
          </Card>
        ))}
      </div>

      <Card className="mb-6">
        <CardHeader title="Upstream vs downstream available inventory" subtitle={`Selection total: hub ATP ${fmtNum(a.hubAtp)} · DS ATP ${fmtNum(a.dsAtp)}. A positive gap means more ATP upstream than downstream — it is not an automatically transferable quantity.`} />
        <SplitBar hub={a.hubAtp} ds={a.dsAtp} />
      </Card>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={`Lowest Dark Store Share by ${levelLabel}`} subtitle="Share of combined ATP already at dark stores. Click to drill down." />
          <HBars data={shareChart.map((g) => ({ id: g.id, label: level === 'fc' ? `${g.label} · ${g.id}` : g.label, value: g.dsShare, extra: [{ label: 'Hub ATP', value: fmtNum(g.hubAtp) }, { label: 'DS ATP', value: fmtNum(g.dsAtp) }, { label: 'Instock %', value: fmtPct(g.instockPct) }] }))}
            format={(v) => fmtPct(v, 0)} domainMax={100} color={C.s2} onSelect={(id) => { const g = groups.find((x) => x.id === id); if (g) onLabel(g); }} labelWidth={150} />
        </Card>
        <Card>
          <CardHeader title={`Largest positive hub-to-DS ATP gap by ${levelLabel}`} subtitle="Σ ATP_Current − Σ DS_atp, where positive." />
          {gapChart.length ? (
            <HBars data={gapChart.map((g) => ({ id: g.id, label: level === 'fc' ? `${g.label} · ${g.id}` : g.label, value: g.gap, extra: [{ label: 'Hub ATP', value: fmtNum(g.hubAtp) }, { label: 'DS ATP', value: fmtNum(g.dsAtp) }, { label: 'OOS obs.', value: fmtNum(g.oosDs) }] }))}
              color={C.s1} onSelect={(id) => { const g = groups.find((x) => x.id === id); if (g) onLabel(g); }} labelWidth={150} />
          ) : <p className="text-[13px] text-ink-3">No {levelLabel} in the selection has more hub ATP than DS ATP.</p>}
        </Card>
      </div>

      <Card className="mb-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{level === 'record' ? 'SKU × City × FC detail' : `${levelLabel === 'FC' ? 'DC' : levelLabel[0].toUpperCase() + levelLabel.slice(1)}-wise comparison matrix`}</h3>
            <p className="mt-0.5 text-[13px] text-ink-3">Click a name to drill down; click DS ATP share to see the calculation.</p>
          </div>
          <Segmented value={level} onChange={setLevel} options={[{ value: 'fc', label: 'By FC' }, { value: 'city', label: 'By City' }, { value: 'sku', label: 'By SKU' }, { value: 'record', label: 'All records' }]} />
        </div>
        {level === 'record' ? (
          <DataTable
            rows={rs}
            rowKey={(r) => r.key}
            onRowClick={(r) => openDrawer({ kind: 'record', key: r.key })}
            columns={pick(recCols, ['title', 'fsn', 'city', 'fc', 'qoh', 'hubAtp', 'dsAtp', 'openPo', 'totalDs', 'instockDs', 'oosDs', 'instockPct', 'gap', 'combined', 'dsShare', 'hubShare', 'oosPct'], ['combined', 'hubShare', 'oosPct'])}
            initialSort={{ id: 'gap', dir: 'desc' }}
            exportName="inventory_distribution_records"
            exportNotes={[FORMULAS.gap, FORMULAS.combined, FORMULAS.dsShare, FORMULAS.hubShare, FORMULAS.instockPct, FORMULAS.oosPct]}
          />
        ) : (
          <DataTable
            rows={groups}
            rowKey={(g) => g.id}
            columns={cols}
            onRowClick={onLabel}
            initialSort={{ id: 'dsShare', dir: 'asc' }}
            exportName={`inventory_distribution_by_${level}`}
            exportNotes={['Ratios are weighted (ratio of sums) at this aggregation level.', FORMULAS.dsShare, FORMULAS.instockPct]}
          />
        )}
      </Card>
    </>
  );
}

