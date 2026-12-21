/**
 * S03 — Detail Ruangan (riwayat 24 jam).
 *
 * Memenuhi: K3-F-06 (status ruangan), K3-F-07 (kendali manual per perangkat),
 * K3-UI-05 (dialog konfirmasi), K3-UI-08 (grafik disertai tabel yang sama),
 * K3-C-11 (konfirmasi AC lewat daya).
 *
 * Ruangan dipilih lewat parameter URL `?id=`, misalnya `ruangan.html?id=3&mock=1`.
 */

import * as api from '../core/api.js';
import { lindungi, teruskanParameterKe } from '../core/guard.js';
import { isi, isiDaftar, pasangAksi, setStatus, kunciSelamaProses } from '../core/bind.js';
import { BAWAAN, DURASI_TAHAN_MENIT } from '../core/config.js';
import * as format from '../core/format.js';
import { konfirmasiPerintah } from '../ui/dialog.js';
import { grafikGaris } from '../ui/grafik.js';
import { toast } from '../ui/toast.js';
import { tampilkanBanner } from '../ui/banner.js';

const sesi = await lindungi();
if (sesi) mulaiHalaman();

function mulaiHalaman() {
  const parameter = new URLSearchParams(location.search);
  let idRuangan = parameter.get('id');
  let ruangan = null;
  let pewaktuMundur = null;

  /* ─────────────────── Teks status, sama aturannya dengan Beranda ─────────────────── */

  function sedangMenungguAc(data) {
    const adaAcMenyala = Array.isArray(data.ac) && data.ac.includes('menyala');
    return adaAcMenyala && data.status_ac_terverifikasi === false;
  }

  function kelasStatus(data) {
    if (!data.kamera_online) return 'is-offline';
    if (data.status_kendali === 'gangguan') return 'is-offline';
    if (sedangMenungguAc(data)) return 'is-menunggu';
    if (data.status_kendali === 'manual') return 'is-manual';
    return data.lampu === 'menyala' ? 'is-nyala' : 'is-mati';
  }

  function teksStatus(data) {
    if (!data.kamera_online) return 'Kamera offline';
    if (data.status_kendali === 'gangguan') return 'Gangguan perangkat';
    if (sedangMenungguAc(data)) return 'Menunggu konfirmasi daya AC';
    if (data.status_kendali === 'manual') return 'Mode manual';
    return data.lampu === 'menyala' ? 'Nyala otomatis' : 'Mati otomatis';
  }

  function teksAc(data, urutan) {
    const unit = data.ac?.[urutan];
    if (unit === undefined) return format.KOSONG;
    if (unit !== 'menyala') return 'Mati';
    return data.status_ac_terverifikasi ? 'Menyala' : 'Menunggu konfirmasi';
  }

  function sisaTahan(data) {
    if (!data?.tahan_sampai) return format.KOSONG;
    const sisa = new Date(data.tahan_sampai).getTime() - Date.now();
    return sisa > 0 ? format.hitungMundur(sisa) : format.KOSONG;
  }

  /** Menandai tiap perangkat supaya ikonnya menyala atau meredup. */
  function tandaiPerangkat(data) {
    const keadaanAc = (urutan) => {
      if (data.ac?.[urutan] !== 'menyala') return 'mati';
      return data.status_ac_terverifikasi ? 'menyala' : 'menunggu';
    };
    const keadaan = {
      kamera: data.kamera_online ? 'menyala' : 'gangguan',
      lampu: data.lampu === 'menyala' ? 'menyala' : 'mati',
      ac_1: keadaanAc(0),
      ac_2: keadaanAc(1),
    };
    for (const kotak of document.querySelectorAll('#ringkasan-ruangan [data-perangkat]')) {
      kotak.setAttribute('data-keadaan', keadaan[kotak.getAttribute('data-perangkat')]);
    }
  }

  /* ───────────────────────────── Menggambar ───────────────────────────── */

  function gambar(data) {
    ruangan = data;
    const ambang = data.parameter?.menit_kosong_mati ?? data.menit_kosong_mati ?? BAWAAN.menitKosongMati;

    isi(document, {
      kode_ruangan: data.kode,
      status_ruangan: teksStatus(data),
      jumlah_orang: data.kamera_online ? format.angka(data.jumlah_orang) : format.KOSONG,
      status_lampu: data.lampu === 'menyala' ? 'Menyala' : 'Mati',
      status_ac_1: teksAc(data, 0),
      status_ac_2: teksAc(data, 1),
      status_kamera: data.kamera_online ? 'Online' : 'Offline',
      daya_w: format.daya(data.daya_w),
      konsumsi_kwh: format.energi(data.kwh_hari_ini),
      status_kendali: data.status_kendali,
      penghitung_kosong:
        data.jumlah_orang === 0 && data.kamera_online
          ? format.penghitungKosong(data.menit_kosong, ambang)
          : '',
      hitung_mundur_tahan: sisaTahan(data),
      diperbarui: format.tanggalWaktu(data.diperbarui),
    });

    const wadahStatus = document.getElementById('ringkasan-ruangan');
    if (wadahStatus) setStatus(wadahStatus, kelasStatus(data));
    tandaiPerangkat(data);

    const tombolOtomatis = document.querySelector('[data-action="kembali-otomatis"]');
    if (tombolOtomatis) tombolOtomatis.hidden = !data.tahan_sampai;

    gambarRiwayat(data.riwayat_24_jam ?? []);
  }

  /**
   * Riwayat 24 jam. Grafik dan tabel dibangun dari larik yang sama persis,
   * sesuai K3-UI-08.
   */
  function gambarRiwayat(riwayat) {
    isiDaftar(document, 'riwayat_jam', riwayat.map((satu) => ({
      baris_jam: `${String(satu.jam).padStart(2, '0')}:00`,
      baris_daya: format.daya(satu.daya_w),
      baris_orang: format.angka(satu.jumlah_orang),
    })), { idTemplate: 'tpl-baris-riwayat' });

    grafikGaris(
      'grafik-riwayat',
      riwayat.map((satu) => `${String(satu.jam).padStart(2, '0')}:00`),
      riwayat.map((satu) => satu.daya_w),
      'Daya per jam (W)',
      'W', // daya sesaat, bukan energi — lihat catatan pada grafikGaris
    );
  }

  /* ───────────────────────────── Memuat data ───────────────────────────── */

  async function muat() {
    try {
      // Tanpa ?id=, ruangan pertama yang ditampilkan agar halaman tidak kosong.
      if (!idRuangan) {
        const daftar = await api.daftarRuangan();
        idRuangan = String(daftar[0]?.id ?? '');
      }
      if (!idRuangan) {
        isi(document, { status_ruangan: 'Belum ada ruangan terdaftar.' });
        return;
      }
      document.querySelector('[data-tautan-kamera]')
        ?.setAttribute('href', teruskanParameterKe('kamera.html', { id: idRuangan }));
      gambar(await api.detailRuangan(idRuangan));
    } catch (galat) {
      if (galat.status !== 401) toast(galat.pesanLengkap ?? 'Data ruangan gagal dimuat.', { jenis: 'galat' });
    }
  }

  /* ───────────────────────────── Perintah manual ───────────────────────────── */

  pasangAksi(document, {
    nyalakan: ({ elemen }) => mintaKonfirmasi(elemen, 'nyalakan'),
    matikan: ({ elemen }) => mintaKonfirmasi(elemen, 'matikan'),
    'kembali-otomatis': async ({ elemen }) => {
      if (!ruangan) return;
      const buka = kunciSelamaProses(elemen);
      try {
        const hasil = await api.hapusTahan(ruangan.id);
        toast(hasil.pesan ?? `${ruangan.kode} kembali ke mode otomatis.`);
        await muat();
      } catch (galat) {
        toast(galat.pesanLengkap ?? 'Perintah gagal.', { jenis: 'galat' });
      } finally {
        buka();
      }
    },
  });

  async function mintaKonfirmasi(elemen, aksiAwal) {
    if (elemen.hasAttribute('data-konfirmasi-utama') || !ruangan) return;

    let pilihan;
    try {
      pilihan = await konfirmasiPerintah({
        kodeRuangan: ruangan.kode,
        aksiAwal,
        durasiBawaan: ruangan.parameter?.durasi_tahan_bawaan ?? DURASI_TAHAN_MENIT[1],
      });
    } catch (galat) {
      toast(galat.message, { jenis: 'galat' });
      return;
    }
    if (!pilihan) return;

    const buka = kunciSelamaProses(elemen);
    try {
      const daftarPerangkat = pilihan.perangkat === 'semua' ? ['lampu', 'ac'] : [pilihan.perangkat];
      for (const satu of daftarPerangkat) {
        await api.kirimPerintah(ruangan.id, satu, pilihan.aksi, pilihan.durasiMenit);
      }
      // Tidak pernah menulis "berhasil" untuk AC sebelum daya naik (K3-C-11).
      toast(
        pilihan.aksi === 'ON' && daftarPerangkat.includes('ac')
          ? `Perintah terkirim ke ${ruangan.kode}. Menunggu konfirmasi daya AC.`
          : `Perintah ${ruangan.kode} terkirim.`,
      );
      await muat();
    } catch (galat) {
      toast(galat.pesanLengkap ?? 'Perintah gagal.', { jenis: 'galat' });
    } finally {
      buka();
    }
  }

  /* ─────────────────────────── Penyegaran berkala ─────────────────────────── */

  // Halaman ini memakai penyegaran berkala, bukan SSE: API-14 mengirim status
  // seluruh ruangan, sedangkan di sini yang dibutuhkan riwayat 24 jam satu
  // ruangan dari API-04. Selang 10 detik tetap memenuhi K3-NF-04.
  const pewaktuSegar = setInterval(muat, 10000);

  pewaktuMundur = setInterval(() => {
    if (ruangan) isi(document, { hitung_mundur_tahan: sisaTahan(ruangan) });
  }, 1000);

  window.addEventListener('beforeunload', () => {
    clearInterval(pewaktuSegar);
    clearInterval(pewaktuMundur);
  });

  muat();
  api.notifikasi().then((data) => tampilkanBanner(data.aktif ?? [])).catch(() => {});
}
