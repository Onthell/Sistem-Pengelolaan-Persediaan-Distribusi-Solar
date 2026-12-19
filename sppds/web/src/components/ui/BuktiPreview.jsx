export default function BuktiPreview({ url, label = 'Bukti' }) {
  if (!url) return <span className="faint">-</span>;
  const clean = String(url);
  const isImg = /(.(jpg|jpeg|png|webp|gif)$)|(^data:image\/)/i.test(clean);
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {isImg ? (
        <a href={clean} target="_blank" rel="noreferrer" style={{ display: 'inline-block', maxWidth: 220 }}>
          <img src={clean} alt={label} style={{ width: '100%', maxHeight: 140, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--line)' }} />
        </a>
      ) : null}
      <a href={clean} target="_blank" rel="noreferrer" style={{ fontWeight: 700, fontSize: 12 }}>Lihat {label.toLowerCase()}</a>
    </div>
  );
}
