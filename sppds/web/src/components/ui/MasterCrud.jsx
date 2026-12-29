import { useEffect, useState, useRef } from 'react';
import { useData, useMutate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../ui/common';
import { Icon } from '../ui/Icon';
import { usePerm } from '../../context/PermContext';
import usePagination from '../../hooks/usePagination';
import Pagination from './Pagination';
import * as XLSX from 'xlsx';

/**
 * Halaman CRUD generik untuk master data.
 * props:
 *  - title, subtitle, apiPath (base url)
 *  - columns: [{ key, label, render }]
 *  - fields: [{ key, label, type, required, options, span2, placeholder }]
 *  - searchCols: nama kolom yang di-search (untuk used on backend list? Disini filter client)
 *  - menuKey: key menu untuk hak akses (opsional)
 */
export default function MasterCrud({ title, subtitle, apiPath, columns, fields, initial = {}, searchKeys = [], menuKey }) {
  const { data, loading, error, refresh } = useData(apiPath);
  const { busy, run } = useMutate();
  const { perm } = usePerm();
  const canAdd = perm(menuKey, 'add');
  const canEdit = perm(menuKey, 'edit');
  const canDelete = perm(menuKey, 'delete');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initial);
  const [alert, setAlert] = useState(null);
  const [q, setQ] = useState('');
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  const rows = (data?.data || data || []);
  const filtered = q ? rows.filter((r) => searchKeys.some((k) => String(r[k] ?? '').toLowerCase().includes(q.toLowerCase()))) : rows;
  const toggleSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortedRows = sortKey ? [...filtered].sort((a, b) => {
    let va = a[sortKey], vb = b[sortKey];
    if (typeof va === 'string') { va = va.toLowerCase(); vb = (vb || '').toLowerCase(); }
    else { va = Number(va) || 0; vb = Number(vb) || 0; }
    if (va < vb) return sortDir === 'asc' ? -1 : 1;
    if (va > vb) return sortDir === 'asc' ? 1 : -1;
    return 0;
  }) : filtered;
  const { paged: pagedRows, pagerProps } = usePagination(sortedRows, { perPage: 25, resetKey: `${q}|${sortKey}|${sortDir}` });

  function openAdd() {
    setEditing(null);
    setForm(initial);
    setAlert(null);
    setOpen(true);
  }
  function openEdit(row) {
    setEditing(row);
    setForm({ ...initial, ...row });
    setAlert(null);
    setOpen(true);
  }
  function setF(key, val) {
    setForm((f) => ({ ...f, [key]: val }));
  }

  const save = async (e) => {
    e.preventDefault();
    const payload = {};
    fields.forEach((f) => {
      let v = form[f.key];
      if (v === '' || v === undefined || v === null) v = null;
      payload[f.key] = v;
    });
    try {
      if (editing) {
        await run('put', `${apiPath}/${editing.id}`, payload);
        setAlert({ type: 'success', msg: 'Data berhasil diperbarui.' });
      } else {
        await run('post', apiPath, payload);
        setAlert({ type: 'success', msg: 'Data berhasil ditambahkan.' });
      }
      setOpen(false);
      refresh();
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    }
  };

  const remove = async (row) => {
    if (!confirm(`Nonaktifkan data ini?`)) return;
    try {
      await run('del', `${apiPath}/${row.id}`);
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };
  const reactivate = async (row) => {
    try {
      await run('put', `${apiPath}/${row.id}`, { is_active: true });
      refresh();
      setAlert({ type: 'success', msg: 'Data diaktifkan kembali.' });
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const wb = XLSX.read(ev.target.result, { type: 'binary' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(ws, { defval: '' });
        setImportRows(json);
        setImportOpen(true);
      } catch (err) {
        setAlert({ type: 'danger', msg: 'Gagal membaca file: ' + err.message });
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const downloadTemplate = async () => {
    const headers = fields.map((f) => f.key);
    const example = {};
    const hint = {};
    fields.forEach((f) => {
      if (f.type === 'select' && f.options?.length) {
        example[f.key] = f.options[0].value;
        hint[f.key] = `Pilihan: ${f.options.map((o) => o.value).join(' | ')}`;
      } else if (f.type === 'number') {
        example[f.key] = f.placeholder || '0';
        hint[f.key] = f.required ? 'Angka (wajib)' : 'Angka (opsional)';
      } else if (f.type === 'date') {
        example[f.key] = '2026-12-31';
        hint[f.key] = 'Format YYYY-MM-DD';
      } else if (/id$/i.test(f.key)) {
        example[f.key] = '';
        hint[f.key] = f.required ? 'UUID relasi (wajib) - lihat sheet Referensi jika tersedia' : 'UUID relasi (opsional) - lihat sheet Referensi jika tersedia';
      } else {
        example[f.key] = f.placeholder || '';
        hint[f.key] = f.required ? 'Wajib' : 'Opsional';
      }
    });
    const ws = XLSX.utils.json_to_sheet([example], { header: headers });
    const wsInfo = XLSX.utils.json_to_sheet(fields.map((f) => ({
      kolom: f.key,
      label: f.label || f.key,
      wajib: f.required ? 'Ya' : 'Tidak',
      tipe: f.type || 'text',
      panduan: hint[f.key] || '',
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.utils.book_append_sheet(wb, wsInfo, 'Panduan');

    // Sheet referensi FK (membantu isi UUID)
    try {
      const refMap = {
        '/api/master/tangki': [{ sheet: 'Referensi Jetty', url: '/api/master/jetties', cols: ['id', 'nama', 'kode'] }],
        '/api/master/lokasi-customer': [{ sheet: 'Referensi Customer', url: '/api/master/customers', cols: ['id', 'nama', 'kode'] }],
      };
      const refs = refMap[apiPath] || [];
      for (const ref of refs) {
        const res = await run('get', ref.url);
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        const rows = list.map((r) => {
          const o = {};
          ref.cols.forEach((c) => { if (r[c] !== undefined) o[c] = r[c]; });
          return o;
        });
        const wsRef = XLSX.utils.json_to_sheet(rows.length ? rows : [{ info: 'Tidak ada data referensi' }]);
        XLSX.utils.book_append_sheet(wb, wsRef, ref.sheet);
      }
    } catch (_) {
      // template tetap bisa dipakai tanpa sheet referensi
    }

    const name = (title || 'master').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    XLSX.writeFile(wb, `template-${name}.xlsx`);
  };

  const exportData = () => {
    const keys = columns.filter((c) => c.key !== 'aksi').map((c) => c.key);
    const headers = columns.filter((c) => c.key !== 'aksi').map((c) => c.label);
    const dataRows = sortedRows.map((r) => {
      const out = {};
      keys.forEach((k, i) => {
        const col = columns.find((c) => c.key === k);
        let v = r[k];
        if (col && typeof col.export === 'function') v = col.export(r);
        else if (col && typeof col.render === 'function') {
          const rendered = col.render(r);
          if (typeof rendered === 'string' || typeof rendered === 'number') v = rendered;
        }
        if (v === null || v === undefined) v = '';
        if (typeof v === 'boolean') v = v ? 'Ya' : 'Tidak';
        out[headers[i]] = v;
      });
      return out;
    });
    const ws = XLSX.utils.json_to_sheet(dataRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data');
    const name = (title || 'master').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    XLSX.writeFile(wb, `${name}.xlsx`);
  };

  const missingHeaders = importRows.length
    ? fields.filter((f) => f.required).map((f) => f.key).filter((k) => !Object.keys(importRows[0] || {}).some((h) => String(h).trim().toLowerCase().replace(/\s+/g, '_') === k))
    : [];

  const doValidate = async () => {
    if (!importRows.length) return;
    setImporting(true);
    try {
      const r = await run('post', `${apiPath}/import`, { records: importRows, dryRun: true });
      const firstErr = r.errors?.length ? ` Contoh error baris ${r.errors[0].row}: ${r.errors[0].message}` : '';
      setAlert({ type: r.failed ? 'danger' : 'success', msg: `Validasi selesai: ${r.inserted} baris valid, ${r.failed} gagal dari ${r.total} baris.${firstErr} (Belum diimport)` });
      if (r.errors?.length) console.warn('Import dry-run errors:', r.errors);
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    } finally {
      setImporting(false);
    }
  };

  const doImport = async () => {
    if (!importRows.length) return;
    setImporting(true);
    try {
      const r = await run('post', `${apiPath}/import`, { records: importRows });
      const firstErr = r.errors?.length ? ` Contoh error baris ${r.errors[0].row}: ${r.errors[0].message}` : '';
      const upd = r.updated ? `, ${r.updated} diperbarui` : '';
      setAlert({ type: r.failed ? 'danger' : 'success', msg: `Import selesai: ${r.inserted} baru${upd}, ${r.failed} gagal dari ${r.total} baris.${firstErr}` });
      if (r.errors?.length) {
        console.warn('Import errors:', r.errors);
      }
      setImportOpen(false);
      setImportRows([]);
      refresh();
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <PageHead
        title={title}
        subtitle={subtitle}
        actions={[
          <button key="export" className="btn btn-secondary" onClick={exportData} disabled={!sortedRows.length}><Icon name="download" size={14} />Export</button>,
          ...(canAdd ? [
            <button key="template" className="btn btn-secondary" onClick={downloadTemplate}><Icon name="download" size={14} />Template</button>,
            <button key="import" className="btn btn-secondary" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} />Import</button>,
            <button key="add" className="btn btn-primary" onClick={openAdd}><Icon name="plus" size={14} />Tambah</button>,
          ] : []),
        ]}
      />

      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}

      <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={handleFile} />
      <div className="table-toolbar" style={{ marginBottom: 14 }}>
        <input className="select-filter" type="text" placeholder="Cari…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 220 }} />
        <div className="grow" />
        <span className="faint" style={{ fontSize: 12 }}>{sortedRows.length} data</span>
      </div>

      {loading ? <Spinner /> : !sortedRows.length ? (
        <div className="card"><EmptyState title="Belum ada data" desc="Gunakan tombol Tambah untuk mencatat data baru." /></div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr>{columns.map((c) => { const isSort = c.sortable === true || (c.sortable !== false && (c.key === 'kode' || c.key === 'nama' || String(c.key).startsWith('kode_') || String(c.key).includes('tanggal'))); return <th key={c.key} style={{ cursor: isSort ? 'pointer' : 'default' }} onClick={isSort ? () => toggleSort(c.key) : undefined}>{c.label}{sortKey === c.key && isSort ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}</th>; })}<th style={{ width: 90 }}>Aksi</th></tr></thead>
               <tbody>
                 {pagedRows.map((row) => (
                  <tr key={row.id}>
                    {columns.map((c) => { const val = c.render ? c.render(row) : row[c.key] ?? '-'; const title = !c.render && val !== '—' && (typeof val === 'string' || typeof val === 'number') ? String(val) : undefined; return <td key={c.key} title={title}>{val}</td>; })}
                    <td>
                      <div className="td-actions">
                        {canEdit && <button className="btn btn-secondary btn-sm" onClick={() => openEdit(row)}><Icon name="eye" size={12} />Edit</button>}
                        {canEdit && !row.is_active && <button className="btn btn-secondary btn-sm" style={{ color: 'var(--success)' }} onClick={() => reactivate(row)}><Icon name="check" size={12} />Aktifkan</button>}
{canDelete && row.is_active && <button className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} onClick={() => remove(row)}><Icon name="x" size={12} />Nonaktif</button>}
                        {!canEdit && !canDelete && <span className="faint" style={{ fontSize: 12 }}>—</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...pagerProps} label="data" />
        </div>
      )}

      {open && (
        <div className="modal-overlay open" onClick={() => setOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <form onSubmit={save}>
              <div className="modal-head">
                <h4>{editing ? `Edit ${title}` : `Tambah ${title}`}</h4>
                <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              <div className="modal-body">
                <div className="form-grid">
                  {fields.map((f) => (
                    <div className="field" key={f.key} style={f.span2 ? { gridColumn: '1 / -1' } : undefined}>
                      <label>{f.label} {f.required && <span className="req">*</span>}</label>
                      {f.type === 'select' ? (
                        <select value={form[f.key] ?? ''} onChange={(e) => setF(f.key, e.target.value)}>
                          <option value="">— Pilih —</option>
                          {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      ) : f.type === 'textarea' ? (
                        <textarea value={form[f.key] ?? ''} onChange={(e) => setF(f.key, e.target.value)} />
                      ) : f.type === 'number' ? (
                        <input type="number" step="any" value={form[f.key] ?? ''} onChange={(e) => setF(f.key, e.target.value)} placeholder={f.placeholder} />
                      ) : (
                        <input type={f.type || 'text'} value={form[f.key] ?? ''} onChange={(e) => setF(f.key, e.target.value)} placeholder={f.placeholder} />
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div className="modal-foot">
                <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    {importOpen && (
      <div className="modal-overlay open" onClick={() => setImportOpen(false)}>
        <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720 }}>
          <div className="modal-head">
            <h4>Import Data — {title}</h4>
            <button type="button" className="btn btn-ghost" onClick={() => setImportOpen(false)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
          </div>
          <div className="modal-body">
            <p className="faint" style={{ fontSize: 12, marginBottom: 8 }}>
              Preview {importRows.length} baris dari file. Baris yang gagal akan dilaporkan.
            </p>
            <div className="faint" style={{ fontSize: 11, marginBottom: 12, lineHeight: 1.6 }}>
              Kolom yang diharapkan: {fields.map((f) => <code key={f.key} style={{ marginRight: 6 }}>{f.key}{f.required ? '*' : ''}</code>)}
            </div>
                        {missingHeaders.length > 0 && (
              <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                Kolom wajib belum ditemukan di header file: <strong>{missingHeaders.join(', ')}</strong>. Gunakan tombol Template agar format kolom sesuai.
              </div>
            )}
<div className="table-wrap" style={{ maxHeight: 300, overflow: 'auto' }}>
              <table className="data-table">
                <thead><tr>{importRows.length ? Object.keys(importRows[0]).map((k) => <th key={k}>{k}</th>) : null}</tr></thead>
                <tbody>
                  {importRows.slice(0, 10).map((r, i) => (
                    <tr key={i}>{Object.keys(r).map((k) => <td key={k}>{String(r[k])}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            {importRows.length > 10 && <p className="faint" style={{ fontSize: 11, marginTop: 8 }}>... dan {importRows.length - 10} baris lainnya.</p>}
            
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-secondary" onClick={doValidate} disabled={importing || !importRows.length}>{importing ? 'Memproses...' : 'Validasi Dulu'}</button>
            <button type="button" className="btn btn-secondary" onClick={() => { setImportOpen(false); setImportRows([]); }}>Batal</button>
            <button type="button" className="btn btn-primary" disabled={importing || !importRows.length} onClick={doImport}>
              {importing ? 'Mengimport…' : `Import ${importRows.length} baris`}
            </button>
          </div>
        </div>
      </div>
    )}
    </div>
  );
}