import { useState } from 'react';
import { useData, fmtNum, fmtDate, fmtDateTime } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import { api } from '../../api/client';
import BuktiUpload from '../../components/ui/BuktiUpload';

export default function KernetTugas() {
  const { data, loading, refresh } = useData('/api/kernet/tugas');
  const [alert, setAlert] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const rows = data?.data || [];

  const simpanBukti = async (row, url) => {
    if (!url) return;
    setBusyId(row.spj_truk_id);
    setAlert(null);
    try {
      await api.put(`/api/kernet/tugas/${row.spj_truk_id}/bukti-keberangkatan`, { url });
      setAlert({ type: 'success', msg: `Bukti keberangkatan SPJ ${row.spj_nomor} berhasil diunggah.` });
      refresh();
    } catch (e) {
      setAlert({ type: 'danger', msg: e.message || 'Gagal menyimpan bukti keberangkatan.' });
    } finally { setBusyId(null); }
  };

  return (
    <div>
      <PageHead title="Tugas Saya" subtitle="Daftar penugasan kernet — unggah bukti keberangkatan berupa surat tugas bertanda tangan" />
      {alert && <Alert type={alert.type}>{alert.msg}</Alert>}
      {loading ? <Spinner /> : !rows.length ? (
        <div className="card"><EmptyState title="Belum ada tugas aktif" desc={data?.profil_kernet === false ? 'Data master kernet belum tertaut dengan akun Anda.' : 'Anda belum ditugaskan sebagai kernet pada SPJ aktif.'} /></div>
      ) : (
        <div className="grid grid-2">
          {rows.map((t) => (
            <div key={t.spj_truk_id} className="card card-pad">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div className="mono" style={{ fontWeight: 700, fontSize: 14 }}>{t.spj_nomor}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{t.customer || '-'} — {t.tujuan || '-'}</div>
                </div>
                <StatusBadge status={t.spj_status} />
              </div>
              <div className="stat-row"><span className="k">Truk</span><strong className="mono">{t.truk_plat || '-'}{t.kode_truk ? ` (${t.kode_truk})` : ''}</strong></div>
              <div className="stat-row"><span className="k">Supir</span><strong>{t.supir || '-'}</strong></div>
              <div className="stat-row"><span className="k">Tanggal Kirim</span><strong>{fmtDate(t.tanggal_pengiriman)}</strong></div>
              <div className="stat-row"><span className="k">Jumlah</span><strong>{fmtNum(t.jumlah_perintah)} L</strong></div>
              <div className="stat-row"><span className="k">Status Pengiriman</span><strong style={{ textTransform: 'capitalize' }}>{(t.pengiriman_status || 'belum_berangkat').replace(/_/g, ' ')}</strong></div>

              <div className={`alert ${t.kernet_bukti_keberangkatan_url ? 'alert-success' : 'alert-warning'}`} style={{ marginTop: 10 }}>
                {t.kernet_bukti_keberangkatan_url ? (
                  <>Bukti keberangkatan sudah diunggah{t.kernet_bukti_at ? ` pada ${fmtDateTime(t.kernet_bukti_at)}` : ''}.</>
                ) : t.spj_status === 'selesai' ? (
                  <><strong>SPJ sudah selesai, tetapi bukti keberangkatan belum diunggah.</strong> Surat tugas tetap dapat diunggah sebagai bukti keberangkatan.</>
                ) : (
                  <><strong>Menunggu cetakan surat tugas dari Admin Kantor.</strong> Setelah surat tugas ditandatangani Supir dan Kernet, unggah foto/scan surat tugas di bawah ini.</>
                )}
              </div>

              <div className="card" style={{ padding: 12, marginTop: 8 }}>
                <BuktiUpload
                  label="Bukti Keberangkatan (Surat Tugas Bertanda Tangan)"
                  hint="Foto/scan surat tugas yang sudah ditandatangani Supir & Kernet (JPG/PNG/WebP/PDF, maks. 5 MB)."
                  value={t.kernet_bukti_keberangkatan_url || ''}
                  accept="image/*,.pdf,application/pdf"
                  disabled={busyId === t.spj_truk_id}
                  onChange={(url) => simpanBukti(t, url)}
                />
              </div>
              {busyId === t.spj_truk_id && (
                <div className="faint" style={{ fontSize: 12, marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Icon name="loading" size={13} /> Menyimpan bukti...
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
