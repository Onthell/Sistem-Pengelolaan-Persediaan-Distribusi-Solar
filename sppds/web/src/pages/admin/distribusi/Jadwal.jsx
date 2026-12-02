import { useMemo, useState } from 'react';
import { useData, fmtNum, fmtListPlus } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import { Icon } from '../../../components/ui/Icon';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

// ISO lokal (YYYY-MM-DD) — bukan toISOString() yang geser ke UTC
const isoOf = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};
const todayIso = isoOf(new Date());

export default function JadwalPengiriman() {
  const { data, loading } = useData('/api/spj');
  const rows = data?.data || [];
  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [selIso, setSelIso] = useState(null);

  // 42 sel: mulai Senin pada/minggu sebelum tanggal 1, aman mencakup semua bulan
  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // Senin = 0
    const arr = [];
    const d = new Date(first); d.setDate(d.getDate() - offset);
    for (let i = 0; i < 42; i++) { arr.push(new Date(d)); d.setDate(d.getDate() + 1); }
    return arr;
  }, [month]);

  const byDate = useMemo(() => {
    const m = {};
    rows.forEach((s) => {
      if (!s.tanggal_pengiriman) return;
      const k = isoOf(new Date(s.tanggal_pengiriman)); // parse ke tanggal lokal, bukan slice UTC
      (m[k] = m[k] || []).push(s);
    });
    return m;
  }, [rows]);

  const active = rows.filter((s) => !['selesai', 'dibatalkan', 'draft'].includes(s.status));
  const selList = selIso ? (byDate[selIso] || []) : [];

  const shiftMonth = (dir) => { setMonth(new Date(month.getFullYear(), month.getMonth() + dir, 1)); setSelIso(null); };
  const goToday = () => { setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setSelIso(null); };

  return (
    <div>
      <PageHead title="Jadwal Pengiriman" subtitle="Kalender bulanan armada — angka di tanggal = jumlah pengiriman hari itu. Klik tanggal untuk melihat detailnya." />
      <div className="table-toolbar">
        <button className="btn btn-secondary btn-sm" onClick={() => shiftMonth(-1)}>‹ Bulan Lalu</button>
        <strong style={{ fontSize: 14, minWidth: 150, textAlign: 'center' }}>{MONTHS[month.getMonth()]} {month.getFullYear()}</strong>
        <button className="btn btn-secondary btn-sm" onClick={() => shiftMonth(1)}>Bulan Depan ›</button>
        <button className="btn btn-ghost btn-sm" onClick={goToday}>Hari Ini</button>
        <div className="grow" />
        <span className="faint" style={{ fontSize: 12 }}>{active.length} SPJ aktif</span>
      </div>

      {loading ? <Spinner /> : (
        <div className="card">
          <div className="jadwal-month">
            {WEEKDAYS.map((w) => <div key={w} className="jadwal-wd">{w}</div>)}
            {cells.map((d, i) => {
              const iso = isoOf(d);
              const list = byDate[iso] || [];
              const inMonth = d.getMonth() === month.getMonth();
              const isToday = iso === todayIso;
              const isSel = iso === selIso;
              const allDone = list.length > 0 && list.every((s) => ['selesai', 'dibatalkan'].includes(s.status));
              return (
                <button
                  key={i} type="button"
                  className={`jadwal-cell${inMonth ? '' : ' out'}${isToday ? ' today' : ''}${isSel ? ' selected' : ''}`}
                  onClick={() => setSelIso(isSel ? null : iso)}
                >
                  <div className="jadwal-top">
                    <span className="jadwal-num">{d.getDate()}</span>
                    {list.length > 0 && <span className={`jadwal-pill${allDone ? ' done' : ''}`}>{list.length}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {selIso && (
        <div className="modal-overlay open" onClick={() => setSelIso(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 1080 }}>
            <div className="modal-body">
              <div className="modal-head" style={{ margin: '-16px -16px 12px' }}>
                <h4>{new Date(selIso + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h4>
                <button type="button" className="btn btn-ghost" onClick={() => setSelIso(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              <div className="faint" style={{ fontSize: 12, marginBottom: 10 }}>{selList.length} pengiriman</div>
              {selList.length === 0 ? <EmptyState title="Tidak ada pengiriman" desc="Tidak ada jadwal pengiriman pada tanggal ini." /> : (
                <div className="table-wrap" style={{ maxHeight: 480, overflow: 'auto' }}><table className="data-table">
                  <thead><tr><th>No SPJ</th><th>Permintaan</th><th>Pelanggan</th><th>Tujuan</th><th>Truk</th><th>Supir</th><th>Kernet</th><th>Jumlah</th><th>Mulai / ETA</th><th>Status</th></tr></thead>
                  <tbody>{selList.map((s) => (
                    <tr key={s.id}>
                      <td><strong className="mono">{s.nomor}</strong></td>
                      <td className="mono">{s.permintaan_nomor || '—'}</td>
                      <td title={s.customer || ''}>{s.customer}</td>
                      <td title={s.lokasi || ''}>{s.lokasi || '—'}</td>
                      {(() => { const tp = fmtListPlus(s.truk_plat); return <td className="mono" title={tp.title}><strong>{tp.text}</strong></td>; })()}
                      {(() => { const sp = fmtListPlus(s.supir); return <td title={sp.title}>{sp.text}</td>; })()}
                      <td title={s.kernet || ''}>{s.kernet || '—'}</td>
                      <td>{fmtNum(s.jumlah_perintah)} L</td>
                      <td>{(() => { const jm=s.jam_mulai?String(s.jam_mulai).slice(0,5):'-'; const h=Number(s.estimasi_hari||0), j=Number(s.estimasi_jam||0); const d=String(s.tanggal_pengiriman||'').slice(0,10); if(!d||!s.jam_mulai) return jm; const start=new Date(d+'T'+jm+':00'); if(isNaN(start)) return jm; const eta=new Date(start.getTime()+ (h*24+j)*3600000); const e=eta.toLocaleString('id-ID',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}); return jm+' / '+e; })()}</td>
                      <td><StatusBadge status={s.status} /></td>
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setSelIso(null)}>Tutup</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}