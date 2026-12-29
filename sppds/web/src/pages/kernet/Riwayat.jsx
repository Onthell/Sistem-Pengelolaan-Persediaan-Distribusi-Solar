import { useState } from 'react';
import { useData, fmtNum, fmtDate, fmtDateTime } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import BuktiPreview from '../../components/ui/BuktiPreview';
import BuktiUpload from '../../components/ui/BuktiUpload';
import { Icon } from '../../components/ui/Icon';
import { api } from '../../api/client';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

export default function KernetRiwayat() {
  const { data, loading, refresh } = useData('/api/kernet/riwayat');
  const [alert, setAlert] = useState(null);
  const [uploadRow, setUploadRow] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const rows = data?.data || [];
  const riwayatPager = usePagination(rows, { perPage: 25 });

  const simpanBukti = async (row, url) => {
    if (!url) return;
    setBusyId(row.spj_truk_id);
    setAlert(null);
    try {
      await api.put(`/api/kernet/tugas/${row.spj_truk_id}/bukti-keberangkatan`, { url });
      setAlert({ type: 'success', msg: `Bukti keberangkatan SPJ ${row.spj_nomor} berhasil diunggah.` });
      setUploadRow(null);
      refresh();
    } catch (e) {
      setAlert({ type: 'danger', msg: e.message || 'Gagal menyimpan bukti keberangkatan.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PageHead title="Riwayat Tugas" subtitle="Riwayat penugasan kernet pada SPJ yang telah selesai atau dibatalkan" />
      {alert && <Alert type={alert.type}>{alert.msg}</Alert>}
      {loading ? <Spinner /> : !rows.length ? (
        <div className="card"><EmptyState title="Belum ada riwayat" /></div>
      ) : (
        <div className="card">
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>No. SPJ</th><th>Tanggal</th><th>Pelanggan / Tujuan</th><th>Truk</th><th>Supir</th><th>Jumlah</th><th>Status</th><th>Bukti Keberangkatan</th></tr></thead>
            <tbody>{riwayatPager.paged.map((t) => (
              <tr key={t.spj_truk_id}>
                <td className="mono" style={{ fontWeight: 700 }}>{t.spj_nomor}</td>
                <td>{fmtDate(t.tanggal_pengiriman)}</td>
                <td>{t.customer || '-'}<div className="faint" style={{ fontSize: 11 }}>{t.tujuan || '-'}</div></td>
                <td className="mono">{t.truk_plat || '-'}</td>
                <td>{t.supir || '-'}</td>
                <td>{fmtNum(t.jumlah_perintah)} L</td>
                <td><StatusBadge status={t.spj_status} /></td>
                <td>
                  {t.kernet_bukti_keberangkatan_url ? (
                    <div>
                      <BuktiPreview url={t.kernet_bukti_keberangkatan_url} label="Bukti Keberangkatan" />
                      {t.kernet_bukti_at && <div className="faint" style={{ fontSize: 11, marginTop: 3 }}>{fmtDateTime(t.kernet_bukti_at)}</div>}
                    </div>
                  ) : t.spj_status === 'selesai' ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="badge badge-warning">Belum ada bukti</span>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => { setAlert(null); setUploadRow(t); }}>
                        <Icon name="upload" size={13} />Unggah Bukti
                      </button>
                    </div>
                  ) : (
                    <span className="badge badge-neutral">Dibatalkan</span>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
          <Pagination {...riwayatPager.pagerProps} label="riwayat" />
        </div>
      )}

      {uploadRow && (
        <div className="modal-overlay open" onClick={() => { if (!busyId) setUploadRow(null); }}>
          <div className="modal-box" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h4>Unggah Bukti Keberangkatan — {uploadRow.spj_nomor}</h4>
              <button type="button" className="btn btn-ghost" disabled={!!busyId} onClick={() => setUploadRow(null)} style={{ padding: 4 }}>
                <Icon name="x" size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="alert alert-warning" style={{ marginBottom: 12 }}>
                SPJ sudah selesai, tetapi bukti keberangkatan belum diunggah. Unggah foto/scan surat tugas yang sudah ditandatangani Supir &amp; Kernet.
              </div>
              <div className="card" style={{ padding: 12 }}>
                <BuktiUpload
                  label="Bukti Keberangkatan (Surat Tugas Bertanda Tangan)"
                  hint="Foto/scan surat tugas yang sudah ditandatangani Supir & Kernet (JPG/PNG/WebP/PDF, maks. 5 MB)."
                  value={uploadRow.kernet_bukti_keberangkatan_url || ''}
                  accept="image/*,.pdf,application/pdf"
                  disabled={busyId === uploadRow.spj_truk_id}
                  onChange={(url) => simpanBukti(uploadRow, url)}
                />
              </div>
              <div className="faint" style={{ fontSize: 12, marginTop: 10 }}>
                Truk: <strong className="mono">{uploadRow.truk_plat || '-'}</strong> · Supir: <strong>{uploadRow.supir || '-'}</strong>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" disabled={!!busyId} onClick={() => setUploadRow(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
