/**
 * Data awal untuk mode mock.
 *
 * Seluruh isi berkas ini adalah data karangan untuk pengembangan frontend.
 * Tidak ada data nyata milik BAU, tidak ada alamat IP perangkat, dan tidak ada
 * kredensial sungguhan (K3-NF-12).
 *
 * Nomor ruangan A-201…A-206 masih sementara: C200 menulis [A-20x] karena nomor
 * keenam ruangan menunggu konfirmasi BAU (K3-C-01).
 */

import { tanggalIso } from './format.js';

/**
 * AKUN PERAGAAN — SANDI PALSU KHUSUS MOCK, BUKAN KREDENSIAL NYATA.
 * Hanya dipakai saat ?mock=1 dan tidak pernah dikirim ke mana pun. Backend
 * sungguhan menyimpan hash bergaram dan memeriksa sendiri (K3-NF-12).
 */
export const AKUN_PERAGAAN = [
  { nama_pengguna: 'operator.demo', kata_sandi: 'mock-operator-2026', nama: 'Rizky Operator', peran: 'operator' },
  { nama_pengguna: 'pengelola.demo', kata_sandi: 'mock-pengelola-2026', nama: 'Dwi Pengelola BAU', peran: 'pengelola_bau' },
];

/** Tarif listrik B-2/TR sesuai K3-C-10. Frontend selalu membacanya dari API. */
export const TARIF_RP_PER_KWH = 1444.7;

/**
 * Keadaan awal enam ruangan.
 * Dua keadaan khusus sengaja disiapkan untuk pengujian:
 *   A-205 → kamera offline (K3-F-10, kartu berstatus is-offline)
 *   A-206 → AC tidak pernah terkonfirmasi lewat daya (K3-C-11, status is-menunggu)
 */
export const RUANGAN_AWAL = [
  { id: 1, kode: 'A-201', jumlah_orang: 12, kamera_online: true, jumlah_ac: 2 },
  { id: 2, kode: 'A-202', jumlah_orang: 0, kamera_online: true, jumlah_ac: 2 },
  { id: 3, kode: 'A-203', jumlah_orang: 4, kamera_online: true, jumlah_ac: 2 },
  { id: 4, kode: 'A-204', jumlah_orang: 2, kamera_online: true, jumlah_ac: 2 },
  { id: 5, kode: 'A-205', jumlah_orang: 0, kamera_online: false, jumlah_ac: 2 },
  { id: 6, kode: 'A-206', jumlah_orang: 8, kamera_online: true, jumlah_ac: 2 },
];

/** Ruangan yang AC-nya disetel selalu gagal konfirmasi daya. */
export const KODE_AC_GAGAL = 'A-206';

/** Parameter otomatisasi per ruangan (API-10, batas dari C300 R2 §3.2d). */
export const PARAMETER_AWAL = {
  min_orang_nyala: 3,
  menit_kosong_mati: 5,
  durasi_tahan_bawaan: 60,
};

/**
 * Baseline konsumsi per ruangan, dalam kWh per minggu.
 *
 * Kolom ini ada di tabel **ruangan** (C300 R2 Tabel 3.2b), bukan di tabel
 * parameter, meskipun K3-F-11 menyebutnya bersama parameter otomatisasi.
 * Nilainya masih menunggu kesepakatan BAU (K3-C-10, butir terbuka B3).
 *
 * ANGKA PERAGAAN, BUKAN ANGKA BAU. Dipilih supaya laporan peragaan masuk akal:
 * `buatLaporan` di bawah menghasilkan sekitar 48 kWh per ruangan per minggu,
 * jadi baseline 60 memberi penghematan sekitar 20 persen — besaran yang wajar
 * untuk otomatisasi lampu dan AC.
 *
 * Nilai sebelumnya, 180, membuat halaman Laporan menampilkan penghematan hampir
 * tiga kali lipat konsumsinya sendiri. Rumusnya benar (lihat D-35); yang keliru
 * hanya angka peragaan ini. Begitu BAU menetapkan baseline sungguhan, angka itu
 * datang dari API-07 dan konstanta ini tidak lagi dipakai.
 */
export const BASELINE_KWH_MINGGU_AWAL = 60;

/**
 * Batas atas jumlah orang yang disimulasikan mock.
 *
 * Ini knob peragaan, bukan kolom yang bisa disunting Operator: batas
 * sebenarnya (`jumlah_orang_maks`, CHECK 0–200) ada di tabel okupansi_menit
 * sebagai hasil pengukuran kamera.
 */
export const ORANG_MAKS_PERAGAAN = 40;

/** Notifikasi gangguan awal (API-09, ditampilkan sebagai banner UI-06). */
export const NOTIFIKASI_AWAL = [
  {
    id: 1,
    jenis: 'kamera_offline',
    kode_ruangan: 'A-205',
    pesan: 'Kamera A-205 tidak mengirim data sejak 10:12.',
    tindakan: 'Periksa kabel LAN kamera, lalu hubungi Operator.',
    aktif: true,
    waktu: null, // diisi saat mock dijalankan
  },
];

/** Contoh isi log aktivitas (API-13, hanya dibaca — K3-NF-16). */
export const LOG_AWAL = [
  { id: 1, jenis: 'perintah', aktor: 'sistem', kode_ruangan: 'A-202', keterangan: 'OFF otomatis: kosong 5 menit', waktu: null },
  { id: 2, jenis: 'perintah', aktor: 'operator.demo', kode_ruangan: 'A-203', keterangan: 'OFF manual AC, tahan 60 menit', waktu: null },
  { id: 3, jenis: 'aktivitas', aktor: 'pengelola.demo', kode_ruangan: null, keterangan: 'Masuk ke sistem', waktu: null },
  { id: 4, jenis: 'aktivitas', aktor: 'operator.demo', kode_ruangan: 'A-201', keterangan: 'Ubah parameter: menit_kosong_mati 5 → 7', waktu: null },
];

/**
 * Membuat laporan 30 hari untuk enam ruangan.
 *
 * Angkanya dibangkitkan dengan rumus tetap (bukan Math.random) supaya hasilnya
 * sama setiap kali halaman dimuat. Dengan begitu, uji waktu tampil laporan
 * (K3-NF-05, ≤ 3 detik) membandingkan beban yang sama persis.
 *
 * @param {number} jumlahHari
 * @returns {Array<{tanggal: string, kode_ruangan: string, kwh: number, jam_nyala: number}>}
 */
/**
 * Angka 0..1 yang tampak acak tetapi SELALU sama untuk pasangan masukan yang sama.
 *
 * `Math.random()` tidak dipakai di sini dengan sengaja: laporan peragaan harus
 * memberi angka yang sama setiap kali halaman dimuat, supaya tangkapan layar
 * untuk dokumen dan hasil pengujian bisa diulang.
 */
function acakTetap(a, b) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Perkiraan jumlah orang tiap jam di satu ruang kuliah, pukul 00 sampai 23.
 *
 * Bukan angka hasil pengukuran, melainkan bentuk hari kuliah biasa: gedung
 * kosong sampai subuh, ramai pada kuliah pagi, menurun saat istirahat siang,
 * naik lagi pada kuliah sore, lalu kosong kembali setelah kuliah malam.
 *
 * Bentuk inilah yang membuat dashboard bisa dibaca: grafiknya memperlihatkan
 * daya ikut turun ketika ruangan kosong — yaitu persis yang dikerjakan sistem.
 * Pola sebelumnya, `(jam * 3) % 18`, mengulang angka yang sama tiap enam jam,
 * sehingga pukul 02:00 tampak seramai pukul 14:00.
 */
const ORANG_PER_JAM = [
  0, 0, 0, 0, 0, 0, // 00–05 gedung tutup
  2, 18, 26, 30, 28, 22, // 06–11 kuliah pagi
  8, // 12 istirahat
  20, 27, 25, 18, 10, // 13–17 kuliah siang dan sore
  14, 12, 5, // 18–20 kuliah malam, menurun
  0, 0, 0, // 21–23 kosong
];

/**
 * Riwayat 24 jam satu ruangan untuk layar S03 (API-04).
 *
 * Daya mengikuti jumlah orang, bukan sebaliknya: di bawah ambang
 * `min_orang_nyala` ruangan dianggap kosong dan dayanya nol. Dengan begitu
 * grafik daya dan grafik jumlah orang pada layar yang sama saling menjelaskan.
 *
 * @param {number} urutan nomor urut ruangan; yang bernomor besar sedikit lebih sibuk
 * @param {number} ambangOrang nilai `min_orang_nyala` ruangan itu
 */
export function buatRiwayat24Jam(urutan = 0, ambangOrang = PARAMETER_AWAL.min_orang_nyala) {
  return ORANG_PER_JAM.map((dasar, jam) => {
    // Ruangan bernomor besar sedikit lebih sibuk, ditambah variasi ±20 persen.
    const faktor = 1 + urutan * 0.04 + (acakTetap(jam, urutan) - 0.5) * 0.4;
    const orang = dasar === 0 ? 0 : Math.max(1, Math.round(dasar * faktor));
    const nyala = orang >= ambangOrang;
    return {
      jam,
      // Lampu dan satu AC menyala; angkanya bergoyang sedikit seperti meteran asli.
      daya_w: nyala ? Math.round(1450 + (acakTetap(jam + 100, urutan) - 0.5) * 240) : 0,
      jumlah_orang: orang,
    };
  });
}

export function buatLaporan(jumlahHari = 30) {
  const baris = [];

  for (let mundur = jumlahHari - 1; mundur >= 0; mundur -= 1) {
    const tanggal = tanggalIso(mundur);
    const hari = new Date(tanggal).getUTCDay(); // 0 Minggu, 6 Sabtu
    const akhirPekan = hari === 0 || hari === 6;

    RUANGAN_AWAL.forEach((ruangan, urutan) => {
      // Pola tetap: ruangan bernomor lebih besar sedikit lebih sibuk,
      // akhir pekan jauh lebih sepi.
      const dasar = akhirPekan ? 1.2 : 6.5 + urutan * 0.8;
      // Variasi ±25 persen. Jadwal kuliah tidak pernah sama persis tiap hari;
      // tanpa ini grafik tren harian menjadi gelombang kotak yang datar
      // sempurna di tiap hari kerja dan langsung terlihat sebagai angka karangan.
      const goyangan = (acakTetap(mundur, urutan) - 0.5) * 0.5 * dasar;
      const kwh = Number(Math.max(0.1, dasar + goyangan).toFixed(2));
      const jamNyala = Number((kwh / 1.6).toFixed(1));

      baris.push({
        tanggal,
        kode_ruangan: ruangan.kode,
        kwh,
        jam_nyala: jamNyala,
      });
    });
  }

  return baris;
}
