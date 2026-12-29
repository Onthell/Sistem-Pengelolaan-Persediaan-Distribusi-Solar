import { useState } from 'react';
import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { Icon } from '../../components/ui/Icon';
import { StatusBadge } from '../../components/ui/Badge';
import { exportCSV, exportXLSX } from '../../lib/export';
import { api } from '../../api/client';

const JENIS_LABEL = {
  bukti_loading: 'Bukti Loading',
  bukti_surat_jalan: 'Bukti Surat Jalan',
  bukti_tanda_terima: 'Bukti Serah Terima',
  bukti_selisih_loading: 'Bukti Selisih Loading',
  bukti_selisih_pengiriman: 'Bukti Selisih Pengiriman',
};

export default function Dokumen() {
  const [jenis, setJenis] = useState('');
  const [refType, setRefType] = useState('');
  const [awal, setAwal] = useState('');
  const [akhir, setAkhir] = useState('');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailRow, setDetailRow] = useState(null);

  const openDetail = async (r) => {
    setDetailRow(r);
    setDetail(null);
    if (r.ref_type === 'pengiriman') {
      try {
        const res = await api.get(`/api/pengiriman/${r.ref_id}`);
        setDetail(res?.data || res);
      } catch (_) { /* fallback ke data baris */ }
    }
  };

  const params = new URLSearchParams();
  if (jenis) params.set('jenis', jenis);
  if (refType) params.set('ref_type', refType);
  if (awal) params.set('tanggal_awal', awal);
  if (akhir) params.set('tanggal_akhir', akhir);
  if (search) params.set('search', search);
  const q = `/api/dokumen?${params.toString()}`;
  const { data, loading, error } = useData(q, [jenis, refType, awal, akhir, search]);
  const rows = data?.data || [];
  const { paged, pagerProps } = usePagination(rows, {
    perPage: 25,
    resetKey: `${jenis}|${refType}|${awal}|${akhir}|${search}`,
  });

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
                  {paged.map((r) => (
                    <tr key={`${r.ref_type}-${r.ref_id}-${r.jenis_dokumen}`}>
                      <td className="faint" style={{ fontSize: 11 }}>{fmtDate(r.tgl)}</td>
                      <td><span className="badge badge-info" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{JENIS_LABEL[r.jenis_dokumen] || r.jenis_dokumen}</span></td>
                      <td className="faint" style={{ fontSize: 11 }}>{r.ref_type}</td>
                      <td className="mono" style={{ fontSize: 11 }}>
                        {r.ref_nomor ? <button type="button" className="link-num" onClick={() => openDetail(r)}>{r.ref_nomor}</button> : '-'}
                      </td>
                      <td className="faint" style={{ fontSize: 11 }}>{r.uploader || '—'}</td>
                      <td>
                        <a href={r.url} target="_blank" rel="noreferrer" className="text-primary" style={{ fontSize: 11, textDecoration: 'underline' }}>{r.url}</a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <Pagination {...pagerProps} label="dokumen" />
            </div>
          )}
        </>
      )}

      {detailRow && (
        <div className="modal-overlay open" onClick={() => { setDetailRow(null); setDetail(null); }}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="modal-head">
              <h4>Detail Dokumen ? {detailRow.ref_nomor || '-'}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => { setDetailRow(null); setDetail(null); }} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              {detail?.status && <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>No. SPJ</div><div className="mono">{(detail && (detail.spj_nomor || detail.nomor)) || detailRow.ref_nomor || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Sumber</div><div>{detailRow.ref_type || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jenis Dokumen</div><div>{JENIS_LABEL[detailRow.jenis_dokumen] || detailRow.jenis_dokumen || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal</div><div>{fmtDate(detailRow.tgl)}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Uploader</div><div>{detailRow.uploader || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{detail?.customer || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tujuan</div><div>{detail?.lokasi || detail?.alamat || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Status</div><div>{detail?.status || '-'}</div></div>
                <div className="span-2"><div className="faint" style={{ fontSize: 11 }}>File/URL</div><div>{detailRow.url ? <a href={detailRow.url} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>Lihat bukti</a> : '-'}</div></div>
              </div>
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => { setDetailRow(null); setDetail(null); }}>Tutup</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
