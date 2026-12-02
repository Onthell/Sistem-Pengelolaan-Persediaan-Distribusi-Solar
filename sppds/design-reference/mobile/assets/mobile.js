/* ==========================================================================
   mobile.js — reads body[data-role] (kapten|jetty|supir), [data-page]
   (beranda|tugas|riwayat|profil|none), [data-title], [data-subtitle],
   [data-back] (href, if set shows back arrow instead of app icon).
   ========================================================================== */
(function () {
  var body = document.body;
  var ROLE = body.getAttribute("data-role") || "kapten";
  var PAGE = body.getAttribute("data-page") || "";
  var TITLE = body.getAttribute("data-title") || "";
  var SUB = body.getAttribute("data-subtitle") || "";
  var BACK = body.getAttribute("data-back");
  var HIDE_NAV = body.getAttribute("data-hide-nav") === "true";

  var I = {
    back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>',
    bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 01-3.4 0"/></svg>',
    home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></svg>',
    task:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="4" width="14" height="17" rx="1.5"/><path d="M8 3.5h8V5H8z"/><path d="M8 11h8M8 15h5"/></svg>',
    history:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12a9 9 0 109-9 9 9 0 00-7.5 4"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>',
    user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="3.4"/><path d="M4.5 20c1.3-4 4-6 7.5-6s6.2 2 7.5 6"/></svg>'
  };

  var ROLE_META = {
    kapten: { title: "Kapten Kapal", href: { beranda:"kapten-dashboard.html", tugas:"kapten-tugas.html", riwayat:"kapten-riwayat.html", profil:"kapten-profil.html" } },
    jetty:  { title: "Petugas Jetty", href: { beranda:"jetty-dashboard.html", tugas:"jetty-tugas.html", riwayat:"jetty-riwayat.html", profil:"jetty-profil.html" } },
    supir:  { title: "Supir", href: { beranda:"supir-dashboard.html", tugas:"supir-tugas.html", riwayat:"supir-riwayat.html", profil:"supir-profil.html" } }
  };
  var meta = ROLE_META[ROLE];

  var appbar = document.createElement("div");
  appbar.className = "m-appbar";
  var left = BACK
    ? '<a class="m-back" href="' + BACK + '">' + I.back + "</a>"
    : "";
  appbar.innerHTML =
    left +
    '<div class="m-appbar-title"><strong>' + TITLE + "</strong>" + (SUB ? "<span>" + SUB + "</span>" : "") + "</div>" +
    '<div class="m-appbar-spacer"></div>' +
    '<a class="m-appbar-icon" href="notifikasi.html">' + I.bell + '<span class="dot"></span></a>';

  var content = document.createElement("div");
  content.className = "m-content";
  while (body.firstChild) content.appendChild(body.firstChild);

  var frame = document.createElement("div");
  frame.className = "mobile-frame";
  frame.appendChild(appbar);
  frame.appendChild(content);

  if (!HIDE_NAV) {
    var nav = document.createElement("div");
    nav.className = "m-bottomnav";
    var tabs = [
      { key: "beranda", label: "Beranda", icon: "home" },
      { key: "tugas", label: "Tugas", icon: "task" },
      { key: "riwayat", label: "Riwayat", icon: "history" },
      { key: "profil", label: "Profil", icon: "user" }
    ];
    tabs.forEach(function (t) {
      var a = document.createElement("a");
      a.className = "m-nav-item" + (t.key === PAGE ? " active" : "");
      a.href = meta.href[t.key];
      a.innerHTML = I[t.icon] + "<span>" + t.label + "</span>";
      nav.appendChild(a);
    });
    frame.appendChild(nav);
  }

  body.appendChild(frame);
})();
