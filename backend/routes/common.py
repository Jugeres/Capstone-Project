import time
from fastapi import Depends, Request
from database import q, catat
from services.automation import R
from utils.security import sesi

class Galat(Exception):
    def __init__(s, status, galat, pesan, tindakan=""):
        s.status, s.isi = status, dict(galat=galat, pesan=pesan, tindakan=tindakan)

def salah(pesan): return Galat(422, "nilai_di_luar_batas", pesan, "Perbaiki nilainya, lalu coba lagi.")

def pengguna(req: Request, sentuh=True):
    s = sesi.get(req.cookies.get("sesi"))
    u = s and time.time() - s[1] <= 1800 and q("SELECT * FROM pengguna WHERE nama_pengguna=? AND aktif=1", s[0])
    if not u: raise Galat(401, "sesi_berakhir", "Sesi berakhir, silakan masuk lagi.")
    if sentuh: s[1] = time.time()
    u = dict(u[0])
    if u["wajib_ganti_sandi"] and "/auth/" not in req.url.path:
        raise Galat(403, "wajib_ganti_sandi", "Ganti kata sandi sementara terlebih dahulu.")
    return u

def operator(u=Depends(pengguna)):
    if u["peran"] != "operator":
        catat("aktivitas", u["nama_pengguna"], None, "Akses ditolak")
        raise Galat(403, "akses_ditolak", "Akses ditolak. Hanya Operator yang diizinkan.", "Hubungi Operator.")
    return u

def cari(i):
    if i not in R: raise Galat(404, "ruangan_tidak_ada", "Ruangan tidak ditemukan.")
    return R[i]

def tampil(r):
    d = {k: v for k, v in r.items() if not k.startswith("_") and k != "parameter"}
    return d | {"menit_kosong_mati": r["parameter"]["menit_kosong_mati"]}

def aktif(): return [dict(x) | {"aktif": True} for x in q("SELECT * FROM notif WHERE aktif=1 ORDER BY id DESC")]
