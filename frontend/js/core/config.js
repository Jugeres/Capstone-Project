/**
 * Pengaturan terpusat frontend.
 * Tidak boleh memuat kata sandi, token, local key, atau alamat IP perangkat
 * (K3-NF-12, syarat C400). Semua nilai di sini aman untuk ikut ter-commit.
 */

// Mode mock aktif lewat ?mock=1 pada URL. Dipakai agar frontend bisa dikerjakan
// sebelum backend Andika siap; halaman dibuka dengan Live Server.
const parameterUrl = new URLSearchParams(
  typeof location === 'undefined' ? '' : location.search,
);

export const MODE_MOCK = parameterUrl.get('mock') === '1';

// Mempercepat pewaktu saat menguji sesi habis: ?diam=cepat (30 detik, bukan 30 menit).
export const DIAM_CEPAT = parameterUrl.get('diam') === 'cepat';

/** Awalan seluruh endpoint (C300 R2 §3.5). */
export const BASE_URL = '/api/v1';

/** Batas waktu satu permintaan. API-05 sendiri sudah gagal di 10 detik di sisi backend. */
export const TIMEOUT_MS = 10000;

/** Jeda polling cadangan bila SSE gagal terus (tetap memenuhi K3-NF-04 ≤ 10 detik). */
export const POLLING_MS = 10000;

/** Jeda sambung ulang SSE yang bertambah bertahap, dalam milidetik. */
export const JEDA_SAMBUNG_ULANG_MS = [1000, 2000, 5000, 10000, 20000];

/** Sesi berakhir setelah 30 menit tidak aktif (K3-NF-13). */
export const BATAS_DIAM_MS = DIAM_CEPAT ? 30 * 1000 : 30 * 60 * 1000;

/**
 * Konfirmasi AC lewat daya (C300 R2 §3.9; C200 butir B4).
 * Pemancar IR tidak memberi balasan, jadi AC baru dianggap menyala bila daya
 * naik minimal 500 W dalam 2 menit.
 */
export const AMBANG_DAYA_AC_W = 500;
export const TUNGGU_KONFIRMASI_AC_MS = 2 * 60 * 1000;
export const MAKS_COBA_PERINTAH_AC = 3;

/** Pilihan durasi mode tahan manual, dalam menit (K3-F-07). */
export const DURASI_TAHAN_MENIT = [30, 60, 120];

/**
 * Batas nilai formulir Pengaturan, disalin dari struktur tabel C300 R2 §3.2
 * supaya validasi di browser sama persis dengan CHECK di basis data.
 * Validasi yang mengikat tetap di backend (K3-NF-14).
 *
 * Dikelompokkan mengikuti tabel asalnya, karena satu halaman Pengaturan
 * sebenarnya menyunting tiga tabel yang berbeda.
 */
export const BATAS = {
  /* Tabel 3.2b ruangan — bagian "Ruangan dan Perangkat" (S06) */
  polaKodeRuangan: /^A-2\d{2}$/, // kode VARCHAR(10), pola A-2xx
  jumlahAc: { min: 0, maks: 4 }, // jumlah_ac CHECK 0–4
  dayaNominalKw: { min: 0.01 }, // daya_nominal_kw NUMERIC(5,2) > 0
  baselineKwhMinggu: { min: 0 }, // baseline_kwh_minggu NUMERIC(8,2) ≥ 0

  /* Tabel 3.2d parameter — bagian "Parameter Otomatisasi" (S07) */
  minOrangNyala: { min: 1, maks: 20 }, // CHECK 1–20, DEFAULT 3
  menitKosongMati: { min: 1, maks: 60 }, // CHECK 1–60, DEFAULT 5
  durasiTahanBawaan: DURASI_TAHAN_MENIT, // CHECK IN (30, 60, 120) — pilihan, bukan angka bebas

  /* Tabel 3.2a pengguna — layar Akun Pengguna (S08) */
  namaPengguna: { min: 4, maks: 30 }, // username VARCHAR(30), 4–30 karakter
  nama: { maks: 100 }, // nama VARCHAR(100) NOT NULL
};

/**
 * Batas hasil pengukuran, bukan isian formulir.
 *
 * `daya_w` dan `jumlah_orang_maks` berada di tabel pembacaan_energi dan
 * okupansi_menit, jadi tidak pernah diketik Operator. Nilainya dipakai hanya
 * untuk memeriksa kewajaran angka yang datang dari API sebelum ditampilkan.
 */
export const BATAS_BACAAN = {
  dayaW: { min: 0, maks: 5000 }, // NUMERIC(7,1) 0–5.000
  jumlahOrangMaks: { min: 0, maks: 200 }, // CHECK 0–200
};

/**
 * Panjang minimum kata sandi baru.
 *
 * PERHATIAN: angka ini TIDAK ada di C200 maupun C300. Keduanya hanya mewajibkan
 * hash bergaram (K3-NF-12) tanpa menyebut panjang. Delapan dipilih sebagai
 * angka yang lazim, dan pemeriksaan yang mengikat tetap milik backend.
 */
export const PANJANG_SANDI_MIN = 8;

/** Nilai bawaan otomatisasi (K3-C-07). Nilai sebenarnya tetap dibaca dari API-10. */
export const BAWAAN = {
  minOrangNyala: 3,
  menitKosongMati: 5,
};

/**
 * Tarif cadangan bila API-07 belum mengirim tarif (K3-C-10).
 * Dipakai hanya sebagai penanda "tarif belum dimuat", bukan untuk perhitungan akhir.
 */
export const TARIF_CADANGAN_RP_PER_KWH = 1444.7;

/** Nama kedua peran persis seperti kolom `peran` di basis data (C300 R2 §3.2a). */
export const PERAN = {
  operator: 'operator',
  pengelola: 'pengelola_bau',
};

/** Halaman tujuan setelah berhasil masuk, dan halaman masuk itu sendiri (S01, S02). */
export const HALAMAN_MASUK = 'login.html';
export const HALAMAN_BERANDA = 'beranda.html';
export const HALAMAN_PROFIL = 'profil.html';

/**
 * Gambar kamera untuk halaman Pemantauan Kamera (P-08, belum ada di C300 R2).
 *
 * INILAH TITIK SAMBUNG UNTUK BACKEND. Isi jalurnya, misalnya
 * '/ruangan/{id}/kamera'; {id} diganti id ruangan. Jawabannya satu gambar JPEG
 * terbaru, dan frontend memintanya berulang. Selama kosong, halaman menampilkan
 * "Belum terhubung" (atau simulasi di mode mock).
 */
export const JALUR_GAMBAR_KAMERA = '';

/** Jeda antargambar per kamera. K-03 menyebut 1 frame/2 detik; bila tetap begitu, isi 2000. */
export const JEDA_GAMBAR_KAMERA_MS = 500;
