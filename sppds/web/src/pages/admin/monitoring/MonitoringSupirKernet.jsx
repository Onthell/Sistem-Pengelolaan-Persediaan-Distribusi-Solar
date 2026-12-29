import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../../api/client';
import { fmtNum, fmtDate, fmtDateTime } from '../../../hooks/useData';
import { PageHead, KpiCard, Spinner, EmptyState, Alert } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import { Icon } from '../../../components/ui/Icon';
import Pagination from '../../../components/ui/Pagination';
import usePagination from '../../../hooks/usePagination';

function localDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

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

const EMPTY_HISTORY = { loading: false, error: null, rows: [], total_spj: 0, total_tugas: 0, page: 1, per_page: 10, total_pages: 1, nama: '', telepon: null };

function RiwayatModal({ tipe, selected, history, onClose, onOpenSpj, onPage, onPerPage }) {
  if (!selected) return null;
  const lawanLabel = tipe === 'supir' ? 'Kernet' : 'Supir';
  return (
    <div className="modal-overlay open msk-riwayat-overlay" onClick={onClose}>
      <div className="modal-box msk-riwayat-modal" role="dialog" aria-modal="true"
        aria-label={`Riwayat SPJ ${selected.nama}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ minWidth: 0 }}>
            <h4 style={{ margin: 0 }}>Riwayat No. SPJ — {history.nama || selected.nama}</h4>
            <div className="msk-history-sub">
              {tipe === 'supir' ? 'Supir' : 'Kernet'} · seluruh periode
              {history.telepon ? ` · ${history.telepon}` : ''}
              {' · '}
              {history.loading ? 'memuat…' : `${history.total_spj} SPJ`}
            </div>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Tutup" style={{ padding: 4, flexShrink: 0 }}>
            <Icon name="x" size={16} />
          </button>
        </div>
        <div className="modal-body msk-riwayat-body">
          {history.loading ? (
            <div style={{ padding: 28 }}><Spinner /></div>
          ) : history.error ? (
            <div style={{ padding: 16 }}><Alert type="danger">{history.error}</Alert></div>
          ) : !history.rows.length ? (
            <EmptyState title={`Belum ada riwayat SPJ untuk ${selected.nama}`} />
          ) : (
            <div className="table-wrap"><table className="data-table msk-table msk-history-table">
              <thead><tr>
                <th>No. SPJ</th>
                <th>Tanggal</th>
                <th>Pelanggan &amp; Tujuan</th>
                <th>Truk &amp; {lawanLabel}</th>
                <th>Status</th>
                <th className="num">Aksi</th>
              </tr></thead>
              <tbody>{history.rows.map((r) => (
                <tr key={r.spj_truk_id} style={{ cursor: 'pointer' }} onClick={() => onOpenSpj(r.spj_id)}>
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
                    <div>
                      <span className="mono msk-plat">{r.nomor_polisi || '-'}</span>
                      {r.truk_kode ? <span className="faint" style={{ fontSize: 11.5 }}> {r.truk_kode}</span> : null}
                    </div>
                    {tipe === 'supir' ? (
                      <div className="faint" style={{ fontSize: 12, marginTop: 3 }}>
                        {r.kernet ? `Kernet: ${r.kernet}` : (r.kernet_usulan ? `Usulan kernet: ${r.kernet_usulan}` : 'Tanpa kernet')}
                      </div>
                    ) : (
                      <div className="faint" style={{ fontSize: 12, marginTop: 3 }}>Supir: {r.supir || '-'}</div>
                    )}
                  </td>
                  <td>
                    <StatusBadge status={r.spj_status} />
                    <div style={{ marginTop: 5 }}><PenandaBadge value={r.penanda} label={r.penanda_label} /></div>
                  </td>
                  <td className="num" onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenSpj(r.spj_id)}>
                      Detail
                    </button>
                  </td>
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
              onPage={onPage}
              onPerPage={onPerPage}
            />
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}

export default function MonitoringSupirKernet() {
  const navigate = useNavigate();
  const today = new Date();
  const defFrom = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000);
  const [dari, setDari] = useState(localDate(defFrom));
  const [sampai, setSampai] = useState(localDate(today));
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [tab, setTab] = useState('supir');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [history, setHistory] = useState(EMPTY_HISTORY);
  const [histPage, setHistPage] = useState(1);
  const [histPerPage, setHistPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  const load = useCallback(() => {
    setSelected(null);
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams();
    if (dari) qs.set('dari', dari);
    if (sampai) qs.set('sampai', sampai);
    if (search.trim()) qs.set('search', search.trim());
    if (status) qs.set('status', status);
    qs.set('page', String(page));
    qs.set('per_page', String(perPage));
    api.get(`/api/monitoring/supir-kernet?${qs.toString()}`)
      .then((r) => setData(r))
      .catch((e) => setError(e.message || 'Gagal memuat data monitoring.'))
      .finally(() => setLoading(false));
  }, [dari, sampai, search, status, page, perPage]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!selected) {
      setHistory(EMPTY_HISTORY);
      return undefined;
    }
    let cancelled = false;
    setHistory({ ...EMPTY_HISTORY, loading: true, nama: selected.nama, page: histPage, per_page: histPerPage });
    const qs = new URLSearchParams({ tipe: selected.tipe, id: selected.id, page: String(histPage), per_page: String(histPerPage) });
    api.get(`/api/monitoring/supir-kernet/riwayat?${qs.toString()}`)
      .then((r) => {
        if (cancelled) return;
        setHistory({
          loading: false,
          error: null,
          rows: r.data || [],
          total_spj: r.total_spj ?? 0,
          total_tugas: r.total_tugas ?? (r.data || []).length,
          page: r.page || 1,
          per_page: r.per_page || histPerPage,
          total_pages: r.total_pages || 1,
          nama: r.nama || selected.nama,
          telepon: r.telepon || null,
        });
      })
      .catch((e) => {
        if (cancelled) return;
        setHistory({ ...EMPTY_HISTORY, error: e.message || 'Gagal memuat riwayat SPJ.', nama: selected.nama });
      });
    return () => { cancelled = true; };
  }, [selected, histPage, histPerPage]);

  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const pilihRiwayat = (tipe, row) => {
    const id = tipe === 'supir' ? row.supir_id : row.kernet_id;
    if (!id) return;
    setHistPage(1);
    setSelected({ tipe, id, nama: row.nama });
  };

  const ring = data?.ringkasan || {};
  const supirRows = data?.supir || [];
  const kernetRows = data?.kernet || [];
  const supirPager = usePagination(supirRows, { perPage: 25, resetKey: `${dari}|${sampai}|${search}|${status}` });
  const kernetPager = usePagination(kernetRows, { perPage: 25, resetKey: `${dari}|${sampai}|${search}|${status}` });
  const spjRows = data?.spj || [];
  const spjTotal = data?.spj_total ?? spjRows.length;
  const spjPage = data?.spj_page || page;
  const spjTotalPages = data?.spj_total_pages || 1;
  const penandaOptions = data?.penanda_options || [];

  const resetFilter = () => {
    setDari(localDate(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000)));
    setSampai(localDate(new Date()));
    setSearch('');
    setStatus('');
    setPage(1);
  };

  const tabs = useMemo(() => ([
    { key: 'supir', label: `Kinerja Supir (${supirRows.length})` },
    { key: 'kernet', label: `Kinerja Kernet (${kernetRows.length})` },
    { key: 'spj', label: `Pantauan per SPJ (${spjTotal})` },
  ]), [supirRows.length, kernetRows.length, spjTotal]);

  return (
    <div className="msk-page">
      <PageHead
        title="Monitoring Supir & Kernet"
        subtitle="Pantau penugasan kernet, kesiapan cetak surat tugas, bukti keberangkatan, dan kinerja supir & kernet"
      />

      <div className="card msk-filter-card">
        <div className="msk-filter-grid">
          <div className="field">
            <label>Dari Tanggal</label>
            <input type="date" value={dari} onChange={(e) => { setDari(e.target.value); setPage(1); }} />
          </div>
          <div className="field">
            <label>Sampai Tanggal</label>
            <input type="date" value={sampai} onChange={(e) => { setSampai(e.target.value); setPage(1); }} />
          </div>
          <div className="field">
            <label>Pencarian</label>
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="No. SPJ, pelanggan, supir, kernet, plat..."
            />
          </div>
          <div className="field">
            <label>Status / Penanda</label>
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">Semua Status</option>
              {penandaOptions.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
          <div className="msk-filter-actions">
            <button type="button" className="btn btn-secondary" onClick={resetFilter}>Reset</button>
            <button type="button" className="btn btn-primary" onClick={load}>
              <Icon name="search" size={14} />Terapkan
            </button>
          </div>
        </div>
      </div>

      {error && <Alert type="danger">{error}</Alert>}

      <div className="grid grid-4 kpi-grid msk-kpi">
        <KpiCard label="Total SPJ" value={ring.total_spj ?? 0} note={`${ring.total_truk ?? 0} penugasan truk`} icon="list" tone="primary" />
        <KpiCard label="Belum Pilih Kernet" value={ring.spj_belum_pilih ?? 0} note="menunggu pilihan supir" icon="alert" tone="warning" />
        <KpiCard label="Siap Cetak" value={ring.siap_cetak ?? 0} note="surat tugas menunggu dicetak admin" icon="print" tone="primary" />
        <KpiCard label="Menunggu Bukti" value={ring.menunggu_bukti ?? 0} note="sudah berangkat, bukti belum diunggah" icon="upload" tone="warning" />
      </div>

      <div className="card msk-summary-strip">
        <div className="msk-sum-item">
          <span className="msk-sum-label">Dengan Kernet</span>
          <strong className="msk-sum-val">{ring.spj_dengan_kernet ?? 0}</strong>
        </div>
        <div className="msk-sum-item">
          <span className="msk-sum-label">Bukti Terunggah</span>
          <strong className="msk-sum-val" style={{ color: 'var(--success)' }}>{ring.bukti_terunggah ?? 0}</strong>
        </div>
        <div className="msk-sum-item">
          <span className="msk-sum-label">Selesai Tanpa Bukti</span>
          <strong className="msk-sum-val" style={{ color: ring.selesai_tanpa_bukti ? 'var(--danger)' : undefined }}>{ring.selesai_tanpa_bukti ?? 0}</strong>
        </div>
        <div className="msk-sum-item">
          <span className="msk-sum-label">Selesai Tanpa Kernet</span>
          <strong className="msk-sum-val">{ring.selesai_tanpa_kernet ?? 0}</strong>
        </div>
        <div className="msk-sum-item">
          <span className="msk-sum-label">Dibatalkan</span>
          <strong className="msk-sum-val">{ring.dibatalkan ?? 0}</strong>
        </div>
      </div>

      <div className="msk-tabs-row">
        <div className="tabs msk-tabs" role="tablist" aria-label="Monitoring Supir dan Kernet">
          {tabs.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
              className={`tab${tab === t.key ? ' active' : ''}`} onClick={() => { setTab(t.key); setSelected(null); }}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? <div className="card msk-content"><Spinner /></div> : !data ? <div className="card msk-content"><EmptyState title="Gagal memuat data" /></div> : (
        <div className="card msk-content">
          {tab === 'supir' && (
            <>
              <div className="msk-card-head">
                <span>Rekap kinerja supir pada periode terpilih · klik nama supir untuk melihat riwayat No. SPJ yang pernah diterima</span>
                <span className="badge badge-neutral">{supirRows.length} supir</span>
              </div>
              {!supirRows.length ? <EmptyState title="Belum ada data supir" /> : (
                <div className="table-wrap"><table className="data-table msk-table">
                  <thead><tr>
                    <th>Supir</th>
                    <th className="num">Total Tugas</th>
                    <th className="num">Selesai</th>
                    <th className="num">Berjalan</th>
                    <th className="num">Belum Berangkat</th>
                    <th className="num">Dengan Kernet</th>
                    <th className="num">Bukti Terunggah</th>
                    <th className="num">Tanpa Bukti</th>
                  </tr></thead>
                  <tbody>{supirPager.paged.map((s) => (
                    <tr key={s.supir_id || s.nama} className="msk-row-select"
                      onClick={() => pilihRiwayat('supir', s)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pilihRiwayat('supir', s); } }}
                      tabIndex={0}>
                      <td>
                        <strong>{s.nama}</strong>
                        {s.telepon ? <div className="faint" style={{ fontSize: 12, marginTop: 2 }}>{s.telepon}</div> : null}
                      </td>
                      <td className="num"><strong>{s.total_tugas ?? 0}</strong></td>
                      <td className="num">{s.selesai ?? 0}</td>
                      <td className="num">{s.berjalan ?? 0}</td>
                      <td className="num">{s.belum_berangkat ?? 0}</td>
                      <td className="num">{s.dengan_kernet ?? 0}</td>
                      <td className="num">
                        {s.bukti_terunggah ? <span className="badge badge-success">{s.bukti_terunggah}</span> : <span className="faint">0</span>}
                      </td>
                      <td className="num">
                        {s.tanpa_bukti ? <span className="badge badge-danger">{s.tanpa_bukti}</span> : <span className="faint">0</span>}
                      </td>
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
              <Pagination {...supirPager.pagerProps} label="supir" />
            </>
          )}

          {tab === 'kernet' && (
            <>
              <div className="msk-card-head">
                <span>Rekap kinerja kernet pada periode terpilih · klik nama kernet untuk melihat riwayat No. SPJ yang pernah diterima</span>
                <span className="badge badge-neutral">{kernetRows.length} kernet</span>
              </div>
              {!kernetRows.length ? <EmptyState title="Belum ada data kernet" desc="Tambahkan akun kernet agar dapat dipilih supir." /> : (
                <div className="table-wrap"><table className="data-table msk-table">
                  <thead><tr>
                    <th>Kernet</th>
                    <th>Akun</th>
                    <th className="num">Total Tugas</th>
                    <th className="num">Aktif</th>
                    <th className="num">Selesai</th>
                    <th className="num">Bukti Terunggah</th>
                    <th className="num">Belum Bukti</th>
                    <th className="num">Selesai Tanpa Bukti</th>
                    <th>Terakhir Ditugaskan</th>
                  </tr></thead>
                  <tbody>{kernetPager.paged.map((k) => (
                    <tr key={k.kernet_id} className="msk-row-select"
                      onClick={() => pilihRiwayat('kernet', k)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pilihRiwayat('kernet', k); } }}
                      tabIndex={0}>
                      <td>
                        <strong>{k.nama}</strong>
                        {k.telepon ? <div className="faint" style={{ fontSize: 12, marginTop: 2 }}>{k.telepon}</div> : null}
                      </td>
                      <td>
                        {k.punya_akun
                          ? <span className="badge badge-success mono">@{k.username}</span>
                          : <span className="badge badge-neutral">Belum ada akun</span>}
                      </td>
                      <td className="num"><strong>{k.total_tugas ?? 0}</strong></td>
                      <td className="num">{k.aktif ?? 0}</td>
                      <td className="num">{k.selesai ?? 0}</td>
                      <td className="num">
                        {k.bukti_terunggah ? <span className="badge badge-success">{k.bukti_terunggah}</span> : <span className="faint">0</span>}
                      </td>
                      <td className="num">{k.belum_bukti ?? 0}</td>
                      <td className="num">
                        {k.selesai_tanpa_bukti ? <span className="badge badge-danger">{k.selesai_tanpa_bukti}</span> : <span className="faint">0</span>}
                      </td>
                      <td className="faint" style={{ fontSize: 12 }}>
                        {k.terakhir_ditugaskan ? fmtDateTime(k.terakhir_ditugaskan) : '-'}
                      </td>
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
              <Pagination {...kernetPager.pagerProps} label="kernet" />
            </>
          )}

          {tab === 'spj' && (
            <>
              <div className="msk-card-head">
                <span>Klik baris untuk membuka detail SPJ &amp; mencetak Surat Tugas Kernet.</span>
                <span className="badge badge-neutral">{spjTotal} SPJ</span>
              </div>
              {!spjRows.length ? <EmptyState title="Tidak ada SPJ pada filter ini" /> : (
                <div className="table-wrap"><table className="data-table msk-table msk-spj-table">
                  <thead><tr>
                    <th>No. SPJ</th>
                    <th>Pelanggan &amp; Tujuan</th>
                    <th>Armada, Kru &amp; Status</th>
                    <th className="num">Aksi</th>
                  </tr></thead>
                  <tbody>{spjRows.map((s) => (
                    <tr key={s.spj_id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/admin/spj/${s.spj_id}`)}>
                      <td>
                        <div className="mono" style={{ fontWeight: 700 }}>{s.nomor}</div>
                        <div className="faint sub-date">{fmtDate(s.tanggal_pengiriman)}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{s.customer || '-'}</div>
                        <div className="faint sub-date">{s.tujuan || '-'}</div>
                      </td>
                      <td>
                        {(s.truk || []).map((t) => (
                          <div key={t.spj_truk_id} className="msk-truk-block">
                            <div className="msk-truk-line">
                              <span className="mono msk-plat">{t.nomor_polisi || '-'}</span>
                              {t.kode_truk ? <span className="faint" style={{ fontSize: 11.5 }}>{t.kode_truk}</span> : null}
                              <PenandaBadge value={t.penanda} label={t.penanda_label} />
                            </div>
                            <div className="msk-meta-row">
                              <span className="msk-meta-label">Supir</span>
                              <span>{t.supir || '-'}</span>
                            </div>
                            <div className="msk-meta-row">
                              <span className="msk-meta-label">Kernet</span>
                              {t.kernet ? (
                                <span>
                                  {t.kernet}
                                  {t.kernet_bukti_keberangkatan_url
                                    ? <span className="faint"> · Bukti {fmtDateTime(t.kernet_bukti_at)}</span>
                                    : null}
                                </span>
                              ) : (
                                <span className="faint">
                                  {t.kernet_usulan ? `Belum dipilih (usulan: ${t.kernet_usulan})` : 'Belum dipilih supir'}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </td>
                      <td className="num" onClick={(e) => e.stopPropagation()}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/admin/spj/${s.spj_id}`)}>
                          <Icon name="print" size={13} />Detail &amp; Cetak
                        </button>
                      </td>
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
              {spjRows.length > 0 && (
                <Pagination
                  label="SPJ"
                  page={spjPage}
                  totalPages={spjTotalPages}
                  total={spjTotal}
                  perPage={perPage}
                  perPageOptions={[25, 50, 100]}
                  onPage={setPage}
                  onPerPage={(n) => { setPerPage(n); setPage(1); }}
                />
              )}
            </>
          )}
        </div>
      )}

      {data?.periode && (
        <div className="msk-footer">
          Periode data: {fmtDate(data.periode.dari)} — {fmtDate(data.periode.sampai)} · Total {fmtNum(spjTotal)} SPJ
        </div>
      )}

      <RiwayatModal
        tipe={selected?.tipe || 'supir'}
        selected={selected}
        history={history}
        onClose={() => setSelected(null)}
        onOpenSpj={(spjId) => { setSelected(null); navigate(`/admin/spj/${spjId}`); }}
        onPage={setHistPage}
        onPerPage={(n) => { setHistPerPage(n); setHistPage(1); }}
      />
    </div>
  );
}
