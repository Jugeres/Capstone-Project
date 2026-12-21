/**
 * S06 + S07 — Ruangan dan Perangkat, serta Parameter Otomatisasi
 * (K3-F-11, K3-C-07, K3-NF-22).
 *
 * Digabung dalam satu halaman karena C300 R2 §3.4 memang menyatakan "S06 dan
 * S07 digabung dalam satu halaman Pengaturan".
 *
 * SIAPA YANG BOLEH MEMBUKA — ini pernah salah dan sudah diluruskan:
 * C300 R2 Tabel 3.3 dan Tabel 3.4 menulis layar ini untuk "Operator", tetapi
 * C200 Tabel 2.29 memberi Pengelola BAU hak R pada "Ruangan dan perangkat"
 * maupun "Parameter otomatisasi". Keputusan tim: ikuti C200, karena K3-NF-14
 * menjadikan Tabel 2.29 acuan pengujian. Jadi halaman ini TERBUKA untuk kedua
 * peran, dan bagi Pengelola BAU seluruh kolom isian serta tombol simpan
 * dinonaktifkan — bukan disembunyikan, supaya tetap terlihat apa yang diatur.
 *
 * Halaman ini tidak pernah menjalankan aturan otomatisasi. Ia hanya mengirim
 * angka ke API-10/API-11; yang memakai angka itu adalah mesin aturan di backend.
 */

import { lindungi, terapkanPeran } from '../core/guard.js';
import { isi, isiDaftar, pasangAksi, beriNada, kunciSelamaProses } from '../core/bind.js';
import {
  periksaAngka,
  periksaPilihan,
  periksaKodeRuangan,
  kumpulkan,
  ringkasPerubahan,
} from '../core/validasi.js';
import { BATAS, DURASI_TAHAN_MENIT } from '../core/config.js';
import * as format from '../core/format.js';
import * as api from '../core/api.js';
import { toast } from '../ui/toast.js';
import { konfirmasi } from '../ui/dialog.js';
import { tampilkanBanner } from '../ui/banner.js';

/** Label kolom untuk ringkasan "lama → baru". */
const LABEL_KOLOM = {
  jumlah_ac: 'Jumlah AC',
  daya_nominal_kw: 'Daya nominal (kW)',
  baseline_kwh_minggu: 'Baseline (kWh/minggu)',
  aktif: 'Ruangan aktif',
  min_orang_nyala: 'Minimal orang untuk menyala',
  menit_kosong_mati: 'Menit kosong sebelum mati',
  durasi_tahan_bawaan: 'Durasi tahan bawaan (menit)',
};

const LABEL_PERANGKAT = {
  cctv: 'Kamera CCTV',
  switch: 'Sakelar lampu',
  ir: 'Pemancar IR (AC)',
  energi: 'Meteran energi',
};

/** Daftar ruangan terakhir yang dimuat, dipakai saat berpindah pilihan. */
let daftarRuangan = [];

const sesi = await lindungi();
if (sesi) mulaiHalaman();

async function mulaiHalaman() {
  pasangAksi(document, {
    'pilih-ruangan-pengaturan': () => tampilkanRuanganTerpilih(),
    'simpan-ruangan': simpanRuangan,
    'simpan-parameter': simpanParameter,
    'tambah-ruangan': tambahRuangan,
    'hapus-ruangan': hapusRuangan,
  });

  await muat();
}

async function muat() {
  try {
    daftarRuangan = await api.daftarRuangan();

    isiPilihanRuangan();
    isiTabelRuangan();
    await tampilkanRuanganTerpilih();

    const gangguan = await api.notifikasi();
    tampilkanBanner(gangguan.aktif ?? []);
  } catch (galat) {
    toast(galat.pesanLengkap ?? galat.pesan, { jenis: 'galat' });
  }
}

function isiPilihanRuangan() {
  const pilihan = document.getElementById('pilih-ruangan');
  if (!pilihan) return;

  const sebelumnya = pilihan.value;
  pilihan.textContent = '';

  for (const ruangan of daftarRuangan) {
    const opsi = document.createElement('option');
    opsi.value = String(ruangan.id);
    opsi.textContent = ruangan.kode;
    pilihan.append(opsi);
  }

  if (sebelumnya && daftarRuangan.some((r) => String(r.id) === sebelumnya)) {
    pilihan.value = sebelumnya;
  }
}

/** Tabel ringkas semua ruangan beserta keadaan perangkatnya (S06). */
function isiTabelRuangan() {
  isiDaftar(
    document,
    'daftar_ruangan_pengaturan',
    daftarRuangan.map((ruangan) => ({
      baris_kode: ruangan.kode,
      baris_jumlah_ac: String(ruangan.jumlah_ac),
      baris_daya_nominal: `${format.angka(ruangan.daya_nominal_kw, 2)} kW`,
      baris_baseline: `${format.angka(ruangan.baseline_kwh_minggu, 2)} kWh`,
      baris_perangkat: ringkasPerangkat(ruangan.perangkat),
      baris_keadaan: ruangan.aktif === false ? 'Nonaktif' : 'Aktif',
      nada: ruangan.aktif === false ? 'netral' : 'baik',
    })),
    { idTemplate: 'tpl-baris-ruangan-pengaturan', setelahIsi: beriNada },
  );
}

/**
 * Meringkas keadaan perangkat satu ruangan menjadi satu kalimat.
 *
 * Sengaja hanya jenis dan status koneksi. Alamat IP, tuya_device_id, dan local
 * key tidak pernah diminta maupun ditampilkan: C200 Tabel 2.29 menyatakan alamat
 * IP tidak ditampilkan kepada Pengelola BAU, dan K3-NF-12 melarang kunci
 * perangkat beredar di luar berkas rahasia server.
 *
 * @param {Array<{jenis: string, status_koneksi: string}>} [perangkat]
 * @returns {string}
 */
function ringkasPerangkat(perangkat) {
  if (!perangkat || perangkat.length === 0) return 'Belum ada perangkat';

  const offline = perangkat.filter((p) => p.status_koneksi !== 'online');
  if (offline.length === 0) return `${perangkat.length} perangkat, semua online`;

  const nama = offline.map((p) => LABEL_PERANGKAT[p.jenis] ?? p.jenis).join(', ');
  return `${perangkat.length} perangkat, offline: ${nama}`;
}

/** Mengisi kedua formulir dari ruangan yang sedang dipilih. */
async function tampilkanRuanganTerpilih() {
  const id = document.getElementById('pilih-ruangan')?.value;
  const ruangan = daftarRuangan.find((r) => String(r.id) === String(id));
  if (!ruangan) return;

  isi(document, {
    kode_ruangan_pengaturan: ruangan.kode,
    judul_parameter: `Parameter otomatisasi ${ruangan.kode}`,
  });

  setNilai('ruangan-jumlah-ac', ruangan.jumlah_ac);
  setNilai('ruangan-daya-nominal', ruangan.daya_nominal_kw);
  setNilai('ruangan-baseline', ruangan.baseline_kwh_minggu);

  const aktif = document.getElementById('ruangan-aktif');
  if (aktif) aktif.checked = ruangan.aktif !== false;

  isiDaftar(
    document,
    'daftar_perangkat',
    (ruangan.perangkat ?? []).map((p) => ({
      baris_jenis: LABEL_PERANGKAT[p.jenis] ?? p.jenis,
      baris_status: p.status_koneksi === 'online' ? 'Online' : 'Offline',
      nada: p.status_koneksi === 'online' ? 'baik' : 'buruk',
    })),
    { idTemplate: 'tpl-baris-perangkat', setelahIsi: beriNada },
  );

  try {
    const parameter = await api.bacaParameter(ruangan.id);
    setNilai('parameter-min-orang', parameter.min_orang_nyala);
    setNilai('parameter-menit-kosong', parameter.menit_kosong_mati);
    setNilai('parameter-durasi-tahan', parameter.durasi_tahan_bawaan);
  } catch (galat) {
    toast(galat.pesanLengkap ?? galat.pesan, { jenis: 'galat' });
  }

  // Dipanggil ulang karena isian baru saja diisi dan daftar perangkat baru saja
  // dibentuk; keduanya harus ikut nonaktif bagi Pengelola BAU.
  terapkanPeran(document, sesi.peran);
}

function setNilai(id, nilai) {
  const elemen = document.getElementById(id);
  if (elemen) elemen.value = nilai === null || nilai === undefined ? '' : String(nilai);
}

function ambilNilai(id) {
  return document.getElementById(id)?.value ?? '';
}

async function simpanRuangan({ elemen }) {
  const id = document.getElementById('pilih-ruangan')?.value;
  const jumlahAc = ambilNilai('ruangan-jumlah-ac');
  const dayaNominal = ambilNilai('ruangan-daya-nominal');
  const baseline = ambilNilai('ruangan-baseline');

  const periksa = kumpulkan([
    { kolom: 'jumlah_ac', hasil: periksaAngka(jumlahAc, BATAS.jumlahAc, 'Jumlah AC') },
    { kolom: 'daya_nominal_kw', hasil: periksaAngka(dayaNominal, BATAS.dayaNominalKw, 'Daya nominal') },
    { kolom: 'baseline_kwh_minggu', hasil: periksaAngka(baseline, BATAS.baselineKwhMinggu, 'Baseline kWh per minggu') },
  ]);

  tampilkanGalat('galat-ruangan', 'galat_ruangan', periksa.valid ? '' : periksa.pesanPertama);
  if (!periksa.valid) return;

  const buka = kunciSelamaProses(elemen);
  try {
    const jawaban = await api.simpanRuangan({
      id,
      jumlah_ac: Number(jumlahAc),
      daya_nominal_kw: Number(dayaNominal),
      baseline_kwh_minggu: Number(baseline),
      aktif: document.getElementById('ruangan-aktif')?.checked ?? true,
    });
    toast(jawaban.pesan ?? 'Data ruangan tersimpan.');
    tampilkanRingkasan(jawaban);
    await muat();
  } catch (galat) {
    tampilkanGalat('galat-ruangan', 'galat_ruangan', galat.pesanLengkap ?? galat.pesan);
  } finally {
    buka();
  }
}

async function simpanParameter({ elemen }) {
  const id = document.getElementById('pilih-ruangan')?.value;
  const minOrang = ambilNilai('parameter-min-orang');
  const menitKosong = ambilNilai('parameter-menit-kosong');
  const durasiTahan = ambilNilai('parameter-durasi-tahan');

  const periksa = kumpulkan([
    { kolom: 'min_orang_nyala', hasil: periksaAngka(minOrang, BATAS.minOrangNyala, 'Minimal jumlah orang') },
    { kolom: 'menit_kosong_mati', hasil: periksaAngka(menitKosong, BATAS.menitKosongMati, 'Menit kosong sebelum mati') },
    // Kolom ini CHECK IN (30, 60, 120) di basis data, jadi diperiksa sebagai
    // pilihan, bukan sebagai angka bebas.
    { kolom: 'durasi_tahan_bawaan', hasil: periksaPilihan(durasiTahan, DURASI_TAHAN_MENIT, 'Durasi tahan bawaan') },
  ]);

  tampilkanGalat('galat-parameter', 'galat_parameter', periksa.valid ? '' : periksa.pesanPertama);
  if (!periksa.valid) return;

  const buka = kunciSelamaProses(elemen);
  try {
    const jawaban = await api.simpanParameter(id, {
      min_orang_nyala: Number(minOrang),
      menit_kosong_mati: Number(menitKosong),
      durasi_tahan_bawaan: Number(durasiTahan),
    });
    toast(jawaban.pesan ?? 'Parameter tersimpan.');
    tampilkanRingkasan(jawaban);
  } catch (galat) {
    tampilkanGalat('galat-parameter', 'galat_parameter', galat.pesanLengkap ?? galat.pesan);
  } finally {
    buka();
  }
}

/** Menambah ruangan tanpa menyentuh kode program sama sekali (K3-NF-22). */
async function tambahRuangan({ elemen }) {
  const kode = ambilNilai('ruangan-baru-kode').trim().toUpperCase();
  const jumlahAc = ambilNilai('ruangan-baru-jumlah-ac');

  const periksa = kumpulkan([
    { kolom: 'kode', hasil: periksaKodeRuangan(kode, BATAS.polaKodeRuangan) },
    { kolom: 'jumlah_ac', hasil: periksaAngka(jumlahAc, BATAS.jumlahAc, 'Jumlah AC') },
  ]);

  tampilkanGalat('galat-ruangan-baru', 'galat_ruangan_baru', periksa.valid ? '' : periksa.pesanPertama);
  if (!periksa.valid) return;

  const buka = kunciSelamaProses(elemen);
  try {
    const jawaban = await api.simpanRuangan({ kode, jumlah_ac: Number(jumlahAc) });
    toast(jawaban.pesan ?? `Ruangan ${kode} ditambahkan.`);
    setNilai('ruangan-baru-kode', '');
    setNilai('ruangan-baru-jumlah-ac', '');
    await muat();
  } catch (galat) {
    tampilkanGalat('galat-ruangan-baru', 'galat_ruangan_baru', galat.pesanLengkap ?? galat.pesan);
  } finally {
    buka();
  }
}

async function hapusRuangan({ elemen }) {
  const id = document.getElementById('pilih-ruangan')?.value;
  const ruangan = daftarRuangan.find((r) => String(r.id) === String(id));
  if (!ruangan) return;

  let lanjut = false;
  try {
    lanjut = await konfirmasi({
      pesan:
        `Hapus ruangan ${ruangan.kode} beserta parameternya? `
        + 'Riwayat energi dan log yang sudah tercatat tidak ikut terhapus.',
      labelTombol: `Hapus ${ruangan.kode}`,
    });
  } catch (galat) {
    // Dialog tidak ada: lebih baik tidak terjadi apa-apa daripada menghapus
    // tanpa konfirmasi.
    toast(galat.message, { jenis: 'galat' });
    return;
  }
  if (!lanjut) return;

  const buka = kunciSelamaProses(elemen);
  try {
    const jawaban = await api.hapusRuangan(ruangan.id);
    toast(jawaban.pesan ?? `Ruangan ${ruangan.kode} dihapus.`);
    await muat();
  } catch (galat) {
    tampilkanGalat('galat-ruangan', 'galat_ruangan', galat.pesanLengkap ?? galat.pesan);
  } finally {
    buka();
  }
}

/** Menampilkan "lama → baru" dari jawaban server (K3-F-12). */
function tampilkanRingkasan(jawaban) {
  const perubahan = ringkasPerubahan(jawaban.lama, jawaban.baru, LABEL_KOLOM);

  isiDaftar(
    document,
    'perubahan_pengaturan',
    perubahan.map((p) => ({ baris_label: p.label, baris_lama: p.lama, baris_baru: p.baru })),
    { idTemplate: 'tpl-baris-perubahan' },
  );

  const kotak = document.getElementById('ringkasan-perubahan');
  if (kotak) kotak.hidden = perubahan.length === 0;

  isi(document, {
    catatan_perubahan: perubahan.length === 0
      ? ''
      : 'Perubahan ini juga tercatat di Log Aktivitas.',
  });
}

function tampilkanGalat(idKotak, penanda, pesan) {
  const kotak = document.getElementById(idKotak);
  if (kotak) kotak.hidden = pesan === '';
  isi(document, { [penanda]: pesan });
}
