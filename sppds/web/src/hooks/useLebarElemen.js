import { useCallback, useLayoutEffect, useRef, useState } from 'react';

/**
 * Mengukur lebar elemen dengan ResizeObserver dan mengembalikan angka pikselnya.
 *
 * Dipakai untuk grafik Recharts: ResponsiveContainer bawaan mengukur lewat
 * ResizeObserver juga, tetapi pada wadah yang lebarnya berasal dari grid
 * (`width: 100%`) hasil pengukuran pertama bisa 0 dan grafik tidak tergambar.
 * Dengan mengukur sendiri lalu memberi lebar dalam piksel, grafik selalu
 * ter-render walau semua nilainya nol.
 *
 * @param {Array} deps Nilai yang membuat elemen terpasang/berubah ukuran —
 *   mis. penanda `loading`. Wadah grafik baru muncul setelah data siap, jadi
 *   pengukuran harus diulang saat penanda itu berubah.
 */
export function useLebarElemen(deps = []) {
  const ref = useRef(null);
  const [lebar, setLebar] = useState(0);

  const ukur = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.clientWidth || el.getBoundingClientRect().width || 0;
    if (w > 0) setLebar((prev) => (prev === w ? prev : w));
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    ukur();

    // Pengukuran lanjutan: layout grid kadang belum final pada frame pertama.
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(ukur) : null;

    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(ukur);
      ro.observe(el);
    }
    window.addEventListener('resize', ukur);

    return () => {
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', ukur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ukur, ...deps]);

  return [ref, lebar, ukur];
}
