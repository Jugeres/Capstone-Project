import os, secrets, time
from fastapi import APIRouter, Depends, Request, Response
from database import q, catat
from config import now
from services.automation import R
from routes.common import *
import services.automation as inti
from utils import security
api = APIRouter(prefix="/api/v1")

@api.post("/deteksi")
async def deteksi(b: dict, req: Request):
    """Pintu masuk modul YOLO (Afzal). Header X-Kunci = env KUNCI_DETEKSI."""
    kunci = os.getenv("KUNCI_DETEKSI")
    if not kunci or not secrets.compare_digest(req.headers.get("x-kunci", "").encode(), kunci.encode()):
        raise Galat(403, "akses_ditolak", "Kunci deteksi salah.")
    r, n = cari(int(b["id_ruangan"])), int(b["jumlah_orang"])
    if not 0 <= n <= 200: raise salah("Jumlah orang 0–200.")
    r["jumlah_orang"], r["kamera_online"] = n, bool(b.get("kamera_online", True))
    r["_terlihat"] = time.time()
    r["_manual"] = True  # berhenti diacak oleh demo
    return {"pesan": "diterima"}
