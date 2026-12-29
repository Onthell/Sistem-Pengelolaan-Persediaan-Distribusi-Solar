import { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useData, useMutate } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert, Field } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import { Icon } from '../../../components/ui/Icon';
import { usePerm } from '../../../context/PermContext';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';

export default function MasterCustomer() {
  const { data: custData, loading, refresh } = useData('/api/master/customers');
  const { data: lokasiData, refresh: lokasiRefresh } = useData('/api/master/lokasi-customer');
  const { busy, run } = useMutate();
  const { perm } = usePerm();
  const canAdd = perm('customer', 'add');
  const canEdit = perm('customer', 'edit');
  const canDelete = perm('customer', 'delete');
  const [alert, setAlert] = useState(null);
  const [tab, setTab] = useState('customer');
  const [showCust, setShowCust] = useState(false);
  const [editCust, setEditCust] = useState(null);
  const [showLok, setShowLok] = useState(false);
  const [editLok, setEditLok] = useState(null);
  const [custForm, setCustForm] = useState({ kode_pelanggan: '', nama: '', jenis_perusahaan: 'perusahaan', alamat: '', telepon: '', email: '', npwp: '', nib: '', kontak_pic: '', jabatan_pic: '', keterangan: '' });
  const [lokForm, setLokForm] = useState({ customer_id: '', nama: '', alamat: '', latitude: '', longitude: '', keterangan: '' });
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);
  const [sortKey, setSortKey] = useState('kode_pelanggan');
  const [sortDir, setSortDir] = useState('asc');

  const customers = custData?.data || [];
  const lokasis = lokasiData?.data || [];
  const toggleSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortedCustomers = [...customers].sort((a, b) => {
    const va = String(a[sortKey] ?? '').toLowerCase();
    const vb = String(b[sortKey] ?? '').toLowerCase();
    if (va < vb) return sortDir === 'asc' ? -1 : 1;
    if (va > vb) return sortDir === 'asc' ? 1 : -1;
    return 0;
  });
  const { paged: pagedCustomers, pagerProps: custPagerProps } = usePagination(sortedCustomers, { perPage: 25, resetKey: `${tab}|${sortKey}|${sortDir}` });
  const { paged: pagedLokasis, pagerProps: lokPagerProps } = usePagination(lokasis, { perPage: 25, resetKey: tab });

  const openCustomers = (row) => {
    setTab('lokasi');
    setEditLok(null);
    setLokForm({ customer_id: row.id, nama: '', alamat: row.alamat || '', latitude: '', longitude: '', keterangan: '' });
    setShowLok(true);
  };

  const EMPTY_CUST = { kode_pelanggan: '', nama: '', jenis_perusahaan: 'perusahaan', alamat: '', telepon: '', email: '', npwp: '', nib: '', kontak_pic: '', jabatan_pic: '', keterangan: '' };
  const EMPTY_LOK = { customer_id: '', nama: '', alamat: '', latitude: '', longitude: '', keterangan: '' };

  // Buka modal lokasi: tanpa argumen = tambah baru (form dikosongkan), dengan argumen = edit.
  const openLok = (lok = null) => {
    if (lok) {
      setEditLok(lok);
      setLokForm({ customer_id: lok.customer_id, nama: lok.nama || '', alamat: lok.alamat || '', latitude: lok.latitude ?? '', longitude: lok.longitude ?? '', keterangan: lok.keterangan || '' });
    } else {
      setEditLok(null);
      setLokForm(EMPTY_LOK);
    }
    setAlert(null);
    setShowLok(true);
  };
  const closeLok = () => { setShowLok(false); setEditLok(null); setLokForm(EMPTY_LOK); };

  const saveCust = async (e) => {
    e.preventDefault();
    try {
      if (editCust) {
        await run('put', `/api/master/customers/${editCust.id}`, custForm);
        setAlert({ type: 'success', msg: 'Pelanggan diperbarui.' });
      } else {
        await run('post', '/api/master/customers', custForm);
        setAlert({ type: 'success', msg: 'Pelanggan ditambahkan.' });
      }
      setCustForm(EMPTY_CUST);
      setEditCust(null); setShowCust(false); refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const openEdit = (c) => {
    setEditCust(c);
    setCustForm({ kode_pelanggan: c.kode_pelanggan || '', nama: c.nama, jenis_perusahaan: c.jenis_perusahaan || 'perusahaan', alamat: c.alamat || '', telepon: c.telepon || '', email: c.email || '', npwp: c.npwp || '', nib: c.nib || '', kontak_pic: c.kontak_pic || '', jabatan_pic: c.jabatan_pic || '', keterangan: c.keterangan || '' });
    setAlert(null); setShowCust(true);
  };
  const closeCust = () => {
    setShowCust(false); setEditCust(null);
    setCustForm(EMPTY_CUST);
  };

  const deactivate = async (c) => {
    if (!confirm(`Nonaktifkan pelanggan ${c.nama}?`)) return;
    try { await run('del', `/api/master/customers/${c.id}`); refresh(); setAlert({ type: 'success', msg: `Pelanggan ${c.nama} dinonaktifkan.` }); }
    catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const saveLok = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...lokForm, latitude: lokForm.latitude ? Number(lokForm.latitude) : null, longitude: lokForm.longitude ? Number(lokForm.longitude) : null };
      if (editLok) {
        await run('put', `/api/master/lokasi-customer/${editLok.id}`, payload);
        setAlert({ type: 'success', msg: 'Lokasi pelanggan diperbarui.' });
      } else {
        await run('post', '/api/master/lokasi-customer', payload);
        setAlert({ type: 'success', msg: 'Lokasi pelanggan ditambahkan.' });
      }
      closeLok(); lokasiRefresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const deactivateLok = async (l) => {
    if (!confirm(`Nonaktifkan lokasi "${l.nama}" (${l.customer})?`)) return;
    try {
      await run('del', `/api/master/lokasi-customer/${l.id}`);
      lokasiRefresh();
      setAlert({ type: 'success', msg: `Lokasi "${l.nama}" dinonaktifkan.` });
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

  const doImport = async () => {
    if (!importRows.length) return;
    setImporting(true);
    try {
      const r = await run('post', '/api/master/customers/import', { records: importRows });
      const firstErr = r.errors?.length ? ` Contoh error baris ${r.errors[0].row}: ${r.errors[0].message}` : '';
      const upd = r.updated ? `, ${r.updated} diperbarui` : '';
      setAlert({ type: r.failed ? 'danger' : 'success', msg: `Import selesai: ${r.inserted} baru${upd}, ${r.failed} gagal dari ${r.total} baris.${firstErr}` });
      if (r.errors?.length) console.warn('Import errors:', r.errors);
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
      <PageHead title="Pelanggan & Lokasi" subtitle="Daftar pelanggan distributor dan titik lokasi pengiriman untuk peta monitoring truk"
        actions={canAdd ? [
          <button key="import" className="btn btn-secondary" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} />Import</button>,
          <button key="add" className="btn btn-primary" onClick={() => { setEditCust(null); setCustForm(EMPTY_CUST); setShowCust(true); setAlert(null); }}><Icon name="plus" size={14} />Tambah Pelanggan</button>,
        ] : []} />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}
      <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={handleFile} />

      <div className="tabs" style={{ marginBottom: 14 }}>
        <span className={`tab${tab === 'customer' ? ' active' : ''}`} onClick={() => setTab('customer')}>Pelanggan</span>
        <span className={`tab${tab === 'lokasi' ? ' active' : ''}`} onClick={() => setTab('lokasi')}>Lokasi ({lokasis.length})</span>
      </div>

      {tab === 'customer' && (
        loading ? <Spinner /> : !customers.length ? <div className="card"><EmptyState title="Belum ada pelanggan" /></div> : (
          <div className="card">
            <div className="table-wrap"><table className="data-table">
              <thead><tr>
                <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('kode_pelanggan')}>Kode{sortKey === 'kode_pelanggan' ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}</th>
                <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('nama')}>Nama{sortKey === 'nama' ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}</th>
                <th>NPWP</th><th>Kontak PIC</th><th>Telepon</th><th>Status</th><th>Aksi</th>
              </tr></thead>
              <tbody>{pagedCustomers.map((c) => (
                <tr key={c.id}>
                  <td className="mono" style={{ fontWeight: 700 }}>{c.kode_pelanggan || '—'}</td>
                  <td><strong>{c.nama}</strong></td>
                  <td className="mono">{c.npwp || '—'}</td><td>{c.kontak_pic || '—'}</td><td>{c.telepon || '—'}</td>
                  <td><StatusBadge status={c.is_active ? 'normal' : 'kosong'} /></td>
                  <td><div className="td-actions">
                    {canEdit && <button className="btn btn-secondary btn-sm" onClick={() => openEdit(c)}><Icon name="eye" size={12} />Edit</button>}
                    {canEdit && <button className="btn btn-secondary btn-sm" onClick={() => openCustomers(c)}><Icon name="map" size={12} />Kelola Lokasi</button>}
                    {canDelete && <button className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} title="Nonaktifkan" onClick={() => deactivate(c)}><Icon name="x" size={12} /></button>}
                    {!canEdit && !canDelete && <span className="faint" style={{ fontSize: 12 }}>—</span>}
                  </div></td>
                </tr>
              ))}</tbody>
            </table></div>
            <Pagination {...custPagerProps} label="pelanggan" />
          </div>
        )
      )}

      {tab === 'lokasi' && (
        <div>
          <div className="table-toolbar">
            {canAdd && <button className="btn btn-primary btn-sm" onClick={() => openLok()}><Icon name="plus" size={13} />Tambah Lokasi</button>}
            <div className="grow" />
            <span className="faint" style={{ fontSize: 12 }}>{lokasis.length} lokasi (untuk peta monitoring truk)</span>
          </div>
          {!lokasis.length ? <div className="card"><EmptyState title="Belum ada lokasi" desc="Tambahkan titik lokasi pelanggan dengan koordinat lat/long." /></div> : (
            <div className="card">
              <div className="table-wrap"><table className="data-table">
                <thead><tr><th>Pelanggan</th><th>Lokasi</th><th>Alamat</th><th>Latitude</th><th>Longitude</th><th>Aksi</th></tr></thead>
                <tbody>{pagedLokasis.map((l) => (
                  <tr key={l.id}>
                    <td><strong>{l.customer}</strong></td><td>{l.nama}</td><td>{l.alamat || '—'}</td>
                    <td className="mono">{l.latitude ?? '-'}</td><td className="mono">{l.longitude ?? '-'}</td>
                    <td><div className="td-actions">
                      {canEdit && <button className="btn btn-secondary btn-sm" onClick={() => openLok(l)}><Icon name="eye" size={12} />Edit</button>}
                      {canDelete && <button className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} title="Nonaktifkan" onClick={() => deactivateLok(l)}><Icon name="x" size={12} /></button>}
                      {!canEdit && !canDelete && <span className="faint" style={{ fontSize: 12 }}>—</span>}
                    </div></td>
                  </tr>
                ))}</tbody>
              </table></div>
              <Pagination {...lokPagerProps} label="lokasi" />
            </div>
          )}
        </div>
      )}

      {showCust && (
        <div className="modal-overlay open" onClick={() => closeCust()}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <form className="modal-body" onSubmit={saveCust}>
              <div className="modal-head" style={{ margin: '-16px -16px 16px', borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0' }}>
                <h4>{editCust ? 'Edit Pelanggan' : 'Tambah Pelanggan'}</h4>
                <button type="button" className="btn btn-ghost" onClick={() => closeCust()} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              <div className="form-grid">
                <Field label="Kode Pelanggan"><input type="text" value={custForm.kode_pelanggan} onChange={(e) => setCustForm({ ...custForm, kode_pelanggan: e.target.value })} placeholder="Otomatis (PLG-0001)" /></Field>
                <Field label="Nama Perusahaan" required><input type="text" value={custForm.nama} onChange={(e) => setCustForm({ ...custForm, nama: e.target.value })} required /></Field>
                <Field label="Jenis Perusahaan">
                  <select value={custForm.jenis_perusahaan} onChange={(e) => setCustForm({ ...custForm, jenis_perusahaan: e.target.value })}>
                    <option value="perusahaan">Perusahaan</option><option value="perorangan">Perorangan</option>
                  </select>
                </Field>
                <Field label="NPWP"><input type="text" value={custForm.npwp} onChange={(e) => setCustForm({ ...custForm, npwp: e.target.value })} placeholder="00.000.000.0-000.000" /></Field>
                <Field label="NIB"><input type="text" value={custForm.nib} onChange={(e) => setCustForm({ ...custForm, nib: e.target.value })} placeholder="Nomor Induk Berusaha" /></Field>
                <Field label="Nama PIC"><input type="text" value={custForm.kontak_pic} onChange={(e) => setCustForm({ ...custForm, kontak_pic: e.target.value })} /></Field>
                <Field label="Jabatan PIC"><input type="text" value={custForm.jabatan_pic} onChange={(e) => setCustForm({ ...custForm, jabatan_pic: e.target.value })} /></Field>
                <Field label="No. Telepon"><input type="text" value={custForm.telepon} onChange={(e) => setCustForm({ ...custForm, telepon: e.target.value })} /></Field>
                <Field label="Email"><input type="email" value={custForm.email} onChange={(e) => setCustForm({ ...custForm, email: e.target.value })} /></Field>
                <div className="span-2"><Field label="Alamat"><textarea value={custForm.alamat} onChange={(e) => setCustForm({ ...custForm, alamat: e.target.value })} /></Field></div>
                <div className="span-2"><Field label="Keterangan"><textarea value={custForm.keterangan} onChange={(e) => setCustForm({ ...custForm, keterangan: e.target.value })} /></Field></div>
              </div>
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => closeCust()}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showLok && (
        <div className="modal-overlay open" onClick={() => closeLok()}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <form className="modal-body" onSubmit={saveLok}>
              <div className="modal-head" style={{ margin: '-16px -16px 16px', borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0' }}>
                <h4>{editLok ? 'Edit Lokasi Pelanggan' : 'Tambah Lokasi Pelanggan'}</h4>
                <button type="button" className="btn btn-ghost" onClick={() => closeLok()} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              <div className="form-grid">
                <div className="span-2"><Field label="Pelanggan" required>
                  <select value={lokForm.customer_id} onChange={(e) => setLokForm({ ...lokForm, customer_id: e.target.value, alamat: '' })} required>
                    <option value="">— Pilih —</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.kode_pelanggan ? `${c.kode_pelanggan} · ` : ''}{c.nama}</option>)}
                  </select>
                </Field></div>
                <Field label="Nama Lokasi" required><input type="text" value={lokForm.nama} onChange={(e) => setLokForm({ ...lokForm, nama: e.target.value })} placeholder="Gudang Utama" required /></Field>
                <Field label="Keterangan"><input type="text" value={lokForm.keterangan} onChange={(e) => setLokForm({ ...lokForm, keterangan: e.target.value })} /></Field>
                <Field label="Latitude"><input type="number" step="any" value={lokForm.latitude} onChange={(e) => setLokForm({ ...lokForm, latitude: e.target.value })} placeholder="-0.502106" /></Field>
                <Field label="Longitude"><input type="number" step="any" value={lokForm.longitude} onChange={(e) => setLokForm({ ...lokForm, longitude: e.target.value })} placeholder="117.153709" /></Field>
                <div className="span-2"><Field label="Alamat"><textarea value={lokForm.alamat} onChange={(e) => setLokForm({ ...lokForm, alamat: e.target.value })} /></Field></div>
              </div>
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => closeLok()}>Batal</button>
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
              <h4>Import Data — Pelanggan</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setImportOpen(false)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <p className="faint" style={{ fontSize: 12, marginBottom: 12 }}>
                Preview {importRows.length} baris dari file. Header kolom harus sesuai field (mis. <code>kode_pelanggan</code>, <code>nama</code>, <code>telepon</code>, <code>npwp</code>, <code>kontak_pic</code>, <code>alamat</code>). Baris yang gagal akan dilaporkan.
              </p>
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