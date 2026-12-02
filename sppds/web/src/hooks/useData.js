import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

/** Hook fetch sederhana dengan deps */
export function useData(url, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(() => {
    setLoading(true);
    api.get(url)
      .then((r) => { setData(r); setError(null); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);

  useEffect(() => { refresh(); }, [refresh]);

  return { data, loading, error, refresh };
}

/** Hook mutasi (POST/PUT/DELETE) dengan state busy */
export function useMutate(onSuccess) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async (method, url, body) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api[method](url, body);
      onSuccess && onSuccess(r);
      return r;
    } catch (e) {
      setError(e.message);
      throw e;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

export function fmtNum(n) {
  return Number(n || 0).toLocaleString('id-ID');
}

export function fmtListPlus(val, sep = ',') {
  const arr = Array.isArray(val)
    ? val.filter(Boolean).map(String)
    : String(val || '').split(sep).map((s) => s.trim()).filter(Boolean);
  if (!arr.length) return { text: '—', title: '' };
  if (arr.length === 1) return { text: arr[0], title: arr[0] };
  return { text: `${arr[0]} +${arr.length - 1}`, title: arr.join(', ') };
}

export function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtDateTime(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}