import { useSearchParams } from 'react-router-dom';
import { PageHead } from '../../components/ui/common';
import KaptenTugasPengambilan from './TugasPengambilan';
import KaptenTugas from './Tugas';

/** Satu pintu untuk semua tugas lapangan Kapten: ambil solar di supplier,
 *  lalu konfirmasi penerimaan yang ditugaskan admin. */
export default function KaptenTugasSaya() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'konfirmasi' ? 'konfirmasi' : 'ambil';

  const setTab = (next) => {
    const p = new URLSearchParams(searchParams);
    if (next === 'konfirmasi') p.set('tab', 'konfirmasi');
    else p.delete('tab');
    setSearchParams(p, { replace: true });
  };

  return (
    <div>
      <PageHead title="Tugas Saya" subtitle="Ambil solar di supplier lalu konfirmasi penerimaan yang ditugaskan admin" />
      <div className="tabs" role="tablist" aria-label="Jenis tugas" style={{ marginBottom: 14 }}>
        <button type="button" role="tab" aria-selected={tab === 'ambil'} className={`tab${tab === 'ambil' ? ' active' : ''}`} onClick={() => setTab('ambil')}>Ambil Solar</button>
        <button type="button" role="tab" aria-selected={tab === 'konfirmasi'} className={`tab${tab === 'konfirmasi' ? ' active' : ''}`} onClick={() => setTab('konfirmasi')}>Konfirmasi Penerimaan</button>
      </div>
      {tab === 'ambil' ? <KaptenTugasPengambilan embedded /> : <KaptenTugas embedded />}
    </div>
  );
}
