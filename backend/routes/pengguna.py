import secrets
from fastapi import APIRouter, Depends, Request, Response
from database import q, catat
from config import now
from services.automation import R
from routes.common import *
import services.automation as inti
from utils import security
api = APIRouter(prefix="/api/v1")

@api.get("/pengguna", dependencies=[Depends(operator)])
async def akun():
    return [dict(x) | {"aktif": bool(x["aktif"]), "wajib_ganti_sandi": bool(x["wajib_ganti_sandi"])}
            for x in q("SELECT nama_pengguna,nama,peran,aktif,wajib_ganti_sandi FROM pengguna")]

PERAN = ("operator", "pengelola_bau")

@api.post("/pengguna")
async def akun_baru(b: dict, u=Depends(operator)):
    n, nama = str(b["nama_pengguna"]).strip(), str(b.get("nama", "")).strip()
    if not (4 <= len(n) <= 30 and 0 < len(nama) <= 100 and b["peran"] in PERAN): raise salah("Isian akun tidak valid.")
    if q("SELECT 1 FROM pengguna WHERE nama_pengguna=?", n):
        raise Galat(409, "nama_pengguna_dipakai", "Nama pengguna sudah terdaftar.", "Gunakan nama lain.")
    s = secrets.token_urlsafe(9)
    q("INSERT INTO pengguna(nama_pengguna,nama,peran,hash,wajib_ganti_sandi) VALUES(?,?,?,?,1)",
      n, nama, b["peran"], security.hash_sandi(s))
    catat("aktivitas", u["nama_pengguna"], None, f"Tambah akun {n}")
    return dict(nama_pengguna=n, kata_sandi_sementara=s, pesan=f"Akun {n} dibuat. Kata sandi sementara wajib diganti.")

@api.put("/pengguna/{n}")
async def akun_ubah(n: str, b: dict, u=Depends(operator)):
    x = q("SELECT nama,peran,aktif FROM pengguna WHERE nama_pengguna=?", n)
    if not x: raise Galat(404, "akun_tidak_ada", "Akun tidak ditemukan.")
    lama = dict(x[0]) | {"aktif": bool(x[0]["aktif"])}
    baru = lama | {k: b[k] for k in lama if k in b}
    if baru["peran"] not in PERAN: raise salah("Peran tidak dikenal.")
    if n == u["nama_pengguna"] and (not baru["aktif"] or baru["peran"] != "operator"):
        raise Galat(409, "tidak_boleh_nonaktifkan_diri", "Akun yang sedang dipakai tidak dapat diturunkan atau dinonaktifkan.")
    q("UPDATE pengguna SET nama=?,peran=?,aktif=? WHERE nama_pengguna=?", baru["nama"], baru["peran"], bool(baru["aktif"]), n)
    catat("aktivitas", u["nama_pengguna"], None, f"Ubah akun {n}")
    return dict(lama=lama, baru=baru, pesan=f"Akun {n} tersimpan.")
