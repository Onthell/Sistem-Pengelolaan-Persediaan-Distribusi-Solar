export default function BuktiPreview({ url, label = 'Bukti' }) {
  if (!url) return <span className="faint">-</span>;
  const clean = String(url);
  const isImg = /\.(jpg|jpeg|png|webp|gif)($|[?#])|^data:image\//i.test(clean);
  const isPdf = /\.pdf($|[?#])/i.test(clean) || /^data:application\/pdf/i.test(clean);
  const text = String(label || 'Bukti').trim() || 'Bukti';
  return (
    <div style={{ display: 'grid', gap: 6, justifyItems: 'start' }}>
      {isImg ? (
        <a href={clean} target="_blank" rel="noreferrer" style={{ display: 'inline-block', maxWidth: 220 }}>
          <img src={clean} alt={text} style={{ width: '100%', maxHeight: 140, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--line)' }} />
        </a>
      ) : null}
      {isPdf ? (
        <a href={clean} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">Lihat {text} (PDF)</a>
      ) : (
        <a href={clean} target="_blank" rel="noreferrer" style={{ fontWeight: 700, fontSize: 12 }}>Lihat {text.toLowerCase()}</a>
      )}
    </div>
  );
}
