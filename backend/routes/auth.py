import os, secrets, time
from fastapi import APIRouter, Depends, Request, Response
from database import q, catat
from config import now
from services.automation import R
from routes.common import *
import services.automation as inti
from utils import security
api = APIRouter(prefix="/api/v1")

@api.post("/auth/masuk")
async def masuk(b: dict, res: Response):
    nama, sandi = str(b["nama_pengguna"]), str(b["kata_sandi"])
    u = q("SELECT * FROM pengguna WHERE nama_pengguna=?", nama)
    u = u[0] if u else None
    kunci = Galat(423, "akun_terkunci", "Akun terkunci 15 menit setelah 5 kali gagal masuk.", "Coba lagi nanti.")
    if u and u["terkunci"] > time.time(): raise kunci
    if not u or not security.cocok(sandi, u["hash"]):
        if u:
            n = u["gagal"] + 1
            q("UPDATE pengguna SET gagal=?, terkunci=? WHERE nama_pengguna=?",
              n % 5, time.time() + 900 if n >= 5 else 0, nama)
            catat("aktivitas", nama, None, "Gagal masuk")
            if n >= 5: raise kunci
        raise Galat(401, "kredensial_salah", "Nama pengguna atau kata sandi salah.")
    if not u["aktif"]: raise Galat(403, "akun_nonaktif", "Akun ini sudah dinonaktifkan.", "Hubungi Operator.")
    q("UPDATE pengguna SET gagal=0 WHERE nama_pengguna=?", nama)
    token = secrets.token_urlsafe(32)
    security.sesi[token] = [nama, time.time()]
    res.set_cookie("sesi", token, httponly=True, samesite="strict", secure=os.getenv("HTTPS") == "1")
    catat("aktivitas", nama, None, "Masuk ke sistem")
    return dict(nama=u["nama"], peran=u["peran"], nama_pengguna=nama)

@api.post("/auth/keluar")
async def keluar(req: Request, res: Response):
    s = security.sesi.pop(req.cookies.get("sesi"), None)
    if s: catat("aktivitas", s[0], None, "Keluar dari sistem")
    res.delete_cookie("sesi")
    return {"pesan": "Berhasil keluar."}

@api.get("/auth/sesi")
async def sesi(u=Depends(pengguna)):
    return {k: u[k] for k in ("nama", "peran", "nama_pengguna")} | {"wajib_ganti_sandi": bool(u["wajib_ganti_sandi"])}

@api.put("/auth/kata-sandi")
async def sandi(b: dict, u=Depends(pengguna)):
    # 422, bukan 401, agar frontend tidak menganggap sesi habis
    if not security.cocok(str(b["sandi_lama"]), u["hash"]): raise salah("Kata sandi lama salah.")
    if len(str(b["sandi_baru"])) < 8: raise salah("Kata sandi baru minimal 8 karakter.")
    q("UPDATE pengguna SET hash=?, wajib_ganti_sandi=0 WHERE nama_pengguna=?",
      security.hash_sandi(str(b["sandi_baru"])), u["nama_pengguna"])
    catat("aktivitas", u["nama_pengguna"], None, "Ganti kata sandi sendiri")
    return {"pesan": "Kata sandi berhasil diganti."}

@api.get("/kesehatan")
async def kesehatan(): return {"status": "sehat", "waktu": now().isoformat()}
