import { useEffect, useMemo, useRef, useState } from 'react';
import { useData, fmtNum, fmtListPlus } from '../../../hooks/useData';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';
import { PageHead, Spinner, EmptyState } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import { Icon } from '../../../components/ui/Icon';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const EMPTY_FILTER = { status: 'semua', truk: '', supir: '', kernet: '', customer: '' };
const STATUS_FILTERS = [
  { key: 'semua', label: 'Semua' },
  { key: 'aktif', label: 'Aktif' },
  { key: 'dijadwalkan', label: 'Dijadwalkan' },
  { key: 'dalam_perjalanan', label: 'Dalam Perjalanan' },
  { key: 'tiba', label: 'Tiba' },
  { key: 'selesai', label: 'Selesai' },
  { key: 'dibatalkan', label: 'Dibatalkan' },
];
const NON_ACTIVE = ['selesai', 'dibatalkan', 'draft'];
const isActiveSpj = (s) => !NON_ACTIVE.includes(s.status);
const nameList = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);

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
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [yearDraft, setYearDraft] = useState('');
  const pickerRef = useRef(null);
  const viewYear = month.getFullYear();
  const now = new Date();

  const setViewYear = (y) => {
    const yy = Math.max(1900, Math.min(2100, Number(y)));
    if (!Number.isFinite(yy)) return;
    setMonth(new Date(yy, month.getMonth(), 1));
    setYearDraft(String(yy));
    setSelIso(null);
  };
  const commitYear = () => {
    const y = parseInt(yearDraft, 10);
    if (Number.isFinite(y) && y >= 1900 && y <= 2100) setViewYear(y);
    else setYearDraft(String(viewYear));
  };
  const openPicker = () => {
    setFilterOpen(false);
    setYearDraft(String(viewYear));
    setPickerOpen((o) => !o);
  };
  const pickMonth = (idx) => {
    const typed = parseInt(yearDraft, 10);
    const year = Number.isFinite(typed) && typed >= 1900 && typed <= 2100 ? typed : viewYear;
    setMonth(new Date(year, idx, 1));
    setSelIso(null);
    setPickerOpen(false);
  };

  // Tutup popover picker bulan/tahun saat klik di luar atau tekan Esc
  useEffect(() => {
    if (!pickerOpen) return undefined;
    const onDown = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) setPickerOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setPickerOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen]);

  // Tutup popover filter saat klik di luar atau tekan Esc
  useEffect(() => {
    if (!filterOpen) return undefined;
    const onDown = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) setFilterOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setFilterOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [filterOpen]);

  // Opsi filter diambil dari data yang sudah dimuat (tetap konsisten dengan isi kalender)
  const options = useMemo(() => {
    const trukMap = new Map();
    const supirSet = new Set();
    const kernetSet = new Set();
    const customerSet = new Set();
    rows.forEach((s) => {
      (Array.isArray(s.truk_list) ? s.truk_list : []).forEach((t) => {
        if (t.truk_id && !trukMap.has(t.truk_id)) trukMap.set(t.truk_id, t.nomor_polisi || t.truk_id);
      });
      nameList(s.supir).forEach((n) => supirSet.add(n));
      if (s.kernet) kernetSet.add(String(s.kernet).trim());
      if (s.customer) customerSet.add(String(s.customer).trim());
    });
    const sortText = (a, b) => a.localeCompare(b, 'id');
    return {
      truk: [...trukMap.entries()].map(([id, label]) => ({ id, label })).sort((a, b) => sortText(a.label, b.label)),
      supir: [...supirSet].sort(sortText),
      kernet: [...kernetSet].sort(sortText),
      customer: [...customerSet].sort(sortText),
    };
  }, [rows]);

  const filterCount = (filter.status !== 'semua' ? 1 : 0)
    + (filter.truk ? 1 : 0)
    + (filter.supir ? 1 : 0)
    + (filter.kernet ? 1 : 0)
    + (filter.customer ? 1 : 0);

  const filteredRows = useMemo(() => rows.filter((s) => {
    if (filter.status === 'aktif') {
      if (!isActiveSpj(s)) return false;
    } else if (filter.status !== 'semua' && s.status !== filter.status) return false;
    if (filter.truk) {
      const list = Array.isArray(s.truk_list) ? s.truk_list : [];
      if (!list.some((t) => t.truk_id === filter.truk)) return false;
    }
    if (filter.supir && !nameList(s.supir).includes(filter.supir)) return false;
    if (filter.kernet && String(s.kernet || '').trim() !== filter.kernet) return false;
    if (filter.customer && String(s.customer || '').trim() !== filter.customer) return false;
    return true;
  }), [rows, filter]);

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
    filteredRows.forEach((s) => {
      if (!s.tanggal_pengiriman) return;
      const k = isoOf(new Date(s.tanggal_pengiriman)); // parse ke tanggal lokal, bukan slice UTC
      (m[k] = m[k] || []).push(s);
    });
    return m;
  }, [filteredRows]);

  const active = rows.filter(isActiveSpj);
  const selList = selIso ? (byDate[selIso] || []) : [];
  const { paged: pagedSelList, pagerProps: selPagerProps } = usePagination(selList, {
    perPage: 25,
    resetKey: `${selIso}|${filter.status}|${filter.truk}|${filter.supir}|${filter.kernet}|${filter.customer}`,
  });

  const shiftMonth = (dir) => { setMonth(new Date(month.getFullYear(), month.getMonth() + dir, 1)); setSelIso(null); };
  const goToday = () => { setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setSelIso(null); };

  return (
    <div>
      <PageHead title="Jadwal Pengiriman" subtitle="Kalender bulanan armada — angka di tanggal = jumlah pengiriman hari itu. Klik tanggal untuk melihat detailnya." />
      <div className="table-toolbar">
        <button className="btn btn-secondary btn-sm" onClick={() => shiftMonth(-1)}>‹ Bulan Lalu</button>
        <div className="jadwal-month-pick" ref={pickerRef}>
          <button
            type="button"
            className="jadwal-month-btn"
            onClick={openPicker}
            aria-haspopup="dialog"
            aria-expanded={pickerOpen}
            title="Pilih bulan & tahun"
          >
            {MONTHS[month.getMonth()]} {month.getFullYear()}
            <Icon name="chevronDown" size={14} />
          </button>
          {pickerOpen && (
            <div className="jadwal-picker-pop" role="dialog" aria-label="Pilih bulan dan tahun">
              <div className="jadwal-picker-year">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewYear(viewYear - 1)} aria-label="Tahun sebelumnya">‹</button>
                <input
                  type="number"
                  className="jadwal-picker-year-input"
                  value={yearDraft}
                  onChange={(e) => setYearDraft(e.target.value)}
                  onBlur={commitYear}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitYear(); } }}
                  min="1900"
                  max="2100"
                  aria-label="Tahun"
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewYear(viewYear + 1)} aria-label="Tahun berikutnya">›</button>
              </div>
              <div className="jadwal-picker-months">
                {MONTHS.map((name, idx) => {
                  const isCur = idx === month.getMonth();
                  const isNow = viewYear === now.getFullYear() && idx === now.getMonth();
                  return (
                    <button
                      key={name}
                      type="button"
                      className={`jadwal-month-opt${isCur ? ' active' : ''}${isNow ? ' now' : ''}`}
                      aria-pressed={isCur}
                      onClick={() => pickMonth(idx)}
                    >{name}</button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => shiftMonth(1)}>Bulan Depan ›</button>
        <button className="btn btn-ghost btn-sm" onClick={goToday}>Hari Ini</button>
        <div className="grow" />
        <div className="jadwal-filter-wrap" ref={filterRef}>
          <span className="faint" style={{ fontSize: 12 }}>
            {filterCount > 0 ? `${filteredRows.length} SPJ terfilter` : `${active.length} SPJ aktif`}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => { setPickerOpen(false); setFilterOpen((o) => !o); }}
            aria-haspopup="dialog"
            aria-expanded={filterOpen}
          >
            <Icon name="filter" size={14} />
            Filter
            {filterCount > 0 && <span className="jadwal-filter-badge">{filterCount}</span>}
          </button>
          {filterOpen && (
            <div className="jadwal-filter-pop" role="dialog" aria-label="Filter jadwal pengiriman">
              <div className="jadwal-filter-head">
                <strong>Filter Jadwal</strong>
                <button type="button" onClick={() => setFilter(EMPTY_FILTER)} disabled={filterCount === 0}>Reset</button>
              </div>
              <div>
                <div className="jadwal-filter-label">Status</div>
                <div className="jadwal-chips">
                  {STATUS_FILTERS.map((o) => (
                    <button
                      key={o.key}
                      type="button"
                      className={`jadwal-chip${filter.status === o.key ? ' active' : ''}`}
                      aria-pressed={filter.status === o.key}
                      onClick={() => setFilter((f) => ({ ...f, status: o.key }))}
                    >{o.label}</button>
                  ))}
                </div>
              </div>
              <div className="jadwal-filter-grid">
                <div className="jadwal-filter-field">
                  <label htmlFor="jadwal-filter-truk">Truk</label>
                  <select id="jadwal-filter-truk" className="select-filter" value={filter.truk} onChange={(e) => setFilter((f) => ({ ...f, truk: e.target.value }))}>
                    <option value="">Semua truk</option>
                    {options.truk.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                </div>
                <div className="jadwal-filter-field">
                  <label htmlFor="jadwal-filter-supir">Supir</label>
                  <select id="jadwal-filter-supir" className="select-filter" value={filter.supir} onChange={(e) => setFilter((f) => ({ ...f, supir: e.target.value }))}>
                    <option value="">Semua supir</option>
                    {options.supir.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div className="jadwal-filter-field">
                  <label htmlFor="jadwal-filter-kernet">Kernet</label>
                  <select id="jadwal-filter-kernet" className="select-filter" value={filter.kernet} onChange={(e) => setFilter((f) => ({ ...f, kernet: e.target.value }))}>
                    <option value="">Semua kernet</option>
                    {options.kernet.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div className="jadwal-filter-field">
                  <label htmlFor="jadwal-filter-customer">Pelanggan</label>
                  <select id="jadwal-filter-customer" className="select-filter" value={filter.customer} onChange={(e) => setFilter((f) => ({ ...f, customer: e.target.value }))}>
                    <option value="">Semua pelanggan</option>
                    {options.customer.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>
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
              <div className="faint" style={{ fontSize: 12, marginBottom: 10 }}>
                {selList.length} pengiriman{filterCount > 0 ? ' (sesuai filter aktif)' : ''}
              </div>
              {selList.length === 0 ? (
                <EmptyState
                  title="Tidak ada pengiriman"
                  desc={filterCount > 0 ? 'Tidak ada jadwal pengiriman yang cocok dengan filter pada tanggal ini.' : 'Tidak ada jadwal pengiriman pada tanggal ini.'}
                />
              ) : (
                <div className="table-wrap" style={{ maxHeight: 480, overflow: 'auto' }}><table className="data-table">
                  <thead><tr><th>No SPJ</th><th>Permintaan</th><th>Pelanggan</th><th>Tujuan</th><th>Truk</th><th>Supir</th><th>Kernet</th><th>Jumlah</th><th>Mulai / ETA</th><th>Status</th></tr></thead>
                  <tbody>{pagedSelList.map((s) => (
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
              {selList.length > 0 && <Pagination {...selPagerProps} label="pengiriman" />}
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
