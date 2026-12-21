/**
 * Pemformatan angka, tanggal, dan satuan dalam gaya Indonesia.
 *
 * Dua keputusan yang perlu dijelaskan:
 * 1. Semua waktu dipaksa ke zona Asia/Jakarta (WIB), bukan zona komputer
 *    pengguna, supaya jam pada dashboard sama dengan jam di gedung.
 * 2. Hasil Intl dirangkai sendiri dari formatToParts, bukan diambil mentah,
 *    karena pemisah jam dan spasi Intl berbeda antar versi peramban. Dengan
 *    merangkai sendiri, keluarannya pasti sama di mana pun dan bisa diuji.
 */

const ZONA = 'Asia/Jakarta';

/** Tanda yang ditampilkan bila data memang tidak ada. */
export const KOSONG = '–';

const BULAN_SINGKAT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

/** Mengubah spasi khusus dari Intl menjadi spasi biasa agar keluaran konsisten. */
function rapikanSpasi(teks) {
  return teks.replace(/[\u00A0\u202F]/g, ' ');
}

function keTanggal(nilai) {
  if (nilai === null || nilai === undefined || nilai === '') return null;
  const tanggal = nilai instanceof Date ? nilai : new Date(nilai);
  return Number.isNaN(tanggal.getTime()) ? null : tanggal;
}

/** Mengambil komponen tanggal/jam menurut WIB, bukan menurut zona peramban. */
function bagianWib(tanggal) {
  const bagian = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONA,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(tanggal);

  const hasil = {};
  for (const { type, value } of bagian) hasil[type] = value;
  return hasil;
}

/**
 * Mengubah nilai menjadi bilangan, atau null bila memang tidak ada datanya.
 * Perlu dibedakan karena Number(null) bernilai 0 — tanpa ini, data yang hilang
 * akan tampil sebagai "0 W" dan menyesatkan pembaca dashboard.
 */
function keBilangan(nilai) {
  if (nilai === null || nilai === undefined || nilai === '') return null;
  const bilangan = Number(nilai);
  return Number.isFinite(bilangan) ? bilangan : null;
}

/**
 * Angka dengan pemisah ribuan titik dan desimal koma (id-ID).
 * @param {unknown} nilai
 * @param {number} desimal jumlah angka di belakang koma
 */
export function angka(nilai, desimal = 0) {
  const bilangan = keBilangan(nilai);
  if (bilangan === null) return KOSONG;
  return rapikanSpasi(
    new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: desimal,
      maximumFractionDigits: desimal,
    }).format(bilangan),
  );
}

/**
 * Daya sesaat. Di bawah 1.000 W ditulis dalam watt, selebihnya dalam kilowatt
 * supaya kartu ruangan tidak dipenuhi angka panjang.
 */
export function daya(watt) {
  const bilangan = keBilangan(watt);
  if (bilangan === null) return KOSONG;
  if (Math.abs(bilangan) < 1000) return `${angka(bilangan, 0)} W`;
  return `${angka(bilangan / 1000, 1)} kW`;
}

/** Konsumsi energi, selalu dalam kWh dengan satu desimal. */
export function energi(kwh) {
  const bilangan = keBilangan(kwh);
  if (bilangan === null) return KOSONG;
  return `${angka(bilangan, 1)} kWh`;
}

/**
 * Nilai rupiah. Prefiks "Rp" ditulis sendiri, tidak memakai style currency,
 * karena Intl menyisipkan spasi tak-putus dan dua desimal yang tidak kita mau.
 */
export function rupiah(nilai, desimal = 0) {
  const bilangan = keBilangan(nilai);
  if (bilangan === null) return KOSONG;
  return `Rp ${angka(bilangan, desimal)}`;
}

/** Tanggal pendek, contoh: "19 Des 2026". */
export function tanggal(nilai) {
  const objek = keTanggal(nilai);
  if (!objek) return KOSONG;
  const { day, month, year } = bagianWib(objek);
  return `${Number(day)} ${BULAN_SINGKAT[Number(month) - 1]} ${year}`;
}

/**
 * Tanggal kalender WIB sebagai "YYYY-MM-DD" untuk isian tanggal dan API-07.
 * toISOString() langsung tidak boleh dipakai: hasilnya tanggal UTC, yang antara
 * pukul 00.00 dan 07.00 WIB masih hari sebelumnya.
 * @param {number} mundurHari jumlah hari ke belakang, 0 berarti hari ini
 * @param {Date} acuan
 */
export function tanggalIso(mundurHari = 0, acuan = new Date()) {
  const { day, month, year } = bagianWib(acuan);
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) - mundurHari))
    .toISOString()
    .slice(0, 10);
}

/** Jam 24 jam menurut WIB, contoh: "14:05". */
export function waktu(nilai) {
  const objek = keTanggal(nilai);
  if (!objek) return KOSONG;
  const { hour, minute } = bagianWib(objek);
  return `${hour}:${minute}`;
}

/** Jam lengkap dengan detik untuk layar kamera, contoh: "14:05:09". */
export function waktuDetik(nilai) {
  const objek = keTanggal(nilai);
  if (!objek) return KOSONG;
  // Selisih WIB terhadap UTC selalu jam utuh, jadi detiknya sama.
  return `${waktu(objek)}:${String(objek.getUTCSeconds()).padStart(2, '0')}`;
}

/** Gabungan tanggal dan jam, contoh: "19 Des 2026, 14:05". */
export function tanggalWaktu(nilai) {
  const objek = keTanggal(nilai);
  if (!objek) return KOSONG;
  return `${tanggal(objek)}, ${waktu(objek)}`;
}

/** Durasi dalam menit menjadi teks, contoh: 90 → "1 jam 30 menit". */
export function durasi(menit) {
  const bilangan = keBilangan(menit);
  if (bilangan === null || bilangan < 0) return KOSONG;
  const bulat = Math.round(bilangan);
  const jam = Math.floor(bulat / 60);
  const sisa = bulat % 60;
  if (jam === 0) return `${sisa} menit`;
  if (sisa === 0) return `${jam} jam`;
  return `${jam} jam ${sisa} menit`;
}

/**
 * Hitung mundur mode tahan, contoh: "08:12" (menit:detik) atau "1:05:30".
 * Nilai negatif dianggap habis dan menjadi "00:00".
 */
export function hitungMundur(milidetik) {
  const bilangan = keBilangan(milidetik);
  if (bilangan === null) return KOSONG;
  const totalDetik = Math.max(0, Math.floor(bilangan / 1000));
  const jam = Math.floor(totalDetik / 3600);
  const menit = Math.floor((totalDetik % 3600) / 60);
  const detik = totalDetik % 60;
  const dua = (n) => String(n).padStart(2, '0');
  return jam > 0 ? `${jam}:${dua(menit)}:${dua(detik)}` : `${dua(menit)}:${dua(detik)}`;
}

/**
 * Penghitung ruangan kosong, contoh: "Kosong 2 dari 5 menit".
 * Dipakai pada kartu Beranda (K3-F-04, K3-C-07).
 */
export function penghitungKosong(menitKosong, batasMenit) {
  const berjalan = keBilangan(menitKosong);
  const batas = keBilangan(batasMenit);
  if (berjalan === null || batas === null) return KOSONG;
  return `Kosong ${angka(berjalan, 0)} dari ${angka(batas, 0)} menit`;
}
