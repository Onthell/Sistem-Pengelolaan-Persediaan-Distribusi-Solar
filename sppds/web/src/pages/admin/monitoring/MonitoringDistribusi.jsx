import { useData, fmtNum } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState, KpiCard } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';

const toLocal = (t) => {
  if (!t) return null;
  const d = typeof t === 'object' && t instanceof Date ? new Date(t) : new Date(String(t));
  return isNaN(d) ? null : d;
};
const fmtTglShort = (t) => {
  const d = toLocal(t);
  return d ? d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit' }) : String(t).slice(0, 10);
};
const fmtTglFull = (t) => {
  const d = toLocal(t);
  return d ? d.toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short' }) : String(t);
};
const fmtVolTick = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, '')} rb` : `${v}`);
const AK = { font: { fontSize: 11, fill: '#7A8595' }, line: { stroke: '#C7D4E3' } };

export default function MonitoringDistribusi() {
  const { data, loading } = useData('/api/monitoring/distribusi');

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat data" />;

  const byStatus = data.byStatus || [];
  const trend = (data.trend || []).slice(-7);
  const pp = data.permintaanPending || {};

  const statusMeta = {
    draft: { label: 'Draft', color: 'var(--n-300)' },
    dijadwalkan: { label: 'Dijadwalkan', color: 'var(--info)' },
    menunggu_loading: { label: 'Menunggu Loading', color: 'var(--warning)' },
    loading: { label: 'Loading', color: 'var(--info)' },
    dalam_perjalanan: { label: 'Dalam Perjalanan', color: 'var(--primary)' },
    tiba: { label: 'Tiba', color: 'var(--secondary)' },
    selesai: { label: 'Selesai', color: 'var(--success)' },
    dibatalkan: { label: 'Dibatalkan', color: 'var(--danger)' },
  };

  return (
    <div>
      <PageHead title="Monitoring Distribusi" subtitle="Perbandingan volume terjadwal vs terkirim, riwayat 7 hari terakhir" />
      <div className="grid grid-4 kpi-grid" style={{ marginBottom: 14 }}>
        <KpiCard label="Permintaan Pending" value={pp.jumlah ?? 0} note={`${fmtNum(pp.volume)} L belum terpenuhi`} icon="clip" tone="warning" />
        <KpiCard label="SPJ Total" value={byStatus.reduce((a, s) => a + (s.jumlah || 0), 0)} note="seluruh status" icon="list" tone="primary" />
        <KpiCard label="SPJ Selesai" value={byStatus.find((s) => s.status === 'selesai')?.jumlah || 0} note="delivery tuntas + bukti" icon="check" tone="success" />
        <KpiCard label="Dalam Perjalanan" value={byStatus.find((s) => s.status === 'dalam_perjalanan')?.jumlah || 0} note="truk di jalan" icon="delivery" tone="info" />
      </div>

      <div className="grid grid-3" style={{ marginBottom: 14 }}>
        <div className="card card-pad" style={{ gridColumn: 'span 2' }}>
          <div className="card-head"><div><h3>Volume Terjadwal vs Terkirim</h3><div className="desc">7 hari terakhir (L)</div></div></div>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={trend} margin={{ top: 5, right: 5, left: 0, bottom: 0 }} barCategoryGap="18%" barGap={2}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D6DEE9" vertical={false} />
                <XAxis dataKey="tanggal" tickFormatter={fmtTglShort} tick={AK.font} tickLine={false} axisLine={AK.line} interval={0} />
                <YAxis tickFormatter={fmtVolTick} tick={AK.font} tickLine={false} axisLine={false} width={46} />
                <Tooltip
                  cursor={{ fill: 'rgba(30,58,95,0.06)' }}
                  formatter={(value, name) => [fmtNum(value) + ' L', name]}
                  labelFormatter={fmtTglFull}
                  contentStyle={{ borderRadius: 8, border: '1px solid #C7D4E3', fontSize: 12, boxShadow: '0 4px 12px rgba(15,23,42,.12)' }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} iconSize={10} />
                <Bar dataKey="volume_terjadwal" name="Terjadwal" fill="#E4EAF1" stroke="#1E3A5F" strokeWidth={1} radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Bar dataKey="volume_terkirim" name="Terkirim" fill="#1E7A46" radius={[3, 3, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card card-pad">
          <div className="card-head"><div><h3>Status SPJ</h3></div></div>
          {byStatus.length === 0 && <EmptyState title="Belum ada data SPJ" />}
          {byStatus.filter((s) => s.status !== 'draft').map((s) => (
            <div key={s.status} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: statusMeta[s.status]?.color || 'var(--n-300)' }} />
                <StatusBadge status={s.status} />
              </span>
              <span style={{ fontWeight: 700 }}>
                {s.jumlah} · <span className="mono">{fmtNum(s.volume)} L</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}