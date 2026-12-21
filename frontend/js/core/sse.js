/**
 * Lapisan data langsung (realtime).
 *
 * Keputusan K-09 C300 R2: pembaruan status memakai Server-Sent Events melalui
 * API-14 `GET /api/v1/stream`. K3-NF-04 menuntut perubahan status tampil
 * ≤ 10 detik.
 *
 * Tiga hal yang ditangani berkas ini:
 *   1. Sambung ulang otomatis dengan jeda bertambah bertahap.
 *   2. Pengawas diam (watchdog): koneksi bisa mati tanpa memicu peristiwa error,
 *      jadi bila tidak ada kabar dalam 15 detik, koneksi dianggap mati. Inilah
 *      sebabnya backend diminta mengirim event `detak` berkala.
 *   3. Jalur cadangan: bila SSE gagal terus, beralih ke polling API-03 tiap
 *      10 detik supaya K3-NF-04 tetap terpenuhi.
 *
 * Di mode mock, `EventSource` tidak bisa dipakai karena ia mewajibkan server.
 * Sebagai gantinya dipakai pemancar berbasis pewaktu dari mock.js yang
 * mengeluarkan objek dengan bentuk persis sama, sehingga berkas ini tidak perlu
 * tahu sedang memakai yang mana.
 */

import {
  BASE_URL,
  MODE_MOCK,
  POLLING_MS,
  JEDA_SAMBUNG_ULANG_MS,
} from './config.js';
import * as api from './api.js';
import { langgananMock } from './mock.js';

/** Batas diam sebelum koneksi dianggap mati. Lihat permintaan `detak` ke backend. */
const BATAS_DIAM_KONEKSI_MS = 15000;

/** Selang mencoba kembali ke SSE setelah jatuh ke polling. */
const COBA_SSE_LAGI_MS = 60000;

/** Keadaan koneksi yang dilaporkan ke tampilan. */
export const KONEKSI = {
  tersambung: 'tersambung',
  terputus: 'terputus',
  cadangan: 'cadangan',
};

/** Kalimat untuk tiap keadaan (K3-UI-04: teks, bukan hanya warna). */
export const TEKS_KONEKSI = {
  [KONEKSI.tersambung]: 'Data langsung aktif',
  [KONEKSI.terputus]: 'Koneksi terputus, mencoba lagi…',
  [KONEKSI.cadangan]: 'Memuat ulang tiap 10 detik',
};

/**
 * Menyalakan aliran data langsung.
 *
 * @param {object} penangan
 * @param {(ruangan: Array<object>) => void} penangan.saatStatus
 * @param {(gangguan: Array<object>) => void} [penangan.saatGangguan]
 * @param {(keadaan: string) => void} [penangan.saatKoneksi]
 * @returns {() => void} pemanggilan untuk menghentikan semuanya
 */
export function mulaiRealtime({ saatStatus, saatGangguan, saatKoneksi }) {
  let sumber = null; // EventSource
  let lepasMock = null;
  let pewaktuSambungUlang = null;
  let pewaktuPengawas = null;
  let pewaktuPolling = null;
  let pewaktuCobaSse = null;
  let percobaan = 0;
  let berhenti = false;

  const laporKoneksi = (keadaan) => {
    if (typeof saatKoneksi === 'function') saatKoneksi(keadaan);
  };

  /** Membersihkan seluruh pewaktu dan koneksi yang sedang hidup. */
  function bersihkan() {
    if (sumber) { sumber.close(); sumber = null; }
    if (lepasMock) { lepasMock(); lepasMock = null; }
    for (const pewaktu of [pewaktuSambungUlang, pewaktuPengawas, pewaktuPolling, pewaktuCobaSse]) {
      if (pewaktu) clearTimeout(pewaktu);
    }
    if (pewaktuPolling) clearInterval(pewaktuPolling);
    pewaktuSambungUlang = pewaktuPengawas = pewaktuPolling = pewaktuCobaSse = null;
  }

  /** Menyalakan ulang pengawas diam setiap kali ada kabar masuk. */
  function aturUlangPengawas() {
    if (pewaktuPengawas) clearTimeout(pewaktuPengawas);
    pewaktuPengawas = setTimeout(() => {
      // Tidak ada kabar sama sekali: anggap koneksi mati walau tanpa error.
      sambungUlang();
    }, BATAS_DIAM_KONEKSI_MS);
  }

  /** Menyalurkan satu peristiwa ke penangan yang sesuai. */
  function terimaPeristiwa({ jenis, data }) {
    aturUlangPengawas();
    percobaan = 0;
    laporKoneksi(KONEKSI.tersambung);

    if (jenis === 'status' && typeof saatStatus === 'function') saatStatus(data);
    else if (jenis === 'gangguan' && typeof saatGangguan === 'function') saatGangguan(data);
    // 'detak' tidak membawa data; cukup menyegarkan pengawas di atas.
  }

  /** Menjadwalkan sambung ulang dengan jeda bertambah, lalu jatuh ke polling. */
  function sambungUlang() {
    if (berhenti) return;
    bersihkan();

    if (percobaan >= JEDA_SAMBUNG_ULANG_MS.length) {
      mulaiPolling();
      return;
    }

    const jeda = JEDA_SAMBUNG_ULANG_MS[percobaan];
    percobaan += 1;
    laporKoneksi(KONEKSI.terputus);
    pewaktuSambungUlang = setTimeout(sambung, jeda);
  }

  /** Jalur cadangan: menarik data sendiri lewat API-03 dan API-09. */
  function mulaiPolling() {
    if (berhenti) return;
    laporKoneksi(KONEKSI.cadangan);

    async function tarik() {
      try {
        const ruangan = await api.daftarRuangan();
        if (typeof saatStatus === 'function') saatStatus(ruangan);
        if (typeof saatGangguan === 'function') {
          const notifikasi = await api.notifikasi();
          saatGangguan(notifikasi.aktif ?? []);
        }
      } catch {
        // Dibiarkan: tarikan berikutnya akan mencoba lagi. Keadaan koneksi
        // sudah ditandai 'cadangan', jadi pengguna tahu datanya tidak langsung.
      }
    }

    tarik();
    pewaktuPolling = setInterval(tarik, POLLING_MS);

    // Tetap sesekali mencoba kembali ke SSE agar tidak terkunci di polling.
    pewaktuCobaSse = setTimeout(() => {
      percobaan = 0;
      sambung();
    }, COBA_SSE_LAGI_MS);
  }

  /** Membuka koneksi, lewat mock atau lewat EventSource sungguhan. */
  function sambung() {
    if (berhenti) return;
    bersihkan();

    if (MODE_MOCK) {
      lepasMock = langgananMock(terimaPeristiwa);
      laporKoneksi(KONEKSI.tersambung);
      aturUlangPengawas();
      return;
    }

    try {
      sumber = new EventSource(`${BASE_URL}/stream`);
    } catch {
      // Peramban tanpa EventSource, atau alamat yang ditolak sejak awal.
      // Diperlakukan sama seperti koneksi gagal, bukan dibiarkan melempar
      // dan mematikan seluruh halaman.
      sambungUlang();
      return;
    }

    sumber.addEventListener('open', () => {
      percobaan = 0;
      laporKoneksi(KONEKSI.tersambung);
      aturUlangPengawas();
    });

    for (const jenis of ['status', 'gangguan', 'detak']) {
      sumber.addEventListener(jenis, (peristiwa) => {
        let data = null;
        try {
          data = peristiwa.data ? JSON.parse(peristiwa.data) : null;
        } catch {
          // Data rusak tidak boleh menjatuhkan koneksi; lewati saja.
          return;
        }
        terimaPeristiwa({ jenis, data });
      });
    }

    sumber.addEventListener('error', () => {
      // EventSource punya sambung-ulang bawaan, tetapi tanpa jeda bertahap dan
      // tanpa jalur cadangan. Karena itu dikelola sendiri di sini.
      sambungUlang();
    });
  }

  sambung();

  return function hentikan() {
    berhenti = true;
    bersihkan();
  };
}
