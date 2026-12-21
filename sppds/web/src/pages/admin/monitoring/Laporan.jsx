import { useEffect, useState } from 'react';
import { useData, fmtNum } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../../components/ui/common';
import { StatusBadge, STATUS_LABEL } from '../../../components/ui/Badge';
import { Icon } from '../../../components/ui/Icon';
import { exportCSV, exportXLSX } from '../../../lib/export';
import { api } from '../../../api/client';
import { useAuth } from '../../../context/AuthContext';

const fmtTgl = (v) => {
  if (!v) return '—';
  const d = new Date(v);
  return isNaN(d) ? String(v).slice(0, 10) : d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
const isoLocal = (v) => {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d)) return String(v).slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};

const TYPES = [
  { key: 'persediaan', label: 'Laporan Persediaan', api: '/api/laporan/persediaan', cols: [
    { key: 'tanggal', label: 'Tanggal', render: (r) => fmtTgl(r.tanggal), export: (r) => isoLocal(r.tanggal) },
    { key: 'tangki', label: 'Tangki (Kapal)' },
    { key: 'referensi_nomor', label: 'No. Penerimaan/SPJ', render: (r) => <span className="mono">{r.referensi_nomor || r.spj_nomor || r.penerimaan_nomor || r.referensi_tipe || '—'}</span>, export: (r) => r.referensi_nomor || r.spj_nomor || r.penerimaan_nomor || r.referensi_tipe || '' },
    { key: 'pelanggan_supplier', label: 'Pelanggan / Supplier', render: (r) => (r.jenis === 'keluar' ? (r.customer || '—') : (r.sumber_penerimaan === 'sumber_tidak_resmi' ? `${r.asal_kapal || '—'}${r.nama_pemilik_kapal ? ' · ' + r.nama_pemilik_kapal : ''}` : (r.supplier || '—'))), export: (r) => (r.jenis === 'keluar' ? (r.customer || '') : (r.sumber_penerimaan === 'sumber_tidak_resmi' ? (r.asal_kapal || '') : (r.supplier || ''))) },
    { key: 'unit_keterangan', label: 'Unit / Keterangan', render: (r) => (r.jenis === 'keluar' ? (r.truk_kode || r.truk_nopol || r.keterangan || '—') : (r.sumber_penerimaan === 'sumber_tidak_resmi' ? (r.jetty || r.keterangan || '—') : (r.asal_kapal ? `${r.asal_kapal}${r.nama_pemilik_kapal ? ' · ' + r.nama_pemilik_kapal : ''}` : (r.tugas_unit || r.kapten_nama || r.supplier || '—')))), export: (r) => (r.jenis === 'keluar' ? (r.truk_kode || r.truk_nopol || r.keterangan || '') : (r.sumber_penerimaan === 'sumber_tidak_resmi' ? (r.jetty || r.keterangan || '') : (r.asal_kapal || r.tugas_unit || r.kapten_nama || r.supplier || ''))) },
    { key: 'masuk', label: 'Masuk (L)', render: (r) => (r.jenis === 'masuk' ? `${fmtNum(r.jumlah)} L` : '—'), export: (r) => (r.jenis === 'masuk' ? Number(r.jumlah) || 0 : 0) },
    { key: 'keluar', label: 'Keluar (L)', render: (r) => (r.jenis === 'keluar' ? `${fmtNum(r.jumlah)} L` : '—'), export: (r) => (r.jenis === 'keluar' ? Number(r.jumlah) || 0 : 0) },
    { key: 'saldo_sesudah', label: 'Stok Akhir', render: (r) => fmtNum(r.saldo_sesudah), export: (r) => Number(r.saldo_sesudah) || 0 },
    { key: 'lokasi', label: 'Lokasi', render: (r) => (r.lokasi || '—'), export: (r) => (r.lokasi || '') },
    { key: 'jenis_solar', label: 'Jenis' },
    { key: 'jenis', label: 'Jenis Transaksi', render: (r) => <StatusBadge status={r.jenis === 'masuk' ? 'tervalidasi' : 'loading'} />, export: (r) => (r.jenis === 'masuk' ? 'Masuk' : 'Keluar') },
    { key: 'referensi_tipe', label: 'Referensi' }, { key: 'keterangan', label: 'Keterangan' },
  ],
  displayCols: [
    { key: 'tanggal', label: 'Tanggal', render: (r) => fmtTgl(r.tanggal) },
    { key: 'referensi_nomor', label: 'No. Penerimaan/SPJ', render: (r) => <span className="mono">{r.referensi_nomor || r.spj_nomor || r.penerimaan_nomor || r.referensi_tipe || '—'}</span> },
    { key: 'pelanggan_supplier', label: 'Pelanggan / Supplier', render: (r) => (r.jenis === 'keluar' ? (r.customer || '—') : (r.supplier || '—')) },
    { key: 'unit_keterangan', label: 'Unit / Keterangan', render: (r) => (r.jenis === 'keluar' ? (r.truk_kode || r.truk_nopol || r.keterangan || '—') : (r.asal_kapal ? `${r.asal_kapal}${r.nama_pemilik_kapal ? ' · ' + r.nama_pemilik_kapal : ''}` : (r.tugas_unit || r.kapten_nama || r.supplier || '—'))) },
    { key: 'masuk', label: 'Masuk (L)', render: (r) => (r.jenis === 'masuk' ? `${fmtNum(r.jumlah)} L` : '—') },
    { key: 'keluar', label: 'Keluar (L)', render: (r) => (r.jenis === 'keluar' ? `${fmtNum(r.jumlah)} L` : '—') },
    { key: 'saldo_sesudah', label: 'Stok Akhir', render: (r) => fmtNum(r.saldo_sesudah) },
  ] },
  { key: 'pembelian', label: 'Laporan Pembelian', api: '/api/laporan/pembelian', cols: [
    { key: 'nomor', label: 'Nomor Penerimaan', render: (r) => <span className="mono">{r.nomor}</span> },
    { key: 'tanggal', label: 'Tanggal', render: (r) => fmtTgl(r.tanggal), export: (r) => isoLocal(r.tanggal) },
    { key: 'supplier', label: 'Supplier' }, { key: 'jenis_solar', label: 'Jenis' },
    { key: 'jumlah', label: 'Jumlah', render: (r) => `${fmtNum(r.jumlah)} L`, export: (r) => Number(r.jumlah) || 0 },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} />, export: (r) => STATUS_LABEL[r.status] || r.status },
  ] },
  { key: 'penjualan-distribusi', label: 'Laporan Penjualan & Distribusi', api: '/api/laporan/penjualan-distribusi', cols: [
    { key: 'spj_nomor', label: 'No. SPJ', render: (r) => <span className="mono">{r.spj_nomor}</span> },
    { key: 'tanggal', label: 'Tanggal', render: (r) => fmtTgl(r.tanggal), export: (r) => isoLocal(r.tanggal) },
    { key: 'customer', label: 'Pelanggan' },
    { key: 'jenis_solar', label: 'Jenis' },
    { key: 'truk', label: 'Truk' },
    { key: 'supir', label: 'Supir' },
    { key: 'jumlah_perintah', label: 'Perintah', render: (r) => `${fmtNum(r.jumlah_perintah)} L`, export: (r) => Number(r.jumlah_perintah) || 0 },
    { key: 'jumlah_diterima', label: 'Diterima', render: (r) => `${fmtNum(r.jumlah_diterima)} L`, export: (r) => Number(r.jumlah_diterima) || 0 },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} />, export: (r) => STATUS_LABEL[r.status] || r.status },
  ] },
  { key: 'selisih', label: 'Laporan Selisih Volume', api: '/api/laporan/selisih-volume', cols: [
    { key: 'tanggal', label: 'Tanggal', render: (r) => fmtTgl(r.tanggal), export: (r) => isoLocal(r.tanggal) },
    { key: 'jenis', label: 'Sumber', render: (r) => r.jenis === 'loading' ? 'Loading' : 'Pengiriman', export: (r) => r.jenis },
    { key: 'spj_nomor', label: 'No. SPJ', render: (r) => <span className="mono">{r.spj_nomor}</span> },
    { key: 'customer', label: 'Pelanggan' },
    { key: 'truk', label: 'Truk' },
    { key: 'volume_diminta', label: 'Diminta/Acuan', render: (r) => r.volume_diminta != null ? `${fmtNum(r.volume_diminta)} L` : '—', export: (r) => Number(r.volume_diminta) || 0 },
    { key: 'volume_aktual', label: 'Aktual/Dibawa', render: (r) => r.volume_aktual != null ? `${fmtNum(r.volume_aktual)} L` : '—', export: (r) => Number(r.volume_aktual) || 0 },
    { key: 'jumlah_diterima', label: 'Diterima', render: (r) => r.jumlah_diterima != null ? `${fmtNum(r.jumlah_diterima)} L` : '—', export: (r) => Number(r.jumlah_diterima) || 0 },
    { key: 'selisih_volume', label: 'Selisih', render: (r) => <strong style={{ color: Number(r.selisih_volume) < 0 ? '#dc2626' : Number(r.selisih_volume) > 0 ? '#b45309' : '#16a34a' }}>{Number(r.selisih_volume) > 0 ? '+' : ''}{fmtNum(r.selisih_volume)} L</strong>, export: (r) => Number(r.selisih_volume) || 0 },
    { key: 'selisih_status', label: 'Status', render: (r) => <span className={`badge ${r.selisih_status === 'normal' ? 'badge-success' : r.selisih_status === 'dijelaskan' ? 'badge-info' : 'badge-warning'}`}>{r.selisih_status || '—'}</span>, export: (r) => r.selisih_status || '' },
    { key: 'selisih_alasan', label: 'Alasan' },
  ] },
];

export default function Laporan() {
  const { user } = useAuth();
  const [printMeta, setPrintMeta] = useState(null);
  const [type, setType] = useState('persediaan');
  const [awal, setAwal] = useState('');
  const [akhir, setAkhir] = useState('');
  const [tangkiId, setTangkiId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 100;
  const { data: tangkiData } = useData('/api/master/tangki');
  const tangkis = tangkiData?.data || [];
  const t = TYPES.find((x) => x.key === type);
  const params = new URLSearchParams();
  if (awal) params.set('tanggal_awal', awal);
  if (akhir) params.set('tanggal_akhir', akhir);
  if (type === 'persediaan' && tangkiId) params.set('tangki_id', tangkiId);
  if (statusFilter) params.set('status', statusFilter);
  if (q.trim()) params.set('q', q.trim());
  const queryUrl = `${t.api}?${params.toString()}`;
  const { data, loading, error } = useData(queryUrl, [type, awal, akhir, tangkiId, statusFilter, q]);
  const { data: settings } = useData('/api/settings');

  const ringkasan = data?.ringkasan || {};
  const rows = data?.data || [];
  const totalRows = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const cellText = (c, r) => (c.export ? c.export(r) : r[c.key] == null ? '' : r[c.key]);

  const [selected, setSelected] = useState(null);
  useEffect(() => { setPage(1); }, [type, awal, akhir, tangkiId, statusFilter, q]);

  const catatLaporan = (aksi) => {
    api.post('/api/audit/laporan', {
      nama: `${t.label}${aksi ? ' — ' + aksi : ''}`,
      filter: { tanggal_awal: awal || null, tanggal_akhir: akhir || null },
    }).catch(() => {});
  };

  const handlePrint = () => {
    setPrintMeta({
      nomor: 'RPT-' + new Date().toISOString().slice(0, 10).replace(/-/g, ''),
      user_nama: user?.nama || user?.username || '-',
      user_role: user?.role || '-',
    });
    catatLaporan('Cetak');
    setTimeout(() => window.print(), 100);
  };

  const handleExport = async (fmt) => {
    const headers = t.cols.map((c) => c.label);
    const dataRows = rows.map((r) => t.cols.map((c) => cellText(c, r)));
    const tgl = [awal, akhir].filter(Boolean).join('_') || 'semua';
    const base = `${t.label.replace(/\s+/g, '-')}_${tgl}`;
    if (fmt === 'csv') {
      exportCSV(`${base}.csv`, headers, dataRows);
    } else if (fmt === 'xlsx') {
      const sumRows = Object.entries(ringkasan).map(([k, v]) => [k.replace(/_/g, ' '), Number(v) || 0]);
      await exportXLSX(`${base}.xlsx`, headers, dataRows, sumRows.length ? { Ringkasan: [['Indikator', 'Nilai'], ...sumRows] } : {});
    }
    catatLaporan(fmt === 'xlsx' ? 'Excel' : 'CSV');
  };

  return (
    <div>
      <PageHead title="Laporan" subtitle="Rekapitulasi persediaan, pembelian, penjualan, dan distribusi solar" />
      {/* kop cetak */}
      <div className="print-kop" style={{ marginBottom: 10 }}>
        <div style={{ display:'flex', gap:12, alignItems:'flex-start' }}>
          <img src="/logo-jbsm.png" alt="Logo" style={{ width:44, height:44, objectFit:'contain' }} className="print-logo" />
          <div>
            <div className="kop-nama">{settings?.nama_perusahaan || 'SPPDS'}</div>
            <div className="kop-detail">
              {[settings?.alamat_perusahaan, settings?.telepon_perusahaan && `Telp: ${settings.telepon_perusahaan}`, settings?.npwp_perusahaan && `NPWP: ${settings.npwp_perusahaan}`].filter(Boolean).join(' | ')}
            </div>
            <div className="kop-detail" style={{ marginTop: 4 }}>
              <strong>{t.label}</strong>{(awal || akhir) ? ` · Periode: ${awal ? fmtTgl(awal) : '...'} s/d ${akhir ? fmtTgl(akhir) : '...'}` : ' · Semua periode'}
            </div>
          </div>
        </div>
        <div className="kop-dicetak" style={{ textAlign: 'right' }}>
          <div>Dicetak: {new Date().toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' })}</div>
          {printMeta && <div style={{ marginTop: 4 }}>No. Dokumen: <span className="mono">{printMeta.nomor}</span></div>}
          {printMeta && <div>Oleh: {printMeta.user_nama} ({printMeta.user_role})</div>}
        </div>
      </div>
      <div className="table-toolbar no-print">
        <select className="select-filter" value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </select>
        {type === 'persediaan' && (
          <select className="select-filter" value={tangkiId} onChange={(e) => setTangkiId(e.target.value)}>
            <option value="">Semua Tangki</option>
            {tangkis.map((tk) => <option key={tk.id} value={tk.id}>{tk.kode}</option>)}
          </select>
        )}
        <input className="select-filter" type="date" value={awal} onChange={(e) => setAwal(e.target.value)} />
        <span className="faint" style={{ fontSize: 12 }}>s/d</span>
        <input className="select-filter" type="date" value={akhir} onChange={(e) => setAkhir(e.target.value)} />
        <div className="grow" />
        <button className="btn btn-secondary btn-sm" onClick={() => handleExport('xlsx')} title="Export ke Excel (.xlsx) termasuk ringkasan"><Icon name="download" size={14} /> Excel</button>
        <button className="btn btn-secondary btn-sm" onClick={() => handleExport('csv')} title="Export ke CSV (buka di Excel)"><Icon name="download" size={14} /> CSV</button>
        <button className="btn btn-secondary btn-sm" onClick={handlePrint}><Icon name="printer" size={14} /> Cetak</button>
      </div>
      {error && <Alert type="danger">{error}</Alert>}

      {loading ? <Spinner /> : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 14 }}>
            {Object.entries(ringkasan).map(([k, v]) => (
              <div key={k} className="card" style={{ padding: '10px 14px', minWidth: 0 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 4 }}>{k.replace(/_/g, ' ')}</div>
                <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2 }} className="mono">{fmtNum(v)}</div>
              </div>
            ))}
          </div>
          {!rows.length ? <div className="card"><EmptyState title="Belum ada data untuk laporan ini" /></div> : (
            <div className="card">
              <div className="table-wrap"><table className="data-table">
                 <thead><tr>{(t.displayCols || t.cols).map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
                <tbody>{pageRows.map((r, i) => (
                   <tr key={i} style={{ cursor: "pointer" }} onClick={() => setSelected(r)}>{(t.displayCols || t.cols).map((c) => <td key={c.key}>{c.render ? c.render(r) : (r[c.key] ?? '-')}</td>)}</tr>
                ))}</tbody>
              </table></div>
            </div>
          )}
          <div className="print-signature" style={{ marginTop: 28 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24, fontSize: 12 }}>
              <div style={{ textAlign: 'center', minWidth: 180 }}>
                <div>Dibuat oleh,</div>
                <div style={{ height: 56 }} />
                <div style={{ borderTop: '1px solid #333', paddingTop: 4 }}>Admin / Petugas</div>
              </div>
              <div style={{ textAlign: 'center', minWidth: 180 }}>
                <div>Diketahui oleh,</div>
                <div style={{ height: 56 }} />
                <div style={{ borderTop: '1px solid #333', paddingTop: 4 }}>Pimpinan</div>
              </div>
            </div>
          </div>
        </>
      )}
      {selected && <LaporanDetailModal cols={t.cols} row={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}


function LaporanDetailModal({ cols, row, onClose }) {
  const r = row;
  return (
    <div className="modal-overlay open" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720 }}>
        <div className="modal-head">
          <h4>Detail Laporan</h4>
          <button type="button" className="btn btn-ghost" onClick={onClose} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
            {cols.map((c) => (
              <div key={c.key}>
                <div className="faint" style={{ fontSize: 11 }}>{c.label}</div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{c.render ? c.render(r) : (r[c.key] ?? '-')}</div>
              </div>
            ))}
          </div>
          
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}
