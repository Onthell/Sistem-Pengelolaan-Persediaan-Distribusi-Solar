const nodemailer = require('nodemailer');

function getConfig() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.MAIL_FROM || user || 'SPPDS <no-reply@example.com>';
  return { host, port, secure, user, pass, from };
}

function isMailConfigured() {
  const c = getConfig();
  return Boolean(c.host && c.user && c.pass);
}

let transporter = null;
function getTransporter() {
  if (transporter) return transporter;
  const c = getConfig();
  transporter = nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.secure,
    auth: { user: c.user, pass: c.pass },
  });
  return transporter;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Kirim email. Best-effort: jangan melempar error ke alur bisnis.
 * @returns {{ sent: boolean, skipped?: boolean, error?: string }}
 */
async function sendMail({ to, subject, text, html }) {
  if (!to) return { sent: false, skipped: true, error: 'Email tujuan kosong.' };
  if (!isMailConfigured()) {
    console.warn('[mailer] SMTP belum dikonfigurasi, email dilewati.');
    return { sent: false, skipped: true, error: 'Konfigurasi SMTP belum lengkap.' };
  }
  try {
    const c = getConfig();
    const info = await getTransporter().sendMail({
      from: c.from,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error('[mailer] Gagal mengirim email:', err.message);
    return { sent: false, error: err.message || 'Gagal mengirim email.' };
  }
}

function appUrl() {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

function buildAccountRequestEmail({ nama, username, roleLabel, status, catatanAdmin }) {
  const safeName = escapeHtml(nama || 'Pengguna');
  const safeUsername = escapeHtml(username || '-');
  const safeRole = escapeHtml(roleLabel || '-');
  const safeNote = escapeHtml(catatanAdmin || '');
  const loginUrl = `${appUrl()}/login`;

  if (status === 'approved') {
    const subject = 'Permintaan Akun SPPDS Disetujui';
    const text = [
      `Halo ${nama || 'Pengguna'},`,
      '',
      'Permintaan akun SPPDS Anda telah DISETUJUI.',
      `Username: ${username || '-'}`,
      `Peran: ${roleLabel || '-'}`,
      catatanAdmin ? `Catatan admin: ${catatanAdmin}` : null,
      '',
      `Silakan login melalui: ${loginUrl}`,
      '',
      'Jika Anda tidak merasa mengajukan permintaan ini, abaikan email ini.',
    ].filter(Boolean).join('\n');

    const html = `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
        <h2 style="margin-bottom:8px">Permintaan Akun Disetujui</h2>
        <p>Halo <strong>${safeName}</strong>,</p>
        <p>Permintaan akun SPPDS Anda telah <strong style="color:#166534">DISETUJUI</strong>.</p>
        <table style="border-collapse:collapse;margin:12px 0">
          <tr><td style="padding:4px 12px 4px 0;color:#6b7280">Username</td><td style="padding:4px 0"><strong>${safeUsername}</strong></td></tr>
          <tr><td style="padding:4px 12px 4px 0;color:#6b7280">Peran</td><td style="padding:4px 0">${safeRole}</td></tr>
        </table>
        ${safeNote ? `<p><strong>Catatan admin:</strong> ${safeNote}</p>` : ''}
        <p>Silakan login melalui: <a href="${loginUrl}">${loginUrl}</a></p>
        <p style="color:#6b7280;font-size:12px">Jika Anda tidak merasa mengajukan permintaan ini, abaikan email ini.</p>
      </div>`;
    return { subject, text, html };
  }

  // rejected
  const subject = 'Permintaan Akun SPPDS Ditolak';
  const text = [
    `Halo ${nama || 'Pengguna'},`,
    '',
    'Mohon maaf, permintaan akun SPPDS Anda DITOLAK.',
    `Username yang diajukan: ${username || '-'}`,
    catatanAdmin ? `Alasan/catatan admin: ${catatanAdmin}` : null,
    '',
    'Jika diperlukan, silakan hubungi Super Admin untuk informasi lebih lanjut.',
  ].filter(Boolean).join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
      <h2 style="margin-bottom:8px">Permintaan Akun Ditolak</h2>
      <p>Halo <strong>${safeName}</strong>,</p>
      <p>Mohon maaf, permintaan akun SPPDS Anda <strong style="color:#b91c1c">DITOLAK</strong>.</p>
      <table style="border-collapse:collapse;margin:12px 0">
        <tr><td style="padding:4px 12px 4px 0;color:#6b7280">Username yang diajukan</td><td style="padding:4px 0"><strong>${safeUsername}</strong></td></tr>
      </table>
      ${safeNote ? `<p><strong>Catatan admin:</strong> ${safeNote}</p>` : ''}
      <p>Jika diperlukan, silakan hubungi Super Admin untuk informasi lebih lanjut.</p>
    </div>`;
  return { subject, text, html };
}

async function sendPasswordResetEmail({ to, nama, resetUrl, expiresMinutes }) {
  const safeName = escapeHtml(nama || 'Pengguna');
  const minutes = expiresMinutes || 60;
  const subject = 'Reset Password Akun SPPDS';
  const text = [
    `Halo ${nama || 'Pengguna'},`,
    '',
    'Kami menerima permintaan reset password akun SPPDS Anda.',
    'Gunakan tautan berikut untuk membuat password baru:',
    resetUrl,
    '',
    `Tautan ini berlaku ${minutes} menit dan hanya bisa dipakai sekali.`,
    'Jika Anda tidak meminta reset password, abaikan email ini.',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
      <h2 style="margin-bottom:8px">Reset Password Akun SPPDS</h2>
      <p>Halo <strong>${safeName}</strong>,</p>
      <p>Kami menerima permintaan reset password akun SPPDS Anda.</p>
      <p style="margin:16px 0">
        <a href="${escapeHtml(resetUrl)}" style="display:inline-block;background:#0f766e;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">Reset Password</a>
      </p>
      <p style="font-size:13px;color:#4b5563">Atau salin tautan ini:<br><a href="${escapeHtml(resetUrl)}">${escapeHtml(resetUrl)}</a></p>
      <p style="font-size:13px;color:#4b5563">Tautan ini berlaku <strong>${minutes} menit</strong> dan hanya bisa dipakai sekali.</p>
      <p style="color:#6b7280;font-size:12px">Jika Anda tidak meminta reset password, abaikan email ini.</p>
    </div>`;
  return sendMail({ to, subject, text, html });
}

module.exports = { sendMail, isMailConfigured, buildAccountRequestEmail, sendPasswordResetEmail };
