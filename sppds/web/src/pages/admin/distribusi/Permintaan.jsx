import { useState } from 'react';
import { useData, useMutate, fmtNum, fmtDate, fmtDateTime } from '../../../hooks/useData';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';
import { PageHead, Spinner, EmptyState, Alert, Field } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import { Icon } from '../../../components/ui/Icon';
import Combobox from '../../../components/ui/Combobox';
import BuktiPreview from '../../../components/ui/BuktiPreview';
import BuktiUpload from '../../../components/ui/BuktiUpload';
import { usePerm } from '../../../context/PermContext';
import { SpjModal } from './Spj';

export default function Permintaan() {
  const { data, loading, refresh } = useData('/api/permintaan');
  const { data: custData, refresh: custRefresh } = useData('/api/master/customers');
  const { data: jenisData } = useData('/api/master/jenis-solar');
  const { data: lokasiData, refresh: lokasiRefresh } = useData('/api/master/lokasi-customer');
  const { busy, run } = useMutate();
  const { perm } = usePerm();
  const canAddCustomer = perm('customer', 'add');
  const canCekStokPermintaan = (s) => s === 'baru' || s === 'stok_kurang';
  const canBuatSpjPermintaan = (s) => s === 'stok_cukup' || s === 'diproses';
  const [alert, setAlert] = useState(null);
  const [formAlert, setFormAlert] = useState(null);
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ customer_id: '', lokasi_id: '', jenis_solar_id: '', jumlah: '', tanggal_dibutuhkan: '', keterangan: '', surat_po_url: '' });
  const [customerText, setCustomerText] = useState('');
  const [lokasiText, setLokasiText] = useState('');
  const [spjForm, setSpjForm] = useState(null); // row permintaan yang dibuatkan SPJ
  const [detail, setDetail] = useState(null);
  const [poBusy, setPoBusy] = useState(false);

  const rows = data?.data || [];
  const { paged: pagedRows, pagerProps } = usePagination(rows, { perPage: 25 });
  const customers = custData?.data || [];
  const jenis = jenisData?.data || [];
  const lokasis = lokasiData?.data?.filter((l) => l.customer_id === form.customer_id) || [];

  const save = async (e) => {
    e.preventDefault();
    let cid = form.customer_id;
    if (!cid) {
      const q = customerText.trim();
      const exact = customers.find((c) => c.nama.toLowerCase() === q.toLowerCase());
      if (exact) cid = exact.id;
      else {
        setFormAlert({ type: 'danger', msg: q ? `Pelanggan "${q}" tidak cocok dengan rekomendasi. Pilih salah satu dari daftar yang muncul.` : 'Pelanggan wajib diisi.' });
        return;
      }
    }
    let lid = form.lokasi_id || null;
    const lokText = lokasiText.trim();
    let alamat = null;
    const lokPool = form.customer_id ? lokasis : (lokasiData?.data || []).filter((l) => l.customer_id === cid);
    if (!lid && lokText) {
      const exact = lokPool.find((l) => l.nama.toLowerCase() === lokText.toLowerCase());
      if (exact) lid = exact.id;
      else alamat = lokText; // lokasi bebas
    }
    if (!lid && !alamat) {
      setFormAlert({ type: 'danger', msg: 'Lokasi pengiriman wajib diisi. Pilih lokasi master atau ketik lokasi bebas.' });
      return;
    }
    try {
      await run('post', '/api/permintaan', { ...form, customer_id: cid, lokasi_id: lid, alamat, jumlah: Number(form.jumlah) });
      setShow(false); setAlert({ type: 'success', msg: 'Permintaan dicatat.' }); setFormAlert(null);
      setForm({ customer_id: '', lokasi_id: '', jenis_solar_id: '', jumlah: '', tanggal_dibutuhkan: '', keterangan: '', surat_po_url: '' });
      setCustomerText(''); setLokasiText('');
      refresh();
    } catch (err) { setFormAlert({ type: 'danger', msg: err.message }); }
  };

  // Quick-add: buat pelanggan baru langsung dari form, lalu pilih otomatis.
  const createCustomer = async (nama) => {
    const q = (nama || '').trim();
    if (!q) return;
    // Nama sudah ada (case-insensitive) → pakai yang existing, jangan bikin duplikat.
    const existing = customers.find((c) => (c.nama || '').toLowerCase() === q.toLowerCase());
    if (existing) {
      setCustomerText(existing.nama);
      setLokasiText('');
      setForm((f) => ({ ...f, customer_id: existing.id, lokasi_id: '' }));
      setFormAlert({ type: 'success', msg: `Pelanggan "${existing.nama}" sudah ada & dipilih.` });
      return;
    }
    if (!confirm(`Tambah pelanggan baru "${q}"? Detail lain bisa dilengkapi di menu Pelanggan & Lokasi.`)) return;
    try {
      const c = await run('post', '/api/master/customers', { nama: q, jenis_perusahaan: 'perusahaan' });
      custRefresh();
      setCustomerText(q);
      setLokasiText('');
      setForm((f) => ({ ...f, customer_id: c.id, lokasi_id: '' }));
      setFormAlert({ type: 'success', msg: `Pelanggan "${c.nama || q}" (${c.kode_pelanggan || 'baru'}) ditambahkan & dipilih.` });
    } catch (err) { setFormAlert({ type: 'danger', msg: err.message }); }
  };

  // Quick-add: buat lokasi baru untuk pelanggan terpilih, lalu pilih otomatis.
  const createLocation = async (nama) => {
    const q = (nama || '').trim();
    if (!q) return;
    if (!form.customer_id) { setFormAlert({ type: 'danger', msg: 'Pilih pelanggan terlebih dahulu sebelum menambah lokasi.' }); return; }
    const existing = lokasis.find((l) => (l.nama || '').toLowerCase() === q.toLowerCase());
    if (existing) {
      setLokasiText(existing.nama);
      setForm((f) => ({ ...f, lokasi_id: existing.id }));
      setFormAlert({ type: 'success', msg: `Lokasi "${existing.nama}" sudah ada & dipilih.` });
      return;
    }
    if (!confirm(`Tambah lokasi baru "${q}"? Koordinat bisa dilengkapi nanti di menu Pelanggan & Lokasi agar muncul di peta.`)) return;
    try {
      const l = await run('post', '/api/master/lokasi-customer', { customer_id: form.customer_id, nama: q });
      lokasiRefresh();
      setLokasiText(q);
      setForm((f) => ({ ...f, lokasi_id: l.id }));
      setFormAlert({ type: 'success', msg: `Lokasi "${l.nama || q}" ditambahkan & dipilih.` });
    } catch (err) { setFormAlert({ type: 'danger', msg: err.message }); }
  };

  const cekStok = async (p) => {
    try { const r = await run('put', `/api/permintaan/${p.id}/cek-stok`); setAlert({ type: r.status === 'stok_cukup' ? 'success' : 'warning', msg: `Stok tersedia ${fmtNum(r.stok_tersedia)} L → ${r.status === 'stok_cukup' ? 'STOK CUKUP' : 'STOK KURANG'}.` }); refresh(); }
    catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const saveSuratPo = async (url) => {
    if (!detail) return;
    setPoBusy(true);
    try {
      const r = await run('put', `/api/permintaan/${detail.id}/surat-po`, { surat_po_url: url || null });
      setDetail((d) => ({ ...d, surat_po_url: r.surat_po_url || '' }));
      setAlert({ type: 'success', msg: url ? 'Surat PO berhasil disimpan.' : 'Surat PO dihapus.' });
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
    finally { setPoBusy(false); }
  };

  return (
    <div>
      <PageHead title="Permintaan Solar" subtitle="Permintaan solar dari pelanggan — proses hingga dijadwalkan menjadi SPJ"
        actions={[<button key="add" className="btn btn-primary" onClick={() => { setShow(true); setAlert(null); setFormAlert(null); setCustomerText(''); setLokasiText(''); }}><Icon name="plus" size={14} />Buat Permintaan</button>]} />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}

      {loading ? <Spinner /> : !rows.length ? <div className="card"><EmptyState title="Belum ada permintaan" /></div> : (
        <div className="card">
          <div className="desktop-table">
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Nomor</th><th>Pelanggan</th><th>Jenis</th><th>Jumlah</th><th>Butuh</th><th>Status</th><th>Surat PO</th><th>Aksi</th></tr></thead>
              <tbody>{pagedRows.map((p) => (
                <tr key={p.id}>
                  <td><strong className="mono"><button type="button" className="link-num" onClick={() => setDetail(p)}>{p.nomor}</button></strong></td>
                  <td title={`${p.customer || ''}${p.lokasi ? ` · ${p.lokasi}` : ''}`}>{p.customer}{p.lokasi ? ` · ${p.lokasi}` : ''}</td>
                  <td>{p.jenis_solar}</td><td>{fmtNum(p.jumlah)} L</td>
                  <td>{fmtDate(p.tanggal_dibutuhkan)}</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td>{p.surat_po_url ? <a href={p.surat_po_url} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">Lihat PO</a> : '-'}</td>
                  <td><div className="td-actions">
                    {canCekStokPermintaan(p.status) && (p.status === 'baru' || p.status === 'stok_kurang') && <button className="btn btn-secondary btn-sm" onClick={() => cekStok(p)}><Icon name="gauge" size={12} />Cek Stok</button>}
                    {(p.status === 'stok_cukup' || p.status === 'diproses') && <button className="btn btn-primary btn-sm" onClick={() => { setSpjForm(p); setAlert(null); }}><Icon name="list" size={12} />Buat SPJ</button>}
                  </div></td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>
          <div className="mobile-cards">
            {pagedRows.map((p) => (
              <div key={p.id} className="mobile-card">
                <div className="mobile-card-head">
                  <div style={{ minWidth: 0 }}>
                    <div className="mobile-card-title mono"><button type="button" className="link-num" onClick={() => setDetail(p)}>{p.nomor}</button></div>
                    <div className="mobile-card-meta">{p.customer || '-'}{p.lokasi ? ` · ${p.lokasi}` : ''}</div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <div className="mobile-card-grid">
                  <div><div className="k">Jenis</div><div className="v">{p.jenis_solar || '-'}</div></div>
                  <div><div className="k">Jumlah</div><div className="v">{fmtNum(p.jumlah)} L</div></div>
                  <div><div className="k">Butuh</div><div className="v">{fmtDate(p.tanggal_dibutuhkan)}</div></div>
                  <div><div className="k">Surat PO</div><div className="v">{p.surat_po_url ? <a href={p.surat_po_url} target="_blank" rel="noreferrer">Lihat PO</a> : '-'}</div></div>
                </div>
                {(canCekStokPermintaan(p.status) || canBuatSpjPermintaan(p.status)) && (
                  <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {(p.status === 'baru' || p.status === 'stok_kurang') && <button className="btn btn-secondary btn-sm" onClick={() => cekStok(p)}><Icon name="gauge" size={12} />Cek Stok</button>}
                    {(p.status === 'stok_cukup' || p.status === 'diproses') && <button className="btn btn-primary btn-sm" onClick={() => { setSpjForm(p); setAlert(null); }}><Icon name="list" size={12} />Buat SPJ</button>}
                  </div>
                )}
              </div>
            ))}
          </div>
          <Pagination {...pagerProps} label="permintaan" />
        </div>
      )}

      {show && (
        <div className="modal-overlay open" onClick={() => setShow(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <form className="modal-body" onSubmit={save}>
              <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                <h4>Buat Permintaan</h4>
                <button type="button" className="btn btn-ghost" onClick={() => setShow(false)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              {formAlert && <Alert type={formAlert.type}>{formAlert.msg}</Alert>}
              <div className="form-grid">
                <div className="span-2"><Field label="Pelanggan" required>
                  <Combobox
                    options={customers}
                    label={(c) => `${c.kode_pelanggan ? `${c.kode_pelanggan} · ` : ''}${c.nama}`}
                    placeholder="Ketik nama pelanggan — rekomendasi muncul otomatis"
                    hint="Tidak ada rekomendasi cocok untuk pelanggan."
                    onSelect={(c) => setForm((f) => ({ ...f, customer_id: c.id, lokasi_id: '' }))}
                    onTyping={(t) => { setCustomerText(t); setLokasiText(''); setForm((f) => ({ ...f, customer_id: '', lokasi_id: '' })); }}
                    onCreate={canAddCustomer ? createCustomer : undefined}
                    createLabel={(t) => `Tambah pelanggan baru: "${t}"`}
                  />
                </Field></div>
                <Field label="Lokasi Pengiriman" required>
                  <Combobox
                    key={form.customer_id || 'none'}
                    options={lokasis}
                    label={(l) => l.nama}
                    placeholder={form.customer_id ? 'Ketik lokasi — pilih rekomendasi atau isi lokasi bebas' : 'Pilih pelanggan terlebih dahulu'}
                    hint={form.customer_id ? 'Tidak ada rekomendasi cocok. Anda bisa menyimpan teks ini sebagai lokasi bebas.' : 'Pilih pelanggan terlebih dahulu agar lokasi muncul.'}
                    onSelect={(l) => setForm((f) => ({ ...f, lokasi_id: l.id }))}
                    onTyping={(t) => { setLokasiText(t); setForm((f) => ({ ...f, lokasi_id: '' })); }}
                    onCreate={canAddCustomer && form.customer_id ? createLocation : undefined}
                    createLabel={(t) => `Tambah ke master lokasi: "${t}"`}
                  />
                </Field>
                <Field label="Jenis Solar" required>
                  <select value={form.jenis_solar_id} onChange={(e) => setForm({ ...form, jenis_solar_id: e.target.value })} required>
                    <option value="">— Pilih —</option>{jenis.map((j) => <option key={j.id} value={j.id}>{j.nama}</option>)}
                  </select>
                </Field>
                <Field label="Jumlah (L)" required><input type="number" value={form.jumlah} onChange={(e) => setForm({ ...form, jumlah: e.target.value })} required /></Field>
                <Field label="Tanggal Dibutuhkan" required><input type="date" value={form.tanggal_dibutuhkan} onChange={(e) => setForm({ ...form, tanggal_dibutuhkan: e.target.value })} required /></Field>
                <div className="span-2"><Field label="Keterangan"><textarea value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} /></Field></div>
                <div className="span-2">
                  <div className="faint" style={{ fontSize: 11, marginBottom: 4 }}>Surat PO (opsional)</div>
                  <BuktiUpload
                    label="Dokumen Surat PO"
                    hint="Biasanya berupa PDF (JPG/PNG/WebP/PDF, maks 5 MB)."
                    value={form.surat_po_url || ''}
                    onChange={(url) => setForm((f) => ({ ...f, surat_po_url: url }))}
                    allowClear
                  />
                </div>
              </div>
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShow(false)}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {spjForm && <SpjModal permintaan={spjForm} onClose={(r) => { setSpjForm(null); if (r?.ok) { setAlert({ type: 'success', msg: 'SPJ berhasil dibuat.' }); refresh(); } }} />}

      {detail && (
        <div className="modal-overlay open" onClick={() => setDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
            <div className="modal-head">
              <h4>Detail Permintaan — {detail.nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{detail.customer || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Lokasi</div><div>{detail.lokasi || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jenis Solar</div><div>{detail.jenis_solar || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah</div><div><strong>{fmtNum(detail.jumlah)} L</strong></div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal Dibutuhkan</div><div>{fmtDate(detail.tanggal_dibutuhkan)}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>SPJ</div><div>{detail.spj?.nomor ? <span className="mono">{detail.spj.nomor}</span> : '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Dibuat Oleh</div><div>{detail.created_by || '—'}{detail.created_at ? <span className="faint"> · {fmtDateTime(detail.created_at)}</span> : null}</div></div>
                <div className="span-2"><div className="faint" style={{ fontSize: 11 }}>Keterangan</div><div>{detail.keterangan || '—'}</div></div>
                <div className="span-2">
                  {detail.status === 'dibatalkan' ? (
                    <>
                      <div className="faint" style={{ fontSize: 11, marginBottom: 4 }}>Surat PO</div>
                      {detail.surat_po_url ? <BuktiPreview url={detail.surat_po_url} label="Surat PO" /> : <span className="faint">—</span>}
                    </>
                  ) : (
                    <BuktiUpload
                      label="Surat PO"
                      hint="Biasanya berupa PDF (opsional, bisa menyusul)."
                      value={detail.surat_po_url || ''}
                      onChange={saveSuratPo}
                      disabled={poBusy}
                      allowClear
                    />
                  )}
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}