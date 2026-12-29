import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, KpiCard, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Link } from 'react-router-dom';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

export default function KernetDashboard() {
  const { data, loading } = useData('/api/dashboard/kernet');
  const tugas = data?.tugas || [];
  const tugasPager = usePagination(tugas, { perPage: 10 });
  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat dashboard" />;

  const r = data.ringkasan || { aktif: 0, belum_bukti: 0, selesai: 0 };

  return (
    <div>
      <PageHead title="Dashboard Kernet" subtitle="Tugas pendamping pengiriman SPJ yang ditugaskan kepada Anda" />
      {data.profil_kernet === false && (
        <div className="alert alert-warning" style={{ marginBottom: 14 }}>
          Data master kernet untuk akun ini belum tersedia. Hubungi Admin Kantor agar akun Anda ditautkan ke data kernet.
        </div>
      )}
      <div className="grid grid-3 kpi-grid" style={{ marginBottom: 14 }}>
        <KpiCard label="Tugas Aktif" value={r.aktif ?? tugas.length} note="SPJ belum selesai" icon="delivery" tone="primary" />
        <KpiCard label="Belum Ada Bukti" value={r.belum_bukti ?? 0} note="surat tugas belum diunggah" icon="upload" tone="warning" />
        <KpiCard label="Selesai" value={r.selesai ?? 0} note="total tugas selesai" icon="check" tone="success" />
      </div>

      <div className="card card-pad">
        <div className="card-head">
          <div>
            <h3>Tugas Aktif</h3>
            <div className="desc">Tunggu surat tugas dicetak Admin Kantor, minta tanda tangan Supir & Kernet, lalu unggah bukti keberangkatan.</div>
          </div>
          <Link to="/kernet/tugas" className="btn btn-primary btn-sm">Tugas Saya</Link>
        </div>
        {!tugas.length ? <EmptyState title="Belum ada tugas" desc="Anda belum ditugaskan sebagai kernet pada SPJ aktif." /> : (
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>No. SPJ</th><th>Pelanggan</th><th>Tujuan</th><th>Truk</th><th>Supir</th><th>Tanggal</th><th>Status</th></tr></thead>
            <tbody>{tugasPager.paged.map((t) => (
              <tr key={t.spj_truk_id}>
                <td className="mono" style={{ fontWeight: 700 }}>{t.spj_nomor}</td>
                <td>{t.customer || '-'}</td>
                <td>{t.tujuan || '-'}</td>
                <td className="mono">{t.truk_plat || '-'}</td>
                <td>{t.supir || '-'}</td>
                <td>{fmtDate(t.tanggal_pengiriman)}</td>
                <td>
                  <StatusBadge status={t.spj_status} />
                  {t.kernet_bukti_keberangkatan_url
                    ? <span className="badge badge-success" style={{ marginLeft: 6 }}>Bukti terunggah</span>
                    : <span className="badge badge-warning" style={{ marginLeft: 6 }}>Belum ada bukti</span>}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <Pagination {...tugasPager.pagerProps} perPageOptions={[10, 25, 50, 100]} label="tugas" />
      </div>
    </div>
  );
}
