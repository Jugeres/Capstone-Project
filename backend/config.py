import os
from datetime import datetime, timedelta, timezone
DEMO = os.getenv("DEMO", "1") == "1"
DETIK_PER_MENIT = int(os.getenv("DETIK_PER_MENIT", "60"))
TUNGGU_AC, TARIF = 120, 1444.7
WIB = timezone(timedelta(hours=7))
now = lambda: datetime.now(WIB)

