/**
 * Pesan sementara (toast) untuk kabar singkat, misalnya "Server tidak dapat
 * dihubungi, coba lagi".
 *
 * Desain belum menyediakan wadahnya (tercatat sebagai D-09 di
 * docs/frontend-permintaan-ke-desain.md). Sampai wadah itu ada, berkas ini
 * membuatnya sendiri di dalam JavaScript — tidak menyunting berkas desain.
 * Begitu desain menyediakan `#wadah-toast`, wadah itulah yang dipakai.
 */

const ID_WADAH = 'wadah-toast';
const TAHAN_MS = 6000;

function ambilWadah() {
  let wadah = document.getElementById(ID_WADAH);
  if (wadah) return wadah;

  wadah = document.createElement('div');
  wadah.id = ID_WADAH;
  wadah.className = 'wadah-toast';
  // Pembaca layar mengumumkan isinya tanpa memindahkan fokus pengguna.
  wadah.setAttribute('role', 'status');
  wadah.setAttribute('aria-live', 'polite');
  document.body.appendChild(wadah);
  return wadah;
}

/**
 * Menampilkan satu pesan singkat.
 * @param {string} pesan
 * @param {{jenis?: 'info'|'galat'}} [opsi]
 */
export function toast(pesan, opsi = {}) {
  if (!pesan) return;
  const wadah = ambilWadah();

  const baris = document.createElement('p');
  baris.className = opsi.jenis === 'galat' ? 'toast is-error' : 'toast';
  // textContent, bukan innerHTML — pesan bisa berasal dari server.
  baris.textContent = pesan;
  wadah.appendChild(baris);

  setTimeout(() => baris.remove(), TAHAN_MS);
}
