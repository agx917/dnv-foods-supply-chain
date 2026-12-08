/**
 * Validates the data engine against the source workbook.
 *   npm run validate -- path/to/DNV_Instock_Dump.xlsx
 * Prints engine totals, reconciliation (raw-cell sums vs engine sums), quality checks,
 * priority distribution and decision-rule counts. Exits non-zero if any reconciliation fails.
 */
import { readFile } from 'node:fs/promises';
import { loadDataset } from '../src/data/dataset';
import { aggregate } from '../src/data/metrics';
import { evaluateDecisions, DEFAULT_THRESHOLDS } from '../src/data/rules';
import { ruleContext } from '../src/data/dataset';

const path = process.argv[2] ?? 'public/DNV_Instock_Dump.xlsx';
const buf = await readFile(path);
const ds = await loadDataset(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, { name: path, size: buf.byteLength, source: 'bundled' });

console.log('Sheets:', ds.meta.sheetNames, `Sheet1 ${ds.meta.sheet1Rows}×${ds.meta.sheet1Cols}`, `Sheet2 ${ds.meta.sheet2Rows}×${ds.meta.sheet2Cols}`);
console.log('last_updated_at:', ds.meta.lastUpdatedValues);
console.log('Sales dates:', ds.meta.salesDates.join(', '));
const a = aggregate(ds.records);
console.table(a);
console.log('\nReconciliation (raw cells vs engine):');
console.table(ds.reconciliation);
console.log('\nQuality:');
for (const q of ds.quality) console.log(`[${q.severity}] ${q.title}${q.count !== undefined ? ` (${q.count})` : ''}`);
const pri = new Map<string, number>();
ds.records.forEach((r) => pri.set(r.cls.priority, (pri.get(r.cls.priority) ?? 0) + 1));
console.log('\nPriority distribution:', Object.fromEntries(pri));
const ctx = ruleContext(ds.records, DEFAULT_THRESHOLDS);
console.log('Rule context:', ctx);
const dec = evaluateDecisions(ds.records, DEFAULT_THRESHOLDS, ctx);
const byRule = new Map<string, number>();
dec.forEach((d) => byRule.set(d.rule.id, (byRule.get(d.rule.id) ?? 0) + 1));
console.log('Decision items by rule:', Object.fromEntries(byRule));
const s2Atp = ds.exceptions.reduce((s, e) => s + (e.hubAtp ?? 0), 0);
console.log('Sheet2 ATP_Current total (separate, not added):', s2Atp);
const failed = ds.reconciliation.filter((r) => !r.match);
if (failed.length) {
  console.error('RECONCILIATION FAILED', failed);
  process.exit(1);
}
console.log('\nAll reconciliations match.');
