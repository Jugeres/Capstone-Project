/**
 * Server tiruan di dalam peramban.
 *
 * Menggantikan server mock terpisah: halaman cukup dibuka dengan Live Server
 * lalu ditambahi ?mock=1, dan seluruh jawaban API datang dari berkas ini.
 * Tidak ada satu pun pemanggilan jaringan.
 *
 * Yang ditiru di sini adalah PERILAKU yang terlihat dari sisi frontend, bukan
 * aturan otomatisasi yang sebenarnya — aturan itu milik backend Andika.
 * Tiruan ini hanya supaya tampilan bisa diuji sebelum backend siap.
 *
 * Supaya bisa diamati dalam hitungan detik, dua pewaktu dipercepat di mock:
 *   1 "menit kosong" = 5 detik nyata, dan konfirmasi daya AC = 10 detik nyata.
 * Di sistem sungguhan nilainya 60 detik dan 2 menit (K3-C-07, K3-C-11).
 */

import {
  AKUN_PERAGAAN,
  TARIF_RP_PER_KWH,
  RUANGAN_AWAL,
  KODE_AC_GAGAL,
  PARAMETER_AWAL,
  BASELINE_KWH_MINGGU_AWAL,
  ORANG_MAKS_PERAGAAN,
  NOTIFIKASI_AWAL,
  LOG_AWAL,
  buatLaporan,
  buatRiwayat24Jam,
} from './mock-data.js';
import { BATAS_DIAM_MS, MAKS_COBA_PERINTAH_AC } from './config.js';
import { waktu as formatWaktu } from './format.js';

/* ──────────────────────────── Tetapan tiruan ──────────────────────────── */

const JEDA_JAWABAN_MS = 200; // meniru waktu tempuh jaringan
const DETIK_PER_MENIT_MOCK = 5; // 1 menit kosong = 5 detik nyata
const KONFIRMASI_AC_MS = 10000; // konfirmasi daya dipercepat dari 2 menit
const DAYA_LAMPU_W = 120;
const DAYA_AC_W = 700;
const MAKS_GAGAL_MASUK = 5; // K3-NF-13
const KUNCI_MENIT = 15; // K3-NF-13

/* ──────────────────────────── Keadaan tiruan ──────────────────────────── */

const sekarang = () => Date.now();

const keadaan = {
  // `sesi` BUKAN properti biasa — lihat blok "Sesi tiruan" di bawah.
  gagalMasuk: {}, // { nama_pengguna: jumlah }
  terkunciSampai: {}, // { nama_pengguna: milidetik }
  notifikasi: NOTIFIKASI_AWAL.map((n) => ({ ...n, waktu: new Date().toISOString() })),
  log: LOG_AWAL.map((l) => ({ ...l, waktu: new Date().toISOString() })),
  parameter: {},
  ruangan: [],
  /*
   * Salinan akun yang bisa diubah layar S08. AKUN_PERAGAAN sendiri dibiarkan
   * utuh sebagai nilai awal, supaya memuat ulang halaman mengembalikan keadaan.
   * `wajib_ganti_sandi` menirukan Acceptance Criteria C200 baris 289: akun baru
   * masuk dengan kata sandi sementara lalu wajib menggantinya.
   */
  pengguna: AKUN_PERAGAAN.map((a) => ({ ...a, aktif: true, wajib_ganti_sandi: false })),
};

/* ─────────────────────────── Sesi tiruan ─────────────────────────── */

/*
 * MENGAPA SESI DISIMPAN, PADAHAL FRONTEND DILARANG MENYIMPAN SESI.
 *
 * Pada mode sungguhan, sesi hidup di cookie HttpOnly yang dipasang backend;
 * frontend tidak pernah memegangnya, dan itu tetap berlaku (K3-NF-12).
 * Di mode mock tidak ada server, jadi berkas inilah yang BERPERAN SEBAGAI
 * server — dan penyimpanan sesi adalah tugas server, bukan tugas halaman.
 *
 * Tanpa ini mode mock tidak bisa dipakai sama sekali: `keadaan` ikut dimuat
 * ulang setiap kali halaman berpindah, sehingga sesi hilang, `guard.js`
 * membaca 401, dan pengguna dipantulkan kembali ke login terus-menerus.
 *
 * Batasnya dijaga ketat:
 *   - hanya `sessionStorage`, bukan `localStorage` — ikut tertutup saat tab
 *     ditutup, seperti sesi sungguhan;
 *   - hanya berkas ini. Diperiksa mesin oleh `uji/aturan.test.js`;
 *   - hanya keadaan sesi. Ruangan, parameter, dan log tetap kembali ke nilai
 *     awal setiap kali halaman dimuat ulang;
 *   - kata sandi tidak pernah ikut tersimpan.
 */
const KUNCI_SESI = 'mock:sesi';

/** Cadangan bila sessionStorage tidak tersedia, misalnya halaman dibuka dengan `file://`. */
let sesiDalamIngatan = null;

Object.defineProperty(keadaan, 'sesi', {
  get() {
    try {
      const tersimpan = sessionStorage.getItem(KUNCI_SESI);
      return tersimpan ? JSON.parse(tersimpan) : null;
    } catch {
      return sesiDalamIngatan;
    }
  },
  set(nilai) {
    sesiDalamIngatan = nilai;
    try {
      if (nilai === null) sessionStorage.removeItem(KUNCI_SESI);
      else sessionStorage.setItem(KUNCI_SESI, JSON.stringify(nilai));
    } catch {
      // Biarkan; cadangan di atas yang dipakai.
    }
  },
});

RUANGAN_AWAL.forEach((awal) => {
  const menyala = awal.jumlah_orang >= PARAMETER_AWAL.min_orang_nyala;
  keadaan.parameter[awal.id] = { ...PARAMETER_AWAL };
  keadaan.ruangan.push({
    id: awal.id,
    kode: awal.kode,
    jumlah_ac: awal.jumlah_ac,
    daya_nominal_kw: Number((1.2 + awal.jumlah_ac * 0.9).toFixed(2)),
    baseline_kwh_minggu: BASELINE_KWH_MINGGU_AWAL,
    aktif: true,
    // Perangkat per ruangan (Tabel 3.2c). Sengaja TANPA alamat IP, tuya_device_id,
    // maupun local_key: frontend tidak pernah perlu dan tidak boleh menampilkannya
    // (K3-NF-12, dan Tabel 2.29 melarang alamat IP tampil ke Pengelola BAU).
    perangkat: [
      { jenis: 'cctv', status_koneksi: awal.kamera_online ? 'online' : 'offline' },
      { jenis: 'switch', status_koneksi: 'online' },
      { jenis: 'ir', status_koneksi: awal.kode === KODE_AC_GAGAL ? 'offline' : 'online' },
      { jenis: 'energi', status_koneksi: 'online' },
    ],
    jumlah_orang: awal.kamera_online ? awal.jumlah_orang : 0,
    kamera_online: awal.kamera_online,
    lampu: menyala ? 'menyala' : 'mati',
    ac: Array.from({ length: awal.jumlah_ac }, () => (menyala ? 'menyala' : 'mati')),
    status_ac_terverifikasi: menyala ? awal.kode !== KODE_AC_GAGAL : true,
    daya_w: 0,
    kwh_hari_ini: Number((2 + awal.id * 0.7).toFixed(2)),
    status_kendali: awal.kamera_online ? 'otomatis' : 'gangguan',
    tahan_sampai: null,
    menit_kosong: 0,
    diperbarui: new Date().toISOString(),
    // Field berawalan garis bawah hanya dipakai di dalam mock, tidak dikirim.
    _detikKosong: 0,
    _menungguAcSampai: menyala && awal.kode === KODE_AC_GAGAL ? sekarang() + KONFIRMASI_AC_MS : null,
    _percobaanAc: 0,
  });
});

/** Pendengar yang ingin diberi tahu tiap kali status berubah (dipakai sse.js). */
const pendengarPerubahan = new Set();

/**
 * Mendaftar untuk menerima status ruangan tiruan, menggantikan EventSource.
 * EventSource wajib punya server, jadi di mode mock aliran SSE dibuat dari
 * pewaktu di sini. Bentuk datanya sama persis dengan event SSE sungguhan,
 * supaya sse.js tidak perlu tahu sedang memakai yang mana.
 *
 * @param {(peristiwa: {jenis: string, data: unknown}) => void} fungsi
 * @returns {() => void} pemanggilan untuk berhenti mendengarkan
 */
export function langgananMock(fungsi) {
  pendengarPerubahan.add(fungsi);
  return () => pendengarPerubahan.delete(fungsi);
}

function siarkan(jenis, data) {
  for (const fungsi of pendengarPerubahan) fungsi({ jenis, data });
}

/* ──────────────────────── Jalannya simulasi ──────────────────────── */

/**
 * Membuang field internal sebelum data "dikirim" ke frontend, lalu menyertakan
 * ambang menit kosong ruangan itu.
 *
 * Ambang ikut dikirim karena kartu Beranda menulis "Kosong 2 dari 5 menit";
 * tanpa ini frontend harus memanggil API-10 enam kali hanya untuk satu angka.
 * Permintaan ini dicatat di docs/kontrak-api-frontend.md.
 */
function bersihkan(ruangan) {
  const salinan = { ...ruangan };
  for (const kunci of Object.keys(salinan)) {
    if (kunci.startsWith('_')) delete salinan[kunci];
  }
  salinan.menit_kosong_mati = keadaan.parameter[ruangan.id]?.menit_kosong_mati ?? null;
  return salinan;
}

function hitungDaya(ruangan) {
  let daya = ruangan.lampu === 'menyala' ? DAYA_LAMPU_W : 0;
  for (const unit of ruangan.ac) {
    // AC yang belum terkonfirmasi belum menaikkan daya — justru itu sebabnya
    // konfirmasi lewat daya bisa dipakai.
    if (unit === 'menyala' && ruangan.status_ac_terverifikasi) daya += DAYA_AC_W;
  }
  return daya;
}

function nyalakan(ruangan, terverifikasi) {
  ruangan.lampu = 'menyala';
  ruangan.ac = ruangan.ac.map(() => 'menyala');
  ruangan.status_ac_terverifikasi = terverifikasi;
  ruangan._menungguAcSampai = terverifikasi ? null : sekarang() + KONFIRMASI_AC_MS;
}

function matikan(ruangan) {
  ruangan.lampu = 'mati';
  ruangan.ac = ruangan.ac.map(() => 'mati');
  ruangan.status_ac_terverifikasi = true;
  ruangan._menungguAcSampai = null;
  ruangan._percobaanAc = 0;
}

function catat(jenis, aktor, kodeRuangan, keterangan) {
  keadaan.log.unshift({
    id: keadaan.log.length + 1,
    jenis,
    aktor,
    kode_ruangan: kodeRuangan,
    keterangan,
    waktu: new Date().toISOString(),
  });
}

function tambahGangguan(jenis, kodeRuangan, pesan, tindakan) {
  const sudahAda = keadaan.notifikasi.some(
    (n) => n.aktif && n.jenis === jenis && n.kode_ruangan === kodeRuangan,
  );
  if (sudahAda) return;
  keadaan.notifikasi.unshift({
    id: keadaan.notifikasi.length + 1,
    jenis,
    kode_ruangan: kodeRuangan,
    pesan,
    tindakan,
    aktif: true,
    waktu: new Date().toISOString(),
  });
  siarkan('gangguan', keadaan.notifikasi.filter((n) => n.aktif));
}

/** Satu denyut simulasi, dijalankan tiap 2 detik (mengikuti K-03). */
function denyut() {
  const waktu = sekarang();

  for (const ruangan of keadaan.ruangan) {
    const parameter = keadaan.parameter[ruangan.id];
    const dalamTahan = ruangan.tahan_sampai && new Date(ruangan.tahan_sampai).getTime() > waktu;

    // Mode tahan yang habis mengembalikan ruangan ke otomatis (K3-F-07).
    if (ruangan.tahan_sampai && !dalamTahan) {
      ruangan.tahan_sampai = null;
      ruangan.status_kendali = ruangan.kamera_online ? 'otomatis' : 'gangguan';
      catat('perintah', 'sistem', ruangan.kode, 'Mode tahan habis, kembali ke otomatis');
    }

    if (ruangan.kamera_online) {
      // Jumlah orang bergerak naik-turun sedikit demi sedikit.
      const langkah = Math.floor(Math.random() * 5) - 2; // −2 … +2
      ruangan.jumlah_orang = Math.max(
        0,
        Math.min(ORANG_MAKS_PERAGAAN, ruangan.jumlah_orang + langkah),
      );
    }

    // Penghitung kosong (K3-C-07).
    if (ruangan.jumlah_orang === 0) {
      ruangan._detikKosong += 2;
      ruangan.menit_kosong = Math.floor(ruangan._detikKosong / DETIK_PER_MENIT_MOCK);
    } else {
      ruangan._detikKosong = 0;
      ruangan.menit_kosong = 0;
    }

    // Aturan otomatis hanya berlaku bila ruangan tidak sedang ditahan.
    if (!dalamTahan && ruangan.kamera_online) {
      const perluNyala = ruangan.jumlah_orang >= parameter.min_orang_nyala;
      const perluMati = ruangan.menit_kosong >= parameter.menit_kosong_mati;

      if (perluNyala && ruangan.lampu === 'mati') {
        nyalakan(ruangan, ruangan.kode !== KODE_AC_GAGAL);
        catat('perintah', 'sistem', ruangan.kode, `ON otomatis: ${ruangan.jumlah_orang} orang`);
      } else if (perluMati && ruangan.lampu === 'menyala') {
        matikan(ruangan);
        ruangan._detikKosong = 0;
        ruangan.menit_kosong = 0;
        catat('perintah', 'sistem', ruangan.kode, `OFF otomatis: kosong ${parameter.menit_kosong_mati} menit`);
      }
    }

    // Konfirmasi AC lewat kenaikan daya (K3-C-11).
    if (ruangan._menungguAcSampai && waktu >= ruangan._menungguAcSampai) {
      if (ruangan.kode === KODE_AC_GAGAL) {
        ruangan._percobaanAc += 1;
        if (ruangan._percobaanAc >= MAKS_COBA_PERINTAH_AC) {
          ruangan._menungguAcSampai = null;
          ruangan.status_kendali = 'gangguan';
          tambahGangguan(
            'ac_tidak_merespons',
            ruangan.kode,
            `AC ${ruangan.kode} tidak merespons, sudah dicoba ${MAKS_COBA_PERINTAH_AC} kali.`,
            'Periksa pemancar IR dan daya AC, lalu hubungi Operator.',
          );
          catat('perintah', 'sistem', ruangan.kode, `AC gagal dikonfirmasi setelah ${MAKS_COBA_PERINTAH_AC} percobaan`);
        } else {
          // Mencoba lagi: tetap berstatus menunggu.
          ruangan._menungguAcSampai = waktu + KONFIRMASI_AC_MS;
        }
      } else {
        ruangan.status_ac_terverifikasi = true;
        ruangan._menungguAcSampai = null;
      }
    }

    ruangan.daya_w = hitungDaya(ruangan);
    ruangan.kwh_hari_ini = Number((ruangan.kwh_hari_ini + (ruangan.daya_w * 2) / 3600 / 1000).toFixed(3));
    ruangan.diperbarui = new Date().toISOString();
  }

  siarkan('status', keadaan.ruangan.map(bersihkan));
}

let pewaktuDenyut = null;

/** Menjalankan simulasi. Dipanggil otomatis saat permintaan mock pertama tiba. */
function pastikanBerjalan() {
  if (pewaktuDenyut !== null || typeof setInterval === 'undefined') return;
  denyut();
  pewaktuDenyut = setInterval(denyut, 2000);
}

/* ──────────────────────────── Penolong jawaban ──────────────────────────── */

const jeda = (ms) => new Promise((selesai) => setTimeout(selesai, ms));

/** Membungkus galat dengan bentuk yang sama seperti kontrak backend §3.5. */
function galat(status, kode, pesan, tindakan = '', tambahan = {}) {
  return { __galat: { status, galat: kode, pesan, tindakan, data: tambahan } };
}

function cariRuangan(id) {
  return keadaan.ruangan.find((r) => String(r.id) === String(id));
}

/** Memastikan sesi masih hidup; mengembalikan galat bila sudah habis. */
function periksaSesi() {
  if (!keadaan.sesi) {
    return galat(401, 'sesi_berakhir', 'Sesi berakhir, silakan masuk lagi.');
  }
  if (sekarang() - keadaan.sesi.aktifTerakhir > BATAS_DIAM_MS) {
    keadaan.sesi = null;
    return galat(401, 'sesi_berakhir', 'Sesi berakhir, silakan masuk lagi.');
  }
  // Ditulis ulang utuh, bukan diubah di tempat: `keadaan.sesi` adalah getter yang
  // mengembalikan hasil parse baru setiap kali, sehingga perubahan di tempat hilang.
  keadaan.sesi = { ...keadaan.sesi, aktifTerakhir: sekarang() };
  return null;
}

/**
 * Menolak akses bagi Pengelola BAU, meniru pemeriksaan backend (Tabel 2.29).
 *
 * Dibedakan menjadi dua kalimat, karena dua keadaannya memang berbeda:
 *   - `'tulis'` (bawaan) — nilainya boleh dibaca, hanya tidak boleh diubah.
 *     Ini yang berlaku untuk parameter otomatisasi serta ruangan dan perangkat.
 *   - `'baca'` — datanya tidak boleh dilihat sama sekali. Hanya satu baris
 *     Tabel 2.29 yang seperti ini, yaitu "Akun pengguna" (C,R,U,D Operator).
 *
 * Memakai kalimat "Perubahan ini…" untuk penolakan membaca akan menyesatkan:
 * pengguna akan mengira datanya ada di depan mata dan hanya terkunci.
 */
function wajibOperator(jenis = 'tulis') {
  if (keadaan.sesi?.peran === 'operator') return null;

  if (jenis === 'baca') {
    return galat(
      403,
      'akses_ditolak',
      'Akses ditolak. Data akun pengguna hanya dapat dilihat oleh Operator.',
      'Gunakan halaman Profil untuk melihat dan mengubah akun Anda sendiri.',
    );
  }

  return galat(
    403,
    'akses_ditolak',
    'Akses ditolak. Perubahan ini hanya dapat dilakukan Operator.',
    'Hubungi Operator bila nilai perlu diubah.',
  );
}

/* ──────────────────────────── Peta endpoint ──────────────────────────── */

/**
 * Menjawab satu permintaan tiruan.
 * Dipanggil oleh api.js, bukan oleh halaman.
 *
 * @param {{jalur: string, metode: string, badan: unknown, kueri: object|null}} permintaan
 * @returns {Promise<any>} data, atau objek { __galat } bila gagal
 */
export async function jawabMock({ jalur, metode, badan, kueri }) {
  pastikanBerjalan();
  await jeda(JEDA_JAWABAN_MS);

  /* API-01 — masuk */
  if (jalur === '/auth/masuk' && metode === 'POST') {
    const nama = badan?.nama_pengguna ?? '';
    const kunciSampai = keadaan.terkunciSampai[nama];

    if (kunciSampai && kunciSampai > sekarang()) {
      // Memakai format.js agar pemisah jam sama di seluruh aplikasi ("14:05").
      const jam = formatWaktu(kunciSampai);
      return galat(
        423,
        'akun_terkunci',
        `Akun terkunci setelah ${MAKS_GAGAL_MASUK} kali gagal masuk.`,
        `Coba lagi setelah pukul ${jam} WIB, atau hubungi Operator.`,
        { terkunci_sampai: new Date(kunciSampai).toISOString() },
      );
    }

    const akun = keadaan.pengguna.find(
      (a) => a.nama_pengguna === nama && a.kata_sandi === badan?.kata_sandi,
    );

    // Akun nonaktif tidak dapat masuk (C200 Tabel 2.x, Acceptance Criteria
    // "Kelola akun"). Kode galat `akun_nonaktif` BELUM ada di daftar C300 §3.5;
    // lihat docs/frontend-permintaan-ke-backend.md.
    if (akun && !akun.aktif) {
      return galat(
        403,
        'akun_nonaktif',
        'Akun ini sudah dinonaktifkan.',
        'Hubungi Operator untuk mengaktifkan kembali.',
      );
    }

    if (!akun) {
      keadaan.gagalMasuk[nama] = (keadaan.gagalMasuk[nama] ?? 0) + 1;
      const sisa = MAKS_GAGAL_MASUK - keadaan.gagalMasuk[nama];

      if (sisa <= 0) {
        keadaan.terkunciSampai[nama] = sekarang() + KUNCI_MENIT * 60 * 1000;
        keadaan.gagalMasuk[nama] = 0;
        return galat(
          423,
          'akun_terkunci',
          `Akun terkunci ${KUNCI_MENIT} menit setelah ${MAKS_GAGAL_MASUK} kali gagal masuk.`,
          'Hubungi Operator bila perlu dibuka lebih cepat.',
        );
      }

      return galat(
        401,
        'kredensial_salah',
        'Nama pengguna atau kata sandi salah.',
        `Sisa percobaan sebelum akun terkunci: ${sisa}.`,
        { sisa_percobaan: sisa },
      );
    }

    keadaan.gagalMasuk[nama] = 0;
    keadaan.sesi = {
      nama_pengguna: akun.nama_pengguna,
      nama: akun.nama,
      peran: akun.peran,
      aktifTerakhir: sekarang(),
    };
    catat('aktivitas', akun.nama_pengguna, null, 'Masuk ke sistem');
    return { nama: akun.nama, peran: akun.peran, nama_pengguna: akun.nama_pengguna };
  }

  /* API-02 — keluar */
  if (jalur === '/auth/keluar' && metode === 'POST') {
    if (keadaan.sesi) catat('aktivitas', keadaan.sesi.nama_pengguna, null, 'Keluar dari sistem');
    keadaan.sesi = null;
    return { pesan: 'Berhasil keluar.' };
  }

  /* API-15 — kesehatan (tidak memerlukan sesi) */
  if (jalur === '/kesehatan') {
    return { status: 'sehat', waktu: new Date().toISOString() };
  }

  /*
   * Pemeriksaan sesi untuk semua endpoint lain.
   * Catatan: endpoint /auth/sesi di bawah BELUM ada di Tabel 3.5 C300 R2;
   * ini permintaan frontend ke Andika (lihat docs/frontend-permintaan-ke-backend.md).
   */
  const galatSesi = periksaSesi();
  if (galatSesi) return galatSesi;

  if (jalur === '/auth/sesi') {
    const akun = keadaan.pengguna.find((a) => a.nama_pengguna === keadaan.sesi.nama_pengguna);
    return {
      nama: keadaan.sesi.nama,
      peran: keadaan.sesi.peran,
      nama_pengguna: keadaan.sesi.nama_pengguna,
      wajib_ganti_sandi: akun?.wajib_ganti_sandi ?? false,
    };
  }

  /*
   * Ganti kata sandi sendiri — DIUSULKAN, belum ada di Tabel 3.5 C300 R2.
   * Tabel 2.29 memberi kedua peran hak "U (kata sandi sendiri)", tetapi satu-satunya
   * endpoint akun (API-12) hanya untuk Operator. Lihat P-06 pada
   * docs/frontend-permintaan-ke-backend.md.
   */
  if (jalur === '/auth/kata-sandi' && metode === 'PUT') {
    const akun = keadaan.pengguna.find((a) => a.nama_pengguna === keadaan.sesi.nama_pengguna);
    if (akun.kata_sandi !== badan?.sandi_lama) {
      return galat(401, 'kredensial_salah', 'Kata sandi lama salah.', 'Periksa lagi kata sandi Anda saat ini.');
    }
    if ((badan?.sandi_baru ?? '').length < 8) {
      return galat(422, 'nilai_di_luar_batas', 'Kata sandi baru terlalu pendek.', 'Gunakan minimal 8 karakter.');
    }
    akun.kata_sandi = badan.sandi_baru;
    akun.wajib_ganti_sandi = false;
    // Isi log sengaja tidak memuat kata sandi apa pun (C300 Tabel 3.2k: "tanpa kata sandi").
    catat('aktivitas', akun.nama_pengguna, null, 'Ganti kata sandi sendiri');
    return { pesan: 'Kata sandi berhasil diganti.' };
  }

  /* API-03 — status semua ruangan */
  if (jalur === '/ruangan' && metode === 'GET') {
    return keadaan.ruangan.map(bersihkan);
  }

  /* API-04 — detail satu ruangan */
  const cocokDetail = jalur.match(/^\/ruangan\/([^/]+)$/);
  if (cocokDetail && metode === 'GET') {
    const ruangan = cariRuangan(cocokDetail[1]);
    if (!ruangan) return galat(404, 'ruangan_tidak_ada', 'Ruangan tidak ditemukan.');
    return {
      ...bersihkan(ruangan),
      parameter: keadaan.parameter[ruangan.id],
      riwayat_24_jam: buatRiwayat24Jam(
        keadaan.ruangan.indexOf(ruangan),
        keadaan.parameter[ruangan.id]?.min_orang_nyala,
      ),
    };
  }

  /* API-05 — perintah manual */
  const cocokPerintah = jalur.match(/^\/ruangan\/([^/]+)\/perintah$/);
  if (cocokPerintah && metode === 'POST') {
    const ruangan = cariRuangan(cocokPerintah[1]);
    if (!ruangan) return galat(404, 'ruangan_tidak_ada', 'Ruangan tidak ditemukan.');
    if (!ruangan.kamera_online && ruangan.kode === 'A-205') {
      return galat(
        409,
        'perangkat_offline',
        `Perangkat di ${ruangan.kode} sedang tidak terhubung.`,
        'Periksa sambungan perangkat, lalu coba lagi.',
      );
    }

    const { perangkat, aksi, durasi_tahan_menit: durasi } = badan ?? {};
    const hidup = aksi === 'ON';

    if (perangkat === 'lampu') {
      ruangan.lampu = hidup ? 'menyala' : 'mati';
    } else if (hidup) {
      ruangan.ac = ruangan.ac.map(() => 'menyala');
      // Belum boleh disebut berhasil: tunggu konfirmasi daya (K3-C-11).
      ruangan.status_ac_terverifikasi = false;
      ruangan._menungguAcSampai = sekarang() + KONFIRMASI_AC_MS;
      ruangan._percobaanAc = 0;
    } else {
      ruangan.ac = ruangan.ac.map(() => 'mati');
      ruangan.status_ac_terverifikasi = true;
      ruangan._menungguAcSampai = null;
    }

    ruangan.status_kendali = 'manual';
    ruangan.tahan_sampai = new Date(sekarang() + (durasi ?? 60) * 60 * 1000).toISOString();
    ruangan.daya_w = hitungDaya(ruangan);
    ruangan.diperbarui = new Date().toISOString();

    catat(
      'perintah',
      keadaan.sesi.nama_pengguna,
      ruangan.kode,
      `${aksi} manual ${perangkat}, tahan ${durasi ?? 60} menit`,
    );
    siarkan('status', keadaan.ruangan.map(bersihkan));

    return {
      ruangan: ruangan.kode,
      ac: ruangan.ac[0] ?? 'mati',
      lampu: ruangan.lampu,
      status_kendali: ruangan.status_kendali,
      tahan_sampai: ruangan.tahan_sampai,
      pesan: `${perangkat === 'ac' ? 'AC' : 'Lampu'} ${ruangan.kode} ${hidup ? 'dinyalakan' : 'dimatikan'}, mode manual ${durasi ?? 60} menit`,
    };
  }

  /* API-06 — hapus mode tahan */
  const cocokTahan = jalur.match(/^\/ruangan\/([^/]+)\/tahan$/);
  if (cocokTahan && metode === 'DELETE') {
    const ruangan = cariRuangan(cocokTahan[1]);
    if (!ruangan) return galat(404, 'ruangan_tidak_ada', 'Ruangan tidak ditemukan.');
    ruangan.tahan_sampai = null;
    ruangan.status_kendali = ruangan.kamera_online ? 'otomatis' : 'gangguan';
    catat('perintah', keadaan.sesi.nama_pengguna, ruangan.kode, 'Kembali ke mode otomatis');
    siarkan('status', keadaan.ruangan.map(bersihkan));
    return { ruangan: ruangan.kode, status_kendali: ruangan.status_kendali, pesan: `${ruangan.kode} kembali ke mode otomatis.` };
  }

  /* API-07 — laporan */
  if (jalur === '/laporan') {
    const baris = buatLaporan(30).filter((b) => {
      if (kueri?.ruangan && b.kode_ruangan !== kueri.ruangan) return false;
      if (kueri?.dari && b.tanggal < kueri.dari) return false;
      if (kueri?.sampai && b.tanggal > kueri.sampai) return false;
      return true;
    });
    const totalKwh = baris.reduce((jumlah, b) => jumlah + b.kwh, 0);
    return {
      tarif_rp_per_kwh: TARIF_RP_PER_KWH,
      baseline_kwh_minggu: BASELINE_KWH_MINGGU_AWAL,
      baris,
      ringkasan: {
        total_kwh: Number(totalKwh.toFixed(2)),
        total_rp: Number((totalKwh * TARIF_RP_PER_KWH).toFixed(0)),
        total_jam_nyala: Number(baris.reduce((j, b) => j + b.jam_nyala, 0).toFixed(1)),
      },
    };
  }

  /* API-08 — ekspor. Di mock hanya menghasilkan berkas teks kecil. */
  if (jalur === '/laporan/ekspor') {
    const isi = `Laporan tiruan (${kueri?.format ?? 'pdf'}) — hanya untuk pengembangan frontend.`;
    return typeof Blob === 'undefined' ? isi : new Blob([isi], { type: 'text/plain' });
  }

  /* API-09 — notifikasi */
  if (jalur === '/notifikasi') {
    return {
      aktif: keadaan.notifikasi.filter((n) => n.aktif),
      riwayat: keadaan.notifikasi,
    };
  }

  /* API-10 — parameter */
  const cocokParameter = jalur.match(/^\/parameter\/([^/]+)$/);
  if (cocokParameter) {
    const id = cocokParameter[1];
    if (!keadaan.parameter[id]) return galat(404, 'ruangan_tidak_ada', 'Ruangan tidak ditemukan.');

    if (metode === 'GET') return keadaan.parameter[id];

    const ditolak = wajibOperator();
    if (ditolak) return ditolak;

    const baru = badan ?? {};
    if (baru.min_orang_nyala !== undefined && (baru.min_orang_nyala < 1 || baru.min_orang_nyala > 20)) {
      return galat(
        422,
        'nilai_di_luar_batas',
        'Minimal jumlah orang harus antara 1 dan 20.',
        'Perbaiki nilainya, lalu simpan lagi.',
      );
    }
    const lama = { ...keadaan.parameter[id] };
    keadaan.parameter[id] = { ...lama, ...baru };
    catat('aktivitas', keadaan.sesi.nama_pengguna, cariRuangan(id)?.kode ?? null, 'Ubah parameter otomatisasi');
    return { lama, baru: keadaan.parameter[id], pesan: 'Parameter tersimpan.' };
  }

  /* API-11 — tambah ruangan (K3-NF-22: ruangan baru tanpa mengubah kode) */
  if (jalur === '/ruangan' && metode === 'POST') {
    const ditolak = wajibOperator();
    if (ditolak) return ditolak;

    const kode = (badan?.kode ?? '').trim();
    if (!/^A-2\d{2}$/.test(kode)) {
      return galat(422, 'nilai_di_luar_batas', 'Kode ruangan harus berpola A-2xx.', 'Contoh: A-207.');
    }
    if (keadaan.ruangan.some((r) => r.kode === kode)) {
      return galat(409, 'kode_sudah_dipakai', `Kode ruangan ${kode} sudah terdaftar.`, 'Gunakan kode lain.');
    }

    const id = Math.max(0, ...keadaan.ruangan.map((r) => r.id)) + 1;
    const jumlahAc = Number(badan?.jumlah_ac ?? 0);
    keadaan.ruangan.push({
      id,
      kode,
      jumlah_ac: jumlahAc,
      daya_nominal_kw: Number(badan?.daya_nominal_kw ?? 1.2),
      baseline_kwh_minggu: Number(badan?.baseline_kwh_minggu ?? BASELINE_KWH_MINGGU_AWAL),
      aktif: true,
      perangkat: [
        { jenis: 'cctv', status_koneksi: 'offline' },
        { jenis: 'switch', status_koneksi: 'offline' },
      ],
      jumlah_orang: 0,
      kamera_online: false,
      lampu: 'mati',
      ac: Array.from({ length: jumlahAc }, () => 'mati'),
      status_ac_terverifikasi: true,
      daya_w: 0,
      kwh_hari_ini: 0,
      // Ruangan baru belum punya kamera yang mengirim data, jadi jujur saja: gangguan.
      status_kendali: 'gangguan',
      tahan_sampai: null,
      menit_kosong: 0,
      diperbarui: new Date().toISOString(),
      _detikKosong: 0,
      _menungguAcSampai: null,
      _percobaanAc: 0,
    });
    keadaan.parameter[id] = { ...PARAMETER_AWAL };
    catat('aktivitas', keadaan.sesi.nama_pengguna, kode, `Tambah ruangan ${kode}`);
    return { id, kode, pesan: `Ruangan ${kode} ditambahkan.` };
  }

  /* API-11 — ubah atau hapus ruangan */
  const cocokUbahRuangan = jalur.match(/^\/ruangan\/([^/]+)$/);
  if (cocokUbahRuangan && (metode === 'PUT' || metode === 'DELETE')) {
    const ditolak = wajibOperator();
    if (ditolak) return ditolak;

    const ruangan = cariRuangan(cocokUbahRuangan[1]);
    if (!ruangan) return galat(404, 'ruangan_tidak_ada', 'Ruangan tidak ditemukan.');

    if (metode === 'DELETE') {
      // perangkat.id_ruangan memakai ON DELETE RESTRICT (Tabel 3.2c), jadi ruangan
      // yang masih punya perangkat memang tidak bisa dihapus.
      if (ruangan.perangkat.length > 0) {
        return galat(
          409,
          'ruangan_masih_dipakai',
          `Ruangan ${ruangan.kode} masih memiliki ${ruangan.perangkat.length} perangkat terdaftar.`,
          'Lepas perangkatnya lebih dulu, atau nonaktifkan ruangan ini.',
        );
      }
      keadaan.ruangan = keadaan.ruangan.filter((r) => r.id !== ruangan.id);
      delete keadaan.parameter[ruangan.id];
      catat('aktivitas', keadaan.sesi.nama_pengguna, ruangan.kode, `Hapus ruangan ${ruangan.kode}`);
      return { pesan: `Ruangan ${ruangan.kode} dihapus.` };
    }

    const lama = { jumlah_ac: ruangan.jumlah_ac, daya_nominal_kw: ruangan.daya_nominal_kw,
      baseline_kwh_minggu: ruangan.baseline_kwh_minggu, aktif: ruangan.aktif };
    const jumlahAc = Number(badan?.jumlah_ac ?? ruangan.jumlah_ac);
    if (jumlahAc < 0 || jumlahAc > 4) {
      return galat(422, 'nilai_di_luar_batas', 'Jumlah AC harus antara 0 dan 4.', 'Perbaiki nilainya, lalu simpan lagi.');
    }
    if (Number(badan?.baseline_kwh_minggu ?? 0) < 0) {
      return galat(422, 'nilai_di_luar_batas', 'Baseline kWh tidak boleh negatif.', 'Perbaiki nilainya, lalu simpan lagi.');
    }

    ruangan.jumlah_ac = jumlahAc;
    ruangan.ac = Array.from({ length: jumlahAc }, (_, i) => ruangan.ac[i] ?? 'mati');
    if (badan?.daya_nominal_kw !== undefined) ruangan.daya_nominal_kw = Number(badan.daya_nominal_kw);
    if (badan?.baseline_kwh_minggu !== undefined) ruangan.baseline_kwh_minggu = Number(badan.baseline_kwh_minggu);
    if (badan?.aktif !== undefined) ruangan.aktif = Boolean(badan.aktif);

    catat('aktivitas', keadaan.sesi.nama_pengguna, ruangan.kode, `Ubah data ruangan ${ruangan.kode}`);
    return { lama, baru: { jumlah_ac: ruangan.jumlah_ac, daya_nominal_kw: ruangan.daya_nominal_kw,
      baseline_kwh_minggu: ruangan.baseline_kwh_minggu, aktif: ruangan.aktif },
    pesan: `Data ruangan ${ruangan.kode} tersimpan.` };
  }

  /* API-12 — daftar pengguna */
  if (jalur === '/pengguna' && metode === 'GET') {
    const ditolak = wajibOperator('baca');
    if (ditolak) return ditolak;
    // Perhatikan: kata_sandi TIDAK pernah ikut dikirim (C300 Tabel 3.2a: hash
    // kata sandi "tidak pernah dikirim ke klien").
    return keadaan.pengguna.map((a) => ({
      nama_pengguna: a.nama_pengguna,
      nama: a.nama,
      peran: a.peran,
      aktif: a.aktif,
      wajib_ganti_sandi: a.wajib_ganti_sandi,
    }));
  }

  /* API-12 — tambah akun */
  if (jalur === '/pengguna' && metode === 'POST') {
    const ditolak = wajibOperator();
    if (ditolak) return ditolak;

    const namaPengguna = (badan?.nama_pengguna ?? '').trim();
    if (namaPengguna.length < 4 || namaPengguna.length > 30) {
      return galat(422, 'nilai_di_luar_batas', 'Nama pengguna harus 4 sampai 30 karakter.', 'Perbaiki nilainya, lalu simpan lagi.');
    }
    if (keadaan.pengguna.some((a) => a.nama_pengguna === namaPengguna)) {
      return galat(409, 'nama_pengguna_dipakai', `Nama pengguna ${namaPengguna} sudah terdaftar.`, 'Gunakan nama pengguna lain.');
    }
    if (!['operator', 'pengelola_bau'].includes(badan?.peran)) {
      return galat(422, 'nilai_di_luar_batas', 'Peran harus Operator atau Pengelola BAU.', 'Pilih salah satu peran yang tersedia.');
    }

    keadaan.pengguna.push({
      nama_pengguna: namaPengguna,
      nama: (badan?.nama ?? '').trim(),
      peran: badan.peran,
      // Kata sandi sementara dibuat backend dan wajib diganti saat masuk pertama.
      kata_sandi: `mock-sementara-${namaPengguna}`,
      aktif: true,
      wajib_ganti_sandi: true,
    });
    catat('aktivitas', keadaan.sesi.nama_pengguna, null, `Tambah akun ${namaPengguna}`);
    return {
      nama_pengguna: namaPengguna,
      // Hanya mock yang mengembalikan ini, supaya alur "wajib ganti" bisa dicoba
      // tanpa backend. Backend sungguhan menyampaikannya di luar aplikasi.
      kata_sandi_sementara: `mock-sementara-${namaPengguna}`,
      pesan: `Akun ${namaPengguna} dibuat. Kata sandi sementara wajib diganti saat masuk pertama.`,
    };
  }

  /* API-12 — ubah akun, termasuk menonaktifkan */
  const cocokUbahAkun = jalur.match(/^\/pengguna\/([^/]+)$/);
  if (cocokUbahAkun && metode === 'PUT') {
    const ditolak = wajibOperator();
    if (ditolak) return ditolak;

    const akun = keadaan.pengguna.find((a) => a.nama_pengguna === decodeURIComponent(cocokUbahAkun[1]));
    if (!akun) return galat(404, 'akun_tidak_ada', 'Akun tidak ditemukan.');

    // Operator tidak boleh menonaktifkan akunnya sendiri: itu akan mengunci
    // dirinya keluar dari satu-satunya layar yang bisa mengaktifkan kembali.
    if (akun.nama_pengguna === keadaan.sesi.nama_pengguna && badan?.aktif === false) {
      return galat(
        409,
        'tidak_boleh_nonaktifkan_diri',
        'Akun yang sedang dipakai tidak dapat dinonaktifkan.',
        'Minta Operator lain melakukannya.',
      );
    }

    const lama = { nama: akun.nama, peran: akun.peran, aktif: akun.aktif };
    if (badan?.nama !== undefined) akun.nama = String(badan.nama).trim();
    if (badan?.peran !== undefined) {
      if (!['operator', 'pengelola_bau'].includes(badan.peran)) {
        return galat(422, 'nilai_di_luar_batas', 'Peran harus Operator atau Pengelola BAU.', 'Pilih salah satu peran yang tersedia.');
      }
      akun.peran = badan.peran;
    }
    if (badan?.aktif !== undefined) akun.aktif = Boolean(badan.aktif);

    const tindakan = lama.aktif && !akun.aktif ? 'Nonaktifkan' : 'Ubah';
    catat('aktivitas', keadaan.sesi.nama_pengguna, null, `${tindakan} akun ${akun.nama_pengguna}`);
    return { lama, baru: { nama: akun.nama, peran: akun.peran, aktif: akun.aktif },
      pesan: `Akun ${akun.nama_pengguna} tersimpan.` };
  }

  /*
   * API-13 — log. Hanya dibaca: tidak ada cabang POST/PUT/DELETE di sini sama
   * sekali, karena K3-NF-16 melarang log diubah atau dihapus lewat aplikasi.
   */
  if (jalur === '/log') {
    const jenis = kueri?.jenis ?? 'aktivitas';
    const cocok = keadaan.log
      .filter((l) => l.jenis === jenis)
      .filter((l) => !kueri?.ruangan || l.kode_ruangan === kueri.ruangan)
      .sort((a, b) => String(b.waktu).localeCompare(String(a.waktu)));

    const perHalaman = 20;
    const totalHalaman = Math.max(1, Math.ceil(cocok.length / perHalaman));
    const halaman = Math.min(Math.max(1, Number(kueri?.halaman ?? 1)), totalHalaman);
    const mulai = (halaman - 1) * perHalaman;

    return {
      baris: cocok.slice(mulai, mulai + perHalaman),
      halaman,
      total_halaman: totalHalaman,
      total: cocok.length,
    };
  }

  return galat(404, 'endpoint_tidak_ada', `Endpoint tiruan ${metode} ${jalur} belum dibuat.`);
}
