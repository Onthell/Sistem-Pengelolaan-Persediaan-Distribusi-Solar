import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../../context/AuthContext';
import { useData, useMutate, fmtNum, fmtDate, fmtDateTime, fmtListPlus } from '../../../hooks/useData';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';
import { api } from '../../../api/client';
import { PageHead, Spinner, EmptyState, Alert, Field } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import Timeline from '../../../components/ui/Timeline';
import BuktiPreview from '../../../components/ui/BuktiPreview';
import { Icon } from '../../../components/ui/Icon';
import { buildSpjDocument } from '../../../lib/spjPrint';
import { buildKernetSuratTugasDocument } from '../../../lib/kernetPrint';

function localDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function localTimeStr(d = new Date()) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function bentrokLabel(o) {
  if (!o?.bentrok_spj) return '';
  let info = '';
  if (o.bentrok_sampai) {
    const d = new Date(o.bentrok_sampai);
    if (!isNaN(d)) info = ` (s.d. ${d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })})`;
  }
  return ` — bentrok ${o.bentrok_spj}${info}`;
}

export function SpjModal({ permintaan, spj, onClose }) {
  const isEdit = !!spj;
  const [form, setForm] = useState(() => {
    const now = new Date();
    if (spj) {
      return {
        permintaan_id: spj.permintaan_id || permintaan.id,
        tanggal_pengiriman: String(spj.tanggal_pengiriman || '').slice(0, 10),
        jam_mulai: spj.jam_mulai ? String(spj.jam_mulai).slice(0, 5) : '',
        keterangan: spj.keterangan || '',
        is_self_pickup: !!spj.is_self_pickup,
        customer_vessel: spj.customer_vessel || '',
        estimasi_hari: Number(spj.estimasi_hari || 0),
        estimasi_jam: spj.estimasi_jam != null ? Number(spj.estimasi_jam) : 1,
      };
    }
    return {
      permintaan_id: permintaan.id,
      tanggal_pengiriman: localDateStr(now),
      jam_mulai: localTimeStr(now), keterangan: '',
      is_self_pickup: false, customer_vessel: '',
      estimasi_hari: 0, estimasi_jam: 1,
    };
  });
  const [trukRows, setTrukRows] = useState(() => {
    if (spj && !spj.is_self_pickup && Array.isArray(spj.truk_list) && spj.truk_list.length) {
      return spj.truk_list.map((t) => ({ truk_id: t.truk_id || '', supir_id: t.supir_id || '', kernet_id: t.kernet_usulan_id || t.kernet_id || '' }));
    }
    return [{ truk_id: '', supir_id: '', kernet_id: '' }];
  });
  const excludeQs = isEdit ? `exclude_spj_id=${encodeURIComponent(spj.id)}` : '';
  const trukUrl = '/api/spj/truk-tersedia/tanggal/' + form.tanggal_pengiriman + (isEdit ? `?${excludeQs}` : '');
  const { data: trukData } = useData(trukUrl, [form.tanggal_pengiriman, spj?.id]);
  const jadwalQs = `tanggal=${encodeURIComponent(form.tanggal_pengiriman || '')}&jam_mulai=${encodeURIComponent(form.jam_mulai || '')}&estimasi_hari=${encodeURIComponent(form.estimasi_hari === '' ? 0 : form.estimasi_hari)}&estimasi_jam=${encodeURIComponent(form.estimasi_jam === '' ? 1 : form.estimasi_jam)}${excludeQs ? `&${excludeQs}` : ''}`;
  const { data: supirData } = useData('/api/spj/supir-tersedia?' + jadwalQs, [form.tanggal_pengiriman, form.jam_mulai, form.estimasi_hari, form.estimasi_jam, spj?.id]);
  const { data: kernetData } = useData('/api/spj/kernet-tersedia?' + jadwalQs, [form.tanggal_pengiriman, form.jam_mulai, form.estimasi_hari, form.estimasi_jam, spj?.id]);
  const { busy, run } = useMutate();
  const [err, setErr] = useState('');

  const truks = trukData?.data || [];
  const supirs = supirData?.data || [];
  const kernets = kernetData?.data || [];

  // Bersihkan pilihan supir/kernet yang menjadi bentrok setelah jadwal form berubah.
  useEffect(() => {
    const badSupir = new Set((supirData?.data || []).filter((s) => s.bentrok_spj).map((s) => s.id));
    const badKernet = new Set((kernetData?.data || []).filter((k) => k.bentrok_spj).map((k) => k.id));
    if (!badSupir.size && !badKernet.size) return;
    setTrukRows((prev) => {
      let changed = false;
      const next = prev.map((r) => {
        let nr = r;
        if (r.supir_id && badSupir.has(r.supir_id)) { nr = { ...nr, supir_id: '' }; changed = true; }
        if (r.kernet_id && badKernet.has(r.kernet_id)) { nr = { ...nr, kernet_id: '' }; changed = true; }
        return nr;
      });
      return changed ? next : prev;
    });
  }, [supirData, kernetData]);

  const supirBentrok = (id) => !!supirs.find((s) => s.id === id)?.bentrok_spj;
  const kernetBentrok = (id) => !!kernets.find((k) => k.id === id)?.bentrok_spj;

  const setRow = (i, patch) => setTrukRows((prev) => prev.map((r, idx) => idx === i ? { ...r, ...patch } : r));
  const addRow = () => setTrukRows((prev) => [...prev, { truk_id: '', supir_id: '', kernet_id: '' }]);
  const removeRow = (i) => setTrukRows((prev) => prev.length === 1 ? prev : prev.filter((_, idx) => idx !== i));

  const selectedTrukIds = trukRows.map((r) => r.truk_id).filter(Boolean);
  const totalKap = trukRows.reduce((sum, r) => {
    const t = truks.find((x) => x.id === r.truk_id);
    return sum + (t ? Number(t.kapasitas || 0) : 0);
  }, 0);
  const kapasitasKurang = totalKap < Number(permintaan.jumlah || 0);

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    const clean = trukRows.filter((r) => r.truk_id);
    if (!form.is_self_pickup) {
      if (!clean.length) { setErr('Minimal satu truk wajib dipilih.'); return; }
      if (clean.some((r) => !r.supir_id)) { setErr('Setiap truk wajib memiliki supir.'); return; }
      if (new Set(clean.map((r) => r.truk_id)).size !== clean.length) { setErr('Truk yang sama tidak boleh dipilih dua kali.'); return; }
      if (new Set(clean.map((r) => r.supir_id)).size !== clean.length) { setErr('Supir yang sama tidak boleh dipilih lebih dari satu kali dalam SPJ yang sama.'); return; }
    }
    const estHari = Number(form.estimasi_hari);
    const estJam = Number(form.estimasi_jam);
    if (!Number.isInteger(estHari) || !Number.isInteger(estJam) || estHari < 0 || estJam < 0 || estJam > 23 || (estHari === 0 && estJam === 0)) {
      setErr('Estimasi durasi wajib diisi (hari >= 0, jam 0-23, total > 0).'); return;
    }
    try {
      await run(isEdit ? 'put' : 'post', isEdit ? `/api/spj/${spj.id}` : '/api/spj', {
        ...form,
        estimasi_hari: estHari,
        estimasi_jam: estJam,
        customer_vessel: form.is_self_pickup ? (form.customer_vessel || null) : null,
        truk_ids: form.is_self_pickup ? [] : clean.map((r) => r.truk_id),
        supir_ids: form.is_self_pickup ? [] : clean.map((r) => r.supir_id),
        kernet_ids: form.is_self_pickup ? [] : clean.map((r) => r.kernet_id || null),
      });
      onClose({ ok: true });
    } catch (err2) { setErr(err2.message); }
  };

  return (
    <div className="modal-overlay open" onClick={() => onClose(null)}>
      <div className="modal-box" onClick={(ev) => ev.stopPropagation()} style={{ maxWidth: 760 }}>
        <div className="modal-head">
          <h4>{isEdit ? `Ubah SPJ — ${spj.nomor}` : `Buat SPJ — ${permintaan.nomor}`}</h4>
          <button type="button" className="btn btn-ghost" onClick={() => onClose(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
        </div>
        <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden', flex: 1 }}>
          <div className="modal-body">
          {err && <div className="alert alert-danger" style={{ marginBottom: 12 }}>{err}</div>}
          {isEdit && Number(spj.loading_menunggu || 0) > 0 && (
            <div className="alert alert-info" style={{ marginBottom: 12 }}>
              Terdapat {Number(spj.loading_menunggu)} antrian loading berstatus menunggu. Menyimpan perubahan SPJ akan membatalkan antrian tersebut.
            </div>
          )}
          <div className="stat-row" style={{ background: 'var(--n-50)', padding: '8px 10px', borderRadius: 6, marginBottom: 12, border: 'none' }}>
            <span className="k">{permintaan.customer} · {permintaan.jenis_solar}</span>
            <strong>{fmtNum(permintaan.jumlah)} L</strong>
          </div>
          <div className="form-grid">
            <div className="span-2"><Field label="Tanggal Pengiriman" required><input type="date" value={form.tanggal_pengiriman} onChange={(e) => { setForm({ ...form, tanggal_pengiriman: e.target.value }); setTrukRows([{ truk_id: '', supir_id: '', kernet_id: '' }]); }} required /></Field></div>
            <Field label="Jam Mulai"><input type="time" value={form.jam_mulai} onChange={(e) => setForm({ ...form, jam_mulai: e.target.value })} /></Field>
            <Field label="Estimasi Durasi (Hari)" required>
              <input type="number" min="0" step="1" value={form.estimasi_hari} onChange={(e) => setForm({ ...form, estimasi_hari: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0) })} required />
            </Field>
            <Field label="Estimasi Durasi (Jam)" required>
              <input type="number" min="0" max="23" step="1" value={form.estimasi_jam} onChange={(e) => setForm({ ...form, estimasi_jam: e.target.value === '' ? '' : Math.min(23, Math.max(0, parseInt(e.target.value, 10) || 0)) })} required />
            </Field>
            {(() => {
              const h = Number(form.estimasi_hari); const j = Number(form.estimasi_jam);
              if (!Number.isFinite(h) || !Number.isFinite(j) || h < 0 || j < 0 || (h === 0 && j === 0)) return <div className="span-2" style={{ fontSize: 12, color: 'var(--danger, #dc2626)' }}>Estimasi durasi wajib diisi (total &gt; 0).</div>;
              let etaText = '';
              try {
                const start = new Date(`${form.tanggal_pengiriman}T${form.jam_mulai || '00:00'}:00`);
                if (!isNaN(start)) { const eta = new Date(start.getTime() + (h * 24 + j) * 3600000); etaText = eta.toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
              } catch (_) {}
              return <div className="span-2" style={{ fontSize: 12, color: 'var(--text-muted)' }}>Estimasi: <strong>{h} hari {j} jam</strong>{etaText ? <> · ETA: <strong>{etaText}</strong></> : ''}</div>;
            })()}
            <div className="span-2">
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={form.is_self_pickup} onChange={(e) => setForm({ ...form, is_self_pickup: e.target.checked })} style={{ marginTop: 2 }} />
                <span>
                  <strong>Pelanggan ambil sendiri ke jetty (Self-Pickup)</strong>
                  <div className="faint" style={{ fontSize: 12, marginTop: 2 }}>Jika aktif, SPJ tidak memerlukan truk/supir. Setelah loading selesai, pengiriman otomatis tercatat selesai.</div>
                </span>
              </label>
            </div>
            {form.is_self_pickup && (
              <div className="span-2"><Field label="Nama Kapal / Kendaraan Customer (opsional)"><input value={form.customer_vessel} onChange={(e) => setForm({ ...form, customer_vessel: e.target.value })} placeholder="Contoh: KM. Bintang / Truk customer" /></Field></div>
            )}
          </div>

          {!form.is_self_pickup && <div style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 700 }}>Armada Truk</div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addRow}><Icon name="plus" size={12} />Tambah Truk</button>
            </div>
            {trukRows.map((row, i) => {
              const selectedTruk = truks.find((t) => t.id === row.truk_id);
              return (
                <div key={i} className="card" style={{ padding: 12, marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>Truk {i + 1}{selectedTruk ? ` · ${fmtNum(selectedTruk.kapasitas)} L` : ''}</div>
                    {trukRows.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeRow(i)} style={{ color: 'var(--danger)' }}>Hapus</button>}
                  </div>
                  <div className="form-grid">
                    <div className="span-2"><Field label="Truk (tersedia, tidak overlap)" required>
                      <select value={row.truk_id} onChange={(e) => {
                        const trukId = e.target.value;
                        const t = truks.find((x) => x.id === trukId);
                        const supirTetap = t?.supir_tetap_id && !supirBentrok(t.supir_tetap_id) ? t.supir_tetap_id : '';
                        const kernetTetap = t?.kernet_tetap_id && !kernetBentrok(t.kernet_tetap_id) ? t.kernet_tetap_id : '';
                        const supirKeep = supirTetap || (row.supir_id && !supirBentrok(row.supir_id) ? row.supir_id : '');
                        const kernetKeep = kernetTetap || (row.kernet_id && !kernetBentrok(row.kernet_id) ? row.kernet_id : '');
                        setRow(i, { truk_id: trukId, supir_id: supirKeep, kernet_id: kernetKeep });
                      }} required>
                        <option value="">— Pilih truk —</option>
                        {truks.map((t) => {
                          const taken = selectedTrukIds.includes(t.id) && t.id !== row.truk_id;
                          return <option key={t.id} value={t.id} disabled={taken}>{t.kode_truk ? `${t.kode_truk} · ` : ''}{t.nomor_polisi} · {fmtNum(t.kapasitas)} L{taken ? ' (sudah dipilih)' : ''}</option>;
                        })}
                      </select>
                    </Field></div>
                    <Field label="Supir" required>
                      <select value={row.supir_id} onChange={(e) => setRow(i, { supir_id: e.target.value })} required>
                        <option value="">— Pilih supir —</option>
                        {supirs.map((s) => {
                          const bentrok = !!s.bentrok_spj;
                          return <option key={s.id} value={s.id} disabled={bentrok}>{s.nama}{bentrok ? bentrokLabel(s) : ''}</option>;
                        })}
                      </select>
                    </Field>
                    <Field label="Usulan Kernet (opsional)">
                      <select value={row.kernet_id || ''} onChange={(e) => setRow(i, { kernet_id: e.target.value })}>
                        <option value="">— Tanpa kernet —</option>
                        {kernets.map((k) => {
                          const bentrok = !!k.bentrok_spj;
                          return <option key={k.id} value={k.id} disabled={bentrok}>{k.nama}{bentrok ? bentrokLabel(k) : ''}</option>;
                        })}
                      </select>
                    </Field>
                  </div>
                </div>
              );
            })}
            <div className="faint" style={{ fontSize: 12, marginTop: 4 }}>
              Total kapasitas terpilih: <strong style={{ color: kapasitasKurang ? 'var(--danger)' : 'var(--text)' }}>{fmtNum(totalKap)} L</strong> / kebutuhan {fmtNum(permintaan.jumlah)} L
              {kapasitasKurang ? <span style={{ color: 'var(--danger)' }}> — kapasitas total masih kurang</span> : <span style={{ color: 'var(--success)' }}> — cukup</span>}
            </div>
            <div className="faint" style={{ fontSize: 12, marginTop: 4 }}>
              Kernet yang dipilih di sini hanya <strong>usulan/rekomendasi</strong>. Supir menentukan kernet pendamping final saat mengecek SPJ di Dashboard Supir.
            </div>
            {(supirs.some((s) => s.bentrok_spj) || kernets.some((k) => k.bentrok_spj)) && (
              <div className="faint" style={{ fontSize: 12, marginTop: 4 }}>
                Supir/kernet bertanda <strong>bentrok</strong> dinonaktifkan karena masih bertugas pada jadwal lain (termasuk jeda setelah estimasi selesai).
              </div>
            )}
          </div>}

          <div className="form-grid" style={{ marginTop: 14 }}>
            <div className="span-2"><Field label="Keterangan"><textarea value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} /></Field></div>
          </div>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-secondary" onClick={() => onClose(null)}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : (isEdit ? 'Simpan Perubahan' : 'Buat SPJ')}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** Modal pilih permintaan eligible untuk dibuatkan SPJ (dipakai dari menu SPJ) */
export function PilihPermintaanModal({ onClose }) {
  const { data, loading } = useData('/api/spj/permintaan-eligible');
  const rows = data?.data || [];

  return (
    <div className="modal-overlay open" onClick={() => onClose(null)}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
        <div className="modal-body">
          <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
            <h4>Pilih Permintaan</h4>
            <button type="button" className="btn btn-ghost" onClick={() => onClose(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
          </div>
          <p style={{ margin: '0 0 12px', color: 'var(--text-muted)', fontSize: 13 }}>Tampil permintaan berstatus <em>stok cukup</em>/<em>diproses</em> yang belum punya SPJ. Pilih salah satu untuk melanjutkan.</p>
          {loading ? <Spinner /> : !rows.length ? <EmptyState title="Tidak ada permintaan eligible" desc="Belum ada permintaan berstatus stok cukup yang belum dibuatkan SPJ." /> : (
            <div className="eligible-list">
              {rows.map((r) => (
                <button key={r.id} type="button" className="eligible-item" onClick={() => onClose({ ok: true, permintaan: r })}>
                  <div className="eligible-line"><strong className="mono">{r.nomor}</strong> · {r.customer}{r.lokasi ? ` · ${r.lokasi}` : ''}</div>
                  <div className="eligible-sub">{r.jenis_solar} · {fmtNum(r.jumlah)} L · butuh {fmtDate(r.tanggal_dibutuhkan)}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Spj() {
  const { user } = useAuth();
  const { data, loading, refresh } = useData('/api/spj');
  const { data: settings } = useData('/api/settings');
  const [alert, setAlert] = useState(null);
  const [pick, setPick] = useState(false);
  const [spjForm, setSpjForm] = useState(null);
  const [editSpj, setEditSpj] = useState(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailAlert, setDetailAlert] = useState(null);
  const [operasionalSigner, setOperasionalSigner] = useState('');
  const [reqDetail, setReqDetail] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [printDoc, setPrintDoc] = useState(null);

  const rows = data?.data || [];
  const { paged: pagedRows, pagerProps: spjPagerProps } = usePagination(rows, { perPage: 25 });
  const detailTrukRows = detail?.truk_list || [];
  const { paged: pagedTruk, pagerProps: trukPagerProps } = usePagination(detailTrukRows, { perPage: 25, resetKey: detail?.id || '' });

  const isAdminRole = user?.role === 'admin';
  const detailTerminal = !!detail && ['selesai', 'dibatalkan', 'dalam_perjalanan', 'tiba'].includes(detail.status);
  const detailMenunggu = Number(detail?.loading_menunggu || 0);
  const detailProses = Number(detail?.loading_proses || 0);
  const detailSelesai = Number(detail?.loading_selesai || 0);
  let editReason = '';
  if (detail && isAdminRole) {
    if (detailTerminal) editReason = `SPJ berstatus "${detail.status}" tidak dapat diubah.`;
    else if (detailProses > 0) editReason = 'Masih ada loading berstatus proses; selesaikan dulu atau urungkan di Antrian Loading.';
    else if (detailSelesai > 0) editReason = 'Sudah ada loading selesai; lakukan reversal di Antrian Loading atau batalkan SPJ terlebih dahulu.';
  }
  const cancelReason = !isAdminRole ? '' : detailTerminal
    ? `SPJ berstatus "${detail.status}" tidak dapat dibatalkan.`
    : detailProses > 0
      ? 'Masih ada loading berstatus proses; selesaikan dulu atau urungkan di Antrian Loading.'
      : '';
  const canEdit = isAdminRole && !!detail && !editReason;
  const canCancel = isAdminRole && !!detail && !cancelReason;

  const openDetail = async (spj) => {
    setDetail(spj);
    const signer = spj?.penanggung_jawab || spj?.operasional_nama || '';
    setOperasionalSigner(signer);
    if (!signer.trim()) {
      setDetailAlert({ type: 'danger', msg: 'Penanggung Jawab / TTD Operasional wajib diisi sebelum mencetak.' });
    } else {
      setDetailAlert(null);
    }
    // Ambil data terbaru agar status loading (menunggu/proses/selesai) akurat saat modal dibuka.
    try {
      const fresh = await api.get(`/api/spj/${spj.id}`);
      if (fresh?.id) {
        setDetail((cur) => (cur && cur.id === spj.id ? { ...cur, ...fresh } : cur));
      }
    } catch (_) { /* pakai data baris yang sudah ada */ }
  };

  const closeDetail = () => {
    setDetail(null);
    setDetailAlert(null);
  };

  const openEdit = (spj) => {
    setDetail(null);
    setDetailAlert(null);
    setEditSpj(spj);
  };

  const cancelSpj = async (spj) => {
    const alasan = window.prompt(`Alasan pembatalan SPJ ${spj.nomor} (wajib, minimal 5 karakter):`);
    if (alasan == null) return;
    if (alasan.trim().length < 5) {
      setDetailAlert({ type: 'danger', msg: 'Alasan pembatalan minimal 5 karakter.' });
      return;
    }
    const menunggu = Number(spj.loading_menunggu || 0);
    const selesai = Number(spj.loading_selesai || 0);
    const extra = (menunggu > 0 || selesai > 0)
      ? ` Antrian loading menunggu akan dihapus${selesai > 0 ? ' dan loading selesai akan direversal stoknya' : ''}.`
      : '';
    if (!window.confirm(`Batalkan SPJ ${spj.nomor}? Permintaan akan kembali ke antrean diproses.${extra}`)) return;
    setCancelBusy(true);
    setDetailAlert(null);
    try {
      await api.put(`/api/spj/${spj.id}/batal`, { alasan: alasan.trim() });
      closeDetail();
      setAlert({ type: 'success', msg: `SPJ ${spj.nomor} berhasil dibatalkan. Permintaan kembali ke antrean.` });
      refresh();
    } catch (err) {
      setDetailAlert({ type: 'danger', msg: err.message || 'Gagal membatalkan SPJ.' });
    } finally {
      setCancelBusy(false);
    }
  };

  const handlePrint = async (spj) => {
    const signer = operasionalSigner.trim();
    if (!signer) {
      setDetailAlert({ type: 'danger', msg: 'Penanggung Jawab / TTD Operasional wajib diisi sebelum mencetak.' });
      return;
    }
    setPrinting(true);
    try {
      // Simpan ke data SPJ agar tidak perlu isi ulang
      try {
        const saved = await api.put(`/api/spj/${spj.id}/detail`, { penanggung_jawab: signer });
        if (saved?.id) setDetail((d) => d && d.id === spj.id ? { ...d, penanggung_jawab: saved.penanggung_jawab || signer } : d);
        setDetailAlert(null);
      } catch (saveErr) {
        setDetailAlert({ type: 'danger', msg: saveErr.message || 'Gagal menyimpan penanggung jawab.' });
        return;
      }

      const doc = await buildSpjDocument({ ...spj, operasional_nama: signer, penanggung_jawab: signer }, settings || {});
      setPrintDoc(doc);
      api.post('/api/audit/laporan', {
        nama: `SPJ ${spj.nomor || spj.id} - Cetak Surat Jalan/Tanda Terima`,
        filter: { spj_id: spj.id, nomor: spj.nomor, jenis: 'surat_jalan_tanda_terima', aksi: 'cetak' },
      }).catch(() => {});
      const cleanup = () => {
        document.body.classList.remove('print-spj-active');
        setPrintDoc(null);
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.body.classList.add('print-spj-active');
          window.print();
        });
      });
    } catch (err) {
      setDetailAlert({ type: 'danger', msg: err.message || 'Gagal mencetak SPJ.' });
      document.body.classList.remove('print-spj-active');
      setPrintDoc(null);
    } finally {
      setPrinting(false);
    }
  };

  const handlePrintKernet = async (spj, truk) => {
    if (!isAdminRole) {
      setDetailAlert({ type: 'danger', msg: 'Hanya admin yang dapat mencetak Surat Tugas Kernet.' });
      return;
    }
    if (!truk?.kernet_id) {
      setDetailAlert({ type: 'danger', msg: 'Kernet belum dipilih oleh supir untuk truk ini. Surat tugas belum dapat dicetak.' });
      return;
    }
    setPrinting(true);
    try {
      const doc = await buildKernetSuratTugasDocument({ ...spj, truk_list: spj.truk_list }, {
        ...truk,
        supir_nama: truk.supir_nama || spj.supir || '-',
        kernet_nama: truk.kernet_nama || '-',
      }, settings || {});
      setPrintDoc(doc);
      setDetailAlert(null);
      api.post('/api/audit/laporan', {
        nama: `SPJ ${spj.nomor || spj.id} - Cetak Surat Tugas Kernet (${truk.kernet_nama || '-'}, ${truk.nomor_polisi || '-'})`,
        filter: { spj_id: spj.id, spj_truk_id: truk.id || null, nomor: spj.nomor, kernet_id: truk.kernet_id, jenis: 'surat_tugas_kernet', aksi: 'cetak' },
      }).catch(() => {});
      const cleanup = () => {
        document.body.classList.remove('print-spj-active');
        setPrintDoc(null);
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.body.classList.add('print-spj-active');
          window.print();
        });
      });
    } catch (err) {
      setDetailAlert({ type: 'danger', msg: err.message || 'Gagal mencetak Surat Tugas Kernet.' });
      document.body.classList.remove('print-spj-active');
      setPrintDoc(null);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div>
      <PageHead title="Surat Perintah Jalan (SPJ)" subtitle="1 SPJ dapat menggunakan 1 atau lebih truk. Jadwal truk, supir, dan kernet dicek agar tidak overlap."
        actions={[<button key="add" className="btn btn-primary" onClick={() => { setPick(true); setAlert(null); }}><Icon name="plus" size={14} />Buat SPJ</button>]} />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}

      {loading ? <Spinner /> : !rows.length ? <div className="card"><EmptyState title="Belum ada SPJ" desc="Buat SPJ dari permintaan yang stoknya cukup." /></div> : (
        <div className="card">
          <div className="desktop-table">
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Nomor</th><th>Permintaan</th><th>Pelanggan</th><th>Truk</th><th>Supir</th><th>Kernet</th><th>Jumlah</th><th>Tgl Kirim</th><th>Dibuat Oleh</th><th>Status</th></tr></thead>
              <tbody>{pagedRows.map((s) => (
                <tr key={s.id}>
                  <td><strong className="mono"><button type="button" className="link-num" onClick={() => openDetail(s)}>{s.nomor}</button></strong></td>
                  <td className="mono">{s.permintaan_nomor ? <button type="button" className="link-num" onClick={async () => { try { const r = await api.get(`/api/permintaan/${s.permintaan_id}`); setReqDetail(r); } catch { setReqDetail({ nomor: s.permintaan_nomor, _error: true }); } }}>{s.permintaan_nomor}</button> : '-'}</td>
                  <td title={s.customer || ''}>{s.customer}</td>
                  {(() => { const tp = fmtListPlus(s.truk_plat); return <td className="mono" title={tp.title}><strong>{tp.text}</strong></td>; })()}
                  {(() => { const sp = fmtListPlus(s.supir); return <td title={sp.title}>{sp.text}</td>; })()}
                  <td title={s.kernet ? s.kernet : (s.kernet_usulan ? `Usulan: ${s.kernet_usulan} (menunggu pilihan supir)` : '')}>
                    {s.kernet || (s.kernet_usulan ? <span className="faint">Usulan: {s.kernet_usulan}</span> : '-')}
                  </td>
                  <td>{fmtNum(s.jumlah_perintah)} L</td>
                  <td>{fmtDate(s.tanggal_pengiriman)}</td>
                  <td style={{ fontSize: 11.5 }}>{s.created_by || '-'}</td>
                  <td><StatusBadge status={s.status} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>

          <div className="mobile-cards">
            {pagedRows.map((s) => {
              const truk = fmtListPlus(s.truk_plat);
              const supir = fmtListPlus(s.supir);
              return (
                <div key={s.id} className="mobile-card">
                  <div className="mobile-card-head">
                    <div style={{ minWidth: 0 }}>
                      <div className="mobile-card-title mono"><button type="button" className="link-num" onClick={() => openDetail(s)}>{s.nomor}</button></div>
                      <div className="mobile-card-meta">{fmtDate(s.tanggal_pengiriman)} ? {s.customer || '-'}</div>
                    </div>
                    <StatusBadge status={s.status} />
                  </div>
                  <div className="mobile-card-grid">
                    <div><div className="k">Permintaan</div><div className="v mono">{s.permintaan_nomor || '-'}</div></div>
                    <div><div className="k">Jumlah</div><div className="v">{fmtNum(s.jumlah_perintah)} L</div></div>
                    <div><div className="k">Truk</div><div className="v mono" title={truk.title}>{truk.text || '-'}</div></div>
                    <div><div className="k">Supir</div><div className="v" title={supir.title}>{supir.text || '-'}</div></div>
                  </div>
                </div>
              );
            })}
          </div>
          <Pagination {...spjPagerProps} label="SPJ" />
        </div>
      )}

      {pick && <PilihPermintaanModal onClose={(r) => { setPick(false); if (r?.permintaan) setSpjForm(r.permintaan); }} />}
      {spjForm && <SpjModal key={spjForm.id || spjForm.nomor} permintaan={spjForm} onClose={(r) => { setSpjForm(null); if (r?.ok) { setAlert({ type: 'success', msg: 'SPJ berhasil dibuat.' }); refresh(); } }} />}
      {editSpj && (
        <SpjModal
          key={editSpj.id}
          permintaan={{
            id: editSpj.permintaan_id,
            nomor: editSpj.permintaan_nomor,
            customer: editSpj.customer,
            jenis_solar: editSpj.jenis_solar,
            jumlah: editSpj.jumlah_perintah,
          }}
          spj={editSpj}
          onClose={(r) => {
            const nomor = editSpj.nomor;
            setEditSpj(null);
            if (r?.ok) {
              setAlert({ type: 'success', msg: `SPJ ${nomor} berhasil diperbarui.` });
              refresh();
            }
          }}
        />
      )}

      {detail && (
        <div className="modal-overlay open" onClick={closeDetail}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680 }}>
            <div className="modal-head">
              <h4>Detail SPJ — {detail.nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={closeDetail} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              {detailAlert && <Alert type={detailAlert.type}>{detailAlert.msg}</Alert>}
              <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>
              {isAdminRole && (editReason || cancelReason) && (
                <div className="faint" style={{ fontSize: 12, marginBottom: 10 }}>
                  {editReason && <div>Ubah dinonaktifkan: {editReason}</div>}
                  {cancelReason && cancelReason !== editReason && <div>Batalkan dinonaktifkan: {cancelReason}</div>}
                </div>
              )}
              {isAdminRole && canEdit && detailMenunggu > 0 && (
                <div className="alert alert-info" style={{ marginBottom: 10 }}>
                  Ada {detailMenunggu} antrian loading berstatus menunggu. Menyimpan perubahan SPJ akan membatalkan antrian tersebut.
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>Permintaan</div><div className="mono">{detail.permintaan_nomor || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{detail.customer || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Lokasi</div><div>{detail.lokasi || detail.alamat || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jenis Solar</div><div>{detail.jenis_solar || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah Perintah</div><div><strong>{fmtNum(detail.jumlah_perintah)} L</strong></div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal Pengiriman</div><div>{fmtDate(detail.tanggal_pengiriman)}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jam Mulai</div><div>{detail.jam_mulai ? String(detail.jam_mulai).slice(0,5) : '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Estimasi Durasi</div><div>{Number(detail.estimasi_hari || 0)} hari {Number(detail.estimasi_jam || 0)} jam</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>ETA</div><div>{(() => { const h=Number(detail.estimasi_hari||0), j=Number(detail.estimasi_jam||0); const d=String(detail.tanggal_pengiriman||'').slice(0,10); if(!d) return '-'; const start=new Date(d+'T'+String(detail.jam_mulai||'00:00').slice(0,5)+':00'); if(isNaN(start)) return '-'; const eta=new Date(start.getTime()+ (h*24+j)*3600000); return eta.toLocaleString('id-ID',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}); })()}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Mode</div><div>{detail.is_self_pickup ? 'Ambil sendiri (Self-Pickup)' : 'Dikirim dengan truk'}</div></div>
                {detail.is_self_pickup && <div><div className="faint" style={{ fontSize: 11 }}>Kapal / Kendaraan Customer</div><div>{detail.customer_vessel || '—'}</div></div>}
                <div className="span-2"><div className="faint" style={{ fontSize: 11 }}>Truk</div><div className="mono">{detail.truk_plat || (detail.is_self_pickup ? '— (ambil sendiri)' : '—')}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Supir</div><div>{detail.supir || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Kernet (Final)</div><div>{detail.kernet || (detail.is_self_pickup ? '—' : 'Belum dipilih supir')}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Admin Pembuat SPJ</div><div>{detail.created_by || '—'}</div></div>
                <div className="span-2"><div className="faint" style={{ fontSize: 11 }}>Keterangan</div><div>{detail.keterangan || '—'}</div></div>
                <div className="span-2"><Field label="Penanggung Jawab / TTD Operasional (Cetak)"><input type="text" value={operasionalSigner} onChange={(e) => setOperasionalSigner(e.target.value)} placeholder="Nama admin yang bertanggung jawab & menandatangani" /></Field></div>
              </div>
              {Array.isArray(detail.truk_list) && detail.truk_list.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Daftar Armada &amp; Kernet</div>
                  <div className="table-wrap"><table className="data-table">
                    <thead><tr><th>Truk</th><th>Supir</th><th>Kernet Final</th><th>Usulan</th><th>Bukti Keberangkatan</th><th>Cetak Surat Tugas Kernet</th></tr></thead>
                    <tbody>
                      {pagedTruk.map((t, i) => (
                        <tr key={t.id || i}>
                          <td className="mono"><strong>{t.nomor_polisi || t.truk_id}</strong>{t.kode_truk ? <div className="faint" style={{ fontSize: 11 }}>{t.kode_truk} · {fmtNum(t.kapasitas)} L</div> : null}</td>
                          <td>{t.supir_nama || '—'}</td>
                          <td>{t.kernet_nama || <span className="badge badge-neutral">Belum dipilih supir</span>}</td>
                          <td className="faint">{t.kernet_usulan_nama || '—'}</td>
                          <td>
                            {t.kernet_bukti_keberangkatan_url ? (
                              <div>
                                <BuktiPreview url={t.kernet_bukti_keberangkatan_url} label="Bukti Keberangkatan" />
                                {t.kernet_bukti_at ? <div className="faint" style={{ fontSize: 10 }}>{fmtDateTime(t.kernet_bukti_at)}</div> : null}
                              </div>
                            ) : (
                              <span className="faint" style={{ fontSize: 11 }}>
                                {t.kernet_id ? 'Belum diunggah kernet' : '—'}
                              </span>
                            )}
                          </td>
                          <td>
                            {isAdminRole ? (
                              <button type="button" className="btn btn-secondary btn-sm" disabled={!t.kernet_id || printing}
                                title={!t.kernet_id ? 'Menunggu supir memilih kernet' : 'Cetak Surat Tugas Kernet'}
                                onClick={() => handlePrintKernet(detail, t)}>
                                <Icon name="print" size={13} />{t.kernet_id ? 'Cetak Surat Tugas' : 'Belum pilih kernet'}
                              </button>
                            ) : (
                              <span className="faint" style={{ fontSize: 11 }}>Hanya admin</span>
                            )}
                            {t.kernet_id && !t.kernet_bukti_keberangkatan_url ? (
                              <div className="faint" style={{ fontSize: 10, marginTop: 4 }}>Surat tugas dapat dicetak & ditandatangani Supir dan Kernet.</div>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                  <Pagination {...trukPagerProps} label="armada" />
                  {!detail.truk_list.some((t) => t.kernet_id) && !detail.is_self_pickup && (
                    <div className="alert alert-info" style={{ marginTop: 8 }}>Supir belum memilih kernet final. Minta supir memilih kernet di Dashboard Supir sebelum mencetak Surat Tugas Kernet.</div>
                  )}
                </div>
              )}

              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--n-100, #eee)' }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Riwayat Aktivitas</div>
                <Timeline refType="spj" refId={detail.id} />
              </div>
            </div>
            <div className="modal-foot" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary" onClick={closeDetail}>Tutup</button>
                {isAdminRole && (
                  <button type="button" className="btn btn-danger-outline" onClick={() => cancelSpj(detail)} disabled={!canCancel || cancelBusy} title={cancelReason || 'Batalkan SPJ dan kembalikan permintaan ke antrean'}>
                    {cancelBusy ? 'Membatalkan…' : 'Batalkan SPJ'}
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {isAdminRole && (
                  <button type="button" className="btn btn-secondary" onClick={() => openEdit(detail)} disabled={!canEdit} title={editReason || 'Ubah jadwal dan armada SPJ'}>
                    Ubah
                  </button>
                )}
                <button type="button" className="btn btn-primary" onClick={() => handlePrint(detail)} disabled={printing}>
                  <Icon name="print" size={14} /> {printing ? 'Menyiapkan…' : 'Cetak'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {reqDetail && (
        <div className="modal-overlay open" onClick={() => setReqDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
            <div className="modal-head">
              <h4>Detail Permintaan — {reqDetail.nomor || '—'}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setReqDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              {reqDetail._error ? <EmptyState title="Gagal memuat detail permintaan" /> : (<>
                <div style={{ marginBottom: 12 }}><StatusBadge status={reqDetail.status} /></div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px 16px' }}>
                  <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{reqDetail.customer?.nama || reqDetail.customer || '—'}</div></div>
                  <div><div className="faint" style={{ fontSize: 11 }}>Lokasi</div><div>{reqDetail.lokasi?.nama || reqDetail.lokasi || reqDetail.alamat || '—'}</div></div>
                  <div><div className="faint" style={{ fontSize: 11 }}>Jenis Solar</div><div>{reqDetail.jenis_solar?.nama || reqDetail.jenis_solar || '—'}</div></div>
                  <div><div className="faint" style={{ fontSize: 11 }}>Jumlah</div><div><strong>{fmtNum(reqDetail.jumlah)} L</strong></div></div>
                  <div><div className="faint" style={{ fontSize: 11 }}>Tanggal Dibutuhkan</div><div>{fmtDate(reqDetail.tanggal_dibutuhkan)}</div></div>
                  <div><div className="faint" style={{ fontSize: 11 }}>Dibuat Oleh</div><div>{reqDetail.created_by || '—'}{reqDetail.created_at ? <span className="faint"> · {fmtDateTime(reqDetail.created_at)}</span> : null}</div></div>
                  <div className="span-2"><div className="faint" style={{ fontSize: 11 }}>Keterangan</div><div>{reqDetail.keterangan || '—'}</div></div>
                  <div className="span-2">
                    <div className="faint" style={{ fontSize: 11, marginBottom: 4 }}>Surat PO</div>
                    {reqDetail.surat_po_url ? <BuktiPreview url={reqDetail.surat_po_url} label="Surat PO" /> : <span className="faint">—</span>}
                  </div>
                </div>
              </>)}
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setReqDetail(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}

      {printDoc && createPortal(
        <div className="spj-print-area" aria-hidden="true">
          <style>{`
            .spj-print-area { display: none; }
            @media print {
              body.print-spj-active .app-shell { display: none !important; }
              body.print-spj-active .spj-print-area { display: block !important; position: absolute; left: 0; top: 0; width: 100%; background: #fff; }
            }
            ${printDoc.style || ''}
          `}</style>
          <div dangerouslySetInnerHTML={{ __html: printDoc.body || '' }} />
        </div>,
        document.body
      )}
    </div>
  );
}