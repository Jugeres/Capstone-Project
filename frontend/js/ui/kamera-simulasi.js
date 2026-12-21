/**
 * Gambar kamera tiruan untuk mode mock.
 *
 * Yang digambar ruang kelas tiga dimensi sederhana, dilihat dari belakang atas
 * seperti letak CCTV. Tidak ada foto atau video orang sungguhan. Jumlah orang
 * dan lampunya mengikuti data ruangan yang sama dengan kartu Beranda.
 *
 * Satuan ruangan dalam meter: x ke kanan, y ke atas, z ke arah papan tulis.
 */

const LEBAR = 960;
const TINGGI = 540;
const FOKUS = 590;
const RUANG = { kiri: -4, kanan: 4, atas: 3.2, depan: 11 };
const JEDA_GAMBAR_MS = 80;
const JEDA_TANPA_GERAK_MS = 2000;

const BARIS_Z = [2.9, 4.4, 5.9, 7.3, 8.6];
const KOLOM_X = [-3.3, -2.5, -1.7, -0.9, 0.9, 1.7, 2.5, 3.3];

const WARNA_BAJU = [
  '#3d5a73', '#7b3f45', '#c9c4b8', '#4d6b57', '#8a7350',
  '#59526f', '#a9b4bd', '#2f3a44', '#b98b7a', '#6d8291',
];
const WARNA_RAMBUT = ['#1d1a19', '#2a211d', '#17171a'];

/** Angka 0..1 yang selalu sama untuk masukan yang sama. */
function acak(a, b) {
  const x = Math.sin(a * 91.7 + b * 47.3) * 43758.5453;
  return x - Math.floor(x);
}

/* Semua simulasi memakai satu putaran gambar; peramban menghentikannya sendiri
   di tab yang tersembunyi. */
const penggambar = new Set();
let putaran = null;
let gambarTerakhir = 0;

function putar(sekarang) {
  putaran = penggambar.size > 0 ? requestAnimationFrame(putar) : null;
  const tanpaGerak = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (sekarang - gambarTerakhir < (tanpaGerak ? JEDA_TANPA_GERAK_MS : JEDA_GAMBAR_MS)) return;
  gambarTerakhir = sekarang;
  for (const gambar of penggambar) gambar(sekarang / 1000);
}

function daftarkan(gambar) {
  penggambar.add(gambar);
  if (putaran === null) putaran = requestAnimationFrame(putar);
}

/** Bintik halus khas sensor kamera; dibuat sekali, dipakai semua ubin. */
let bintik = null;
function ambilBintik() {
  if (bintik) return bintik;
  bintik = document.createElement('canvas');
  bintik.width = 256;
  bintik.height = 256;
  const ktx = bintik.getContext('2d');
  const isian = ktx.createImageData(256, 256);
  for (let i = 0; i < isian.data.length; i += 4) {
    isian.data.fill(Math.random() * 255, i, i + 3);
    isian.data[i + 3] = 20;
  }
  ktx.putImageData(isian, 0, 0);
  return bintik;
}

/** Tiap kamera dipasang di sudut yang sedikit berbeda. */
function buatKamera(id) {
  const sisi = id % 2 === 0 ? 1 : -1;
  const x = sisi * (1.6 + acak(id, 1) * 1.5);
  const putarDatar = -sisi * (0.12 + acak(id, 2) * 0.1);
  const tunduk = 0.27 + acak(id, 3) * 0.05;
  const cosD = Math.cos(putarDatar);
  const sinD = Math.sin(putarDatar);
  const cosT = Math.cos(tunduk);
  const sinT = Math.sin(tunduk);

  /** Titik ruangan ke ruang pandang kamera. */
  const pandang = ([px, py, pz]) => {
    const dx = px - x;
    const dy = py - 2.85;
    const dz = pz - 0.2;
    const maju = dx * sinD + dz * cosD;
    return [dx * cosD - dz * sinD, dy * cosT + maju * sinT, maju * cosT - dy * sinT];
  };
  const kePiksel = ([a, b, c]) => [LEBAR / 2 + (FOKUS * a) / c, TINGGI / 2 - (FOKUS * b) / c];

  return {
    /** Posisi piksel dan skala (piksel per meter) di titik itu. */
    titik(posisi) {
      const v = pandang(posisi);
      const [px, py] = kePiksel(v);
      return { x: px, y: py, skala: FOKUS / v[2] };
    },
    /** Bidang datar; bagian di belakang kamera dipotong lebih dulu. */
    bidang(ktx, sudut, isian) {
      const v = sudut.map(pandang);
      const terlihat = [];
      const dekat = 0.15;
      v.forEach((kini, i) => {
        const lalu = v[(i + v.length - 1) % v.length];
        if ((kini[2] > dekat) !== (lalu[2] > dekat)) {
          const r = (dekat - lalu[2]) / (kini[2] - lalu[2]);
          terlihat.push([
            lalu[0] + (kini[0] - lalu[0]) * r,
            lalu[1] + (kini[1] - lalu[1]) * r,
            dekat,
          ]);
        }
        if (kini[2] > dekat) terlihat.push(kini);
      });
      if (terlihat.length < 3) return;
      ktx.beginPath();
      for (const satu of terlihat) ktx.lineTo(...kePiksel(satu));
      ktx.closePath();
      ktx.fillStyle = isian;
      ktx.fill();
    },
  };
}

/* Bidang di dinding depan (z tetap), dinding samping (x tetap), dan mendatar (y tetap). */
const hadap = (x1, x2, y1, y2, z) => [[x1, y1, z], [x2, y1, z], [x2, y2, z], [x1, y2, z]];
const samping = (x, z1, z2, y1, y2) => [[x, y1, z1], [x, y1, z2], [x, y2, z2], [x, y2, z1]];
const datar = (x1, x2, z1, z2, y) => [[x1, y, z1], [x2, y, z1], [x2, y, z2], [x1, y, z2]];

function gradien(ktx, dari, ke, atas = 0, bawah = TINGGI) {
  const hasil = ktx.createLinearGradient(0, atas, 0, bawah);
  hasil.addColorStop(0, dari);
  hasil.addColorStop(1, ke);
  return hasil;
}

/** Ruangan tanpa bangku; cukup digambar ulang saat lampu, AC, atau siang berganti. */
function gambarRuang(ktx, kamera, { lampu, ac, siang }) {
  const { kiri, kanan, atas, depan } = RUANG;
  const bidang = (sudut, isian) => kamera.bidang(ktx, sudut, isian);

  bidang(datar(kiri, kanan, 0, depan, 0), gradien(ktx, '#a8a294', '#827c70', 200));
  bidang(datar(kiri, kanan, 0, depan, atas), lampu ? '#dfe0da' : '#b9bab4');
  bidang(samping(kiri, 0, depan, 0, atas), gradien(ktx, '#c8c9c1', '#a9aaa2'));
  bidang(samping(kanan, 0, depan, 0, atas), gradien(ktx, '#c1c2ba', '#a3a49c'));
  bidang(hadap(kiri, kanan, 0, atas, depan), gradien(ktx, '#dbdcd4', '#c2c3ba', 60, 260));

  // Garis lantai keramik
  ktx.globalAlpha = 0.16;
  for (let x = kiri + 1; x < kanan; x += 1) bidang(datar(x - 0.012, x + 0.012, 0, depan, 0), '#4c483f');
  for (let z = 1; z < depan; z += 1) bidang(datar(kiri, kanan, z - 0.012, z + 0.012, 0), '#4c483f');
  ktx.globalAlpha = 1;

  // Papan tulis, layar proyektor, dan lis bawah
  bidang(hadap(kiri, kanan, 0, 0.12, depan), '#8f8b80');
  bidang(hadap(-2.55, 1.05, 0.92, 2.2, depan), '#8d9290');
  bidang(hadap(-2.48, 0.98, 0.99, 2.13, depan), '#f2f4f1');
  bidang(hadap(1.45, 3.3, 1.05, 2.25, depan), lampu ? '#e4eef4' : '#c9cbc6');
  if (lampu) {
    bidang(hadap(1.45, 3.3, 1.95, 2.25, depan), '#4a7fa3');
    for (const [y, panjang] of [[1.74, 1.4], [1.56, 1.1], [1.38, 1.3]]) {
      bidang(hadap(1.6, 1.6 + panjang, y, y + 0.06, depan), '#8ba6b6');
    }
    for (const [y, x2] of [[1.85, -0.9], [1.65, -0.3], [1.45, -1.2]]) {
      bidang(hadap(-2.2, x2, y, y + 0.035, depan), '#5f6d78');
    }
  }

  // Dua unit AC beserta lampu penandanya
  [-3.2, 2.2].forEach((x, urutan) => {
    bidang(hadap(x, x + 1, 2.55, 2.85, depan), '#f4f4f0');
    bidang(hadap(x + 0.05, x + 0.95, 2.57, 2.62, depan), '#a4a69f');
    if (ac?.[urutan] === 'menyala') bidang(hadap(x + 0.84, x + 0.9, 2.72, 2.78, depan), '#38c172');
  });

  // Jendela di kanan, pintu dan papan pengumuman di kiri
  for (const z of [1.6, 4.4, 7.2]) {
    bidang(samping(kanan - 0.01, z, z + 2.1, 0.95, 2.45), '#8b8e88');
    bidang(samping(kanan - 0.02, z + 0.08, z + 1, 1.03, 2.37), siang ? '#e6f1f6' : '#26313a');
    bidang(samping(kanan - 0.02, z + 1.1, z + 2.02, 1.03, 2.37), siang ? '#eef5f7' : '#2b3740');
  }
  bidang(samping(kiri + 0.01, 8.9, 9.95, 0, 2.15), '#77604a');
  bidang(samping(kiri + 0.02, 9.0, 9.85, 0.1, 2.05), '#8c7258');
  bidang(samping(kiri + 0.01, 4.6, 6.8, 1.15, 2.1), '#7d8a78');
  bidang(samping(kiri + 0.02, 4.9, 5.5, 1.3, 1.95), '#e9e6da');
  bidang(samping(kiri + 0.02, 5.8, 6.4, 1.35, 1.9), '#d9dfe2');

  // Lampu langit-langit
  for (const z of [3.2, 6, 8.8]) {
    for (const x of [-2.3, 1.1]) {
      bidang(datar(x - 0.06, x + 1.26, z - 0.06, z + 0.36, atas - 0.01), '#a5a7a1');
      bidang(datar(x, x + 1.2, z, z + 0.3, atas - 0.02), lampu ? '#ffffff' : '#c6c8c2');
    }
  }

  // Meja dosen
  bidang(datar(1.7, 3.1, 9.1, 9.75, 0.76), '#a98a63');
  bidang(hadap(1.7, 3.1, 0, 0.74, 9.1), '#7f6446');
}

/** Daun meja di depan orangnya. */
function gambarMeja(ktx, kamera, x, z) {
  kamera.bidang(ktx, datar(x - 0.31, x + 0.31, z + 0.32, z + 0.74, 0.74), '#c3a67d');
  kamera.bidang(ktx, hadap(x - 0.31, x + 0.31, 0.69, 0.74, z + 0.32), '#97794f');
  kamera.bidang(ktx, hadap(x - 0.27, x - 0.23, 0, 0.7, z + 0.34), '#54595c');
  kamera.bidang(ktx, hadap(x + 0.23, x + 0.27, 0, 0.7, z + 0.34), '#54595c');
}

/** Kursi beserta sandarannya, paling dekat ke kamera. */
function gambarKursi(ktx, kamera, x, z) {
  kamera.bidang(ktx, datar(x - 0.22, x + 0.22, z - 0.1, z + 0.26, 0.45), '#33566b');
  kamera.bidang(ktx, hadap(x - 0.2, x - 0.17, 0, 0.5, z - 0.1), '#4a4f52');
  kamera.bidang(ktx, hadap(x + 0.17, x + 0.2, 0, 0.5, z - 0.1), '#4a4f52');
  kamera.bidang(ktx, hadap(x - 0.22, x + 0.22, 0.5, 0.88, z - 0.12), '#3d6781');
}

function elips(ktx, x, y, rx, ry, warna) {
  ktx.fillStyle = warna;
  ktx.beginPath();
  ktx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ktx.fill();
}

/** Badan dari pinggang ke bahu, lalu kepala. Tanpa wajah. */
function gambarBadan(ktx, titik, orang, tinggiBadan, condong) {
  const { x, y, skala: s } = titik;
  const lebar = 0.225 * s;
  const atas = y - tinggiBadan * s;

  ktx.fillStyle = orang.baju;
  ktx.beginPath();
  ktx.moveTo(x - lebar * 0.86, y);
  ktx.bezierCurveTo(x - lebar * 1.08, atas + 0.2 * s, x - lebar, atas + 0.02 * s, x - lebar * 0.36, atas);
  ktx.lineTo(x + lebar * 0.36, atas);
  ktx.bezierCurveTo(x + lebar, atas + 0.02 * s, x + lebar * 1.08, atas + 0.2 * s, x + lebar * 0.86, y);
  ktx.closePath();
  ktx.fill();

  const kepalaX = x + condong * s;
  const kepalaY = atas - 0.12 * s;
  if (orang.kerudung) {
    elips(ktx, kepalaX, kepalaY, 0.125 * s, 0.15 * s, orang.kerudung);
    elips(ktx, x + condong * 0.5 * s, atas + 0.05 * s, 0.17 * s, 0.13 * s, orang.kerudung);
    return;
  }
  ktx.fillStyle = orang.kulit;
  ktx.fillRect(x - 0.05 * s, atas - 0.05 * s, 0.1 * s, 0.09 * s);
  elips(ktx, kepalaX, kepalaY, 0.1 * s, 0.13 * s, orang.rambut);
}

function buatOrang(id, urutan) {
  const benihOrang = id * 13 + urutan;
  const pilih = (daftar, benih) => daftar[Math.floor(acak(benihOrang, benih) * daftar.length)];
  return {
    baju: pilih(WARNA_BAJU, 5),
    rambut: pilih(WARNA_RAMBUT, 6),
    kerudung: acak(benihOrang, 7) < 0.45 ? pilih(WARNA_BAJU, 8) : null,
    kulit: '#a87e5f',
    fase: acak(benihOrang, 9) * Math.PI * 2,
    tampak: 0,
  };
}

/** Dosen berjalan pelan di depan papan tulis. */
function gambarDosen(ktx, kamera, dosen, detik) {
  const putaranJalan = detik * 0.22 + dosen.fase;
  const x = -0.7 + Math.sin(putaranJalan) * 1.5;
  const kaki = kamera.titik([x, 0, 10]);
  const pinggang = kamera.titik([x, 0.86, 10]);
  const s = kaki.skala;
  const langkah = Math.sin(detik * 2.4) * 0.05 * s * Math.abs(Math.cos(putaranJalan));

  ktx.globalAlpha = dosen.tampak;
  ktx.strokeStyle = '#2d3136';
  ktx.lineWidth = 0.15 * s;
  ktx.lineCap = 'round';
  for (const arah of [-1, 1]) {
    ktx.beginPath();
    ktx.moveTo(pinggang.x + arah * 0.08 * s, pinggang.y);
    ktx.lineTo(kaki.x + arah * (0.08 * s + langkah), kaki.y - 0.06 * s);
    ktx.stroke();
  }
  gambarBadan(ktx, { ...pinggang, y: pinggang.y + 0.06 * s }, dosen, 0.62, 0);
  ktx.globalAlpha = 1;
}

/**
 * Memulai satu kamera tiruan.
 * @param {Element} wadah
 * @param {object} ruanganAwal bentuk ruangan dari API-03
 */
export function mulaiSimulasi(wadah, ruanganAwal) {
  const kanvas = document.createElement('canvas');
  kanvas.width = LEBAR;
  kanvas.height = TINGGI;
  kanvas.setAttribute('role', 'img');
  kanvas.setAttribute('aria-label', `Gambar simulasi kamera ${ruanganAwal.kode}`);
  wadah.replaceChildren(kanvas);

  const ktx = kanvas.getContext('2d');
  const id = Number(ruanganAwal.id) || 1;
  const kamera = buatKamera(id);
  const latar = document.createElement('canvas');
  latar.width = LEBAR;
  latar.height = TINGGI;
  let kunciLatar = '';
  let ruangan = ruanganAwal;

  // Urutan kursi tetap per ruangan, supaya orang tidak berpindah-pindah tempat.
  const kursi = BARIS_Z.flatMap((z) => KOLOM_X.map((x) => ({ x, z })))
    .map((satu, i) => ({ ...satu, orang: buatOrang(id, i), urut: acak(id, i + 20) }));
  const urutanDuduk = [...kursi].sort((a, b) => a.urut - b.urut);
  const dariJauh = [...kursi].sort((a, b) => b.z - a.z);
  const dosen = buatOrang(id, 99);

  function siapkanLatar() {
    const jam = (new Date().getUTCHours() + 7) % 24; // WIB
    const keadaan = {
      lampu: ruangan.lampu === 'menyala',
      ac: ruangan.ac,
      siang: jam >= 6 && jam < 18,
    };
    const kunci = JSON.stringify(keadaan);
    if (kunci === kunciLatar) return;
    kunciLatar = kunci;
    gambarRuang(latar.getContext('2d'), kamera, keadaan);
    kanvas.classList.toggle('mode-malam', !keadaan.lampu);
  }

  /** Orang datang dan pergi memudar, tidak muncul tiba-tiba. */
  function dekati(orang, ada, langsung) {
    const tujuan = ada ? 1 : 0;
    orang.tampak = langsung ? tujuan : orang.tampak + (tujuan - orang.tampak) * 0.12;
    if (Math.abs(tujuan - orang.tampak) < 0.02) orang.tampak = tujuan;
  }

  let pertama = true;
  function gambar(detik) {
    siapkanLatar();
    ktx.drawImage(latar, 0, 0);

    // Dosen ikut terhitung, jadi yang duduk satu lebih sedikit.
    const jumlah = Number(ruangan.jumlah_orang) || 0;
    const adaDosen = jumlah >= 3;
    const jumlahDuduk = adaDosen ? jumlah - 1 : jumlah;
    dekati(dosen, adaDosen, pertama);
    urutanDuduk.forEach((satu, i) => dekati(satu.orang, i < jumlahDuduk, pertama));
    pertama = false;

    if (dosen.tampak > 0) gambarDosen(ktx, kamera, dosen, detik);
    for (const { x, z, orang } of dariJauh) {
      gambarMeja(ktx, kamera, x, z);
      if (orang.tampak > 0) {
        const goyang = Math.sin(detik * 0.5 + orang.fase) * 0.012;
        const condong = Math.sin(detik * 0.31 + orang.fase * 3) * 0.022;
        ktx.globalAlpha = orang.tampak;
        gambarBadan(ktx, kamera.titik([x + goyang, 0.45, z]), orang, 0.68, condong);
        ktx.globalAlpha = 1;
      }
      gambarKursi(ktx, kamera, x, z);
    }

    // Pinggir gambar sedikit gelap dan berbintik, seperti lensa CCTV.
    const pinggir = ktx.createRadialGradient(
      LEBAR / 2, TINGGI / 2, TINGGI * 0.45,
      LEBAR / 2, TINGGI / 2, LEBAR * 0.62,
    );
    pinggir.addColorStop(0, 'rgba(0, 0, 0, 0)');
    pinggir.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
    ktx.fillStyle = pinggir;
    ktx.fillRect(0, 0, LEBAR, TINGGI);

    ktx.save();
    ktx.translate(-Math.random() * 256, -Math.random() * 256);
    ktx.fillStyle = ktx.createPattern(ambilBintik(), 'repeat');
    ktx.fillRect(0, 0, LEBAR + 256, TINGGI + 256);
    ktx.restore();
  }

  gambar(performance.now() / 1000);
  daftarkan(gambar);

  return {
    perbarui(baru) { ruangan = baru; },
    jeda(aktif) {
      if (aktif) penggambar.delete(gambar);
      else daftarkan(gambar);
    },
    lepas() {
      penggambar.delete(gambar);
      wadah.replaceChildren();
    },
  };
}
