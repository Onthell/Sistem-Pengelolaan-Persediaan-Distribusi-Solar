import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData, fmtNum, fmtDate } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import { Icon } from '../../../components/ui/Icon';
import Pagination from '../../../components/ui/Pagination';
import usePagination from '../../../hooks/usePagination';
import { useAuth } from '../../../context/AuthContext';
import { api } from '../../../api/client';

const PENANDA_TONE = {
  belum_pilih: 'badge-neutral',
  siap_cetak: 'badge-warning',
  menunggu_bukti: 'badge-info',
  bukti_terunggah: 'badge-success',
  selesai_tanpa_bukti: 'badge-danger',
  selesai_tanpa_kernet: 'badge-neutral',
  dibatalkan: 'badge-neutral',
};

function PenandaBadge({ value, label }) {
  return <span className={`badge ${PENANDA_TONE[value] || 'badge-neutral'}`}>{label || value}</span>;
}

const EMPTY_HISTORY = { loading: false, error: null, rows: [], total_spj: 0, total_tugas: 0, page: 1, per_page: 10, total_pages: 1, truk: null };

export default function MonitoringArmada() {
  const { data, loading } = useData('/api/monitoring/armada');
  const { user } = useAuth();
  const navigate = useNavigate();
  const canDetail = ['admin', 'super_admin'].includes(user?.role);
  const [selected, setSelected] = useState(null);
  const [history, setHistory] = useState(EMPTY_HISTORY);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const armadaPager = usePagination(data?.data || [], { perPage: 25 });

  useEffect(() => {
    if (!selected) {
      setHistory(EMPTY_HISTORY);
      return undefined;
    }
    let cancelled = false;
    setHistory({ ...EMPTY_HISTORY, loading: true, truk: selected, page, per_page: perPage });
    const qs = new URLSearchParams({ id: selected.id, page: String(page), per_page: String(perPage) });
    api.get(`/api/monitoring/armada/riwayat?${qs.toString()}`)
      .then((r) => {
        if (cancelled) return;
        setHistory({
          loading: false,
          error: null,
          rows: r.data || [],
          total_spj: r.total_spj ?? 0,
          total_tugas: r.total_tugas ?? (r.data || []).length,
          page: r.page || 1,
          per_page: r.per_page || perPage,
          total_pages: r.total_pages || 1,
          truk: r.truk || selected,
        });
      })
      .catch((e) => {
        if (cancelled) return;
        setHistory({ ...EMPTY_HISTORY, error: e.message || 'Gagal memuat riwayat SPJ truk.', truk: selected });
      });
    return () => { cancelled = true; };
  }, [selected, page, perPage]);

  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat data" />;

  const rows = data.data || [];
  const pagedRows = armadaPager.paged;
  const bukaTruk = (t) => { setPage(1); setSelected({ id: t.id, kode_truk: t.kode_truk, nomor_polisi: t.nomor_polisi }); };
  const trukAktif = history.truk || selected;
  const judulTruk = trukAktif
    ? `${trukAktif.nomor_polisi || '-'}${trukAktif.kode_truk ? ` (${trukAktif.kode_truk})` : ''}`
    : '';

  return (
    <div>
      <PageHead title="Monitoring Armada" subtitle="Kinerja dan status setiap truk — klik baris truk untuk melihat riwayat No. SPJ yang pernah diterima" />
      {!rows.length ? <div className="card"><EmptyState title="Belum ada truk" /></div> : (
        <div className="card">
          <div className="msk-card-head">
            <span>Klik baris truk untuk melihat riwayat No. SPJ yang pernah diterima</span>
            <span className="badge badge-neutral">{armadaPager.total} truk</span>
          </div>
          <div className="table-wrap"><table className="data-table msk-table">
            <thead><tr><th>Kode</th><th>Nomor Polisi</th><th>Kapasitas</th><th>Total SPJ</th><th>Total Volume</th><th>SPJ Terkini</th><th>Status Truk</th></tr></thead>
            <tbody>{pagedRows.map((t) => (
              <tr key={t.id} className="msk-row-select"
                onClick={() => bukaTruk(t)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bukaTruk(t); } }}
                tabIndex={0}>
                <td className="mono" style={{ fontWeight: 700 }}>{t.kode_truk || '—'}</td>
                <td><strong className="mono">{t.nomor_polisi}</strong></td>
                <td>{fmtNum(t.kapasitas)} L</td>
                <td>{t.total_spj ?? 0}</td>
                <td>{fmtNum(t.total_volume)} L</td>
                <td>{t.spj_kini ? <StatusBadge status={t.spj_kini} /> : '—'}</td>
                <td><StatusBadge status={t.truk_status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
          <Pagination {...armadaPager.pagerProps} label="truk" />
        </div>
      )}

      {selected && (
        <div className="modal-overlay open msk-riwayat-overlay" onClick={() => setSelected(null)}>
          <div className="modal-box msk-riwayat-modal" role="dialog" aria-modal="true"
            aria-label={`Riwayat SPJ truk ${judulTruk}`} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div style={{ minWidth: 0 }}>
                <h4 style={{ margin: 0 }}>Riwayat No. SPJ — {judulTruk}</h4>
                <div className="msk-history-sub">
                  Truk · seluruh periode
                  {trukAktif?.kapasitas ? ` · kapasitas ${fmtNum(trukAktif.kapasitas)} L` : ''}
                  {' · '}
                  {history.loading ? 'memuat…' : `${history.total_spj} SPJ`}
                </div>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)} aria-label="Tutup" style={{ padding: 4, flexShrink: 0 }}>
                <Icon name="x" size={16} />
              </button>
            </div>
            <div className="modal-body msk-riwayat-body">
              {history.loading ? (
                <div style={{ padding: 28 }}><Spinner /></div>
              ) : history.error ? (
                <div style={{ padding: 16 }}><Alert type="danger">{history.error}</Alert></div>
              ) : !history.rows.length ? (
                <EmptyState title={`Belum ada riwayat SPJ untuk truk ${judulTruk}`} />
              ) : (
                <div className="table-wrap"><table className="data-table msk-table msk-history-table">
                  <thead><tr>
                    <th>No. SPJ</th>
                    <th>Tanggal</th>
                    <th>Pelanggan &amp; Tujuan</th>
                    <th>Supir &amp; Kernet</th>
                    <th>Status</th>
                    {canDetail && <th className="num">Aksi</th>}
                  </tr></thead>
                  <tbody>{history.rows.map((r) => (
                    <tr key={r.spj_truk_id} style={canDetail ? { cursor: 'pointer' } : undefined}
                      onClick={canDetail ? () => { setSelected(null); navigate(`/admin/spj/${r.spj_id}`); } : undefined}>
                      <td><div className="mono msk-history-no">{r.nomor}</div></td>
                      <td>
                        {fmtDate(r.tanggal_pengiriman)}
                        {r.jam_mulai ? <div className="faint" style={{ fontSize: 12, marginTop: 2 }}>{String(r.jam_mulai).slice(0, 5)}</div> : null}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{r.customer || '-'}</div>
                        <div className="faint" style={{ fontSize: 12, marginTop: 2 }}>{r.tujuan || '-'}</div>
                      </td>
                      <td>
                        <div>Supir: <strong>{r.supir || '-'}</strong></div>
                        <div className="faint" style={{ fontSize: 12, marginTop: 3 }}>
                          {r.kernet ? `Kernet: ${r.kernet}` : (r.kernet_usulan ? `Usulan kernet: ${r.kernet_usulan}` : 'Tanpa kernet')}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={r.spj_status} />
                        <div style={{ marginTop: 5 }}><PenandaBadge value={r.penanda} label={r.penanda_label} /></div>
                      </td>
                      {canDetail && (
                        <td className="num" onClick={(e) => e.stopPropagation()}>
                          <button type="button" className="btn btn-secondary btn-sm"
                            onClick={() => { setSelected(null); navigate(`/admin/spj/${r.spj_id}`); }}>
                            Detail
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
            </div>
            <div className="modal-foot msk-modal-foot">
              {!history.loading && !history.error && history.total_tugas > 0 && (
                <Pagination
                  compact
                  label="penugasan"
                  page={history.page || 1}
                  totalPages={history.total_pages || 1}
                  total={history.total_tugas || 0}
                  perPage={history.per_page || 10}
                  perPageOptions={[10, 25, 50, 100]}
                  onPage={setPage}
                  onPerPage={(n) => { setPerPage(n); setPage(1); }}
                />
              )}
              <button type="button" className="btn btn-secondary" onClick={() => setSelected(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
