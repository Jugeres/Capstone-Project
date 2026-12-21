/**
 * Dialog konfirmasi perintah manual (K3-UI-05).
 *
 * "Setiap perintah manual menampilkan dialog konfirmasi berisi nama ruangan,
 * perangkat, aksi, dan durasi tahan." Tidak ada jalan pintas: perintah hanya
 * terkirim setelah dialog ini dikonfirmasi.
 *
 * Markupnya milik desain (`<dialog id="dialog-konfirmasi">` di styleguide),
 * lengkap dengan tiga kelompok radio: dialog_perangkat, dialog_aksi, dan
 * dialog_durasi. Berkas ini hanya mengisi, membaca, dan membuka-menutupnya.
 */

import { isi } from '../core/bind.js';
import { durasi as formatDurasi } from '../core/format.js';

/** Nama aksi di tampilan ↔ nilai yang diminta API-05. */
const AKSI_KE_API = { nyalakan: 'ON', matikan: 'OFF' };

/** Kata benda perangkat untuk kalimat tombol konfirmasi. */
const NAMA_PERANGKAT = { semua: 'Lampu dan AC', ac: 'AC', lampu: 'Lampu' };

function nilaiRadio(dialog, nama) {
  const terpilih = dialog.querySelector(`input[name="${nama}"]:checked`);
  return terpilih ? terpilih.value : null;
}

function pilihRadio(dialog, nama, nilai) {
  const sasaran = dialog.querySelector(`input[name="${nama}"][value="${nilai}"]`);
  if (sasaran) sasaran.checked = true;
}

/**
 * Membaca pilihan yang sedang aktif di dialog.
 * @returns {{perangkat: string, aksi: string, durasiMenit: number}}
 */
function bacaPilihan(dialog) {
  return {
    perangkat: nilaiRadio(dialog, 'dialog_perangkat') ?? 'semua',
    aksi: nilaiRadio(dialog, 'dialog_aksi') ?? 'matikan',
    durasiMenit: Number(nilaiRadio(dialog, 'dialog_durasi') ?? 60),
  };
}

/**
 * Menyusun ulang tulisan tombol konfirmasi agar selalu mencerminkan pilihan.
 * Inilah yang membuat keempat unsur K3-UI-05 benar-benar terbaca sebelum klik.
 */
function perbaruiTombol(dialog, kodeRuangan) {
  const tombol = dialog.querySelector('[data-konfirmasi-utama]');
  if (!tombol) return;
  const { perangkat, aksi, durasiMenit } = bacaPilihan(dialog);
  const kata = aksi === 'nyalakan' ? 'Nyalakan' : 'Matikan';
  tombol.textContent =
    `${kata} ${NAMA_PERANGKAT[perangkat] ?? perangkat} ${kodeRuangan} selama ${formatDurasi(durasiMenit)}`;
}

/**
 * Membuka dialog dan menunggu keputusan pengguna.
 *
 * @param {object} opsi
 * @param {string} opsi.kodeRuangan misalnya "A-203"
 * @param {'nyalakan'|'matikan'} [opsi.aksiAwal] aksi yang dipilih lebih dulu
 * @param {number} [opsi.durasiBawaan] durasi tahan bawaan dari parameter ruangan
 * @returns {Promise<{perangkat: string, aksi: 'ON'|'OFF', durasiMenit: number}|null>}
 *          null bila pengguna membatalkan
 */
export function konfirmasiPerintah({ kodeRuangan, aksiAwal = 'matikan', durasiBawaan = 60 }) {
  const dialog = document.getElementById('dialog-konfirmasi');

  // Tanpa dialog, perintah TIDAK boleh dikirim diam-diam — K3-UI-05 mewajibkannya.
  if (!dialog || typeof dialog.showModal !== 'function') {
    return Promise.reject(
      new Error('Dialog konfirmasi (#dialog-konfirmasi) tidak ada di halaman ini.'),
    );
  }

  isi(dialog, { kode_ruangan_dialog: kodeRuangan });
  pilihRadio(dialog, 'dialog_aksi', aksiAwal);
  pilihRadio(dialog, 'dialog_durasi', String(durasiBawaan));
  perbaruiTombol(dialog, kodeRuangan);

  const pemutus = new AbortController();
  const { signal } = pemutus;

  return new Promise((selesai) => {
    let sudah = false;

    const tutup = (hasil) => {
      if (sudah) return;
      sudah = true;
      pemutus.abort(); // melepas semua pendengar sekaligus
      if (dialog.open) dialog.close();
      selesai(hasil);
    };

    // Setiap perubahan pilihan memperbarui tulisan tombol.
    dialog.addEventListener('change', () => perbaruiTombol(dialog, kodeRuangan), { signal });

    dialog.addEventListener('click', (peristiwa) => {
      const tombol = peristiwa.target.closest('button');
      if (!tombol) return;

      if (tombol.hasAttribute('data-konfirmasi-utama')) {
        const pilihan = bacaPilihan(dialog);
        tutup({
          perangkat: pilihan.perangkat,
          aksi: AKSI_KE_API[pilihan.aksi] ?? 'OFF',
          durasiMenit: pilihan.durasiMenit,
        });
        return;
      }

      if (tombol.getAttribute('data-action') === 'tutup-dialog') tutup(null);
    }, { signal });

    // Tombol Esc dan penutupan bawaan <dialog> dihitung sebagai batal.
    dialog.addEventListener('cancel', () => tutup(null), { signal });
    dialog.addEventListener('close', () => tutup(null), { signal });

    dialog.showModal();

    // Fokus diletakkan pada pilihan pertama agar bisa dioperasikan dengan
    // papan ketik saja (syarat pengujian aksesibilitas).
    dialog.querySelector('input[name="dialog_perangkat"]:checked')?.focus();
  });
}

/**
 * Dialog konfirmasi umum untuk tindakan yang sulit dibatalkan.
 *
 * Dipakai layar Pengaturan sebelum menghapus ruangan. Dipisahkan dari
 * konfirmasiPerintah() karena isinya memang berbeda: tidak ada perangkat, aksi,
 * maupun durasi — hanya satu pertanyaan dan dua tombol.
 *
 * Sama seperti dialog perintah, bila markupnya tidak ada fungsi ini MENOLAK,
 * bukan melanjutkan diam-diam. Tindakan yang perlu konfirmasi tidak boleh
 * berjalan hanya karena dialognya hilang.
 *
 * @param {object} opsi
 * @param {string} opsi.pesan kalimat pertanyaan
 * @param {string} opsi.labelTombol teks tombol yang meneruskan tindakan
 * @returns {Promise<boolean>} true bila pengguna menekan tombol teruskan
 */
export function konfirmasi({ pesan, labelTombol }) {
  const dialog = document.getElementById('dialog-konfirmasi-umum');

  if (!dialog || typeof dialog.showModal !== 'function') {
    return Promise.reject(
      new Error(
        'Dialog konfirmasi umum (#dialog-konfirmasi-umum) tidak ditemukan di halaman ini, '
        + 'jadi tindakan dibatalkan.',
      ),
    );
  }

  return new Promise((selesai) => {
    const pembatal = new AbortController();
    const tutup = (hasil) => {
      pembatal.abort();
      if (dialog.open) dialog.close();
      selesai(hasil);
    };

    isi(dialog, { pesan_konfirmasi: pesan });

    const tombolTeruskan = dialog.querySelector('[data-konfirmasi-utama]');
    if (tombolTeruskan) tombolTeruskan.textContent = labelTombol;

    dialog.addEventListener(
      'click',
      (peristiwa) => {
        const tombol = peristiwa.target.closest('button');
        if (!tombol) return;
        if (tombol.hasAttribute('data-konfirmasi-utama')) tutup(true);
        if (tombol.dataset.action === 'tutup-dialog') tutup(false);
      },
      { signal: pembatal.signal },
    );

    // Tombol Esc menutup <dialog> tanpa melewati penanganan klik di atas.
    dialog.addEventListener('cancel', () => tutup(false), { signal: pembatal.signal });

    dialog.showModal();
  });
}
