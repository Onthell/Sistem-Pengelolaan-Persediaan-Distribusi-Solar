import { useState } from 'react';
import { useData, useMutate, fmtDate, fmtDateTime } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../../components/ui/common';
import { Icon } from '../../../components/ui/Icon';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin Kantor' },
  { value: 'pimpinan', label: 'Pimpinan / Manajer' },
  { value: 'kapten', label: 'Kapten Kapal' },
  { value: 'jetty', label: 'Petugas Jetty' },
  { value: 'supir', label: 'Supir Truk' },
  { value: 'kernet', label: 'Kernet' },
];

export default function MasterUser() {
  const { data, loading, refresh } = useData('/api/master/users');
  const { busy, run } = useMutate();
  const [alert, setAlert] = useState(null);
  const [modal, setModal] = useState(''); // '', 'add', 'edit', 'reset'
  const [form, setForm] = useState({ username: '', nama: '', role: 'admin', telepon: '', password: '' });
  const [resetId, setResetId] = useState(null);
  const [resetPass, setResetPass] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [sessUser, setSessUser] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [sessLoading, setSessLoading] = useState(false);

  const openSessions = async (u) => {
    setSessUser(u); setSessLoading(true); setSessions([]);
    try { const r = await run('get', `/api/master/users/${u.id}/sessions`); setSessions(r?.data || []); }
    catch (err) { setAlert({ type: 'danger', msg: err.message }); }
    finally { setSessLoading(false); }
  };
  const revokeAllSessions = async (u) => {
    if (!confirm(`Cabut semua sesi perangkat untuk ${u.username}?`)) return;
    try { await run('post', `/api/master/users/${u.id}/sessions/revoke-all`, {}); setAlert({ type:'success', msg:'Semua sesi dicabut.' }); if(sessUser?.id===u.id) openSessions(u); }
    catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };
  const revokeOneSession = async (u, sid) => {
    try { await run('del', `/api/master/users/${u.id}/sessions/${sid}`); openSessions(u); }
    catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const users = data?.data || [];
  const filteredUsers = roleFilter ? users.filter((u) => u.role === roleFilter) : users;
  const { paged: pagedUsers, pagerProps: userPagerProps } = usePagination(filteredUsers, { perPage: 25, resetKey: roleFilter });
  const { paged: pagedSessions, pagerProps: sessionPagerProps } = usePagination(sessions, { perPage: 10, resetKey: sessUser?.id });

  const save = async (e) => {
    e.preventDefault();
    try {
      if (modal === 'add') await run('post', '/api/master/users', form);
      else await run('put', `/api/master/users/${form.id}`, form);
      setModal(''); setAlert({ type: 'success', msg: modal === 'add' ? 'Pengguna ditambahkan.' : 'Pengguna diperbarui.' });
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const doReset = async (e) => {
    e.preventDefault();
    try {
      await run('put', `/api/master/users/${resetId}/password`, { password_baru: resetPass });
      setModal(''); setResetPass(''); setAlert({ type: 'success', msg: 'Password berhasil direset.' });
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const deactivate = async (u) => {
    if (!confirm(`Nonaktifkan akun ${u.username}?`)) return;
    try { await run('del', `/api/master/users/${u.id}`); refresh(); } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const activate = async (u) => {
    try {
      const res = await run('put', `/api/master/users/${u.id}/activate`, {});
      setAlert({ type: 'success', msg: res?.message || `Akun ${u.username} diaktifkan.` });
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const deletePermanent = async (u) => {
    const ok = confirm(
      `Hapus permanen akun ${u.username}?\n\n` +
      `Aksi ini tidak bisa dibatalkan. ` +
      `Jika akun sudah memiliki riwayat data, penghapusan akan ditolak dan Anda bisa gunakan Nonaktifkan.`
    );
    if (!ok) return;
    try {
      const res = await run('del', `/api/master/users/${u.id}/permanent`);
      setAlert({ type: 'success', msg: res?.message || `Akun ${u.username} dihapus permanen.` });
      refresh();
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    }
  };

  return (
    <div>
      <PageHead title="Pengguna" subtitle="Akun login seluruh role di sistem SPPDS"
        actions={[<button key="add" className="btn btn-primary" onClick={() => { setForm({ username: '', nama: '', role: 'admin', telepon: '', password: '' }); setModal('add'); setAlert(null); }}><Icon name="plus" size={14} />Tambah Pengguna</button>]} />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}

      {loading ? <Spinner /> : !users.length ? <div className="card"><EmptyState title="Belum ada pengguna" /></div> : (
        <div className="card">
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label className="faint" style={{ fontSize: 12 }}>Filter role</label>
            <select className="select-filter" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} style={{ minWidth: 180 }}>
              <option value="">Semua Role</option>
              {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
            <span className="faint" style={{ fontSize: 12 }}>{filteredUsers.length} pengguna</span>
          </div>
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Username</th><th>Nama</th><th>Role</th><th>Telepon</th><th>Sesi Aktif</th><th>Terdaftar</th><th>Aksi</th></tr></thead>
            <tbody>{pagedUsers.map((u) => (
              <tr key={u.id}>
                <td><strong className="mono">{u.username}</strong></td>
                <td>{u.nama}</td>
                <td><span className="badge badge-info">{ROLE_OPTIONS.find((r) => r.value === u.role)?.label || u.role}</span></td>
                <td>{u.telepon || '—'}</td>
                <td><span className="badge badge-info">{u.active_sessions || 0}</span></td>
                <td>{fmtDate(u.created_at)}</td>
                <td><div className="td-actions">
                  <button className="btn btn-secondary btn-sm" onClick={() => { setForm({ ...u, password: '' }); setModal('edit'); }}><Icon name="eye" size={12} />Edit</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => openSessions(u)} title="Lihat/cabut sesi perangkat"><Icon name="shield" size={12} />Sesi</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => { setResetId(u.id); setModal('reset'); }}><Icon name="key" size={12} />Reset Pass</button>
                  {u.is_active ? (
                    <button className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} onClick={() => deactivate(u)} title="Nonaktifkan akun"><Icon name="x" size={12} />Nonaktifkan</button>
                  ) : (
                    <button className="btn btn-secondary btn-sm" style={{ color: 'var(--success, #16a34a)' }} onClick={() => activate(u)} title="Aktifkan akun"><Icon name="check" size={12} />Aktifkan</button>
                  )}
                  <button className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} onClick={() => deletePermanent(u)} title="Hapus permanen akun"><Icon name="trash" size={12} />Hapus</button>
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
          <Pagination {...userPagerProps} label="akun" />
        </div>
      )}

      {(modal === 'add' || modal === 'edit') && (
        <div className="modal-overlay open" onClick={() => setModal('')}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 540 }}>
            <form className="modal-body" onSubmit={save}>
              <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                <h4>{modal === 'add' ? 'Tambah Pengguna' : 'Edit Pengguna'}</h4>
                <button type="button" className="btn btn-ghost" onClick={() => setModal('')} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              <div className="form-grid">
                <div className="field"><label>Username *</label><input value={form.username || ''} onChange={(e) => setForm({ ...form, username: e.target.value })} required /></div>
                <div className="field"><label>Nama Lengkap *</label><input value={form.nama || ''} onChange={(e) => setForm({ ...form, nama: e.target.value })} required /></div>
                <div className="field"><label>Role *</label><select value={form.role || 'admin'} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select></div>
                <div className="field"><label>Telepon</label><input value={form.telepon || ''} onChange={(e) => setForm({ ...form, telepon: e.target.value })} /></div>
                {modal === 'add' && <div className="field span-2"><label>Password Awal *</label><input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required placeholder="minimal 6 karakter" /></div>}
              </div>
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModal('')}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === 'reset' && (
        <div className="modal-overlay open" onClick={() => setModal('')}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <form className="modal-body" onSubmit={doReset}>
              <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                <h4>Reset Password</h4>
                <button type="button" className="btn btn-ghost" onClick={() => setModal('')} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              <div className="field"><label>Password Baru *</label><input type="password" value={resetPass} onChange={(e) => setResetPass(e.target.value)} required placeholder="minimal 6 karakter" /></div>
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModal('')}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Reset'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {sessUser && (
        <div className="modal-overlay open" onClick={() => setSessUser(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div className="modal-head">
              <h4>Sesi Perangkat — {sessUser.username}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setSessUser(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              {sessLoading ? <Spinner /> : sessions.length === 0 ? (
                <div className="faint" style={{ padding: '12px 0' }}>Tidak ada sesi aktif.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Perangkat</th><th>IP</th><th>Terakhir Aktif</th><th>Aksi</th></tr></thead>
                    <tbody>
                      {pagedSessions.map((s) => (
                        <tr key={s.id}>
                          <td>{s.user_agent || s.device_label || 'Browser'}</td>
                          <td className="mono">{s.ip_address || '-'}</td>
                          <td>{fmtDate(s.last_seen_at || s.created_at)}</td>
                          <td><button type="button" className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} onClick={() => revokeOneSession(sessUser, s.id)}>Cabut</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {sessions.length > 0 && !sessLoading && (
                <Pagination {...sessionPagerProps} perPageOptions={[10, 25, 50, 100]} label="sesi" />
              )}
              <div className="modal-foot" style={{ margin: '16px -16px -16px', justifyContent: 'space-between' }}>
                {sessions.length > 0 ? (
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => revokeAllSessions(sessUser)}>Cabut Semua Sesi</button>
                ) : <div />}
                <button type="button" className="btn btn-secondary" onClick={() => setSessUser(null)}>Tutup</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}