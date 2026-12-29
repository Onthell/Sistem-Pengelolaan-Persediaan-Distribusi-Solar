import { useState } from 'react';
import { useData, useMutate, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { Icon } from '../../components/ui/Icon';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin Kantor' },
  { value: 'pimpinan', label: 'Pimpinan / Manajer' },
  { value: 'kapten', label: 'Kapten Kapal' },
  { value: 'jetty', label: 'Petugas Jetty' },
  { value: 'supir', label: 'Supir Truk' },
  { value: 'kernet', label: 'Kernet' },
];

const STATUS_META = {
  pending: { label: 'Pending', cls: 'badge-warning' },
  approved: { label: 'Disetujui', cls: 'badge-success' },
  rejected: { label: 'Ditolak', cls: 'badge-danger' },
};

function roleLabel(role) {
  return ROLE_OPTIONS.find((r) => r.value === role)?.label || role || '-';
}

export default function AccountRequests() {
  const [status, setStatus] = useState('pending');
  const [search, setSearch] = useState('');
  const qs = new URLSearchParams();
  if (status) qs.set('status', status);
  if (search.trim()) qs.set('search', search.trim());
  const url = `/api/account-requests${qs.toString() ? `?${qs.toString()}` : ''}`;

  const { data, loading, refresh } = useData(url);
  const { busy, run } = useMutate();
  const [alert, setAlert] = useState(null);
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState(''); // 'approve' | 'reject'
  const [form, setForm] = useState({});

  const rows = data?.data || [];
  const { paged: pagedRows, pagerProps } = usePagination(rows, { perPage: 25, resetKey: `${status}|${search}` });

  const openReview = (row, nextMode) => {
    setSelected(row);
    setMode(nextMode);
    setAlert(null);
    setForm({
      nama: row.nama || '',
      username: row.username_requested || '',
      role: row.role_requested || 'admin',
      telepon: row.telepon || '',
      email: row.email || '',
      catatan_admin: '',
    });
  };

  const closeModal = () => {
    if (busy) return;
    setSelected(null);
    setMode('');
  };

  const submitReview = async (e) => {
    e.preventDefault();
    if (!selected) return;
    try {
      const endpoint = `/api/account-requests/${selected.id}/${mode === 'approve' ? 'approve' : 'reject'}`;
      const payload = mode === 'approve'
        ? {
            nama: form.nama,
            username: form.username,
            role: form.role,
            telepon: form.telepon,
            email: form.email,
            catatan_admin: form.catatan_admin,
          }
        : { catatan_admin: form.catatan_admin };

      const res = await run('put', endpoint, payload);
      const emailNote = res?.emailSent
        ? ' Email notifikasi berhasil dikirim.'
        : (res?.emailWarning ? ` Email notifikasi gagal: ${res.emailWarning}` : '');
      setAlert({
        type: res?.emailSent === false ? 'warning' : 'success',
        msg: `${res?.message || (mode === 'approve' ? 'Permintaan disetujui.' : 'Permintaan ditolak.')}${emailNote}`,
      });
      closeModal();
      refresh();
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    }
  };

  return (
    <div>
      <PageHead
        title="Permintaan Akun"
        subtitle="Tinjau permintaan akun self-service dari pengguna baru"
      />
      {alert && <Alert type={alert.type}>{alert.msg}</Alert>}

      <div className="card">
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="faint" style={{ fontSize: 12 }}>Status</label>
          <select className="select-filter" value={status} onChange={(e) => setStatus(e.target.value)} style={{ minWidth: 160 }}>
            <option value="">Semua</option>
            <option value="pending">Pending</option>
            <option value="approved">Disetujui</option>
            <option value="rejected">Ditolak</option>
          </select>
          <input
            className="select-filter"
            style={{ minWidth: 220 }}
            placeholder="Cari nama / username / email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span className="faint" style={{ fontSize: 12 }}>{rows.length} permintaan</span>
        </div>

        {loading ? <Spinner /> : !rows.length ? (
          <EmptyState title="Tidak ada permintaan akun" desc={status === 'pending' ? 'Belum ada permintaan akun yang menunggu peninjauan.' : 'Tidak ada data untuk filter ini.'} />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pemohon</th>
                  <th>Username Diminta</th>
                  <th>Role</th>
                  <th>Email</th>
                  <th>Diajukan</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((r) => {
                  const st = STATUS_META[r.status] || { label: r.status, cls: 'badge-info' };
                  return (
                    <tr key={r.id}>
                      <td>
                        <strong>{r.nama}</strong>
                        {r.telepon && <div className="faint" style={{ fontSize: 12 }}>{r.telepon}</div>}
                      </td>
                      <td><span className="mono">{r.username_requested}</span></td>
                      <td><span className="badge badge-info">{roleLabel(r.role_requested)}</span></td>
                      <td>{r.email || '-'}</td>
                      <td>{fmtDate(r.created_at)}</td>
                      <td><span className={`badge ${st.cls}`}>{st.label}</span></td>
                      <td>
                        <div className="td-actions">
                          {r.status === 'pending' ? (
                            <>
                              <button className="btn btn-primary btn-sm" onClick={() => openReview(r, 'approve')}>
                                <Icon name="check" size={12} />Setujui
                              </button>
                              <button className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} onClick={() => openReview(r, 'reject')}>
                                <Icon name="x" size={12} />Tolak
                              </button>
                            </>
                          ) : (
                            <button className="btn btn-secondary btn-sm" onClick={() => { setSelected(r); setMode('detail'); }}>
                              <Icon name="eye" size={12} />Detail
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && rows.length > 0 && <Pagination {...pagerProps} label="permintaan" />}
      </div>

      {selected && mode && (
        <div className="modal-overlay open" onClick={closeModal}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
            <form className="modal-body" onSubmit={submitReview}>
              <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                <h4>
                  {mode === 'approve' ? 'Setujui Permintaan Akun' : mode === 'reject' ? 'Tolak Permintaan Akun' : 'Detail Permintaan Akun'}
                </h4>
                <button type="button" className="btn btn-ghost" onClick={closeModal} style={{ padding: 4 }}>
                  <Icon name="x" size={16} />
                </button>
              </div>

              {mode === 'detail' ? (
                <div style={{ display: 'grid', gap: 8, fontSize: 14 }}>
                  <div><span className="faint">Nama:</span> <strong>{selected.nama}</strong></div>
                  <div><span className="faint">Username:</span> <span className="mono">{selected.username_requested}</span></div>
                  <div><span className="faint">Role:</span> {roleLabel(selected.role_requested)}</div>
                  <div><span className="faint">Email:</span> {selected.email || '-'}</div>
                  <div><span className="faint">Telepon:</span> {selected.telepon || '-'}</div>
                  <div><span className="faint">Status:</span> {(STATUS_META[selected.status]?.label) || selected.status}</div>
                  <div><span className="faint">Catatan pemohon:</span> {selected.catatan || '-'}</div>
                  <div><span className="faint">Catatan admin:</span> {selected.catatan_admin || '-'}</div>
                  <div><span className="faint">Ditinjau:</span> {selected.reviewed_at ? fmtDate(selected.reviewed_at) : '-'}</div>
                </div>
              ) : (
                <>
                  {mode === 'approve' ? (
                    <div className="form-grid">
                      <div className="field"><label>Nama Lengkap *</label><input value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} required /></div>
                      <div className="field"><label>Username *</label><input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required /></div>
                      <div className="field"><label>Role *</label>
                        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                          {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                        </select>
                      </div>
                      <div className="field"><label>Telepon</label><input value={form.telepon} onChange={(e) => setForm({ ...form, telepon: e.target.value })} /></div>
                      <div className="field span-2"><label>Email Notifikasi *</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
                      <div className="field span-2"><label>Catatan Admin (opsional)</label><textarea rows={3} value={form.catatan_admin} onChange={(e) => setForm({ ...form, catatan_admin: e.target.value })} placeholder="Catatan untuk pemohon (akan ikut di email)" /></div>
                    </div>
                  ) : (
                    <div className="form-grid">
                      <div className="field span-2">
                        <div style={{ marginBottom: 10, fontSize: 14 }}>
                          Menolak permintaan akun <strong>{selected.nama}</strong> (<span className="mono">{selected.username_requested}</span>).
                        </div>
                        <label>Alasan / Catatan Admin (opsional)</label>
                        <textarea rows={4} value={form.catatan_admin} onChange={(e) => setForm({ ...form, catatan_admin: e.target.value })} placeholder="Contoh: data belum lengkap, hubungi admin kantor" />
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={closeModal} disabled={busy}>Tutup</button>
                {mode === 'approve' && (
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy ? 'Memproses...' : 'Setujui & Buat Akun'}
                  </button>
                )}
                {mode === 'reject' && (
                  <button type="submit" className="btn btn-primary" style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }} disabled={busy}>
                    {busy ? 'Memproses...' : 'Tolak Permintaan'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
