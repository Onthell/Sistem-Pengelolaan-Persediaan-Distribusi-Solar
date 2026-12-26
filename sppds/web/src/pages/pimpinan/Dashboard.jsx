import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { useLebarElemen } from '../../hooks/useLebarElemen';
import { PageHead, KpiCard, Spinner, EmptyState } from '../../components/ui/common';
import { TankCard } from '../../components/ui/TankCard';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import { api } from '../../api/client';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';

export default function PimpinanDashboard() {
  const { data, loading } = useData('/api/dashboard/pimpinan');
  const [range, setRange] = useState('day');
  const { data: chart } = useData(`/api/dashboard/chart?range=${range}`, [range]);
  const [chartRef, chartWidth] = useLebarElemen([loading]);
  const [spjDetail, setSpjDetail] = useState(null);

  const openSpj = async (id) => {
    try {
      const r = await api.get(`/api/spj/${id}`);
      setSpjDetail(r?.data || r);
    } catch (_) { /* abaikan */ }
  };

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat dashboard" />;

  const chartData = (chart?.labels || []).map((l, i) => ({
    name: l,
    Masuk: chart?.series?.masuk?.[i] || 0,
    Keluar: chart?.series?.keluar?.[i] || 0,
  }));
  const chartEmpty = chartData.length > 0 && chartData.every((d) => !d.Masuk && !d.Keluar);

  return (
    <div>
      <PageHead title="Dashboard Pimpinan" subtitle="Ringkasan eksekutif distribusi & persediaan solar" />
      <div className="grid grid-6 kpi-grid" style={{ marginBottom: 14 }}>
        <KpiCard label="Total Stok" value={`${fmtNum(data.stok?.total_stok)} L`} note={`${data.stok?.tangki_kritis ?? 0} tangki kritis (rendah/kosong)`} icon="tank" tone="primary" />
        <KpiCard label="Kuantiti Diterima" value={`${fmtNum(data.kpi?.kuantiti_diterima_hari_ini ?? 0)} L`} note="diterima customer hari ini" icon="delivery" tone="info" />
        <KpiCard label="Selisih Kuantiti" value={`${Number(data.kpi?.selisih_kuantiti_hari_ini || 0) > 0 ? '+' : ''}${fmtNum(data.kpi?.selisih_kuantiti_hari_ini ?? 0)} L`} note="minus = kurang" icon="percent" tone={Number(data.kpi?.selisih_kuantiti_hari_ini || 0) < 0 ? 'critical' : 'success'} />
        <KpiCard label="Permintaan Baru" value={data.kpi?.permintaan_baru ?? 0} note="belum diproses" icon="clip" tone="warning" />
        <KpiCard label="SPJ Terlambat" value={data.kpi?.spj_terlambat ?? 0} note="perlu verifikasi" icon="alert-circle" tone={data.kpi?.spj_terlambat ? 'critical' : 'success'} />
        <KpiCard label="Selisih Perlu Penjelasan" value={data.kpi?.selisih_perlu_penjelasan ?? 0} note="loss/gain" icon="percent" tone={data.kpi?.selisih_perlu_penjelasan ? 'critical' : 'success'} />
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

      {data.actionItems ? (
        <div className="card card-pad" style={{ marginBottom: 14 }}>
          <div className="card-head">
            <div><h3>Perlu Tindakan</h3><div className="desc">Prioritas aksi operasional yang membutuhkan perhatian Anda</div></div>
          </div>
          {data.actionItems.length ? (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {data.actionItems.map((it, i) => (
                <li key={it.judul + i} style={{ marginBottom: 8, borderBottom: '1px solid var(--n-100)', paddingBottom: 8 }}>
                  <div className="flex items-center">
                    <span className={`badge badge-${it.severity}`} style={{ marginRight: 8, fontSize: 11, padding: '2px 8px' }}>{it.severity}</span>
                    <div>
                      <strong style={{ fontSize: 14 }}>{it.judul}</strong>
                      <div className="faint" style={{ fontSize: 11, marginTop: 2 }}>{it.deskripsi}</div>
                      <div className="faint" style={{ fontSize: 11, marginTop: 4 }}>{it.waktu} &bull; <a href={it.link} className="text-primary" style={{ fontSize: 11 }}>{it.link}</a></div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Tidak ada aksi mendesak" desc="Semua sistem dalam normal." />
          )}
        </div>
      ) : null}

      <div className="grid grid-main-side">
        <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'minmax(0,1fr)' }}>
          <div className="card card-pad">
            <div className="card-head"><div><h3>Stok Tangki</h3><div className="desc">Saturasi dan status seluruh tangki</div></div></div>
            <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
              {data.tankSummary?.map((t) => <TankCard key={t.kode} tank={t} />)}
            </div>
          </div>
          <div className="card card-pad">
            <div className="card-head"><div><h3>SPJ Terbaru</h3><div className="desc">6 pengiriman terakhir</div></div></div>
            {!data.spjTerbaru?.length ? <EmptyState title="Belum ada SPJ" /> : (
              <div className="table-wrap"><table className="data-table">
                <thead><tr><th>Nomor</th><th>Pelanggan</th><th>Jumlah</th><th>Tgl Kirim</th><th>Status</th></tr></thead>
                <tbody>{data.spjTerbaru.map((s) => (
                  <tr key={s.id}>
                    <td><button type="button" className="link-num mono" onClick={() => openSpj(s.id)}>{s.nomor}</button></td><td>{s.customer}</td>
                    <td>{fmtNum(s.jumlah_perintah)} L</td><td>{fmtDate(s.tanggal_pengiriman)}</td>
                    <td><StatusBadge status={s.status} /></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        </div>
        <div className="card card-pad">
          <div className="card-head"><div><h3>Pintu Cepat</h3></div></div>
          {[
            { to: '/pimpinan/reorder', label: 'Reorder Stok', icon: 'gauge' },
            { to: '/pimpinan/monitoring-distribusi', label: 'Monitoring Distribusi', icon: 'monitor' },
            { to: '/pimpinan/monitoring-armada', label: 'Monitoring Armada', icon: 'truck' },
            { to: '/pimpinan/laporan', label: 'Laporan', icon: 'report' },
            { to: '/pimpinan/peta', label: 'Peta Truk', icon: 'map', disabled: true }, // dinonaktifkan sementara - dilanjutkan proyek mendatang
          ].map((x) => (
            x.disabled ? (
              <div key={x.to} aria-disabled="true" title={`${x.label} (Segera hadir)`} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 6, color: 'var(--text-faint)', backgroundColor: 'var(--n-50)', marginBottom: 6, cursor: 'not-allowed', opacity: 0.55 }}>
                <span style={{ color: 'var(--text-faint)', display: 'flex' }}><Icon name={x.icon} size={16} /></span>
                {x.label}
              </div>
            ) : (
              <Link key={x.to} to={x.to} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 6, textDecoration: 'none', color: 'var(--text)', backgroundColor: 'var(--n-50)', marginBottom: 6 }}>
                <span style={{ color: 'var(--primary)', display: 'flex' }}><Icon name={x.icon} size={16} /></span>
                {x.label}
              </Link>
            )
          ))}
        </div>
      </div>

      {spjDetail && (
        <div className="modal-overlay open" onClick={() => setSpjDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="modal-head">
              <h4>Detail SPJ — {spjDetail.nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setSpjDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={spjDetail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>Nomor SPJ</div><div className="mono">{spjDetail.nomor || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{spjDetail.customer || spjDetail.customer_nama || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tujuan</div><div>{spjDetail.lokasi || spjDetail.alamat || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal Kirim</div><div>{fmtDate(spjDetail.tanggal_pengiriman)}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Volume</div><div>{fmtNum(spjDetail.jumlah_perintah)} L</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Status</div><div>{spjDetail.status || '—'}</div></div>
              </div>
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => setSpjDetail(null)}>Tutup</button></div>
          </div>
        </div>
      )}
    </div>
  );
}