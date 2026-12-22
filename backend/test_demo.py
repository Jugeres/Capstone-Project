"""=== TES DEMO === memakai perangkat tiruan."""
from datetime import timedelta
import pytest
from fastapi.testclient import TestClient
import main
from services import automation as inti
from config import now, DETIK_PER_MENIT

@pytest.fixture
def c(tmp_path):
    inti.mulai(tmp_path / "uji.db")
    return TestClient(main.app)  # tanpa lifespan: siklus dijalankan manual

def masuk(c, u="operator", s=None):
    return c.post("/api/v1/auth/masuk", json={"nama_pengguna": f"{u}.demo", "kata_sandi": s or f"mock-{u}-2026"})

def test_nyala_dan_mati_otomatis(c):
    r, t = inti.R[1], now()
    r["jumlah_orang"] = 2; inti.denyut(t); assert r["lampu"] == "mati"
    r["jumlah_orang"] = 3; inti.denyut(t); assert r["lampu"] == "menyala" and r["ac"] == ["menyala"] * 2
    r["jumlah_orang"] = 0; inti.denyut(t)
    inti.denyut(t + timedelta(seconds=4 * DETIK_PER_MENIT)); assert r["lampu"] == "menyala"
    inti.denyut(t + timedelta(seconds=5 * DETIK_PER_MENIT)); assert r["lampu"] == "mati"

def test_manual_menahan_otomatis(c):
    masuk(c)
    x = c.post("/api/v1/ruangan/1/perintah", json={"perangkat": "lampu", "aksi": "OFF", "durasi_tahan_menit": 30})
    assert x.json()["status_kendali"] == "manual"
    inti.R[1]["jumlah_orang"] = 20; inti.denyut(); assert inti.R[1]["lampu"] == "mati"

def test_kunci_akun(c):
    kode = [masuk(c, s="salah").status_code for _ in range(5)]
    assert kode == [401] * 4 + [423] and masuk(c).status_code == 423

def test_hak_akses(c):
    assert c.get("/api/v1/ruangan").status_code == 401
    masuk(c, "pengelola")
    assert c.put("/api/v1/parameter/1", json={"menit_kosong_mati": 7}).status_code == 403

def test_laporan_dan_ekspor(c):
    masuk(c)
    assert c.get("/api/v1/laporan").json()["baris"]
    assert c.get("/api/v1/laporan/ekspor?format=pdf").content.startswith(b"%PDF")
    assert c.get("/api/v1/laporan/ekspor?format=xlsx").content.startswith(b"PK")
