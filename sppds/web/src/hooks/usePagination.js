import { useEffect, useMemo, useState } from 'react';

/**
 * Paginasi sisi klien untuk tabel data.
 * Panggil di top-level komponen (sebelum early return) dan berikan array baris.
 */
export default function usePagination(rows, { perPage: initialPerPage = 25, resetKey } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const [page, setPage] = useState(1);
  const [perPage, setPerPageState] = useState(initialPerPage);
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const pageSafe = Math.min(page, totalPages);

  useEffect(() => { setPage(1); }, [resetKey]);
  useEffect(() => {
    if (page !== pageSafe) setPage(pageSafe);
  }, [page, pageSafe]);

  const paged = useMemo(
    () => list.slice((pageSafe - 1) * perPage, pageSafe * perPage),
    [list, pageSafe, perPage]
  );
  const setPerPage = (n) => { setPerPageState(n); setPage(1); };

  return {
    paged,
    total,
    totalPages,
    page: pageSafe,
    perPage,
    setPage,
    setPerPage,
    pagerProps: {
      page: pageSafe,
      totalPages,
      total,
      perPage,
      onPage: setPage,
      onPerPage: setPerPage,
    },
  };
}
