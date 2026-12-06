#!/usr/bin/env python3
# ============================================================
# اختبار تقوية المصادقة: صلاحية الجلسة (سقف مطلق + مهلة خمول)
# وحد محاولات الدخول لكل عضو — (HTTP حقيقي على خادم محلي)
# التشغيل: python3 test-auth.py — يخرج 1 عند أي فشل.
# ============================================================
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PASS = 0
FAIL = 0
PORT = 0
ASOF = "2026-11-25"
os.environ.setdefault("IDEA07_TODAY", ASOF)


def check(name, actual, expected):
    global PASS, FAIL
    if actual == expected:
        PASS += 1
        print(f"  PASS {name}")
    else:
        FAIL += 1
        print(f"  FAIL {name} — got [{actual}] expected [{expected}]")


def req(method, path, token=None, body=None):
    url = f"http://127.0.0.1:{PORT}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    r = urllib.request.Request(url, data=data, method=method)
    r.add_header("Content-Type", "application/json")
    if token:
        r.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8")
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, raw


def start(env_extra=None):
    global PORT
    tmp = tempfile.mkdtemp(prefix="idea07-auth-")
    db = os.path.join(tmp, "test.db")
    conn = sqlite3.connect(db)
    conn.execute("PRAGMA foreign_keys = ON")
    with open(os.path.join(HERE, "schema.sql"), encoding="utf-8") as f:
        conn.executescript(f.read())
    with open(os.path.join(HERE, "seed.sql"), encoding="utf-8") as f:
        conn.executescript(f.read())
    conn.commit()
    conn.close()
    env = dict(os.environ)
    env.update(env_extra or {})
    proc = subprocess.Popen(
        [sys.executable, os.path.join(HERE, "server.py"), "--db", db, "--port", "0"],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env=env,
    )
    PORT = int(proc.stdout.readline().strip().rsplit(":", 1)[1])
    return proc, db


def set_pin(db, pin_hash):
    """تثبيت PIN على قاعدة الخادم — نفس ما يفعله test-step2."""
    c = sqlite3.connect(db)
    c.execute("UPDATE family_settings SET pin_hash = ?, pin_failures = 0,"
              " pin_locked_until = NULL WHERE family_id = 'fam-1'", (pin_hash,))
    c.commit()
    c.close()


def stop(proc):
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()


def main():
    # ---------- أ) القيم الافتراضية معلنة في رد الدخول ----------
    proc, _db = start()
    try:
        s, b = req("POST", "/auth/login", body={"memberId": "father"})
        check("login 200", s, 200)
        check("expiresIn معلن", b.get("expiresIn"), 43200)
        check("idleTimeout معلن", b.get("idleTimeout"), 7200)
        s, me = req("GET", "/auth/me", token=b["token"])
        check("me 200 بالتوكن", s, 200)
        check("me يرجع نفس العضو", me["user"]["id"], "father")
        s, _ = req("POST", "/auth/logout", token=b["token"])
        check("logout 200", s, 200)
        s, _ = req("GET", "/auth/me", token=b["token"])
        check("بعد الخروج التوكن مرفوض", s, 401)
        s, b3 = req("POST", "/auth/login", body={"memberId": "father"})
        check("دخول تاني 200", s, 200)
        check("التوكن الجديد مختلف", b3["token"] != b["token"], True)
        s, _ = req("POST", "/auth/login", body={"memberId": "nobody"})
        check("عضو غير موجود 404", s, 404)
    finally:
        stop(proc)

    # ---------- ب) انتهاء الصلاحية بالزمن ----------
    proc, _db = start({"IDEA07_SESSION_TTL": "1", "IDEA07_SESSION_IDLE": "1"})
    try:
        s, b = req("POST", "/auth/login", body={"memberId": "mother"})
        check("TTL قصير: دخول 200", s, 200)
        check("TTL قصير معلن", b.get("expiresIn"), 1)
        s, _ = req("GET", "/auth/me", token=b["token"])
        check("قبل الانتهاء: 200", s, 200)
        time.sleep(2.2)
        s, err = req("GET", "/auth/me", token=b["token"])
        check("بعد الانتهاء: 401", s, 401)
        check("كود session_expired", err["error"]["code"], "session_expired")
        s, _ = req("GET", "/families/fam-1/wallets", token=b["token"])
        check("التوكن المنتهي مرفوض على أي نهاية", s, 401)
    finally:
        stop(proc)

    # ---------- ج) حد محاولات الدخول ----------
    proc, db = start({"IDEA07_LOGIN_MAX_FAILURES": "2"})
    set_pin(db, "pin-yjbbf3")  # نفس بصمة 1234 في store.js
    try:
        s, b = req("POST", "/auth/login", body={"memberId": "father", "pin": "9999"})
        check("محاولة خاطئة 1: 401", s, 401)
        check("كود invalid_pin", b["error"]["code"], "invalid_pin")
        s, _ = req("POST", "/auth/login", body={"memberId": "father", "pin": "9999"})
        check("محاولة خاطئة 2: 401", s, 401)
        s, b = req("POST", "/auth/login", body={"memberId": "father", "pin": "9999"})
        check("المحاولة الزائدة: 429", s, 429)
        check("كود too_many_attempts", b["error"]["code"], "too_many_attempts")
        s, b = req("POST", "/auth/login", body={"memberId": "mother"})
        # الـPIN على مستوى العائلة: العضو التاني بياخد invalid_pin، مش 429 —
        # أي عدّاد الفشل خاص بالأب اللي فشل، مش بالعائلة.
        check("عضو تاني مش متأثر بالعدّاد", (s, b["error"]["code"]), (401, "invalid_pin"))
    finally:
        stop(proc)

    # ---------- د) النجاح يصفّر عدّاد الفشل ----------
    proc, db = start({"IDEA07_LOGIN_MAX_FAILURES": "3"})
    set_pin(db, "pin-yjbbf3")
    try:
        s, _ = req("POST", "/auth/login", body={"memberId": "father", "pin": "9999"})
        check("فشل واحد", s, 401)
        s, b = req("POST", "/auth/login", body={"memberId": "father", "pin": "1234"})
        check("نجاح بعد فشل 200", s, 200)
        s, _ = req("POST", "/auth/login", body={"memberId": "father", "pin": "9999"})
        check("فشل بعد النجاح 401 (العدّاد اتصفّر)", s, 401)
    finally:
        stop(proc)

    print("")
    print(f"TEST AUTH: {PASS} passed, {FAIL} failed")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
