/**
 * Uji format.js. Memakai node:test bawaan Node, tanpa framework tambahan.
 * Jalankan dari folder frontend/js:  node --test uji/
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  angka, daya, energi, rupiah, tanggal, waktu, waktuDetik, tanggalWaktu,
  durasi, hitungMundur, penghitungKosong, tanggalIso, KOSONG,
} from '../core/format.js';

test('angka memakai titik ribuan dan koma desimal (id-ID)', () => {
  assert.equal(angka(1234567), '1.234.567');
  assert.equal(angka(1234567.891, 2), '1.234.567,89');
  assert.equal(angka(0), '0');
});

test('daya memakai W di bawah 1.000 dan kW di atasnya', () => {
  assert.equal(daya(350), '350 W');
  assert.equal(daya(999), '999 W');
  assert.equal(daya(1000), '1,0 kW');
  assert.equal(daya(1540), '1,5 kW');
});

test('energi selalu kWh dengan satu desimal', () => {
  assert.equal(energi(12.45), '12,5 kWh');
  assert.equal(energi(0), '0,0 kWh');
});

test('rupiah memakai awalan Rp dan spasi biasa, bukan spasi tak-putus', () => {
  assert.equal(rupiah(18059), 'Rp 18.059');
  // Spasi tak-putus dari Intl pernah membuat perbandingan teks gagal.
  assert.ok(!rupiah(18059).includes('\u00A0'));
});

test('nol dibedakan dari data yang tidak ada', () => {
  // Ini pernah salah: Number(null) bernilai 0, sehingga data hilang tampil "0 W".
  assert.equal(daya(0), '0 W');
  assert.equal(daya(null), KOSONG);
  assert.equal(daya(undefined), KOSONG);
  assert.equal(rupiah(''), KOSONG);
  assert.equal(angka('bukan angka'), KOSONG);
});

test('tanggal dan waktu memakai WIB, bukan zona komputer', () => {
  // 07:05 UTC = 14:05 WIB pada hari yang sama.
  assert.equal(tanggal('2026-12-19T07:05:00Z'), '19 Des 2026');
  assert.equal(waktu('2026-12-19T07:05:00Z'), '14:05');
  assert.equal(tanggalWaktu('2026-12-19T07:05:00Z'), '19 Des 2026, 14:05');

  // 17:30 UTC = 00:30 WIB keesokan harinya — menguji pergantian tanggal.
  assert.equal(tanggal('2026-12-19T17:30:00Z'), '20 Des 2026');
  assert.equal(waktu('2026-12-19T17:30:00Z'), '00:30');
});

test('tanggalIso memakai tanggal WIB, juga antara pukul 00.00 dan 07.00', () => {
  // 17:30 UTC = 00:30 WIB keesokan harinya. Ini pernah salah: masih tanggal 19.
  const lewatTengahMalam = new Date('2026-12-19T17:30:00Z');
  assert.equal(tanggalIso(0, lewatTengahMalam), '2026-12-20');
  assert.equal(tanggalIso(29, lewatTengahMalam), '2026-11-21');

  assert.equal(tanggalIso(0, new Date('2026-12-19T16:59:00Z')), '2026-12-19');
  assert.equal(tanggalIso(1, new Date('2026-12-31T17:00:00Z')), '2026-12-31', 'melewati pergantian tahun');
});

test('pemisah jam selalu titik dua, bukan titik', () => {
  // Locale id-ID bawaan menulis "14.05"; dashboard memakai "14:05".
  assert.ok(waktu('2026-12-19T07:05:00Z').includes(':'));
  assert.ok(!waktu('2026-12-19T07:05:00Z').includes('.'));
});

test('tanggal yang tidak sah menjadi tanda kosong', () => {
  assert.equal(tanggal(''), KOSONG);
  assert.equal(tanggal('bukan tanggal'), KOSONG);
  assert.equal(waktu(null), KOSONG);
});

test('durasi menit menjadi kalimat jam dan menit', () => {
  assert.equal(durasi(30), '30 menit');
  assert.equal(durasi(60), '1 jam');
  assert.equal(durasi(90), '1 jam 30 menit');
  assert.equal(durasi(120), '2 jam');
});

test('hitung mundur mode tahan', () => {
  assert.equal(hitungMundur(492000), '08:12');
  assert.equal(hitungMundur(3930000), '1:05:30');
  assert.equal(hitungMundur(-5000), '00:00', 'waktu habis tidak boleh negatif');
});

test('penghitung ruangan kosong sesuai K3-C-07', () => {
  assert.equal(penghitungKosong(2, 5), 'Kosong 2 dari 5 menit');
  assert.equal(penghitungKosong(0, 5), 'Kosong 0 dari 5 menit');
});

test('waktuDetik memakai jam WIB dan dua angka detik', () => {
  assert.equal(waktuDetik(new Date('2026-12-19T17:30:05Z')), '00:30:05');
  assert.equal(waktuDetik(null), KOSONG);
});
