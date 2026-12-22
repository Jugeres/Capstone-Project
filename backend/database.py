import os, sqlite3
from config import DEMO, now
db = None

def buka(path=None):
    global db
    db = sqlite3.connect(path or os.getenv("DB", "data_demo.db" if DEMO else "data.db"),
                         isolation_level=None, check_same_thread=False)
    db.row_factory = sqlite3.Row
    db.executescript("""
    CREATE TABLE IF NOT EXISTS pengguna(nama_pengguna TEXT PRIMARY KEY, nama TEXT, peran TEXT, hash TEXT,
      aktif INT DEFAULT 1, wajib_ganti_sandi INT DEFAULT 0, gagal INT DEFAULT 0, terkunci REAL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS ruangan(id INTEGER PRIMARY KEY, data TEXT);
    CREATE TABLE IF NOT EXISTS log(id INTEGER PRIMARY KEY, jenis, aktor, kode_ruangan, keterangan, waktu);
    CREATE TABLE IF NOT EXISTS notif(id INTEGER PRIMARY KEY, jenis, kode_ruangan, pesan, tindakan, aktif INT, waktu);
    CREATE TABLE IF NOT EXISTS energi(id_ruangan INT, tanggal TEXT, jam INT, wh REAL DEFAULT 0,
      detik_nyala REAL DEFAULT 0, orang INT DEFAULT 0, PRIMARY KEY(id_ruangan,tanggal,jam));
    CREATE TRIGGER IF NOT EXISTS log_u BEFORE UPDATE ON log BEGIN SELECT RAISE(ABORT,'log tetap'); END;
    CREATE TRIGGER IF NOT EXISTS log_d BEFORE DELETE ON log BEGIN SELECT RAISE(ABORT,'log tetap'); END;
    """)

def q(sql, *a): return db.execute(sql, a).fetchall()

def catat(jenis, aktor, kode, ket):
    q("INSERT INTO log(jenis,aktor,kode_ruangan,keterangan,waktu) VALUES(?,?,?,?,?)",
      jenis, aktor, kode, ket, now().isoformat())
