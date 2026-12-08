import type { Dataset, EnrichedRecord, ExceptionRecord } from './types';
import { detectSeries, readWorkbook, REQUIRED_SHEET1, REQUIRED_SHEET2, toExceptionRecord, toSkuRecord, WorkbookError, type ParsedWorkbook } from './parser';
import { bucketExtremes, derive, percentile } from './metrics';
import { classify, DEFAULT_THRESHOLDS, type RuleContext, type Thresholds } from './rules';
import { profileColumns, reconcile, runQualityChecks } from './quality';

export const PRIMARY_SHEET = 'Sheet1';
export const EXCEPTION_SHEET = 'Sheet2';

export function ruleContext(rs: EnrichedRecord[], t: Thresholds): RuleContext {
  const atp = bucketExtremes(rs, (r) => r.atpDohBucket);
  const store = bucketExtremes(rs, (r) => r.storeAtpDohBucket);
  const drr = rs.map((r) => r.drr7d).filter((v): v is number => v !== null && v > 0);
  return { lowAtpBucket: atp.low, highAtpBucket: atp.high, lowStoreBucket: store.low, highDemandDrr: percentile(drr, t.highDemandPercentile) };
}

export function reclassify(rs: EnrichedRecord[], t: Thresholds): EnrichedRecord[] {
  const ctx = ruleContext(rs, t);
  return rs.map((r) => ({ ...r, cls: classify(r, r.m, t, ctx) }));
}

export function buildDataset(parsed: ParsedWorkbook, file: { name: string; size: number; source: 'bundled' | 'upload' }): Dataset {
  const s1 = parsed.sheets.get(PRIMARY_SHEET) ?? (parsed.sheetNames[0] ? parsed.sheets.get(parsed.sheetNames[0]) : undefined);
  if (!s1) throw new WorkbookError('The workbook has no worksheets.');
  const missingRequired = REQUIRED_SHEET1.filter((f) => !s1.headers.includes(f));
  if (missingRequired.length) {
    throw new WorkbookError(`"${s1.name}" is missing required columns: ${missingRequired.join(', ')}. Upload a workbook in the same format as DNV Instock Dump.`);
  }
  const s2Candidate = parsed.sheets.get(EXCEPTION_SHEET) ?? null;
  const s2 = s2Candidate && REQUIRED_SHEET2.every((f) => s2Candidate.headers.includes(f)) ? s2Candidate : null;

  const series = detectSeries(s1.headers);
  const base: EnrichedRecord[] = s1.rows.map((row, i) => {
    const rec = toSkuRecord(row, s1.rowNumbers[i], series);
    return { ...rec, m: derive(rec), cls: { priority: 'Healthy', reasons: [] } };
  });
  const records = reclassify(base, DEFAULT_THRESHOLDS);
  const byKey = new Map<string, EnrichedRecord>();
  for (const r of records) if (!byKey.has(r.key)) byKey.set(r.key, r);

  const exceptions: ExceptionRecord[] = s2 ? s2.rows.map((row, i) => toExceptionRecord(row, s2.rowNumbers[i])) : [];
  const profiles = [...profileColumns(s1), ...(s2 ? profileColumns(s2) : [])];
  const quality = runQualityChecks({ s1, s2, records, exceptions, profiles, missingRequired: [] });
  const reconciliation = reconcile(s1.rows, records, s1.headers);

  return {
    meta: {
      fileName: file.name,
      fileSize: file.size,
      loadedAt: new Date(),
      source: file.source,
      sheetNames: parsed.sheetNames,
      sheet1Rows: s1.rows.length,
      sheet1Cols: s1.headers.length,
      sheet2Rows: s2?.rows.length ?? 0,
      sheet2Cols: s2?.headers.length ?? 0,
      lastUpdatedValues: [...new Set(records.map((r) => r.lastUpdatedAt).filter(Boolean))],
      salesDates: series.sales.map((c) => c.date),
      schedDates: series.sched.map((c) => c.date),
      poDates: series.poRaised.map((c) => c.date),
      irnDates: series.irn.map((c) => c.date),
      iwitDates: series.shDsIwit.map((c) => c.date),
    },
    records,
    byKey,
    exceptions,
    profiles,
    quality,
    reconciliation,
    sheet1Headers: s1.headers,
    sheet2Headers: s2?.headers ?? [],
  };
}

export async function loadDataset(buffer: ArrayBuffer, file: { name: string; size: number; source: 'bundled' | 'upload' }): Promise<Dataset> {
  const parsed = await readWorkbook(buffer);
  return buildDataset(parsed, file);
}
