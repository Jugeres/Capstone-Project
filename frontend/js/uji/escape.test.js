/**
 * Uji escape.js — pelolosan karakter HTML.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { lolosHtml, lolosAtribut } from '../core/escape.js';

test('karakter HTML dilolosi semuanya', () => {
  assert.equal(lolosHtml('<b>tebal</b>'), '&lt;b&gt;tebal&lt;/b&gt;');
  assert.equal(lolosHtml('a & b'), 'a &amp; b');
  assert.equal(lolosHtml('"kutip"'), '&quot;kutip&quot;');
  assert.equal(lolosHtml("'petik'"), '&#39;petik&#39;');
});

test('percobaan penyisipan skrip menjadi teks biasa', () => {
  const jahat = '<script>alert(1)</script>';
  const hasil = lolosHtml(jahat);
  assert.ok(!hasil.includes('<script'), 'tidak boleh menyisakan tag script');
  assert.equal(hasil, '&lt;script&gt;alert(1)&lt;/script&gt;');
});

test('ampersand dilolosi lebih dulu agar tidak dilolosi dua kali', () => {
  // Bila urutannya salah, "&lt;" akan menjadi "&amp;lt;".
  assert.equal(lolosHtml('&lt;'), '&amp;lt;');
});

test('nilai kosong menjadi string kosong, bukan "null"', () => {
  assert.equal(lolosHtml(null), '');
  assert.equal(lolosHtml(undefined), '');
  assert.equal(lolosHtml(0), '0');
});

test('lolosAtribut juga melolosi backtick', () => {
  assert.equal(lolosAtribut('a`b'), 'a&#96;b');
  assert.equal(lolosAtribut('<x>'), '&lt;x&gt;');
});
