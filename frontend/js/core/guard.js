/**
 * Penjaga halaman: memastikan ada sesi, menampilkan identitas pengguna, dan
 * menyesuaikan tampilan dengan peran.
 *
 * PENTING: semua yang dilakukan berkas ini hanya kenyamanan tampilan dan
 * MUDAH DIAKALI dari peramban. Pemeriksaan hak akses yang mengikat tetap
 * berada di backend (K3-NF-14). Frontend menonaktifkan tombol; server yang
 * menolak permintaannya.
 *
 * Dasar pembagian peran: C200 Rev02 Tabel 2.29. Yang penting diingat:
 *   - Kendali manual (API-05, API-06) BOLEH untuk kedua peran.
 *   - Log aktivitas (API-13) BOLEH dibaca kedua peran.
 *   - Yang khusus Operator hanyalah aksi TULIS: ubah parameter, kelola
 *     ruangan/perangkat, kelola akun, dan kelola penerima notifikasi.
 * Karena itu guard tidak menyembunyikan halaman; ia menonaktifkan aksi tulis.
 */

import { PERAN, HALAMAN_PROFIL } from './config.js';
import * as api from './api.js';
import * as auth from './auth.js';
import { isi, pasangAksi } from './bind.js';
import { penyimpanSesi } from './state.js';
import { tanggal } from './format.js';

/** Label peran yang ditampilkan ke pengguna. */
const LABEL_PERAN = {
  [PERAN.operator]: 'Operator',
  [PERAN.pengelola]: 'Pengelola BAU',
};

/**
 * Menonaktifkan seluruh elemen bertanda data-role="operator" bila pengguna
 * bukan Operator.
 *
 * Dinonaktifkan, bukan disembunyikan, karena Pengelola BAU tetap berhak
 * MELIHAT nilainya (hak "R" pada Tabel 2.29). Menyembunyikan akan membuatnya
 * mengira fitur itu tidak ada, padahal ia hanya tidak boleh mengubahnya.
 *
 * @param {ParentNode} akar
 * @param {string} peran
 */
export function terapkanPeran(akar, peran) {
  if (peran === PERAN.operator) return;

  /*
   * Dua alasan, bukan satu.
   *
   * Tombol dan kolom isian memang soal "mengubah". Tetapi tautan menuju halaman
   * yang tertutup seluruhnya — satu-satunya contohnya S08 Akun Pengguna —
   * bukan soal mengubah: halamannya tidak bisa dibuka sama sekali. Memakai
   * kalimat "mengubah" di sana menjanjikan hal yang tidak ada, dan kalimatnya
   * pun berbeda dari yang ditampilkan halaman itu sendiri bila tetap dibuka
   * lewat alamat langsung.
   */
  const ALASAN_UBAH = 'Hanya Operator yang dapat mengubah bagian ini.';
  const ALASAN_BUKA = 'Halaman ini hanya dapat dibuka oleh Operator.';

  for (const elemen of akar.querySelectorAll('[data-role="operator"]')) {
    // Elemen pembungkus (div, li) tidak punya properti disabled, jadi yang
    // dinonaktifkan adalah kontrol di dalamnya.
    const kontrol = elemen.matches('button, input, select, textarea, a')
      ? [elemen]
      : elemen.querySelectorAll('button, input, select, textarea, a');

    for (const satu of kontrol) {
      if ('disabled' in satu && satu.tagName !== 'A') satu.disabled = true;
      satu.setAttribute('aria-disabled', 'true');
      if (satu.tagName === 'A') satu.setAttribute('tabindex', '-1');
      const alasan = satu.tagName === 'A' ? ALASAN_BUKA : ALASAN_UBAH;
      if (!satu.getAttribute('title')) satu.setAttribute('title', alasan);
    }

    elemen.setAttribute('data-nonaktif-peran', 'true');
  }
}

/**
 * Menampilkan pesan menggantikan isi halaman.
 *
 * Tidak ada halaman 403 tersendiri di daftar layar S01–S10, jadi pesannya
 * ditampilkan di tempat. Disusun dengan textContent, bukan innerHTML.
 *
 * @param {string} pesan
 * @param {string} tindakan
 * @param {string} [teksJudul] diganti bila sebabnya bukan hak akses
 */
export function tampilkanAksesDitolak(pesan, tindakan, teksJudul = 'Akses ditolak') {
  const utama = document.getElementById('isi-utama') ?? document.body;
  utama.textContent = '';

  const judul = document.createElement('h1');
  judul.textContent = teksJudul;

  const keterangan = document.createElement('p');
  keterangan.setAttribute('role', 'alert');
  keterangan.textContent = tindakan ? `${pesan} ${tindakan}` : pesan;

  const kembali = document.createElement('a');
  kembali.setAttribute('href', `beranda.html${location.search}`);
  kembali.textContent = 'Kembali ke Beranda';

  utama.append(judul, keterangan, kembali);
}

/**
 * Meneruskan parameter URL yang sedang aktif ke semua tautan antar halaman.
 *
 * Tanpa ini, berpindah dari `beranda.html?mock=1` ke `laporan.html` akan
 * kehilangan mode mock, dan halaman berikutnya mencoba menghubungi backend
 * yang memang tidak ada saat memakai Live Server.
 *
 * Hanya parameter alat pengembangan dan pilihan tema yang diteruskan, bukan
 * sembarang parameter.
 *
 * @param {ParentNode} akar
 */
export function teruskanParameter(akar) {
  const sekarang = new URLSearchParams(location.search);
  const diteruskan = new URLSearchParams();
  for (const nama of ['mock', 'diam', 'tema']) {
    if (sekarang.get(nama)) diteruskan.set(nama, sekarang.get(nama));
  }
  const ekor = diteruskan.toString();
  if (!ekor) return;

  for (const tautan of akar.querySelectorAll('a[href$=".html"]')) {
    const alamat = tautan.getAttribute('href');
    // Hanya tautan internal tanpa parameter sendiri.
    if (!alamat || alamat.includes('?') || alamat.includes('//')) continue;
    tautan.setAttribute('href', `${alamat}?${ekor}`);
  }
}

/**
 * Menyusun alamat halaman lain sambil membawa parameter alat pengembangan.
 *
 * Dipakai untuk pengalihan lewat JavaScript, yang tidak tersentuh
 * teruskanParameter() karena di sana yang diubah hanya atribut href.
 *
 * @param {string} berkas nama berkas tujuan, misalnya "profil.html"
 * @param {Record<string, string>} [tambahan] parameter lain yang ingin dibawa
 * @returns {string}
 */
export function teruskanParameterKe(berkas, tambahan = {}) {
  const sekarang = new URLSearchParams(location.search);
  const tujuan = new URLSearchParams(tambahan);
  for (const nama of ['mock', 'diam', 'tema']) {
    if (sekarang.get(nama)) tujuan.set(nama, sekarang.get(nama));
  }
  const ekor = tujuan.toString();
  return ekor ? `${berkas}?${ekor}` : berkas;
}

/** Dua huruf untuk avatar, contoh: "Rizky Operator" menjadi "RO". */
function inisial(nama) {
  return String(nama ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((kata) => kata.charAt(0).toUpperCase())
    .join('');
}

/**
 * Di ponsel menunya satu baris yang digeser; menu halaman ini digeser ke tengah
 * agar tidak bersembunyi di luar layar.
 */
function tampakkanMenuAktif() {
  const menu = document.getElementById('nav-utama');
  const aktif = menu?.querySelector('[aria-current="page"]');
  if (!aktif || menu.scrollWidth <= menu.clientWidth) return;
  const selisih = aktif.getBoundingClientRect().left - menu.getBoundingClientRect().left;
  menu.scrollLeft += selisih - (menu.clientWidth - aktif.offsetWidth) / 2;
}

/**
 * Lebar menu berubah setelah font dan angka notifikasi termuat, jadi posisinya
 * dihitung ulang sampai pengguna menggeser menunya sendiri.
 */
function jagaMenuAktif() {
  tampakkanMenuAktif();
  const menu = document.getElementById('nav-utama');
  if (!menu || !window.ResizeObserver) return;
  const pengamat = new window.ResizeObserver(tampakkanMenuAktif);
  for (const kelompok of menu.children) pengamat.observe(kelompok);
  for (const jenis of ['pointerdown', 'wheel', 'keydown']) {
    menu.addEventListener(jenis, () => pengamat.disconnect(), { once: true, passive: true });
  }
}

/**
 * Dipanggil paling awal oleh setiap berkas di js/pages/.
 *
 * @param {object} [opsi]
 * @param {boolean} [opsi.perluOperator] halaman yang memang hanya untuk
 *        Operator, yaitu S08 Akun Pengguna
 * @returns {Promise<{nama: string, peran: string, nama_pengguna: string}|null>}
 *          null bila halaman tidak boleh dilanjutkan
 */
export async function lindungi(opsi = {}) {
  const { perluOperator = false } = opsi;

  let data;
  try {
    data = await api.sesi();
  } catch (galat) {
    // Galat 401 sudah ditangani api.js dengan mengalihkan ke halaman masuk.
    // Galat lain (jaringan, server mati) ditampilkan apa adanya.
    // Judulnya dibedakan: server mati bukan berarti pengguna tidak berhak.
    if (galat.status !== 401) {
      tampilkanAksesDitolak(
        galat.pesan,
        galat.tindakan,
        galat.status === 403 ? undefined : 'Halaman tidak dapat dimuat',
      );
    }
    return null;
  }

  penyimpanSesi.tulis(data);

  // Identitas pengguna di header, memakai penanda milik desain.
  isi(document, {
    nama_pengguna: data.nama,
    peran_pengguna: LABEL_PERAN[data.peran] ?? data.peran,
    inisial_pengguna: inisial(data.nama),
    tanggal_hari_ini: tanggal(new Date()),
  });
  jagaMenuAktif();

  // Tombol Keluar ada di header semua halaman.
  pasangAksi(document, {
    keluar: async ({ elemen }) => {
      if ('disabled' in elemen) elemen.disabled = true;
      await auth.keluar();
    },
  });

  auth.mulaiPewaktuDiam();
  teruskanParameter(document);

  /*
   * Akun dengan kata sandi sementara wajib menggantinya lebih dulu.
   *
   * Acceptance Criteria C200 pada fitur "Kelola akun" berbunyi: akun baru
   * "dapat masuk dengan kata sandi sementara dan wajib mengganti". Supaya
   * kewajiban itu tidak bisa dilewati dengan mengetik alamat halaman lain,
   * pemeriksaannya diletakkan di sini — satu-satunya pintu yang dilewati
   * semua halaman.
   *
   * Ini hanya penghalang di peramban. Yang mengikat tetap backend: selama
   * kata sandi belum diganti, endpoint lain sebaiknya ikut menolak (P-07).
   */
  const halamanSekarang = window.location.pathname.split('/').pop() || '';
  if (data.wajib_ganti_sandi && halamanSekarang !== HALAMAN_PROFIL) {
    window.location.assign(teruskanParameterKe(HALAMAN_PROFIL, { wajib: '1' }));
    return null;
  }

  if (perluOperator && data.peran !== PERAN.operator) {
    tampilkanAksesDitolak(
      'Halaman ini hanya dapat dibuka oleh Operator.',
      'Gunakan halaman Profil untuk mengubah data akun Anda sendiri.',
    );
    return null;
  }

  terapkanPeran(document, data.peran);
  return data;
}
