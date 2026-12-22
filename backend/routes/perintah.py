from datetime import timedelta
from fastapi import APIRouter, Depends, Request, Response
from database import q, catat
from config import now
from services.automation import R
from routes.common import *
import services.automation as inti
from utils import security
api = APIRouter(prefix="/api/v1")

@api.post("/ruangan/{i}/perintah")
async def perintah(i: int, b: dict, u=Depends(pengguna)):
    r, alat, aksi, menit = cari(i), b["perangkat"], b["aksi"], int(b.get("durasi_tahan_menit") or 60)
    if alat not in ("ac", "lampu") or aksi not in ("ON", "OFF") or menit not in (30, 60, 120):
        raise salah("Perangkat, aksi, atau durasi tidak dikenal.")
    if not inti.setel(r, alat, aksi == "ON"):
        catat("perintah", u["nama_pengguna"], r["kode"], f"{aksi} manual {alat} GAGAL")
        raise Galat(504, "perangkat_tidak_merespons", "Perintah gagal.", "Coba lagi atau hubungi Operator.")
    r["tahan_sampai"] = (now() + timedelta(minutes=menit)).isoformat()
    r["status_kendali"], r["daya_w"] = "manual", inti.alat.daya(r)
    inti.simpan(r)
    catat("perintah", u["nama_pengguna"], r["kode"], f"{aksi} manual {alat}, tahan {menit} menit")
    return dict(ruangan=r["kode"], ac=(r["ac"] or ["mati"])[0], lampu=r["lampu"], status_kendali="manual",
        tahan_sampai=r["tahan_sampai"],
        pesan=f"{'AC' if alat == 'ac' else 'Lampu'} {r['kode']} {'dinyalakan' if aksi == 'ON' else 'dimatikan'}, mode manual {menit} menit")

@api.delete("/ruangan/{i}/tahan")
async def lepas(i: int, u=Depends(pengguna)):
    r = cari(i)
    r["tahan_sampai"] = None; r.pop("_kosong", None)
    r["status_kendali"] = "otomatis" if r["kamera_online"] else "gangguan"
    inti.simpan(r)
    catat("perintah", u["nama_pengguna"], r["kode"], "Kembali ke mode otomatis")
    return dict(ruangan=r["kode"], status_kendali=r["status_kendali"], pesan=f"{r['kode']} kembali ke mode otomatis.")
