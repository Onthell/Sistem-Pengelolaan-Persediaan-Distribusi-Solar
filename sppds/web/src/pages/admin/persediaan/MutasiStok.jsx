import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData, fmtNum, fmtDateTime } from '../../../hooks/useData';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';
import { PageHead, Spinner, EmptyState } from '../../../components/ui/common';
import { Icon } from '../../../components/ui/Icon';

function isKoreksi(m) {
  const t = `${m?.keterangan || ''} ${m?.referensi_tipe || ''}`.toLowerCase();
  return t.includes('koreksi') || t.includes('reversal') || t.includes('batal validasi') || t.includes('batal verifikasi');
}

export default function MutasiStok() {
  const [searchParams] = useSearchParams();
  const [tanggalAw, setTanggalAw] = useState('');
  const [tanggalAk, setTanggalAk] = useState('');
  const [tangkiId, setTangkiId] = useState(searchParams.get('tangki_id') || '');
  const [hanyaKoreksi, setHanyaKoreksi] = useState(false);
  const [selected, setSelected] = useState(null);
  const { data: tangkiData } = useData('/api/master/tangki');
  const tangkis = tangkiData?.data || [];
  const query = `/api/persediaan/mutasi-stok${tanggalAw ? `?tanggal_awal=${tanggalAw}` : ''}${tanggalAk ? `${tanggalAw ? '&' : '?'}tanggal_akhir=${tanggalAk}` : ''}${tangkiId ? `${(tanggalAw || tanggalAk) ? '&' : '?'}tangki_id=${tangkiId}` : ''}`;
  const { data, loading, refresh } = useData(query, [tanggalAw, tanggalAk, tangkiId]);

  const rows = useMemo(() => {
    const base = (data?.data || []).filter(Boolean);
    return hanyaKoreksi ? base.filter(isKoreksi) : base;
  }, [data, hanyaKoreksi]);

  const { paged: pagedRows, pagerProps } = usePagination(rows, {
    perPage: 25,
    resetKey: `${tanggalAw}|${tanggalAk}|${tangkiId}|${hanyaKoreksi}`,
  });

  const runningTotalMap = {};
  if (!tangkiId) {
    const sorted = [...rows].sort((a, b) => new Date(a.created_at || a.tanggal) - new Date(b.created_at || b.tanggal));
    let acc = 0;
    for (const r of sorted) {
      acc += r.jenis === 'masuk' ? Number(r.jumlah || 0) : -Number(r.jumlah || 0);
      runningTotalMap[r.id] = acc;
    }
  }

  return (
    <div>
      <PageHead title="Distribusi Solar" subtitle="Riwayat distribusi & pergerakan stok solar - masuk (penerimaan) & keluar (loading). Klik baris untuk detail." />
      <div className="table-toolbar">
        <select className="select-filter" value={tangkiId} onChange={(e) => setTangkiId(e.target.value)}>
          <option value="">Semua Tangki</option>
          {tangkis.map((t) => <option key={t.id} value={t.id}>{t.kode}</option>)}
        </select>
        <input className="select-filter" type="date" value={tanggalAw} onChange={(e) => setTanggalAw(e.target.value)} />
        <span className="faint" style={{ fontSize: 12 }}>s/d</span>
        <input className="select-filter" type="date" value={tanggalAk} onChange={(e) => setTanggalAk(e.target.value)} />
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input type="checkbox" checked={hanyaKoreksi} onChange={(e) => setHanyaKoreksi(e.target.checked)} />
          Hanya koreksi/reversal
        </label>
        <div className="grow" />
        <button className="btn btn-secondary btn-sm" onClick={refresh}><Icon name="history" size={12} />Muat Ulang</button>
      </div>

      {loading ? <Spinner /> : !rows.length ? <div className="card"><EmptyState title={hanyaKoreksi ? 'Tidak ada mutasi koreksi/reversal' : 'Belum ada distribusi solar'} /></div> : (
        <div className="card">
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Tanggal</th><th>Tangki (Kapal)</th><th>No. Penerimaan/SPJ</th><th>Pelanggan / Supplier</th><th>Unit / Keterangan</th><th>Masuk (L)</th><th>Keluar (L)</th><th>Stok Akhir (L)</th></tr></thead>
            <tbody>{pagedRows.map((m) => (
              <tr key={m.id} style={{ cursor: 'pointer' }} onClick={() => setSelected(m)}>
                <td>{fmtDateTime(m.tanggal)}</td>
                <td><strong className="mono">{m.tangki}</strong> {isKoreksi(m) && <span className="badge badge-warning" style={{ marginLeft: 6 }}>Koreksi</span>}</td>
                <td className="mono">{m.referensi_nomor || m.spj_nomor || m.penerimaan_nomor || m.referensi_tipe || '-'}</td>
                <td style={{ maxWidth: 160, whiteSpace: 'normal' }}>{m.jenis === 'keluar' ? (m.customer || '-') : (m.sumber_penerimaan === 'sumber_tidak_resmi' ? (m.asal_kapal || m.keterangan || '-') : (m.supplier || '-'))}{m.jenis === 'masuk' && m.sumber_penerimaan === 'sumber_tidak_resmi' && m.nama_pemilik_kapal ? <div className="faint" style={{ fontSize: 11 }}>{m.nama_pemilik_kapal}</div> : null}</td>
                <td style={{ maxWidth: 220, whiteSpace: 'normal' }}>
                  {m.jenis === 'keluar' ? (m.truk_kode || m.truk_nopol || m.keterangan || '-') : (m.asal_kapal ? `${m.asal_kapal}${m.nama_pemilik_kapal ? ' - ' + m.nama_pemilik_kapal : ''}` : (m.tugas_unit || m.kapten_nama || m.supplier || '-'))}
                  {m.keterangan ? <div className="faint" style={{ fontSize: 11, marginTop: 2 }}>{m.keterangan}</div> : null}
                </td>
                <td className="mono">{m.jenis === 'masuk' ? fmtNum(m.jumlah) : '-'}</td>
                <td className="mono">{m.jenis === 'keluar' ? fmtNum(m.jumlah) : '-'}</td>
                <td className="mono">{fmtNum(tangkiId ? m.saldo_sesudah : (runningTotalMap[m.id] ?? m.saldo_sesudah))}</td>
              </tr>
            ))}</tbody>
          </table></div>
          <Pagination {...pagerProps} label="mutasi" />
        </div>
      )}

      {selected && <MutasiDetailModal row={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function MutasiDetailModal({ row, onClose }) {
  const m = row;
  return (
    <div className="modal-overlay open" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
        <div className="modal-head">
          <h4>Detail Distribusi Solar</h4>
          <button type="button" className="btn btn-ghost" onClick={onClose} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px', marginBottom: 14 }}>
            <div><div className="faint" style={{ fontSize: 11 }}>Tanggal</div><div>{fmtDateTime(m.tanggal)}</div></div>
            <div><div className="faint" style={{ fontSize: 11 }}>Tangki (Kapal)</div><div><strong className="mono">{m.tangki}</strong></div></div>
            <div><div className="faint" style={{ fontSize: 11 }}>Jenis Solar</div><div>{m.jenis_solar || '-'}</div></div>
            <div><div className="faint" style={{ fontSize: 11 }}>Jenis Transaksi</div><div><span className={`badge ${m.jenis === 'masuk' ? 'badge-success' : 'badge-danger'}`}>{m.jenis === 'masuk' ? 'Masuk' : 'Keluar'}</span>{isKoreksi(m) ? <span className="badge badge-warning" style={{ marginLeft: 6 }}>Koreksi/Reversal</span> : null}</div></div>
            <div><div className="faint" style={{ fontSize: 11 }}>Jumlah</div><div className="mono">{fmtNum(m.jumlah)} L</div></div>
            <div><div className="faint" style={{ fontSize: 11 }}>Saldo Sebelum</div><div className="mono">{fmtNum(m.saldo_sebelum)} L</div></div>
            <div><div className="faint" style={{ fontSize: 11 }}>Saldo Sesudah</div><div className="mono">{fmtNum(m.saldo_sesudah)} L</div></div>
            <div><div className="faint" style={{ fontSize: 11 }}>Referensi</div><div>{m.referensi_nomor ? <span className="mono">{m.referensi_nomor}</span> : (m.referensi_tipe || '-')}</div></div>
          </div>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="card-head" style={{ padding: '8px 12px 0' }}><h3 style={{ fontSize: 13 }}>Detail</h3></div>
            <div style={{ padding: '6px 12px 12px', display: 'grid', gap: 6, fontSize: 12.5 }}>
              <div><span className="faint">Unit / Keterangan: </span>{m.jenis === 'keluar' ? (m.truk_kode || m.truk_nopol || m.keterangan || '-') : (m.sumber_penerimaan === 'sumber_tidak_resmi' ? (m.jetty || m.keterangan || '-') : (m.asal_kapal ? `${m.asal_kapal}${m.nama_pemilik_kapal ? ' - ' + m.nama_pemilik_kapal : ''}` : (m.tugas_unit || m.kapten_nama || m.supplier || '-')))}</div>
              <div><span className="faint">Pelanggan / Supplier: </span>{m.jenis === 'keluar' ? (m.customer || '-') : (m.sumber_penerimaan === 'sumber_tidak_resmi' ? `${m.asal_kapal || '-'}${m.nama_pemilik_kapal ? ' - ' + m.nama_pemilik_kapal : ''}` : (m.supplier || '-'))}</div>
              <div><span className="faint">Lokasi: </span>{m.lokasi || m.jetty || '-'}</div>
              {m.truk_kode && <div><span className="faint">Truk: </span><span className="mono">{m.truk_kode} {m.truk_nopol ? `- ${m.truk_nopol}` : ''}</span></div>}
              {m.penerimaan_nomor && <div><span className="faint">No. Penerimaan: </span><span className="mono">{m.penerimaan_nomor}</span></div>}
              {m.keterangan && <div><span className="faint">Keterangan: </span>{m.keterangan}</div>}
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}
