import { useData, fmtNum } from '../../hooks/useData';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';

const STATUS_LABEL = {
  kritis: 'Kritis (kosong)',
  perlu_pemesanan: 'Perlu Pesan',
  aman: 'Aman',
};
const STATUS_TONE = {
  kritis: 'critical',
  perlu_pemesanan: 'warning',
  aman: 'success',
};

export default function Reorder() {
  const { data, loading, error } = useData('/api/reorder/saran');
  const rows = data?.data || [];
  const { paged, pagerProps } = usePagination(rows, { perPage: 25 });
  const ringkasan = data?.ringkasan || {};

  return (
    <div>
      <PageHead title="Perencanaan Stok & Reorder Point" subtitle="Tangki yang stoknya di bawah batas minimum dan saran jumlah pemesanan" />
      {error && <Alert type="danger">{error}</Alert>}

      {loading ? <Spinner /> : (
        <>
          <div className="grid grid-3" style={{ marginBottom: 14 }}>
            <div className="card card-pad" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 24, fontWeight: 700 }} className="mono">{fmtNum(ringkasan.total_tangki)}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Tangki</div>
            </div>
            <div className="card card-pad" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#dc2626' }} className="mono">{fmtNum(ringkasan.perlu_reorder)}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Perlu Reorder</div>
            </div>
            <div className="card card-pad" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#b45309' }} className="mono">{fmtNum(ringkasan.kritis)}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Kritis (kosong)</div>
            </div>
          </div>

          {!rows.length ? (
            <div className="card card-pad"><EmptyState title="Belum ada data tangki" /></div>
          ) : (
            <div className="card">
              <div className="table-wrap"><table className="data-table">
                <thead>
                  <tr>
                    <th>Kode Tangki</th><th>Jetty</th><th>Jenis Solar</th>
                    <th className="num">Kapasitas</th><th className="num">Stok Saat Ini</th><th className="num">Batas Min</th>
                    <th className="num">Selisih</th><th className="num">Qty Saran</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((r) => {
                    const selisih = Number(r.kapasitas || 0) - Number(r.stok_saat_ini || 0);
                    const warn = r.status_reorder !== 'aman';
                    return (
                      <tr key={r.id} style={{ ...(warn && { backgroundColor: '#fef2f2' }) }}>
                        <td><strong className="mono">{r.kode}</strong></td>
                        <td>{r.jetty || '-'}</td>
                        <td>{r.jenis_solar || '-'}</td>
                        <td className="num">{fmtNum(r.kapasitas)} L</td>
                        <td className="num">{fmtNum(r.stok_saat_ini)} L</td>
                        <td className="num">{fmtNum(r.batas_minimum)} L</td>
                        <td className="num" style={{ color: selisih <= 0 ? '#dc2626' : 'inherit' }}>{fmtNum(selisih)} L</td>
                        <td className="num"><strong>{fmtNum(r.qty_saran)} L</strong></td>
                        <td><span className={`badge badge-${STATUS_TONE[r.status_reorder] || 'secondary'}`} style={{ whiteSpace: 'nowrap' }}>{STATUS_LABEL[r.status_reorder] || r.status_reorder}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table></div>
              <Pagination {...pagerProps} label="tangki" />
            </div>
          )}
        </>
      )}
    </div>
  );
}
