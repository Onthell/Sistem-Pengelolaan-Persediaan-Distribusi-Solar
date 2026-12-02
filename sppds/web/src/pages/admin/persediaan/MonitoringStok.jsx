import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useData, fmtNum, fmtDateTime } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState, KpiCard } from '../../../components/ui/common';
import { TankCard } from '../../../components/ui/TankCard';
import { Icon } from '../../../components/ui/Icon';

export default function MonitoringStok() {
  const { data, loading } = useData('/api/persediaan/monitoring-stok');
  const [selectedTank, setSelectedTank] = useState(null);

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat data stok" />;

  const s = data.summary || {};
  return (
    <div>
      <PageHead title="Monitoring Stok" subtitle="Status persediaan solar di seluruh tangki depo" />
      <div className="grid grid-4" style={{ marginBottom: 14 }}>
        <KpiCard label="Total Stok" value={`${fmtNum(s.total_stok)} L`} note={`dari kapasitas ${fmtNum(s.total_kapasitas)} L (${s.pct}%)`} icon="tank" tone="primary" />
        <KpiCard label="Tangki Normal" value={s.tangki_normal ?? 0} note="stok aman & cukup" icon="check" tone="success" />
        <KpiCard label="Waspada / Rendah" value={(s.tangki_waspada ?? 0) + (s.tangki_rendah ?? 0)} note="perlu re-stock segera" icon="warning" tone="warning" />
        <KpiCard label="Kosong" value={s.tangki_kosong ?? 0} note="tidak dapat melayani" icon="alert" tone="danger" />
      </div>

      {!data.tanks?.length ? <div className="card"><EmptyState title="Belum ada tangki" desc="Tambahkan tangki pada menu Jetty & Tangki." /></div> : (
        <div className="grid grid-4">
          {data.tanks.map((t) => (
            <div key={t.kode} style={{ cursor: 'pointer' }} onClick={() => setSelectedTank(t)}>
              <TankCard tank={t} />
              <div className="faint" style={{ fontSize: 10.5, textAlign: 'center', marginTop: 4 }}>Klik untuk riwayat transaksi</div>
            </div>
          ))}
        </div>
      )}

      {selectedTank && <TankHistoryModal tank={selectedTank} onClose={() => setSelectedTank(null)} />}
    </div>
  );
}

function TankHistoryModal({ tank, onClose }) {
  const { data, loading } = useData(`/api/persediaan/mutasi-stok?tangki_id=${tank.id}&limit=15`);
  const rows = data?.data || [];
  return (
    <div className="modal-overlay open" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 760 }}>
        <div className="modal-head">
          <h4>Riwayat Transaksi — {tank.kode}</h4>
          <button type="button" className="btn btn-ghost" onClick={onClose} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
            {tank.jenis_solar || '—'} · Stok saat ini {fmtNum(tank.stok_saat_ini)} L / {fmtNum(tank.kapasitas)} L
          </div>
          {loading ? <Spinner /> : !rows.length ? <EmptyState title="Belum ada transaksi" desc="Transaksi masuk/keluar akan muncul di sini." /> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Tanggal</th><th>Jenis</th><th>Jumlah (L)</th><th>Saldo Sebelum</th><th>Saldo Sesudah</th><th>Keterangan / Referensi</th></tr></thead>
                <tbody>{rows.map((m) => (
                  <tr key={m.id}>
                    <td>{fmtDateTime(m.tanggal)}</td>
                    <td><span className={`badge ${m.jenis === 'masuk' ? 'badge-success' : 'badge-danger'}`}>{m.jenis === 'masuk' ? 'Masuk' : 'Keluar'}</span></td>
                    <td className="mono">{fmtNum(m.jumlah)}</td>
                    <td className="mono">{fmtNum(m.saldo_sebelum)}</td>
                    <td className="mono">{fmtNum(m.saldo_sesudah)}</td>
                    <td style={{ maxWidth: 260, whiteSpace: 'normal', fontSize: 11.5 }}>
                      {m.jenis === 'keluar'
                        ? (m.truk_kode || m.truk_nopol || m.keterangan || '—')
                        : (m.penerimaan_nomor ? `Penerimaan ${m.penerimaan_nomor}` : (m.supplier || m.keterangan || '—'))}
                      {m.jenis === 'keluar' && m.customer ? <div className="faint">{m.customer}{m.lokasi ? ` · ${m.lokasi}` : ''}</div> : null}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
        <div className="modal-foot" style={{ justifyContent: 'space-between' }}>
          <Link to={`/admin/mutasi-stok?tangki_id=${tank.id}`} className="btn btn-secondary btn-sm" onClick={onClose}>Lihat semua di Distribusi Solar</Link>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}