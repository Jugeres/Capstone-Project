// Konfigurasi ESLint sederhana (flat config). Sengaja tanpa plugin tambahan
// supaya mudah dijelaskan dan tidak perlu dipasang satu per satu.
export default [
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        // Lingkungan peramban yang kita pakai.
        window: 'readonly',
        document: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        AbortController: 'readonly',
        EventSource: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        performance: 'readonly',
        location: 'readonly',
        history: 'readonly',
        // sessionStorage saja, dan localStorage sengaja TIDAK didaftarkan: dengan
        // begitu setiap pemakaian localStorage langsung ditandai ESLint sebagai
        // global tak dikenal. Satu-satunya pemakainya core/mock.js (lihat D-36).
        sessionStorage: 'readonly',
        Intl: 'readonly',
        Blob: 'readonly',
        FormData: 'readonly',
        Event: 'readonly',
        CustomEvent: 'readonly',
        HTMLElement: 'readonly',
        Node: 'readonly',
        requestAnimationFrame: 'readonly',
        cancelAnimationFrame: 'readonly',
        // Chart.js dimuat sebagai UMD dari frontend/vendor/ pada tahap 4.
        Chart: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-undef': 'error',
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
  {
    // demo.js milik Gemini: skrip peragaan tampilan, bukan wilayah kami.
    // Tidak dilint agar gaya penulisannya tidak dipaksa berubah.
    ignores: ['**/demo.js'],
  },
];
