/**
 * S05 — Notifikasi Gangguan.
 *
 * Memenuhi: K3-F-10 (notifikasi gangguan), K3-UI-06 (banner di semua halaman),
 * K3-UI-04 (status dibedakan dengan teks).
 *
 * Halaman ini hanya membaca. Pengiriman notifikasi ke Telegram dan penentuan
 * penerimanya adalah urusan backend (keputusan K-10 C300 R2).
 */

import * as api from '../core/api.js';
import { lindungi } from '../core/guard.js';
import { isi, isiDaftar, beriNada } from '../core/bind.js';
import * as format from '../core/format.js';
import { tampilkanBanner } from '../ui/banner.js';
import { toast } from '../ui/toast.js';
import { POLLING_MS } from '../core/config.js';

const sesi = await lindungi();
if (sesi) mulaiHalaman();

function mulaiHalaman() {
  /** Kalimat jenis gangguan; sumbernya tetap `pesan` dari backend (K3-UI-03). */
  const LABEL_JENIS = {
    kamera_offline: 'Kamera tidak mengirim data',
    ac_tidak_merespons: 'AC tidak merespons',
    perangkat_offline: 'Perangkat tidak terhubung',
    server_restart: 'Server dinyalakan ulang',
  };

  function barisNotifikasi(satu) {
    return {
      baris_jenis: LABEL_JENIS[satu.jenis] ?? satu.jenis,
      baris_ruangan: satu.kode_ruangan ?? 'Server',
      baris_pesan: satu.pesan ?? '',
      baris_tindakan: satu.tindakan ?? '',
      baris_waktu: format.tanggalWaktu(satu.waktu),
      baris_keadaan: satu.aktif ? 'Masih berlangsung' : 'Sudah pulih',
      nada: satu.aktif ? 'buruk' : 'baik',
    };
  }

  async function muat() {
    try {
      const data = await api.notifikasi();
      const aktif = data.aktif ?? [];
      const riwayat = data.riwayat ?? [];

      tampilkanBanner(aktif);

      isi(document, {
        jumlah_gangguan_aktif: format.angka(aktif.length),
        keadaan_kosong: aktif.length === 0 ? 'Tidak ada gangguan aktif saat ini.' : '',
      });

      isiDaftar(document, 'gangguan_aktif_daftar', aktif.map(barisNotifikasi), {
        idTemplate: 'tpl-baris-notifikasi',
        setelahIsi: beriNada,
      });
      isiDaftar(document, 'gangguan_riwayat', riwayat.map(barisNotifikasi), {
        idTemplate: 'tpl-baris-riwayat-notifikasi',
        setelahIsi: beriNada,
      });
    } catch (galat) {
      if (galat.status !== 401) {
        toast(galat.pesanLengkap ?? 'Daftar notifikasi gagal dimuat.', { jenis: 'galat' });
      }
    }
  }

  const pewaktu = setInterval(muat, POLLING_MS);
  window.addEventListener('beforeunload', () => clearInterval(pewaktu));
  muat();
}
