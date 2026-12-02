import MasterCrud from '../../../components/ui/MasterCrud';
import { StatusBadge } from '../../../components/ui/Badge';
import { fmtDate } from '../../../hooks/useData';

export default function MasterSupplier() {
  return (
    <MasterCrud
      title="Supplier"
      subtitle="Pemasok solar (Pertamina, distributor, dll.)"
      apiPath="/api/master/suppliers"
      menuKey="supplier"
      searchKeys={['kode_supplier', 'nama', 'kontak_pic', 'telepon', 'npwp']}
      initial={{ kode_supplier: '', nama: '', jenis: 'perusahaan', alamat: '', telepon: '', email: '', npwp: '', kontak_pic: '', is_active: true }}
      columns={[
        { key: 'kode_supplier', label: 'Kode', render: (r) => <span className="mono" style={{ fontWeight: 700 }}>{r.kode_supplier || '—'}</span> },
        { key: 'nama', label: 'Nama', render: (r) => <strong>{r.nama}</strong> },
        { key: 'jenis', label: 'Tipe', render: (r) => <StatusBadge status={r.jenis === 'perusahaan' ? 'dikonfirmasi' : 'baru'} /> },
        { key: 'kontak_pic', label: 'Kontak PIC' },
        { key: 'npwp', label: 'NPWP', render: (r) => r.npwp ? <span className="mono">{r.npwp}</span> : '—' },
        { key: 'telepon', label: 'No. Telpon' },
        { key: 'tanggal', label: 'Tanggal Terdaftar', render: (r) => fmtDate(r.created_at) },
        { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'normal' : 'nonaktif'} /> },
      ]}
      fields={[
        { key: 'kode_supplier', label: 'Kode Supplier', placeholder: 'Otomatis (SLR-0001)' },
        { key: 'nama', label: 'Nama Supplier', required: true },
        { key: 'jenis', label: 'Tipe Supplier', type: 'select', options: [{ value: 'perusahaan', label: 'Perusahaan' }, { value: 'perorangan', label: 'Perorangan' }] },
        { key: 'kontak_pic', label: 'Kontak PIC' },
        { key: 'telepon', label: 'No. Telpon' },
        { key: 'email', label: 'Email', type: 'email' },
        { key: 'npwp', label: 'NPWP', placeholder: '00.000.000.0-000.000' },
        { key: 'alamat', label: 'Alamat', type: 'textarea', span2: true },
        { key: 'is_active', label: 'Aktif', type: 'select', options: [{ value: true, label: 'Aktif' }, { value: false, label: 'Nonaktif' }] },
      ]}
    />
  );
}