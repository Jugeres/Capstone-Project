/**
 * Sesi di sisi peramban: pewaktu diam, keluar, dan pesan antar halaman.
 *
 * Yang TIDAK dikerjakan di sini, karena itu wilayah backend: membuat cookie,
 * meng-hash kata sandi, mengunci akun, dan memeriksa hak akses sebenarnya.
 * Frontend hanya menampilkan akibatnya (K3-NF-13, K3-NF-14).
 *
 * Tidak ada apa pun yang disimpan di localStorage maupun sessionStorage.
 * Pesan antar halaman dititipkan lewat parameter URL.
 */

import { BATAS_DIAM_MS, HALAMAN_MASUK } from './config.js';
import * as api from './api.js';
import { penyimpanSesi } from './state.js';

/** Alasan sesi berakhir, dikirim ke halaman masuk lewat ?pesan= */
export const PESAN = {
  sesiBerakhir: 'sesi-berakhir',
  keluar: 'keluar',
};

/** Kalimat yang ditampilkan halaman masuk untuk tiap alasan (K3-UI-03). */
export const TEKS_PESAN = {
  [PESAN.sesiBerakhir]: 'Sesi berakhir, silakan masuk lagi.',
  [PESAN.keluar]: 'Anda telah keluar dari sistem.',
};

/** Peristiwa yang dihitung sebagai "pengguna masih aktif". */
const PERISTIWA_AKTIF = ['click', 'keydown', 'pointerdown', 'scroll', 'focusin'];

let pewaktuDiam = null;
let lepasPendengar = null;

/**
 * Mengalihkan ke halaman masuk sambil membawa alasannya.
 * @param {string} pesan salah satu nilai PESAN
 */
export function keHalamanMasuk(pesan) {
  const parameter = new URLSearchParams();
  if (pesan) parameter.set('pesan', pesan);

  // Mode mock harus ikut terbawa, kalau tidak halaman masuk akan mencoba
  // menghubungi backend yang memang tidak ada saat memakai Live Server.
  const sekarang = new URLSearchParams(location.search);
  if (sekarang.get('mock')) parameter.set('mock', sekarang.get('mock'));
  if (sekarang.get('diam')) parameter.set('diam', sekarang.get('diam'));
  if (sekarang.get('tema')) parameter.set('tema', sekarang.get('tema'));

  location.replace(`${HALAMAN_MASUK}?${parameter.toString()}`);
}

/**
 * Menyalakan pewaktu diam. Sesi berakhir setelah 30 menit tanpa aktivitas
 * (K3-NF-13). Backend juga punya pewaktunya sendiri; yang ini hanya supaya
 * pengguna tidak dibiarkan menatap data basi sampai klik berikutnya.
 *
 * Catatan: 'mousemove' sengaja TIDAK dihitung sebagai aktivitas, karena kursor
 * yang tersenggol akan memperpanjang sesi tanpa ada orang di depan layar.
 */
export function mulaiPewaktuDiam() {
  hentikanPewaktuDiam();

  function aturUlang() {
    if (pewaktuDiam) clearTimeout(pewaktuDiam);
    pewaktuDiam = setTimeout(() => {
      hentikanPewaktuDiam();
      penyimpanSesi.tulis(null);
      keHalamanMasuk(PESAN.sesiBerakhir);
    }, BATAS_DIAM_MS);
  }

  for (const nama of PERISTIWA_AKTIF) {
    document.addEventListener(nama, aturUlang, { passive: true });
  }
  lepasPendengar = () => {
    for (const nama of PERISTIWA_AKTIF) document.removeEventListener(nama, aturUlang);
  };

  aturUlang();
}

/** Mematikan pewaktu diam, misalnya saat pengguna menekan Keluar. */
export function hentikanPewaktuDiam() {
  if (pewaktuDiam) clearTimeout(pewaktuDiam);
  pewaktuDiam = null;
  if (lepasPendengar) lepasPendengar();
  lepasPendengar = null;
}

/**
 * Keluar dari sistem: memanggil API-02, membersihkan keadaan, lalu kembali ke
 * halaman masuk.
 *
 * Kegagalan API-02 tidak menghalangi pengguna keluar — cookie sesi tetap milik
 * backend, dan menahan pengguna di dalam aplikasi saat ia minta keluar justru
 * lebih buruk daripada sesi yang tertinggal di server.
 */
export async function keluar() {
  hentikanPewaktuDiam();
  try {
    await api.keluar();
  } catch {
    // Sengaja diabaikan; lihat alasan di atas.
  }
  penyimpanSesi.tulis(null);
  keHalamanMasuk(PESAN.keluar);
}
