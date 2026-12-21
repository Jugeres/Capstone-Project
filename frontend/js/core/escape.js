/**
 * Pelolosan karakter HTML.
 *
 * Aturan utama proyek ini: data dari API ditampilkan dengan textContent
 * (lihat bind.js), sehingga tidak ada penafsiran HTML sama sekali. Modul ini
 * dipakai hanya pada kasus terpaksa, misalnya menyusun potongan markup untuk
 * tooltip. Disediakan agar tidak ada yang tergoda merangkai string HTML
 * mentah dari data server.
 */

const PETA_HTML = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Melolosi teks untuk disisipkan sebagai isi elemen.
 * @param {unknown} nilai teks apa pun; null/undefined menjadi string kosong
 * @returns {string}
 */
export function lolosHtml(nilai) {
  if (nilai === null || nilai === undefined) return '';
  return String(nilai).replace(/[&<>"']/g, (karakter) => PETA_HTML[karakter]);
}

/**
 * Melolosi teks untuk dipakai sebagai nilai atribut.
 * Selain karakter HTML, backtick ikut dilolosi karena sebagian peramban lama
 * memperlakukannya sebagai pembatas atribut.
 * @param {unknown} nilai
 * @returns {string}
 */
export function lolosAtribut(nilai) {
  return lolosHtml(nilai).replace(/`/g, '&#96;');
}
