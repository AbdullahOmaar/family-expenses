#!/usr/bin/env python3
# ============================================================
# P3-1 خطوة 2 — اختبار: المصادقة + الأعضاء (HTTP حقيقي على خادم محلي)
# يبني قاعدة اختبار مؤقتة من schema.sql + seed.sql، ويشغّل server.py
# على منفذ حر، ثم يجري الطلبات ويتحقق من الردود.
# التشغيل: python3 test-step2.py — يخرج 1 عند أي فشل.
# ============================================================
import importlib.util
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

os.environ.setdefault("IDEA07_TODAY", "2026-11-25")  # تثبيت «اليوم» للسيرفر — اختبار حتمي

HERE = os.path.dirname(os.path.abspath(__file__))
PASS = 0
FAIL = 0


def check(name, actual, expected):
    global PASS, FAIL
    if actual == expected:
        PASS += 1
        print(f"  PASS {name}")
    else:
        FAIL += 1
        print(f"  FAIL {name} — got [{actual}] expected [{expected}]")


def req(method, path, token=None, body=None, raw=None):
    url = f"http://127.0.0.1:{PORT}{path}"
    data = raw.encode("utf-8") if raw is not None else (
        json.dumps(body).encode("utf-8") if body is not None else None
    )
    r = urllib.request.Request(url, data=data, method=method)
    r.add_header("Content-Type", "application/json")
    if token:
        r.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(r, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode("utf-8"))


def main():
    global PORT
    # 1) قاعدة اختبار مؤقتة
    tmp = tempfile.mkdtemp(prefix="idea07-step2-")
    db = os.path.join(tmp, "test.db")
    conn = sqlite3.connect(db)
    conn.execute("PRAGMA foreign_keys = ON")
    with open(os.path.join(HERE, "schema.sql"), encoding="utf-8") as f:
        conn.executescript(f.read())
    with open(os.path.join(HERE, "seed.sql"), encoding="utf-8") as f:
        conn.executescript(f.read())
    conn.close()

    # 2) تشغيل الخادم على منفذ حر
    proc = subprocess.Popen(
        [sys.executable, os.path.join(HERE, "server.py"), "--db", db, "--port", "0"],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
    )
    line = proc.stdout.readline().strip()
    assert line.startswith("listening on 127.0.0.1:"), line
    PORT = int(line.rsplit(":", 1)[1])
    try:
        # --- فحص الصحة ---
        s, b = req("GET", "/")
        check("health 200", s, 200)

        # --- بلا توكن ---
        s, b = req("GET", "/families/fam-1/members")
        check("no token -> 401", s, 401)
        check("no token code", b["error"]["code"], "unauthorized")

        # --- دخول بلا PIN مضبوط (البذرة) ---
        s, b = req("POST", "/auth/login", body={"memberId": "father"})
        check("login no-PIN 200", s, 200)
        check("login user father", b["user"]["id"], "father")
        check("login permission all", b["user"]["permission"], "all")
        father_token = b["token"]

        s, b = req("GET", "/auth/me", token=father_token)
        check("me 200", s, 200)
        check("me is father", b["user"]["name"], "أبو كريم")

        s, b = req("GET", "/families/fam-1/members", token=father_token)
        check("members 200", s, 200)
        check("members count 3", len(b["members"]), 3)
        check("members names", [m["id"] for m in b["members"]], ["father", "mother", "kids"])

        # --- إضافة عضو (الأب) ---
        s, b = req("POST", "/families/fam-1/members", token=father_token,
                   body={"id": "test-kid", "name": "اختبار", "role": "kids", "permission": "envelope", "income": 0, "allowanceWeekly": 100, "note": "عضو اختبار"})
        check("create member 201", s, 201)
        check("created allowance 100", b["member"]["allowanceWeekly"], 100)

        s, b = req("GET", "/families/fam-1/members", token=father_token)
        check("members count 4", len(b["members"]), 4)

        s, b = req("PATCH", "/families/fam-1/members/test-kid", token=father_token,
                   body={"allowanceWeekly": 150})
        check("patch member 200", s, 200)
        check("patched allowance 150", b["member"]["allowanceWeekly"], 150)

        s, b = req("POST", "/families/fam-1/members", token=father_token,
                   body={"id": "test-kid", "name": "مكرر", "role": "kids"})
        check("duplicate id -> 409", s, 409)
        check("duplicate code", b["error"]["code"], "conflict")

        s, b = req("POST", "/families/fam-1/members", token=father_token,
                   body={"role": "kids"})
        check("missing name -> 400", s, 400)

        s, b = req("DELETE", "/families/fam-1/members/test-kid", token=father_token)
        check("delete member 200", s, 200)
        s, b = req("GET", "/families/fam-1/members", token=father_token)
        check("members back to 3", len(b["members"]), 3)

        s, b = req("DELETE", "/families/fam-1/members/father", token=father_token)
        check("delete father -> 400", s, 400)
        check("delete father code", b["error"]["code"], "cannot_delete_father")

        s, b = req("PATCH", "/families/fam-1/members/father", token=father_token,
                   body={"permission": "shared"})
        check("patch father permission -> 400", s, 400)

        s, b = req("GET", "/families/nope/members", token=father_token)
        check("unknown family -> 404", s, 404)

        # --- الأم: قراءة مسموحة، كتابة مرفوضة (403) ---
        s, b = req("POST", "/auth/login", body={"memberId": "mother"})
        check("login mother 200", s, 200)
        mother_token = b["token"]
        check("mother permission shared", b["user"]["permission"], "shared")

        s, b = req("GET", "/families/fam-1/members", token=mother_token)
        check("mother reads members 200", s, 200)

        s, b = req("POST", "/families/fam-1/members", token=mother_token,
                   body={"name": "محاولة", "role": "kids"})
        check("mother create -> 403", s, 403)
        check("mother create code", b["error"]["code"], "forbidden")

        s, b = req("PATCH", "/families/fam-1/members/kids", token=mother_token,
                   body={"allowanceWeekly": 999})
        check("mother patch -> 403", s, 403)

        s, b = req("DELETE", "/families/fam-1/members/kids", token=mother_token)
        check("mother delete -> 403", s, 403)

        # --- الأولاد: دخول وقراءة ---
        s, b = req("POST", "/auth/login", body={"memberId": "kids"})
        check("login kids 200", s, 200)
        check("kids permission envelope", b["user"]["permission"], "envelope")

        s, b = req("POST", "/auth/login", body={"memberId": "nope"})
        check("unknown member -> 404", s, 404)

        # --- تسجيل الخروج ---
        s, b = req("POST", "/auth/logout", token=father_token)
        check("logout 200", s, 200)
        s, b = req("GET", "/auth/me", token=father_token)
        check("me after logout -> 401", s, 401)

        # --- JSON غير صالح ---
        s, b = req("POST", "/auth/login", raw="{not json")
        check("invalid JSON -> 400", s, 400)

        # --- تدفقات الـPIN: ضبط PIN ثم 3 محاولات خاطئة ثم قفل ---
        spec = importlib.util.spec_from_file_location("server", os.path.join(HERE, "server.py"))
        server_mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(server_mod)
        conn = sqlite3.connect(db)
        conn.execute("UPDATE family_settings SET pin_hash = ? WHERE family_id = 'fam-1'",
                     (server_mod.djb2("1234"),))
        conn.commit()
        # djb2 مطابقة لـ store.js: تحقق مباشر من قيمة معروفة
        check("djb2 matches store.js", server_mod.djb2("1234"), "pin-yjbbf3")
        conn.close()

        s, b = req("POST", "/auth/login", body={"pin": "0000", "memberId": "father"})
        check("wrong PIN 1 -> 401", s, 401)
        check("wrong PIN code", b["error"]["code"], "invalid_pin")
        s, b = req("POST", "/auth/login", body={"pin": "0000", "memberId": "father"})
        check("wrong PIN 2 -> 401", s, 401)
        s, b = req("POST", "/auth/login", body={"pin": "0000", "memberId": "father"})
        check("wrong PIN 3 -> 401", s, 401)
        s, b = req("POST", "/auth/login", body={"pin": "1234", "memberId": "father"})
        check("locked after 3 -> 401 pin_locked", s, 401)
        check("locked code", b["error"]["code"], "pin_locked")

        # محاكاة انتهاء القفل (إرجاع الوقت في القاعدة) ثم دخول صحيح
        conn = sqlite3.connect(db)
        conn.execute("UPDATE family_settings SET pin_locked_until = '2020-01-01 00:00:00' WHERE family_id = 'fam-1'")
        conn.commit()
        conn.close()
        s, b = req("POST", "/auth/login", body={"pin": "1234", "memberId": "father"})
        check("correct PIN after lock expiry 200", s, 200)
        conn = sqlite3.connect(db)
        failures = conn.execute("SELECT pin_failures FROM family_settings WHERE family_id = 'fam-1'").fetchone()[0]
        conn.close()
        check("failures reset after success", failures, 0)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print(f"\nTEST STEP 2: {PASS} passed, {FAIL} failed")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()

