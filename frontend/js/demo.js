/* HANYA DEMO — Hanya untuk simulasi tampilan antarmuka statis (buka/tutup dialog,
   pindah tab, menu lipat ponsel, lihat/sembunyikan kata sandi, dan mencegah
   reload/404 pada tautan halaman yang belum dibuat).
   Tidak ada pemanggilan API, penyimpanan data, atau logika bisnis. */

(function () {
  "use strict";

  document.documentElement.classList.add("js-aktif");

  /* 1. Menu Lipat Navigasi pada Ponsel */
  var tombolMenu = document.querySelector('[data-action="toggle-menu"]');
  var navSamping = document.getElementById("nav-utama");

  if (tombolMenu && navSamping) {
    tombolMenu.addEventListener("click", function () {
      var terbuka = navSamping.classList.toggle("is-terbuka");
      tombolMenu.setAttribute("aria-expanded", terbuka ? "true" : "false");
    });
  }

  /* 2. Buka & Tutup Dialog Konfirmasi Kendali */
  var dialog = document.getElementById("dialog-konfirmasi");

  function perbaruiLabelKonfirmasi(kontainer) {
    if (!kontainer) {
      return;
    }
    var elemenKode = kontainer.querySelector('[data-bind="kode_ruangan_dialog"]');
    var kode = elemenKode ? elemenKode.textContent.trim() : "A-203";
    var perangkatTerpilih = kontainer.querySelector('input[name$="perangkat"]:checked');
    var aksiTerpilih = kontainer.querySelector('input[name$="aksi"]:checked');
    var durasiTerpilih = kontainer.querySelector('input[name$="durasi"]:checked');
    var tombolKonfirmasi = kontainer.querySelector("[data-konfirmasi-utama]");

    var teksAksi = aksiTerpilih && aksiTerpilih.value === "nyalakan" ? "Nyalakan" : "Matikan";
    var nilaiPerangkat = perangkatTerpilih ? perangkatTerpilih.value : "semua";
    var sisipanPerangkat = "";
    if (nilaiPerangkat === "ac") {
      sisipanPerangkat = " AC";
    } else if (nilaiPerangkat === "lampu") {
      sisipanPerangkat = " Lampu";
    }
    var nilaiDurasi = durasiTerpilih ? durasiTerpilih.value : "60";

    if (tombolKonfirmasi) {
      tombolKonfirmasi.textContent = teksAksi + sisipanPerangkat + " " + kode + " selama " + nilaiDurasi + " menit";
      tombolKonfirmasi.setAttribute("data-action", teksAksi.toLowerCase());
      if (teksAksi === "Matikan") {
        tombolKonfirmasi.classList.remove("btn-utama");
        tombolKonfirmasi.classList.add("btn-bahaya");
      } else {
        tombolKonfirmasi.classList.remove("btn-bahaya");
        tombolKonfirmasi.classList.add("btn-utama");
      }
    }
  }

  document.addEventListener("click", function (event) {
    /* Cegah reload atau lompatan pada menu aktif, menu belum dibuat, atau href="#" */
    var tautan = event.target.closest("a");
    if (
      tautan &&
      (tautan.getAttribute("aria-disabled") === "true" ||
        tautan.getAttribute("aria-current") === "page" ||
        tautan.getAttribute("href") === "#")
    ) {
      event.preventDefault();
      return;
    }

    var pemicuBuka = event.target.closest("[data-buka-dialog]");
    if (pemicuBuka && dialog && typeof dialog.showModal === "function") {
      var kodeRuangan = pemicuBuka.getAttribute("data-ruangan") || "A-203";
      var aksiAwal = pemicuBuka.getAttribute("data-aksi-awal") || "matikan";
      var targetKode = dialog.querySelector('[data-bind="kode_ruangan_dialog"]');
      if (targetKode) {
        targetKode.textContent = kodeRuangan;
      }
      var radioAksi = dialog.querySelector('input[name="dialog_aksi"][value="' + aksiAwal + '"]');
      if (radioAksi) {
        radioAksi.checked = true;
      }
      perbaruiLabelKonfirmasi(dialog);
      dialog.showModal();
      return;
    }

    var pemicuTutup = event.target.closest('[data-action="tutup-dialog"]');
    if (pemicuTutup && dialog && dialog.open) {
      dialog.close();
      return;
    }

    /* 3. Lihat / Sembunyikan Kata Sandi */
    var tombolSandi = event.target.closest('[data-action="lihat-sandi"]');
    if (tombolSandi) {
      var idInput = tombolSandi.getAttribute("data-target");
      var inputSandi = idInput ? document.getElementById(idInput) : null;
      if (inputSandi) {
        var sedangSandi = inputSandi.getAttribute("type") === "password";
        inputSandi.setAttribute("type", sedangSandi ? "text" : "password");
        tombolSandi.setAttribute("aria-pressed", sedangSandi ? "true" : "false");
        var labelTombol = tombolSandi.querySelector("[data-label-sandi]");
        if (labelTombol) {
          labelTombol.textContent = sedangSandi ? "Sembunyikan" : "Lihat";
        }
      }
      return;
    }

    /* 4. Pindah Tab (Hanya Demo Tampilan) */
    var tombolTab = event.target.closest('[role="tab"]');
    if (tombolTab) {
      var daftarTab = tombolTab.closest('[role="tablist"]');
      if (!daftarTab) {
        return;
      }
      var semuaTab = daftarTab.querySelectorAll('[role="tab"]');
      semuaTab.forEach(function (tab) {
        var aktif = tab === tombolTab;
        tab.setAttribute("aria-selected", aktif ? "true" : "false");
        var idPanel = tab.getAttribute("aria-controls");
        var panel = idPanel ? document.getElementById(idPanel) : null;
        if (panel) {
          if (aktif) {
            panel.removeAttribute("hidden");
          } else {
            panel.setAttribute("hidden", "");
          }
        }
      });
    }
  });

  document.addEventListener("change", function (event) {
    var radioDialog = event.target.closest("[data-wadah-konfirmasi] input[type='radio']");
    if (radioDialog) {
      perbaruiLabelKonfirmasi(radioDialog.closest("[data-wadah-konfirmasi]"));
    }
  });
})();
