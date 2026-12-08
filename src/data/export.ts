import ExcelJS from 'exceljs';

export type ExportCell = string | number | null;
export interface ExportTable {
  columns: string[];
  rows: ExportCell[][];
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(v: ExportCell): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  // neutralise spreadsheet formula injection for text cells
  const safe = typeof v === 'string' && /^[=+\-@]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function exportCsv(t: ExportTable, fileBase: string) {
  const lines = [t.columns.map(csvCell).join(','), ...t.rows.map((r) => r.map(csvCell).join(','))];
  download(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), `${fileBase}.csv`);
}

export async function exportXlsx(t: ExportTable, fileBase: string, sheetName = 'Export', notes?: string[]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName.slice(0, 31));
  ws.addRow(t.columns).font = { bold: true };
  t.rows.forEach((r) => ws.addRow(r.map((v) => (v === null ? null : v))));
  ws.columns.forEach((c, i) => {
    const len = Math.max(t.columns[i]?.length ?? 8, ...t.rows.slice(0, 200).map((r) => String(r[i] ?? '').length));
    c.width = Math.min(60, Math.max(8, len + 2));
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  if (notes?.length) {
    const ns = wb.addWorksheet('Notes');
    notes.forEach((n) => ns.addRow([n]));
    ns.getColumn(1).width = 120;
  }
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${fileBase}.xlsx`);
}
