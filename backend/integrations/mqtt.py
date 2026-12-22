"""ASLI: bacaan ESP32 + PZEM, topik energi/A-201, isi {"daya_w": 2150}. BELUM DIUJI."""
import json, os, time

def mulai_mqtt(R):
    import paho.mqtt.client as mqtt
    def pesan(client, data, m):
        try:
            kode, w = m.topic.split("/")[1], float(json.loads(m.payload)["daya_w"])
            if 0 <= w <= 5000:
                for r in list(R.values()):
                    if r["kode"] == kode: r["_daya"], r["_waktu_daya"] = w, time.time()
        except (ValueError, KeyError, TypeError): print("Pesan MQTT tidak valid")
    c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    if os.getenv("MQTT_USER"): c.username_pw_set(os.environ["MQTT_USER"], os.getenv("MQTT_SANDI"))
    c.on_connect = lambda c, *a: c.subscribe("energi/+")
    c.on_message = pesan
    c.connect_async(os.getenv("MQTT_HOST", "localhost"))
    c.loop_start()
    return c

