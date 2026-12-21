/**
 * Pembungkus tipis Chart.js.
 *
 * Semua pemakaian Chart.js dikumpulkan di satu berkas supaya mudah dijelaskan
 * dan mudah diganti. Chart.js dimuat sebagai UMD dari frontend/vendor/, jadi ia
 * tersedia sebagai variabel global `Chart`, bukan lewat import.
 *
 * Dua keputusan:
 *  1. **Sumbu kategori, bukan sumbu waktu.** Sumbu waktu Chart.js memerlukan
 *     chartjs-adapter-date-fns dan date-fns sebagai dua berkas vendor tambahan.
 *     Label tanggal cukup diformat lebih dulu oleh format.js.
 *  2. **Boleh gagal dengan tenang.** Bila Chart.js belum dimuat atau kanvas
 *     tidak tersedia, fungsi mengembalikan null dan halaman tetap berjalan —
 *     tabel angka tetap tampil, dan itulah yang dituntut K3-UI-08.
 */

import { angka } from '../core/format.js';

/**
 * Warna dibaca dari css/tokens.css setiap kali menggambar, karena nilainya
 * berbeda antara mode terang dan gelap. Satu seri cukup satu warna: batang yang
 * berbeda-beda warna memberi kesan ada arti tambahan, padahal pembedanya sudah
 * label sumbu X.
 */
function warnaTema() {
  const gaya = window.getComputedStyle(document.documentElement);
  const baca = (nama) => gaya.getPropertyValue(`--grafik-${nama}`).trim();
  return {
    seri: baca('seri'),
    isianAtas: baca('isian-atas'),
    isianBawah: baca('isian-bawah'),
    teks: baca('teks'),
    garis: baca('garis'),
    tooltip: baca('tooltip'),
    tooltipTeks: baca('tooltip-teks'),
  };
}

const HURUF = { family: 'Figtree, system-ui, "Segoe UI", sans-serif', size: 14 };

/** Grafik yang sedang hidup beserta cara menyusunnya, agar bisa digambar ulang. */
const grafikAktif = new Map();

document.addEventListener('tema-berubah', () => {
  for (const [idKanvas, { susun }] of [...grafikAktif]) gambarGrafik(idKanvas, susun);
});

/**
 * Menggambar grafik. Bila kanvas sudah punya grafik, yang lama dimusnahkan dulu —
 * tanpa itu Chart.js akan menumpuk dan memakan memori.
 *
 * @param {string} idKanvas
 * @param {(warna: object) => object} susun penyusun konfigurasi Chart.js; dipanggil
 *        lagi saat tema berganti, dengan warna tema yang baru
 * @returns {object|null} instance Chart, atau null bila tidak dapat digambar
 */
export function gambarGrafik(idKanvas, susun) {
  const kanvas = document.getElementById(idKanvas);
  if (!kanvas || typeof Chart === 'undefined') return null;

  const lama = grafikAktif.get(idKanvas);
  if (lama) {
    lama.grafik.destroy();
    grafikAktif.delete(idKanvas);
  }

  try {
    const grafik = new Chart(kanvas, susun(warnaTema()));
    grafikAktif.set(idKanvas, { grafik, susun });
    return grafik;
  } catch {
    // Kanvas tanpa konteks 2D, misalnya pada lingkungan pengujian.
    // Tabel angka sudah cukup untuk membaca laporan.
    return null;
  }
}

/** Isian di bawah garis, memudar ke arah sumbu supaya garisnya tetap utama. */
function isianMemudar(atas, bawah) {
  return ({ chart }) => {
    const { ctx, chartArea } = chart;
    // Pada penggambaran pertama area grafik belum dihitung.
    if (!chartArea) return bawah;
    const gradien = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    gradien.addColorStop(0, atas);
    gradien.addColorStop(1, bawah);
    return gradien;
  };
}

/** Pilihan bersama: tanpa animasi, label Indonesia, garis bantu yang samar. */
function opsiDasar(satuan, warna) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    // Animasi dimatikan demi K3-NF-05 (laporan 1 bulan tampil ≤ 3 detik).
    animation: false,
    plugins: {
      // Satu seri saja, dan judul panel sudah menyebut isinya.
      legend: { display: false },
      tooltip: {
        backgroundColor: warna.tooltip,
        titleColor: warna.tooltipTeks,
        bodyColor: warna.tooltipTeks,
        titleFont: HURUF,
        bodyFont: HURUF,
        padding: 12,
        cornerRadius: 10,
        displayColors: false,
        callbacks: {
          label: (konteks) => `${konteks.dataset.label}: ${angka(konteks.parsed.y, 1)} ${satuan}`,
        },
      },
    },
    // Tooltip muncul di mana pun pada kolom tanggalnya, tidak harus tepat di titik.
    interaction: { mode: 'index', intersect: false },
    scales: {
      x: {
        type: 'category',
        grid: { display: false },
        border: { display: false },
        ticks: { maxRotation: 0, autoSkip: true, autoSkipPadding: 16, color: warna.teks, font: HURUF },
      },
      y: {
        beginAtZero: true,
        grid: { color: warna.garis },
        border: { display: false },
        title: { display: true, text: satuan, color: warna.teks, font: HURUF },
        ticks: {
          maxTicksLimit: 6,
          color: warna.teks,
          font: HURUF,
          callback: (nilai) => angka(nilai, 0),
        },
      },
    },
  };
}

/**
 * Grafik garis untuk tren harian.
 *
 * `satuan` wajib ikut dikirim pemanggil, tidak boleh ditetapkan di sini: grafik
 * ini dipakai dua layar dengan besaran yang berbeda — Laporan menggambar energi
 * (kWh), sedangkan Detail Ruangan menggambar daya sesaat (W). Ketika satuannya
 * dipatok "kWh", sumbu Y pada Detail Ruangan menulis "kWh" untuk angka yang
 * sebenarnya watt, dan terbaca seribu kali lipat dari yang sebenarnya.
 *
 * @param {string} idKanvas
 * @param {Array<string>} label label sumbu X yang sudah diformat
 * @param {Array<number>} nilai
 * @param {string} judulSeri
 * @param {string} [satuan] satuan sumbu Y dan tooltip
 */
export function grafikGaris(idKanvas, label, nilai, judulSeri, satuan = 'kWh') {
  return gambarGrafik(idKanvas, (warna) => ({
    type: 'line',
    data: {
      labels: label,
      datasets: [{
        label: judulSeri,
        data: nilai,
        borderColor: warna.seri,
        backgroundColor: isianMemudar(warna.isianAtas, warna.isianBawah),
        fill: 'origin',
        borderWidth: 2,
        tension: 0.3,
        // monotone: lengkung tidak pernah turun di bawah nol di antara dua titik.
        cubicInterpolationMode: 'monotone',
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: warna.seri,
      }],
    },
    options: opsiDasar(satuan, warna),
  }));
}

/**
 * Grafik batang untuk perbandingan antarruangan (K3-F-13).
 * @param {string} idKanvas
 * @param {Array<string>} label kode ruangan
 * @param {Array<number>} nilai
 * @param {string} judulSeri
 */
export function grafikBatang(idKanvas, label, nilai, judulSeri) {
  return gambarGrafik(idKanvas, (warna) => ({
    type: 'bar',
    data: {
      labels: label,
      datasets: [{
        label: judulSeri,
        data: nilai,
        backgroundColor: warna.seri,
        borderRadius: 6,
        maxBarThickness: 48,
      }],
    },
    options: opsiDasar('kWh', warna),
  }));
}
