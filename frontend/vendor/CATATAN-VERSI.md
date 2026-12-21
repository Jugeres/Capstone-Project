# Catatan berkas pihak ketiga

Folder ini berisi pustaka pihak ketiga yang **sengaja disimpan lokal**, bukan dimuat
dari CDN. Alasannya Content-Security-Policy `default-src 'self'` yang diminta ke
backend, sejalan dengan K3-C-13 yang membatasi komunikasi keluar.

## chart.umd.min.js

| Butir | Isi |
|---|---|
| Pustaka | Chart.js |
| Versi | **4.6.3** |
| Lisensi | MIT — salinan penuh di `LICENSE-chartjs.md` |
| Sumber | Registry npm, paket `chart.js@4` (`npm pack chart.js@4`) |
| Berkas asal | `package/dist/chart.umd.min.js` |
| Ukuran | 222.343 bait |
| SHA-256 | `aa7281a46b2bee72d57d87f710ff7d4e085b6c44681b0eb79556dd2513c96ea8` |
| Tanggal unduh | 19-12-2026 |
| Bentuk | UMD; menyediakan variabel global `Chart` |

### Cara memeriksa ulang keasliannya

```bash
npm pack chart.js@4.6.3
tar -xzf chart.js-4.6.3.tgz
sha256sum package/dist/chart.umd.min.js
```

Nilainya harus sama persis dengan baris SHA-256 di atas.

### Mengapa tidak ada pengadaptasi tanggal

Chart.js memerlukan `chartjs-adapter-date-fns` **dan** `date-fns` bila memakai sumbu
waktu. Keduanya tidak dipakai: grafik laporan memakai **sumbu kategori** dengan label
tanggal yang sudah diformat `format.js`. Dengan begitu hanya ada satu pustaka JavaScript pihak
ketiga di proyek ini, dan muatan halaman laporan tetap ringan untuk K3-NF-05
(laporan 1 bulan × 6 ruangan tampil ≤ 3 detik).

### Catatan untuk pemindai rahasia

Berkas ini tidak dipindai gitleaks di CI karena merupakan berkas pihak ketiga
termampatkan sepanjang 222 KB yang kerap memicu temuan palsu. Keasliannya dijamin
oleh SHA-256 di atas, bukan oleh pemindaian.

## figtree-latin.woff2

| Butir | Isi |
|---|---|
| Pustaka | Figtree (font variabel, tebal 300–900) |
| Versi paket | **5.3.1** |
| Lisensi | SIL OFL 1.1 — salinan penuh di `LICENSE-figtree.txt` |
| Sumber | Registry npm, paket `@fontsource-variable/figtree` |
| Berkas asal | `package/files/figtree-latin-wght-normal.woff2` |
| Ukuran | 20.156 bait |
| SHA-256 | `4ba7d3d096695818fe0686be4f1e82c6b05134e18a22260336130335027462dd` |
| Tanggal unduh | 19-12-2026 |
