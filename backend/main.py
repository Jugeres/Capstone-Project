import asyncio, contextlib
from pathlib import Path
from fastapi import FastAPI
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from config import DEMO
from services import automation
from routes import auth, ruangan, perintah, pengguna, laporan, notifikasi, deteksi, stream
from routes.common import Galat, salah

@contextlib.asynccontextmanager
async def hidup(app):
    automation.mulai()
    print("=== MODE DEMO: data tiruan ===" if DEMO else "=== MODE ASLI ===")
    klien = None
    if not DEMO:
        from integrations.mqtt import mulai_mqtt
        klien = mulai_mqtt(automation.R)
    tugas = asyncio.create_task(automation.putaran())
    yield
    tugas.cancel()
    if klien: klien.loop_stop()

app = FastAPI(title="Efisiensi Energi BAU", lifespan=hidup)

@app.exception_handler(Galat)
async def _g(_, e): return JSONResponse(e.isi, e.status)

@app.exception_handler(ValueError)
@app.exception_handler(TypeError)
@app.exception_handler(KeyError)
async def _v(_, e): return JSONResponse(salah("Data yang dikirim tidak lengkap atau tidak valid.").isi, 422)

for modul in (auth, ruangan, perintah, pengguna, laporan, notifikasi, deteksi, stream):
    app.include_router(modul.api)

@app.get("/")
async def awal(): return RedirectResponse("/frontend/pages/login.html")

FE = Path(__file__).resolve().parent.parent / "frontend"
if FE.exists(): app.mount("/frontend", StaticFiles(directory=FE), name="frontend")
