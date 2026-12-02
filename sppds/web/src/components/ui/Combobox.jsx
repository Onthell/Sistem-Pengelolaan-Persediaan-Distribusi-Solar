import { useState } from 'react';

// Highlight substring yang cocok (case-insensitive) pada label rekomendasi
function highlightMatch(text, q) {
  const t = String(text || '');
  const qq = (q || '').trim();
  const i = t.toLowerCase().indexOf(qq.toLowerCase());
  if (i < 0 || !qq) return t;
  return (<>{t.slice(0, i)}<strong style={{ fontWeight: 700 }}>{t.slice(i, i + qq.length)}</strong>{t.slice(i + qq.length)}</>);
}

/**
 * Combobox — input teks kosong dengan rekomendasi saat mengetik.
 * Pilihan: klik item, Enter (navigasi ↑/↓), atau Escape untuk menutup.
 * - `onSelect(item)` dipanggil saat pengguna memilih rekomendasi.
 * - `onTyping(text)` melaporkan teks mentah yang diketik (untuk validasi & resolve nama persis saat simpan).
 * - `onCreate(text)` (opsional) menampilkan baris aksi "tambah baru" di bawah rekomendasi.
 * - Dipasang ulang (remount) dengan `key` berbeda saat perlu di-reset.
 */
export default function Combobox({ onSelect, onTyping, onCreate, createLabel = (t) => `Tambah baru: "${t}"`, options = [], label = (o) => o.nama || '', sublabel, placeholder = '', hint = 'Tidak ada rekomendasi yang cocok.' }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const q = text.trim().toLowerCase();
  const matches = q ? options.filter((o) => label(o).toLowerCase().includes(q)).slice(0, 6) : [];
  const showList = open && !!text.trim();

  const pick = (o) => {
    onSelect(o);
    setText(label(o));
    setOpen(false);
    setActive(0);
  };

  const onKey = (e) => {
    if (!showList || !matches.length) {
      if (e.key === 'Escape') setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, matches.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(matches[active]); }
    else if (e.key === 'Escape') { setOpen(false); }
  };

  return (
    <div className="autocomplete-wrap">
      <input
        type="text"
        value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); if (onTyping) onTyping(e.target.value); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKey}
        placeholder={placeholder}
        autoComplete="off"
      />
      {showList && (
        <div className="autocomplete-list">
          {matches.length ? matches.map((o, i) => (
            <div key={o.id} className={`ac-item${i === active ? ' active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)}>
              {highlightMatch(label(o), text)}
              {sublabel && <div className="ac-sub">{sublabel(o)}</div>}
            </div>
          )) : (
            <div className="ac-empty">{hint}</div>
          )}
          {onCreate && (
            <div className="ac-item ac-create" onMouseDown={(e) => e.preventDefault()} onClick={() => onCreate(text.trim())}>
              <strong>＋</strong> {createLabel(text.trim())}
            </div>
          )}
        </div>
      )}
    </div>
  );
}