/**
 * Pemindai aturan proyek.
 *
 * Gunanya: menjaga aturan yang mudah terlanggar diam-diam saat berkas desain
 * diperbarui. Pemeriksaan ini BACA SAJA — tidak pernah mengubah berkas milik
 * desain, hanya menggagalkan CI dan memberi tahu baris mana yang bermasalah.
 *
 * Aturan yang dijaga:
 *  1. Tidak ada <script> sebaris dan tidak ada atribut onclick dan sejenisnya,
 *     karena Content-Security-Policy yang kita minta ke Andika memakai
 *     default-src 'self' tanpa inline script.
 *  2. Tidak ada URL eksternal (CDN) di HTML dan CSS; Chart.js disimpan lokal
 *     di frontend/vendor/ (keputusan K-08, sejalan dengan K3-C-13).
 *  3. Tidak ada console.* yang tertinggal di kode buatan sendiri.
 *  4. Tidak ada kata sandi di kode selain akun peragaan mock yang ditandai.
 *  5. Penyimpanan peramban hanya boleh dipakai core/mock.js, dan hanya
 *     sessionStorage — frontend sungguhan tidak menyimpan apa pun milik sesi
 *     (K3-NF-12, keputusan D-06 dan D-36).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const folderUji = path.dirname(fileURLToPath(import.meta.url));
const AKAR = path.resolve(folderUji, '..', '..', '..'); // akar repo
const FRONTEND = path.join(AKAR, 'frontend');

/** demo.js milik Gemini; isinya tidak boleh kami ubah, jadi dikecualikan. */
const MILIK_DESAIN = ['demo.js'];

/**
 * Berkas yang tidak pernah dijalankan peramban, jadi dikecualikan dari
 * pemeriksaan yang polanya berupa nama API:
 *   - `eslint.config.js` mendaftar nama global peramban, sehingga nama API apa
 *     pun bisa muncul di sana tanpa pernah benar-benar dipanggil;
 *   - berkas di `uji/` memuat pola pencariannya sendiri — tanpa pengecualian
 *     ini, pemindai akan menemukan dirinya sendiri.
 */
function bukanKodePeramban(berkas) {
  return path.basename(berkas) === 'eslint.config.js' || berkas.includes(`${path.sep}uji${path.sep}`);
}

/** Mengumpulkan berkas berekstensi tertentu di dalam sebuah folder. */
function kumpulkan(folder, ekstensi) {
  if (!fs.existsSync(folder)) return [];
  const hasil = [];
  for (const isi of fs.readdirSync(folder, { withFileTypes: true })) {
    const lengkap = path.join(folder, isi.name);
    if (isi.isDirectory()) hasil.push(...kumpulkan(lengkap, ekstensi));
    else if (ekstensi.includes(path.extname(isi.name))) hasil.push(lengkap);
  }
  return hasil;
}

/**
 * Benarkah baris ini seluruhnya komentar?
 *
 * Dipakai oleh pemeriksaan yang polanya berupa nama API, karena berkas di
 * proyek ini kerap MENYEBUT sebuah API justru untuk menjelaskan mengapa API itu
 * tidak dipakai (lihat core/api.js baris 72). Tanpa penyaringan ini,
 * penjelasannya sendiri yang menggagalkan CI.
 *
 * Sengaja hanya baris penuh: komentar di ujung baris kode tetap diperiksa,
 * supaya kode sungguhan tidak bisa disembunyikan di baliknya.
 */
function barisKomentar(isi) {
  const rapi = isi.trim();
  return rapi.startsWith('//') || rapi.startsWith('*') || rapi.startsWith('/*');
}

/** Mencari pola di sekumpulan berkas, mengembalikan daftar "berkas:baris". */
function cari(berkasList, pola, lewati = () => false, abaikanKomentar = false) {
  const temuan = [];
  for (const berkas of berkasList) {
    if (lewati(berkas)) continue;
    const baris = fs.readFileSync(berkas, 'utf8').split('\n');
    baris.forEach((isi, nomor) => {
      if (abaikanKomentar && barisKomentar(isi)) return;
      if (pola.test(isi)) {
        temuan.push(`${path.relative(AKAR, berkas)}:${nomor + 1} → ${isi.trim().slice(0, 90)}`);
      }
      pola.lastIndex = 0;
    });
  }
  return temuan;
}

const berkasHtml = kumpulkan(path.join(FRONTEND, 'pages'), ['.html']);
const berkasCss = kumpulkan(path.join(FRONTEND, 'css'), ['.css']);
const berkasJs = kumpulkan(path.join(FRONTEND, 'js'), ['.js']);

test('ada berkas yang diperiksa', () => {
  // Pengaman: kalau jalur salah, pemindai akan "lulus" padahal tidak memeriksa apa pun.
  assert.ok(berkasHtml.length > 0, 'tidak menemukan satu pun HTML di frontend/pages');
  assert.ok(berkasJs.length > 0, 'tidak menemukan satu pun JS di frontend/js');
});

test('tidak ada <script> sebaris di HTML (syarat CSP)', () => {
  const temuan = cari(berkasHtml, /<script(?![^>]*\ssrc\s*=)[^>]*>/i);
  assert.deepEqual(temuan, [], `Skrip sebaris ditemukan:\n${temuan.join('\n')}`);
});

test('tidak ada penangan peristiwa sebaris seperti onclick', () => {
  const pola = /\s(onclick|onchange|onsubmit|oninput|onload|onerror|onfocus|onblur|onkeydown|onkeyup|onmouseover)\s*=/i;
  const temuan = cari(berkasHtml, pola);
  assert.deepEqual(temuan, [], `Penangan sebaris ditemukan:\n${temuan.join('\n')}`);
});

test('tidak ada URL eksternal atau CDN di HTML dan CSS', () => {
  const temuan = cari([...berkasHtml, ...berkasCss], /https?:\/\//i);
  assert.deepEqual(temuan, [], `URL eksternal ditemukan:\n${temuan.join('\n')}`);
});

test('tidak ada console.* yang tertinggal di kode buatan sendiri', () => {
  const temuan = cari(
    berkasJs,
    /(^|[^.\w])console\s*\.\s*(log|info|debug|warn|error|table|dir)\s*\(/,
    (berkas) => MILIK_DESAIN.includes(path.basename(berkas)),
  );
  assert.deepEqual(temuan, [], `console.* ditemukan:\n${temuan.join('\n')}`);
});

test('kata sandi hanya ada di akun peragaan mock dan ditandai jelas', () => {
  const temuan = cari(berkasJs, /kata_sandi\s*:\s*['"]/);
  for (const baris of temuan) {
    assert.ok(
      baris.includes('core/mock-data.js') || baris.includes('core\\mock-data.js'),
      `Kata sandi di luar mock-data.js: ${baris}`,
    );
    assert.ok(
      /['"]mock-/.test(baris),
      `Kata sandi mock harus berawalan "mock-" agar jelas bukan kredensial: ${baris}`,
    );
  }
});

test('tidak ada alamat IP perangkat yang tertulis di kode (K3-NF-12)', () => {
  const pola = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
  const temuan = cari([...berkasJs, ...berkasHtml], pola);
  assert.deepEqual(temuan, [], `Alamat IP ditemukan:\n${temuan.join('\n')}`);
});

test('penyimpanan peramban hanya dipakai core/mock.js (K3-NF-12)', () => {
  // Di mode sungguhan, sesi hidup di cookie HttpOnly milik backend dan frontend
  // tidak pernah memegangnya. Satu-satunya pengecualian adalah core/mock.js, yang
  // memang berperan sebagai server saat tidak ada backend. Lihat D-36.
  const temuan = cari(
    berkasJs,
    /localStorage|sessionStorage|document\.cookie/,
    bukanKodePeramban,
    true,
  );
  for (const baris of temuan) {
    assert.ok(
      baris.includes('core/mock.js') || baris.includes('core\\mock.js'),
      `Penyimpanan peramban di luar core/mock.js: ${baris}`,
    );
    assert.ok(
      !/localStorage|document\.cookie/.test(baris),
      `Hanya sessionStorage yang boleh; localStorage dan cookie bertahan melewati tab: ${baris}`,
    );
  }
});

test('aria-disabled diperiksa nilainya, bukan keberadaannya', () => {
  /*
   * `aria-disabled="false"` sah dan artinya "aktif". Memeriksa keberadaan
   * atributnya membuat elemen yang pernah ditandai lalu diaktifkan kembali mati
   * selamanya — dan diamnya sempurna: tidak ada galat, tombol hanya tidak
   * bereaksi. Begitulah tombol Unduh PDF dan XLSX pada S04 tidak pernah
   * berfungsi sampai ditemukan dengan menekannya di peramban sungguhan.
   *
   * demo.js milik desain sudah melakukannya dengan benar sejak awal.
   */
  const temuan = cari(
    berkasJs,
    /hasAttribute\(\s*['"]aria-disabled['"]\s*\)/,
    bukanKodePeramban,
    true,
  );
  assert.deepEqual(
    temuan,
    [],
    'Periksa nilainya: getAttribute(\'aria-disabled\') === \'true\'.\n'
      + temuan.join('\n'),
  );
});
