/**
 * Pemeriksaan isian di sisi peramban.
 *
 * Semua fungsi di sini murni: menerima nilai, mengembalikan hasil, tanpa
 * menyentuh DOM. Itu sebabnya bisa diuji dengan `node --test`.
 *
 * Pemeriksaan ini hanya untuk kenyamanan pengguna. Yang mengikat tetap di
 * backend (K3-NF-14); batas angkanya disalin dari CHECK basis data di
 * C300 R2 §3.2 agar keduanya tidak pernah berbeda.
 */

/**
 * @typedef {{valid: boolean, pesan: string}} Hasil
 */

/** Hasil yang lolos. */
const LOLOS = { valid: true, pesan: '' };

/**
 * Memeriksa rentang tanggal laporan (K3-F-08, K3-UI-03).
 *
 * @param {{dari: string, sampai: string}} nilai tanggal format YYYY-MM-DD
 * @returns {Hasil}
 */
export function periksaRentangTanggal({ dari, sampai }) {
  if (!dari || !sampai) {
    return { valid: false, pesan: 'Tanggal mulai dan tanggal akhir wajib diisi.' };
  }

  const awal = new Date(`${dari}T00:00:00`);
  const akhir = new Date(`${sampai}T00:00:00`);

  if (Number.isNaN(awal.getTime()) || Number.isNaN(akhir.getTime())) {
    return { valid: false, pesan: 'Tanggal tidak terbaca. Gunakan format tanggal yang tersedia.' };
  }

  // Kalimat ini diminta tersurat pada daftar pekerjaan frontend.
  if (akhir <= awal) {
    return { valid: false, pesan: 'Tanggal akhir harus setelah tanggal mulai.' };
  }

  return LOLOS;
}

/**
 * Memeriksa satu angka terhadap batas minimum dan maksimum.
 *
 * @param {unknown} nilai
 * @param {{min?: number, maks?: number}} batas
 * @param {string} label nama kolom untuk kalimat pesan
 * @returns {Hasil}
 */
export function periksaAngka(nilai, batas, label) {
  if (nilai === null || nilai === undefined || nilai === '') {
    return { valid: false, pesan: `${label} wajib diisi.` };
  }

  const bilangan = Number(nilai);
  if (!Number.isFinite(bilangan)) {
    return { valid: false, pesan: `${label} harus berupa angka.` };
  }

  const adaMin = typeof batas.min === 'number';
  const adaMaks = typeof batas.maks === 'number';

  if (adaMin && adaMaks && (bilangan < batas.min || bilangan > batas.maks)) {
    return { valid: false, pesan: `${label} harus antara ${batas.min} dan ${batas.maks}.` };
  }
  if (adaMin && bilangan < batas.min) {
    return { valid: false, pesan: `${label} tidak boleh kurang dari ${batas.min}.` };
  }
  if (adaMaks && bilangan > batas.maks) {
    return { valid: false, pesan: `${label} tidak boleh lebih dari ${batas.maks}.` };
  }

  return LOLOS;
}

/**
 * Memeriksa sekumpulan isian sekaligus.
 *
 * Mengembalikan pesan untuk tiap kolom yang bermasalah, bukan hanya yang
 * pertama. Alasannya praktis: formulir Pengaturan punya banyak kolom, dan
 * memperbaikinya satu per satu lewat satu pesan membuat Operator menyimpan
 * berulang kali.
 *
 * @param {Array<{kolom: string, hasil: Hasil}>} daftar
 * @returns {{valid: boolean, pesanPerKolom: Record<string, string>, pesanPertama: string}}
 */
export function kumpulkan(daftar) {
  const pesanPerKolom = {};
  for (const { kolom, hasil } of daftar) {
    if (!hasil.valid) pesanPerKolom[kolom] = hasil.pesan;
  }
  const kunci = Object.keys(pesanPerKolom);
  return {
    valid: kunci.length === 0,
    pesanPerKolom,
    pesanPertama: kunci.length ? pesanPerKolom[kunci[0]] : '',
  };
}

/**
 * Memeriksa bahwa sebuah nilai termasuk dalam daftar pilihan yang sah.
 *
 * Dipakai untuk kolom yang di basis data berupa CHECK IN (...), misalnya
 * `durasi_tahan_bawaan` (30, 60, 120) dan `peran`.
 *
 * @param {unknown} nilai
 * @param {Array<unknown>} pilihan
 * @param {string} label
 * @returns {Hasil}
 */
export function periksaPilihan(nilai, pilihan, label) {
  if (nilai === null || nilai === undefined || nilai === '') {
    return { valid: false, pesan: `${label} wajib dipilih.` };
  }
  // Perbandingan dilonggarkan ke teks karena nilai dari <select> selalu string,
  // sedangkan daftar pilihannya angka.
  const cocok = pilihan.some((p) => String(p) === String(nilai));
  return cocok ? LOLOS : { valid: false, pesan: `${label} harus salah satu dari: ${pilihan.join(', ')}.` };
}

/**
 * Memeriksa panjang teks.
 *
 * @param {unknown} nilai
 * @param {{min?: number, maks?: number}} batas
 * @param {string} label
 * @returns {Hasil}
 */
export function periksaTeks(nilai, batas, label) {
  const teks = String(nilai ?? '').trim();
  if (teks === '') return { valid: false, pesan: `${label} wajib diisi.` };

  if (typeof batas.min === 'number' && teks.length < batas.min) {
    return { valid: false, pesan: `${label} minimal ${batas.min} karakter.` };
  }
  if (typeof batas.maks === 'number' && teks.length > batas.maks) {
    return { valid: false, pesan: `${label} maksimal ${batas.maks} karakter.` };
  }
  return LOLOS;
}

/**
 * Memeriksa kode ruangan terhadap pola A-2xx (C300 R2 Tabel 3.2b).
 *
 * @param {unknown} nilai
 * @param {RegExp} pola
 * @returns {Hasil}
 */
export function periksaKodeRuangan(nilai, pola) {
  const teks = String(nilai ?? '').trim().toUpperCase();
  if (teks === '') return { valid: false, pesan: 'Kode ruangan wajib diisi.' };
  return pola.test(teks)
    ? LOLOS
    : { valid: false, pesan: 'Kode ruangan harus berpola A-2xx, misalnya A-207.' };
}

/**
 * Memeriksa formulir ganti kata sandi.
 *
 * Yang diperiksa di sini hanya hal yang bisa dilihat peramban: kolom terisi,
 * panjang cukup, dan ketikan ulang cocok. Kebenaran kata sandi lama hanya bisa
 * diputuskan backend, dan jawabannya ditunggu sebagai galat 401.
 *
 * @param {{lama: string, baru: string, ulangi: string}} nilai
 * @param {number} panjangMin
 * @returns {Hasil}
 */
export function periksaGantiSandi({ lama, baru, ulangi }, panjangMin) {
  if (!lama) return { valid: false, pesan: 'Kata sandi saat ini wajib diisi.' };
  if (!baru) return { valid: false, pesan: 'Kata sandi baru wajib diisi.' };

  if (baru.length < panjangMin) {
    return { valid: false, pesan: `Kata sandi baru minimal ${panjangMin} karakter.` };
  }
  if (baru === lama) {
    return { valid: false, pesan: 'Kata sandi baru harus berbeda dari kata sandi saat ini.' };
  }
  if (baru !== ulangi) {
    return { valid: false, pesan: 'Ketikan ulang kata sandi baru tidak sama.' };
  }
  return LOLOS;
}

/**
 * Menyusun ringkasan perubahan "lama → baru".
 *
 * Dipakai layar Pengaturan untuk menunjukkan apa yang benar-benar berubah
 * setelah menyimpan. Gunanya bukan hiasan: K3-F-12 mewajibkan setiap perubahan
 * parameter tercatat, dan Operator perlu melihat bahwa yang tercatat memang
 * yang dia maksud. Backend mengembalikan `lama` dan `baru` pada API-10/API-11,
 * jadi ringkasan ini memakai jawaban server, bukan tebakan formulir.
 *
 * Kolom yang nilainya tidak berubah sengaja dibuang.
 *
 * @param {Record<string, unknown>} lama
 * @param {Record<string, unknown>} baru
 * @param {Record<string, string>} label nama kolom yang enak dibaca
 * @returns {Array<{label: string, lama: string, baru: string}>}
 */
export function ringkasPerubahan(lama, baru, label = {}) {
  const hasil = [];
  for (const kunci of Object.keys(baru ?? {})) {
    const sebelum = lama?.[kunci];
    const sesudah = baru[kunci];
    if (String(sebelum) === String(sesudah)) continue;
    hasil.push({
      label: label[kunci] ?? kunci,
      lama: sebelum === undefined || sebelum === null ? '–' : String(sebelum),
      baru: sesudah === undefined || sesudah === null ? '–' : String(sesudah),
    });
  }
  return hasil;
}
