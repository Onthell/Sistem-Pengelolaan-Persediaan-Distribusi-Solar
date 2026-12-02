import { useState } from 'react';
import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { Icon } from '../../components/ui/Icon';
import { exportCSV, exportXLSX } from '../../lib/export';

const JENIS_LABEL = {
  bukti_loading: 'Bukti Loading',
  bukti_surat_jalan: 'Bukti Surat Jalan',
  bukti_tanda_terima: 'Bukti Tanda Terima',
  bukti_selisih_loading: 'Bukti Selisih Loading',
  bukti_selisih_pengiriman: 'Bukti Selisih Pengiriman',
};

export default function Dokumen() {
  const [jenis, setJenis] = useState('');
  const [refType, setRefType] = useState('');
  const [awal, setAwal] = useState('');
  const [akhir, setAkhir] = useState('');
  const [search, setSearch] = useState('');

  const params = new URLSearchParams();
  if (jenis) params.set('jenis', jenis);
  if (refType) params.set('ref_type', refType);
  if (awal) params.set('tanggal_awal', awal);
  if (akhir) params.set('tanggal_akhir', akhir);
  if (search) params.set('search', search);
  const q = `/api/dokumen?${params.toString()}`;
  const { data, loading, error } = useData(q, [jenis, refType, awal, akhir, search]);
  const rows = data?.data || [];

  const ringkasan = {
    total: rows.length,
    loading: rows.filter((r) => r.ref_type === 'loading').length,
    pengiriman: rows.filter((r) => r.ref_type === 'pengiriman').length,
  };

  const handleExport = async (fmt) => {
    const headers = ['Tanggal', 'Jenis Dokumen', 'Sumber', 'No. SPJ', 'Uploader', 'URL'];
    const dataRows = rows.map((r) => [
      fmtDate(r.tgl), JENIS_LABEL[r.jenis_dokumen] || r.jenis_dokumen,
      r.ref_type, r.ref_nomor, r.uploader || '—', r.url,
    ]);
    const base = 'dokumen_bukti';
    if (fmt === 'csv') {
      exportCSV(`${base}.csv`, headers, dataRows);
    } else if (fmt === 'xlsx') {
      const sumRows = Object.entries(ringkasan).map(([k, v]) => [k.replace(/_/g, ' '), Number(v) || 0]);
      await exportXLSX(`${base}.xlsx`, headers, dataRows, sumRows.length ? { Ringkasan: [['Indikator', 'Nilai'], ...sumRows] } : {});
    }
  };

  return (
    <div>
      <PageHead title="Dokumen & Bukti Terpusat" subtitle="Semua bukti pengiriman, loading, dan selisih volume di satu tempat" />
      <div className="table-toolbar no-print">
        <select className="select-filter" value={jenis} onChange={(e) => setJenis(e.target.value)}>
          <option value="">Semua Jenis Dokumen</option>
          {Object.entries(JENIS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="select-filter" value={refType} onChange={(e) => setRefType(e.target.value)}>
          <option value="">Semua Sumber</option>
          <option value="loading">Loading</option>
          <option value="pengiriman">Pengiriman</option>
        </select>
        <input className="select-filter" type="date" value={awal} onChange={(e) => setAwal(e.target.value)} />
        <span className="faint" style={{ fontSize: 12 }}>s/d</span>
        <input className="select-filter" type="date" value={akhir} onChange={(e) => setAkhir(e.target.value)} />
        <input className="select-filter" type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari No. SPJ / URL …" />
        <div className="grow" />
        <button className="btn btn-secondary btn-sm" onClick={() => handleExport('xlsx')} title="Export ke Excel (.xlsx)"><Icon name="download" size={14} /> Excel</button>
        <button className="btn btn-secondary btn-sm" onClick={() => handleExport('csv')} title="Export ke CSV (buka di Excel)"><Icon name="download" size={14} /> CSV</button>
      </div>
      {error && <Alert type="danger">{error}</Alert>}

      {loading ? <Spinner /> : (
        <>
          <div className="grid grid-3" style={{ marginBottom: 14 }}>
            <div className="card card-pad" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 24, fontWeight: 700 }} className="mono">{fmtNum(ringkasan.total)}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Dokumen</div>
            </div>
            <div className="card card-pad" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 24, fontWeight: 700 }} className="mono">{fmtNum(ringkasan.loading)}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Dari Loading</div>
            </div>
            <div className="card card-pad" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 24, fontWeight: 700 }} className="mono">{fmtNum(ringkasan.pengiriman)}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Dari Pengiriman</div>
            </div>
          </div>

          {!rows.length ? (
            <div className="card card-pad"><EmptyState title="Belum ada dokumen bukti" desc="Upload bukti melalui pengiriman atau loading untuk muncul di sini." /></div>
          ) : (
            <div className="card">
              <div className="table-wrap"><table className="data-table">
                <thead>
                  <tr>
                    <th>Tanggal</th><th>Jenis Dokumen</th><th>Sumber</th><th>No. SPJ</th><th>Uploader</th><th>File / URL</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.ref_type}-${r.ref_id}-${r.jenis_dokumen}`}>
                      <td className="faint" style={{ fontSize: 11 }}>{fmtDate(r.tgl)}</td>
                      <td><span className="badge badge-info" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{JENIS_LABEL[r.jenis_dokumen] || r.jenis_dokumen}</span></td>
                      <td className="faint" style={{ fontSize: 11 }}>{r.ref_type}</td>
                      <td className="mono" style={{ fontSize: 11 }}>{r.ref_nomor || '—'}</td>
                      <td className="faint" style={{ fontSize: 11 }}>{r.uploader || '—'}</td>
                      <td>
                        <a href={r.url} target="_blank" rel="noreferrer" className="text-primary" style={{ fontSize: 11, textDecoration: 'underline' }}>{r.url}</a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
