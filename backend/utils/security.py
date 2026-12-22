import hashlib, hmac, secrets
sesi = {}

def hash_sandi(s, garam=None):
    g = garam or secrets.token_bytes(16)
    return g.hex() + ":" + hashlib.scrypt(s.encode(), salt=g, n=2**14, r=8, p=1).hex()

def cocok(s, h): return hmac.compare_digest(hash_sandi(s, bytes.fromhex(h.split(":")[0])), h)
