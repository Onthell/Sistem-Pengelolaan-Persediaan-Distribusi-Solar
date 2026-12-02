/* Helpers export file: CSV (delimiter ';' + BOM agar terbaca Excel id-ID) dan Excel .xlsx (SheetJS, dimuat on-demand) */

const BOM = '\uFEFF';

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function csvField(v) {
  if (v == null) return '';
  const s = String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Unduh tabel sebagai CSV. headers: string[]; rows: array of array (string|number). */
export function exportCSV(filename, headers, rows) {
  const lines = [headers.map(csvField).join(';')];
  rows.forEach((r) => lines.push(r.map(csvField).join(';')));
  const blob = new Blob([BOM + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename);
}

/**
 * Unduh tabel sebagai Excel .xlsx (2 sheet maks.: Data + Ringkasan).
 * SheetJS di-import dinamis supaya tidak membebani bundle utama.
 */
export async function exportXLSX(filename, headers, rows, extraSheets = {}) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const aoa = [headers, ...rows.map((r) => r.map((v) => (v === '' ? null : v)))];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = headers.map((h, i) => ({
    wch: Math.min(40, Math.max(8, String(h).length + 2, ...rows.map((r) => String(r[i] ?? '').length + 2))),
  }));
  XLSX.utils.book_append_sheet(wb, ws, 'Data');

  Object.entries(extraSheets).forEach(([name, rows2]) => {
    const ws2 = XLSX.utils.aoa_to_sheet(rows2.map((r) => r.map((v) => (v === '' ? null : v))));
    XLSX.utils.book_append_sheet(wb, ws2, name);
  });

  XLSX.writeFile(wb, filename);
}