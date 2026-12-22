"""Mesin aturan (C200 Tabel 2.3)."""
import asyncio, json, os
from datetime import datetime
import database
from config import DEMO, DETIK_PER_MENIT, TUNGGU_AC, now
from database import q, catat
from utils.security import sesi, hash_sandi
from services.notification import gangguan
from demo import simulator
if DEMO:
    alat = simulator.Sim()
else:
    from integrations.tuya import Tuya
    alat = Tuya()
R = {}

def simpan(r):
    q("INSERT OR REPLACE INTO ruangan VALUES(?,?)", r["id"],
      json.dumps({k: v for k, v in r.items() if not k.startswith("_")}))

def ruangan_baru(i, kode, jumlah_ac=2, daya=2.13, baseline=75.79):
    return dict(id=i, kode=kode, jumlah_ac=jumlah_ac, daya_nominal_kw=daya, baseline_kwh_minggu=baseline,
        aktif=True, perangkat=[{"jenis": j, "status_koneksi": "online" if DEMO else "offline"}
                               for j in ("cctv", "switch", "ir", "energi")],
        jumlah_orang=0, kamera_online=DEMO, lampu="mati", ac=["mati"] * jumlah_ac,
        status_ac_terverifikasi=True, daya_w=0, kwh_hari_ini=0, status_kendali="otomatis" if DEMO else "gangguan",
        tahan_sampai=None, menit_kosong=0, diperbarui=now().isoformat(),
        parameter=dict(min_orang_nyala=3, menit_kosong_mati=5, durasi_tahan_bawaan=60))

def setel(r, jenis, hidup):
    if not alat.perintah(r, jenis, hidup): return False
    nilai = "menyala" if hidup else "mati"
    if jenis == "lampu": r["lampu"] = nilai
    else:
        r["ac"] = [nilai] * r["jumlah_ac"]
        r["status_ac_terverifikasi"] = not hidup
        r["_cek"], r["_coba"] = (now().timestamp() if hidup else None), 1
    return True

def otomatis(r, hidup, alasan):
    ok = all([setel(r, j, hidup) for j in ("lampu", "ac")])
    catat("perintah", "sistem", r["kode"], f"{'ON' if hidup else 'OFF'} otomatis: {alasan}" + ("" if ok else " (GAGAL)"))
    if not ok: gangguan("perintah_gagal", r["kode"], f"Perintah ke {r['kode']} gagal.", "Periksa perangkat.")

def denyut(t=None, selang=2):
    """Satu siklus aturan untuk semua ruangan (C200 Tabel 2.3)."""
    t = t or now()
    for r in R.values():
        if not r["aktif"]: continue
        p, kode = r["parameter"], r["kode"]
        tahan = r["tahan_sampai"] and datetime.fromisoformat(r["tahan_sampai"]) > t
        if r["tahan_sampai"] and not tahan:
            r["tahan_sampai"] = None; r.pop("_kosong", None)
            catat("perintah", "sistem", kode, "Mode tahan habis, kembali ke otomatis")
        if not DEMO and t.timestamp() - r.get("_terlihat", 0) > 30: r["kamera_online"] = False
        if not r["kamera_online"]:
            r.pop("_kosong", None); r["menit_kosong"] = 0
            gangguan("kamera_offline", kode, f"Kamera {kode} tidak mengirim data.", "Periksa kamera dan kabel LAN.")
        else:
            gangguan("kamera_offline", kode)
            if r["jumlah_orang"]: r.pop("_kosong", None); r["menit_kosong"] = 0
            else: r["menit_kosong"] = int((t.timestamp() - r.setdefault("_kosong", t.timestamp())) // DETIK_PER_MENIT)
            mati = r["lampu"] == "mati" and "menyala" not in r["ac"]
            if not tahan and mati and r["jumlah_orang"] >= p["min_orang_nyala"]:
                otomatis(r, True, f"{r['jumlah_orang']} orang")
            elif not tahan and not mati and r["menit_kosong"] >= p["menit_kosong_mati"]:
                otomatis(r, False, f"kosong {p['menit_kosong_mati']} menit")
        r["daya_w"] = alat.daya(r)
        if r.get("_cek"):  # IR tidak membalas: pastikan AC lewat daya
            umur = t.timestamp() - r["_cek"]
            if r["daya_w"] >= 500 and umur >= (5 if DEMO else 1):
                r["status_ac_terverifikasi"], r["_cek"] = True, None
                gangguan("ac_tidak_merespons", kode)
            elif umur >= TUNGGU_AC:
                if r["_coba"] < 3:
                    alat.perintah(r, "ac", True); r["_coba"] += 1; r["_cek"] = t.timestamp()
                else:
                    r["_cek"] = None
                    gangguan("ac_tidak_merespons", kode, f"AC {kode} tidak merespons, sudah dicoba 3 kali.",
                             "Periksa pemancar IR dan daya AC.")
        bermasalah = not r["kamera_online"] or q("SELECT 1 FROM notif WHERE aktif=1 AND kode_ruangan=?", kode)
        r["status_kendali"] = "manual" if tahan else "gangguan" if bermasalah else "otomatis"
        nyala = selang if r["lampu"] == "menyala" or "menyala" in r["ac"] else 0
        q("""INSERT INTO energi VALUES(?,?,?,?,?,?) ON CONFLICT DO UPDATE SET wh=wh+excluded.wh,
             detik_nyala=detik_nyala+excluded.detik_nyala, orang=max(orang,excluded.orang)""",
          r["id"], str(t.date()), t.hour, r["daya_w"] * selang / 3600, nyala, r["jumlah_orang"])
        r["kwh_hari_ini"] = round(q("SELECT sum(wh) w FROM energi WHERE id_ruangan=? AND tanggal=?",
                                    r["id"], str(t.date()))[0]["w"] / 1000, 3)
        r["diperbarui"] = t.isoformat()
        simpan(r)

def mulai(path=None):
    database.buka(path)
    sesi.clear(); R.clear()
    if not q("SELECT 1 FROM pengguna"):
        akun = ([("operator.demo", "Operator Demo", "operator", "mock-operator-2026"),
                 ("pengelola.demo", "Pengelola Demo", "pengelola_bau", "mock-pengelola-2026")] if DEMO
                else [("operator", "Operator", "operator", os.environ["ADMIN_SANDI"])])
        for u, n, p, s in akun:
            q("INSERT INTO pengguna(nama_pengguna,nama,peran,hash) VALUES(?,?,?,?)", u, n, p, hash_sandi(s))
        for i in range(1, 7):
            simpan(ruangan_baru(i, f"A-20{i}"))
        if DEMO: simulator.isi_riwayat()
    for row in q("SELECT data FROM ruangan"):
        r = json.loads(row["data"]); R[r["id"]] = r

async def putaran():
    while True:
        if DEMO: simulator.acak(R)
        try: denyut()
        except Exception as e: print("Siklus gagal:", repr(e))
        await asyncio.sleep(2)
