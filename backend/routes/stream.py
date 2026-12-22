import asyncio, json
from fastapi.responses import StreamingResponse
from fastapi import APIRouter, Depends, Request, Response
from database import q, catat
from config import now
from services.automation import R
from routes.common import *
import services.automation as inti
from utils import security
api = APIRouter(prefix="/api/v1")

@api.get("/stream")
async def stream(req: Request):
    pengguna(req)
    async def alir():
        while not await req.is_disconnected():
            try: pengguna(req, sentuh=False)
            except Galat: return
            yield f"event: status\ndata: {json.dumps([tampil(r) for r in R.values()])}\n\n"
            yield f"event: gangguan\ndata: {json.dumps(aktif())}\n\n"
            await asyncio.sleep(2)
    return StreamingResponse(alir(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
