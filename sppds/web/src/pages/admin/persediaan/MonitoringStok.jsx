import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useData, fmtNum, fmtDateTime } from '../../../hooks/useData';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';
import { PageHead, Spinner, EmptyState, KpiCard } from '../../../components/ui/common';
import { TankCard } from '../../../components/ui/TankCard';
import { Icon } from '../../../components/ui/Icon';
import { api } from '../../../api/client';

export default function MonitoringStok() {
  const { data, loading, refresh } = useData('/api/persediaan/monitoring-stok');
  const [selectedTank, setSelectedTank] = useState(null);

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat data stok" />;

  const s = data.summary || {};
  return (
    <div>
      <PageHead title="Monitoring Stok" subtitle="Status persediaan solar di seluruh tangki depo" />
      <div className="grid grid-4 kpi-grid" style={{ marginBottom: 14 }}>
        <KpiCard label="Total Stok" value={`${fmtNum(s.total_stok)} L`} note={`dari kapasitas ${fmtNum(s.total_kapasitas)} L (${s.pct}%)`} icon="tank" tone="primary" />
        <KpiCard label="Tangki Normal" value={s.tangki_normal ?? 0} note="stok aman & cukup" icon="check" tone="success" />
        <KpiCard label="Waspada / Rendah" value={(s.tangki_waspada ?? 0) + (s.tangki_rendah ?? 0)} note="perlu re-stock segera" icon="warning" tone="warning" />
        <KpiCard label="Kosong" value={s.tangki_kosong ?? 0} note="tidak dapat melayani" icon="alert" tone="danger" />
      </div>

      {!data.tanks?.length ? <div className="card"><EmptyState title="Belum ada tangki" desc="Tambahkan tangki pada menu Jetty & Tangki." /></div> : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
          {data.tanks.map((t) => (
            <div key={t.kode} style={{ cursor: 'pointer' }} onClick={() => setSelectedTank(t)}>
              <TankCard tank={t} />
              <div className="faint" style={{ fontSize: 10.5, textAlign: 'center', marginTop: 4 }}>Klik untuk riwayat transaksi</div>
            </div>
          ))}
        </div>
      )}

      {selectedTank && <TankHistoryModal tank={selectedTank} onClose={() => setSelectedTank(null)} onDone={() => { setSelectedTank(null); refresh(); }} />}
    </div>
  );
}

function TankHistoryModal({ tank, onClose, onDone }) {
  const { data, loading } = useData(`/api/persediaan/mutasi-stok?tangki_id=${tank.id}&limit=15`);
  const [showKoreksi, setShowKoreksi] = useState(false);
  const [koreksi, setKoreksi] = useState({ jenis: 'masuk', jumlah: '', alasan: '' });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const rows = data?.data || [];
  const { paged: pagedRows, pagerProps } = usePagination(rows, { perPage: 25 });

  const submitKoreksi = async (e) => {
    e.preventDefault();
    setErr('');
    const jumlah = Number(koreksi.jumlah);
    if (!Number.isFinite(jumlah) || jumlah <= 0) { setErr('Jumlah koreksi harus lebih besar dari 0.'); return; }
    if (!String(koreksi.alasan || '').trim() || String(koreksi.alasan).trim().length < 5) { setErr('Alasan koreksi wajib diisi (minimal 5 karakter).'); return; }
    setSaving(true);
    try {
      await api.post('/api/persediaan/koreksi-stok', {
        tangki_id: tank.id,
        jenis: koreksi.jenis,
        jumlah,
        alasan: koreksi.alasan.trim(),
      });
      onDone?.();
    } catch (e2) {
      setErr(e2.message || 'Gagal menyimpan koreksi stok.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay open" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 760 }}>
        <div className="modal-head">
          <h4>Riwayat Transaksi - {tank.kode}</h4>
          <button type="button" className="btn btn-ghost" onClick={onClose} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
            {tank.jenis_solar || '-'} | Stok saat ini {fmtNum(tank.stok_saat_ini)} L / {fmtNum(tank.kapasitas)} L
          </div>

          {showKoreksi && (
            <form onSubmit={submitKoreksi} style={{ marginBottom: 14, padding: 12, border: '1px solid var(--line)', borderRadius: 10, background: 'var(--bg-subtle, #fafafa)' }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>Koreksi Stok Manual</div>
              <div className="faint" style={{ fontSize: 12, marginBottom: 10 }}>Koreksi akan membuat mutasi baru (riwayat lama tidak dihapus) dan tercatat di audit.</div>
              {err && <div className="alert alert-danger" style={{ marginBottom: 10 }}>{err}</div>}
              <div className="form-grid">
                <div className="field">
                  <label>Jenis Koreksi</label>
                  <select value={koreksi.jenis} onChange={(e) => setKoreksi({ ...koreksi, jenis: e.target.value })}>
                    <option value="masuk">Tambah stok (masuk)</option>
                    <option value="keluar">Kurangi stok (keluar)</option>
                  </select>
                </div>
                <div className="field">
                  <label>Jumlah (L) *</label>
                  <input type="number" min="1" step="any" value={koreksi.jumlah} onChange={(e) => setKoreksi({ ...koreksi, jumlah: e.target.value })} required />
                </div>
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label>Alasan Koreksi *</label>
                  <textarea value={koreksi.alasan} onChange={(e) => setKoreksi({ ...koreksi, alasan: e.target.value })} placeholder="Contoh: hasil sounding fisik berbeda dari sistem" required />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setShowKoreksi(false); setErr(''); }} disabled={saving}>Batal</button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Koreksi'}</button>
              </div>
            </form>
          )}

          {loading ? <Spinner /> : !rows.length ? <EmptyState title="Belum ada transaksi" desc="Transaksi masuk/keluar akan muncul di sini." /> : (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Tanggal</th><th>Jenis</th><th>Jumlah (L)</th><th>Saldo Sebelum</th><th>Saldo Sesudah</th><th>Keterangan / Referensi</th></tr></thead>
                  <tbody>{pagedRows.map((m) => (
                    <tr key={m.id}>
                      <td>{fmtDateTime(m.tanggal)}</td>
                      <td><span className={`badge ${m.jenis === 'masuk' ? 'badge-success' : 'badge-danger'}`}>{m.jenis === 'masuk' ? 'Masuk' : 'Keluar'}</span></td>
                      <td className="mono">{fmtNum(m.jumlah)}</td>
                      <td className="mono">{fmtNum(m.saldo_sebelum)}</td>
                      <td className="mono">{fmtNum(m.saldo_sesudah)}</td>
                      <td style={{ maxWidth: 260, whiteSpace: 'normal', fontSize: 11.5 }}>
                        {m.referensi_tipe === 'koreksi_stok' ? (m.keterangan || 'Koreksi stok') :
                          (m.jenis === 'keluar'
                            ? (m.truk_kode || m.truk_nopol || m.keterangan || '-')
                            : (m.penerimaan_nomor ? `Penerimaan ${m.penerimaan_nomor}` : (m.supplier || m.keterangan || '-')))}
                        {m.jenis === 'keluar' && m.customer ? <div className="faint">{m.customer}{m.lokasi ? ` - ${m.lokasi}` : ''}</div> : null}
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <Pagination {...pagerProps} label="transaksi" />
            </>
          )}
        </div>
        <div className="modal-foot" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to={`/admin/mutasi-stok?tangki_id=${tank.id}`} className="btn btn-secondary btn-sm" onClick={onClose}>Lihat semua di Distribusi Solar</Link>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowKoreksi((v) => !v)}>{showKoreksi ? 'Tutup Form Koreksi' : 'Koreksi Stok'}</button>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}
