/** Kartu status tangki + progress bar */
import { StatusBadge } from './Badge';

export function TankCard({ tank }) {
  const pct = Math.min(100, Math.max(0, Number(tank.percentage ?? ((tank.stok_saat_ini / (tank.kapasitas || 1)) * 100) ?? 0)));
  const color = tank.status === 'normal' ? 'var(--success)'
    : tank.status === 'waspada' ? 'var(--warning)'
    : tank.status === 'rendah' ? 'var(--danger)'
    : 'var(--n-300)';
  return (
    <div className="card card-pad" style={{ padding: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{tank.kode}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tank.jenis_solar || tank.jenis || '—'}</div>
        </div>
        <StatusBadge status={tank.status} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
        <span style={{ color: 'var(--text-muted)' }}>Kapasitas</span><strong>{fmt(tank.kapasitas)} L</strong>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 8 }}>
        <span style={{ color: 'var(--text-muted)' }}>Stok Saat Ini</span><strong>{fmt(tank.stok_saat_ini)} L</strong>
      </div>
      <div className="tank-bar" style={{ height: 7, background: 'var(--n-100)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 4, transition: 'width .3s' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-faint)', marginTop: 5 }}>
        <span>{pct.toFixed(0)}% terisi</span><span>Min {fmt(tank.batas_minimum)} L</span>
      </div>
    </div>
  );
}

function fmt(n) {
  return Number(n || 0).toLocaleString('id-ID');
}