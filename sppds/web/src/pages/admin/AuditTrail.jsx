import { useState } from 'react';
import { useData, fmtDateTime } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { Icon } from '../../components/ui/Icon';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

const TIPE = [
  { key: '', label: 'Semua Aktivitas' },
  { key: 'login', label: 'Login' },
  { key: 'master', label: 'Perubahan Data Master' },
  { key: 'transaksi', label: 'Transaksi' },
  { key: 'laporan', label: 'Laporan' },
  { key: 'akses', label: 'Perubahan Hak Akses' },
  { key: 'sistem', label: 'Pengaturan Sistem' },
];

const AKSI = [
  { key: '', label: 'Semua Aksi' },
  { key: 'login', label: 'Login' },
  { key: 'tambah', label: 'Tambah' },
  { key: 'ubah', label: 'Ubah' },
  { key: 'hapus', label: 'Hapus' },
  { key: 'status', label: 'Ubah Status' },
  { key: 'cetak', label: 'Cetak' },
  { key: 'restore', label: 'Restore' },
  { key: 'koreksi', label: 'Koreksi' },
  { key: 'forgot_password', label: 'Minta Reset Password' },
  { key: 'reset_password', label: 'Reset Password' },
];

const TIPE_BADGE = { login: 'info', master: 'warning', transaksi: 'primary', laporan: 'success', akses: 'danger', sistem: 'warning' };
const TIPE_LABEL = { login: 'Login', master: 'Data Master', transaksi: 'Transaksi', laporan: 'Laporan', akses: 'Hak Akses', sistem: 'Sistem' };
const AKSI_LABEL = { login: 'Login', tambah: 'Tambah', ubah: 'Ubah', hapus: 'Hapus', status: 'Ubah Status', cetak: 'Cetak', restore: 'Restore', koreksi: 'Koreksi', forgot_password: 'Minta Reset Password', reset_password: 'Reset Password' };

function ringkas(detail) {
  if (!detail) return '-';
  if (Array.isArray(detail.kolom_berubah) && detail.kolom_berubah.length) return 'Kolom berubah: ' + detail.kolom_berubah.join(', ');
  if (detail.alasan) return detail.alasan;
  if (detail.path) return detail.path;
  if (detail.filter) return 'Filter: ' + JSON.stringify(detail.filter);
  if (detail.sesudah && typeof detail.sesudah === 'object') {
    const keys = Object.keys(detail.sesudah).filter((k) => !['id', 'created_at', 'updated_at'].includes(k));
    return keys.length ? 'Field: ' + keys.slice(0, 6).join(', ') : '-';
  }
  return '-';
}

export default function AuditTrail() {
  const [tipe, setTipe] = useState('');
  const [aksi, setAksi] = useState('');
  const [awal, setAwal] = useState('');
  const [akhir, setAkhir] = useState('');
  const [user, setUser] = useState('');
  const [sukses, setSukses] = useState('');
  const [search, setSearch] = useState('');
  const [sensitive, setSensitive] = useState(false);
  const [q, setQ] = useState({ tipe: '', aksi: '', awal: '', akhir: '', user: '', sukses: '', search: '', sensitive: false });
  const [detail, setDetail] = useState(null);

  const params = new URLSearchParams();
  if (q.tipe) params.set('tipe', q.tipe);
  if (q.aksi) params.set('aksi', q.aksi);
  if (q.awal) params.set('tanggal_awal', q.awal);
  if (q.akhir) params.set('tanggal_akhir', q.akhir);
  if (q.user) params.set('user', q.user);
  if (q.sukses) params.set('sukses', q.sukses);
  if (q.search) params.set('search', q.search);
  if (q.sensitive) params.set('sensitive', '1');
  const url = `/api/audit?${params.toString()}`;
  const { data, loading, error } = useData(url, [q.tipe, q.aksi, q.awal, q.akhir, q.user, q.sukses, q.search, q.sensitive]);
  const rows = data?.data || [];
  const { paged: pagedRows, pagerProps } = usePagination(rows, {
    perPage: 25,
    resetKey: `${q.tipe}|${q.aksi}|${q.awal}|${q.akhir}|${q.user}|${q.sukses}|${q.search}|${q.sensitive}`,
  });

  const terapkan = (e) => { e.preventDefault(); setQ({ tipe, aksi, awal, akhir, user, sukses, search, sensitive }); };
  const reset = () => {
    setTipe(''); setAksi(''); setAwal(''); setAkhir(''); setUser(''); setSukses(''); setSearch(''); setSensitive(false);
    setQ({ tipe: '', aksi: '', awal: '', akhir: '', user: '', sukses: '', search: '', sensitive: false });
  };

  const exportCsv = () => {
    const header = ['Waktu','Pengguna','Username','Role','Jenis','Aksi','Target','Status Dari','Status Ke','Detail','IP','Hasil'];
    const esc = (v) => {
      const s = v == null ? '' : String(v);
      return /[",\n;]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s;
    };
    const lines = [header.join(',')].concat(rows.map((r) => [
      r.waktu ? new Date(r.waktu).toLocaleString('id-ID') : '',
      r.pengguna || r.user_nama || '',
      r.username || '',
      r.role || '',
      TIPE_LABEL[r.tipe] || r.tipe || '',
      AKSI_LABEL[r.aksi] || r.aksi || '',
      r.target || '',
      r.status_from || '',
      r.status_to || '',
      ringkas(r.detail),
      r.ip || '',
      r.sukses === false ? 'Gagal' : 'Berhasil',
    ].map(esc).join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'audit-trail-' + new Date().toISOString().slice(0,10) + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div>
      <PageHead title="Log Aktivitas" subtitle="Audit trail - catatan login, perubahan data master, transaksi, dan cetak laporan (read-only)" />

      <form className="card card-pad no-print" onSubmit={terapkan} style={{ marginBottom: 14 }}>
        <div className="form-grid">
          <div className="field">
            <label>Jenis Aktivitas</label>
            <select value={tipe} onChange={(e) => setTipe(e.target.value)}>
              {TIPE.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Aksi</label>
            <select value={aksi} onChange={(e) => setAksi(e.target.value)}>
              {AKSI.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
          </div>
          <div className="field"><label>Tanggal Awal</label><input type="date" value={awal} onChange={(e) => setAwal(e.target.value)} /></div>
          <div className="field"><label>Tanggal Akhir</label><input type="date" value={akhir} onChange={(e) => setAkhir(e.target.value)} /></div>
          <div className="field"><label>User (nama/username)</label><input placeholder="Cari user..." value={user} onChange={(e) => setUser(e.target.value)} /></div>
          <div className="field">
            <label>Status</label>
            <select value={sukses} onChange={(e) => setSukses(e.target.value)}>
              <option value="">Semua</option>
              <option value="1">Berhasil</option>
              <option value="0">Gagal</option>
            </select>
          </div>
          <div className="field span-2"><label>Kata kunci</label><input placeholder="Target/detail/aksi..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div className="field" style={{ display:'flex', alignItems:'flex-end' }}>
            <label style={{ display:'flex', gap:8, alignItems:'center', cursor:'pointer', marginBottom:8 }}>
              <input type="checkbox" checked={sensitive} onChange={(e) => setSensitive(e.target.checked)} />
              <span>Aksi sensitif saja</span>
            </label>
          </div>
        </div>
        <div className="modal-foot" style={{ margin: '14px -18px -18px', padding: '0 18px 4px' }}>
          <button type="button" className="btn btn-secondary" onClick={reset}>Reset</button>
          <button type="button" className="btn btn-secondary" onClick={exportCsv} disabled={!rows.length}><Icon name="download" size={14} /> Export CSV</button>
          <button className="btn btn-primary" style={{ marginLeft: 'auto' }}><Icon name="search" size={14} /> Tampilkan</button>
        </div>
      </form>

      {error && <Alert type="danger">{error}</Alert>}

      {loading ? <Spinner /> : !rows.length ? (
        <div className="card"><EmptyState title="Belum ada catatan aktivitas" desc="Log akan terisi otomatis saat pengguna melakukan aktivitas di sistem." /></div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Waktu</th><th>Pengguna</th><th>Jenis</th><th>Aksi</th><th>Target</th><th>Detail</th><th>IP</th><th>Status</th></tr>
              </thead>
              <tbody>
                {pagedRows.map((r) => (
                  <tr key={r.id}>
                    <td className="mono" style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.waktu)}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.pengguna || r.user_nama || '-'}</div>
                      <div className="faint" style={{ fontSize: 11 }}>{r.username || ''}{r.role ? ` - ${r.role}` : ''}</div>
                    </td>
                    <td><span className={`badge badge-${TIPE_BADGE[r.tipe] || 'info'}`}>{TIPE_LABEL[r.tipe] || r.tipe}</span></td>
                    <td>{AKSI_LABEL[r.aksi] || r.aksi}</td>
                    <td>{r.target || '-'}</td>
                    <td style={{ maxWidth: 260 }}>
                      {(r.status_from || r.status_to) ? <div style={{ fontSize: 12, fontWeight: 600 }}>{r.status_from || '-'} {'->'} {r.status_to || '-'}</div> : null}
                      <span className="faint" style={{ fontSize: 12 }}>{ringkas(r.detail)}</span>
                      {r.detail ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetail(r)} title="Lihat detail">lihat</button> : null}
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>{r.ip || '-'}</td>
                    <td>{r.sukses ? <span className="badge badge-success">Berhasil</span> : <span className="badge badge-danger">Gagal</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...pagerProps} label="catatan" />
          <div className="faint" style={{ fontSize: 12, padding: '8px 2px' }}>{rows.length} catatan - log tidak dapat diubah atau dihapus.</div>
        </div>
      )}

      {detail && (
        <div className="modal-overlay open" onClick={() => setDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div className="modal-head">
              <h4>Detail Aktivitas</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="stat-row"><span className="k">Waktu</span><strong>{fmtDateTime(detail.waktu)}</strong></div>
              <div className="stat-row"><span className="k">Pengguna</span><strong>{detail.pengguna || detail.user_nama || '-'}</strong></div>
              <div className="stat-row"><span className="k">Aktivitas</span><strong>{TIPE_LABEL[detail.tipe] || detail.tipe} - {AKSI_LABEL[detail.aksi] || detail.aksi}</strong></div>
              <div className="stat-row"><span className="k">Target</span><strong>{detail.target || '-'}</strong></div>
              {(detail.status_from || detail.status_to) && <div className="stat-row"><span className="k">Status</span><strong>{detail.status_from || '-'} {'->'} {detail.status_to || '-'}</strong></div>}
              {detail.ref_type && <div className="stat-row"><span className="k">Referensi</span><strong className="mono">{detail.ref_type}{detail.ref_id ? ` - ${detail.ref_id}` : ''}</strong></div>}
              <div className="stat-row"><span className="k">IP</span><strong className="mono">{detail.ip || '-'}</strong></div>
              <pre style={{ background: 'var(--n-50)', borderRadius: 8, padding: 12, marginTop: 10, fontSize: 12, overflow: 'auto', maxHeight: 320 }}>
                {JSON.stringify(detail.detail, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
