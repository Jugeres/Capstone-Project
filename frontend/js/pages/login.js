/**
 * S01 — Masuk Sistem (K3-F-01, K3-NF-13, K3-UI-03).
 *
 * Halaman ini satu-satunya yang tidak memanggil guard.lindungi(), karena
 * memang dibuka sebelum ada sesi.
 *
 * Yang dikerjakan di sini hanyalah mengirim isian dan menampilkan jawaban.
 * Pemeriksaan kata sandi, penghitungan percobaan gagal, dan penguncian akun
 * seluruhnya milik backend; frontend hanya menampilkan `pesan` dan `tindakan`
 * yang dikirimkannya.
 */

import * as api from '../core/api.js';
import { TEKS_PESAN } from '../core/auth.js';
import { HALAMAN_BERANDA } from '../core/config.js';
import { isi, kunciSelamaProses } from '../core/bind.js';

const parameter = new URLSearchParams(location.search);

/** Menampilkan satu baris pesan di kotak galat. `tenang` untuk kabar yang bukan galat. */
function tampilkanPesan(teks, tenang = false) {
  const kotak = document.getElementById('kotak-galat');
  if (!kotak) return;
  isi(kotak, { pesan_galat: teks });
  kotak.classList.toggle('is-tenang', tenang);
  kotak.hidden = !teks;
}

/** Menyusun alamat tujuan setelah berhasil masuk. */
function halamanTujuan() {
  // ?lanjut= diisi api.js ketika pengguna tadinya membuka halaman lain dan
  // ditolak dengan 401. Hanya nama berkas yang diterima, supaya nilai dari URL
  // tidak bisa dipakai mengalihkan ke alamat luar.
  const lanjut = parameter.get('lanjut') ?? '';
  const aman = /^[a-z0-9-]+\.html$/i.test(lanjut) ? lanjut : HALAMAN_BERANDA;

  const bawa = new URLSearchParams();
  if (parameter.get('mock')) bawa.set('mock', parameter.get('mock'));
  if (parameter.get('diam')) bawa.set('diam', parameter.get('diam'));
  // Dibaca ulang: mode bisa diganti saat halaman masuk sedang terbuka.
  const tema = new URLSearchParams(location.search).get('tema');
  if (tema) bawa.set('tema', tema);
  const ekor = bawa.toString();

  return ekor ? `${aman}?${ekor}` : aman;
}

/** Tombol mata: ganti tipe input antara password dan text. */
function pasangToggleSandi() {
  const input = document.getElementById('kata-sandi');
  const tombol = document.querySelector('.btn-lihat-sandi');
  if (!input || !tombol) return;

  tombol.addEventListener('click', () => {
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    tombol.setAttribute('aria-pressed', String(!showing));
    input.focus();
  });
}

function mulai() {
  const formulir = document.getElementById('form-masuk');
  if (!formulir) return;

  // Pesan bawaan dari halaman sebelumnya: sesi berakhir atau baru saja keluar.
  const pesanAwal = parameter.get('pesan');
  if (pesanAwal && TEKS_PESAN[pesanAwal]) tampilkanPesan(TEKS_PESAN[pesanAwal], pesanAwal === 'keluar');

  pasangToggleSandi();

  formulir.addEventListener('submit', async (peristiwa) => {
    peristiwa.preventDefault();
    tampilkanPesan('');

    const namaPengguna = document.getElementById('nama-pengguna')?.value.trim() ?? '';
    const kataSandi = document.getElementById('kata-sandi')?.value ?? '';

    if (!namaPengguna || !kataSandi) {
      tampilkanPesan('Nama pengguna dan kata sandi wajib diisi.');
      return;
    }

    // Tombol dikunci selama permintaan berjalan agar tidak terkirim dua kali.
    const tombol = formulir.querySelector('[data-action="masuk"]');
    const buka = kunciSelamaProses(tombol);

    try {
      await api.masuk(namaPengguna, kataSandi);
      location.replace(halamanTujuan());
    } catch (galat) {
      // Kalimat lengkap sudah berisi sebab dan tindakan (K3-UI-03), termasuk
      // sisa percobaan dan jam buka kunci dari backend (K3-NF-13).
      tampilkanPesan(galat.pesanLengkap ?? 'Terjadi gangguan. Coba lagi.');
      buka();
      document.getElementById('kata-sandi')?.focus();
    }
  });
}

mulai();
