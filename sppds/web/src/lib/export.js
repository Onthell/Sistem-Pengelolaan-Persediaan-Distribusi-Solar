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

function safeCell(v) {
  if (v == null) return '';
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const s = String(v);
  // Mitigasi CSV/formula injection: prefix nilai yang bisa dieksekusi sebagai formula.
  if (/^[=+@\t\r]/.test(s) || (/^-/.test(s) && !/^-?\d+(\.\d+)?$/.test(s))) return "'" + s;
  return s;
}

function csvField(v) {
  const s = safeCell(v);
  if (s === '' || typeof s === 'number') return String(s);
  const str = String(s);
  return /[;"\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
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
export async function exportXLSX(filename, headers, rows, extraSheets = {}, options = {}) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const aoa = [headers, ...rows.map((r) => r.map((v) => {
    if (v === '' || v == null) return null;
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    return safeCell(v);
  }))];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = headers.map((h, i) => ({
    wch: Math.min(42, Math.max(10, String(h).length + 2, ...rows.map((r) => String(r[i] ?? '').length + 2))),
  }));
  if (rows.length > 0) {
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: Math.max(0, headers.length - 1) } }) };
  }
  XLSX.utils.book_append_sheet(wb, ws, 'Data');

  if (options.metadata) {
    const metaRows = Object.entries(options.metadata).map(([k,v]) => [k, v ?? '']);
    const wsMeta = XLSX.utils.aoa_to_sheet([['Field','Value'], ...metaRows]);
    wsMeta['!cols'] = [{wch:24},{wch:50}];
    XLSX.utils.book_append_sheet(wb, wsMeta, 'Metadata');
  }

  Object.entries(extraSheets).forEach(([name, rows2]) => {
    const ws2 = XLSX.utils.aoa_to_sheet(rows2.map((r) => r.map((v) => (v === '' ? null : v))));
    XLSX.utils.book_append_sheet(wb, ws2, name);
  });

  XLSX.writeFile(wb, filename);
}
