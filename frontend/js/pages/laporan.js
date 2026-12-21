/**
 * S04 — Laporan Energi dan Ekspor.
 *
 * Memenuhi: K3-F-08 (laporan kWh, penghematan, jam nyala), K3-F-09 (ekspor PDF
 * dan XLSX), K3-F-13 (perbandingan antarruangan), K3-UI-03 (pesan kesalahan),
 * K3-UI-08 (grafik selalu disertai tabel angka yang sama),
 * K3-NF-05 (1 bulan × 6 ruangan tampil ≤ 3 detik).
 *
 * Inti K3-UI-08 dikerjakan begini: tiap pasangan grafik–tabel dibangun dari
 * SATU larik yang sama. Tidak ada perhitungan terpisah untuk grafik, sehingga
 * angkanya mustahil berbeda.
 */

import * as api from '../core/api.js';
import { lindungi } from '../core/guard.js';
import { isi, isiDaftar, pasangAksi, kunciSelamaProses } from '../core/bind.js';
import { periksaRentangTanggal } from '../core/validasi.js';
import * as format from '../core/format.js';
import { grafikGaris, grafikBatang } from '../ui/grafik.js';
import { toast } from '../ui/toast.js';
import { tampilkanBanner } from '../ui/banner.js';

const sesi = await lindungi();
if (sesi) mulaiHalaman();

function mulaiHalaman() {
  /** Larik hasil olahan terakhir; dipakai bersama grafik, tabel, dan tombol ekspor. */
  let perTanggal = [];
  let perRuangan = [];
  let adaData = false;

  const ambil = (id) => document.getElementById(id);

  /* ───────────────────────── Rentang tanggal bawaan ───────────────────────── */

  function pasangRentangBawaan() {
    const dari = ambil('tanggal-dari');
    const sampai = ambil('tanggal-sampai');
    if (dari && !dari.value) dari.value = format.tanggalIso(29);
    if (sampai && !sampai.value) sampai.value = format.tanggalIso(0);
  }

  function bacaRentang() {
    return {
      dari: ambil('tanggal-dari')?.value ?? '',
      sampai: ambil('tanggal-sampai')?.value ?? '',
      ruangan: ambil('filter-ruangan')?.value ?? '',
    };
  }

  function tampilkanGalatRentang(pesan) {
    const kotak = ambil('galat-rentang');
    isi(document, { galat_rentang: pesan });
    if (kotak) kotak.hidden = !pesan;
  }

  /* ─────────────────────── Mengolah jawaban API-07 ─────────────────────── */

  /**
   * Menjumlahkan baris laporan menjadi dua larik ringkas.
   * Satu larik per tanggal (untuk tren), satu larik per ruangan (untuk
   * perbandingan). Keduanya dipakai bersama oleh grafik dan tabelnya.
   */
  function olah(baris, tarif) {
    const petaTanggal = new Map();
    const petaRuangan = new Map();

    for (const satu of baris) {
      const t = petaTanggal.get(satu.tanggal) ?? { tanggal: satu.tanggal, kwh: 0, jam_nyala: 0 };
      t.kwh += satu.kwh;
      t.jam_nyala += satu.jam_nyala;
      petaTanggal.set(satu.tanggal, t);

      const r = petaRuangan.get(satu.kode_ruangan)
        ?? { kode_ruangan: satu.kode_ruangan, kwh: 0, jam_nyala: 0 };
      r.kwh += satu.kwh;
      r.jam_nyala += satu.jam_nyala;
      petaRuangan.set(satu.kode_ruangan, r);
    }

    const bulatkan = (daftar) => daftar.map((satu) => ({
      ...satu,
      kwh: Number(satu.kwh.toFixed(2)),
      jam_nyala: Number(satu.jam_nyala.toFixed(1)),
      rp: Math.round(satu.kwh * tarif),
    }));

    return {
      perTanggal: bulatkan([...petaTanggal.values()].sort((a, b) => a.tanggal.localeCompare(b.tanggal))),
      perRuangan: bulatkan([...petaRuangan.values()].sort((a, b) => a.kode_ruangan.localeCompare(b.kode_ruangan))),
    };
  }

  /**
   * Menghitung estimasi penghematan dari baseline.
   *
   * CATATAN: perhitungan ini seharusnya milik backend (K3-F-08 menyebut
   * "estimasi penghematan"), tetapi API-07 belum mengirimkannya. Rumus yang
   * dipakai sementara: baseline mingguan ÷ 7 × jumlah hari × jumlah ruangan,
   * dikurangi pemakaian nyata. Permintaan agar backend yang menghitungnya sudah
   * dicatat di docs/kontrak-api-frontend.md.
   */
  function hitungHemat({ baselineMingguan, jumlahHari, jumlahRuangan, totalKwh, tarif }) {
    if (!baselineMingguan || !jumlahHari || !jumlahRuangan) return { kwh: null, rp: null };
    const baselinePeriode = (baselineMingguan / 7) * jumlahHari * jumlahRuangan;
    const hematKwh = baselinePeriode - totalKwh;
    return { kwh: Number(hematKwh.toFixed(2)), rp: Math.round(hematKwh * tarif) };
  }

  /* ───────────────────────────── Menggambar ───────────────────────────── */

  function gambar(data) {
    const mulai = performance.now();
    const tarif = data.tarif_rp_per_kwh ?? 0;

    const hasil = olah(data.baris ?? [], tarif);
    perTanggal = hasil.perTanggal;
    perRuangan = hasil.perRuangan;
    adaData = perTanggal.length > 0;

    // Keadaan kosong: tabel, grafik, dan ekspor sama-sama dimatikan.
    isi(document, {
      keadaan_kosong: adaData ? '' : 'Tidak ada data pada rentang tanggal ini.',
    });
    aturTombolEkspor(adaData);

    if (!adaData) {
      isiDaftar(document, 'laporan_harian', [], { idTemplate: 'tpl-baris-harian' });
      isiDaftar(document, 'laporan_ruangan', [], { idTemplate: 'tpl-baris-ruangan' });
      isi(document, {
        konsumsi_kwh: format.KOSONG,
        jam_nyala: format.KOSONG,
        hemat_kwh: format.KOSONG,
        hemat_rp: format.KOSONG,
        tarif_rp: format.rupiah(tarif, 2),
        waktu_tampil: '',
      });
      return;
    }

    const totalKwh = data.ringkasan?.total_kwh
      ?? perTanggal.reduce((jumlah, satu) => jumlah + satu.kwh, 0);
    const hemat = hitungHemat({
      baselineMingguan: data.baseline_kwh_minggu,
      jumlahHari: perTanggal.length,
      jumlahRuangan: perRuangan.length,
      totalKwh,
      tarif,
    });

    isi(document, {
      konsumsi_kwh: format.energi(totalKwh),
      jam_nyala: `${format.angka(data.ringkasan?.total_jam_nyala ?? 0, 1)} jam`,
      hemat_kwh: hemat.kwh === null ? format.KOSONG : format.energi(hemat.kwh),
      hemat_rp: hemat.rp === null ? format.KOSONG : format.rupiah(hemat.rp),
      tarif_rp: format.rupiah(tarif, 2),
    });

    // ── Pasangan 1: tren harian. Grafik dan tabel dari larik `perTanggal`. ──
    isiDaftar(document, 'laporan_harian', perTanggal.map((satu) => ({
      baris_tanggal: format.tanggal(satu.tanggal),
      baris_kwh: format.energi(satu.kwh),
      baris_jam: format.angka(satu.jam_nyala, 1),
      baris_rp: format.rupiah(satu.rp),
    })), { idTemplate: 'tpl-baris-harian' });

    grafikGaris(
      'grafik-harian',
      // Tahun dibuang dari sumbu agar lapang; tabelnya tetap memuat tanggal penuh.
      perTanggal.map((satu) => format.tanggal(satu.tanggal).replace(/ \d{4}$/, '')),
      perTanggal.map((satu) => satu.kwh),
      'Konsumsi harian (kWh)',
    );

    // ── Pasangan 2: perbandingan ruangan. Keduanya dari larik `perRuangan`. ──
    isiDaftar(document, 'laporan_ruangan', perRuangan.map((satu) => ({
      baris_ruangan: satu.kode_ruangan,
      baris_kwh_ruangan: format.energi(satu.kwh),
      baris_jam_ruangan: format.angka(satu.jam_nyala, 1),
      baris_rp_ruangan: format.rupiah(satu.rp),
    })), { idTemplate: 'tpl-baris-ruangan' });

    grafikBatang(
      'grafik-ruangan',
      perRuangan.map((satu) => satu.kode_ruangan),
      perRuangan.map((satu) => satu.kwh),
      'Konsumsi per ruangan (kWh)',
    );

    const lama = performance.now() - mulai;
    isi(document, {
      waktu_tampil: `${perTanggal.length} hari × ${perRuangan.length} ruangan, tampil dalam ${format.angka(lama, 0)} ms`,
    });
  }

  function aturTombolEkspor(aktif) {
    for (const tombol of document.querySelectorAll('[data-action^="unduh-"]')) {
      tombol.disabled = !aktif;
      tombol.setAttribute('aria-disabled', String(!aktif));
      if (!aktif) tombol.setAttribute('title', 'Tidak ada data untuk diekspor.');
      else tombol.removeAttribute('title');
    }
  }

  /* ───────────────────────────── Memuat data ───────────────────────────── */

  async function muat() {
    const rentang = bacaRentang();
    const periksa = periksaRentangTanggal(rentang);

    if (!periksa.valid) {
      tampilkanGalatRentang(periksa.pesan);
      aturTombolEkspor(false);
      return;
    }
    tampilkanGalatRentang('');

    const tombol = document.querySelector('[data-action="muat-laporan"]');
    const buka = kunciSelamaProses(tombol);
    try {
      const data = await api.laporan(rentang);
      gambar(data);
    } catch (galat) {
      if (galat.status !== 401) toast(galat.pesanLengkap ?? 'Laporan gagal dimuat.', { jenis: 'galat' });
    } finally {
      buka();
    }
  }

  /* ───────────────────────────── Ekspor berkas ───────────────────────────── */

  /** Memicu unduhan dari Blob yang dikirim API-08. */
  function simpanBerkas(blob, namaBerkas) {
    const alamat = URL.createObjectURL(blob);
    const tautan = document.createElement('a');
    tautan.href = alamat;
    tautan.download = namaBerkas;
    document.body.appendChild(tautan);
    tautan.click();
    tautan.remove();
    URL.revokeObjectURL(alamat);
  }

  async function ekspor(bentuk, elemen) {
    if (!adaData) return; // keadaan kosong menonaktifkan ekspor
    const rentang = bacaRentang();
    const buka = kunciSelamaProses(elemen);
    try {
      const blob = await api.eksporLaporan({ format: bentuk, ...rentang });
      simpanBerkas(blob, `laporan-${rentang.dari}-sampai-${rentang.sampai}.${bentuk}`);
      toast(`Laporan ${bentuk.toUpperCase()} diunduh.`);
    } catch (galat) {
      if (galat.status !== 401) toast(galat.pesanLengkap ?? 'Ekspor gagal.', { jenis: 'galat' });
    } finally {
      buka();
    }
  }

  pasangAksi(document, {
    'muat-laporan': () => muat(),
    'unduh-pdf': ({ elemen }) => ekspor('pdf', elemen),
    'unduh-xlsx': ({ elemen }) => ekspor('xlsx', elemen),
  });

  // Memuat ulang begitu rentang diubah, tanpa menunggu tombol ditekan.
  for (const id of ['tanggal-dari', 'tanggal-sampai', 'filter-ruangan']) {
    ambil(id)?.addEventListener('change', () => muat());
  }

  pasangRentangBawaan();
  muat();

  // Banner gangguan tetap tampil di halaman ini juga (K3-UI-06).
  api.notifikasi()
    .then((data) => tampilkanBanner(data.aktif ?? []))
    .catch(() => {});
}
