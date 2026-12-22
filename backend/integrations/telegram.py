import asyncio, os, urllib.request, urllib.parse

def telegram(teks):
    token, chat = os.getenv("TELEGRAM_TOKEN"), os.getenv("TELEGRAM_CHAT_ID")
    if not (token and chat): return
    def kirim():
        try:
            urllib.request.urlopen(f"https://api.telegram.org/bot{token}/sendMessage",
                urllib.parse.urlencode({"chat_id": chat, "text": teks}).encode(), timeout=5)
        except OSError: print("Telegram gagal terkirim")
    try: asyncio.get_running_loop().run_in_executor(None, kirim)
    except RuntimeError: kirim()
