import io
import config
from fastapi import APIRouter, Depends, Request, Response
from database import q, catat
from config import now
from services.automation import R
from routes.common import *
import services.automation as inti
from utils import security
api = APIRouter(prefix="/api/v1")

def susun(ruangan="", dari="", sampai=""):
    if dari and sampai and sampai < dari: raise salah("Tanggal akhir harus setelah tanggal mulai.")
    baris = []
    for x in q("SELECT id_ruangan i,tanggal,sum(wh) w,sum(detik_nyala) d FROM energi GROUP BY 1,2 ORDER BY 2,1"):
        r = R.get(x["i"])
        if r and ruangan in ("", r["kode"]) and x["tanggal"] >= dari and (not sampai or x["tanggal"] <= sampai):
            baris.append(dict(tanggal=x["tanggal"], kode_ruangan=r["kode"],
                              kwh=round(x["w"] / 1000, 2), jam_nyala=round(x["d"] / 3600, 1)))
    kwh = sum(b["kwh"] for b in baris)
    pilih = [r["baseline_kwh_minggu"] for r in R.values() if ruangan in ("", r["kode"])]
    return dict(tarif_rp_per_kwh=config.TARIF, baseline_kwh_minggu=round(sum(pilih) / max(1, len(pilih)), 2),
        baris=baris, ringkasan=dict(total_kwh=round(kwh, 2), total_rp=round(kwh * config.TARIF),
        total_jam_nyala=round(sum(b["jam_nyala"] for b in baris), 1)))

@api.get("/laporan", dependencies=[Depends(pengguna)])
async def laporan(ruangan: str = "", dari: str = "", sampai: str = ""): return susun(ruangan, dari, sampai)

@api.get("/laporan/ekspor")
async def ekspor(format: str, ruangan: str = "", dari: str = "", sampai: str = "", u=Depends(pengguna)):
    d = susun(ruangan, dari, sampai)
    tabel = [["Tanggal", "Ruangan", "kWh", "Jam nyala"]] + [list(b.values()) for b in d["baris"]]
    tabel.append(["TOTAL", "", d["ringkasan"]["total_kwh"], d["ringkasan"]["total_jam_nyala"]])
    f = io.BytesIO()
    if format == "xlsx":
        from openpyxl import Workbook
        wb = Workbook()
        for b in tabel: wb.active.append(b)
        wb.save(f); jenis = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    elif format == "pdf":
        from reportlab.platypus import SimpleDocTemplate, Table
        SimpleDocTemplate(f).build([Table(tabel, repeatRows=1)]); jenis = "application/pdf"
    else: raise salah("Format harus pdf atau xlsx.")
    catat("aktivitas", u["nama_pengguna"], None, f"Ekspor laporan {format}")
    return Response(f.getvalue(), media_type=jenis,
                    headers={"Content-Disposition": f"attachment; filename=laporan.{format}"})
