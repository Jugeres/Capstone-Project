"""ASLI: smart switch dan pemancar IR lewat Tuya LAN. BELUM DIUJI dengan perangkat."""
import json, os, time
from services.notification import gangguan

class Tuya:
    def __init__(self):
        self.cfg = json.load(open(os.getenv("PERANGKAT", "perangkat.json")))

    def perintah(self, r, jenis, hidup):
        try:
            import tinytuya
            from tinytuya.Contrib import IRRemoteControlDevice
            c = self.cfg[r["kode"]][jenis]
            if jenis == "lampu":
                d = tinytuya.OutletDevice(c["id"], c["ip"], c["key"], version=3.3)
                d.set_socketTimeout(3)
                hasil = [d.set_status(hidup, g) for g in c["gang"]]
            else:  # satu pemancar IR untuk semua AC di ruangan
                d = IRRemoteControlDevice(c["id"], c["ip"], c["key"])
                hasil = [d.send_button(k) for k in c["on" if hidup else "off"]]
            return not any(h and "Error" in h for h in hasil)
        except Exception as e:
            print("Tuya gagal:", r["kode"], repr(e)); return False

    def daya(self, r):
        segar = time.time() - r.get("_waktu_daya", 0) <= 300
        gangguan("sensor_offline", r["kode"], None if segar else f"Sensor {r['kode']} tidak mengirim data.",
                 "Periksa ESP32.")
        return r["_daya"] if segar else 0

