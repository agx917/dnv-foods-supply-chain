import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { DECISION_RULES, evaluateDecisions, type DecisionItem, type DecisionPriority } from '../data/rules';
import { Badge, Card, CardHeader, cx, LinkText, PageHeader, Pill } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';

const pTone = (p: DecisionPriority) => (p === 'Critical' ? 'bad' : p === 'High' ? 'warn' : 'info') as 'bad' | 'warn' | 'info';

export function DecisionMatrix() {
  const { filtered: rs, thresholds, ctx, openDrawer } = useStore();
  const [rule, setRule] = useState<string | null>(null);
  const [pri, setPri] = useState<DecisionPriority | null>(null);
  const items = useMemo(() => (ctx ? evaluateDecisions(rs, thresholds, ctx) : []), [rs, thresholds, ctx]);
  const rows = items.filter((i) => (!rule || i.rule.id === rule) && (!pri || i.priority === pri));

  const cols: Column<DecisionItem>[] = [
    { id: 'priority', header: 'Priority', value: (i) => ({ Critical: 0, High: 1, Medium: 2 })[i.priority], render: (i) => <Badge tone={pTone(i.priority)}>{i.priority}</Badge> },
    { id: 'situation', header: 'Situation', minW: '180px', value: (i) => i.rule.situation, render: (i) => <span className="font-medium">{i.rule.situation}</span> },
    { id: 'sku', header: 'SKU', minW: '200px', value: (i) => i.record.title, render: (i) => <LinkText onClick={() => openDrawer({ kind: 'sku', fsn: i.record.fsn })}>{i.record.title}</LinkText> },
    { id: 'city', header: 'City', value: (i) => i.record.city, render: (i) => <LinkText onClick={() => openDrawer({ kind: 'city', city: i.record.city })}>{i.record.city}</LinkText> },
    { id: 'fc', header: 'FC', value: (i) => i.record.fcCode, render: (i) => <LinkText onClick={() => openDrawer({ kind: 'fc', fc: i.record.fcCode })} className="font-mono text-[12px]">{i.record.fcCode}</LinkText> },
    { id: 'evidence', header: 'Evidence', minW: '260px', value: (i) => i.evidence, render: (i) => <span className="text-[12px] text-ink-2">{i.evidence}</span> },
    { id: 'impact', header: 'Business impact', minW: '220px', value: (i) => i.impact, render: (i) => <span className="text-[12px] text-ink-2">{i.impact}</span> },
    { id: 'action', header: 'Recommended review', value: (i) => i.rule.action, render: (i) => <span className="whitespace-nowrap text-[12px] font-medium text-info">{i.rule.action}</span> },
    { id: 'fields', header: 'Supporting fields', value: (i) => i.rule.fields.join(', '), render: (i) => <span className="font-mono text-[11px] text-ink-3">{i.rule.fields.join(', ')}</span> },
    { id: 'fsn', header: 'FSN', hidden: true, value: (i) => i.record.fsn },
  ];

  return (
    <>
      <PageHeader title="Management Decision Matrix" subtitle="Each situation is a transparent rule over workbook fields. A record can appear under several situations. Impact is stated in units and observations only — the workbook has no prices, so no revenue, uplift or liquidation value is claimed." />

      <Card className="mb-6" pad={false}>
        <div className="scroll-thin overflow-auto">
          <table className="w-full min-w-[900px] text-[13px]">
            <thead className="bg-[#fafafc] text-[12px] text-ink-3">
              <tr className="border-b border-line">
                <th className="px-4 py-3 text-left font-medium">Situation</th>
                <th className="px-4 py-3 text-left font-medium">Data evidence &amp; exact rule</th>
                <th className="px-4 py-3 text-left font-medium">Suggested management review</th>
                <th className="px-4 py-3 text-right font-medium">Critical</th>
                <th className="px-4 py-3 text-right font-medium">High</th>
                <th className="px-4 py-3 text-right font-medium">Medium</th>
                <th className="px-4 py-3 text-right font-medium">Records</th>
              </tr>
            </thead>
            <tbody>
              {DECISION_RULES.map((d) => {
                const its = items.filter((i) => i.rule.id === d.id);
                const c = (p: DecisionPriority) => its.filter((i) => i.priority === p).length;
                return (
                  <tr key={d.id} onClick={() => { setRule(rule === d.id ? null : d.id); setPri(null); setTimeout(() => document.getElementById('dm-table')?.scrollIntoView({ behavior: 'smooth' }), 50); }}
                    className={cx('cursor-pointer border-b border-line-2 hover:bg-[#f7f9fd]', rule === d.id && 'bg-info-bg/60')}>
                    <td className="px-4 py-3 font-semibold">{d.situation}</td>
                    <td className="px-4 py-3"><div className="text-ink-2">{d.evidence}</div><div className="mt-0.5 font-mono text-[11px] text-ink-3">{ctx ? d.logic(thresholds, ctx) : ''}</div></td>
                    <td className="px-4 py-3 font-medium text-info">{d.action}</td>
                    {(['Critical', 'High', 'Medium'] as DecisionPriority[]).map((p) => (
                      <td key={p} className="px-4 py-3 text-right">
                        {c(p) ? <button onClick={(e) => { e.stopPropagation(); setRule(d.id); setPri(p); setTimeout(() => document.getElementById('dm-table')?.scrollIntoView({ behavior: 'smooth' }), 50); }}><Badge tone={pTone(p)}>{c(p)}</Badge></button> : <span className="text-ink-4">·</span>}
                      </td>
                    ))}
                    <td className="tnum px-4 py-3 text-right font-semibold">{its.length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mb-6">
        <CardHeader title="How priority is assigned" />
        <ul className="grid gap-x-8 gap-y-1.5 text-[12.5px] text-ink-2 md:grid-cols-2">
          <li><strong>High hub ATP + low DS ATP</strong> — High if OOS_DS_Count &gt; 0, else Medium.</li>
          <li><strong>High OOS + sufficient hub stock</strong> — Critical if instock &lt; {thresholds.severeInstockPct}%, else High.</li>
          <li><strong>High hub stock + high DOH</strong> — High if remarks mention “excess”, else Medium.</li>
          <li><strong>Low hub ATP + low DS ATP</strong> — Critical if instock &lt; {thresholds.severeInstockPct}%, else High.</li>
          <li><strong>High open PO + existing stock</strong> — High if PO_Excess &gt; 0, else Medium.</li>
          <li><strong>High demand + low DS availability</strong> — Critical if instock &lt; {thresholds.severeInstockPct}%, else High.</li>
          <li><strong>Pending SH-to-DS movement</strong> — High if SH→DS pending &gt; 0 and OOS_DS_Count &gt; 0, else Medium.</li>
          <li className="text-ink-3">Thresholds are analyst-defined and editable on the Redistribution page.</li>
        </ul>
      </Card>

      <Card>
        <div id="dm-table" className="scroll-mt-28" />
        <DataTable
          title="Actionable decision items"
          subtitle={`${rows.length} items across ${new Set(rows.map((r) => r.record.key)).size} SKU-FC records`}
          toolbar={<div className="flex gap-1.5">{rule && <Pill onRemove={() => setRule(null)}>{DECISION_RULES.find((d) => d.id === rule)?.situation}</Pill>}{pri && <Pill onRemove={() => setPri(null)}>{pri}</Pill>}</div>}
          rows={rows}
          rowKey={(i) => `${i.rule.id}|${i.record.key}`}
          columns={cols}
          onRowClick={(i) => openDrawer({ kind: 'record', key: i.record.key })}
          initialSort={{ id: 'priority', dir: 'asc' }}
          exportName="management_decision_matrix"
          exportNotes={DECISION_RULES.map((d) => `${d.situation}: ${ctx ? d.logic(thresholds, ctx) : ''} → ${d.action}`)}
        />
      </Card>
    </>
  );
}
