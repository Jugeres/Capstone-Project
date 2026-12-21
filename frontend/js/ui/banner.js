/**
 * Banner gangguan (K3-UI-06).
 *
 * "Gangguan aktif ditampilkan sebagai banner di bagian atas semua halaman
 * sampai pulih." Sumbernya API-09 dan event `gangguan` dari SSE.
 */

import { isi } from '../core/bind.js';

/**
 * Mengisi lencana angka pada menu Notifikasi.
 *
 * Lencananya ada di markup SETIAP halaman dan bawaannya `hidden`, jadi tanpa
 * fungsi ini ia tidak pernah muncul sama sekali. Diletakkan di sini, bukan di
 * tiap halaman, karena di sinilah daftar gangguan aktif sudah ada di tangan.
 *
 * Angka 0 tidak ditulis "0" melainkan disembunyikan lagi: lencana bernilai nol
 * menarik perhatian ke sesuatu yang justru sedang baik-baik saja.
 */
function isiLencana(jumlah) {
  const lencana = document.querySelector('[data-bind="lencana_gangguan"]');
  if (!lencana) return;
  lencana.textContent = jumlah > 0 ? String(jumlah) : '';
  lencana.hidden = jumlah === 0;
  // Angka saja tidak berarti apa-apa bagi pembaca layar.
  if (jumlah > 0) lencana.setAttribute('aria-label', `${jumlah} gangguan aktif`);
  else lencana.removeAttribute('aria-label');
}

/** Mencari elemen banner, memakai penanda desain lebih dulu. */
function cariBanner() {
  return (
    document.querySelector('[data-bind="gangguan_aktif"]')
    ?? document.querySelector('.banner-gangguan')
  );
}

/**
 * Menampilkan atau menyembunyikan banner.
 *
 * Bila gangguan lebih dari satu, yang ditulis adalah gangguan pertama beserta
 * jumlah sisanya — menumpuk banyak banner di atas halaman justru menutupi isi.
 *
 * @param {Array<{pesan: string, tindakan?: string}>} daftar gangguan yang masih aktif
 */
export function tampilkanBanner(daftar) {
  const aktif = Array.isArray(daftar) ? daftar : [];

  // Lencana diperbarui lebih dulu dan tanpa syarat: ia ada di menu, yang tetap
  // tampil walaupun halaman ini kebetulan tidak punya wadah banner.
  isiLencana(aktif.length);

  const banner = cariBanner();
  if (!banner) return;

  if (aktif.length === 0) {
    banner.hidden = true;
    isi(banner, { pesan_gangguan: '' });
    return;
  }

  const pertama = aktif[0];
  const sisa = aktif.length - 1;
  const bagian = [pertama.pesan];
  if (pertama.tindakan) bagian.push(pertama.tindakan);
  if (sisa > 0) bagian.push(`(+${sisa} gangguan lain)`);

  isi(banner, { pesan_gangguan: bagian.join(' ') });
  banner.hidden = false;
}
