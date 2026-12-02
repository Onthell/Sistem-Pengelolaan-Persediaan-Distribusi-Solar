import { Icon } from './Icon';

/** Kartu KPI sederhana — label, nilai, catatan, icon & warna */
export function KpiCard({ label, value, note, icon = 'dashboard', tone = 'primary', delta, dense }) {
  return (
    <div className="kpi-card" style={dense ? { padding: '12px 14px' } : undefined}>
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        <span className={`kpi-icon icon-${tone}`}><Icon name={icon} size={14} /></span>
      </div>
      <div className="kpi-value" style={dense ? { fontSize: 20 } : undefined}>{value}</div>
      {note && <div className="kpi-note">{note}</div>}
      {delta !== undefined && (
        <div className={`kpi-delta ${delta >= 0 ? 'up' : 'down'}`}>
          <Icon name={delta >= 0 ? 'check' : 'x'} size={11} />
          {Math.abs(delta)}% vs kemarin
        </div>
      )}
    </div>
  );
}

export function PageHead({ title, subtitle, actions }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-8">{actions}</div>}
    </div>
  );
}

export function Spinner({ label = 'Memuat data…' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '48px 0', color: 'var(--text-faint)' }}>
      <div className="spinner" />
      <span style={{ fontSize: 12.5 }}>{label}</span>
    </div>
  );
}

export function EmptyState({ title = 'Belum ada data', desc, action }) {
  return (
    <div style={{ textAlign: 'center', padding: '44px 20px', color: 'var(--text-faint)' }}>
      <div style={{ fontSize: 30, opacity: 0.4, marginBottom: 8 }}>◌</div>
      <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-muted)' }}>{title}</div>
      {desc && <div style={{ fontSize: 12, marginTop: 4 }}>{desc}</div>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}

export function Alert({ type = 'info', children }) {
  return (
    <div className={`alert alert-${type}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3L2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/></svg>
      <div>{children}</div>
    </div>
  );
}

export function Field({ label, required, children, span }) {
  return (
    <div className={`field ${span ? 'span-2' : ''}`}>
      <label>{label} {required && <span className="req">*</span>}</label>
      {children}
    </div>
  );
}