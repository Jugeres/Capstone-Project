/**
 * Penyimpan keadaan kecil dengan pola langganan (publish–subscribe).
 *
 * Alasan modul ini ada: satu halaman bisa punya beberapa bagian yang membaca
 * data yang sama — kartu ruangan, banner gangguan, hitung mundur mode tahan,
 * dan penghitung kosong. Data itu masuk dari dua sumber berbeda (SSE dan
 * polling cadangan). Tanpa satu tempat penyimpanan, tiap bagian akan menyimpan
 * salinan sendiri dan gampang tidak sinkron.
 *
 * Sengaja dibuat sederhana: tidak ada immutability, tidak ada reducer.
 */

/**
 * Membuat satu penyimpan.
 * @template T
 * @param {T} nilaiAwal
 */
export function buatPenyimpan(nilaiAwal) {
  let nilai = nilaiAwal;
  const pendengar = new Set();

  return {
    /** Membaca isi saat ini. */
    baca() {
      return nilai;
    },

    /**
     * Menimpa isi, lalu memberi tahu semua pendengar.
     * @param {Partial<T>|T} perubahan bila objek, digabung; selain itu menimpa
     */
    tulis(perubahan) {
      if (
        perubahan !== null &&
        typeof perubahan === 'object' &&
        !Array.isArray(perubahan) &&
        nilai !== null &&
        typeof nilai === 'object' &&
        !Array.isArray(nilai)
      ) {
        nilai = { ...nilai, ...perubahan };
      } else {
        nilai = perubahan;
      }
      for (const fungsi of pendengar) fungsi(nilai);
    },

    /**
     * Mendaftar untuk diberi tahu setiap kali isi berubah.
     * Pendengar langsung dipanggil sekali dengan isi saat ini supaya tampilan
     * tidak perlu menunggu perubahan berikutnya.
     * @param {(nilai: T) => void} fungsi
     * @returns {() => void} pemanggilan untuk berhenti mendengarkan
     */
    dengar(fungsi) {
      pendengar.add(fungsi);
      fungsi(nilai);
      return () => pendengar.delete(fungsi);
    },
  };
}

/** Keadaan bersama satu halaman. Diisi oleh guard.js, sse.js, dan halaman. */
export const penyimpanSesi = buatPenyimpan(null); // { nama, peran } atau null
export const penyimpanRuangan = buatPenyimpan([]); // array status ruangan (API-03)
export const penyimpanGangguan = buatPenyimpan([]); // notifikasi aktif (API-09)
export const penyimpanKoneksi = buatPenyimpan({ tersambung: false, caraPembaruan: 'belum' });
