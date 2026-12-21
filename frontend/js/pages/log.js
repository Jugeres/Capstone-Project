/**
 * S09 — Log Aktivitas dan Perintah (K3-F-12, K3-NF-16).
 *
 * Terbuka untuk KEDUA peran. C200 Tabel 2.29 memberi baris "Log aktivitas"
 * nilai R untuk Pengelola BAU dan R untuk Operator, jadi halaman ini tidak
 * memakai penanda operator khusus.
 *
 * Halaman ini sengaja tidak memiliki satu pun tombol ubah atau hapus, dan
 * api.js tidak menyediakan fungsinya. K3-NF-16 mewajibkan log tidak dapat
 * diubah atau dihapus melalui aplikasi; cara paling meyakinkan memenuhinya
 * adalah tidak pernah menulis kodenya.
 */

import { lindungi } from '../core/guard.js';
import { isi, isiDaftar, pasangAksi } from '../core/bind.js';
import * as format from '../core/format.js';
import * as api from '../core/api.js';
import { tampilkanBanner } from '../ui/banner.js';
import { toast } from '../ui/toast.js';

/** Label jenis log, supaya tab dan judul memakai kata yang sama. */
const LABEL_JENIS = {
  aktivitas: 'Aktivitas',
  perintah: 'Perintah',
};

let jenisAktif = 'aktivitas';
let halamanAktif = 1;

const sesi = await lindungi();
if (sesi) mulaiHalaman();

async function mulaiHalaman() {
  pasangAksi(document, {
    'pilih-jenis-log': ({ elemen }) => {
      jenisAktif = elemen.dataset.jenis ?? 'aktivitas';
      halamanAktif = 1;
      muat();
    },
    'halaman-sebelumnya': () => {
      if (halamanAktif > 1) {
        halamanAktif -= 1;
        muat();
      }
    },
    'halaman-berikutnya': () => {
      halamanAktif += 1;
      muat();
    },
    'saring-log': () => {
      halamanAktif = 1;
      muat();
    },
  });

  await isiPilihanRuangan();
  await muat();
}

/** Mengisi penyaring ruangan dari API-03, bukan dari daftar yang ditulis tangan. */
async function isiPilihanRuangan() {
  const pilihan = document.getElementById('filter-ruangan-log');
  if (!pilihan) return;

  try {
    const ruangan = await api.daftarRuangan();
    for (const satu of ruangan) {
      const opsi = document.createElement('option');
      opsi.value = satu.kode;
      opsi.textContent = satu.kode;
      pilihan.append(opsi);
    }
  } catch {
    // Penyaring hanyalah kemudahan. Bila daftar ruangan gagal dimuat, tabel log
    // tetap harus tampil, jadi kegagalan ini tidak dijadikan galat halaman.
  }
}

async function muat() {
  tandaiTabAktif();

  const ruangan = document.getElementById('filter-ruangan-log')?.value ?? '';

  try {
    const data = await api.log({ jenis: jenisAktif, ruangan, halaman: halamanAktif });
    halamanAktif = data.halaman ?? halamanAktif;

    isiDaftar(document, 'baris_log', (data.baris ?? []).map(keBaris), {
      idTemplate: 'tpl-baris-log',
    });

    const kosong = (data.baris ?? []).length === 0;
    const kotakKosong = document.getElementById('log-kosong');
    if (kotakKosong) kotakKosong.hidden = !kosong;

    isi(document, {
      keadaan_kosong: kosong ? `Belum ada catatan ${LABEL_JENIS[jenisAktif].toLowerCase()}.` : '',
      judul_log: `Log ${LABEL_JENIS[jenisAktif]}`,
      jumlah_log: format.angka(data.total ?? 0),
      halaman_sekarang: String(halamanAktif),
      total_halaman: String(data.total_halaman ?? 1),
    });

    aturTombolHalaman(halamanAktif, data.total_halaman ?? 1);

    // Notifikasi gangguan tetap tampil di halaman ini (K3-UI-06).
    const gangguan = await api.notifikasi();
    tampilkanBanner(gangguan.aktif ?? []);
  } catch (galat) {
    toast(galat.pesanLengkap ?? galat.pesan, { jenis: 'galat' });
  }
}

/** @param {{waktu: string, aktor: string, kode_ruangan: string|null, keterangan: string}} baris */
function keBaris(baris) {
  return {
    baris_waktu: format.tanggalWaktu(baris.waktu),
    // "sistem" dibedakan dari nama orang supaya perintah otomatis mudah dikenali
    // saat menelusuri sebab suatu ruangan menyala (K3-F-03, K3-F-04).
    baris_aktor: baris.aktor === 'sistem' ? 'Sistem (otomatis)' : baris.aktor,
    baris_ruangan: baris.kode_ruangan ?? format.KOSONG,
    baris_keterangan: baris.keterangan,
  };
}

function tandaiTabAktif() {
  for (const tombol of document.querySelectorAll('[data-action="pilih-jenis-log"]')) {
    const aktif = tombol.dataset.jenis === jenisAktif;
    tombol.setAttribute('aria-pressed', String(aktif));
  }
}

function aturTombolHalaman(halaman, totalHalaman) {
  const sebelum = document.querySelector('[data-action="halaman-sebelumnya"]');
  const sesudah = document.querySelector('[data-action="halaman-berikutnya"]');
  if (sebelum) sebelum.disabled = halaman <= 1;
  if (sesudah) sesudah.disabled = halaman >= totalHalaman;
}
