import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../../api/client';
import { fmtNum, fmtDate, fmtDateTime } from '../../../hooks/useData';
import { PageHead, KpiCard, Spinner, EmptyState, Alert } from '../../../components/ui/common';
import { Icon } from '../../../components/ui/Icon';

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

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams();
    if (dari) qs.set('dari', dari);
    if (sampai) qs.set('sampai', sampai);
    if (search.trim()) qs.set('search', search.trim());
    if (status) qs.set('status', status);
    api.get(`/api/monitoring/supir-kernet?${qs.toString()}`)
      .then((r) => setData(r))
      .catch((e) => setError(e.message || 'Gagal memuat data monitoring.'))
      .finally(() => setLoading(false));
  }, [dari, sampai, search, status]);

  useEffect(() => { load(); }, [load]);

  const ring = data?.ringkasan || {};
  const supirRows = data?.supir || [];
  const kernetRows = data?.kernet || [];
  const spjRows = data?.spj || [];
  const penandaOptions = data?.penanda_options || [];

  const resetFilter = () => {
    setDari(localDate(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000)));
    setSampai(localDate(new Date()));
    setSearch('');
    setStatus('');
  };

  const tabs = useMemo(() => ([
    { key: 'supir', label: `Kinerja Supir (${supirRows.length})` },
    { key: 'kernet', label: `Kinerja Kernet (${kernetRows.length})` },
    { key: 'spj', label: `Pantauan per SPJ (${spjRows.length})` },
  ]), [supirRows.length, kernetRows.length, spjRows.length]);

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
            <input type="date" value={dari} onChange={(e) => setDari(e.target.value)} />
          </div>
          <div className="field">
            <label>Sampai Tanggal</label>
            <input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} />
          </div>
          <div className="field">
            <label>Pencarian</label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="No. SPJ, pelanggan, supir, kernet, plat..."
            />
          </div>
          <div className="field">
            <label>Status / Penanda</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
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
              className={`tab${tab === t.key ? ' active' : ''}`} onClick={() => setTab(t.key)}>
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
                <span>Rekap kinerja supir pada periode terpilih</span>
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
                  <tbody>{supirRows.map((s) => (
                    <tr key={s.supir_id || s.nama}>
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
            </>
          )}

          {tab === 'kernet' && (
            <>
              <div className="msk-card-head">
                <span>Rekap kinerja kernet pada periode terpilih</span>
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
                  <tbody>{kernetRows.map((k) => (
                    <tr key={k.kernet_id}>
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
            </>
          )}

          {tab === 'spj' && (
            <>
              <div className="msk-card-head">
                <span>Klik baris untuk membuka detail SPJ &amp; mencetak Surat Tugas Kernet.</span>
                <span className="badge badge-neutral">{spjRows.length} SPJ</span>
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
                        <div className="faint" style={{ fontSize: 12, marginTop: 3 }}>{fmtDate(s.tanggal_pengiriman)}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{s.customer || '-'}</div>
                        <div className="faint" style={{ fontSize: 12, marginTop: 3 }}>{s.tujuan || '-'}</div>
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
            </>
          )}
        </div>
      )}

      {data?.periode && (
        <div className="msk-footer">
          Periode data: {fmtDate(data.periode.dari)} — {fmtDate(data.periode.sampai)} · Total {fmtNum(spjRows.length)} SPJ
        </div>
      )}
    </div>
  );
}
