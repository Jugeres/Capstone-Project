from fastapi import APIRouter, Depends, Request, Response
from database import q, catat
from config import now
from services.automation import R
from routes.common import *
import services.automation as inti
from utils import security
api = APIRouter(prefix="/api/v1")

@api.get("/notifikasi", dependencies=[Depends(pengguna)])
async def notifikasi():
    return dict(aktif=aktif(), riwayat=[dict(x) | {"aktif": bool(x["aktif"])}
                for x in q("SELECT * FROM notif ORDER BY id DESC LIMIT 100")])

@api.get("/log", dependencies=[Depends(pengguna)])
async def log(jenis: str = "aktivitas", ruangan: str = "", halaman: int = 1):
    di, a = "FROM log WHERE jenis=? AND (?='' OR kode_ruangan=?)", (jenis, ruangan, ruangan)
    total = q("SELECT count(*) n " + di, *a)[0]["n"]
    banyak = max(1, (total + 19) // 20); halaman = min(max(1, halaman), banyak)
    baris = [dict(x) for x in q(f"SELECT * {di} ORDER BY id DESC LIMIT 20 OFFSET ?", *a, (halaman - 1) * 20)]
    return dict(baris=baris, halaman=halaman, total_halaman=banyak, total=total)
