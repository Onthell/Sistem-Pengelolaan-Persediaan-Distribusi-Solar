import { useEffect, useLayoutEffect, useRef, useState } from 'react';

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
  const rootRef = useRef(null);
  useEffect(() => { setJump(String(page)); }, [page]);

  // Tempelkan kontrol halaman di bagian bawah kartu tabel terakhir yang terlihat.
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el || compact) return undefined;
    const card = el.closest('.card');
    if (!card || el.closest('.modal-box, .modal-overlay')) return undefined;
    let anchor = el;
    while (anchor.parentElement && anchor.parentElement !== card) anchor = anchor.parentElement;
    let raf = 0;
    let lastHeight = -1;
    const clear = () => {
      card.classList.remove('pg-card');
      card.style.minHeight = '';
      anchor.classList.remove('pg-anchor');
      lastHeight = -1;
    };
    const apply = () => {
      if (window.innerWidth < 901) { clear(); return; }
      const scope = el.closest('.page') || document;
      const visible = [...scope.querySelectorAll('.pg')].filter(
        (p) => p.offsetParent !== null && !p.closest('.modal-box, .modal-overlay') && p.closest('.card')
      );
      const lastCard = visible.length ? visible[visible.length - 1].closest('.card') : null;
      if (lastCard !== card) { clear(); return; }
      const top = card.getBoundingClientRect().top;
      const available = Math.max(0, Math.round(window.innerHeight - top - 44));
      if (available === lastHeight) return;
      lastHeight = available;
      card.classList.add('pg-card');
      anchor.classList.add('pg-anchor');
      card.style.minHeight = `${available}px`;
    };
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(apply);
    };
    schedule();
    window.addEventListener('resize', schedule);
    const pageEl = el.closest('.page');
    let ro = null;
    if (pageEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(schedule);
      ro.observe(pageEl);
    }
    const timer = setTimeout(schedule, 250);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener('resize', schedule);
      if (ro) ro.disconnect();
      clear();
    };
  }, [total, page, perPage, compact]);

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
    <div ref={rootRef} className={`pg${compact ? ' pg-compact' : ''}`}>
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
