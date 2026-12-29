import { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useData, useMutate } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import { Icon } from '../../../components/ui/Icon';
import { usePerm } from '../../../context/PermContext';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';

export default function MasterArmada() {
  const { data: trukData, loading: tLoad, refresh: tRefresh } = useData('/api/master/truk');
  const { data: supirData, loading: sLoad, refresh: sRefresh } = useData('/api/master/supir');
  const { data: kernetData, loading: kLoad, refresh: kRefresh } = useData('/api/master/kernet');
  const { data: userData } = useData('/api/master/users');
  const { busy, run } = useMutate();
  const { perm } = usePerm();
  const canAdd = perm('armada', 'add');
  const canEdit = perm('armada', 'edit');
  const canDelete = perm('armada', 'delete');
  const [alert, setAlert] = useState(null);
  const [tab, setTab] = useState('supir');
  const [form, setForm] = useState({});
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const [importTarget, setImportTarget] = useState('truk');
  const fileRef = useRef(null);
  const [trukSortKey, setTrukSortKey] = useState('kode_truk');
  const [trukSortDir, setTrukSortDir] = useState('asc');
  const [supirSortKey, setSupirSortKey] = useState('nama');
  const [supirSortDir, setSupirSortDir] = useState('asc');

  const truks = trukData?.data || [];
  const supirs = supirData?.data || [];
  const kernets = kernetData?.data || [];
  const users = userData?.data || [];
  const toggleTrukSort = (key) => {
    if (trukSortKey === key) setTrukSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setTrukSortKey(key); setTrukSortDir('asc'); }
  };
  const sortedTruks = [...truks].sort((a, b) => {
    let va = a[trukSortKey], vb = b[trukSortKey];
    if (trukSortKey === 'kapasitas') { va = Number(va) || 0; vb = Number(vb) || 0; }
    else { va = String(va ?? '').toLowerCase(); vb = String(vb ?? '').toLowerCase(); }
    if (va < vb) return trukSortDir === 'asc' ? -1 : 1;
    if (va > vb) return trukSortDir === 'asc' ? 1 : -1;
    return 0;
  });
  const toggleSupirSort = (key) => {
    if (supirSortKey === key) setSupirSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSupirSortKey(key); setSupirSortDir('asc'); }
  };
  const sortedSupirs = [...supirs].sort((a, b) => {
    const va = String(a[supirSortKey] ?? '').toLowerCase();
    const vb = String(b[supirSortKey] ?? '').toLowerCase();
    if (va < vb) return supirSortDir === 'asc' ? -1 : 1;
    if (va > vb) return supirSortDir === 'asc' ? 1 : -1;
    return 0;
  });
  const { paged: pagedSupirs, pagerProps: supirPagerProps } = usePagination(sortedSupirs, { perPage: 25, resetKey: `${tab}|${supirSortKey}|${supirSortDir}` });
  const { paged: pagedTruks, pagerProps: trukPagerProps } = usePagination(sortedTruks, { perPage: 25, resetKey: `${tab}|${trukSortKey}|${trukSortDir}` });
  const { paged: pagedKernets, pagerProps: kernetPagerProps } = usePagination(kernets, { perPage: 25, resetKey: tab });

  const openAdd = (init) => { setForm(init); setAlert(null); };
  const save = async (e, path) => {
    e.preventDefault();
    try {
      if (form.id) await run('put', `${path}/${form.id}`, form);
      else await run('post', path, form);
      if (path === '/api/master/truk') tRefresh();
      else if (path === '/api/master/supir') sRefresh();
      else kRefresh();
      setAlert({ type: 'success', msg: 'Data disimpan.' });
      const modalId = path === '/api/master/truk' ? 'truk-modal' : path === '/api/master/supir' ? 'supir-modal' : 'kernet-modal';
      const el = document.getElementById(modalId);
      if (el) el.style.display = 'none';
      setForm({});
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const deactivate = async (row, path, refresh) => {
    if (!confirm('Nonaktifkan data ini?')) return;
    try { await run('del', `${path}/${row.id}`); refresh(); } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const refreshByTarget = (target) => {
    if (target === 'truk') tRefresh();
    else if (target === 'supir') sRefresh();
    else kRefresh();
  };

  const openImport = (target) => {
    setImportTarget(target);
    fileRef.current?.click();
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
      const r = await run('post', `/api/master/${importTarget}/import`, { records: importRows });
      const firstErr = r.errors?.length ? ` Contoh error baris ${r.errors[0].row}: ${r.errors[0].message}` : '';
      const upd = r.updated ? `, ${r.updated} diperbarui` : '';
      setAlert({ type: r.failed ? 'danger' : 'success', msg: `Import ${importTarget} selesai: ${r.inserted} baru${upd}, ${r.failed} gagal dari ${r.total} baris.${firstErr}` });
      if (r.errors?.length) console.warn('Import errors:', r.errors);
      setImportOpen(false);
      setImportRows([]);
      refreshByTarget(importTarget);
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <PageHead title="Supir, Truk & Kernet" subtitle="Data armada pengiriman solar" />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}
      <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={handleFile} />

      <div className="tabs" style={{ marginBottom: 14 }}>
        <span className={`tab${tab === 'truk' ? ' active' : ''}`} onClick={() => setTab('truk')}>Truk</span>
        <span className={`tab${tab === 'supir' ? ' active' : ''}`} onClick={() => setTab('supir')}>Supir</span>
        <span className={`tab${tab === 'kernet' ? ' active' : ''}`} onClick={() => setTab('kernet')}>Kernet</span>
      </div>

      {tab === 'supir' && (
        <div>
          <div className="table-toolbar">
            {canAdd && <button className="btn btn-secondary btn-sm" onClick={() => openImport('supir')}><Icon name="upload" size={13} />Import</button>}
            {canAdd && <button className="btn btn-primary btn-sm" onClick={() => { openAdd({}); document.getElementById('supir-modal').style.display = 'flex'; }}>
              <Icon name="plus" size={13} />Tambah Supir</button>}
            <div className="grow" /><span className="faint" style={{ fontSize: 12 }}>{supirs.length} supir</span>
          </div>
          {sLoad ? <Spinner /> : !supirs.length ? <div className="card"><EmptyState title="Belum ada supir" /></div> : (
            <div className="card">
              <div className="table-wrap"><table className="data-table">
                <thead><tr>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSupirSort('nama')}>Nama{supirSortKey === 'nama' ? (supirSortDir === 'asc' ? ' ↑' : ' ↓') : ''}</th>
                  <th>NIK</th><th>SIM</th><th>Telepon</th><th>User</th><th>Aksi</th>
                </tr></thead>
                <tbody>{pagedSupirs.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.nama}</strong></td><td className="mono">{s.nik || '—'}</td><td>{s.sim || '—'}</td>
                    <td>{s.telepon || '—'}</td>
                    <td>{s.user_id ? users.find((u) => u.id === s.user_id)?.username || '—' : '—'}</td>
                    <td><div className="td-actions">
                      <button className="btn btn-secondary btn-sm" onClick={() => { openAdd({}); setForm(s); document.getElementById('supir-modal').style.display = 'flex'; }}><Icon name="eye" size={12} />Edit</button>
                      <button className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} onClick={() => deactivate(s, '/api/master/supir', sRefresh)}><Icon name="x" size={12} /></button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table></div>
              <Pagination {...supirPagerProps} label="supir" />
            </div>
          )}
          {/* modal supir */}
          <div id="supir-modal" className="modal-overlay" onClick={(e) => { if (e.target.id === 'supir-modal') e.target.style.display = 'none'; }}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <form className="modal-body" onSubmit={(e) => save(e, '/api/master/supir')}>
                <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                  <h4>{form.id ? 'Edit Supir' : 'Tambah Supir'}</h4>
                  <button type="button" className="btn btn-ghost" onClick={() => document.getElementById('supir-modal').style.display = 'none'} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
                </div>
                {alert && alert.type === 'danger' && <Alert type="danger">{alert.msg}</Alert>}
                <div className="form-grid">
                  <div className="field"><label>Nama *</label><input value={form.nama || ''} onChange={(e) => setForm({ ...form, nama: e.target.value })} required /></div>
                  <div className="field"><label>Telepon</label><input value={form.telepon || ''} onChange={(e) => setForm({ ...form, telepon: e.target.value })} /></div>
                  <div className="field"><label>NIK</label><input value={form.nik || ''} onChange={(e) => setForm({ ...form, nik: e.target.value })} /></div>
                  <div className="field"><label>Nomor SIM</label><input value={form.sim || ''} onChange={(e) => setForm({ ...form, sim: e.target.value })} /></div>
                  <div className="field span-2"><label>Tautan User Login</label>
                    <select value={form.user_id || ''} onChange={(e) => setForm({ ...form, user_id: e.target.value || null })}>
                      <option value="">— Tanpa user —</option>
                      {users.filter((u) => u.role === 'supir' || u.role === 'admin').map((u) => <option key={u.id} value={u.id}>{u.username} ({u.nama})</option>)}
                    </select>
                  </div>
                </div>
                <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => document.getElementById('supir-modal').style.display = 'none'}>Batal</button>
                  <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {tab === 'truk' && (
        <div>
          <div className="table-toolbar">
            {canAdd && <><button className="btn btn-secondary btn-sm" onClick={() => openImport('truk')}><Icon name="upload" size={13} />Import</button>
            <button className="btn btn-primary btn-sm" onClick={() => { openAdd({ kode_truk: '', nomor_polisi: '', kapasitas: '', status: 'tersedia' }); document.getElementById('truk-modal').style.display = 'flex'; }}>
              <Icon name="plus" size={13} />Tambah Truk</button></>}
            <div className="grow" /><span className="faint" style={{ fontSize: 12 }}>{truks.length} truk</span>
          </div>
          {tLoad ? <Spinner /> : !truks.length ? <div className="card"><EmptyState title="Belum ada truk" /></div> : (
            <div className="card">
              <div className="table-wrap"><table className="data-table">
                <thead><tr>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleTrukSort('kode_truk')}>Kode{trukSortKey === 'kode_truk' ? (trukSortDir === 'asc' ? ' ↑' : ' ↓') : ''}</th>
                  <th>Nomor Polisi</th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleTrukSort('kapasitas')}>Kapasitas{trukSortKey === 'kapasitas' ? (trukSortDir === 'asc' ? ' ↑' : ' ↓') : ''}</th>
                  <th>Supir Tetap</th><th>Kernet Tetap</th><th>Status</th><th>Aksi</th>
                </tr></thead>
                <tbody>{pagedTruks.map((t) => (
                  <tr key={t.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{t.kode_truk || '—'}</td>
                    <td><strong className="mono">{t.nomor_polisi}</strong></td>
                    <td>{(Number(t.kapasitas) || 0).toLocaleString('id-ID')} L</td>
                    <td>{t.supir_tetap || '—'}</td><td>{t.kernet_tetap || '—'}</td>
                    <td><StatusBadge status={t.status} /></td>
                    <td><div className="td-actions">
                      {canEdit && <button className="btn btn-secondary btn-sm" onClick={() => { setForm(t); document.getElementById('truk-modal').style.display = 'flex'; }}><Icon name="eye" size={12} />Edit</button>}
                      {canDelete && <button className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} onClick={() => deactivate(t, '/api/master/truk', tRefresh)}><Icon name="x" size={12} /></button>}
                      {!canEdit && !canDelete && <span className="faint" style={{ fontSize: 12 }}>—</span>}
                    </div></td>
                  </tr>
                ))}</tbody>
              </table></div>
              <Pagination {...trukPagerProps} label="truk" />
            </div>
          )}

          <div id="truk-modal" className="modal-overlay" onClick={(e) => { if (e.target.id === 'truk-modal') e.target.style.display = 'none'; }}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
              <form className="modal-body" onSubmit={(e) => save(e, '/api/master/truk')}>
                <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                  <h4>{form.id ? 'Edit Truk' : 'Tambah Truk'}</h4>
                  <button type="button" className="btn btn-ghost" onClick={() => document.getElementById('truk-modal').style.display = 'none'} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
                </div>
                {alert && alert.type === 'danger' && <Alert type="danger">{alert.msg}</Alert>}
                <div className="form-grid">
                  <div className="field"><label>Kode Truk <span className="req">*</span></label><input value={form.kode_truk || ''} onChange={(e) => setForm({ ...form, kode_truk: e.target.value })} placeholder="Contoh: TRK-0001" required /></div>
                  <div className="field"><label>Nomor Polisi *</label><input value={form.nomor_polisi || ''} onChange={(e) => setForm({ ...form, nomor_polisi: e.target.value })} placeholder="KT 1234 AB" required /></div>
                  <div className="field"><label>Kapasitas (L) *</label><input type="number" value={form.kapasitas || ''} onChange={(e) => setForm({ ...form, kapasitas: e.target.value })} required /></div>
                  <div className="field"><label>Supir Tetap</label><select value={form.supir_tetap_id || ''} onChange={(e) => setForm({ ...form, supir_tetap_id: e.target.value })}>
                    <option value="">— Tidak ada —</option>{supirs.map((s) => <option key={s.id} value={s.id}>{s.nama}</option>)}
                  </select></div>
                  <div className="field"><label>Kernet Tetap</label><select value={form.kernet_tetap_id || ''} onChange={(e) => setForm({ ...form, kernet_tetap_id: e.target.value })}>
                    <option value="">— Tidak ada —</option>{kernets.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
                  </select></div>
                  <div className="field"><label>Status</label><select value={form.status || 'tersedia'} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="tersedia">Tersedia</option><option value="bertugas">Bertugas</option><option value="istirahat">Istirahat</option><option value="perbaikan">Perbaikan</option>
                  </select></div>
                  <div className="field"><label>Keterangan</label><input value={form.keterangan || ''} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} /></div>
                </div>
                <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => document.getElementById('truk-modal').style.display = 'none'}>Batal</button>
                  <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {tab === 'kernet' && (
        <div>
          <div className="table-toolbar">
            {canAdd && <button className="btn btn-secondary btn-sm" onClick={() => openImport('kernet')}><Icon name="upload" size={13} />Import</button>}
            {canAdd && <button className="btn btn-primary btn-sm" onClick={() => { openAdd({}); document.getElementById('kernet-modal').style.display = 'flex'; }}>
              <Icon name="plus" size={13} />Tambah Kernet</button>}
            <div className="grow" /><span className="faint" style={{ fontSize: 12 }}>{kernets.length} kernet</span>
          </div>
          {kLoad ? <Spinner /> : !kernets.length ? <div className="card"><EmptyState title="Belum ada kernet" /></div> : (
            <div className="card">
              <div className="table-wrap"><table className="data-table">
                <thead><tr><th>Nama</th><th>NIK</th><th>Telepon</th><th>Akun Login</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>{pagedKernets.map((k) => (
                  <tr key={k.id}>
                    <td><strong>{k.nama}</strong></td><td className="mono">{k.nik || '—'}</td><td>{k.telepon || '—'}</td>
                    <td>{k.akun_username ? <span className="badge badge-info mono">@{k.akun_username}</span> : <span className="badge badge-neutral">Belum ada akun</span>}</td>
                    <td>{k.is_active === false ? <span className="badge badge-neutral">Nonaktif</span> : <span className="badge badge-success">Aktif</span>}</td>
                    <td><div className="td-actions">
                      <button className="btn btn-secondary btn-sm" onClick={() => { openAdd({}); setForm(k); document.getElementById('kernet-modal').style.display = 'flex'; }}><Icon name="eye" size={12} />Edit</button>
                      <button className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} onClick={() => deactivate(k, '/api/master/kernet', kRefresh)}><Icon name="x" size={12} /></button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table></div>
              <Pagination {...kernetPagerProps} label="kernet" />
            </div>
          )}
          <div id="kernet-modal" className="modal-overlay" onClick={(e) => { if (e.target.id === 'kernet-modal') e.target.style.display = 'none'; }}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <form className="modal-body" onSubmit={(e) => save(e, '/api/master/kernet')}>
                <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                  <h4>{form.id ? 'Edit Kernet' : 'Tambah Kernet'}</h4>
                  <button type="button" className="btn btn-ghost" onClick={() => document.getElementById('kernet-modal').style.display = 'none'} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
                </div>
                {alert && alert.type === 'danger' && <Alert type="danger">{alert.msg}</Alert>}
                <div className="form-grid">
                  <div className="field"><label>Nama *</label><input value={form.nama || ''} onChange={(e) => setForm({ ...form, nama: e.target.value })} required /></div>
                  <div className="field"><label>Telepon</label><input value={form.telepon || ''} onChange={(e) => setForm({ ...form, telepon: e.target.value })} /></div>
                  <div className="field"><label>NIK</label><input value={form.nik || ''} onChange={(e) => setForm({ ...form, nik: e.target.value })} /></div>
                </div>
                <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => document.getElementById('kernet-modal').style.display = 'none'}>Batal</button>
                  <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="modal-overlay open" onClick={() => setImportOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720 }}>
            <div className="modal-head">
              <h4>Import Data — {importTarget.charAt(0).toUpperCase() + importTarget.slice(1)}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setImportOpen(false)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <p className="faint" style={{ fontSize: 12, marginBottom: 12 }}>
                Preview {importRows.length} baris dari file. Header kolom harus sesuai field master. Baris yang gagal akan dilaporkan.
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