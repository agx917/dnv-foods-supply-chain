import { Fragment, useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { aggregate, aggregateBy, FORMULAS, type GroupRow } from '../data/metrics';
import { fmtNum, fmtPct } from '../data/format';
import { Badge, Card, CardHeader, cx, instockTone, PageHeader, Segmented } from '../components/ui';
import { DataTable } from '../components/DataTable';
import { groupColumns } from '../components/columns';
import { HBars, toneColor } from '../components/charts';

export function CityFcAnalysis() {
  const { filtered: rs, openDrawer, thresholds: t } = useStore();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [table, setTable] = useState<'city' | 'fc'>('city');
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const zones = useMemo(() => aggregateBy(rs, (r) => r.zone).sort((a, b) => a.label.localeCompare(b.label)), [rs]);
  const cities = useMemo(() => aggregateBy(rs, (r) => r.city, (items) => ({ label: items[0].city, sub: items[0].zone })), [rs]);
  const fcs = useMemo(() => aggregateBy(rs, (r) => r.fcCode, (items, k) => ({ label: `${items[0].city} · ${k}`, sub: k })), [rs]);
  const tt = { healthy: t.healthyInstockPct, severe: t.severeInstockPct };

  const Row = ({ g, depth, onClick, expandable, isOpen }: { g: GroupRow; depth: number; onClick: () => void; expandable: boolean; isOpen?: boolean }) => (
    <tr className={cx('border-b border-line-2 hover:bg-[#f7f9fd]', depth === 0 && 'bg-[#fafafc] font-medium')}>
      <td className="py-2 pr-3" style={{ paddingLeft: 12 + depth * 22 }}>
        <div className="flex items-center gap-1.5">
          {expandable ? (
            <button onClick={onClick} className="flex h-5 w-5 items-center justify-center rounded text-ink-3 hover:bg-line-2" aria-label={isOpen ? 'Collapse' : 'Expand'}>
              <span className={cx('text-[10px] transition-transform', isOpen && 'rotate-90')}>▶</span>
            </button>
          ) : <span className="w-5" />}
          <button onClick={onClick} className="text-left text-ink hover:text-info">
            {g.label}
            {g.sub && depth === 2 && <span className="ml-2 font-mono text-[11px] text-ink-3">{g.sub}</span>}
          </button>
        </div>
      </td>
      <td className="tnum px-3 text-right">{g.records}</td>
      <td className="tnum px-3 text-right">{fmtNum(g.qoh)}</td>
      <td className="tnum px-3 text-right">{fmtNum(g.hubAtp)}</td>
      <td className="tnum px-3 text-right">{fmtNum(g.dsAtp)}</td>
      <td className="tnum px-3 text-right">{fmtNum(g.openPo)}</td>
      <td className="tnum px-3 text-right">{fmtNum(g.totalDs)}</td>
      <td className="tnum px-3 text-right">{fmtNum(g.instockDs)}</td>
      <td className="tnum px-3 text-right text-bad">{fmtNum(g.oosDs)}</td>
      <td className="px-3 text-right"><Badge tone={instockTone(g.instockPct, tt.healthy, tt.severe)}>{fmtPct(g.instockPct)}</Badge></td>
      <td className="tnum px-3 text-right">{fmtPct(g.dsShare)}</td>
    </tr>
  );

  const total = aggregate(rs);

  return (
    <>
      <PageHeader title="City & FC Analysis" subtitle="Zone → City → Fulfilment Centre → SKU. FC codes are shown exactly as in the workbook; no FC is assumed to be the same warehouse as another, and no abbreviation is expanded." />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {zones.map((z) => (
          <Card key={z.id} className="!p-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold">{z.label}</span>
              <Badge tone={instockTone(z.instockPct, tt.healthy, tt.severe)}>{fmtPct(z.instockPct)} instock</Badge>
            </div>
            <div className="tnum mt-3 grid grid-cols-3 gap-2 text-[12px] text-ink-3">
              <div><div className="text-[15px] font-semibold text-ink">{z.cities}</div>cities</div>
              <div><div className="text-[15px] font-semibold text-ink">{z.fcs}</div>FCs</div>
              <div><div className="text-[15px] font-semibold text-ink">{fmtPct(z.dsShare, 0)}</div>DS share</div>
            </div>
          </Card>
        ))}
      </div>

      <Card className="mb-6">
        <CardHeader title="Hierarchy" subtitle="Expand a zone or city; click an FC to see every SKU it handles." right={
          <div className="flex gap-2">
            <button className="text-[13px] text-info hover:underline" onClick={() => setOpen(new Set([...zones.map((z) => `z:${z.id}`), ...cities.map((c) => `c:${c.id}`)]))}>Expand all</button>
            <button className="text-[13px] text-info hover:underline" onClick={() => setOpen(new Set())}>Collapse</button>
          </div>
        } />
        <div className="scroll-thin overflow-auto rounded-xl border border-line">
          <table className="w-full min-w-[980px] text-[13px]">
            <thead className="bg-[#fafafc] text-[12px] text-ink-3">
              <tr className="border-b border-line">
                {['Zone / City / FC', 'Records', 'Hub QOH', 'Hub ATP', 'DS ATP', 'Open PO', 'Mapped obs.', 'In stock', 'OOS', 'Instock %', 'DS ATP share'].map((h, i) => (
                  <th key={h} className={cx('px-3 py-2.5 font-medium', i ? 'text-right' : 'text-left')}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {zones.map((z) => {
                const zOpen = open.has(`z:${z.id}`);
                const zCities = aggregateBy(z.items, (r) => r.city).sort((a, b) => (a.instockPct ?? 0) - (b.instockPct ?? 0));
                return (
                  <Fragment key={z.id}>
                    <Row g={z} depth={0} expandable isOpen={zOpen} onClick={() => toggle(`z:${z.id}`)} />
                    {zOpen && zCities.map((c) => {
                      const cOpen = open.has(`c:${c.id}`);
                      const cFcs = aggregateBy(c.items, (r) => r.fcCode, (_i, k) => ({ label: k, sub: undefined }));
                      return (
                        <Fragment key={c.id}>
                          <Row g={c} depth={1} expandable isOpen={cOpen} onClick={() => toggle(`c:${c.id}`)} />
                          {cOpen && cFcs.map((f) => <Row key={f.id} g={{ ...f, label: f.id }} depth={2} expandable={false} onClick={() => openDrawer({ kind: 'fc', fc: f.id })} />)}
                        </Fragment>
                      );
                    })}
                  </Fragment>
                );
              })}
              <tr className="bg-[#fafafc] font-semibold">
                <td className="px-3 py-2.5">Total (selection)</td>
                <td className="tnum px-3 text-right">{total.records}</td>
                <td className="tnum px-3 text-right">{fmtNum(total.qoh)}</td>
                <td className="tnum px-3 text-right">{fmtNum(total.hubAtp)}</td>
                <td className="tnum px-3 text-right">{fmtNum(total.dsAtp)}</td>
                <td className="tnum px-3 text-right">{fmtNum(total.openPo)}</td>
                <td className="tnum px-3 text-right">{fmtNum(total.totalDs)}</td>
                <td className="tnum px-3 text-right">{fmtNum(total.instockDs)}</td>
                <td className="tnum px-3 text-right text-bad">{fmtNum(total.oosDs)}</td>
                <td className="tnum px-3 text-right">{fmtPct(total.instockPct)}</td>
                <td className="tnum px-3 text-right">{fmtPct(total.dsShare)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="City instock %" subtitle="Weighted. Click a city to drill down." />
          <HBars data={[...cities].sort((a, b) => (a.instockPct ?? 0) - (b.instockPct ?? 0)).map((c) => ({ id: c.id, label: c.label, value: c.instockPct, color: toneColor(c.instockPct, tt.healthy, tt.severe), extra: [{ label: 'OOS obs.', value: fmtNum(c.oosDs) }] }))}
            format={(v) => fmtPct(v, 0)} domainMax={100} refLine={{ value: tt.healthy, label: `${tt.healthy}%` }} onSelect={(id) => id && openDrawer({ kind: 'city', city: id })} labelWidth={96} />
        </Card>
        <Card>
          <CardHeader title="FC instock %" subtitle="Weighted. Click an FC to see its SKUs." />
          <HBars data={[...fcs].sort((a, b) => (a.instockPct ?? 0) - (b.instockPct ?? 0)).map((c) => ({ id: c.id, label: c.label, value: c.instockPct, color: toneColor(c.instockPct, tt.healthy, tt.severe), extra: [{ label: 'OOS obs.', value: fmtNum(c.oosDs) }] }))}
            format={(v) => fmtPct(v, 0)} domainMax={100} refLine={{ value: tt.healthy, label: `${tt.healthy}%` }} onSelect={(id) => id && openDrawer({ kind: 'fc', fc: id })} labelWidth={190} rowHeight={22} />
        </Card>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[15px] font-semibold">{table === 'city' ? 'City-wise overview' : 'FC-wise overview'}</h3>
          <Segmented value={table} onChange={setTable} options={[{ value: 'city', label: 'Cities' }, { value: 'fc', label: 'FCs' }]} />
        </div>
        {table === 'city' ? (
          <DataTable rows={cities} rowKey={(g) => g.id} columns={groupColumns('City', (g) => openDrawer({ kind: 'city', city: g.id }), [{ id: 'zone', header: 'Zone', value: (g) => g.sub ?? '' }, { id: 'fcsN', header: 'FCs', align: 'right', value: (g) => g.fcs }], tt)}
            onRowClick={(g) => openDrawer({ kind: 'city', city: g.id })} initialSort={{ id: 'instockPct', dir: 'asc' }} exportName="city_overview" exportNotes={[FORMULAS.instockPct, FORMULAS.dsShare]} />
        ) : (
          <DataTable rows={fcs.map((f) => ({ ...f, label: f.items[0].city }))} rowKey={(g) => g.id} columns={groupColumns('City / FC', (g) => openDrawer({ kind: 'fc', fc: g.id }), [{ id: 'fcCode', header: 'FC_Code (original)', value: (g) => g.id, render: (g) => <span className="font-mono text-[12px]">{g.id}</span> }], tt)}
            onRowClick={(g) => openDrawer({ kind: 'fc', fc: g.id })} initialSort={{ id: 'instockPct', dir: 'asc' }} exportName="fc_overview" exportNotes={[FORMULAS.instockPct, FORMULAS.dsShare]} />
        )}
      </Card>
    </>
  );
}
