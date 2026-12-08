import ExcelJS from 'exceljs';
import type { CellValue, DatedValue, ExceptionRecord, RawRow, SkuRecord } from './types';

export interface SheetTable {
  name: string;
  headers: string[];
  rows: RawRow[]; // one object per data row, keyed by the original header text
  rowNumbers: number[]; // Excel row numbers (1-based)
}

export interface ParsedWorkbook {
  sheetNames: string[];
  sheets: Map<string, SheetTable>;
}

export class WorkbookError extends Error {}

/** Normalise any ExcelJS cell value into a plain JSON-safe primitive. Blank → null. */
export function normaliseCell(v: unknown): CellValue {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.trim() === '' ? null : v;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.toISOString();
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('result' in o) return normaliseCell(o.result); // formula cell → cached result
    if (Array.isArray(o.richText)) return normaliseCell((o.richText as { text: string }[]).map((r) => r.text).join(''));
    if ('text' in o) return normaliseCell(o.text);
    if ('error' in o) return null;
  }
  return String(v);
}

/** Read every worksheet into header-keyed rows. Only this function depends on ExcelJS. */
export async function readWorkbook(buffer: ArrayBuffer): Promise<ParsedWorkbook> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch (e) {
    throw new WorkbookError(`The file could not be read as an .xlsx workbook (${(e as Error).message}).`);
  }
  const sheets = new Map<string, SheetTable>();
  const sheetNames: string[] = [];
  wb.eachSheet((ws) => {
    sheetNames.push(ws.name);
    const headerRow = ws.getRow(1);
    const headers: string[] = [];
    const colIdx: number[] = [];
    const colCount = Math.max(ws.actualColumnCount, headerRow.cellCount);
    for (let c = 1; c <= colCount; c++) {
      const h = normaliseCell(headerRow.getCell(c).value);
      if (h === null) continue;
      headers.push(String(h));
      colIdx.push(c);
    }
    const rows: RawRow[] = [];
    const rowNumbers: number[] = [];
    ws.eachRow({ includeEmpty: false }, (row, rn) => {
      if (rn === 1) return;
      const obj: RawRow = {};
      let any = false;
      headers.forEach((h, i) => {
        const val = normaliseCell(row.getCell(colIdx[i]).value);
        obj[h] = val;
        if (val !== null) any = true;
      });
      if (any) {
        rows.push(obj);
        rowNumbers.push(rn);
      }
    });
    sheets.set(ws.name, { name: ws.name, headers, rows, rowNumbers });
  });
  return { sheetNames, sheets };
}

// ---------------------------------------------------------------------------
// typed field accessors
// ---------------------------------------------------------------------------

export function num(row: RawRow, field: string): number | null {
  const v = row[field];
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function str(row: RawRow, field: string): string {
  const v = row[field];
  return v === null || v === undefined ? '' : String(v);
}

const DATE_RE = /^(\d{4}-\d{2}-\d{2})$/;

/** Find dated columns `<prefix><yyyy-mm-dd>`, sorted by date. */
export function datedColumns(headers: string[], prefix: string): { column: string; date: string }[] {
  return headers
    .filter((h) => h.startsWith(prefix) && DATE_RE.test(h.slice(prefix.length)))
    .map((h) => ({ column: h, date: h.slice(prefix.length) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function series(row: RawRow, cols: { column: string; date: string }[]): DatedValue[] {
  return cols.map((c) => ({ date: c.date, column: c.column, value: num(row, c.column) }));
}

/** Fields without which the core inventory views cannot be computed. */
export const REQUIRED_SHEET1 = [
  'Zone', 'City', 'FC_Code', 'FSN', 'Title', 'QOH', 'ATP_Current', 'DS_atp', 'Open_PO',
  'Total_DS_Count', 'Instock_DS_Count', 'OOS_DS_Count',
];

/** Fields the dashboard reads; if absent the related metric is shown as unavailable. */
export const EXPECTED_SHEET1 = [
  ...REQUIRED_SHEET1,
  'fallback_fc', 'brand', 'Vendor_Name', 'BU', 'analytic_vertical', 'overall_ds_atp', 'fallback_atp',
  'fallback_open_po', 'DRR_7D', 'Total_rolled_fdrr', 'Mins_FDRR', 'QOH_DOH_Bucket', 'ATP_DOH_Bucket',
  'ATP_Sched_DOH_Bucket', 'ATP_PO_DOH_Bucket', 'Store_ATP_Doh_Bucket', 'Instock_Percent', 'Instock_DS_Bucket',
  'Sched_Deficit', 'Sched_Doh_Deficit', 'scheduling_qty', 'scheduling_priority', 'Total_PO_Raised_7D',
  'Total_IRN_7D', 'Total_IRN_45D', 'Total_PO_Raised_45D', 'PO_Excess', 'Sched_Excess', 'Sched_Shortfall',
  'fallback_sh_iwit_movement', 'sh_ds_final_iwit_pending', 'sh_sh_final_iwit_pending', 'City_excess',
  'Zonal_excess', 'National_excess', 'SH_DS_IWIT_7D_Avg', 'SH_SH_IWIT_7D_Avg', 'po_error', 'po_remarks',
  'remarks', 'Sched_Remark', 'Comments', 'Waterfall_Loss_Primary', 'Waterfall_Sub_Remark', 'last_updated_at',
  'last_received_po_qty', 'last_ordered_po_qty', 'last_received_irn_po_qty', 'Not_supplied_PO_post_Rx',
  'Last Inwarding date', 'Receiving_Bucket', 'DS_Norm', 'Total_deficit',
];

export const REQUIRED_SHEET2 = ['City', 'FC_Code', 'FSN'];

export function recordKey(city: string, fc: string, fsn: string): string {
  return `${city}|${fc}|${fsn}`;
}

export interface SeriesColumns {
  sales: { column: string; date: string }[];
  sched: { column: string; date: string }[];
  poRaised: { column: string; date: string }[];
  irn: { column: string; date: string }[];
  shDsIwit: { column: string; date: string }[];
  shOwnDsIwit: { column: string; date: string }[];
  shShIwit: { column: string; date: string }[];
}

export function detectSeries(headers: string[]): SeriesColumns {
  return {
    sales: datedColumns(headers, 'Sales_'),
    sched: datedColumns(headers, 'Sched_'),
    poRaised: datedColumns(headers, 'PO_Raised_'),
    irn: datedColumns(headers, 'IRN_'),
    shDsIwit: datedColumns(headers, 'SH_DS_IWIT_'),
    shOwnDsIwit: datedColumns(headers, 'SH_Own_DS_IWIT_'),
    shShIwit: datedColumns(headers, 'SH_SH_IWIT_'),
  };
}

export function toSkuRecord(row: RawRow, rowNumber: number, s: SeriesColumns): SkuRecord {
  const city = str(row, 'City');
  const fcCode = str(row, 'FC_Code');
  const fsn = str(row, 'FSN');
  return {
    key: recordKey(city, fcCode, fsn),
    rowNumber,
    zone: str(row, 'Zone'),
    city,
    fcCode,
    fallbackFc: str(row, 'fallback_fc'),
    fsn,
    title: str(row, 'Title'),
    brand: str(row, 'brand'),
    vendor: str(row, 'Vendor_Name'),
    bu: str(row, 'BU'),
    category: str(row, 'analytic_vertical'),
    selectionTag: str(row, 'Selection_Tag'),
    buyingType: str(row, 'Buying_Type'),
    qoh: num(row, 'QOH'),
    hubAtp: num(row, 'ATP_Current'),
    dsAtp: num(row, 'DS_atp'),
    overallDsAtp: num(row, 'overall_ds_atp'),
    openPo: num(row, 'Open_PO'),
    fallbackAtp: num(row, 'fallback_atp'),
    fallbackOpenPo: num(row, 'fallback_open_po'),
    drr7d: num(row, 'DRR_7D'),
    rolledFdrr: num(row, 'Total_rolled_fdrr'),
    minsFdrr: num(row, 'Mins_FDRR'),
    qohDohBucket: str(row, 'QOH_DOH_Bucket'),
    atpDohBucket: str(row, 'ATP_DOH_Bucket'),
    atpSchedDohBucket: str(row, 'ATP_Sched_DOH_Bucket'),
    atpPoDohBucket: str(row, 'ATP_PO_DOH_Bucket'),
    storeAtpDohBucket: str(row, 'Store_ATP_Doh_Bucket'),
    totalDs: num(row, 'Total_DS_Count'),
    instockDs: num(row, 'Instock_DS_Count'),
    oosDs: num(row, 'OOS_DS_Count'),
    instockPercentSrc: num(row, 'Instock_Percent'),
    instockBucket: str(row, 'Instock_DS_Bucket'),
    dsNorm: num(row, 'DS_Norm'),
    totalDeficit: num(row, 'Total_deficit'),
    schedDeficit: num(row, 'Sched_Deficit'),
    schedShortfall: num(row, 'Sched_Shortfall'),
    schedExcess: num(row, 'Sched_Excess'),
    schedulingQty: num(row, 'scheduling_qty'),
    schedulingPriority: str(row, 'scheduling_priority'),
    schedRemark: str(row, 'Sched_Remark'),
    totalPoRaised7d: num(row, 'Total_PO_Raised_7D'),
    totalPoRaised45d: num(row, 'Total_PO_Raised_45D'),
    totalIrn7d: num(row, 'Total_IRN_7D'),
    totalIrn45d: num(row, 'Total_IRN_45D'),
    poExcess: num(row, 'PO_Excess'),
    poRemarks: str(row, 'po_remarks'),
    poError: str(row, 'po_error'),
    receivingBucket: str(row, 'Receiving_Bucket'),
    fallbackShIwitMovement: num(row, 'fallback_sh_iwit_movement'),
    shDsIwitPending: num(row, 'sh_ds_final_iwit_pending'),
    shShIwitPending: num(row, 'sh_sh_final_iwit_pending'),
    shDsIwit7dAvg: num(row, 'SH_DS_IWIT_7D_Avg'),
    shShIwit7dAvg: num(row, 'SH_SH_IWIT_7D_Avg'),
    cityExcess: num(row, 'City_excess'),
    zonalExcess: num(row, 'Zonal_excess'),
    nationalExcess: num(row, 'National_excess'),
    remarks: str(row, 'remarks'),
    comments: str(row, 'Comments'),
    waterfallPrimary: str(row, 'Waterfall_Loss_Primary'),
    waterfallSub: str(row, 'Waterfall_Sub_Remark'),
    lastUpdatedAt: str(row, 'last_updated_at'),
    sales: series(row, s.sales),
    sched: series(row, s.sched),
    poRaised: series(row, s.poRaised),
    irn: series(row, s.irn),
    shDsIwit: series(row, s.shDsIwit),
    shOwnDsIwit: series(row, s.shOwnDsIwit),
    shShIwit: series(row, s.shShIwit),
    raw: row,
  };
}

export function toExceptionRecord(row: RawRow, rowNumber: number): ExceptionRecord {
  const city = str(row, 'City');
  const fcCode = str(row, 'FC_Code');
  const fsn = str(row, 'FSN');
  return {
    rowNumber,
    key: recordKey(city, fcCode, fsn),
    zone: str(row, 'Zone'),
    city,
    fcCode,
    fallbackFc: str(row, 'fallback_fc'),
    fsn,
    title: str(row, 'Title'),
    brand: str(row, 'brand'),
    category: str(row, 'analytic_vertical'),
    hubAtp: num(row, 'ATP_Current'),
    dsAtp: num(row, 'DS_atp'),
    openPo: num(row, 'Open_PO'),
    poRemarks: str(row, 'po_remarks'),
    remarks: str(row, 'remarks'),
    waterfallPrimary: str(row, 'Waterfall_Loss_Primary'),
    waterfallSub: str(row, 'Waterfall_Sub_Remark'),
    raw: row,
  };
}
