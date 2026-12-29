import QRCode from "qrcode";

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtDateId(d) {
  if (!d) return "-";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}

function resolveAssetUrl(src) {
  if (!src) return "";
  if (/^(data:|blob:|https?:)/i.test(src)) return src;
  try { return new URL(src, window.location.origin).href; } catch { return src; }
}

async function loadAssetAsDataUrl(url) {
  if (!url || url.startsWith("data:")) return url || "";
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : url);
      reader.onerror = () => resolve(url);
      reader.readAsDataURL(blob);
    });
  } catch { return url; }
}

async function makeMonochromeLogo(src) {
  if (!src || typeof document === "undefined" || typeof Image === "undefined") return src || "";
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = src;
    });
    const w = img.naturalWidth || img.width || 240;
    const h = img.naturalHeight || img.height || 240;
    if (!w || !h) return src;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      const dark = lum >= 200 ? lum : Math.max(24, Math.round(lum * 0.45));
      d[i] = dark; d[i + 1] = dark; d[i + 2] = dark;
    }
    ctx.putImageData(data, 0, 0);
    return canvas.toDataURL("image/png");
  } catch { return src; }
}

/**
 * Bangun dokumen Surat Tugas Kernet (khusus dicetak admin).
 * @param {object} spj  data SPJ (dari GET /api/spj/:id)
 * @param {object} truk baris truk: { nomor_polisi, kode_truk, supir_nama, kernet_nama, kernet_id }
 * @param {object} settings pengaturan perusahaan
 */
export async function buildKernetSuratTugasDocument(spj, truk, settings = {}) {
  const t = truk || {};
  const nomor = String(spj?.nomor || "-");
  const rawLogo = resolveAssetUrl(settings.logo_url || "/logo-jbsm.png");
  const [qrData, logoSrc] = await Promise.all([
    QRCode.toDataURL(nomor, { width: 180, margin: 1 }),
    loadAssetAsDataUrl(rawLogo),
  ]);
  const kopLogo = await makeMonochromeLogo(logoSrc);

  const company = settings.nama_perusahaan || "PT. JUSTIN BINTANG SAMUDERA MANDIRI";
  const companySub = settings.bidang_usaha || settings.subjudul_perusahaan || "NIAGA UMUM BBM INDUSTRI";
  const companyCode = settings.kode_izin_usaha || settings.kode_usaha || settings.kode_perusahaan || "05.NW.03.31.00.206";
  const codeLine = /kode/i.test(String(companyCode)) ? String(companyCode) : `KODE IZIN USAHA : ${companyCode}`;
  const alamat = settings.alamat_perusahaan || "";
  const telepon = settings.telepon_perusahaan || "";

  const tanggal = fmtDateId(spj?.tanggal_pengiriman || spj?.tanggal);
  const customer = spj?.customer || "-";
  const tujuan = spj?.lokasi || spj?.alamat || spj?.tujuan || "-";
  const kodeMobil = t.kode_truk || "-";
  const plat = t.nomor_polisi || "-";
  const supir = t.supir_nama || t.supir || "-";
  const kernet = t.kernet_nama || t.kernet || "-";

  const style = `
  @page { size: A4 portrait; margin: 14mm; }
  body { margin: 0; background: #fff; }
  .sheet, .sheet * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet {
    width: 100%;
    position: relative;
    background: #fff;
    color: #111;
    font-family: Calibri, 'Segoe UI', Arial, sans-serif;
    font-size: 12px;
    line-height: 1.35;
  }
  .sheet .kop {
    display: flex; align-items: center; justify-content: center; gap: 14px;
    padding-bottom: 10px; border-bottom: 2.5px solid #111; margin-bottom: 16px;
  }
  .sheet .logo { width: 64px; height: 64px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .sheet .logo img { width: 100%; height: 100%; object-fit: contain; display: block; }
  .sheet .kop-text { text-align: center; }
  .sheet .company {
    font-family: 'Arial Narrow', 'Roboto Condensed', 'Bahnschrift Condensed', Arial, sans-serif;
    font-size: 25px; font-weight: 800; letter-spacing: 0.25px; line-height: 1.08; text-transform: uppercase;
  }
  .sheet .company-sub {
    font-family: Arial, Helvetica, sans-serif; font-size: 13px; font-weight: 700;
    letter-spacing: 0.6px; margin-top: 2px; text-transform: uppercase;
  }
  .sheet .company-code { font-family: Arial, Helvetica, sans-serif; font-size: 10px; font-weight: 700; margin-top: 1px; }
  .sheet .company-addr { font-size: 9.5px; margin-top: 2px; }

  .sheet .title-wrap { text-align: center; margin-bottom: 14px; }
  .sheet .title {
    display: inline-block; font-family: Arial, Helvetica, sans-serif; font-size: 17px; font-weight: 700;
    letter-spacing: 0.6px; border-bottom: 1.5px solid #111; padding-bottom: 2px; line-height: 1.15;
    text-transform: uppercase;
  }
  .sheet .title-no { font-size: 11px; font-weight: 700; margin-top: 3px; }

  .sheet .meta { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 12px; }
  .sheet .meta td { padding: 4px 2px; vertical-align: top; }
  .sheet .meta .lbl { width: 130px; }
  .sheet .meta .sep { width: 12px; text-align: center; }
  .sheet .meta .val { font-weight: 700; }

  .sheet .sign-wrap { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 10px; }
  .sheet .sign-wrap > tbody > tr > td { vertical-align: top; padding: 0 10px; }
  .sheet .sign-box { border: 1px solid #111; }
  .sheet .sign-head {
    border-bottom: 1px solid #111; text-align: center; font-weight: 700; font-size: 12px;
    padding: 5px 6px; background: #f3f4f6;
  }
  .sheet .sign-space { height: 110px; }
  .sheet .sign-foot { text-align: center; font-size: 11px; padding: 6px 4px; border-top: 1px dashed #999; }
  .sheet .kv-note { margin-top: 14px; font-size: 10.5px; color: #333; }
  .sheet .qr-block { margin-top: 18px; display: flex; align-items: center; gap: 10px; }
  .sheet .qr-block img { width: 84px; height: 84px; display: block; }
  .sheet .qr-label { font-size: 10.5px; font-weight: 700; }
  @media print { .no-print { display: none; } }
  `;

  const body = `
  <div class="sheet">
    <div class="kop">
      <div class="logo">${kopLogo ? `<img src="${esc(kopLogo)}" alt="Logo" />` : "LOGO"}</div>
      <div class="kop-text">
        <div class="company">${esc(company)}</div>
        <div class="company-sub">${esc(companySub)}</div>
        <div class="company-code">${esc(codeLine)}</div>
        ${(alamat || telepon) ? `<div class="company-addr">${esc([alamat, telepon ? `Telp. ${telepon}` : ""].filter(Boolean).join(" · "))}</div>` : ""}
      </div>
    </div>

    <div class="title-wrap">
      <div class="title">SURAT TUGAS KERNET</div>
      <div class="title-no">No. SPJ : ${esc(nomor)}</div>
    </div>

    <table class="meta">
      <tr><td class="lbl">No. SPJ</td><td class="sep">:</td><td class="val">${esc(nomor)}</td></tr>
      <tr><td class="lbl">Tanggal</td><td class="sep">:</td><td class="val">${esc(tanggal)}</td></tr>
      <tr><td class="lbl">Customer</td><td class="sep">:</td><td class="val">${esc(customer)}</td></tr>
      <tr><td class="lbl">Tujuan</td><td class="sep">:</td><td class="val">${esc(tujuan)}</td></tr>
      <tr><td class="lbl">Kode Mobil</td><td class="sep">:</td><td class="val">${esc(kodeMobil)}</td></tr>
      <tr><td class="lbl">Nomor Polisi</td><td class="sep">:</td><td class="val">${esc(plat)}</td></tr>
      <tr><td class="lbl">Nama Supir</td><td class="sep">:</td><td class="val">${esc(supir)}</td></tr>
      <tr><td class="lbl">Nama Kernet</td><td class="sep">:</td><td class="val">${esc(kernet)}</td></tr>
    </table>

    <table class="sign-wrap">
      <colgroup><col style="width:50%" /><col style="width:50%" /></colgroup>
      <tbody>
        <tr>
          <td>
            <div class="sign-box">
              <div class="sign-head">Supir</div>
              <div class="sign-space"></div>
              <div class="sign-foot">${esc(supir)}</div>
            </div>
          </td>
          <td>
            <div class="sign-box">
              <div class="sign-head">Kernet</div>
              <div class="sign-space"></div>
              <div class="sign-foot">${esc(kernet)}</div>
            </div>
          </td>
        </tr>
      </tbody>
    </table>

    <div class="kv-note">Surat tugas ini dibawa saat pengiriman. Setelah ditandatangani Supir dan Kernet, foto/scan surat tugas diunggah oleh Kernet sebagai bukti keberangkatan.</div>

    <div class="qr-block">
      <img src="${qrData}" alt="QR No. SPJ" />
      <div>
        <div class="qr-label">QR No. SPJ</div>
        <div style="font-size:10.5px">${esc(nomor)}</div>
      </div>
    </div>
  </div>`;

  const safeNomor = nomor.replace(/[^\w.-]+/g, "_");
  const title = `SURAT TUGAS KERNET ${nomor}`;
  const filename = `SURAT-TUGAS-KERNET-${safeNomor}.pdf`;
  const originBase = typeof window !== "undefined" && window.location?.origin
    ? `<base href="${esc(window.location.origin)}/" />` : "";
  const html = `<!doctype html><html><head><meta charset="utf-8" />${originBase}<title>${esc(title)}</title><style>${style}</style></head><body>${body}<script>window.addEventListener('load',function(){var imgs=Array.prototype.slice.call(document.images||[]);Promise.all(imgs.map(function(img){if(img.complete)return Promise.resolve();return new Promise(function(r){img.onload=r;img.onerror=r;});})).then(function(){setTimeout(function(){window.print();},180);});});</script></body></html>`;
  return { html, body, style, title, filename };
}

export async function printKernetSuratTugas(spj, truk, settings = {}) {
  const { body, style } = await buildKernetSuratTugasDocument(spj, truk, settings);
  return { body, style };
}
