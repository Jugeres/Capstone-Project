/**
 * S02 — Beranda, Status Ruangan.
 *
 * Memenuhi: K3-F-06 (status ruangan), K3-F-07 (kendali manual + mode tahan),
 * K3-UI-02 (status 0 klik, matikan ≤ 3 klik), K3-UI-04 (status pakai teks),
 * K3-UI-05 (dialog konfirmasi), K3-UI-06 (banner gangguan),
 * K3-NF-04 (pembaruan ≤ 10 detik), K3-C-11 (konfirmasi AC lewat daya).
 *
 * Aturan yang tidak boleh dilanggar di berkas ini: **tidak pernah menampilkan
 * kata "berhasil" untuk perintah AC sebelum backend mengirim
 * status_ac_terverifikasi = true.** Pemancar IR tidak memberi balasan, jadi
 * satu-satunya bukti AC menyala adalah kenaikan daya ≥ 500 W dalam 2 menit.
 */

import * as api from '../core/api.js';
import { lindungi, teruskanParameterKe } from '../core/guard.js';
import { mulaiRealtime, TEKS_KONEKSI } from '../core/sse.js';
import { isi, isiDaftar, pasangAksi, setStatus, kunciSelamaProses } from '../core/bind.js';
import { penyimpanRuangan, penyimpanGangguan } from '../core/state.js';
import { BAWAAN, DURASI_TAHAN_MENIT } from '../core/config.js';
import * as format from '../core/format.js';
import { konfirmasiPerintah } from '../ui/dialog.js';
import { tampilkanBanner } from '../ui/banner.js';
import { toast } from '../ui/toast.js';

const sesi = await lindungi();

if (sesi) {
  mulaiHalaman();
}

function mulaiHalaman() {
  /** Peta id ruangan → elemen kartunya, supaya kartu diperbarui di tempat. */
  const kartuPerRuangan = new Map();

  /* ───────────────────── Menyusun teks untuk satu kartu ───────────────────── */

  /**
   * Menentukan kelas status kartu.
   *
   * Urutannya penting. "Gangguan" harus diperiksa SEBELUM "menunggu", karena AC
   * yang gagal dikonfirmasi tiga kali berakhir dengan status_kendali
   * "gangguan" sementara status_ac_terverifikasi tetap false — tanpa urutan ini
   * kartunya akan berputar selamanya di keadaan "menunggu".
   */
  function kelasStatus(ruangan) {
    if (!ruangan.kamera_online) return 'is-offline';
    if (ruangan.status_kendali === 'gangguan') return 'is-offline';
    if (sedangMenungguAc(ruangan)) return 'is-menunggu';
    if (ruangan.status_kendali === 'manual') return 'is-manual';
    return ruangan.lampu === 'menyala' ? 'is-nyala' : 'is-mati';
  }

  /** AC sudah diperintah menyala tetapi belum terbukti lewat daya (K3-C-11). */
  function sedangMenungguAc(ruangan) {
    const adaAcMenyala = Array.isArray(ruangan.ac) && ruangan.ac.includes('menyala');
    return adaAcMenyala && ruangan.status_ac_terverifikasi === false;
  }

  function teksStatus(ruangan) {
    if (!ruangan.kamera_online) return 'Kamera offline';
    if (ruangan.status_kendali === 'gangguan') return 'Gangguan perangkat';
    if (sedangMenungguAc(ruangan)) return 'Menunggu konfirmasi daya AC';
    if (ruangan.status_kendali === 'manual') return 'Mode manual';
    return ruangan.lampu === 'menyala' ? 'Nyala otomatis' : 'Mati otomatis';
  }

  /** Teks satu unit AC. Selama belum terkonfirmasi, tidak ditulis "Menyala". */
  function teksAc(ruangan, urutan) {
    const unit = ruangan.ac?.[urutan];
    if (unit === undefined) return format.KOSONG;
    if (unit !== 'menyala') return 'Mati';
    return ruangan.status_ac_terverifikasi ? 'Menyala' : 'Menunggu konfirmasi';
  }

  /** Menandai tiap perangkat di kartu supaya ikonnya menyala atau meredup. */
  function tandaiPerangkat(kartu, ruangan) {
    const keadaanAc = (urutan) => {
      if (ruangan.ac?.[urutan] !== 'menyala') return 'mati';
      return ruangan.status_ac_terverifikasi ? 'menyala' : 'menunggu';
    };
    const keadaan = {
      lampu: ruangan.lampu === 'menyala' ? 'menyala' : 'mati',
      ac_1: keadaanAc(0),
      ac_2: keadaanAc(1),
    };
    for (const kotak of kartu.querySelectorAll('[data-perangkat]')) {
      kotak.setAttribute('data-keadaan', keadaan[kotak.getAttribute('data-perangkat')]);
    }
  }

  /** Sisa waktu mode tahan, dihitung dari tahan_sampai. */
  function sisaTahan(ruangan) {
    if (!ruangan.tahan_sampai) return format.KOSONG;
    const sisa = new Date(ruangan.tahan_sampai).getTime() - Date.now();
    return sisa > 0 ? format.hitungMundur(sisa) : format.KOSONG;
  }

  /** Semua teks yang mengisi satu kartu ruangan. */
  function dataKartu(ruangan) {
    const ambang = ruangan.menit_kosong_mati ?? BAWAAN.menitKosongMati;
    return {
      kode_ruangan: ruangan.kode,
      status_ruangan: teksStatus(ruangan),
      jumlah_orang: ruangan.kamera_online
        ? format.angka(ruangan.jumlah_orang)
        : format.KOSONG,
      status_lampu: ruangan.lampu === 'menyala' ? 'Menyala' : 'Mati',
      status_ac_1: teksAc(ruangan, 0),
      status_ac_2: teksAc(ruangan, 1),
      status_kamera: ruangan.kamera_online ? 'Online' : 'Offline',
      daya_w: format.daya(ruangan.daya_w),
      status_kendali: ruangan.status_kendali,
      penghitung_kosong:
        ruangan.jumlah_orang === 0 && ruangan.kamera_online
          ? format.penghitungKosong(ruangan.menit_kosong, ambang)
          : '',
      hitung_mundur_tahan: sisaTahan(ruangan),
      diperbarui: format.waktu(ruangan.diperbarui),
    };
  }

  /* ─────────────────────── Ringkasan gedung (empat ubin) ─────────────────────── */

  /**
   * Menjumlahkan satu field dari semua ruangan.
   *
   * Nilai yang tidak berupa angka dilewati, bukan dianggap nol — kalau TIDAK SATU
   * PUN ruangan mengirim angka, hasilnya `null` dan ubinnya tetap "–". Tanpa ini,
   * data yang belum masuk akan tampil sebagai "0 W" dan membuat pembaca mengira
   * gedung sedang tidak memakai listrik sama sekali (keputusan D-11).
   */
  function jumlahkan(daftar, field) {
    const angkaSaja = daftar.map((r) => Number(r[field])).filter((n) => Number.isFinite(n));
    return angkaSaja.length === 0 ? null : angkaSaja.reduce((a, b) => a + b, 0);
  }

  /**
   * Benarkah ruangan ini sedang memakai listrik?
   *
   * AC yang belum terkonfirmasi daya TIDAK dihitung. Alasannya sama dengan D-27:
   * satu-satunya bukti AC menyala adalah kenaikan daya ≥ 500 W dalam 2 menit
   * (K3-C-11). Menghitungnya lebih awal akan membuat angka "Ruangan Menyala"
   * lebih besar daripada jumlah kartu yang benar-benar bertuliskan "Menyala".
   */
  function sedangMenyala(ruangan) {
    if (ruangan.lampu === 'menyala') return true;
    const adaAcMenyala = Array.isArray(ruangan.ac) && ruangan.ac.includes('menyala');
    return adaAcMenyala && ruangan.status_ac_terverifikasi === true;
  }

  /**
   * Mengisi baris ringkasan di atas daftar ruangan.
   *
   * Angkanya SELALU diturunkan dari larik ruangan yang sama dengan yang
   * menggambar kartu, bukan dari endpoint terpisah — supaya ringkasan dan kartu
   * mustahil berbeda, dengan alasan yang sama seperti D-31 pada laporan.
   */
  function gambarRingkasan(daftar) {
    const totalDaya = jumlahkan(daftar, 'daya_w');
    const totalKwh = jumlahkan(daftar, 'kwh_hari_ini');
    isi(document, {
      ruangan_menyala: format.angka(daftar.filter(sedangMenyala).length),
      total_ruangan: format.angka(daftar.length),
      total_daya_kw: totalDaya === null ? format.KOSONG : format.daya(totalDaya),
      kwh_hari_ini: totalKwh === null ? format.KOSONG : format.energi(totalKwh),
    });
  }

  /* ───────────────────────────── Menggambar ───────────────────────────── */

  /**
   * Menggambar daftar ruangan.
   *
   * Penggambaran ulang penuh hanya dilakukan ketika susunan ruangan berubah.
   * Selebihnya kartu diperbarui di tempat, supaya fokus papan ketik tidak
   * terlempar setiap kali data baru masuk — penting untuk pengujian
   * "keyboard saja".
   */
  function gambar(daftar) {
    gambarRingkasan(daftar);

    const idSekarang = daftar.map((r) => String(r.id)).join(',');
    const idTergambar = [...kartuPerRuangan.keys()].join(',');

    if (idSekarang !== idTergambar) {
      kartuPerRuangan.clear();
      isiDaftar(document, 'ruangan', daftar, {
        idTemplate: 'tpl-kartu-ruangan',
        setelahIsi: (elemen, ruangan) => {
          elemen.setAttribute('data-ruangan', ruangan.kode);
          elemen.setAttribute('data-id-ruangan', String(ruangan.id));
          // Tautan di dalam <template> tidak terjangkau teruskanParameter().
          elemen.querySelector('[data-tautan-ruangan]')
            ?.setAttribute('href', teruskanParameterKe('ruangan.html', { id: String(ruangan.id) }));
          elemen.querySelector('[data-tautan-kamera]')
            ?.setAttribute('href', teruskanParameterKe('kamera.html', { id: String(ruangan.id) }));
          kartuPerRuangan.set(String(ruangan.id), elemen);
        },
      });
    }

    for (const ruangan of daftar) {
      const kartu = kartuPerRuangan.get(String(ruangan.id));
      if (!kartu) continue;
      isi(kartu, dataKartu(ruangan));
      setStatus(kartu, kelasStatus(ruangan));
      tandaiPerangkat(kartu, ruangan);

      // Tombol "Kembali ke otomatis" hanya berguna saat mode tahan aktif.
      const tombolOtomatis = kartu.querySelector('[data-action="kembali-otomatis"]');
      if (tombolOtomatis) tombolOtomatis.hidden = !ruangan.tahan_sampai;
    }
  }

  /* ───────────────────────── Sumber data dan koneksi ───────────────────────── */

  penyimpanRuangan.dengar((daftar) => {
    if (Array.isArray(daftar) && daftar.length > 0) gambar(daftar);
  });

  penyimpanGangguan.dengar((daftar) => {
    tampilkanBanner(daftar);
    // Ubin keempat ringkasan. Sumbernya penyimpanGangguan, bukan larik ruangan,
    // karena gangguan bisa menyangkut kamera yang tidak terikat satu ruangan.
    isi(document, { jumlah_gangguan_aktif: format.angka(daftar?.length ?? 0) });
  });

  const hentikanRealtime = mulaiRealtime({
    saatStatus: (daftar) => penyimpanRuangan.tulis(daftar ?? []),
    saatGangguan: (daftar) => penyimpanGangguan.tulis(daftar ?? []),
    saatKoneksi: (keadaan) => isi(document, { status_koneksi: TEKS_KONEKSI[keadaan] ?? '' }),
  });

  // Hitung mundur mode tahan berdetak tiap detik, terlepas dari kedatangan data.
  const pewaktuMundur = setInterval(() => {
    for (const ruangan of penyimpanRuangan.baca()) {
      const kartu = kartuPerRuangan.get(String(ruangan.id));
      if (kartu) isi(kartu, { hitung_mundur_tahan: sisaTahan(ruangan) });
    }
  }, 1000);

  window.addEventListener('beforeunload', () => {
    hentikanRealtime();
    clearInterval(pewaktuMundur);
  });

  /* ───────────────────────────── Perintah manual ───────────────────────────── */

  function ruanganDari(elemen) {
    const kartu = elemen.closest('[data-id-ruangan]');
    if (!kartu) return null;
    const id = kartu.getAttribute('data-id-ruangan');
    return penyimpanRuangan.baca().find((r) => String(r.id) === id) ?? null;
  }

  /**
   * Mengirim satu perintah. Bila pengguna memilih "semua", lampu dan AC dikirim
   * berurutan karena API-05 hanya menerima satu perangkat per permintaan —
   * permintaan agar API-05 menerima "semua" dicatat di kontrak API.
   */
  async function kirim(ruangan, { perangkat, aksi, durasiMenit }) {
    const daftarPerangkat = perangkat === 'semua' ? ['lampu', 'ac'] : [perangkat];
    for (const satu of daftarPerangkat) {
      await api.kirimPerintah(ruangan.id, satu, aksi, durasiMenit);
    }
    return daftarPerangkat;
  }

  pasangAksi(document, {
    nyalakan: (konteks) => mintaKonfirmasi(konteks, 'nyalakan'),
    matikan: (konteks) => mintaKonfirmasi(konteks, 'matikan'),
    'kembali-otomatis': async ({ elemen }) => {
      const ruangan = ruanganDari(elemen);
      if (!ruangan) return;
      const buka = kunciSelamaProses(elemen);
      try {
        const hasil = await api.hapusTahan(ruangan.id);
        toast(hasil.pesan ?? `${ruangan.kode} kembali ke mode otomatis.`);
      } catch (galat) {
        toast(galat.pesanLengkap ?? 'Perintah gagal.', { jenis: 'galat' });
      } finally {
        buka();
      }
    },
  });

  /** Alur lengkap satu perintah manual: konfirmasi dulu, baru kirim. */
  async function mintaKonfirmasi({ elemen }, aksiAwal) {
    // Tombol konfirmasi di dalam dialog memakai data-action yang sama
    // ("matikan"/"nyalakan"); tanpa penjagaan ini dialog akan membuka dirinya.
    if (elemen.hasAttribute('data-konfirmasi-utama')) return;

    const ruangan = ruanganDari(elemen);
    if (!ruangan) return;

    let pilihan;
    try {
      pilihan = await konfirmasiPerintah({
        kodeRuangan: ruangan.kode,
        aksiAwal,
        durasiBawaan: DURASI_TAHAN_MENIT.includes(60) ? 60 : DURASI_TAHAN_MENIT[0],
      });
    } catch (galat) {
      // Dialog tidak ada: perintah TIDAK dikirim (K3-UI-05).
      toast(galat.message, { jenis: 'galat' });
      return;
    }

    if (!pilihan) return; // dibatalkan pengguna

    const buka = kunciSelamaProses(elemen);
    try {
      const terkirim = await kirim(ruangan, pilihan);

      if (pilihan.aksi === 'ON' && terkirim.includes('ac')) {
        // Perintah terkirim ≠ AC menyala. Kalimatnya sengaja tidak memakai
        // kata "berhasil" (K3-C-11).
        toast(`Perintah terkirim ke ${ruangan.kode}. Menunggu konfirmasi daya AC.`);
      } else {
        toast(`Perintah ${ruangan.kode} terkirim.`);
      }
    } catch (galat) {
      toast(galat.pesanLengkap ?? 'Perintah gagal.', { jenis: 'galat' });
    } finally {
      buka();
    }
  }

  /* ───────────────── Muatan awal, supaya layar tidak kosong ───────────────── */

  (async function muatAwal() {
    try {
      const [daftar, notifikasi] = await Promise.all([api.daftarRuangan(), api.notifikasi()]);
      penyimpanRuangan.tulis(daftar);
      penyimpanGangguan.tulis(notifikasi.aktif ?? []);
    } catch (galat) {
      if (galat.status !== 401) {
        toast(galat.pesanLengkap ?? 'Server tidak dapat dihubungi, coba lagi.', { jenis: 'galat' });
        // Kerangka muat tidak boleh berdenyut selamanya; kartunya tetap digambar
        // begitu aliran data berhasil tersambung.
        if (kartuPerRuangan.size === 0) {
          const wadah = document.querySelector('[data-list="ruangan"]');
          if (wadah) wadah.textContent = 'Data ruangan belum dapat dimuat.';
        }
      }
    }
  }());
}
