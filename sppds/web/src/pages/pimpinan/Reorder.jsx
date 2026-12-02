import { useState } from 'react';
import { useData, fmtNum } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { Icon } from '../../components/ui/Icon';
import { exportCSV, exportXLSX } from '../../lib/export';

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
  const ringkasan = data?.ringkasan || {};

  const cellText = (r, k) => (r[k] == null ? '' : r[k]);

  const handleExport = async (fmt) => {
    const headers = ['Kode Tangki', 'Jetty', 'Jenis Solar', 'Kapasitas (L)', 'Stok Saat Ini', 'Batas Minimum', 'Selisih', 'Qty Saran', 'Status'];
    const dataRows = rows.map((r) => [
      cellText(r, 'kode'), cellText(r, 'jetty'), cellText(r, 'jenis_solar'),
      cellText(r, 'kapasitas'), cellText(r, 'stok_saat_ini'), cellText(r, 'batas_minimum'),
      fmtNum(Number(r.kapasitas || 0) - Number(r.stok_saat_ini || 0)),
      cellText(r, 'qty_saran'),
      STATUS_LABEL[r.status_reorder] || r.status_reorder,
    ]);
    const base = 'reorder_saran';
    if (fmt === 'csv') {
      exportCSV(`${base}.csv`, headers, dataRows);
    } else if (fmt === 'xlsx') {
      const sumRows = Object.entries(ringkasan).map(([k, v]) => [k.replace(/_/g, ' '), Number(v) || 0]);
      await exportXLSX(`${base}.xlsx`, headers, dataRows, sumRows.length ? { Ringkasan: [['Indikator', 'Nilai'], ...sumRows] } : {});
    }
  };

  return (
    <div>
      <PageHead title="Perencanaan Stok & Reorder Point" subtitle="Tangki yang stoknya di bawah batas minimum dan saran jumlah pemesanan" />
      <div className="table-toolbar no-print">
        <div className="grow" />
        <button className="btn btn-secondary btn-sm" onClick={() => handleExport('xlsx')} title="Export ke Excel (.xlsx)"><Icon name="download" size={14} /> Excel</button>
        <button className="btn btn-secondary btn-sm" onClick={() => handleExport('csv')} title="Export ke CSV (buka di Excel)"><Icon name="download" size={14} /> CSV</button>
      </div>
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
                  {rows.map((r) => {
                    const selisih = Number(r.kapasitas || 0) - Number(r.stok_saat_ini || 0);
                    const warn = r.status_reorder !== 'aman';
                    return (
                      <tr key={r.id} style={{ ...(warn && { backgroundColor: '#fef2f2' }) }}>
                        <td><strong className="mono">{r.kode}</strong></td>
                        <td>{r.jetty || '—'}</td>
                        <td>{r.jenis_solar || '—'}</td>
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
            </div>
          )}
        </>
      )}
    </div>
  );
}
