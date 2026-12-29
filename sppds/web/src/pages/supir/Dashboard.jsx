import { useEffect, useState } from 'react';
import { useData, fmtNum, fmtDate, fmtDateTime } from '../../hooks/useData';
import { PageHead, KpiCard, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import { api } from '../../api/client';
import { Link, useSearchParams } from 'react-router-dom';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

export default function SupirDashboard() {
  const { data, loading, refresh } = useData('/api/dashboard/supir');
  const [searchParams, setSearchParams] = useSearchParams();
  const [detail, setDetail] = useState(null);
  const [opts, setOpts] = useState(null);
  const [optsLoading, setOptsLoading] = useState(false);
  const [optsError, setOptsError] = useState(null);
  const [savingTruk, setSavingTruk] = useState(null);
  const [saveAlert, setSaveAlert] = useState(null);

  const spj = data?.spj || [];
  const tugasPager = usePagination(spj, { perPage: 10 });

  const loadOpts = async (spjId) => {
    setOptsLoading(true);
    setOptsError(null);
    try {
      const r = await api.get(`/api/spj/${spjId}/kernet-options`);
      setOpts(r);
    } catch (e) {
      setOptsError(e.message || 'Gagal memuat data kernet.');
      setOpts(null);
    } finally { setOptsLoading(false); }
  };

  const openDetail = (s) => {
    setDetail(s);
    setOpts(null);
    setOptsError(null);
    setSaveAlert(null);
    loadOpts(s.id);
  };

  // Deep link dari notifikasi: /supir/dashboard?spj=<id> membuka detail SPJ terkait.
  const deepSpjId = searchParams.get('spj');
  useEffect(() => {
    if (!deepSpjId || loading) return undefined;
    let cancelled = false;
    const clearDeepLink = () => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('spj');
        return next;
      }, { replace: true });
    };
    const row = (data?.spj || []).find((x) => x.id === deepSpjId);
    if (row) {
      openDetail(row);
      clearDeepLink();
      return undefined;
    }
    api.get(`/api/spj/${deepSpjId}`)
      .then((fresh) => {
        if (cancelled || !fresh?.id) return;
        openDetail({
          ...fresh,
          tujuan: fresh.tujuan || fresh.lokasi || fresh.alamat || '',
          truk: fresh.truk_plat || (Array.isArray(fresh.truk_list)
            ? fresh.truk_list.map((t) => t.nomor_polisi).filter(Boolean).join(', ')
            : ''),
        });
        clearDeepLink();
      })
      .catch(() => { if (!cancelled) clearDeepLink(); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepSpjId, loading, data, setSearchParams]);

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat dashboard" />;

  const pilihKernet = async (truk, value) => {
    if (!detail) return;
    const nextId = value || null;
    if (nextId === (truk.kernet_id || null)) return;
    const label = nextId ? (opts?.kernet_tersedia || []).find((k) => k.id === nextId)?.nama || truk.kernet_nama || 'kernet' : null;
    if (nextId) {
      const msg = truk.kernet_id
        ? `Ganti kernet truk ${truk.nomor_polisi} menjadi ${label}? Bukti keberangkatan lama akan dihapus.`
        : `Pilih ${label} sebagai kernet truk ${truk.nomor_polisi}? Pilihan ini langsung final (tanpa approval admin).`;
      if (!window.confirm(msg)) return;
    } else if (!window.confirm(`Kosongkan kernet untuk truk ${truk.nomor_polisi}?`)) {
      return;
    }
    setSavingTruk(truk.id);
    setSaveAlert(null);
    try {
      await api.put(`/api/spj/${detail.id}/kernet-pilihan`, { spj_truk_id: truk.id, kernet_id: nextId });
      setSaveAlert({
        type: 'success',
        msg: nextId
          ? `Kernet ${label} ditugaskan pada truk ${truk.nomor_polisi}. Menunggu cetakan surat tugas dari Admin Kantor.`
          : `Kernet truk ${truk.nomor_polisi} dikosongkan.`,
      });
      await loadOpts(detail.id);
      refresh();
    } catch (e) {
      setSaveAlert({ type: 'danger', msg: e.message || 'Gagal menyimpan pilihan kernet.' });
    } finally { setSavingTruk(null); }
  };

  return (
    <div>
      <PageHead title="Dashboard Supir" subtitle="SPJ yang ditugaskan kepada Anda" />
      <div className="grid grid-4 kpi-grid" style={{ marginBottom: 14 }}>
        <KpiCard label="SPJ Aktif" value={spj.length} note="tugas belum selesai" icon="list" tone="primary" />
        <KpiCard label="Di Jetty" value={spj.filter((s) => s.status === 'menunggu_loading' || s.status === 'loading').length} note="menunggu / siap berangkat" icon="loading" tone="warning" />
        <KpiCard label="Dalam Perjalanan" value={spj.filter((s) => s.status === 'dalam_perjalanan' || s.status === 'tiba').length} note="di jalan / tiba" icon="delivery" tone="info" />
        <KpiCard label="Total Volume" value={`${fmtNum(spj.reduce((a, s) => a + Number(s.jumlah_perintah || 0), 0))} L`} note="seluruh tugas aktif" icon="tank" tone="success" />
      </div>

      <div className="card card-pad">
        <div className="card-head"><div><h3>Tugas Anda</h3><div className="desc">Klik nomor SPJ untuk cek detail dan memilih kernet pendamping truk</div></div>
        <Link to="/supir/tugas" className="btn btn-primary btn-sm">Tugas Pengiriman</Link></div>
        {!spj.length ? <EmptyState title="Tidak ada tugas aktif" desc="Anda tidak memiliki SPJ aktif saat ini." /> : (
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>No. SPJ</th><th>Pelanggan</th><th>Tujuan</th><th>Truk</th><th>Jumlah</th><th>Tanggal</th><th>Status</th></tr></thead>
            <tbody>{tugasPager.paged.map((s) => (
              <tr key={s.id}>
                <td><button type="button" className="link-num mono" onClick={() => openDetail(s)}>{s.nomor}</button></td>
                <td>{s.customer}</td><td>{s.tujuan || '-'}</td>
                <td className="mono">{s.truk}</td><td>{fmtNum(s.jumlah_perintah)} L</td><td>{fmtDate(s.tanggal_pengiriman)}</td>
                <td><StatusBadge status={s.status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <Pagination {...tugasPager.pagerProps} perPageOptions={[10, 25, 50, 100]} label="tugas" />
      </div>

      {detail && (
        <div className="modal-overlay open" onClick={() => setDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div className="modal-head">
              <h4>Detail SPJ — {detail.nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>Nomor SPJ</div><div className="mono">{detail.nomor || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{detail.customer || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tujuan</div><div>{detail.tujuan || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Truk</div><div className="mono">{detail.truk || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah</div><div>{fmtNum(detail.jumlah_perintah)} L</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal Kirim</div><div>{fmtDate(detail.tanggal_pengiriman)}</div></div>
              </div>

              <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>Kernet Pendamping</div>
                    <div className="faint" style={{ fontSize: 11 }}>Pilih kernet per truk. Pilihan langsung final, tanpa approval. Boleh berangkat tanpa kernet.</div>
                  </div>
                  <div className="faint" style={{ fontSize: 11 }}>Buffer jeda {opts?.buffer_jam ?? 0} jam</div>
                </div>
                {saveAlert && <Alert type={saveAlert.type}>{saveAlert.msg}</Alert>}
                {optsLoading ? <Spinner label="Memuat data kernet..." /> : optsError ? <Alert type="danger">{optsError}</Alert> : opts && (
                  <>
                    {!opts.boleh_pilih && (
                      <div className="alert alert-info" style={{ marginBottom: 8 }}>
                        {opts.alasan || 'Kernet tidak dapat diubah karena keberangkatan sudah berlangsung.'} Pilihan kernet terkunci.
                      </div>
                    )}
                    {(opts.truk || []).length === 0 ? <div className="faint">Tidak ada data truk pada SPJ ini.</div> : opts.truk.map((t) => {
                      const list = [...(opts.kernet_tersedia || [])];
                      if (t.kernet_id && !list.some((k) => k.id === t.kernet_id)) {
                        list.unshift({ id: t.kernet_id, nama: t.kernet_nama || 'Kernet terpilih', disabled_current: true });
                      }
                      const usulan = t.kernet_usulan_id;
                      return (
                        <div key={t.id} className="card" style={{ padding: 12, marginBottom: 8 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                            <div>
                              <strong className="mono">{t.nomor_polisi || '-'}</strong>
                              {t.kode_truk ? <span className="faint mono" style={{ fontSize: 11, marginLeft: 6 }}>{t.kode_truk}</span> : null}
                              <span className="faint" style={{ fontSize: 12, marginLeft: 8 }}>Supir: {t.supir_nama || '-'}</span>
                            </div>
                            {t.kernet_bukti_keberangkatan_url ? (
                              <span className="badge badge-success">Bukti terunggah</span>
                            ) : t.kernet_id && opts.boleh_pilih ? (
                              <span className="badge badge-warning">Menunggu cetakan surat tugas</span>
                            ) : t.kernet_id ? (
                              <span className="badge badge-info">Menunggu bukti keberangkatan</span>
                            ) : (
                              <span className="badge badge-neutral">Belum pilih kernet</span>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <select
                              value={t.kernet_id || ''}
                              disabled={!opts.boleh_pilih || savingTruk === t.id}
                              onChange={(e) => pilihKernet(t, e.target.value)}
                              style={{ flex: 1, minWidth: 220 }}
                            >
                              <option value="">— Tanpa kernet —</option>
                              {list.map((k) => (
                                <option key={k.id} value={k.id}>
                                  {k.nama}
                                  {k.id === usulan ? ' (usulan admin)' : ''}
                                  {k.id === t.kernet_id ? ' (terpilih)' : ''}
                                </option>
                              ))}
                            </select>
                            {savingTruk === t.id && <span className="faint" style={{ fontSize: 12 }}>Menyimpan...</span>}
                          </div>
                          {t.kernet_id && !t.kernet_bukti_keberangkatan_url && (
                            <div className="faint" style={{ fontSize: 11, marginTop: 6 }}>
                              {opts.boleh_pilih
                                ? 'Menunggu cetakan surat tugas dari Admin Kantor. Setelah ditandatangani Supir & Kernet, Kernet mengunggah bukti keberangkatan.'
                                : 'Sudah berangkat. Kernet belum mengunggah bukti keberangkatan.'}
                              {t.kernet_dipilih_at ? ` Dipilih ${fmtDateTime(t.kernet_dipilih_at)}.` : ''}
                            </div>
                          )}
                          {t.kernet_bukti_keberangkatan_url && (
                            <div style={{ fontSize: 11, marginTop: 6 }}>
                              Bukti keberangkatan sudah diunggah{t.kernet_bukti_at ? ` pada ${fmtDateTime(t.kernet_bukti_at)}` : ''}.
                              {t.kernet_id && opts.boleh_pilih ? ' Jika kernet diganti/dikosongkan, bukti lama akan dihapus.' : ''}
                            </div>
                          )}
                          {t.kernet_id && opts.boleh_pilih && (
                            <div style={{ marginTop: 6 }}>
                              <button type="button" className="btn btn-secondary btn-sm" disabled={savingTruk === t.id}
                                onClick={() => pilihKernet(t, '')}>
                                Kosongkan Kernet
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {(opts.kernet_tersedia || []).length === 0 && (
                      <div className="faint" style={{ fontSize: 11 }}>Belum ada kernet aktif berakun yang tersedia pada jadwal ini. Hubungi Admin Kantor untuk pendaftaran akun kernet.</div>
                    )}
                  </>
                )}
              </div>
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Tutup</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
