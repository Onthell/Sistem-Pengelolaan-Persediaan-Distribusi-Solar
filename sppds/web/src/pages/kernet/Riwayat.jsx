import { useData, fmtNum, fmtDate, fmtDateTime } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import BuktiPreview from '../../components/ui/BuktiPreview';

export default function KernetRiwayat() {
  const { data, loading } = useData('/api/kernet/riwayat');
  if (loading) return <Spinner />;
  const rows = data?.data || [];

  return (
    <div>
      <PageHead title="Riwayat Tugas" subtitle="Riwayat penugasan kernet pada SPJ yang telah selesai atau dibatalkan" />
      {!rows.length ? <div className="card"><EmptyState title="Belum ada riwayat" /></div> : (
        <div className="card">
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>No. SPJ</th><th>Tanggal</th><th>Pelanggan / Tujuan</th><th>Truk</th><th>Supir</th><th>Jumlah</th><th>Status</th><th>Bukti Keberangkatan</th></tr></thead>
            <tbody>{rows.map((t) => (
              <tr key={t.spj_truk_id}>
                <td className="mono" style={{ fontWeight: 700 }}>{t.spj_nomor}</td>
                <td>{fmtDate(t.tanggal_pengiriman)}</td>
                <td>{t.customer || '-'}<div className="faint" style={{ fontSize: 11 }}>{t.tujuan || '-'}</div></td>
                <td className="mono">{t.truk_plat || '-'}</td>
                <td>{t.supir || '-'}</td>
                <td>{fmtNum(t.jumlah_perintah)} L</td>
                <td><StatusBadge status={t.spj_status} /></td>
                <td>
                  {t.kernet_bukti_keberangkatan_url ? (
                    <div>
                      <BuktiPreview url={t.kernet_bukti_keberangkatan_url} label="Bukti Keberangkatan" />
                      {t.kernet_bukti_at && <div className="faint" style={{ fontSize: 11, marginTop: 3 }}>{fmtDateTime(t.kernet_bukti_at)}</div>}
                    </div>
                  ) : <span className="badge badge-warning">{t.spj_status === 'dibatalkan' ? 'Dibatalkan' : 'Tanpa bukti'}</span>}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}
