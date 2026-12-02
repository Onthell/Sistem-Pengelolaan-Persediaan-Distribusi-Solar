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
  return dt.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function fmtNum(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return "-";
  return x.toLocaleString("id-ID");
}

function fmtSpec(v, suffix = "") {
  if (v === null || v === undefined || v === "") return "";
  return `${v}${suffix}`;
}

function resolveAssetUrl(src) {
  if (!src) return "";
  if (/^(data:|blob:|https?:)/i.test(src)) return src;
  try {
    return new URL(src, window.location.origin).href;
  } catch {
    return src;
  }
}

async function loadAssetAsDataUrl(url) {
  if (!url || url.startsWith("data:")) return url || "";
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === "string" ? reader.result : url);
      reader.onerror = () => resolve(url);
      reader.readAsDataURL(blob);
    });
  } catch {
    return url;
  }
}

async function makeMonochromeLogoVariants(src) {
  if (!src || typeof document === "undefined" || typeof Image === "undefined") {
    return { kopLogo: src || "", watermarkLogo: src || "", baked: false };
  }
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
    if (!w || !h) return { kopLogo: src, watermarkLogo: src, baked: false };

    const kopCanvas = document.createElement("canvas");
    kopCanvas.width = w;
    kopCanvas.height = h;
    const kopCtx = kopCanvas.getContext("2d");
    kopCtx.drawImage(img, 0, 0, w, h);
    const kopData = kopCtx.getImageData(0, 0, w, h);
    const kd = kopData.data;

    const wmCanvas = document.createElement("canvas");
    wmCanvas.width = w;
    wmCanvas.height = h;
    const wmCtx = wmCanvas.getContext("2d");
    const wmData = wmCtx.createImageData(w, h);
    const wd = wmData.data;

    for (let i = 0; i < kd.length; i += 4) {
      const r = kd[i];
      const g = kd[i + 1];
      const b = kd[i + 2];
      const a = kd[i + 3];
      const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      const dark = lum >= 200 ? lum : Math.max(24, Math.round(lum * 0.45));
      kd[i] = dark;
      kd[i + 1] = dark;
      kd[i + 2] = dark;

      const wmGray = lum >= 200 ? 255 : Math.max(60, Math.round(lum * 0.65));
      wd[i] = wmGray;
      wd[i + 1] = wmGray;
      wd[i + 2] = wmGray;
      wd[i + 3] = Math.round(a * 0.1);
    }

    kopCtx.putImageData(kopData, 0, 0);
    wmCtx.putImageData(wmData, 0, 0);
    return {
      kopLogo: kopCanvas.toDataURL("image/png"),
      watermarkLogo: wmCanvas.toDataURL("image/png"),
      baked: true,
    };
  } catch {
    return { kopLogo: src, watermarkLogo: src, baked: false };
  }
}

async function waitForImages(root) {
  const imgs = Array.prototype.slice.call(
    root?.querySelectorAll?.("img") || [],
  );
  await Promise.all(
    imgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
      });
    }),
  );
}

export async function buildSpjDocument(spj, settings = {}) {
  const rawLogo = resolveAssetUrl(settings.logo_url || "/logo-jbsm.png");
  const [qrData, logoSrc] = await Promise.all([
    QRCode.toDataURL(String(spj.nomor || spj.id || "-"), {
      width: 180,
      margin: 1,
    }),
    loadAssetAsDataUrl(rawLogo),
  ]);
  const { kopLogo, watermarkLogo, baked } =
    await makeMonochromeLogoVariants(logoSrc);

  const company =
    settings.nama_perusahaan || "PT. JUSTIN BINTANG SAMUDERA MANDIRI";
  const companySub =
    settings.bidang_usaha ||
    settings.subjudul_perusahaan ||
    "NIAGA UMUM BBM INDUSTRI";
  const companyCode =
    settings.kode_izin_usaha ||
    settings.kode_usaha ||
    settings.kode_perusahaan ||
    "05.NW.03.31.00.206";
  const codeLine = /kode/i.test(String(companyCode))
    ? String(companyCode)
    : `KODE IZIN USAHA : ${companyCode}`;
  const qrLabel =
    settings.kode_singkat_perusahaan ||
    (/justin\s+bintang/i.test(company) ? "PT. JBSM" : company);

  const trukList = Array.isArray(spj.truk_list) ? spj.truk_list : [];
  const plat = spj.is_self_pickup
    ? spj.customer_vessel
      ? `Ambil sendiri - ${spj.customer_vessel}`
      : "Ambil sendiri (Self-Pickup)"
    : spj.truk_plat ||
      trukList
        .map((t) => t.nomor_polisi)
        .filter(Boolean)
        .join(", ") ||
      "-";
  const driver = spj.is_self_pickup ? "-" : spj.supir || "-";
  const driverSignName = spj.is_self_pickup
    ? ""
    : spj.supir && spj.supir !== "-"
      ? spj.supir
      : "";
  const operasionalName =
    spj.operasional_nama ||
    spj.penanggung_jawab ||
    spj.created_by ||
    settings.nama_operasional ||
    "";

  const qty = fmtNum(spj.jumlah_perintah);
  const jenisProduk = spj.jenis_solar_kode || spj.jenis_solar || "-";
  const kodeProduk =
    spj.kode_produk ||
    settings.kode_produk ||
    (/justin\s+bintang/i.test(company)
      ? "Bintang oil"
      : spj.jenis_solar_kode || "-");
  const keterangan =
    spj.keterangan && String(spj.keterangan).trim()
      ? String(spj.keterangan).trim()
      : "Baik";
  const tanggal = fmtDateId(spj.tanggal_pengiriman || spj.tanggal);
  const tujuan = spj.lokasi || spj.alamat || spj.tujuan || "-";
  const customer = spj.customer || "-";
  const segelAtas = spj.nomor_segel_atas ?? "";
  const segelBawah = spj.nomor_segel_bawah ?? "";

  const specTemperatur = fmtSpec(spj.temperatur, " °C");
  const specDensity = fmtSpec(spj.density, " kg/L");
  const specFlashpoint = fmtSpec(spj.flashpoint);
  const specWater = fmtSpec(spj.water_content, "%");

  const armadaExtra =
    trukList.length > 1
      ? `<tr class="meta-extra"><td class="lbl">Daftar Armada</td><td class="sep">:</td><td class="val" colspan="4">${trukList.map((t, i) => `${i + 1}. ${esc(t.nomor_polisi || "-")} (${fmtNum(t.kapasitas)} L)`).join(", ")}</td></tr>`
      : "";

  const logoFilterCss = baked ? "" : "filter: grayscale(100%) contrast(1.4);";
  const wmFilterCss = baked
    ? "opacity: 1;"
    : "opacity: 0.095; filter: grayscale(100%) contrast(1.4);";

  const style = `
  @page { size: A4 portrait; margin: 10mm; }
  body { margin: 0; background: #fff; }
  .sheet, .sheet * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet {
    width: 100%;
    position: relative;
    background: #fff;
    color: #111;
    font-family: Calibri, 'Segoe UI', Arial, sans-serif;
    font-size: 11px;
    line-height: 1.3;
  }
  .sheet table { border-spacing: 0; }

  .sheet .kop {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    margin-bottom: 14px;
  }
  .sheet .logo {
    width: 60px;
    height: 60px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .sheet .logo img {
    width: 100%;
    height: 100%;
    max-width: none;
    display: block;
    object-fit: contain;
    ${logoFilterCss}
  }
  .sheet .kop-text { text-align: center; }
  .sheet .company {
    font-family: 'Arial Narrow', 'Roboto Condensed', 'Bahnschrift Condensed', Arial, sans-serif;
    font-size: 25px;
    font-weight: 800;
    letter-spacing: 0.25px;
    line-height: 1.08;
    text-transform: uppercase;
  }
  .sheet .company-sub {
    font-family: Arial, Helvetica, sans-serif;
    font-size: 13.5px;
    font-weight: 700;
    letter-spacing: 0.6px;
    margin-top: 2px;
    text-transform: uppercase;
  }
  .sheet .company-code {
    font-family: Arial, Helvetica, sans-serif;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.2px;
    margin-top: 1px;
  }

  .sheet .title-wrap { text-align: center; margin-bottom: 14px; }
  .sheet .title {
    display: inline-block;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 17px;
    font-weight: 700;
    letter-spacing: 0.3px;
    border-bottom: 1.5px solid #111;
    padding-bottom: 1px;
    line-height: 1.15;
  }
  .sheet .title-no {
    font-size: 10.5px;
    font-weight: 700;
    margin-top: 2px;
  }

  .sheet .meta {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 10px;
    font-style: italic;
    font-weight: 700;
    font-size: 11px;
  }
  .sheet .meta td { padding: 3px 2px; vertical-align: top; }
  .sheet .meta .lbl { width: 76px; white-space: nowrap; }
  .sheet .meta .lbl-r { width: 92px; white-space: nowrap; padding-left: 8px; }
  .sheet .meta .sep { width: 10px; text-align: center; }
  .sheet .meta .val { width: 41%; }
  .sheet .meta .val-r { width: 35%; }
  .sheet .meta tr.segel-top td { padding-top: 5px; padding-bottom: 1px; }
  .sheet .meta tr.segel-bot td { padding-top: 1px; padding-bottom: 2px; }
  .sheet .meta tr.meta-extra td { padding-top: 4px; }

  .sheet .mid-wrap {
    position: relative;
    margin-top: 4px;
    margin-bottom: 32px;
  }
  .sheet .watermark {
    position: absolute;
    left: 50%;
    top: -40px;
    transform: translateX(-50%);
    width: 190px;
    height: 190px;
    max-width: none;
    display: block;
    object-fit: contain;
    pointer-events: none;
    z-index: 0;
    ${wmFilterCss}
  }
  .sheet .mid-grid {
    display: flex;
    align-items: flex-start;
    gap: 30px;
    position: relative;
    z-index: 1;
  }

  .sheet .prod {
    width: 47%;
    border-collapse: collapse;
    table-layout: fixed;
    background: transparent;
    font-style: italic;
    font-weight: 700;
    font-size: 11px;
  }
  .sheet .prod th, .sheet .prod td {
    border: 1px solid #111;
    background: transparent;
  }
  .sheet .prod th {
    text-align: center;
    vertical-align: middle;
    padding: 4px 4px;
    line-height: 1.2;
  }
  .sheet .prod td {
    height: 86px;
    vertical-align: top;
    text-align: center;
    padding: 5px 4px;
    line-height: 1.25;
  }

  .sheet .spec-wrap {
    flex: 1;
    padding-top: 2px;
    padding-left: 10px;
    font-style: italic;
    font-weight: 700;
    font-size: 11px;
  }
  .sheet .spec-title {
    margin-bottom: 26px;
  }
  .sheet .spec {
    width: 100%;
    border-collapse: collapse;
  }
  .sheet .spec td {
    border: none;
    padding: 1.5px 0;
    vertical-align: top;
  }
  .sheet .spec .ql { width: 110px; white-space: nowrap; }
  .sheet .spec .qs { width: 12px; text-align: center; }
  .sheet .spec .qv { min-height: 14px; }

  .sheet .sign {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    position: relative;
    z-index: 1;
  }
  .sheet .sign th, .sheet .sign td {
    border: 1px solid #111;
  }
  .sheet .sign th {
    font-size: 11px;
    font-weight: 700;
    font-style: italic;
    text-align: center;
    padding: 4px 6px;
  }
  .sheet .qr-cell {
    text-align: center;
    vertical-align: middle;
    padding: 6px;
    height: 96px;
  }
  .sheet .qr-cell img {
    width: 82px;
    height: 82px;
    display: block;
    margin: 0 auto;
  }
  .sheet .sig-cell {
    vertical-align: top;
    padding: 4px 6px;
    height: 96px;
  }
  .sheet .sig-box {
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
  }
  .sheet .sig-space { flex: 1; }
  .sheet .sig-name {
    text-align: center;
    font-size: 11px;
    font-weight: 700;
    font-style: normal;
    min-height: 14px;
    padding-bottom: 1px;
  }
  .sheet .jam-cell {
    height: 30px;
    vertical-align: top;
    padding: 3px 5px;
    font-size: 10.5px;
    font-weight: 700;
    font-style: italic;
  }

  .sheet .copies {
    margin-top: 5px;
    display: flex;
    justify-content: space-between;
    padding: 0 70px 0 6px;
    font-size: 10.5px;
    font-weight: 700;
    font-style: italic;
  }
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
      </div>
    </div>

    <div class="title-wrap">
      <div class="title">SURAT JALAN &amp; TANDA TERIMA</div>
      <div class="title-no">No : ${esc(spj.nomor || "-")}</div>
    </div>

    <table class="meta">
      <tr>
        <td class="lbl">Tanggal</td><td class="sep">:</td><td class="val">${esc(tanggal)}</td>
        <td class="lbl-r">No</td><td class="sep">:</td><td class="val-r">${esc(spj.nomor || "-")}</td>
      </tr>
      <tr>
        <td class="lbl">Customer</td><td class="sep">:</td><td class="val">${esc(customer)}</td>
        <td class="lbl-r">Plat Nomor</td><td class="sep">:</td><td class="val-r">${esc(plat)}</td>
      </tr>
      <tr>
        <td class="lbl">Tujuan</td><td class="sep">:</td><td class="val">${esc(tujuan)}</td>
        <td class="lbl-r">Nama Driver</td><td class="sep">:</td><td class="val-r">${esc(driver)}</td>
      </tr>
      <tr class="segel-top">
        <td colspan="3"></td>
        <td class="lbl-r">No Segel Atas</td><td class="sep">:</td><td class="val-r">${esc(segelAtas)}</td>
      </tr>
      <tr class="segel-bot">
        <td colspan="3"></td>
        <td class="lbl-r">No Segel Bawah</td><td class="sep">:</td><td class="val-r">${esc(segelBawah)}</td>
      </tr>
      ${armadaExtra}
    </table>

    <div class="mid-wrap">
      ${watermarkLogo ? `<img class="watermark" src="${esc(watermarkLogo)}" alt="" />` : ""}
      <div class="mid-grid">
        <table class="prod">
          <thead>
            <tr>
              <th style="width:26%">Kode<br/>Produk</th>
              <th style="width:22%">Jenis<br/>Produk</th>
              <th style="width:25%">Quantity<br/>(Liter)</th>
              <th style="width:27%">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>${esc(kodeProduk)}</td>
              <td>${esc(jenisProduk)}</td>
              <td>${esc(qty)}</td>
              <td>${esc(keterangan)}</td>
            </tr>
          </tbody>
        </table>

        <div class="spec-wrap">
          <div class="spec-title">Spesifikasi</div>
          <table class="spec">
            <tr><td class="ql">Temperatur</td><td class="qs">:</td><td class="qv">${esc(specTemperatur)}</td></tr>
            <tr><td class="ql">Density</td><td class="qs">:</td><td class="qv">${esc(specDensity)}</td></tr>
            <tr><td class="ql">Flashpoint</td><td class="qs">:</td><td class="qv">${esc(specFlashpoint)}</td></tr>
            <tr><td class="ql">Water Content</td><td class="qs">:</td><td class="qv">${esc(specWater)}</td></tr>
          </table>
        </div>
      </div>
    </div>

    <table class="sign">
      <colgroup>
        <col style="width:24%" />
        <col style="width:13%" />
        <col style="width:13%" />
        <col style="width:25%" />
        <col style="width:12.5%" />
        <col style="width:12.5%" />
      </colgroup>
      <thead>
        <tr>
          <th colspan="1">Qr Barcode ${esc(qrLabel)}</th>
          <th colspan="2">Operasional</th>
          <th colspan="1">Driver</th>
          <th colspan="2">Customer</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td colspan="1" class="qr-cell">
            <img src="${qrData}" alt="QR SPJ" />
          </td>
          <td colspan="2" class="sig-cell">
            <div class="sig-box">
              <div class="sig-space"></div>
              <div class="sig-name">${operasionalName ? esc(operasionalName) : "&nbsp;"}</div>
            </div>
          </td>
          <td colspan="1" class="sig-cell">
            <div class="sig-box">
              <div class="sig-space"></div>
              <div class="sig-name">${driverSignName ? esc(driverSignName) : "&nbsp;"}</div>
            </div>
          </td>
          <td colspan="2" class="sig-cell">
            <div class="sig-box">
              <div class="sig-space"></div>
              <div class="sig-name">&nbsp;</div>
            </div>
          </td>
        </tr>
        <tr>
          <td colspan="1" class="jam-cell"></td>
          <td colspan="1" class="jam-cell">Jam Masuk</td>
          <td colspan="1" class="jam-cell">Jam Keluar</td>
          <td colspan="1" class="jam-cell"></td>
          <td colspan="1" class="jam-cell">Jam Masuk</td>
          <td colspan="1" class="jam-cell">Jam Keluar</td>
        </tr>
      </tbody>
    </table>

    <div class="copies">
      <span>1.&nbsp;&nbsp;Copy Untuk Transportir</span>
      <span>2.&nbsp;&nbsp;Copy Untuk Customer</span>
      <span>3.&nbsp;&nbsp;Copy Untuk Arsip</span>
    </div>
  </div>`;

  const nomor = String(spj.nomor || spj.id || "dokumen");
  const title = `SPJ ${nomor}`;
  const safeNomor = nomor.replace(/[^\w.-]+/g, "_");
  const filename = `${/^SPJ/i.test(safeNomor) ? safeNomor : `SPJ-${safeNomor}`}.pdf`;
  const originBase =
    typeof window !== "undefined" && window.location?.origin
      ? `<base href="${esc(window.location.origin)}/" />`
      : "";
  const html = `<!doctype html><html><head><meta charset="utf-8" />${originBase}<title>${esc(title)}</title><style>${style}</style></head><body>${body}<script>window.addEventListener('load',function(){var imgs=Array.prototype.slice.call(document.images||[]);Promise.all(imgs.map(function(img){if(img.complete)return Promise.resolve();return new Promise(function(r){img.onload=r;img.onerror=r;});})).then(function(){setTimeout(function(){window.print();},180);});});</script></body></html>`;
  return { html, body, style, title, filename };
}

export async function printSpj(spj, settings = {}) {
  const { body, style } = await buildSpjDocument(spj, settings);
  return { body, style };
}
