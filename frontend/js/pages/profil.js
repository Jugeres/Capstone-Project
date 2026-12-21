/**
 * S10 — Profil dan Ganti Kata Sandi (K3-F-01, K3-NF-12).
 *
 * Terbuka untuk kedua peran: setiap pengguna boleh melihat akunnya sendiri dan
 * mengubah kata sandinya sendiri (C200 Tabel 2.29, baris "Akun pengguna":
 * R akun sendiri, U kata sandi sendiri).
 *
 * Dua hal yang sengaja TIDAK dilakukan halaman ini:
 *   1. Tidak pernah menyimpan kata sandi di mana pun selain kolom isian yang
 *      langsung dikosongkan setelah terkirim. Tidak ke localStorage, tidak ke
 *      variabel modul, tidak ke log (K3-NF-12).
 *   2. Tidak memutuskan sendiri apakah kata sandi lama benar. Itu jawaban
 *      backend, dan datang sebagai galat 401 `kredensial_salah`.
 */

import { lindungi } from '../core/guard.js';
import { isi, pasangAksi, kunciSelamaProses } from '../core/bind.js';
import { periksaGantiSandi } from '../core/validasi.js';
import { PANJANG_SANDI_MIN } from '../core/config.js';
import * as api from '../core/api.js';
import { toast } from '../ui/toast.js';
import { tampilkanBanner } from '../ui/banner.js';

const sesi = await lindungi();
if (sesi) mulaiHalaman();

function mulaiHalaman() {
  isi(document, {
    nama_pengguna_profil: sesi.nama,
    akun_pengguna_profil: sesi.nama_pengguna,
    peran_pengguna_profil: sesi.peran === 'operator' ? 'Operator' : 'Pengelola BAU',
    panjang_sandi_min: String(PANJANG_SANDI_MIN),
  });

  /*
   * Pemberitahuan "wajib ganti kata sandi".
   *
   * guard.js sudah mengalihkan ke halaman ini bila kata sandinya masih
   * sementara, jadi di sini tinggal menjelaskan kenapa pengguna ada di sini.
   */
  const wajib = Boolean(sesi.wajib_ganti_sandi);
  const kotakWajib = document.getElementById('wajib-ganti-sandi');
  if (kotakWajib) kotakWajib.hidden = !wajib;
  if (wajib) {
    isi(document, {
      pesan_wajib_ganti:
        'Akun ini masih memakai kata sandi sementara. Ganti kata sandi dahulu '
        + 'sebelum memakai halaman lain.',
    });
  }

  pasangAksi(document, { 'ganti-sandi': kirimGantiSandi });
}

/** @param {{elemen: HTMLElement}} ctx */
async function kirimGantiSandi({ elemen }) {
  const kolomLama = document.getElementById('sandi-lama');
  const kolomBaru = document.getElementById('sandi-baru');
  const kolomUlangi = document.getElementById('sandi-ulangi');

  const nilai = {
    lama: kolomLama.value,
    baru: kolomBaru.value,
    ulangi: kolomUlangi.value,
  };

  const hasil = periksaGantiSandi(nilai, PANJANG_SANDI_MIN);
  tampilkanGalat(hasil.valid ? '' : hasil.pesan);
  if (!hasil.valid) {
    kolomBaru.focus();
    return;
  }

  const buka = kunciSelamaProses(elemen);
  try {
    const jawaban = await api.gantiSandi(nilai.lama, nilai.baru);
    // Kolom dikosongkan lebih dulu, sebelum apa pun yang lain.
    kolomLama.value = '';
    kolomBaru.value = '';
    kolomUlangi.value = '';
    toast(jawaban.pesan ?? 'Kata sandi berhasil diganti.');

    const kotakWajib = document.getElementById('wajib-ganti-sandi');
    if (kotakWajib) kotakWajib.hidden = true;
  } catch (galat) {
    tampilkanGalat(galat.pesanLengkap ?? galat.pesan);
    kolomLama.focus();
  } finally {
    buka();
  }
}

function tampilkanGalat(pesan) {
  const kotak = document.getElementById('galat-sandi');
  if (kotak) kotak.hidden = pesan === '';
  isi(document, { galat_sandi: pesan });
}

/*
 * Banner gangguan wajib tampil di SEMUA halaman (K3-UI-06), termasuk halaman
 * yang tidak berurusan dengan ruangan. Kegagalannya sengaja didiamkan: gangguan
 * adalah informasi tambahan, dan halaman ini tetap berguna tanpanya.
 */
api.notifikasi().then((data) => tampilkanBanner(data.aktif ?? [])).catch(() => {});
