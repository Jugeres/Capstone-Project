/**
 * Penghubung antara data dari API dan HTML buatan desain.
 *
 * Kontrak penanda dengan desain (lihat docs/frontend-kontrak-penanda.md):
 *   data-bind="nama_field"   → diisi teksnya
 *   data-list="ruangan"      → wadah daftar, isinya digandakan dari <template>
 *   data-action="nama-aksi"  → tombol/tautan yang memicu perbuatan
 *   kelas is-nyala | is-mati | is-manual | is-menunggu | is-offline → status
 *
 * Aturan keamanan yang tidak boleh dilanggar: pengisian SELALU memakai
 * textContent, tidak pernah innerHTML. Dengan begitu data dari server tidak
 * mungkin ditafsirkan sebagai HTML, apa pun isinya.
 */

/** Daftar kelas status; dipakai setStatus agar tidak ada sisa kelas lama. */
const KELAS_STATUS = ['is-nyala', 'is-mati', 'is-manual', 'is-menunggu', 'is-offline'];

/**
 * Mengisi semua elemen ber-data-bind di dalam akar.
 * Kunci yang tidak ada di objek data sengaja dilewati, bukan dikosongkan,
 * supaya pengisian sebagian tidak menghapus teks yang sudah benar.
 *
 * @param {ParentNode} akar elemen induk, misalnya document atau satu kartu
 * @param {Record<string, unknown>} data
 */
export function isi(akar, data) {
  if (!akar || !data) return;
  for (const elemen of akar.querySelectorAll('[data-bind]')) {
    const kunci = elemen.getAttribute('data-bind');
    if (!Object.prototype.hasOwnProperty.call(data, kunci)) continue;
    const nilai = data[kunci];
    // Selalu textContent — lihat catatan keamanan di atas.
    elemen.textContent = nilai === null || nilai === undefined ? '' : String(nilai);
  }
}

/**
 * Mengisi wadah daftar dengan menggandakan sebuah <template>.
 *
 * @param {ParentNode} akar
 * @param {string} namaDaftar nilai atribut data-list, misalnya "ruangan"
 * @param {Array<Record<string, unknown>>} baris
 * @param {object} opsi
 * @param {string} opsi.idTemplate id elemen <template>, misalnya "tpl-kartu-ruangan"
 * @param {(elemen: Element, data: Record<string, unknown>) => void} [opsi.setelahIsi]
 *        dipanggil untuk tiap baris setelah data-bind terisi, untuk kelas status
 *        atau atribut tambahan
 * @returns {number} jumlah baris yang berhasil dipasang
 */
export function isiDaftar(akar, namaDaftar, baris, opsi) {
  const wadah = akar.querySelector(`[data-list="${namaDaftar}"]`);
  const template = akar.querySelector(`#${opsi.idTemplate}`)
    ?? document.getElementById(opsi.idTemplate);

  // Penanda yang hilang dilaporkan jelas supaya bisa dicatat sebagai
  // permintaan ke desain, bukan gagal diam-diam.
  if (!wadah) {
    throw new Error(`Penanda data-list="${namaDaftar}" tidak ditemukan di halaman ini.`);
  }
  if (!template) {
    throw new Error(`Template #${opsi.idTemplate} tidak ditemukan di halaman ini.`);
  }

  wadah.textContent = ''; // mengosongkan tanpa innerHTML
  const kumpulan = document.createDocumentFragment();

  for (const data of baris) {
    const salinan = template.content.cloneNode(true);
    const elemen = salinan.firstElementChild;
    isi(salinan, data);
    if (elemen && typeof opsi.setelahIsi === 'function') opsi.setelahIsi(elemen, data);
    kumpulan.appendChild(salinan);
  }

  wadah.appendChild(kumpulan);
  return baris.length;
}

/**
 * Memasang satu pendengar di akar untuk semua data-action (event delegation).
 *
 * Dipakai satu pendengar, bukan satu per tombol, karena isi daftar diganti
 * setiap kali data baru masuk dari SSE — pendengar per tombol akan ikut hilang
 * dan harus dipasang ulang terus-menerus.
 *
 * @param {Element|Document} akar
 * @param {Record<string, (konteks: {elemen: Element, peristiwa: Event}) => void>} peta
 * @returns {() => void} pemanggilan untuk melepas pendengar
 */
export function pasangAksi(akar, peta) {
  function tangani(peristiwa) {
    const elemen = peristiwa.target.closest('[data-action]');
    if (!elemen || !akar.contains(elemen)) return;

    const nama = elemen.getAttribute('data-action');
    const fungsi = peta[nama];
    if (!fungsi) return; // aksi milik demo.js atau aksi tahap berikutnya

    // Tautan <a href="#"> dari desain tidak boleh membuat halaman melompat.
    if (elemen.tagName === 'A') peristiwa.preventDefault();
    /*
     * Yang diperiksa NILAI atributnya, bukan keberadaannya.
     *
     * `aria-disabled="false"` adalah penulisan yang sah dan artinya "aktif".
     * Sewaktu di sini memakai hasAttribute, setiap elemen yang pernah ditandai
     * lalu diaktifkan kembali ikut mati selamanya — itulah yang membuat tombol
     * Unduh PDF dan XLSX pada S04 tidak pernah bisa ditekan, karena
     * `aturTombolEkspor` menulis `String(!aktif)`, yakni "false", saat data ada.
     */
    if (elemen.getAttribute('aria-disabled') === 'true' || elemen.disabled) return;

    fungsi({ elemen, peristiwa });
  }

  akar.addEventListener('click', tangani);
  return () => akar.removeEventListener('click', tangani);
}

/**
 * Mengganti kelas status sebuah elemen, memastikan hanya satu yang menempel.
 * @param {Element} elemen
 * @param {'is-nyala'|'is-mati'|'is-manual'|'is-menunggu'|'is-offline'} status
 */
export function setStatus(elemen, status) {
  if (!elemen) return;
  elemen.classList.remove(...KELAS_STATUS);
  if (status) elemen.classList.add(status);
}

/**
 * Memberi warna pada lencana di satu baris daftar.
 *
 * Nadanya ditentukan halaman yang tahu arti datanya, bukan ditebak dari teks.
 * Teksnya tetap tampil, jadi warna tidak pernah menjadi satu-satunya pembeda
 * (K3-UI-04). Bentuknya cocok untuk opsi `setelahIsi` pada isiDaftar().
 *
 * @param {Element} elemen
 * @param {{nada?: 'baik'|'buruk'|'waspada'|'netral'}} data
 */
export function beriNada(elemen, data) {
  const lencana = elemen.querySelector('.lencana');
  if (lencana && data.nada) lencana.setAttribute('data-nada', data.nada);
}

/**
 * Menonaktifkan tombol selama permintaan berjalan, lalu mengaktifkannya lagi.
 * Mencegah klik ganda yang akan mengirim dua perintah ke perangkat.
 *
 * Isi tombol sengaja tidak disentuh: menulis ulang textContent akan menghapus
 * ikon di dalamnya.
 *
 * @param {HTMLButtonElement|Element} tombol
 * @returns {() => void} pemanggilan untuk mengaktifkan kembali
 */
export function kunciSelamaProses(tombol) {
  if (!tombol) return () => {};
  tombol.setAttribute('aria-busy', 'true');
  if ('disabled' in tombol) tombol.disabled = true;
  else tombol.setAttribute('aria-disabled', 'true');

  return function buka() {
    tombol.removeAttribute('aria-busy');
    if ('disabled' in tombol) tombol.disabled = false;
    else tombol.removeAttribute('aria-disabled');
  };
}
