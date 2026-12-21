/**
 * Mode terang dan gelap.
 *
 * Dimuat di <head> sebagai skrip biasa (bukan module) supaya tema sudah
 * terpasang sebelum halaman digambar; module selalu ditunda, dan halaman gelap
 * akan sempat berkedip putih.
 *
 * Pilihan pengguna dibawa lewat alamat (?tema=gelap), sama seperti ?mock=1.
 * Sengaja tidak disimpan di peramban: frontend ini tidak menyimpan apa pun
 * (K3-NF-12, D-06, D-36, dijaga uji/aturan.test.js). Tanpa parameter, temanya
 * mengikuti setelan terang/gelap perangkat.
 */
{
  const akar = document.documentElement;
  const perangkatGelap = window.matchMedia('(prefers-color-scheme: dark)');

  const pilihan = () => {
    const nilai = new URLSearchParams(location.search).get('tema');
    return nilai === 'gelap' || nilai === 'terang' ? nilai : null;
  };

  /** Tombolnya memakai aria-pressed: ditekan berarti mode gelap menyala. */
  const tandaiTombol = () => {
    const gelap = akar.getAttribute('data-tema') === 'gelap';
    for (const tombol of document.querySelectorAll('[data-action="ganti-tema"]')) {
      tombol.setAttribute('aria-pressed', String(gelap));
      tombol.setAttribute('title', gelap ? 'Ganti ke mode terang' : 'Ganti ke mode gelap');
    }
  };

  const terapkan = (tema) => {
    akar.setAttribute('data-tema', tema);
    tandaiTombol();
    // Kanvas grafik tidak membaca variabel CSS, jadi perlu diberi tahu.
    document.dispatchEvent(new CustomEvent('tema-berubah'));
  };

  /** Berganti mode sambil memudar, bukan meloncat, bila peramban mendukung. */
  const terapkanHalus = (tema) => {
    const tanpaGerak = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (tanpaGerak || !document.startViewTransition) {
      terapkan(tema);
      return;
    }
    const peralihan = document.startViewTransition(() => terapkan(tema));
    // Peralihan yang terpotong (tombol ditekan dua kali) bukan galat.
    for (const janji of [peralihan.ready, peralihan.finished]) janji.catch(() => {});
  };

  const terapkanAwal = () => terapkan(pilihan() ?? (perangkatGelap.matches ? 'gelap' : 'terang'));

  /** Menitipkan pilihan ke tautan tepat sebelum dibuka, apa pun isi alamatnya. */
  const titipkanKeTautan = (peristiwa) => {
    const tautan = peristiwa.target.closest?.('a[href*=".html"]');
    const tema = pilihan();
    if (!tautan || !tema) return;
    const tujuan = new URL(tautan.href);
    if (tujuan.origin !== location.origin) return;
    tujuan.searchParams.set('tema', tema);
    tautan.href = tujuan.href;
  };

  terapkanAwal();
  document.addEventListener('DOMContentLoaded', tandaiTombol);
  perangkatGelap.addEventListener('change', terapkanAwal);
  for (const jenis of ['pointerdown', 'click']) {
    document.addEventListener(jenis, titipkanKeTautan, true);
  }

  document.addEventListener('click', (peristiwa) => {
    if (!peristiwa.target.closest('[data-action="ganti-tema"]')) return;
    const tema = akar.getAttribute('data-tema') === 'gelap' ? 'terang' : 'gelap';
    const alamat = new URL(location.href);
    alamat.searchParams.set('tema', tema);
    history.replaceState(history.state, '', alamat);
    terapkanHalus(tema);
  });
}
