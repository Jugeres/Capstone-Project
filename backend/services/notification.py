from database import q
from config import now
from integrations.telegram import telegram

def gangguan(jenis, kode, pesan=None, tindakan=""):
    """pesan=None berarti gangguan sudah pulih."""
    ada = q("SELECT id FROM notif WHERE aktif=1 AND jenis=? AND kode_ruangan=?", jenis, kode)
    if pesan and not ada:
        q("INSERT INTO notif(jenis,kode_ruangan,pesan,tindakan,aktif,waktu) VALUES(?,?,?,?,1,?)",
          jenis, kode, pesan, tindakan, now().isoformat())
        telegram(pesan)
    elif not pesan and ada:
        q("UPDATE notif SET aktif=0 WHERE id=?", ada[0]["id"])
        telegram(f"{kode} kembali normal.")
