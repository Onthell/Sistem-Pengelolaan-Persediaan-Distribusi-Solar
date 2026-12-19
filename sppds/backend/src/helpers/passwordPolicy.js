function getPasswordMinLength(settings) {
  return Math.max(4, Number(settings?.panjang_password_min) || 6);
}

function validatePasswordPolicy(password, opts = {}) {
  const raw = String(password ?? '');
  const pw = raw.trim();
  const username = String(opts.username || '').trim().toLowerCase();
  const min = Math.max(4, Number(opts.minLength) || 6);

  if (!pw) return { ok: false, message: 'Password wajib diisi.' };
  if (raw !== pw) return { ok: false, message: 'Password tidak boleh diawali/diakhiri spasi.' };
  if (pw.length < min) return { ok: false, message: `Password minimal ${min} karakter.` };
  if (username && pw.toLowerCase() === username) {
    return { ok: false, message: 'Password tidak boleh sama dengan username.' };
  }
  const hasLetter = /[A-Za-z]/.test(pw);
  const hasNumber = /[0-9]/.test(pw);
  if (!hasLetter || !hasNumber) {
    return { ok: false, message: 'Password harus mengandung huruf dan angka.' };
  }
  return { ok: true, value: pw, min };
}

module.exports = { getPasswordMinLength, validatePasswordPolicy };
