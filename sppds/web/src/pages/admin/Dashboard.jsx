import { useState } from 'react';
import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { useLebarElemen } from '../../hooks/useLebarElemen';
import { PageHead, KpiCard, Spinner, EmptyState } from '../../components/ui/common';
import { TankCard } from '../../components/ui/TankCard';
import { StatusBadge } from '../../components/ui/Badge';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';

export default function AdminDashboard() {
  const { data, loading } = useData('/api/dashboard/admin');
  const [range, setRange] = useState('day');
  const { data: chart, refresh: refreshChart } = useData(`/api/dashboard/chart?range=${range}`, [range]);
  const [chartRef, chartWidth] = useLebarElemen([loading]);
  const pengirimanRows = data?.pengirimanBerjalan || [];
  const permintaanRows = data?.permintaanTerbaru || [];
  const aktivitasRows = data?.aktivitasTerbaru || [];
  const { paged: pagedPengiriman, pagerProps: pengirimanPagerProps } = usePagination(pengirimanRows, { perPage: 10, resetKey: 'pengiriman' });

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat dashboard" />;

  const kpi = data.kpi || {};
  const chartData = (chart?.labels || []).map((l, i) => ({
    name: l,
    Masuk: chart?.series?.masuk?.[i] || 0,
    Keluar: chart?.series?.keluar?.[i] || 0,
  }));
  const chartEmpty = chartData.length > 0 && chartData.every((d) => !d.Masuk && !d.Keluar);

  return (
    <div>
      <PageHead title="Dashboard Admin" subtitle="Ringkasan operasional persediaan & distribusi solar hari ini" />

      <div className="grid grid-5 kpi-grid" style={{ marginBottom: 14 }}>
        <KpiCard label="Permintaan Aktif" value={kpi.permintaan_aktif ?? 0} note="baru / diproses / stok kurang" icon="clip" tone="primary" />
        <KpiCard label="SPJ Aktif" value={kpi.spj_aktif ?? 0} note="menunggu loading s/d tiba" icon="list" tone="info" />
        <KpiCard label="Kuantiti Diterima" value={`${fmtNum(kpi.kuantiti_diterima_hari_ini ?? 0)} L`} note="diterima customer hari ini" icon="delivery" tone="info" />
        <KpiCard label="Selisih Kuantiti" value={`${Number(kpi.selisih_kuantiti_hari_ini || 0) > 0 ? '+' : ''}${fmtNum(kpi.selisih_kuantiti_hari_ini ?? 0)} L`} note="minus = kurang" icon="percent" tone={Number(kpi.selisih_kuantiti_hari_ini || 0) < 0 ? 'critical' : 'success'} />
        <KpiCard label="Penerimaan Menunggu" value={kpi.penerimaan_menunggu ?? 0} note="menunggu konfirmasi & validasi" icon="inbox" tone="danger" />
      </div>

      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <div className="card-head">
          <div><h3>Perbandingan Solar Masuk vs Keluar</h3><div className="desc">Berdasarkan Hari / Minggu / Bulan</div></div>
          <div className="tabs">
            {['day', 'week', 'month'].map((r) => (
              <span key={r} className={`tab${range === r ? ' active' : ''}`} onClick={() => setRange(r)}>
                {r === 'day' ? 'Hari' : r === 'week' ? 'Minggu' : 'Bulan'}
              </span>
            ))}
          </div>
        </div>
        <div ref={chartRef} style={{ width: '100%', height: 320, minHeight: 320, marginTop: 8 }}>
          {chartWidth > 0 && (
            <BarChart width={chartWidth} height={320} data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" fontSize={12} interval={0} />
              <YAxis tickFormatter={(v) => fmtNum(v)} fontSize={12} allowDecimals={false} domain={[0, 'auto']} />
              <Tooltip formatter={(v) => `${fmtNum(v)} L`} />
              <Legend />
              <Bar dataKey="Masuk" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={44} />
              <Bar dataKey="Keluar" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={44} />
            </BarChart>
          )}
        </div>
        {chartEmpty && <div className="faint" style={{ fontSize: 12, textAlign: 'center', marginTop: 4 }}>Belum ada pergerakan solar pada rentang ini.</div>}
      </div>

      <div className="grid grid-main-side">
        <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'minmax(0,1fr)' }}>
          <div className="card card-pad">
            <div className="card-head"><div><h3>Stok Tangki</h3><div className="desc">Total {fmtNum(data.stok?.total_stok)} L dari seluruh tangki</div></div></div>
            <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
              {data.tankSummary?.map((t) => <TankCard key={t.kode} tank={t} />)}
            </div>
          </div>

          <div className="card card-pad">
            <div className="card-head">
              <div><h3>Pengiriman Berjalan</h3><div className="desc">Truk yang sedang menuju lokasi pelanggan</div></div>
              <Link to="/admin/pengiriman" className="btn btn-secondary btn-sm">Lihat semua</Link>
            </div>
            {!data.pengirimanBerjalan?.length ? <EmptyState title="Tidak ada pengiriman berjalan" /> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>SPJ</th><th>Truk</th><th>Supir</th><th>Pelanggan</th><th>Tujuan</th></tr></thead>
                  <tbody>
                    {pagedPengiriman.map((p) => (
                      <tr key={p.id}>
                        <td className="mono">{p.spj_nomor}</td>
                        <td>{p.truk}</td><td>{p.supir}</td><td>{p.customer}</td><td>{p.tujuan || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination {...pengirimanPagerProps} perPageOptions={[10, 25, 50, 100]} label="pengiriman" />
          </div>
        </div>

        <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'minmax(0,1fr)' }}>
          <div className="card card-pad">
            <div className="card-head"><div><h3>Permintaan Terbaru</h3><div className="desc">5 permintaan terakhir</div></div></div>
            {!data.permintaanTerbaru?.length ? <EmptyState title="Belum ada permintaan" /> : (
              <div>
                {permintaanRows.map((p) => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
                    <div>
                      <div className="mono" style={{ fontSize: 12, fontWeight: 600 }}>{p.nomor}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{p.customer} · {fmtNum(p.jumlah)} L</div>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <div className="card-head"><div><h3>Aktivitas Terbaru</h3></div></div>
            {!data.aktivitasTerbaru?.length ? <EmptyState title="Belum ada aktivitas" /> : (
              <div className="timeline">
                {aktivitasRows.map((a, i) => (
                  <div className="tl-item" key={i}>
                    <div className="t">{a.deskripsi}</div>
                    <div className="d">{a.tipe} · {fmtDate(a.waktu)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}