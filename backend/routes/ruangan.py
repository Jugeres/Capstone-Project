import re
from datetime import timedelta
from fastapi import APIRouter, Depends, Request, Response
from database import q, catat
from config import now
from services.automation import R
from routes.common import *
import services.automation as inti
from utils import security
api = APIRouter(prefix="/api/v1")

@api.get("/ruangan", dependencies=[Depends(pengguna)])
async def semua(): return [tampil(r) for r in R.values()]

@api.get("/ruangan/{i}", dependencies=[Depends(pengguna)])
async def detail(i: int):
    r = cari(i)
    batas = now() - timedelta(hours=23)
    jam = []
    for n in range(24):
        t = batas + timedelta(hours=n)
        x = q("SELECT wh,orang FROM energi WHERE id_ruangan=? AND tanggal=? AND jam=?", i, str(t.date()), t.hour)
        jam.append(dict(jam=t.hour, daya_w=round(x[0]["wh"]) if x else 0, jumlah_orang=x[0]["orang"] if x else 0))
    return tampil(r) | {"parameter": r["parameter"], "riwayat_24_jam": jam}

def isian(b, lama):
    ac = int(b.get("jumlah_ac", lama["jumlah_ac"]))
    daya = float(b.get("daya_nominal_kw", lama["daya_nominal_kw"]))
    base = float(b.get("baseline_kwh_minggu", lama["baseline_kwh_minggu"]))
    if not (0 <= ac <= 4 and 0 < daya <= 10 and base >= 0): raise salah("Jumlah AC 0–4, daya 0–10 kW, baseline ≥ 0.")
    return dict(jumlah_ac=ac, daya_nominal_kw=daya, baseline_kwh_minggu=base, aktif=bool(b.get("aktif", lama["aktif"])))

@api.post("/ruangan")
async def tambah(b: dict, u=Depends(operator)):
    kode = str(b["kode"]).strip()
    if not re.fullmatch(r"A-2\d\d", kode): raise salah("Kode ruangan harus berpola A-2xx.")
    if any(r["kode"] == kode for r in R.values()):
        raise Galat(409, "kode_sudah_dipakai", f"Kode {kode} sudah terdaftar.", "Gunakan kode lain.")
    r = inti.ruangan_baru(max(R, default=0) + 1, kode)
    r.update(isian(b, r), kamera_online=False, status_kendali="gangguan",
             perangkat=[{"jenis": j, "status_koneksi": "offline"} for j in ("cctv", "switch")])
    r["ac"] = ["mati"] * r["jumlah_ac"]
    R[r["id"]] = r; inti.simpan(r)
    catat("aktivitas", u["nama_pengguna"], kode, f"Tambah ruangan {kode}")
    return dict(id=r["id"], kode=kode, pesan=f"Ruangan {kode} ditambahkan.")

@api.put("/ruangan/{i}")
async def ubah(i: int, b: dict, u=Depends(operator)):
    r = cari(i)
    baru = isian(b, r)
    lama = {k: r[k] for k in baru}
    r.update(baru)
    r["ac"] = (r["ac"] + ["mati"] * 4)[:r["jumlah_ac"]]
    inti.simpan(r)
    catat("aktivitas", u["nama_pengguna"], r["kode"], f"Ubah data ruangan: {lama} → {baru}")
    return dict(lama=lama, baru=baru, pesan=f"Data ruangan {r['kode']} tersimpan.")

@api.delete("/ruangan/{i}")
async def hapus(i: int, u=Depends(operator)):
    r = cari(i)
    if r["perangkat"]:
        raise Galat(409, "ruangan_masih_dipakai", "Ruangan masih memiliki perangkat.", "Nonaktifkan ruangan ini.")
    del R[i]; q("DELETE FROM ruangan WHERE id=?", i)
    catat("aktivitas", u["nama_pengguna"], r["kode"], "Hapus ruangan")
    return {"pesan": f"Ruangan {r['kode']} dihapus."}

@api.get("/parameter/{i}", dependencies=[Depends(pengguna)])
async def baca(i: int): return cari(i)["parameter"]

@api.put("/parameter/{i}")
async def atur(i: int, b: dict, u=Depends(operator)):
    r = cari(i); lama = dict(r["parameter"])
    baru = lama | {k: int(v) for k, v in b.items() if k in lama}
    if not (1 <= baru["min_orang_nyala"] <= 20 and 1 <= baru["menit_kosong_mati"] <= 60
            and baru["durasi_tahan_bawaan"] in (30, 60, 120)):
        raise salah("Ambang 1–20 orang, waktu tunggu 1–60 menit, durasi 30/60/120.")
    r["parameter"] = baru; inti.simpan(r)
    catat("aktivitas", u["nama_pengguna"], r["kode"], f"Ubah parameter: {lama} → {baru}")
    return dict(lama=lama, baru=baru, pesan="Parameter tersimpan.")
