import React from 'react';

/**
 * Menangkap error saat render agar aplikasi tidak menjadi layar putih kosong.
 * Penyebab tersering: tab masih menjalankan bundle lama setelah pembaruan.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('Render error:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: '#0f172a', color: '#fff' }}>
        <div style={{ maxWidth: 560, textAlign: 'center' }}>
          <h2 style={{ marginBottom: 8 }}>Aplikasi gagal dimuat</h2>
          <p style={{ opacity: 0.8, fontSize: 13.5, marginBottom: 6 }}>
            Versi aplikasi di browser Anda mungkin sudah usang. Muat ulang untuk mengambil versi terbaru.
          </p>
          <pre style={{ textAlign: 'left', background: 'rgba(255,255,255,0.08)', padding: 12, borderRadius: 8, fontSize: 11.5, overflow: 'auto', maxHeight: 180 }}>
            {String(this.state.error?.message || this.state.error)}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{ marginTop: 14, padding: '9px 16px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
          >
            Muat ulang aplikasi
          </button>
        </div>
      </div>
    );
  }
}
