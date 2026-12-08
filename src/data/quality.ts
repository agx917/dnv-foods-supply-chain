import type { ColumnProfile, EnrichedRecord, ExceptionRecord, QualityIssue, Reconciliation, RawRow } from './types';
import type { SheetTable } from './parser';
import { EXPECTED_SHEET1, num } from './parser';
import { detectGrain, EXCESS_GRAINS, sumNullable } from './metrics';
import { fmtNum } from './format';

export function profileColumns(t: SheetTable): ColumnProfile[] {
  return t.headers.map((h, i) => {
    let nonBlank = 0;
    let nums = 0;
    let texts = 0;
    let bools = 0;
    const distinct = new Set<string>();
    let sample = '';
    for (const r of t.rows) {
      const v = r[h];
      if (v === null || v === undefined) continue;
      nonBlank++;
      if (typeof v === 'number') nums++;
      else if (typeof v === 'boolean') bools++;
      else texts++;
      distinct.add(String(v));
      if (!sample) sample = String(v);
    }
    const kinds = [nums, texts, bools].filter((x) => x > 0).length;
    const inferredType: ColumnProfile['inferredType'] =
      nonBlank === 0 ? 'empty' : kinds > 1 ? 'mixed' : nums ? 'number' : bools ? 'boolean' : 'text';
    return { sheet: t.name, name: h, index: i + 1, inferredType, nonBlank, blank: t.rows.length - nonBlank, distinct: distinct.size, sample: sample.slice(0, 80) };
  });
}

/** Columns whose totals are reconciled: raw-cell sum vs engine sum. */
const RECON_FIELDS: [string, (r: EnrichedRecord) => number | null][] = [
  ['QOH', (r) => r.qoh],
  ['ATP_Current', (r) => r.hubAtp],
  ['DS_atp', (r) => r.dsAtp],
  ['overall_ds_atp', (r) => r.overallDsAtp],
  ['Open_PO', (r) => r.openPo],
  ['Total_DS_Count', (r) => r.totalDs],
  ['Instock_DS_Count', (r) => r.instockDs],
  ['OOS_DS_Count', (r) => r.oosDs],
  ['sh_ds_final_iwit_pending', (r) => r.shDsIwitPending],
  ['sh_sh_final_iwit_pending', (r) => r.shShIwitPending],
  ['Total_PO_Raised_7D', (r) => r.totalPoRaised7d],
  ['Total_PO_Raised_45D', (r) => r.totalPoRaised45d],
  ['Total_IRN_45D', (r) => r.totalIrn45d],
  ['PO_Excess', (r) => r.poExcess],
  ['scheduling_qty', (r) => r.schedulingQty],
];

export function reconcile(raw: RawRow[], records: EnrichedRecord[], headers: string[]): Reconciliation[] {
  const out: Reconciliation[] = RECON_FIELDS.filter(([f]) => headers.includes(f)).map(([f, get]) => {
    const sourceSum = sumNullable(raw.map((r) => num(r, f)));
    const engineSum = sumNullable(records.map(get));
    return { field: f, sourceSum, engineSum, match: sourceSum === engineSum };
  });
  const salesCols = headers.filter((h) => /^Sales_\d{4}-\d{2}-\d{2}$/.test(h));
  if (salesCols.length) {
    const sourceSum = sumNullable(raw.flatMap((r) => salesCols.map((c) => num(r, c))));
    const engineSum = sumNullable(records.map((r) => r.m.salesTotal));
    out.push({ field: `Sales_* (${salesCols.length} days)`, sourceSum, engineSum, match: sourceSum === engineSum });
  }
  return out;
}

export function runQualityChecks(args: {
  s1: SheetTable;
  s2: SheetTable | null;
  records: EnrichedRecord[];
  exceptions: ExceptionRecord[];
  profiles: ColumnProfile[];
  missingRequired: string[];
}): QualityIssue[] {
  const { s1, s2, records, exceptions, profiles, missingRequired } = args;
  const issues: QualityIssue[] = [];

  // 1. schema
  const missingExpected = EXPECTED_SHEET1.filter((f) => !s1.headers.includes(f));
  if (missingRequired.length) {
    issues.push({ id: 'missing-required', severity: 'error', title: 'Required Sheet1 columns missing', detail: missingRequired.join(', '), count: missingRequired.length });
  }
  if (missingExpected.length) {
    issues.push({ id: 'missing-expected', severity: 'warning', title: 'Expected Sheet1 columns not found — related metrics shown as unavailable', detail: missingExpected.join(', '), count: missingExpected.length });
  } else {
    issues.push({ id: 'schema', severity: 'ok', title: 'All expected Sheet1 columns present', detail: `${s1.headers.length} columns read from Sheet1.` });
  }

  // 2. key uniqueness
  const seen = new Map<string, number[]>();
  records.forEach((r) => seen.set(r.key, [...(seen.get(r.key) ?? []), r.rowNumber]));
  const dups = [...seen.entries()].filter(([, rows]) => rows.length > 1);
  if (dups.length) {
    issues.push({ id: 'dup-key', severity: 'error', title: 'Duplicate City + FC_Code + FSN keys', detail: 'These rows share a primary key; drill-downs show the first occurrence. Totals include every row as it appears in the workbook.', count: dups.length,
      sample: { columns: ['Key', 'Excel rows'], rows: dups.slice(0, 20).map(([k, rows]) => [k, rows.join(', ')]) } });
  } else {
    issues.push({ id: 'dup-key', severity: 'ok', title: 'City + FC_Code + FSN is unique', detail: `${records.length} Sheet1 rows → ${seen.size} unique keys. Used as the SKU-FC record key.` });
  }
  const fullDup = new Set<string>();
  let fullDupCount = 0;
  for (const r of s1.rows) {
    const sig = JSON.stringify(s1.headers.map((h) => r[h]));
    if (fullDup.has(sig)) fullDupCount++;
    else fullDup.add(sig);
  }
  issues.push(fullDupCount
    ? { id: 'dup-rows', severity: 'warning', title: 'Fully duplicated rows', detail: 'Rows identical across every column.', count: fullDupCount }
    : { id: 'dup-rows', severity: 'ok', title: 'No fully duplicated rows', detail: 'No two Sheet1 rows are identical across all columns.' });

  // 3. overall_ds_atp vs DS_atp
  const dsMismatch = records.filter((r) => r.overallDsAtp !== null && r.dsAtp !== null && r.overallDsAtp !== r.dsAtp);
  if (dsMismatch.length) {
    const diff = sumNullable(dsMismatch.map((r) => (r.overallDsAtp as number) - (r.dsAtp as number)));
    issues.push({ id: 'ds-atp-mismatch', severity: 'warning', title: 'overall_ds_atp differs from DS_atp', count: dsMismatch.length, recordKeys: dsMismatch.map((r) => r.key),
      detail: `In ${dsMismatch.length} records the two fields disagree (net difference ${fmtNum(diff)} units). The dashboard uses DS_atp for dark-store ATP as specified and does NOT reconcile the two. The workbook does not define overall_ds_atp.`,
      sample: { columns: ['City', 'FC_Code', 'FSN', 'overall_ds_atp', 'DS_atp', 'Δ'], rows: dsMismatch.slice(0, 15).map((r) => [r.city, r.fcCode, r.fsn, r.overallDsAtp, r.dsAtp, (r.overallDsAtp as number) - (r.dsAtp as number)]) } });
  }

  // 4. observation identity
  const obsBad = records.filter((r) => r.totalDs !== null && r.instockDs !== null && r.oosDs !== null && r.totalDs !== r.instockDs + r.oosDs);
  issues.push(obsBad.length
    ? { id: 'obs-identity', severity: 'warning', title: 'Total_DS_Count ≠ Instock_DS_Count + OOS_DS_Count', detail: 'Observation counts do not add up for these records.', count: obsBad.length, recordKeys: obsBad.map((r) => r.key) }
    : { id: 'obs-identity', severity: 'ok', title: 'Store observation counts are internally consistent', detail: 'Total_DS_Count = Instock_DS_Count + OOS_DS_Count for every record.' });

  const zeroDen = records.filter((r) => !r.totalDs);
  if (zeroDen.length) issues.push({ id: 'zero-total', severity: 'info', title: 'Records with zero or blank Total_DS_Count', detail: 'Instock % for these records is N/A (zero denominator).', count: zeroDen.length, recordKeys: zeroDen.map((r) => r.key) });

  const pctBad = records.filter((r) => r.instockPercentSrc !== null && r.m.instockPct !== null && Math.abs(r.instockPercentSrc * 100 - r.m.instockPct) > 0.6);
  issues.push(pctBad.length
    ? { id: 'pct-src', severity: 'warning', title: 'Instock_Percent disagrees with Instock_DS_Count ÷ Total_DS_Count', detail: 'The dashboard recalculates instock % from counts; the stored field is kept for reference.', count: pctBad.length, recordKeys: pctBad.map((r) => r.key) }
    : { id: 'pct-src', severity: 'ok', title: 'Instock_Percent matches recalculated counts', detail: 'Stored Instock_Percent (a 0–1 fraction, rounded to 2 dp) agrees with Instock_DS_Count ÷ Total_DS_Count for every record.' });

  // 5. QOH vs ATP
  const qohLt = records.filter((r) => r.qoh !== null && r.hubAtp !== null && r.qoh < r.hubAtp);
  if (qohLt.length) issues.push({ id: 'qoh-lt-atp', severity: 'warning', title: 'Hub ATP exceeds QOH', detail: 'ATP_Current is greater than physical QOH for these records.', count: qohLt.length, recordKeys: qohLt.map((r) => r.key) });

  // 6. negatives
  const negFields: [string, (r: EnrichedRecord) => number | null][] = [['QOH', (r) => r.qoh], ['ATP_Current', (r) => r.hubAtp], ['DS_atp', (r) => r.dsAtp], ['Open_PO', (r) => r.openPo]];
  for (const [f, g] of negFields) {
    const neg = records.filter((r) => (g(r) ?? 0) < 0);
    if (neg.length) issues.push({ id: `neg-${f}`, severity: 'warning', title: `Negative ${f} values`, detail: 'Negative values are kept as-is in totals.', count: neg.length, recordKeys: neg.map((r) => r.key) });
  }

  // 7. DRR_7D validation (decides whether DRR can be interpreted as avg of last 7 sales days)
  if (records.length && records[0].sales.length >= 7) {
    const drrBad = records.filter((r) => {
      if (r.drr7d === null) return false;
      const last7 = sumNullable(r.sales.slice(-7).map((s) => s.value));
      return last7 === null || Math.abs(last7 / 7 - r.drr7d) > 0.01;
    });
    const last7Dates = records[0].sales.slice(-7);
    issues.push(drrBad.length
      ? { id: 'drr', severity: 'info', title: 'DRR_7D is not the simple mean of the last 7 Sales_ columns', detail: `${drrBad.length} records differ; DRR_7D is therefore shown per record only and is not summed.`, count: drrBad.length, recordKeys: drrBad.map((r) => r.key) }
      : { id: 'drr', severity: 'ok', title: 'DRR_7D validated', detail: `For every record DRR_7D = mean of ${last7Dates[0]?.column} … ${last7Dates[6]?.column} (±0.01). Aggregate demand is therefore computed directly from Sales_ columns rather than by summing DRR. Total_rolled_fdrr / Mins_FDRR are forecast rates and are never summed.` });
  }

  // 8. PO raised 7D vs daily columns
  const poCols = records[0]?.poRaised ?? [];
  if (poCols.length) {
    const poBad = records.filter((r) => r.totalPoRaised7d !== null && sumNullable(r.poRaised.map((p) => p.value)) !== r.totalPoRaised7d);
    if (poBad.length) issues.push({ id: 'po7d', severity: 'info', title: 'Total_PO_Raised_7D ≠ sum of daily PO_Raised_ columns', count: poBad.length, recordKeys: poBad.map((r) => r.key),
      detail: `The ${poCols.length} daily PO_Raised_ columns (${poCols[0].date} → ${poCols[poCols.length - 1].date}) do not sum to Total_PO_Raised_7D for ${poBad.length} records — the 7D window likely differs from the daily columns provided. Both are shown separately; neither is adjusted.` });
  }

  // 9. fallback hub relationship
  const children = records.filter((r) => r.fallbackFc && r.fallbackFc !== r.fcCode);
  if (children.length) {
    const byFcFsn = new Map(records.map((r) => [`${r.fcCode}|${r.fsn}`, r]));
    const matched = children.filter((c) => byFcFsn.get(`${c.fallbackFc}|${c.fsn}`)?.hubAtp === c.fallbackAtp).length;
    issues.push({ id: 'fallback', severity: 'info', title: 'fallback_atp references another record — not summed',
      detail: `${children.length} records use a different fallback_fc. For ${matched} of them, fallback_atp equals ATP_Current of the fallback FC's own row for the same FSN, so summing fallback_atp would double-count hub stock. Hub totals use ATP_Current only.`, count: children.length });
  }

  // 9b. repeated (non-additive) excess fields
  const ex: [string, (r: EnrichedRecord) => number | null, keyof typeof EXCESS_GRAINS][] = [['National_excess', (r) => r.nationalExcess, 'national'], ['Zonal_excess', (r) => r.zonalExcess, 'zonal'], ['City_excess', (r) => r.cityExcess, 'city']];
  const grains = ex.map(([f, g, k]) => ({ f, grain: detectGrain(records, g, EXCESS_GRAINS[k]), rowSum: sumNullable(records.map(g)) }));
  const rep = grains.filter((x) => x.grain);
  if (rep.length) issues.push({ id: 'excess-grain', severity: 'info', title: 'Excess fields repeat across records — deduplicated, not summed per row',
    detail: rep.map((x) => `${x.f} is constant per ${x.grain?.name}`).join('; ') + '. Summing these per row would count the same excess several times; totals are taken once per group.' });

  // 9c. sh_sh pending vs fallback movement
  const sameMv = records.length > 0 && records.every((r) => r.shShIwitPending === r.fallbackShIwitMovement);
  if (sameMv) issues.push({ id: 'sh-sh-same', severity: 'info', title: 'sh_sh_final_iwit_pending equals fallback_sh_iwit_movement for every record', detail: 'The two fields carry identical values, so they are shown as one movement quantity and never added together.' });

  // 10. empty / mixed columns
  const empty = profiles.filter((p) => p.sheet === s1.name && p.inferredType === 'empty');
  if (empty.length) issues.push({ id: 'empty-cols', severity: 'info', title: 'Columns entirely blank in Sheet1 — metrics unavailable', detail: empty.map((p) => p.name).join(', '), count: empty.length });
  const mixed = profiles.filter((p) => p.inferredType === 'mixed');
  if (mixed.length) issues.push({ id: 'mixed-cols', severity: 'info', title: 'Columns with mixed numeric/text values', detail: mixed.map((p) => `${p.sheet}.${p.name}`).join(', '), count: mixed.length });

  // 11. text encoding artefacts
  const enc = records.filter((r) => Object.values(r.raw).some((v) => typeof v === 'string' && /â€|Ã/.test(v)));
  if (enc.length) issues.push({ id: 'encoding', severity: 'info', title: 'Text encoding artefacts in source remarks', detail: 'Some remark text contains sequences such as "â€”" (an em-dash saved with the wrong encoding). Text is preserved exactly as stored in the workbook.', count: enc.length, recordKeys: enc.map((r) => r.key) });

  // 12. hierarchy
  const fcCity = new Map<string, Set<string>>();
  const cityZone = new Map<string, Set<string>>();
  records.forEach((r) => {
    fcCity.set(r.fcCode, (fcCity.get(r.fcCode) ?? new Set()).add(r.city));
    cityZone.set(r.city, (cityZone.get(r.city) ?? new Set()).add(r.zone));
  });
  const fcMulti = [...fcCity.entries()].filter(([, s]) => s.size > 1);
  const cityMulti = [...cityZone.entries()].filter(([, s]) => s.size > 1);
  issues.push(fcMulti.length || cityMulti.length
    ? { id: 'hierarchy', severity: 'warning', title: 'Zone → City → FC hierarchy is not strict', detail: [...fcMulti.map(([f, s]) => `${f} in ${[...s].join(', ')}`), ...cityMulti.map(([c, s]) => `${c} in zones ${[...s].join(', ')}`)].join('; ') }
    : { id: 'hierarchy', severity: 'ok', title: 'Zone → City → FC hierarchy is strict', detail: `${cityZone.size} cities each map to one zone; ${fcCity.size} FC codes each map to one city.` });

  // 13. timestamps
  const ts = [...new Set(records.map((r) => r.lastUpdatedAt).filter(Boolean))];
  if (ts.length > 1) issues.push({ id: 'ts', severity: 'warning', title: 'Multiple last_updated_at values', detail: ts.join(', '), count: ts.length });
  if (!ts.length) issues.push({ id: 'ts', severity: 'warning', title: 'last_updated_at is blank', detail: 'Data freshness cannot be determined from the workbook.' });

  // 14. Sheet2
  if (!s2) {
    issues.push({ id: 's2', severity: 'warning', title: 'Sheet2 not found', detail: 'The Waterfall Exceptions page will be empty.' });
  } else {
    const byKey = new Map(records.map((r) => [r.key, r]));
    const unmatched = exceptions.filter((e) => !byKey.has(e.key));
    const fieldDiff = exceptions.filter((e) => {
      const r = byKey.get(e.key);
      return r && (r.hubAtp !== e.hubAtp || r.dsAtp !== e.dsAtp || r.openPo !== e.openPo || r.remarks !== e.remarks || r.waterfallPrimary !== e.waterfallPrimary || r.poRemarks !== e.poRemarks || r.waterfallSub !== e.waterfallSub);
    });
    issues.push(unmatched.length
      ? { id: 's2-match', severity: 'warning', title: 'Sheet2 rows without a Sheet1 match', detail: 'Matched on City + FC_Code + FSN.', count: unmatched.length, sample: { columns: ['City', 'FC_Code', 'FSN'], rows: unmatched.slice(0, 15).map((e) => [e.city, e.fcCode, e.fsn]) } }
      : { id: 's2-match', severity: 'ok', title: 'Every Sheet2 row matches a Sheet1 record', detail: `${exceptions.length} Sheet2 rows matched on City + FC_Code + FSN. Sheet2 is an overlapping subset and is never added to Sheet1 totals.` });
    issues.push(fieldDiff.length
      ? { id: 's2-diff', severity: 'warning', title: 'Sheet2 values differ from the matching Sheet1 record', detail: 'ATP_Current, DS_atp, Open_PO or remarks differ between sheets.', count: fieldDiff.length, recordKeys: fieldDiff.map((e) => e.key) }
      : { id: 's2-diff', severity: 'ok', title: 'Sheet2 values agree with Sheet1', detail: 'ATP_Current, DS_atp, Open_PO, po_remarks, remarks and waterfall fields are identical for every matched row.' });
  }
  const order = { error: 0, warning: 1, info: 2, ok: 3 } as const;
  return issues.sort((a, b) => order[a.severity] - order[b.severity]);
}
