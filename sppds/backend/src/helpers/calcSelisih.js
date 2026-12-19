function calcSelisih(acuan, aktual, settings, alasanOrOpts, buktiArg) {
  const opts = alasanOrOpts && typeof alasanOrOpts === 'object' ? alasanOrOpts : { alasan: alasanOrOpts, bukti: buktiArg };
  const alasan = opts.alasan;
  const bukti = opts.bukti;
  const a = Number(acuan);
  const b = Number(aktual);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return { selisih: null, status: null, persen: null, perluPenjelasan: false };
  const selisih = +(b - a).toFixed(2);
  const persen = a !== 0 ? +((selisih / a) * 100).toFixed(4) : null;
  const tolLiter = Number(settings?.selisih_toleransi_liter || 0);
  const tolPersen = Number(settings?.selisih_toleransi_persen || 0);
  const batas = Math.max(Math.abs(tolLiter), Math.abs(a) * (Math.abs(tolPersen) / 100));
  const perluPenjelasan = Math.abs(selisih) > batas + 1e-9;
  const wajibAlasan = String(settings?.selisih_wajib_alasan ?? '1') !== '0';
  const wajibBukti = String(settings?.selisih_wajib_bukti ?? '0') !== '0';
  const alasanOk = !wajibAlasan || !!String(alasan || '').trim();
  const buktiOk = !wajibBukti || !!String(bukti || '').trim();
  const status = !perluPenjelasan ? 'normal' : ((alasanOk && buktiOk) ? 'dijelaskan' : 'perlu_penjelasan');
  return { selisih, status, persen, perluPenjelasan };
}

module.exports = { calcSelisih };
