/** Uji validasi.js — fungsi murni, tanpa DOM. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { periksaRentangTanggal, periksaAngka } from '../core/validasi.js';

test('rentang tanggal yang benar lolos', () => {
  const hasil = periksaRentangTanggal({ dari: '2026-12-01', sampai: '2026-12-31' });
  assert.equal(hasil.valid, true);
  assert.equal(hasil.pesan, '');
});

test('tanggal akhir sebelum tanggal mulai ditolak dengan kalimat yang tepat', () => {
  const hasil = periksaRentangTanggal({ dari: '2026-12-31', sampai: '2026-12-01' });
  assert.equal(hasil.valid, false);
  assert.equal(hasil.pesan, 'Tanggal akhir harus setelah tanggal mulai.');
});

test('tanggal akhir sama dengan tanggal mulai juga ditolak', () => {
  const hasil = periksaRentangTanggal({ dari: '2026-12-01', sampai: '2026-12-01' });
  assert.equal(hasil.valid, false);
});

test('tanggal kosong ditolak', () => {
  assert.equal(periksaRentangTanggal({ dari: '', sampai: '2026-12-01' }).valid, false);
  assert.equal(periksaRentangTanggal({ dari: '2026-12-01', sampai: '' }).valid, false);
});

test('tanggal yang tidak terbaca ditolak', () => {
  assert.equal(periksaRentangTanggal({ dari: 'kemarin', sampai: 'besok' }).valid, false);
});

test('periksaAngka menghormati batas dari struktur tabel', () => {
  // ambang minimal orang 1–20 (C300 R2 §3.2d)
  assert.equal(periksaAngka(3, { min: 1, maks: 20 }, 'Minimal jumlah orang').valid, true);
  assert.equal(periksaAngka(25, { min: 1, maks: 20 }, 'Minimal jumlah orang').pesan,
    'Minimal jumlah orang harus antara 1 dan 20.');
  assert.equal(periksaAngka(0, { min: 1, maks: 20 }, 'Minimal jumlah orang').valid, false);
});

test('periksaAngka membedakan nol dari kosong', () => {
  // jumlah AC boleh 0 (CHECK 0–4), tetapi kosong tetap ditolak.
  assert.equal(periksaAngka(0, { min: 0, maks: 4 }, 'Jumlah AC').valid, true);
  assert.equal(periksaAngka('', { min: 0, maks: 4 }, 'Jumlah AC').pesan, 'Jumlah AC wajib diisi.');
});

test('periksaAngka menolak yang bukan angka', () => {
  assert.equal(periksaAngka('tiga', { min: 1, maks: 20 }, 'Minimal jumlah orang').pesan,
    'Minimal jumlah orang harus berupa angka.');
});

test('batas hanya minimum: baseline kWh >= 0', () => {
  assert.equal(periksaAngka(0, { min: 0 }, 'Baseline kWh').valid, true);
  assert.equal(periksaAngka(-1, { min: 0 }, 'Baseline kWh').pesan,
    'Baseline kWh tidak boleh kurang dari 0.');
});
