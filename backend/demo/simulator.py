"""=== KHUSUS DEMO === Semua data di sini TIRUAN. Tidak dipakai bila DEMO=0."""
import random
from datetime import timedelta
from config import now
from database import q

class Sim:
    """Saklar, IR, dan sensor TIRUAN."""
    def perintah(self, r, jenis, hidup): return True
    def daya(self, r):
        return (30 if r["lampu"] == "menyala" else 0) + 1050 * r["ac"].count("menyala")

def acak(R):
    """Jumlah orang TIRUAN; A-205 sengaja offline."""
    for r in R.values():
        if r["kode"] == "A-205": r["kamera_online"] = False
        elif r["kamera_online"] and not r.get("_manual") and random.random() < .15:
            r["jumlah_orang"] = random.choice([0, 0, 2, 12, 25])

def isi_riwayat():
    """Riwayat energi KARANGAN 30 hari."""
    for i in range(1, 7):
        for d in range(1, 31):
            for jam in (8, 9, 10, 13, 14):
                q("INSERT INTO energi VALUES(?,?,?,?,?,?)", i, str((now() - timedelta(d)).date()),
                  jam, random.uniform(900, 2100), 3600, random.randint(8, 30))
