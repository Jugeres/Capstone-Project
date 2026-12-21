/**
 * Satu-satunya pintu keluar frontend ke backend.
 *
 * Semua halaman memanggil fungsi di berkas ini, tidak pernah fetch() langsung.
 * Keuntungannya: batas waktu, penanganan galat, dan mode mock cukup ditulis
 * sekali. Nama dan bentuk endpoint mengikuti Tabel 3.5 C300 R2 (API-01..API-15).
 *
 * Kontrak galat dari backend (C300 R2 §3.5) dipakai apa adanya:
 *   { "galat": "...", "pesan": "...", "tindakan": "..." }
 * Pesan untuk pengguna diambil dari field `pesan` dan `tindakan` milik backend,
 * tidak dikarang ulang di sini, supaya kalimatnya satu versi saja (K3-UI-03).
 */

import {
  BASE_URL,
  TIMEOUT_MS,
  MODE_MOCK,
  HALAMAN_MASUK,
} from './config.js';
import { jawabMock } from './mock.js';

/** Galat yang sudah dikenali, lengkap dengan kalimat siap tampil. */
export class GalatApi extends Error {
  /**
   * @param {object} rincian
   * @param {number} rincian.status kode HTTP, 0 bila jaringan gagal
   * @param {string} rincian.galat kode galat ringkas dari backend
   * @param {string} rincian.pesan kalimat untuk pengguna
   * @param {string} [rincian.tindakan] saran langkah berikutnya
   * @param {unknown} [rincian.data] badan respons mentah, bila perlu
   */
  constructor({ status, galat, pesan, tindakan = '', data = null }) {
    super(pesan);
    this.name = 'GalatApi';
    this.status = status;
    this.galat = galat;
    this.pesan = pesan;
    this.tindakan = tindakan;
    this.data = data;
  }

  /** Kalimat lengkap: penyebab dan tindakan, sesuai K3-UI-03. */
  get pesanLengkap() {
    return this.tindakan ? `${this.pesan} ${this.tindakan}` : this.pesan;
  }
}

/**
 * Kalimat cadangan untuk keadaan yang tidak punya badan respons JSON,
 * misalnya jaringan putus atau server mati. Hanya dipakai bila backend
 * benar-benar tidak sempat menjawab.
 */
const PESAN_CADANGAN = {
  jaringan: {
    pesan: 'Server tidak dapat dihubungi.',
    tindakan: 'Periksa sambungan jaringan, lalu coba lagi.',
  },
  batasWaktu: {
    pesan: 'Permintaan terlalu lama tidak dijawab.',
    tindakan: 'Coba lagi beberapa saat.',
  },
  server: {
    pesan: 'Terjadi gangguan pada server.',
    tindakan: 'Coba lagi, dan hubungi Operator bila terus berulang.',
  },
};

/** Mengalihkan ke halaman masuk sambil mengingat halaman tujuan. */
function alihkanKeMasuk() {
  if (typeof location === 'undefined') return;
  const sekarang = location.pathname.split('/').pop() || '';
  // Tujuan dititipkan lewat URL, bukan localStorage/sessionStorage, supaya
  // frontend benar-benar tidak menyimpan apa pun milik sesi.
  const tujuan = sekarang && sekarang !== HALAMAN_MASUK
    ? `?lanjut=${encodeURIComponent(sekarang)}${location.search ? '&' + location.search.slice(1) : ''}`
    : location.search;
  location.replace(`${HALAMAN_MASUK}${tujuan}`);
}

/**
 * Permintaan dasar. Dipakai oleh seluruh fungsi endpoint di bawah.
 *
 * @param {string} jalur jalur setelah /api/v1, diawali garis miring
 * @param {object} [opsi]
 * @param {string} [opsi.metode] GET, POST, PUT, atau DELETE
 * @param {unknown} [opsi.badan] objek yang dikirim sebagai JSON
 * @param {Record<string,string|number>} [opsi.kueri] parameter kueri
 * @param {boolean} [opsi.alihkanSaat401] bawaan true; dimatikan di halaman masuk
 * @returns {Promise<any>}
 */
export async function permintaan(jalur, opsi = {}) {
  const {
    metode = 'GET',
    badan = null,
    kueri = null,
    alihkanSaat401 = true,
  } = opsi;

  // Mode mock: fetch tidak dipanggil sama sekali, karena Live Server tidak
  // menyediakan /api/v1. Seluruh jawaban datang dari mock.js.
  //
  // mock.js sengaja tidak mengenal kelas GalatApi dan mengembalikan amplop
  // { __galat } saja. Tanpa itu, api.js dan mock.js akan saling mengimpor
  // (impor melingkar) dan kelas GalatApi bisa belum siap saat dipakai.
  if (MODE_MOCK) {
    const hasil = await jawabMock({ jalur, metode, badan, kueri });
    if (hasil && typeof hasil === 'object' && hasil.__galat) {
      const rincian = hasil.__galat;
      if (rincian.status === 401 && alihkanSaat401) alihkanKeMasuk();
      throw new GalatApi(rincian);
    }
    return hasil;
  }

  let alamat = `${BASE_URL}${jalur}`;
  if (kueri) {
    const parameter = new URLSearchParams();
    for (const [kunci, nilai] of Object.entries(kueri)) {
      if (nilai !== null && nilai !== undefined && nilai !== '') {
        parameter.set(kunci, String(nilai));
      }
    }
    const teks = parameter.toString();
    if (teks) alamat += `?${teks}`;
  }

  const pembatal = new AbortController();
  const pewaktu = setTimeout(() => pembatal.abort(), TIMEOUT_MS);

  let respons;
  try {
    respons = await fetch(alamat, {
      method: metode,
      // Sesi memakai cookie HttpOnly yang dibuat backend; frontend tidak
      // menyimpan token apa pun (C300 R2 §3.5).
      credentials: 'same-origin',
      headers: badan ? { 'Content-Type': 'application/json' } : {},
      body: badan ? JSON.stringify(badan) : undefined,
      signal: pembatal.signal,
    });
  } catch (galat) {
    clearTimeout(pewaktu);
    const jenis = galat.name === 'AbortError' ? 'batasWaktu' : 'jaringan';
    throw new GalatApi({ status: 0, galat: jenis, ...PESAN_CADANGAN[jenis] });
  }
  clearTimeout(pewaktu);

  // Unduhan berkas (API-08) dikembalikan apa adanya sebagai Blob.
  const jenisIsi = respons.headers.get('Content-Type') || '';
  const berupaJson = jenisIsi.includes('application/json');

  if (respons.ok) {
    if (respons.status === 204) return null;
    return berupaJson ? respons.json() : respons.blob();
  }

  const data = berupaJson ? await respons.json().catch(() => null) : null;

  if (respons.status === 401) {
    // Sesi habis atau belum masuk. Halaman masuk sendiri tidak ikut dialihkan.
    if (alihkanSaat401) alihkanKeMasuk();
    throw new GalatApi({
      status: 401,
      galat: data?.galat ?? 'sesi_berakhir',
      pesan: data?.pesan ?? 'Sesi berakhir, silakan masuk lagi.',
      tindakan: data?.tindakan ?? '',
      data,
    });
  }

  if (data?.pesan) {
    // Backend sudah menyediakan kalimat Bahasa Indonesia; pakai itu.
    throw new GalatApi({
      status: respons.status,
      galat: data.galat ?? 'galat_tidak_dikenal',
      pesan: data.pesan,
      tindakan: data.tindakan ?? '',
      data,
    });
  }

  throw new GalatApi({
    status: respons.status,
    galat: 'galat_server',
    ...PESAN_CADANGAN.server,
    data,
  });
}

/* ───────────────────────── Endpoint API-01 … API-15 ───────────────────────── */

/** API-01 — masuk. Tidak mengalihkan saat 401 karena ini halaman masuk itu sendiri. */
export function masuk(namaPengguna, kataSandi) {
  return permintaan('/auth/masuk', {
    metode: 'POST',
    badan: { nama_pengguna: namaPengguna, kata_sandi: kataSandi },
    alihkanSaat401: false,
  });
}

/**
 * Memeriksa sesi yang sedang berjalan: siapa dan apa perannya.
 *
 * CATATAN: endpoint ini BELUM ada di Tabel 3.5 C300 R2 — diajukan sebagai P-01
 * di docs/frontend-permintaan-ke-backend.md. Untuk sementara hanya dijawab mock.
 * Dibutuhkan karena dashboard ini multi-halaman: hasil API-01 hilang setiap kali
 * pengguna berpindah halaman.
 */
export function sesi() {
  return permintaan('/auth/sesi');
}

/** API-02 — keluar. */
export function keluar() {
  return permintaan('/auth/keluar', { metode: 'POST' });
}

/** API-03 — status semua ruangan (K3-F-06). */
export function daftarRuangan() {
  return permintaan('/ruangan');
}

/** API-04 — detail satu ruangan beserta riwayat 24 jam. */
export function detailRuangan(idRuangan) {
  return permintaan(`/ruangan/${encodeURIComponent(idRuangan)}`);
}

/**
 * API-05 — perintah ON/OFF beserta durasi tahan (K3-F-07, K3-UI-05).
 * @param {number|string} idRuangan
 * @param {'ac'|'lampu'} perangkat
 * @param {'ON'|'OFF'} aksi
 * @param {number} durasiTahanMenit salah satu dari 30, 60, 120
 */
export function kirimPerintah(idRuangan, perangkat, aksi, durasiTahanMenit) {
  return permintaan(`/ruangan/${encodeURIComponent(idRuangan)}/perintah`, {
    metode: 'POST',
    badan: { perangkat, aksi, durasi_tahan_menit: durasiTahanMenit },
  });
}

/** API-06 — hapus mode tahan, kembali ke otomatis. */
export function hapusTahan(idRuangan) {
  return permintaan(`/ruangan/${encodeURIComponent(idRuangan)}/tahan`, {
    metode: 'DELETE',
  });
}

/** API-07 — laporan kWh, penghematan, dan jam nyala (K3-F-08). */
export function laporan({ ruangan = '', dari, sampai }) {
  return permintaan('/laporan', { kueri: { ruangan, dari, sampai } });
}

/**
 * API-08 — unduh laporan. Mengembalikan Blob, bukan JSON.
 * @param {'pdf'|'xlsx'} format
 */
export function eksporLaporan({ format, ruangan = '', dari, sampai }) {
  return permintaan('/laporan/ekspor', { kueri: { format, ruangan, dari, sampai } });
}

/** API-09 — daftar gangguan aktif dan riwayatnya (K3-F-10, K3-UI-06). */
export function notifikasi() {
  return permintaan('/notifikasi');
}

/** API-10 — baca parameter otomatisasi satu ruangan. */
export function bacaParameter(idRuangan) {
  return permintaan(`/parameter/${encodeURIComponent(idRuangan)}`);
}

/** API-10 — ubah parameter. Hanya Operator yang diizinkan backend. */
export function simpanParameter(idRuangan, nilai) {
  return permintaan(`/parameter/${encodeURIComponent(idRuangan)}`, {
    metode: 'PUT',
    badan: nilai,
  });
}

/** API-11 — kelola ruangan dan perangkat (Operator). */
export function simpanRuangan(data) {
  const baru = data.id === undefined || data.id === null;
  return permintaan(baru ? '/ruangan' : `/ruangan/${encodeURIComponent(data.id)}`, {
    metode: baru ? 'POST' : 'PUT',
    badan: data,
  });
}

/** API-11 — hapus ruangan. Backend menolak bila masih ada perangkat terdaftar. */
export function hapusRuangan(idRuangan) {
  return permintaan(`/ruangan/${encodeURIComponent(idRuangan)}`, { metode: 'DELETE' });
}

/** API-12 — kelola akun pengguna (Operator). */
export function daftarPengguna() {
  return permintaan('/pengguna');
}

/**
 * API-12 — tambah atau ubah akun.
 *
 * Tidak ada fungsi hapus akun. C300 R2 Tabel 3.5 memang hanya menyediakan
 * GET/POST/PUT untuk API-12, dan K3-F-01 berbunyi "membuat, mengubah, dan
 * menonaktifkan". Jadi kolom D pada Tabel 2.29 dipenuhi dengan `aktif: false`,
 * bukan dengan penghapusan baris — yang juga lebih aman untuk log (K3-NF-16).
 */
export function simpanPengguna(data) {
  const baru = !data.nama_pengguna_lama;
  return permintaan(
    baru ? '/pengguna' : `/pengguna/${encodeURIComponent(data.nama_pengguna_lama)}`,
    { metode: baru ? 'POST' : 'PUT', badan: data },
  );
}

/**
 * Ganti kata sandi sendiri.
 *
 * DIUSULKAN: jalur ini belum ada di Tabel 3.5 C300 R2. Lihat P-06 pada
 * docs/frontend-permintaan-ke-backend.md. Sengaja terpisah dari API-12 karena
 * API-12 hanya untuk Operator, sedangkan mengganti kata sandi sendiri adalah
 * hak kedua peran (Tabel 2.29).
 */
export function gantiSandi(sandiLama, sandiBaru) {
  return permintaan('/auth/kata-sandi', {
    metode: 'PUT',
    badan: { sandi_lama: sandiLama, sandi_baru: sandiBaru },
  });
}

/** API-13 — baca log perintah atau aktivitas. Tidak ada ubah/hapus (K3-NF-16). */
export function log({ jenis = 'aktivitas', ruangan = '', halaman = 1 } = {}) {
  return permintaan('/log', { kueri: { jenis, ruangan, halaman } });
}

/** API-15 — kesehatan layanan, dipakai indikator koneksi. */
export function kesehatan() {
  return permintaan('/kesehatan', { alihkanSaat401: false });
}
