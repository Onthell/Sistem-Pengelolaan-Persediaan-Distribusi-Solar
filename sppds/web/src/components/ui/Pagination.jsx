import { useEffect, useState } from 'react';

export default function Pagination({
  page = 1,
  totalPages = 1,
  total = 0,
  perPage = 25,
  onPage,
  onPerPage,
  perPageOptions = [25, 50, 100],
  label = 'data',
  compact = false,
}) {
  const [jump, setJump] = useState(String(page));
  useEffect(() => { setJump(String(page)); }, [page]);

  if (!total) return null;
  const safePerPage = perPage || 25;
  const from = (page - 1) * safePerPage + 1;
  const to = Math.min(total, page * safePerPage);
  const maxPage = Math.max(1, totalPages);
  const goToJump = (e) => {
    e.preventDefault();
    const n = Number.parseInt(jump, 10);
    if (!Number.isFinite(n)) { setJump(String(page)); return; }
    const clamped = Math.min(maxPage, Math.max(1, n));
    setJump(String(clamped));
    if (clamped !== page) onPage?.(clamped);
  };
  return (
    <div className={`pg${compact ? ' pg-compact' : ''}`}>
      <div className="pg-info">
        Menampilkan <strong>{from}–{to}</strong> dari <strong>{total}</strong> {label}
      </div>
      <div className="pg-actions">
        {onPerPage && (
          <label className="pg-size">
            <span>Baris</span>
            <select value={perPageOptions.includes(perPage) ? perPage : perPageOptions[0]}
              onChange={(e) => onPerPage(Number(e.target.value))}>
              {perPageOptions.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => onPage?.(page - 1)}>
          ‹ Sebelumnya
        </button>
        <form className="pg-jump" onSubmit={goToJump}>
          <span>Hal</span>
          <input
            type="number"
            min="1"
            max={maxPage}
            value={jump}
            onChange={(e) => setJump(e.target.value)}
            onBlur={() => { if (!jump) setJump(String(page)); }}
            aria-label="Pilih nomor halaman"
          />
          <span>/ {maxPage}</span>
          <button type="submit" className="btn btn-secondary btn-sm pg-go">Ke</button>
        </form>
        <button type="button" className="btn btn-secondary btn-sm" disabled={page >= maxPage} onClick={() => onPage?.(page + 1)}>
          Berikutnya ›
        </button>
      </div>
    </div>
  );
}
