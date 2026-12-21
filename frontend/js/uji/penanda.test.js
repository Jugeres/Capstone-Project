/**
 * Uji kontrak penanda halaman.
 *
 * Memeriksa bahwa setiap halaman memuat penanda yang dibutuhkan berkas JS-nya,
 * dan bahwa berkas JS yang dirujuk memang ada. Tanpa ini, penanda yang hilang
 * baru ketahuan saat halaman dibuka dan gagal diam-diam.
 *
 * Berlaku untuk halaman final di frontend/pages/. Folder _kerangka/ sudah
 * dihapus setelah semua halaman final masuk.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const folderUji = path.dirname(fileURLToPath(import.meta.url));
const AKAR = path.resolve(folderUji, '..', '..', '..');
const HALAMAN = path.join(AKAR, 'frontend', 'pages');

/** Penanda yang wajib ada di semua halaman dalam (semua kecuali S01 Masuk). */
const WAJIB_HALAMAN_DALAM = [
  'data-bind="nama_pengguna"',
  'data-bind="peran_pengguna"',
  'data-action="keluar"',
  'id="isi-utama"',
];

const HALAMAN_DALAM = [
  'beranda', 'kamera', 'ruangan', 'laporan', 'notifikasi',
  'pengaturan', 'akun', 'log', 'profil',
];

function baca(namaBerkas) {
  return fs.readFileSync(path.join(HALAMAN, namaBerkas), 'utf8');
}

test('sepuluh halaman final ada', () => {
  for (const nama of [...HALAMAN_DALAM, 'login']) {
    const berkas = path.join(HALAMAN, `${nama}.html`);
    assert.ok(fs.existsSync(berkas), `halaman ${nama}.html tidak ditemukan`);
  }
});

test('halaman dalam memuat penanda identitas dan tombol keluar', () => {
  for (const nama of HALAMAN_DALAM) {
    const isi = baca(`${nama}.html`);
    for (const penanda of WAJIB_HALAMAN_DALAM) {
      assert.ok(isi.includes(penanda), `${nama}.html kehilangan penanda ${penanda}`);
    }
  }
});

test('setiap halaman memuat tema.js sebelum CSS dan punya tombol mode', () => {
  for (const nama of [...HALAMAN_DALAM, 'login']) {
    const isi = baca(`${nama}.html`);
    const skrip = isi.indexOf('<script src="../js/tema.js"></script>');
    // Sesudah CSS atau sebagai module, halaman gelap akan berkedip putih dulu.
    assert.ok(skrip > 0 && skrip < isi.indexOf('<link rel="stylesheet"'), `${nama}.html: letak tema.js`);
    assert.ok(isi.includes('data-action="ganti-tema"'), `${nama}.html kehilangan tombol mode`);
  }
});

test('menu Kamera ada di setiap halaman dalam', () => {
  for (const nama of HALAMAN_DALAM) {
    assert.ok(baca(`${nama}.html`).includes('<a href="kamera.html" class="tautan-nav'), `${nama}.html`);
  }
});

test('halaman kamera tidak menawarkan rekam atau unduh gambar (K3-NF-10)', () => {
  const berkas = [
    path.join(HALAMAN, 'kamera.html'),
    ...['pages/kamera.js', 'ui/aliran-kamera.js', 'ui/kamera-simulasi.js']
      .map((nama) => path.join(AKAR, 'frontend', 'js', nama)),
  ];
  for (const satu of berkas) {
    const kode = fs.readFileSync(satu, 'utf8');
    assert.ok(!/MediaRecorder|toDataURL|toBlob|captureStream|\sdownload[=>\s]/.test(kode), path.basename(satu));
  }
});

test('halaman masuk memuat penanda formulirnya sendiri', () => {
  const isi = baca('login.html');
  for (const penanda of [
    'id="form-masuk"',
    'id="nama-pengguna"',
    'id="kata-sandi"',
    'data-action="masuk"',
    'data-bind="pesan_galat"',
  ]) {
    assert.ok(isi.includes(penanda), `login.html kehilangan penanda ${penanda}`);
  }
});

test('beranda memuat wadah daftar beserta templatenya', () => {
  const isi = baca('beranda.html');
  assert.ok(isi.includes('data-list="ruangan"'), 'wadah data-list="ruangan" tidak ada');
  assert.ok(isi.includes('id="tpl-kartu-ruangan"'), 'template #tpl-kartu-ruangan tidak ada');

  // Field yang dibutuhkan kartu ruangan pada Tahap 3.
  for (const field of [
    'kode_ruangan', 'status_ruangan', 'jumlah_orang', 'status_lampu',
    'status_ac_1', 'status_ac_2', 'status_kamera', 'daya_w',
    'status_kendali', 'penghitung_kosong', 'diperbarui',
  ]) {
    assert.ok(isi.includes(`data-bind="${field}"`), `kartu ruangan kehilangan ${field}`);
  }
});

test('setiap halaman merujuk berkas skrip yang benar-benar ada', () => {
  for (const nama of [...HALAMAN_DALAM, 'login']) {
    const isi = baca(`${nama}.html`);
    const cocok = isi.match(/<script type="module" src="([^"]+)"><\/script>/);
    assert.ok(cocok, `${nama}.html tidak memuat <script type="module">`);

    const berkasSkrip = path.resolve(HALAMAN, cocok[1]);
    assert.ok(
      fs.existsSync(berkasSkrip),
      `${nama}.html merujuk ${cocok[1]} yang tidak ada di ${path.relative(AKAR, berkasSkrip)}`,
    );
  }
});

/**
 * Membuang komentar blok dan komentar baris dari kode sumber.
 *
 * Diperlukan karena beberapa berkas MENYEBUT nama opsi di dalam komentar untuk
 * menjelaskan mengapa opsi itu justru tidak dipakai (lihat pages/log.js).
 * Tanpa pembuangan ini, penjelasannya sendiri yang menggagalkan pemindaian.
 */
function tanpaKomentar(kode) {
  return kode.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

test('halaman khusus Operator hanya S08 Akun Pengguna', () => {
  // Tabel 2.29: selain akun pengguna, Pengelola BAU berhak membaca semuanya.
  const berkasPages = path.join(AKAR, 'frontend', 'js', 'pages');
  const pakaiPerluOperator = fs
    .readdirSync(berkasPages)
    .filter((berkas) =>
      // Yang dicari pemakaian sungguhan, yaitu opsi `perluOperator: true` pada
      // pemanggilan lindungi() — bukan sekadar kemunculan katanya.
      /perluOperator\s*:/.test(tanpaKomentar(fs.readFileSync(path.join(berkasPages, berkas), 'utf8'))),
    );

  assert.deepEqual(
    pakaiPerluOperator,
    ['akun.js'],
    'hanya akun.js yang boleh memakai perluOperator (lihat Tabel 2.29)',
  );
});

/* ───────────────────── Penanda per layar (Tahap 4) ───────────────────── */

/** Penanda yang dibutuhkan berkas JS tiap layar. Sumber: docs/frontend-kontrak-penanda.md */
const PENANDA_PER_LAYAR = {
  laporan: [
    'id="tanggal-dari"', 'id="tanggal-sampai"', 'id="filter-ruangan"',
    'data-action="muat-laporan"', 'data-action="unduh-pdf"', 'data-action="unduh-xlsx"',
    'id="galat-rentang"', 'data-bind="galat_rentang"',
    'data-bind="konsumsi_kwh"', 'data-bind="jam_nyala"',
    'data-bind="hemat_kwh"', 'data-bind="hemat_rp"', 'data-bind="tarif_rp"',
    'data-bind="keadaan_kosong"',
    'id="grafik-harian"', 'id="grafik-ruangan"',
    'data-list="laporan_harian"', 'id="tpl-baris-harian"',
    'data-list="laporan_ruangan"', 'id="tpl-baris-ruangan"',
  ],
  ruangan: [
    'id="ringkasan-ruangan"', 'id="grafik-riwayat"',
    'data-list="riwayat_jam"', 'id="tpl-baris-riwayat"',
    'id="dialog-konfirmasi"', 'data-bind="kode_ruangan_dialog"',
    'data-action="nyalakan"', 'data-action="matikan"', 'data-action="kembali-otomatis"',
  ],
  notifikasi: [
    'data-bind="jumlah_gangguan_aktif"', 'data-bind="keadaan_kosong"',
    'data-list="gangguan_aktif_daftar"', 'id="tpl-baris-notifikasi"',
    'data-list="gangguan_riwayat"', 'id="tpl-baris-riwayat-notifikasi"',
  ],
  beranda: ['id="dialog-konfirmasi"', 'data-bind="status_koneksi"', 'data-tautan-kamera'],
  kamera: [
    'data-list="kamera"', 'id="tpl-ubin-kamera"', 'data-gambar', 'id="panel-kamera"',
    'data-action="tampilan-semua"', 'data-action="tampilan-satu"',
    'data-action="jeda-kamera"', 'data-action="layar-penuh"', 'data-tautan-ruangan',
  ],
};

test('tiap layar memuat penanda yang dibutuhkan berkas JS-nya', () => {
  for (const [nama, daftar] of Object.entries(PENANDA_PER_LAYAR)) {
    const isi = baca(`${nama}.html`);
    for (const penanda of daftar) {
      assert.ok(isi.includes(penanda), `${nama}.html kehilangan penanda ${penanda}`);
    }
  }
});

test('dialog konfirmasi memuat keempat unsur K3-UI-05', () => {
  for (const nama of ['beranda', 'ruangan']) {
    const isi = baca(`${nama}.html`);
    assert.ok(isi.includes('data-bind="kode_ruangan_dialog"'), `${nama}: nama ruangan`);
    assert.ok(isi.includes('name="dialog_perangkat"'), `${nama}: pilihan perangkat`);
    assert.ok(isi.includes('name="dialog_aksi"'), `${nama}: pilihan tindakan`);
    for (const durasi of ['30', '60', '120']) {
      assert.ok(isi.includes(`name="dialog_durasi" value="${durasi}"`), `${nama}: durasi ${durasi}`);
    }
    assert.ok(isi.includes('data-konfirmasi-utama'), `${nama}: tombol konfirmasi`);
  }
});

/* ───────────────────── Berkas pihak ketiga ───────────────────── */

test('Chart.js dimuat lokal, tidak pernah dari CDN', () => {
  for (const nama of ['laporan', 'ruangan']) {
    const isi = baca(`${nama}.html`);
    assert.ok(
      isi.includes('src="../vendor/chart.umd.min.js"'),
      `${nama}.html harus memuat Chart.js dari frontend/vendor/`,
    );
    assert.ok(!/src="https?:\/\//.test(isi), `${nama}.html tidak boleh memuat skrip dari luar`);
  }
});

test('chart.umd.min.js utuh sesuai SHA-256 yang dicatat', async () => {
  const { createHash } = await import('node:crypto');
  const vendor = path.join(AKAR, 'frontend', 'vendor');
  const berkas = path.join(vendor, 'chart.umd.min.js');

  assert.ok(fs.existsSync(berkas), 'chart.umd.min.js tidak ada di frontend/vendor/');

  const sidikJari = createHash('sha256').update(fs.readFileSync(berkas)).digest('hex');
  const catatan = fs.readFileSync(path.join(vendor, 'CATATAN-VERSI.md'), 'utf8');

  // Berkas pihak ketiga tidak dipindai gitleaks, jadi keasliannya dijaga di sini.
  assert.ok(
    catatan.includes(sidikJari),
    `SHA-256 berkas (${sidikJari}) tidak cocok dengan yang tercatat di CATATAN-VERSI.md`,
  );
  assert.ok(catatan.includes('MIT'), 'lisensi harus tercatat');
  assert.ok(fs.existsSync(path.join(vendor, 'LICENSE-chartjs.md')), 'salinan lisensi harus ada');
});

/* ──────────── Tidak ada penanda desain yang terlupakan (Tahap 5) ──────────── */

/**
 * Penanda yang memang tidak dicari lewat namanya.
 *
 * Dibuka satu per satu dengan alasannya, supaya daftar ini tidak berubah
 * menjadi tempat pembuangan penanda yang sebenarnya lupa diisi.
 */
const DICARI_DENGAN_CARA_LAIN = {
  'konfirmasi-perintah':
    'ui/dialog.js mencari tombolnya lewat atribut [data-konfirmasi-utama], '
    + 'bukan lewat nama aksinya, karena tulisan tombol ikut berubah mengikuti pilihan.',
};

/**
 * Setiap `data-bind` dan `data-action` di halaman harus benar-benar dipakai
 * sebuah berkas JS.
 *
 * Uji ini lahir dari kejadian nyata: baris ringkasan gedung di beranda.html
 * (`ruangan_menyala`, `total_daya_kw`, `kwh_hari_ini`) sudah dirancang desain
 * dan markupnya terpasang, tetapi tidak ada satu pun skrip yang mengisinya —
 * sehingga dashboard menampilkan "–" selamanya. Lint dan uji unit tidak bisa
 * melihat hal itu, karena tidak ada kode yang salah; yang ada justru kode yang
 * TIDAK ADA. Begitu pula `lencana_gangguan` di menu Notifikasi.
 */
test('setiap penanda di halaman benar-benar diisi sebuah berkas JS', () => {
  const folderPages = path.join(AKAR, 'frontend', 'js', 'pages');
  const folderInti = path.join(AKAR, 'frontend', 'js');

  // Seluruh JS buatan sendiri, kecuali berkas uji dan milik desain.
  const kodeJs = [];
  const telusuri = (folder) => {
    for (const isi of fs.readdirSync(folder, { withFileTypes: true })) {
      const lengkap = path.join(folder, isi.name);
      if (isi.isDirectory()) {
        if (isi.name !== 'uji') telusuri(lengkap);
      } else if (isi.name.endsWith('.js') && isi.name !== 'demo.js') {
        kodeJs.push(fs.readFileSync(lengkap, 'utf8'));
      }
    }
  };
  telusuri(folderInti);
  const semuaKode = kodeJs.join('\n');
  assert.ok(fs.existsSync(folderPages), 'folder js/pages harus ada');

  const terlupakan = [];
  for (const berkas of fs.readdirSync(path.join(AKAR, 'frontend', 'pages'))) {
    // styleguide.html adalah katalog komponen desain, bukan halaman aplikasi.
    if (!berkas.endsWith('.html') || berkas === 'styleguide.html') continue;
    const html = fs.readFileSync(path.join(AKAR, 'frontend', 'pages', berkas), 'utf8');
    const penanda = [
      ...html.matchAll(/data-bind="([^"]+)"/g),
      ...html.matchAll(/data-action="([^"]+)"/g),
    ].map((cocok) => cocok[1]);

    for (const nama of new Set(penanda)) {
      if (nama in DICARI_DENGAN_CARA_LAIN) continue;
      if (!semuaKode.includes(nama)) terlupakan.push(`${berkas} → ${nama}`);
    }
  }

  assert.deepEqual(
    terlupakan,
    [],
    'Penanda ini ada di markup desain tetapi tidak pernah diisi JS mana pun, '
      + `sehingga akan tampil kosong selamanya:\n${terlupakan.join('\n')}`,
  );
});
