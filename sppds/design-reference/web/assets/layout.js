/* ==========================================================================
   Web layout.js — reads body[data-role], [data-page], [data-title],
   [data-breadcrumb] (JSON array of {label,href}) and injects sidebar+topbar.
   ========================================================================== */
(function () {
  var body = document.body;
  var ROLE = body.getAttribute("data-role") || "admin";
  var PAGE = body.getAttribute("data-page") || "";
  var TITLE = body.getAttribute("data-title") || "";
  var BC = [];
  try { BC = JSON.parse(body.getAttribute("data-breadcrumb") || "[]"); } catch (e) {}

  var I = {
    dashboard:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>',
    supplier:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 9l1.5-5h15L21 9"/><path d="M3 9h18v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9z"/><path d="M9 14a3 3 0 006 0"/></svg>',
    jetty:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 20h20M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/></svg>',
    tank:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3c3 3 6 6.4 6 10.5A6 6 0 016 13.5C6 9.4 9 6 12 3z"/></svg>',
    customer:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><path d="M2.5 20c1-3.6 3.6-5.5 6.5-5.5s5.5 1.9 6.5 5.5"/><path d="M16 4.2c1.6.4 2.8 1.9 2.8 3.6 0 1.8-1.2 3.2-2.8 3.6M19 14.6c1.9.5 3.2 2 3.7 4.2"/></svg>',
    truck:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h11v9H3z"/><path d="M14 11h4l3 3v2h-7z"/><circle cx="7" cy="18" r="1.7"/><circle cx="17.5" cy="18" r="1.7"/></svg>',
    user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="3.4"/><path d="M4.5 20c1.3-4 4-6 7.5-6s6.2 2 7.5 6"/></svg>',
    gauge:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 15a8 8 0 1116 0"/><path d="M12 15l4-5"/><path d="M12 15v.01"/></svg>',
    inbox:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12h5l2 3h4l2-3h5"/><path d="M5.5 5h13l2.5 7v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6z"/></svg>',
    list:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    clip:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="4" width="12" height="17" rx="1.5"/><path d="M9 3.5h6a1 1 0 011 1V6H8V4.5a1 1 0 011-1z"/><path d="M9 11h6M9 15h6"/></svg>',
    loading:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v3M12 18v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M3 12h3M18 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
    delivery:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h11v9H3z"/><path d="M14 11h4l3 3v2h-7z"/><circle cx="7" cy="18" r="1.7"/><circle cx="17.5" cy="18" r="1.7"/></svg>',
    calendar:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="1.5"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    monitor:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/></svg>',
    report:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h9l3 3v15a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1z"/><path d="M9 12h6M9 16h6M9 8h3"/></svg>',
    map:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 4L3 6.5v14L9 18l6 2.5 6-2.5v-14L15 6.5 9 4z"/><path d="M9 4v14M15 6.5v14"/></svg>',
    settings:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 13.9a1.8 1.8 0 00.36 2M4.6 10.1a1.8 1.8 0 00-.36-2M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
    anchor:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="5" r="2"/><path d="M12 7v14M5 12H2a10 10 0 0020 0h-3"/><path d="M8 9l4-2 4 2"/></svg>',
    history:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12a9 9 0 109-9 9 9 0 00-7.5 4"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>',
    chevronDown:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>',
    menu:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 01-3.4 0"/></svg>',
    logout:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 4H6a2 2 0 00-2 2v12a2 2 0 002 2h3M15 16l4-4-4-4M19 12H9"/></svg>'
  };

  var NAV_ADMIN = [
    { section: null, items: [ { key:"dashboard", label:"Dashboard", href:"dashboard-admin.html", icon:"dashboard" } ] },
    { section: "Data Master", items: [
      { key:"master-jenis-solar", label:"Jenis Solar", href:"master-jenis-solar.html", icon:"inbox" },
      { key:"master-supplier", label:"Supplier", href:"master-supplier.html", icon:"supplier" },
      { key:"master-jetty-tangki", label:"Jetty & Tangki", href:"master-jetty-tangki.html", icon:"tank" },
      { key:"master-customer", label:"Pelanggan & Lokasi", href:"master-customer.html", icon:"customer" },
      { key:"master-armada", label:"Truk, Supir & Kernet", href:"master-armada.html", icon:"truck" },
      { key:"master-user", label:"Pengguna", href:"master-user.html", icon:"user" }
    ]},
    { section: "Persediaan", items: [
      { key:"monitoring-stok", label:"Monitoring Stok", href:"monitoring-stok.html", icon:"gauge" },
      { key:"solar-masuk", label:"Solar Masuk", href:"solar-masuk.html", icon:"inbox" },
      { key:"mutasi-stok", label:"Mutasi Stok", href:"mutasi-stok.html", icon:"list" }
    ]},
    { section: "Distribusi", items: [
      { key:"permintaan-solar", label:"Permintaan Solar", href:"permintaan-solar.html", icon:"clip", badge:"6" },
      { key:"spj", label:"SPJ", href:"spj.html", icon:"list" },
      { key:"jadwal-pengiriman", label:"Jadwal Pengiriman", href:"jadwal-pengiriman.html", icon:"calendar" },
      { key:"monitoring-loading", label:"Monitoring Loading", href:"monitoring-loading.html", icon:"loading" },
      { key:"pengiriman-berjalan", label:"Pengiriman Berjalan", href:"pengiriman-berjalan.html", icon:"delivery" }
    ]},
    { section: "Monitoring & Laporan", items: [
      { key:"monitoring-distribusi", label:"Monitoring Distribusi", href:"monitoring-distribusi.html", icon:"monitor" },
      { key:"monitoring-armada", label:"Monitoring Armada", href:"monitoring-armada.html", icon:"truck" },
      { key:"monitoring-tangki", label:"Monitoring Tangki", href:"monitoring-tangki.html", icon:"tank" },
      { key:"laporan", label:"Laporan", href:"laporan.html", icon:"report" },
      { key:"peta-clustering", label:"Peta & Clustering", href:"peta-clustering.html", icon:"map" }
    ]},
    { section: "Lainnya", items: [ { key:"pengaturan", label:"Pengaturan", href:"pengaturan.html", icon:"settings" } ] }
  ];

  var NAV_PIMPINAN = [
    { section: null, items: [ { key:"dashboard", label:"Dashboard", href:"dashboard-pimpinan.html", icon:"dashboard" } ] },
    { section: "Monitoring", items: [
      { key:"monitoring-stok", label:"Monitoring Stok", href:"pimpinan-monitoring-stok.html", icon:"gauge" },
      { key:"monitoring-distribusi", label:"Monitoring Distribusi", href:"pimpinan-monitoring-distribusi.html", icon:"monitor" },
      { key:"monitoring-armada", label:"Monitoring Armada", href:"pimpinan-monitoring-armada.html", icon:"truck" },
      { key:"monitoring-tangki", label:"Monitoring Tangki", href:"pimpinan-monitoring-tangki.html", icon:"tank" }
    ]},
    { section: "Laporan", items: [
      { key:"laporan", label:"Laporan", href:"pimpinan-laporan.html", icon:"report" },
      { key:"peta-clustering", label:"Peta & Clustering", href:"pimpinan-peta.html", icon:"map" }
    ]},
    { section: "Lainnya", items: [ { key:"pengaturan", label:"Pengaturan", href:"pimpinan-pengaturan.html", icon:"settings" } ] }
  ];

  var NAV_KAPTEN = [
    { section: null, items: [ { key:"dashboard", label:"Dashboard", href:"dashboard-kapten.html", icon:"dashboard" } ] },
    { section: "Penerimaan", items: [
      { key:"penerimaan-tugas", label:"Penerimaan Tugas", href:"kapten-penerimaan-tugas.html", icon:"inbox", badge:"3" },
      { key:"riwayat-penerimaan", label:"Riwayat Penerimaan", href:"kapten-riwayat.html", icon:"history" }
    ]},
    { section: "Lainnya", items: [ { key:"pengaturan", label:"Pengaturan", href:"kapten-pengaturan.html", icon:"settings" } ] }
  ];

  var NAV = ROLE === "pimpinan" ? NAV_PIMPINAN : (ROLE === "kapten" ? NAV_KAPTEN : NAV_ADMIN);
  var ROLE_LABEL = { admin: "Admin Kantor", pimpinan: "Pimpinan / Manajer", kapten: "Kapten Kapal" }[ROLE];
  var ROLE_INITIALS = { admin: "AS", pimpinan: "BW", kapten: "SP" }[ROLE];
  var ROLE_NAME = { admin: "Aditya Setiawan", pimpinan: "Ir. Bambang Wijaya", kapten: "Kapten Surya Perkasa" }[ROLE];

  function navHtml() {
    var out = "";
    NAV.forEach(function (group) {
      out += '<div class="nav-section">';
      if (group.section) out += '<div class="nav-section-label">' + group.section + "</div>";
      group.items.forEach(function (item) {
        var active = item.key === PAGE ? " active" : "";
        out += '<a class="nav-item' + active + '" href="' + item.href + '" title="' + item.label + '">' +
          I[item.icon] + "<span>" + item.label + "</span>" +
          (item.badge ? '<span class="nav-badge">' + item.badge + "</span>" : "") + "</a>";
      });
      out += "</div>";
    });
    return out;
  }

  var sidebar = document.createElement("aside");
  sidebar.className = "sidebar";
  sidebar.innerHTML =
    '<div class="sidebar-brand">' +
      '<div class="mark"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M12 2c3.6 3.9 7 8.4 7 13.2A7 7 0 015 15.2C5 10.4 8.4 5.9 12 2z"/></svg></div>' +
      '<div class="brand-text"><strong>SPDS</strong><span>PERSEDIAAN &amp; DISTRIBUSI SOLAR</span></div>' +
      '<button class="sidebar-collapse-btn" id="collapseBtn">' + I.menu + "</button>" +
    "</div>" +
    '<nav class="sidebar-nav">' + navHtml() + "</nav>" +
    '<div class="sidebar-user">' +
      '<div class="avatar">' + ROLE_INITIALS + "</div>" +
      '<div class="who"><strong>' + ROLE_NAME + "</strong><span>" + ROLE_LABEL + "</span></div>" +
      '<a class="logout" href="#" onclick="confirmLogout(\'login.html\');return false;" title="Keluar">' + I.logout + "</a>" +
    "</div>";

  var bcHtml = "";
  if (BC.length) {
    bcHtml = BC.map(function (b, i) {
      var isLast = i === BC.length - 1;
      var inner = isLast ? '<span class="current">' + b.label + "</span>" : '<a href="' + b.href + '">' + b.label + "</a>";
      return (i > 0 ? '<span class="sep">/</span>' : "") + inner;
    }).join("");
  }

  var topbar = document.createElement("header");
  topbar.className = "topbar";
  topbar.innerHTML =
    '<span class="topbar-page-name">' + TITLE + "</span>" +
    '<div class="topbar-spacer"></div>' +
    '<div class="topbar-actions" style="position:relative;">' +
      '<span class="topbar-role-switch">' + ROLE_LABEL + "</span>" +
      '<button class="topbar-icon-btn" id="notifBellBtn">' + I.bell + '<span class="dot" id="notifDot"></span></button>' +
      '<div class="notif-panel" id="notifPanel">' +
        '<div class="notif-panel-head"><strong>Notifikasi</strong><button id="notifMarkReadBtn">Tandai semua dibaca</button></div>' +
        '<div id="notifListWrap">' +
          '<div class="notif-item"><span class="notif-icon icon-warning">' + I.bell + '</span><div class="notif-body"><div class="notif-title">Tangki T-03 (Solar Industri) di bawah batas minimum.</div><div class="notif-time">12 menit lalu</div></div><span class="notif-unread-dot"></span></div>' +
          '<div class="notif-item"><span class="notif-icon icon-info">' + I.clip + '</span><div class="notif-body"><div class="notif-title">SPJ-2609-012 sedang dalam proses loading.</div><div class="notif-time">38 menit lalu</div></div><span class="notif-unread-dot"></span></div>' +
          '<div class="notif-item"><span class="notif-icon icon-primary">' + I.inbox + '</span><div class="notif-body"><div class="notif-title">Permintaan REQ-2609-041 menunggu diproses.</div><div class="notif-time">1 jam lalu</div></div><span class="notif-unread-dot"></span></div>' +
          '<div class="notif-item"><span class="notif-icon icon-success">' + I.inbox + '</span><div class="notil-body notif-body"><div class="notif-title">Penerimaan PN-2026-0914-003 tervalidasi.</div><div class="notif-time">Kemarin, 09:02</div></div></div>' +
        "</div>" +
      "</div>" +
      '<div class="topbar-avatar">' + ROLE_INITIALS + "</div>" +
    "</div>";

  var appShell = document.createElement("div");
  appShell.className = "app-shell";
  appShell.appendChild(sidebar);

  var mainCol = document.createElement("div");
  mainCol.className = "main-col";
  mainCol.appendChild(topbar);

  var pageWrap = document.createElement("div");
  pageWrap.className = "page";
  if (bcHtml) {
    var bcEl = document.createElement("div");
    bcEl.className = "breadcrumb";
    bcEl.innerHTML = bcHtml;
    pageWrap.appendChild(bcEl);
  }
  while (body.firstChild) pageWrap.appendChild(body.firstChild);
  mainCol.appendChild(pageWrap);
  appShell.appendChild(mainCol);
  body.appendChild(appShell);

  document.getElementById("collapseBtn").addEventListener("click", function () {
    sidebar.classList.toggle("collapsed");
  });

  var notifBtn = document.getElementById("notifBellBtn");
  var notifPanel = document.getElementById("notifPanel");
  var notifDot = document.getElementById("notifDot");
  var notifListWrap = document.getElementById("notifListWrap");
  var notifMarkReadBtn = document.getElementById("notifMarkReadBtn");

  notifBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    notifPanel.classList.toggle("open");
  });
  document.addEventListener("click", function (e) {
    if (notifPanel.classList.contains("open") && !notifPanel.contains(e.target)) {
      notifPanel.classList.remove("open");
    }
  });
  notifMarkReadBtn.addEventListener("click", function () {
    notifListWrap.innerHTML =
      '<div class="state-block" style="padding:30px 16px;">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 01-3.4 0"/></svg>' +
      '<div class="s-title">Semua notifikasi telah dibaca</div>' +
      '<div class="s-sub">Notifikasi baru akan muncul di sini</div>' +
      "</div>";
    if (notifDot) notifDot.style.display = "none";
    notifMarkReadBtn.style.display = "none";
  });
})();
