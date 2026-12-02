/* ==========================================================================
   interactions.js — shared helpers for Modal / Drawer / Toast components.
   Include after layout.js on any page that uses these components.
   ========================================================================== */

function openModal(id) {
  var el = document.getElementById(id);
  if (el) el.classList.add("open");
}
function closeModal(id) {
  var el = document.getElementById(id);
  if (el) el.classList.remove("open");
}

function openDrawer(id) {
  var panel = document.getElementById(id);
  var scrim = document.getElementById(id + "-scrim");
  if (panel) panel.classList.add("open");
  if (scrim) scrim.classList.add("open");
}
function closeDrawer(id) {
  var panel = document.getElementById(id);
  var scrim = document.getElementById(id + "-scrim");
  if (panel) panel.classList.remove("open");
  if (scrim) scrim.classList.remove("open");
}

function showToast(message, type) {
  type = type || "success";
  var container = document.getElementById("toastContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "toastContainer";
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  var icons = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 6L9 17l-5-5"/></svg>',
    danger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L2.6 18a2 2 0 001.7 3h15.4a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/></svg>'
  };
  var toast = document.createElement("div");
  toast.className = "toast toast-" + type;
  toast.innerHTML = (icons[type] || icons.success) + "<span>" + message + "</span>";
  container.appendChild(toast);
  setTimeout(function () {
    toast.style.opacity = "0";
    toast.style.transition = "opacity .2s ease";
    setTimeout(function () { toast.remove(); }, 200);
  }, 3200);
}

/* ==========================================================================
   Live table search — filters visible <tr> rows in the nearest table as the
   user types in a search input. Wire with data-search-table="<table id>"
   on the input, or call enableTableSearch(inputEl, tableEl) directly.
   Shows/hides a generic empty-state row when no matches remain.
   ========================================================================== */
function enableTableSearch(input, table) {
  if (!input || !table) return;
  var tbody = table.querySelector("tbody");
  if (!tbody) return;
  var originalRows = Array.prototype.slice.call(tbody.querySelectorAll("tr"));
  var emptyRow = null;

  input.addEventListener("input", function () {
    var q = input.value.trim().toLowerCase();
    var visibleCount = 0;
    originalRows.forEach(function (row) {
      var text = row.textContent.toLowerCase();
      var match = q === "" || text.indexOf(q) !== -1;
      row.style.display = match ? "" : "none";
      if (match) visibleCount++;
    });

    if (visibleCount === 0) {
      if (!emptyRow) {
        var colCount = table.querySelectorAll("thead th").length || 6;
        emptyRow = document.createElement("tr");
        emptyRow.id = "searchEmptyRow";
        var td = document.createElement("td");
        td.colSpan = colCount;
        td.innerHTML =
          '<div class="state-block" style="padding:28px 10px;">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>' +
          '<div class="s-title">Tidak ada hasil ditemukan</div>' +
          '<div class="s-sub">Coba kata kunci lain atau ubah filter pencarian</div>' +
          "</div>";
        emptyRow.appendChild(td);
      }
      if (!tbody.contains(emptyRow)) tbody.appendChild(emptyRow);
    } else if (emptyRow && tbody.contains(emptyRow)) {
      tbody.removeChild(emptyRow);
    }
  });
}

document.addEventListener("DOMContentLoaded", function () {
  document.querySelectorAll(".field-search input[type=text]").forEach(function (input) {
    var wrap = input.closest(".card") || document;
    var table = wrap.querySelector("table.data-table");
    if (table) enableTableSearch(input, table);
  });
});

/* ==========================================================================
   Live autocomplete — filters a fixed list of suggestions as the user types
   into an .autocomplete-wrap input, and fills the input on click.
   items: array of {label, sub} objects.
   ========================================================================== */
function enableAutocomplete(inputId, listId, items) {
  var input = document.getElementById(inputId);
  var list = document.getElementById(listId);
  if (!input || !list) return;

  function render(query) {
    var q = query.trim().toLowerCase();
    var matches = q === "" ? items : items.filter(function (it) {
      return it.label.toLowerCase().indexOf(q) !== -1;
    });
    if (matches.length === 0) {
      list.innerHTML = '<div class="ac-item" style="color:var(--text-faint);">Tidak ada hasil</div>';
      list.style.display = "block";
      return;
    }
    list.innerHTML = matches.map(function (it) {
      return '<div class="ac-item" data-label="' + it.label.replace(/"/g, "&quot;") + '">' + it.label +
        (it.sub ? '<div class="ac-sub">' + it.sub + "</div>" : "") + "</div>";
    }).join("");
    list.style.display = "block";
    list.querySelectorAll(".ac-item").forEach(function (el) {
      el.addEventListener("click", function () {
        input.value = el.getAttribute("data-label") || el.textContent.trim();
        list.style.display = "none";
      });
    });
  }

  input.addEventListener("focus", function () { render(input.value); });
  input.addEventListener("input", function () { render(input.value); });
  document.addEventListener("click", function (e) {
    if (!input.contains(e.target) && !list.contains(e.target)) list.style.display = "none";
  });
}

/* ==========================================================================
   Delete confirmation — shared across every Data Master list page.
   Pass the label to show, the <tr> (or any element) to remove on confirm,
   and optionally a "blockedReason" string: when present, confirming shows
   a failure (danger) toast instead of deleting — used to demonstrate that
   records still referenced elsewhere cannot simply be removed.
   ========================================================================== */
var _pendingDeleteRow = null;
var _pendingDeleteLabel = null;
var _pendingDeleteBlockedReason = null;

function confirmDelete(label, rowEl, blockedReason) {
  _pendingDeleteRow = rowEl;
  _pendingDeleteLabel = label;
  _pendingDeleteBlockedReason = blockedReason || null;

  var overlay = document.getElementById("globalDeleteOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.id = "globalDeleteOverlay";
    overlay.innerHTML =
      '<div class="modal-box" style="max-width:400px;width:100%;">' +
        '<div class="modal-body" style="padding-top:20px;">' +
          '<div class="confirm-dialog">' +
            '<div class="c-icon icon-danger" id="globalDeleteIcon"></div>' +
            '<p id="globalDeleteTitle" style="font-size:13px;font-weight:600;margin-bottom:6px;"></p>' +
            '<p id="globalDeleteDesc" style="font-size:12.5px;color:var(--text-muted);"></p>' +
            '<div class="flex gap-8" style="margin-top:16px;">' +
              '<button class="btn btn-secondary btn-sm btn-block" onclick="closeModal(\'globalDeleteOverlay\')">Batal</button>' +
              '<button class="btn btn-danger btn-sm btn-block" id="globalDeleteConfirmBtn" onclick="executeConfirmedDelete()">Ya, Hapus</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);
  }

  var iconWarn = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L2.6 18a2 2 0 001.7 3h15.4a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/></svg>';
  document.getElementById("globalDeleteIcon").innerHTML = iconWarn;
  document.getElementById("globalDeleteTitle").textContent = "Hapus " + label + "?";
  document.getElementById("globalDeleteDesc").textContent = "Tindakan ini tidak dapat dibatalkan dan akan menghapus data secara permanen.";
  openModal("globalDeleteOverlay");
}

function executeConfirmedDelete() {
  closeModal("globalDeleteOverlay");
  if (_pendingDeleteBlockedReason) {
    showToast("Tidak dapat menghapus " + _pendingDeleteLabel + " &mdash; " + _pendingDeleteBlockedReason, "danger");
    return;
  }
  if (_pendingDeleteRow) {
    _pendingDeleteRow.style.transition = "opacity .2s ease";
    _pendingDeleteRow.style.opacity = "0";
    setTimeout(function () {
      if (_pendingDeleteRow && _pendingDeleteRow.parentNode) {
        _pendingDeleteRow.parentNode.removeChild(_pendingDeleteRow);
      }
    }, 200);
  }
  showToast(_pendingDeleteLabel + " berhasil dihapus.", "success");
}

/* ==========================================================================
   Logout confirmation — used by the sidebar logout link on every page.
   ========================================================================== */
function confirmLogout(href) {
  var overlay = document.getElementById("globalLogoutOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.id = "globalLogoutOverlay";
    overlay.innerHTML =
      '<div class="modal-box" style="max-width:380px;width:100%;">' +
        '<div class="modal-body" style="padding-top:20px;">' +
          '<div class="confirm-dialog">' +
            '<div class="c-icon icon-primary"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 4H6a2 2 0 00-2 2v12a2 2 0 002 2h3M15 16l4-4-4-4M19 12H9"/></svg></div>' +
            '<p style="font-size:13px;font-weight:600;margin-bottom:6px;">Keluar dari akun?</p>' +
            '<p style="font-size:12.5px;color:var(--text-muted);">Anda perlu masuk kembali untuk mengakses sistem.</p>' +
            '<div class="flex gap-8" style="margin-top:16px;">' +
              '<button class="btn btn-secondary btn-sm btn-block" onclick="closeModal(\'globalLogoutOverlay\')">Batal</button>' +
              '<a class="btn btn-primary btn-sm btn-block" href="' + href + '">Ya, Keluar</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);
  }
  openModal("globalLogoutOverlay");
}
