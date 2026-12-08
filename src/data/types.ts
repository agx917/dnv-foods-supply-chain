/**
 * Core data types for the DNV inventory data layer.
 *
 * Original workbook field names and values are preserved verbatim in `raw`.
 * Typed accessors below are read from those same cells; a blank cell is `null`,
 * never a fabricated zero.
 */

export type CellValue = string | number | boolean | null;
export type RawRow = Record<string, CellValue>;

/** A dated series column such as `Sales_2026-11-27` → { date: '2026-11-27', column, value } */
export interface DatedValue {
  date: string;
  column: string;
  value: number | null;
}

/** One Sheet1 row: a SKU (FSN) at a City + fulfilment centre (FC_Code). */
export interface SkuRecord {
  /** City|FC_Code|FSN — validated unique on load (see data quality). */
  key: string;
  rowNumber: number; // 1-based Excel row number in Sheet1 (header is row 1)

  // product & location
  zone: string;
  city: string;
  fcCode: string;
  fallbackFc: string;
  fsn: string;
  title: string;
  brand: string;
  vendor: string;
  bu: string;
  category: string; // analytic_vertical
  selectionTag: string; // Selection_Tag (Buyer / Child)
  buyingType: string; // Buying_Type (Local / Fallback)

  // inventory
  qoh: number | null; // QOH – sourcing hub quantity on hand
  hubAtp: number | null; // ATP_Current – sourcing hub available-to-promise
  dsAtp: number | null; // DS_atp – dark-store available-to-promise
  overallDsAtp: number | null; // overall_ds_atp (kept separate; never silently reconciled)
  openPo: number | null; // Open_PO – open purchase orders (not stock)
  fallbackAtp: number | null; // fallback_atp – ATP of the fallback hub row (reference only, not summed)
  fallbackOpenPo: number | null;

  // demand
  drr7d: number | null;
  rolledFdrr: number | null; // Total_rolled_fdrr
  minsFdrr: number | null;

  // DOH buckets (workbook-provided, never recomputed)
  qohDohBucket: string;
  atpDohBucket: string;
  atpSchedDohBucket: string;
  atpPoDohBucket: string;
  storeAtpDohBucket: string;

  // dark-store availability observations
  totalDs: number | null; // Total_DS_Count
  instockDs: number | null; // Instock_DS_Count
  oosDs: number | null; // OOS_DS_Count
  instockPercentSrc: number | null; // Instock_Percent as stored (fraction 0–1)
  instockBucket: string; // Instock_DS_Bucket
  dsNorm: number | null;
  totalDeficit: number | null;

  // scheduling / PO
  schedDeficit: number | null;
  schedShortfall: number | null;
  schedExcess: number | null;
  schedulingQty: number | null;
  schedulingPriority: string;
  schedRemark: string;
  totalPoRaised7d: number | null;
  totalPoRaised45d: number | null;
  totalIrn7d: number | null;
  totalIrn45d: number | null;
  poExcess: number | null;
  poRemarks: string;
  poError: string;
  receivingBucket: string;

  // movement & excess
  fallbackShIwitMovement: number | null;
  shDsIwitPending: number | null; // sh_ds_final_iwit_pending
  shShIwitPending: number | null; // sh_sh_final_iwit_pending
  shDsIwit7dAvg: number | null;
  shShIwit7dAvg: number | null;
  cityExcess: number | null;
  zonalExcess: number | null;
  nationalExcess: number | null;

  // remarks (verbatim)
  remarks: string;
  comments: string;
  waterfallPrimary: string;
  waterfallSub: string;
  lastUpdatedAt: string;

  // dated series
  sales: DatedValue[];
  sched: DatedValue[];
  poRaised: DatedValue[];
  irn: DatedValue[];
  shDsIwit: DatedValue[];
  shOwnDsIwit: DatedValue[];
  shShIwit: DatedValue[];

  raw: RawRow;
}

/** Fields derived from a single record. Every formula is documented in metrics.ts. */
export interface DerivedMetrics {
  gap: number | null; // ATP_Current − DS_atp
  combinedAtp: number | null; // ATP_Current + DS_atp
  dsShare: number | null; // DS_atp / (ATP_Current + DS_atp) × 100
  hubShare: number | null; // ATP_Current / (ATP_Current + DS_atp) × 100
  instockPct: number | null; // Instock_DS_Count / Total_DS_Count × 100
  oosPct: number | null; // OOS_DS_Count / Total_DS_Count × 100
  salesTotal: number | null; // sum of all Sales_* columns
}

export type Priority =
  | 'Critical'
  | 'High'
  | 'Medium'
  | 'Healthy'
  | 'Replenishment required'
  | 'Review required';

export interface Classification {
  priority: Priority;
  reasons: string[];
}

export interface EnrichedRecord extends SkuRecord {
  m: DerivedMetrics;
  cls: Classification;
}

/** Sheet2 exception row, kept separate; never added to Sheet1 totals. */
export interface ExceptionRecord {
  rowNumber: number;
  key: string;
  zone: string;
  city: string;
  fcCode: string;
  fallbackFc: string;
  fsn: string;
  title: string;
  brand: string;
  category: string;
  hubAtp: number | null;
  dsAtp: number | null;
  openPo: number | null;
  poRemarks: string;
  remarks: string;
  waterfallPrimary: string;
  waterfallSub: string;
  raw: RawRow;
}

export type Severity = 'error' | 'warning' | 'info' | 'ok';

export interface QualityIssue {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  count?: number;
  /** keys of affected Sheet1 records, for drill-through */
  recordKeys?: string[];
  /** small sample table */
  sample?: { columns: string[]; rows: (string | number | null)[][] };
}

export interface ColumnProfile {
  sheet: string;
  name: string;
  index: number;
  inferredType: 'number' | 'text' | 'mixed' | 'empty' | 'boolean';
  nonBlank: number;
  blank: number;
  distinct: number;
  sample: string;
}

export interface Reconciliation {
  field: string;
  sourceSum: number | null; // straight from raw sheet cells
  engineSum: number | null; // from typed engine records
  match: boolean;
}

export interface DatasetMeta {
  fileName: string;
  fileSize: number;
  loadedAt: Date;
  source: 'bundled' | 'upload';
  sheetNames: string[];
  sheet1Rows: number;
  sheet1Cols: number;
  sheet2Rows: number;
  sheet2Cols: number;
  lastUpdatedValues: string[];
  salesDates: string[];
  schedDates: string[];
  poDates: string[];
  irnDates: string[];
  iwitDates: string[];
}

export interface Dataset {
  meta: DatasetMeta;
  records: EnrichedRecord[];
  byKey: Map<string, EnrichedRecord>;
  exceptions: ExceptionRecord[];
  profiles: ColumnProfile[];
  quality: QualityIssue[];
  reconciliation: Reconciliation[];
  sheet1Headers: string[];
  sheet2Headers: string[];
}
