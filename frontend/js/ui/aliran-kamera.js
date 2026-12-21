/**
 * Pemasang gambar kamera ke dalam satu ubin.
 *
 * Halaman kamera tidak tahu dari mana gambarnya datang. Bila backend kelak
 * memakai cara lain (MJPEG, HLS, WebRTC), cukup berkas ini yang diganti selama
 * bentuk kembaliannya tetap: { perbarui, jeda, lepas }.
 *
 * Gambar diminta satu per satu, bukan lewat enam aliran yang terus terbuka:
 * peramban membatasi enam sambungan per server pada HTTP/1.1, sehingga enam
 * aliran ditambah SSE akan membuat permintaan lain menggantung.
 *
 * Tidak ada gambar yang disimpan atau dapat diunduh dari sini (K3-NF-10).
 */

import {
  BASE_URL,
  MODE_MOCK,
  TIMEOUT_MS,
  JALUR_GAMBAR_KAMERA,
  JEDA_GAMBAR_KAMERA_MS,
} from '../core/config.js';
import { mulaiSimulasi } from './kamera-simulasi.js';

/** Setelah gagal beruntun sebanyak ini, ubin ditandai terputus. */
const MAKS_GAGAL = 3;
const JEDA_SETELAH_GAGAL_MS = 3000;

function pilihSumber() {
  if (MODE_MOCK) return 'simulasi';
  return JALUR_GAMBAR_KAMERA ? 'server' : 'belum';
}

/** 'simulasi' (mock), 'server', atau 'belum' bila jalurnya belum diisi. */
export const SUMBER_GAMBAR = pilihSumber();

/**
 * @param {Element} wadah elemen [data-gambar] milik satu ubin
 * @param {{id: number|string, kode: string}} ruangan
 * @param {(keadaan: 'memuat'|'langsung'|'putus'|'belum') => void} saatKeadaan
 * @returns {{perbarui: (ruangan: object) => void, jeda: (aktif: boolean) => void, lepas: () => void}}
 */
export function pasangAliran(wadah, ruangan, saatKeadaan) {
  if (SUMBER_GAMBAR === 'simulasi') {
    const simulasi = mulaiSimulasi(wadah, ruangan);
    saatKeadaan('langsung');
    return simulasi;
  }
  if (SUMBER_GAMBAR === 'server') return mulaiDariServer(wadah, ruangan, saatKeadaan);

  saatKeadaan('belum');
  return { perbarui() {}, jeda() {}, lepas() {} };
}

function mulaiDariServer(wadah, ruangan, saatKeadaan) {
  const alamat = BASE_URL + JALUR_GAMBAR_KAMERA.replace('{id}', encodeURIComponent(ruangan.id));
  let pewaktu = null;
  let batalkan = () => {};
  let gagalBeruntun = 0;
  let berjalan = true;

  function ambil() {
    // Tab yang tidak terlihat tidak perlu membebani server.
    if (document.hidden) {
      pewaktu = setTimeout(ambil, 1000);
      return;
    }

    const gambar = document.createElement('img');
    let selesai = false;
    let batasWaktu = null;

    const akhiri = (berhasil) => {
      if (selesai) return;
      selesai = true;
      clearTimeout(batasWaktu);

      if (berhasil) {
        gagalBeruntun = 0;
        wadah.replaceChildren(gambar);
        saatKeadaan('langsung');
      } else {
        gagalBeruntun += 1;
        if (gagalBeruntun >= MAKS_GAGAL) saatKeadaan('putus');
      }
      pewaktu = setTimeout(ambil, berhasil ? JEDA_GAMBAR_KAMERA_MS : JEDA_SETELAH_GAGAL_MS);
    };

    batasWaktu = setTimeout(() => akhiri(false), TIMEOUT_MS);
    batalkan = () => {
      selesai = true;
      clearTimeout(batasWaktu);
    };
    gambar.addEventListener('load', () => akhiri(true));
    gambar.addEventListener('error', () => akhiri(false));
    gambar.alt = `Gambar kamera ${ruangan.kode}`;
    gambar.src = `${alamat}?t=${Date.now()}`;
  }

  function berhenti() {
    berjalan = false;
    clearTimeout(pewaktu);
    batalkan();
  }

  saatKeadaan('memuat');
  ambil();

  return {
    perbarui() {},
    // Saat dijeda, gambar terakhir dibiarkan terpasang.
    jeda(aktif) {
      if (aktif) {
        berhenti();
      } else if (!berjalan) {
        berjalan = true;
        ambil();
      }
    },
    lepas() {
      berhenti();
      wadah.replaceChildren();
    },
  };
}
