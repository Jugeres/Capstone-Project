# Backend

Letakkan folder `backend` di dalam `BAU Project`, sejajar dengan `frontend`.

    cd backend
    pip install -r requirements.txt
    python -m pytest -q
    python -m uvicorn main:app --port 8000

Buka http://127.0.0.1:8000 (TANPA ?mock=1). Akun demo sama dengan README frontend.

Variabel lingkungan: DEMO=0 (mode asli, wajib ADMIN_SANDI), DETIK_PER_MENIT=5 (demo cepat),
KUNCI_DETEKSI (modul YOLO mengirim ke POST /api/v1/deteksi), TELEGRAM_TOKEN, TELEGRAM_CHAT_ID,
HTTPS=1, DB (lokasi basis data). Dokumentasi API: /docs.
Basis data demo (data_demo.db) terpisah dari data asli (data.db).
Jalankan satu proses saja (sesi dan status ruangan disimpan di memori).

## Demo dan asli
- `demo/` dan `test_demo.py`: TIRUAN.
- `integrations/`: ASLI. Tuya dan MQTT belum diuji dengan perangkat.
- Mode asli: salin perangkat.contoh.json menjadi perangkat.json (keenam ruangan), set DEMO=0 dan ADMIN_SANDI.

## Belum ada
PostgreSQL, endpoint /perangkat (alamat diisi di perangkat.json), gambar kamera,
kirim ulang/pengingat Telegram, penghematan per baris laporan, estimasi kWh saat sensor mati.
