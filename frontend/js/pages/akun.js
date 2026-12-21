/**
 * S08 — Akun Pengguna (K3-F-01, K3-NF-14).
 *
 * Satu-satunya halaman yang benar-benar tertutup untuk Pengelola BAU. C200
 * Tabel 2.29 memberi baris "Akun pengguna" nilai C,R,U,D hanya kepada Operator;
 * Pengelola BAU hanya boleh melihat akunnya sendiri, dan itu disediakan S10.
 *
 * Tidak ada tombol "Hapus".
 * C300 R2 Tabel 3.5 hanya menyediakan GET/POST/PUT untuk API-12, dan K3-F-01
 * berbunyi "membuat, mengubah, dan menonaktifkan". Jadi kolom D pada Tabel 2.29
 * dipenuhi dengan menonaktifkan akun, bukan menghapus barisnya. Itu juga satu-
 * satunya cara yang tidak merusak log: log_aktivitas menunjuk ke id pengguna,
 * dan K3-NF-16 mewajibkan log bertahan ≥ 5 tahun.
 *
 * Kata sandi tidak pernah ditampilkan, dikirim, atau disimpan halaman ini.
 * Operator hanya membuat akun; kata sandi sementaranya dibuat backend.
 */

import { lindungi } from '../core/guard.js';
import { beriNada, isi, isiDaftar, pasangAksi, kunciSelamaProses } from '../core/bind.js';
import { periksaTeks, periksaPilihan, kumpulkan, ringkasPerubahan } from '../core/validasi.js';
import { BATAS, MODE_MOCK } from '../core/config.js';
import * as api from '../core/api.js';
import { toast } from '../ui/toast.js';
import { tampilkanBanner } from '../ui/banner.js';

const LABEL_PERAN = { operator: 'Operator', pengelola_bau: 'Pengelola BAU' };

/** Nama pengguna yang sedang disunting; kosong berarti formulir sedang menambah. */
let sedangDisunting = '';

const sesi = await lindungi({ perluOperator: true });
if (sesi) mulaiHalaman();

async function mulaiHalaman() {
  pasangAksi(document, {
    'simpan-akun': simpanAkun,
    'batal-sunting-akun': () => kosongkanFormulir(),
    'sunting-akun': ({ elemen }) => isiFormulirDari(elemen),
    'ubah-aktif-akun': ubahAktif,
  });

  await muat();
}

async function muat() {
  try {
    const daftar = await api.daftarPengguna();

    isiDaftar(document, 'daftar_akun', daftar.map(keBaris), {
      idTemplate: 'tpl-baris-akun',
      setelahIsi: beriNada,
    });
    isi(document, {
      jumlah_akun: String(daftar.length),
      jumlah_akun_aktif: String(daftar.filter((a) => a.aktif).length),
    });

    // Tombol per baris tidak bisa ditulis di dalam <template> karena nilainya
    // berbeda tiap baris, jadi dilengkapi setelah daftar terbentuk.
    lengkapiTombolBaris(daftar);
  } catch (galat) {
    toast(galat.pesanLengkap ?? galat.pesan, { jenis: 'galat' });
  }
}

/** @param {{nama_pengguna: string, nama: string, peran: string, aktif: boolean, wajib_ganti_sandi?: boolean}} akun */
function keBaris(akun) {
  const catatan = [];
  if (!akun.aktif) catatan.push('Nonaktif');
  if (akun.wajib_ganti_sandi) catatan.push('Kata sandi sementara');
  if (akun.nama_pengguna === sesi.nama_pengguna) catatan.push('Akun Anda');

  return {
    baris_nama_pengguna: akun.nama_pengguna,
    baris_nama: akun.nama,
    baris_peran: LABEL_PERAN[akun.peran] ?? akun.peran,
    baris_keadaan: catatan.length ? catatan.join(' · ') : 'Aktif',
    nada: nadaAkun(akun),
  };
}

function nadaAkun(akun) {
  if (!akun.aktif) return 'netral';
  return akun.wajib_ganti_sandi ? 'waspada' : 'baik';
}

/**
 * Memasang nama pengguna dan label yang benar pada tombol tiap baris.
 *
 * @param {Array<{nama_pengguna: string, aktif: boolean}>} daftar
 */
function lengkapiTombolBaris(daftar) {
  const baris = document.querySelectorAll('[data-list="daftar_akun"] [data-baris-akun]');

  baris.forEach((elemen, nomor) => {
    const akun = daftar[nomor];
    if (!akun) return;

    elemen.dataset.namaPengguna = akun.nama_pengguna;

    for (const tombol of elemen.querySelectorAll('[data-action]')) {
      tombol.dataset.namaPengguna = akun.nama_pengguna;
    }

    const tombolAktif = elemen.querySelector('[data-action="ubah-aktif-akun"]');
    if (!tombolAktif) return;

    tombolAktif.dataset.aktif = String(akun.aktif);
    tombolAktif.textContent = akun.aktif ? 'Nonaktifkan' : 'Aktifkan';

    // Operator tidak boleh menonaktifkan akunnya sendiri: ia akan terkunci
    // keluar dari satu-satunya layar yang bisa mengaktifkannya kembali.
    // Backend juga menolaknya; ini hanya agar tombolnya tidak menjebak.
    if (akun.nama_pengguna === sesi.nama_pengguna && akun.aktif) {
      tombolAktif.disabled = true;
      tombolAktif.setAttribute('title', 'Akun yang sedang Anda pakai tidak dapat dinonaktifkan.');
    }
  });
}

/**
 * Mengisi formulir dari baris tabel tempat tombol Sunting ditekan.
 *
 * Barisnya ditelusuri lewat closest(), bukan lewat selector yang dirangkai dari
 * nama pengguna. Merangkai selector dari data berarti memasukkan nilai milik
 * pengguna ke dalam sintaks, dan itu jenis kesalahan yang sama dengan menyusun
 * HTML dengan penggabungan teks.
 *
 * @param {HTMLElement} tombol
 */
function isiFormulirDari(tombol) {
  const baris = tombol.closest('[data-baris-akun]');
  if (!baris) return;

  const namaPengguna = baris.dataset.namaPengguna ?? '';
  sedangDisunting = namaPengguna;
  document.getElementById('akun-nama-pengguna').value = namaPengguna;
  document.getElementById('akun-nama-pengguna').disabled = true; // UNIQUE, tidak diubah lewat layar ini
  document.getElementById('akun-nama').value =
    baris.querySelector('[data-bind="baris_nama"]')?.textContent ?? '';

  const peran = baris.querySelector('[data-bind="baris_peran"]')?.textContent ?? '';
  document.getElementById('akun-peran').value =
    peran === 'Operator' ? 'operator' : 'pengelola_bau';

  isi(document, { judul_formulir_akun: `Ubah akun ${namaPengguna}` });
  document.getElementById('akun-nama').focus();
}

function kosongkanFormulir() {
  sedangDisunting = '';
  document.getElementById('akun-nama-pengguna').value = '';
  document.getElementById('akun-nama-pengguna').disabled = false;
  document.getElementById('akun-nama').value = '';
  document.getElementById('akun-peran').value = 'pengelola_bau';
  isi(document, { judul_formulir_akun: 'Tambah akun baru', galat_akun: '' });
  const kotak = document.getElementById('galat-akun');
  if (kotak) kotak.hidden = true;
}

async function simpanAkun({ elemen }) {
  const namaPengguna = document.getElementById('akun-nama-pengguna').value.trim();
  const nama = document.getElementById('akun-nama').value.trim();
  const peran = document.getElementById('akun-peran').value;

  const periksa = kumpulkan([
    { kolom: 'nama_pengguna', hasil: periksaTeks(namaPengguna, BATAS.namaPengguna, 'Nama pengguna') },
    { kolom: 'nama', hasil: periksaTeks(nama, BATAS.nama, 'Nama lengkap') },
    { kolom: 'peran', hasil: periksaPilihan(peran, ['operator', 'pengelola_bau'], 'Peran') },
  ]);

  tampilkanGalat(periksa.valid ? '' : periksa.pesanPertama);
  if (!periksa.valid) return;

  const buka = kunciSelamaProses(elemen);
  try {
    const jawaban = await api.simpanPengguna({
      nama_pengguna_lama: sedangDisunting || undefined,
      nama_pengguna: namaPengguna,
      nama,
      peran,
    });

    toast(jawaban.pesan ?? 'Akun tersimpan.');
    tampilkanRingkasan(jawaban);
    tampilkanSandiSementara(jawaban);
    kosongkanFormulir();
    await muat();
  } catch (galat) {
    tampilkanGalat(galat.pesanLengkap ?? galat.pesan);
  } finally {
    buka();
  }
}

async function ubahAktif({ elemen }) {
  const namaPengguna = elemen.dataset.namaPengguna;
  const akanAktif = elemen.dataset.aktif !== 'true';

  const buka = kunciSelamaProses(elemen);
  try {
    const jawaban = await api.simpanPengguna({
      nama_pengguna_lama: namaPengguna,
      aktif: akanAktif,
    });
    toast(jawaban.pesan ?? 'Akun tersimpan.');
    tampilkanRingkasan(jawaban);
    await muat();
  } catch (galat) {
    toast(galat.pesanLengkap ?? galat.pesan, { jenis: 'galat' });
  } finally {
    buka();
  }
}

/** Menampilkan "lama → baru" dari jawaban server, bukan dari tebakan formulir. */
function tampilkanRingkasan(jawaban) {
  const perubahan = ringkasPerubahan(jawaban.lama, jawaban.baru, {
    nama: 'Nama lengkap',
    peran: 'Peran',
    aktif: 'Akun aktif',
  });

  isiDaftar(document, 'perubahan_akun', perubahan.map((p) => ({
    baris_label: p.label,
    baris_lama: p.lama,
    baris_baru: p.baru,
  })), { idTemplate: 'tpl-baris-perubahan-akun' });

  const kotak = document.getElementById('ringkasan-perubahan-akun');
  if (kotak) kotak.hidden = perubahan.length === 0;
}

/**
 * Menampilkan kata sandi sementara — HANYA di mode mock.
 *
 * Backend sungguhan tidak mengembalikannya lewat API, dan memang tidak boleh:
 * kata sandi sementara disampaikan Operator kepada pemilik akun di luar
 * aplikasi. Di mode mock nilainya ditampilkan supaya alur "wajib ganti kata
 * sandi" bisa dicoba tanpa backend.
 */
function tampilkanSandiSementara(jawaban) {
  const kotak = document.getElementById('sandi-sementara');
  if (!kotak) return;

  const tampil = MODE_MOCK && Boolean(jawaban.kata_sandi_sementara);
  kotak.hidden = !tampil;
  if (tampil) {
    isi(document, {
      sandi_sementara_nilai: jawaban.kata_sandi_sementara,
      sandi_sementara_catatan:
        'Hanya muncul di mode peragaan. Pada sistem sungguhan, kata sandi '
        + 'sementara disampaikan Operator di luar aplikasi.',
    });
  }
}

function tampilkanGalat(pesan) {
  const kotak = document.getElementById('galat-akun');
  if (kotak) kotak.hidden = pesan === '';
  isi(document, { galat_akun: pesan });
}

/*
 * Banner gangguan wajib tampil di SEMUA halaman (K3-UI-06), termasuk halaman
 * yang tidak berurusan dengan ruangan. Kegagalannya sengaja didiamkan: gangguan
 * adalah informasi tambahan, dan halaman ini tetap berguna tanpanya.
 */
api.notifikasi().then((data) => tampilkanBanner(data.aktif ?? [])).catch(() => {});
