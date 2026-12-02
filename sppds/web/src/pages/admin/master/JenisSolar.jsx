import MasterCrud from '../../../components/ui/MasterCrud';
import { StatusBadge } from '../../../components/ui/Badge';

export default function MasterJenisSolar() {
  return (
    <MasterCrud
      title="Jenis Solar"
      subtitle="Master jenis bahan bakar solar yang dikelola sistem"
      apiPath="/api/master/jenis-solar"
      menuKey="jenis-solar"
      searchKeys={['nama', 'kode']}
      initial={{ nama: '', kode: '', keterangan: '', is_active: true }}
      columns={[
        { key: 'kode', label: 'Kode', render: (r) => <span className="mono" style={{ fontWeight: 700 }}>{r.kode}</span> },
        { key: 'nama', label: 'Nama' },
        { key: 'keterangan', label: 'Keterangan', sortable: false },
        { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'normal' : 'kosong'} />, sortable: false },
      ]}
      fields={[
        { key: 'kode', label: 'Kode', required: true, placeholder: 'contoh: B50' },
        { key: 'nama', label: 'Nama', required: true, placeholder: 'contoh: Solar B50' },
        { key: 'keterangan', label: 'Keterangan', type: 'textarea' },
        { key: 'is_active', label: 'Aktif', type: 'select', options: [{ value: true, label: 'Aktif' }, { value: false, label: 'Nonaktif' }] },
      ]}
    />
  );
}