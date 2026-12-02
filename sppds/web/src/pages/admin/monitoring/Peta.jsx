import { useEffect, useRef, useState } from 'react';
import { useData, fmtNum } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';

// Load leaflet dari vendor lokal
function loadScript(src) {
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = src; s.onload = () => resolve(); document.head.appendChild(s);
  });
}
function loadCSS(href) {
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
}

const TRUK_RED = '#CC0000';   // dalam perjalanan
const TRUK_ORANGE = '#E8840A'; // tiba, menunggu serah terima

export default function PetaMonitoringTruk() {
  const { data, loading } = useData('/api/peta/truk');
  const mapRef = useRef(null);
  const mapEl = useRef(null);
  const [ready, setReady] = useState(false);

  const rows = (data?.data) || [];
  const perjalanan = rows.filter((r) => r.status === 'dalam_perjalanan');

  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;
    let alive = true;
    (async () => {
      loadCSS('/vendor/leaflet/leaflet.css');
      await loadScript('/vendor/leaflet/leaflet.js');
      if (!alive || !mapEl.current) return;
      const map = L.map(mapEl.current).setView([-0.75, 117.2], 9);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
      mapRef.current = map;
      setReady(true);
    })();
    return () => { alive = false; };
  }, [loading]);

  // marker truk aktif
  useEffect(() => {
    if (!rows.length || !mapRef.current || !ready) return;
    const map = mapRef.current;
    const layer = L.layerGroup().addTo(map);
    rows.forEach((r) => {
      const isJalan = r.status === 'dalam_perjalanan';
      const color = isJalan ? TRUK_RED : TRUK_ORANGE;
      const plat = [r.kode_truk, r.truk_plat].filter(Boolean).join(' · ') || 'Truk';
      L.circleMarker([Number(r.latitude), Number(r.longitude)], {
        radius: isJalan ? 10 : 8, color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.95,
      })
        .bindPopup(`<b>${plat}</b><br/>supir: ${r.supir}<br/><b>${r.customer}</b> — ${r.lokasi}<br/><span class="mono">${fmtNum(r.jumlah_perintah)} L</span>${r.jenis_solar ? ' · ' + r.jenis_solar : ''}<br/>SPJ ${r.spj_nomor}<br/>${isJalan ? '🚚 dalam perjalanan' : '🛑 tiba di lokasi'}`)
        .addTo(layer);
    });
    map.fitBounds(rows.map((r) => [Number(r.latitude), Number(r.longitude)]), { padding: [50, 50] });
    return () => { map.removeLayer(layer); };
  }, [data, ready]);

  if (loading) return <Spinner />;

  return (
    <div>
      <PageHead title="Peta Monitoring Truk" subtitle="Truk yang sedang mengantarkan solar — posisi di lokasi tujuan pengiriman" />
      {!rows.length ? <div className="card"><EmptyState title="Belum ada truk dalam perjalanan" desc="Pengiriman berstatus dalam perjalanan atau tiba akan muncul di peta." /></div> : (
        <div className="grid grid-map-side">
          <div className="card" style={{ height: 480, padding: 0, overflow: 'hidden' }}>
            <div ref={mapEl} style={{ height: '100%', width: '100%' }} />
          </div>
          <div className="card card-pad" style={{ maxHeight: 480, overflowY: 'auto' }}>
            <div className="card-head">
              <div>
                <h3>Pengiriman Aktif ({rows.length})</h3>
                <div className="desc" style={{ display: 'flex', gap: 12, marginTop: 4 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11 }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: TRUK_RED }} />{perjalanan.length} di jalan
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11 }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: TRUK_ORANGE }} />{rows.length - perjalanan.length} tiba
                  </span>
                </div>
              </div>
            </div>
            {rows.map((r) => (
              <div key={r.id} className="stat-row" style={{ alignItems: 'center' }}>
                <div>
                  <span className="k"><b className="mono">{[r.kode_truk, r.truk_plat].filter(Boolean).join(' · ') || '—'}</b></span>
                  <div style={{ fontSize: 11.5, color: 'var(--text)' }}>{r.supir} → {r.customer} · {r.lokasi}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-faint)' }} className="mono">{fmtNum(r.jumlah_perintah)} L</div>
                </div>
                <StatusBadge status={r.status} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}