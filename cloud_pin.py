#!/usr/bin/env python3
"""ล็อกอิน cloud dashboard ด้วย PIN 6 หลัก — Pi เป็นผู้ตรวจ PIN (18 ธ.ค. 2026)

ทำไมต้องเป็น Pi: โปรเจกต์ ajpao-monitor เป็นแผน Spark (ไม่มี billing) ใช้ Cloud Functions ไม่ได้
แต่ Pi มี service account key อยู่แล้ว จึงเซ็น custom token เองได้โดยไม่ต้องพึ่ง IAM

ขั้นตอน
  1. หน้าเว็บ signInAnonymously แล้วเขียน pinLogin/{uid ของ anon} = {pin, ts}
     (rules: สร้างได้เฉพาะ doc ของตัวเอง, ไม่มีใครอ่าน pinLogin ได้ยกเว้น Admin SDK)
  2. Pi ฟัง pinLogin แบบ realtime (on_snapshot — ไม่ poll เพราะจะกินโควตา read ของ Spark)
     ลบคำขอทันที → ตรวจ PIN กับ hash ใน .env (CLOUD_PIN_HASH) → ตอบที่ pinResult/{uid}
     (rules: อ่านได้เฉพาะ anon uid เจ้าของคำขอ)
  3. PIN ถูก → token ของผู้ใช้ "owner" ที่มี claim mon=true (rules เปิดข้อมูลให้เฉพาะ claim นี้)
     PIN ผิด → นับครั้งรวมทั้งระบบ (ไม่ใช่ต่อ IP/ต่อ uid เพราะ anon สร้างใหม่ได้ไม่จำกัด)
     ผิด 5 ครั้งล็อก 5 นาที แล้วเพิ่มทีละ 5 นาทีต่อครั้งที่ผิดเพิ่ม สูงสุด 1 ชม.
  4. Pi ลบผลตอบ + บัญชี anon ทิ้งหลัง RESULT_TTL วินาที

ใช้จากเครื่อง (บน Pi):
  python3 cloud_pin.py hash      ตั้ง PIN ใหม่ → พิมพ์บรรทัด CLOUD_PIN_HASH=... ไปใส่ .env
  python3 cloud_pin.py revoke    เตะทุกอุปกรณ์ที่ล็อกอินด้วย PIN ออก (มีผลภายใน ~1 ชม.)
"""
import hashlib
import hmac
import os
import queue
import re
import secrets
import threading
import time

OWNER_UID     = "owner"
OWNER_CLAIM   = "mon"
PIN_RE        = re.compile(r"^[0-9]{6}$")
PBKDF2_ITERS  = 300_000
REQ_MAX_AGE   = 90        # วินาที — คำขอที่เก่ากว่านี้ (เช่นค้างตอน Pi ดับ) ทิ้งไม่ตรวจ
RESULT_TTL    = 120       # วินาที — ลบผลตอบ + บัญชี anon หลังจากนี้
MIN_GAP       = 1.0       # วินาที — ตรวจได้ไม่เกิน 1 คำขอ/วินาที (รวมทั้งระบบ)
RESUBSCRIBE   = 1800      # วินาที — ต่อ listener ใหม่เป็นระยะ กันกรณีหลุดเงียบ
LOCK_AFTER    = 5
LOCK_STEP     = 300
LOCK_MAX      = 3600


# ─── hash ──────────────────────────────────────────────────────────────────────

def hash_pin(pin, iterations=PBKDF2_ITERS):
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", pin.encode(), salt, iterations)
    return f"pbkdf2_sha256${iterations}${salt.hex()}${dk.hex()}"


def verify_pin(pin, stored):
    try:
        algo, iters, salt, want = (stored or "").split("$")
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", pin.encode(), bytes.fromhex(salt), int(iters))
        return hmac.compare_digest(dk.hex(), want)
    except Exception:
        return False


# ─── จำกัดจำนวนครั้ง ────────────────────────────────────────────────────────────

class PinLimiter:
    """นับครั้งที่ผิดรวมทั้งระบบ — ระบบนี้มีเจ้าของคนเดียว ล็อกรวมจึงไม่เสียอะไร
    (คนนอกทำให้เจ้าของโดนล็อกได้ แต่ยังเข้า LAN ได้ตามปกติ)"""

    def __init__(self, now=time.time):
        self.now = now
        self.fails = 0
        self.until = 0.0

    def locked(self):
        return max(0, int(self.until - self.now() + 0.999))

    def fail(self):
        self.fails += 1
        if self.fails >= LOCK_AFTER:
            self.until = self.now() + min(LOCK_MAX, LOCK_STEP * (self.fails - LOCK_AFTER + 1))
        return self.fails

    def ok(self):
        self.fails = 0
        self.until = 0.0


# ─── service ───────────────────────────────────────────────────────────────────

class CloudPinService:
    def __init__(self, db, auth, pin_hash, on_event=None, now=time.time):
        """db = firestore client (Admin), auth = firebase_admin.auth module,
        on_event(kind, message) — kind: ok / fail / lock / error"""
        self.db = db
        self.auth = auth
        self.pin_hash = (pin_hash or "").strip()
        self.on_event = on_event or (lambda kind, msg: None)
        self.now = now
        self.limiter = PinLimiter(now)
        self.q = queue.Queue()
        self._watch = None
        self._last = 0.0

    # --- listener ---
    def start(self):
        self.cleanup_stale()
        threading.Thread(target=self._worker, daemon=True, name="cloud-pin").start()
        threading.Thread(target=self._supervise, daemon=True, name="cloud-pin-watch").start()

    def _subscribe(self):
        if self._watch:
            try:
                self._watch.unsubscribe()
            except Exception:
                pass
        self._watch = self.db.collection("pinLogin").on_snapshot(self._on_snap)

    def _supervise(self):
        while True:
            try:
                self._subscribe()
            except Exception as e:
                print(f"[cloud-pin] subscribe ล้มเหลว: {e}")
                time.sleep(30)
                continue
            time.sleep(RESUBSCRIBE)

    def _on_snap(self, docs, changes, read_time):
        for ch in changes:
            if ch.type.name == "ADDED":
                self.q.put((ch.document.id, ch.document.to_dict() or {}))

    def _worker(self):
        while True:
            doc_id, data = self.q.get()
            gap = MIN_GAP - (self.now() - self._last)
            if gap > 0:
                time.sleep(gap)
            self._last = self.now()
            try:
                self.process(doc_id, data)
            except Exception as e:
                print(f"[cloud-pin] error: {e}")

    # --- core ---
    def process(self, doc_id, data):
        """ตรวจคำขอหนึ่งรายการ — คืน dict ผลที่เขียนลง pinResult/{doc_id} (หรือ None ถ้าทิ้ง)"""
        req_ref = self.db.collection("pinLogin").document(doc_id)
        try:
            req_ref.delete()            # ลบก่อน — PIN ไม่ค้างใน Firestore
        except Exception:
            pass

        ts = data.get("ts")
        age = self.now() - ts.timestamp() if hasattr(ts, "timestamp") else None
        if age is None or age > REQ_MAX_AGE:
            self._schedule_cleanup(doc_id, result=False)
            return None

        pin = data.get("pin")
        if not isinstance(pin, str) or not PIN_RE.match(pin):
            res = {"ok": False, "error": "PIN ต้องเป็นตัวเลข 6 หลัก"}
        elif not self.pin_hash:
            res = {"ok": False, "error": "ยังไม่ได้ตั้ง PIN บน Pi (CLOUD_PIN_HASH)"}
        elif self.limiter.locked():
            wait = self.limiter.locked()
            res = {"ok": False, "locked": True, "retry": wait,
                   "error": f"ลองผิดเกินกำหนด — รอ {_fmt_wait(wait)} แล้วลองใหม่"}
        elif verify_pin(pin, self.pin_hash):
            self.limiter.ok()
            res = {"ok": True, "token": self._owner_token()}
            self.on_event("ok", "เข้าสู่ระบบ cloud ด้วย PIN สำเร็จ")
        else:
            fails = self.limiter.fail()
            left = max(0, LOCK_AFTER - fails)
            wait = self.limiter.locked()
            if left:
                msg = f"PIN ไม่ถูกต้อง — เหลืออีก {left} ครั้งก่อนถูกล็อก"
            else:
                msg = f"ลองผิดเกินกำหนด — รอ {_fmt_wait(wait)} แล้วลองใหม่"
            res = {"ok": False, "error": msg, "left": left, "retry": wait}
            self.on_event("lock" if not left else "fail",
                          f"PIN cloud ผิด (ครั้งที่ {fails})" + (f" — ล็อก {_fmt_wait(wait)}" if not left else ""))

        res["at"] = int(self.now())
        self.db.collection("pinResult").document(doc_id).set(res)
        self._schedule_cleanup(doc_id, result=True)
        return res

    def _owner_token(self):
        try:
            u = self.auth.get_user(OWNER_UID)
            if (u.custom_claims or {}).get(OWNER_CLAIM) is not True:
                self.auth.set_custom_user_claims(OWNER_UID, {OWNER_CLAIM: True})
        except self.auth.UserNotFoundError:
            self.auth.create_user(uid=OWNER_UID, display_name="AJPAO-Monitor owner")
            self.auth.set_custom_user_claims(OWNER_UID, {OWNER_CLAIM: True})
        tok = self.auth.create_custom_token(OWNER_UID, {OWNER_CLAIM: True})
        return tok.decode() if isinstance(tok, bytes) else tok

    def _schedule_cleanup(self, doc_id, result):
        def run():
            if result:
                try:
                    self.db.collection("pinResult").document(doc_id).delete()
                except Exception:
                    pass
            self._delete_anon(doc_id)
        t = threading.Timer(RESULT_TTL if result else 0, run)
        t.daemon = True
        t.start()

    def _delete_anon(self, uid):
        if uid == OWNER_UID:
            return
        try:
            u = self.auth.get_user(uid)
            if not u.provider_data:            # anon = ไม่มี provider — กันลบบัญชีอื่นพลาด
                self.auth.delete_user(uid)
        except Exception:
            pass

    def cleanup_stale(self):
        """ตอนเริ่ม: เก็บกวาดคำขอ/ผลตอบที่ค้างจากรอบก่อน (เช่น Pi รีบูตกลางทาง)"""
        for col in ("pinLogin", "pinResult"):
            try:
                for d in self.db.collection(col).limit(200).stream():
                    d.reference.delete()
                    self._delete_anon(d.id)
            except Exception as e:
                print(f"[cloud-pin] cleanup {col}: {e}")


def _fmt_wait(sec):
    return f"{(sec + 59) // 60} นาที" if sec >= 60 else f"{sec} วินาที"


# ─── CLI ───────────────────────────────────────────────────────────────────────

def _cli():
    import sys
    import getpass
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "hash":
        p1 = getpass.getpass("PIN ใหม่ 6 หลัก: ")
        if not PIN_RE.match(p1):
            sys.exit("PIN ต้องเป็นตัวเลข 6 หลัก")
        if getpass.getpass("ยืนยัน PIN อีกครั้ง: ") != p1:
            sys.exit("PIN ไม่ตรงกัน")
        print("\nใส่บรรทัดนี้ใน .env แล้ว sudo systemctl restart ajpao-monitor\n")
        print("CLOUD_PIN_HASH=" + hash_pin(p1))
    elif cmd == "revoke":
        import firebase_admin
        from firebase_admin import auth, credentials
        here = os.path.dirname(os.path.abspath(__file__))
        firebase_admin.initialize_app(credentials.Certificate(
            os.getenv("SERVICE_ACCOUNT", os.path.join(here, "serviceAccountKey.json"))))
        auth.revoke_refresh_tokens(OWNER_UID)
        print("เพิกถอนแล้ว — อุปกรณ์ที่ล็อกอินด้วย PIN จะหลุดภายใน ~1 ชั่วโมง (เมื่อ token หมดอายุ)")
    else:
        print(__doc__)


if __name__ == "__main__":
    _cli()
