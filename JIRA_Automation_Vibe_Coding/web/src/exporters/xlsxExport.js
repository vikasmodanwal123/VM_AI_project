import * as XLSX from 'xlsx';

// Pure: build a 2D array (header row + data rows) in column order.
export function rowsToAoa(columns, rows) {
  return [columns, ...(rows || []).map((r) => columns.map((c) => (r?.[c] ?? '')))];
}

export function downloadXlsx(columns, rows, sheetName, filename) {
  const ws = XLSX.utils.aoa_to_sheet(rowsToAoa(columns, rows));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename);
}
