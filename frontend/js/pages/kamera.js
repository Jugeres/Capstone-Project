/**
 * Pemantauan Kamera: tayangan langsung semua ruangan, atau satu ruangan besar.
 *
 * Halaman ini tambahan di luar daftar layar S01 sampai S10 (lihat D-46). Isinya
 * hanya antarmuka: gambarnya dipasang ui/aliran-kamera.js, dan status tiap
 * kamera memakai data ruangan yang sama dengan Beranda (API-03 / API-14).
 *
 * Tidak ada tombol rekam atau simpan gambar, dan jangan ditambahkan (K3-NF-10).
 */

import * as api from '../core/api.js';
import { lindungi, teruskanParameterKe } from '../core/guard.js';
import { mulaiRealtime } from '../core/sse.js';
import { isi, isiDaftar, pasangAksi } from '../core/bind.js';
import * as format from '../core/format.js';
import { tampilkanBanner } from '../ui/banner.js';
import { pasangAliran, SUMBER_GAMBAR } from '../ui/aliran-kamera.js';
import { toast } from '../ui/toast.js';

const TEKS_KEADAAN = {
  memuat: 'Memuat gambar…',
  langsung: 'Langsung',
  dijeda: 'Dijeda',
  putus: 'Gambar terputus',
  belum: 'Belum terhubung',
  offline: 'Kamera offline',
};

const RINCIAN_KEADAAN = {
  putus: 'Server tidak mengirim gambar. Halaman ini terus mencoba lagi.',
  belum: 'Tayangan muncul di sini setelah server dihubungkan.',
};

const NADA_KEADAAN = {
  langsung: 'baik', dijeda: 'waspada', putus: 'buruk', offline: 'buruk',
};

const CATATAN_TAYANGAN = 'Gambar hanya ditayangkan, tidak direkam.';
const CATATAN_SIMULASI = 'Mode demo: gambar di halaman ini simulasi, bukan tayangan ruangan sebenarnya.';

const sesi = await lindungi();
if (sesi) mulaiHalaman();

function mulaiHalaman() {
  const area = document.querySelector('.area-kamera');
  const dinding = document.querySelector('[data-list="kamera"]');
  const panel = document.getElementById('panel-kamera');

  /** id ruangan → { elemen, ruangan, aliran, keadaanAliran } */
  const ubin = new Map();
  let gangguan = [];
  let dijeda = false;

  // ?id= datang dari tautan "Kamera" di Beranda dan Detail Ruangan.
  let terpilih = new URLSearchParams(location.search).get('id');
  let tampilan = terpilih ? 'satu' : 'semua';

  isi(document, {
    catatan_kamera: SUMBER_GAMBAR === 'simulasi' ? CATATAN_SIMULASI : CATATAN_TAYANGAN,
  });

  /* ───────────────────────────── Satu ubin ───────────────────────────── */

  function keadaanUbin({ ruangan, keadaanAliran }) {
    if (!ruangan.kamera_online) return 'offline';
    if (dijeda && keadaanAliran === 'langsung') return 'dijeda';
    return keadaanAliran;
  }

  function rincian(ruangan, keadaan) {
    if (keadaan !== 'offline') return RINCIAN_KEADAAN[keadaan] ?? '';
    const satu = gangguan.find((g) => g.kode_ruangan === ruangan.kode && g.jenis === 'kamera_offline');
    return satu ? [satu.pesan, satu.tindakan].filter(Boolean).join(' ') : 'Kamera tidak mengirim data.';
  }

  /** Aliran dipasang saat kamera online dan dilepas saat offline. */
  function aturAliran(satu) {
    if (!satu.ruangan.kamera_online) {
      satu.aliran?.lepas();
      satu.aliran = null;
      return;
    }
    if (satu.aliran) {
      satu.aliran.perbarui(satu.ruangan);
      return;
    }
    satu.aliran = pasangAliran(
      satu.elemen.querySelector('[data-gambar]'),
      satu.ruangan,
      (keadaan) => {
        satu.keadaanAliran = keadaan;
        gambarUbin(satu);
        gambarPanel();
      },
    );
    if (dijeda) satu.aliran.jeda(true);
  }

  function gambarUbin(satu) {
    const { elemen, ruangan } = satu;
    const keadaan = keadaanUbin(satu);
    const dipilih = tampilan === 'satu' && String(ruangan.id) === terpilih;

    elemen.setAttribute('data-keadaan', keadaan);
    elemen.classList.toggle('is-terpilih', dipilih);
    isi(elemen, {
      kode_ruangan: ruangan.kode,
      teks_langsung: TEKS_KEADAAN[keadaan],
      pesan_kamera: TEKS_KEADAAN[keadaan],
      rincian_kamera: rincian(ruangan, keadaan),
      orang_kamera: `${format.angka(ruangan.jumlah_orang)} orang`,
    });
    elemen.querySelector('.tombol-ubin').setAttribute(
      'aria-label',
      dipilih ? 'Kembali ke semua kamera' : `Perbesar kamera ${ruangan.kode}`,
    );
  }

  /** Jam di layar ikut berhenti saat dijeda, supaya gambar lama tidak dikira baru. */
  function gambarJam() {
    if (dijeda) return;
    const jam = format.waktuDetik(new Date());
    for (const { elemen } of ubin.values()) isi(elemen, { waktu_kamera: `${jam} WIB` });
  }

  /* ───────────────────────────── Panel ruangan ───────────────────────────── */

  function teksAc(ruangan) {
    const menyala = (ruangan.ac ?? []).filter((unit) => unit === 'menyala').length;
    if (menyala === 0) return 'Mati';
    // AC belum boleh disebut menyala sebelum terbukti lewat daya (K3-C-11).
    return ruangan.status_ac_terverifikasi ? `${menyala} unit menyala` : 'Menunggu konfirmasi';
  }

  function gambarPanel() {
    const satu = ubin.get(terpilih);
    panel.hidden = tampilan !== 'satu' || !satu;
    if (panel.hidden) return;

    const { ruangan } = satu;
    const keadaan = keadaanUbin(satu);
    isi(panel, {
      kode_ruangan: ruangan.kode,
      status_kamera: TEKS_KEADAAN[keadaan],
      jumlah_orang: ruangan.kamera_online ? `${format.angka(ruangan.jumlah_orang)} orang` : format.KOSONG,
      status_lampu: ruangan.lampu === 'menyala' ? 'Menyala' : 'Mati',
      status_ac: teksAc(ruangan),
      daya_w: format.daya(ruangan.daya_w),
    });
    panel.querySelector('.lencana').setAttribute('data-nada', NADA_KEADAAN[keadaan] ?? 'netral');
    panel.querySelector('[data-tautan-ruangan]')
      .setAttribute('href', teruskanParameterKe('ruangan.html', { id: terpilih }));
  }

  /* ───────────────────────────── Seluruh halaman ───────────────────────────── */

  function terimaRuangan(daftar) {
    if (!Array.isArray(daftar) || daftar.length === 0) return;

    if (daftar.map((r) => String(r.id)).join() !== [...ubin.keys()].join()) {
      for (const { aliran } of ubin.values()) aliran?.lepas();
      ubin.clear();
      isiDaftar(document, 'kamera', daftar, {
        idTemplate: 'tpl-ubin-kamera',
        setelahIsi: (elemen, ruangan) => {
          elemen.setAttribute('data-id-ruangan', String(ruangan.id));
          ubin.set(String(ruangan.id), { elemen, ruangan, aliran: null, keadaanAliran: 'memuat' });
        },
      });
      if (!ubin.has(terpilih)) terpilih = null;
      aturTampilan(terpilih ? tampilan : 'semua');
    }

    for (const ruangan of daftar) {
      const satu = ubin.get(String(ruangan.id));
      // Saat dijeda, angkanya ikut diam bersama gambarnya.
      if (dijeda && satu.aliran && ruangan.kamera_online) continue;
      satu.ruangan = ruangan;
      aturAliran(satu);
      gambarUbin(satu);
    }
    gambarPanel();
    gambarJam();

    const aktif = daftar.filter((r) => r.kamera_online).length;
    isi(document, { ringkasan_kamera: `${aktif} dari ${daftar.length} kamera aktif` });
  }

  function aturTampilan(baru) {
    tampilan = baru;
    if (tampilan === 'satu' && !terpilih) terpilih = [...ubin.keys()][0] ?? null;

    area.setAttribute('data-tampilan', tampilan);
    for (const nama of ['semua', 'satu']) {
      document.querySelector(`[data-action="tampilan-${nama}"]`)
        .setAttribute('aria-pressed', String(nama === tampilan));
    }
    for (const satu of ubin.values()) gambarUbin(satu);
    gambarPanel();

    // Alamatnya ikut berubah supaya memuat ulang tetap di kamera yang sama.
    const alamat = new URL(location.href);
    if (tampilan === 'satu' && terpilih) alamat.searchParams.set('id', terpilih);
    else alamat.searchParams.delete('id');
    history.replaceState(history.state, '', alamat);
  }

  /** Ubin bergeser ke tempat barunya, bukan meloncat, bila peramban mendukung. */
  function pindahTampilan(baru, id = terpilih) {
    const ubah = () => {
      terpilih = id;
      aturTampilan(baru);
    };
    const tanpaGerak = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (tanpaGerak || !document.startViewTransition || document.fullscreenElement) {
      ubah();
      return;
    }

    const namai = (aktif) => {
      for (const [kunci, { elemen }] of ubin) {
        elemen.style.viewTransitionName = aktif ? `kamera-${kunci}` : '';
      }
    };
    namai(true);
    const peralihan = document.startViewTransition(ubah);
    // Peralihan yang terpotong (panah ditekan cepat) bukan galat.
    peralihan.ready.catch(() => {});
    peralihan.finished.catch(() => {}).then(() => namai(false));
  }

  function aturJeda(aktif) {
    dijeda = aktif;
    for (const satu of ubin.values()) {
      satu.aliran?.jeda(aktif);
      gambarUbin(satu);
    }
    gambarPanel();
    gambarJam();
    document.querySelector('[data-action="jeda-kamera"]').classList.toggle('is-dijeda', aktif);
    isi(document, { teks_jeda: aktif ? 'Lanjutkan' : 'Jeda' });
  }

  async function aturLayarPenuh() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await dinding.requestFullscreen();
    } catch {
      toast('Peramban ini tidak mengizinkan layar penuh.', { jenis: 'galat' });
    }
  }

  pasangAksi(document, {
    'tampilan-semua': () => pindahTampilan('semua'),
    'tampilan-satu': () => pindahTampilan('satu'),
    'pilih-kamera': ({ elemen }) => {
      const id = elemen.closest('[data-id-ruangan]').getAttribute('data-id-ruangan');
      const sudahBesar = tampilan === 'satu' && id === terpilih;
      pindahTampilan(sudahBesar ? 'semua' : 'satu', id);
    },
    'jeda-kamera': () => aturJeda(!dijeda),
    'layar-penuh': aturLayarPenuh,
  });

  // Panah kiri/kanan berpindah kamera selama satu kamera ditampilkan.
  document.addEventListener('keydown', (peristiwa) => {
    const arah = { ArrowLeft: -1, ArrowRight: 1 }[peristiwa.key];
    if (!arah || tampilan !== 'satu') return;
    if (peristiwa.altKey || peristiwa.ctrlKey || peristiwa.metaKey) return;
    const daftarId = [...ubin.keys()];
    if (daftarId.length === 0) return;
    peristiwa.preventDefault();
    const tujuan = (daftarId.indexOf(terpilih) + arah + daftarId.length) % daftarId.length;
    pindahTampilan('satu', daftarId[tujuan]);
  });

  /* ───────────────────────────── Sumber data ───────────────────────────── */

  function terimaGangguan(daftar) {
    gangguan = daftar ?? [];
    tampilkanBanner(gangguan);
    for (const satu of ubin.values()) gambarUbin(satu);
  }

  const hentikanRealtime = mulaiRealtime({
    saatStatus: terimaRuangan,
    saatGangguan: terimaGangguan,
  });
  const pewaktuJam = setInterval(gambarJam, 1000);

  window.addEventListener('beforeunload', () => {
    hentikanRealtime();
    clearInterval(pewaktuJam);
  });

  (async function muatAwal() {
    try {
      const [daftar, notifikasi] = await Promise.all([api.daftarRuangan(), api.notifikasi()]);
      terimaGangguan(notifikasi.aktif);
      terimaRuangan(daftar);
    } catch (galat) {
      if (galat.status === 401) return;
      toast(galat.pesanLengkap ?? 'Daftar kamera gagal dimuat.', { jenis: 'galat' });
      if (ubin.size === 0) {
        dinding.textContent = 'Daftar kamera belum dapat dimuat.';
        isi(document, { ringkasan_kamera: 'Kamera tidak dapat dimuat' });
      }
    }
  }());
}
