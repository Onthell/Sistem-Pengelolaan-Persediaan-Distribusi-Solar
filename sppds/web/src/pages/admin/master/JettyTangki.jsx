import { useState, useRef } from 'react';
import { useData, useMutate, fmtNum } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import { Icon } from '../../../components/ui/Icon';
import { usePerm } from '../../../context/PermContext';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';
import * as XLSX from 'xlsx';

export default function MasterJettyTangki() {
  const { data: jettiesData, loading: jLoad, error: jErr, refresh: jRefresh } = useData('/api/master/jetties');
  const { data: tangkiData, loading: tLoad, error: tErr, refresh: tRefresh } = useData('/api/master/tangki');
  const { busy, run } = useMutate();
  const { perm } = usePerm();
  const canAdd = perm('jetty-tangki', 'add');
  const canEdit = perm('jetty-tangki', 'edit');

  const [tab, setTab] = useState('jetty');
  const [alert, setAlert] = useState(null);
  const [editingJetty, setEditingJetty] = useState(null);
  const [editingTank, setEditingTank] = useState(null);
  const [jettyForm, setJettyForm] = useState({ nama: '', lokasi: '' });
  const [tankForm, setTankForm] = useState({ jetty_id: '', kode: '', kapasitas: '', batas_minimum: '', jenis_solar_id: '', status: 'kosong' });
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  const jetties = jettiesData?.data || [];
  const tanks = tangkiData?.data || [];
  const jenisList = useData('/api/master/jenis-solar').data?.data || [];
  const { paged: pagedJetties, pagerProps: jettyPagerProps } = usePagination(jetties, { perPage: 25, resetKey: tab });
  const { paged: pagedTanks, pagerProps: tankPagerProps } = usePagination(tanks, { perPage: 25, resetKey: tab });

  const saveJetty = async (e) => {
    e.preventDefault();
    try {
      if (editingJetty) {
        await run('put', `/api/master/jetties/${editingJetty.id}`, { nama: jettyForm.nama, lokasi: jettyForm.lokasi });
        setAlert({ type: 'success', msg: 'Jetty diperbarui.' });
      } else {
        await run('post', '/api/master/jetties', { nama: jettyForm.nama, lokasi: jettyForm.lokasi });
        setAlert({ type: 'success', msg: 'Jetty ditambahkan.' });
      }
      setJettyForm({ nama: '', lokasi: '' });
      setEditingJetty(null);
      jRefresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };
  const saveTank = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...tankForm, kapasitas: Number(tankForm.kapasitas), batas_minimum: Number(tankForm.batas_minimum) || 0 };
      if (editingTank) {
        await run('put', `/api/master/tangki/${editingTank.id}`, payload);
        setAlert({ type: 'success', msg: 'Tangki diperbarui.' });
      } else {
        await run('post', '/api/master/tangki', payload);
        setAlert({ type: 'success', msg: 'Tangki ditambahkan.' });
      }
      setTankForm({ jetty_id: '', kode: '', kapasitas: '', batas_minimum: '', jenis_solar_id: '', status: 'kosong' });
      setEditingTank(null);
      tRefresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };
  const startEditJetty = (j) => {
    setEditingJetty(j);
    setJettyForm({ nama: j.nama, lokasi: j.lokasi || '' });
  };
  const startEditTank = (t) => {
    setEditingTank(t);
    setTankForm({ jetty_id: t.jetty_id || '', kode: t.kode, kapasitas: t.kapasitas, batas_minimum: t.batas_minimum || 0, jenis_solar_id: t.jenis_solar_id || '', status: t.status || 'kosong' });
  };
  const cancelJetty = () => { setEditingJetty(null); setJettyForm({ nama: '', lokasi: '' }); };
  const cancelTank = () => { setEditingTank(null); setTankForm({ jetty_id: '', kode: '', kapasitas: '', batas_minimum: '', jenis_solar_id: '', status: 'kosong' }); };

  // Jenis solar tidak boleh diubah saat tangki sedang berisi (rule: satu tangki satu jenis saat stok > 0)
  const tankBerisi = editingTank && Number(editingTank.stok_saat_ini) > 0;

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
      // Map jetty/kode jetty ke jetty_id, jenis solar ke jenis_solar_id
      const rows = importRows.map((r) => {
        const row = { ...r };
        const jettyVal = row.jetty_id || row.jettyId || row.jetty || row.Jetty || row.nama_jetty || row.Nama_Jetty;
        if (jettyVal && !row.jetty_id) {
          const found = jetties.find((j) => String(j.id) === String(jettyVal) || j.nama?.toLowerCase() === String(jettyVal).toLowerCase());
          if (found) row.jetty_id = found.id;
        }
        const jsVal = row.jenis_solar_id || row.jenisSolarId || row.jenis_solar || row.Jenis || row.jenis;
        if (jsVal && !row.jenis_solar_id) {
          const found = jenisList.find((j) => String(j.id) === String(jsVal) || j.nama?.toLowerCase() === String(jsVal).toLowerCase() || j.kode?.toLowerCase() === String(jsVal).toLowerCase());
          if (found) row.jenis_solar_id = found.id;
        }
        if (row.kapasitas !== undefined && row.kapasitas !== '') row.kapasitas = Number(row.kapasitas);
        if (row.batas_minimum !== undefined && row.batas_minimum !== '') row.batas_minimum = Number(row.batas_minimum);
        if (row.is_active !== undefined && typeof row.is_active !== 'boolean') {
          const v = String(row.is_active).toLowerCase();
          row.is_active = v === 'true' || v === '1' || v === 'ya' || v === 'yes';
        }
        return row;
      });
      const resp = await run('post', '/api/master/tangki/import', { records: rows });
      const firstErr = resp.errors?.length ? ` Contoh error baris ${resp.errors[0].row}: ${resp.errors[0].message}` : '';
      setAlert({ type: resp.failed ? 'danger' : 'success', msg: `Import selesai: ${resp.inserted} berhasil, ${resp.failed} gagal dari ${resp.total} baris.${firstErr}` });
      if (resp.errors?.length) console.warn('Import errors:', resp.errors);
      setImportOpen(false);
      setImportRows([]);
      tRefresh();
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <PageHead title="Jetty & Tangki" subtitle="Lokasi bongkar muat dan tangki penyimpanan solar di depo" />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}

      <div className="tabs" style={{ marginBottom: 14 }}>
        <span className={`tab${tab === 'jetty' ? ' active' : ''}`} onClick={() => setTab('jetty')}>Jetty</span>
        <span className={`tab${tab === 'tangki' ? ' active' : ''}`} onClick={() => setTab('tangki')}>Tangki</span>
      </div>

      {tab === 'jetty' && (
        <div>
          {(canAdd || canEdit) && (
          <div className="card card-pad" style={{ marginBottom: 14 }}>
            <div className="card-head"><div><h3>{editingJetty ? 'Edit Jetty' : 'Tambah Jetty'}</h3></div></div>
            <form className="form-grid" onSubmit={saveJetty}>
              <div className="field"><label>Nama Jetty <span className="req">*</span></label><input type="text" value={jettyForm.nama} onChange={(e) => setJettyForm({ ...jettyForm, nama: e.target.value })} required /></div>
              <div className="field"><label>Lokasi</label><input type="text" value={jettyForm.lokasi} onChange={(e) => setJettyForm({ ...jettyForm, lokasi: e.target.value })} /></div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary" disabled={busy}><Icon name={editingJetty ? 'check' : 'plus'} size={14} />{editingJetty ? 'Simpan' : 'Tambah Jetty'}</button>
                {editingJetty && <button type="button" className="btn btn-secondary" onClick={cancelJetty}>Batal</button>}
              </div>
            </form>
          </div>
          )}

          {jLoad ? <Spinner /> : !jetties.length ? <div className="card"><EmptyState title="Belum ada jetty" /></div> : (
            <div className="card">
              <div className="table-wrap"><table className="data-table">
                <thead><tr><th>Nama</th><th>Lokasi</th><th>Jumlah Tangki</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>{pagedJetties.map((j) => (
                  <tr key={j.id}><td><strong>{j.nama}</strong></td><td>{j.lokasi || '—'}</td><td>{j.jumlah_tangki ?? 0}</td>
                    <td><StatusBadge status={j.is_active ? 'normal' : 'kosong'} /></td>
                    <td>{canEdit && <button className="btn btn-secondary btn-sm" onClick={() => startEditJetty(j)}><Icon name="eye" size={12} />Edit</button>}</td></tr>
                ))}</tbody>
              </table></div>
              <Pagination {...jettyPagerProps} label="jetty" />
            </div>
          )}
        </div>
      )}

      {tab === 'tangki' && (
        <div>
          <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={handleFile} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
            {canAdd && <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} />Import Tangki</button>}
          </div>
          {(canAdd || canEdit) && (
          <div className="card card-pad" style={{ marginBottom: 14 }}>
            <div className="card-head"><div><h3>{editingTank ? 'Edit Tangki' : 'Tambah Tangki'}</h3><div className="desc">{tankBerisi ? 'Tangki sedang berisi — jenis solar tidak dapat diubah.' : 'Satu tangki hanya menampung satu jenis solar saat berisi'}</div></div></div>
            <form className="form-grid" onSubmit={saveTank}>
              <div className="field"><label>Jetty <span className="req">*</span></label>
                <select value={tankForm.jetty_id} onChange={(e) => setTankForm({ ...tankForm, jetty_id: e.target.value })} required>
                  <option value="">— Pilih —</option>{jetties.map((j) => <option key={j.id} value={j.id}>{j.nama}</option>)}
                </select>
              </div>
              <div className="field"><label>Kode Tangki <span className="req">*</span></label><input type="text" maxLength={50} value={tankForm.kode} onChange={(e) => setTankForm({ ...tankForm, kode: e.target.value })} placeholder="T-05" required /></div>
              <div className="field"><label>Kapasitas (L) <span className="req">*</span></label><input type="number" value={tankForm.kapasitas} onChange={(e) => setTankForm({ ...tankForm, kapasitas: e.target.value })} required /></div>
              <div className="field"><label>Batas Minimum (L)</label><input type="number" value={tankForm.batas_minimum} onChange={(e) => setTankForm({ ...tankForm, batas_minimum: e.target.value })} /></div>
              <div className="field"><label>Jenis Solar</label>
                <select value={tankForm.jenis_solar_id} onChange={(e) => setTankForm({ ...tankForm, jenis_solar_id: e.target.value })} disabled={!!tankBerisi}>
                  <option value="">— Kosong —</option>{jenisList.map((j) => <option key={j.id} value={j.id}>{j.nama}</option>)}
                </select>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary" disabled={busy}><Icon name={editingTank ? 'check' : 'plus'} size={14} />{editingTank ? 'Simpan' : 'Tambah Tangki'}</button>
                {editingTank && <button type="button" className="btn btn-secondary" onClick={cancelTank}>Batal</button>}
              </div>
            </form>
          </div>
          )}

          {tLoad ? <Spinner /> : !tanks.length ? <div className="card"><EmptyState title="Belum ada tangki" /></div> : (
            <div className="card">
              <div className="table-wrap"><table className="data-table">
                <thead><tr><th>Kode</th><th>Jetty</th><th>Jenis</th><th>Kapasitas</th><th>Stok</th><th>Min</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>{pagedTanks.map((t) => (
                  <tr key={t.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{t.kode}</td>
                    <td>{t.jetty || '—'}</td><td>{t.jenis_solar || '—'}</td>
                    <td>{fmtNum(t.kapasitas)} L</td><td>{fmtNum(t.stok_saat_ini)} L</td><td>{fmtNum(t.batas_minimum)} L</td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>{canEdit && <button className="btn btn-secondary btn-sm" onClick={() => startEditTank(t)}><Icon name="eye" size={12} />Edit</button>}</td>
                  </tr>
                ))}</tbody>
              </table></div>
              <Pagination {...tankPagerProps} label="tangki" />
            </div>
          )}
        </div>
      )}
      {importOpen && (
        <div className="modal-overlay open" onClick={() => setImportOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720 }}>
            <div className="modal-head">
              <h4>Import Data — Tangki</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setImportOpen(false)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <p className="faint" style={{ fontSize: 12, marginBottom: 12 }}>
                Kolom wajib: <code>kode</code>, <code>jetty_id</code> (atau nama jetty), <code>kapasitas</code>. Opsional: <code>batas_minimum</code>, <code>jenis_solar_id</code> (atau nama/kode jenis solar), <code>status</code>, <code>keterangan</code>, <code>is_active</code>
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