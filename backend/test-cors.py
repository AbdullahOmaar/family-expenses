#!/usr/bin/env python3
# ============================================================
# اختبار CORS — الواجهة بتتخدم من منفذ تاني في التطوير، فالمتصفح
# بيبعت preflight قبل أي طلب فيه Authorization أو JSON.
# يتحقق من: preflight بيرجع 204 بترويسات صح، وكل رد فيه
# Access-Control-Allow-Origin، وAuthorization مسموح في الهيدرز،
# وContent-Disposition مكشوف للواجهة (اسم ملف التصدير).
# التشغيل: python3 test-cors.py — يخرج 1 عند أي فشل.
# ============================================================
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PASS = 0
FAIL = 0
PORT = 0
ORIGIN = "http://127.0.0.1:8123"
os.environ.setdefault("IDEA07_TODAY", "2026-11-25")


def check(name, actual, expected):
    global PASS, FAIL
    if actual == expected:
        PASS += 1
        print(f"  PASS {name}")
    else:
        FAIL += 1
        print(f"  FAIL {name} — got [{actual}] expected [{expected}]")


def req(method, path, token=None, body=None, origin=ORIGIN):
    url = f"http://127.0.0.1:{PORT}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    r = urllib.request.Request(url, data=data, method=method)
    r.add_header("Content-Type", "application/json")
    if origin:
        r.add_header("Origin", origin)
    if token:
        r.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            raw = resp.read().decode("utf-8", "replace")
            return resp.status, dict(resp.headers), raw
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read().decode("utf-8", "replace")


def start():
    global PORT
    tmp = tempfile.mkdtemp(prefix="idea07-cors-")
    db = os.path.join(tmp, "test.db")
    conn = sqlite3.connect(db)
    conn.execute("PRAGMA foreign_keys = ON")
    for name in ("schema.sql", "seed.sql"):
        with open(os.path.join(HERE, name), encoding="utf-8") as f:
            conn.executescript(f.read())
    conn.commit()
    conn.close()
    proc = subprocess.Popen(
        [sys.executable, os.path.join(HERE, "server.py"), "--db", db, "--port", "0"],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env=dict(os.environ),
    )
    PORT = int(proc.stdout.readline().strip().rsplit(":", 1)[1])
    return proc


def main():
    proc = start()
    try:
        print("== preflight ==")
        st, h, _ = req("OPTIONS", "/families/fam-1/sync/push")
        check("preflight 204", st, 204)
        check("preflight ACAO = Origin", h.get("Access-Control-Allow-Origin"), ORIGIN)
        check("preflight فيه Authorization مسموح", "Authorization" in (h.get("Access-Control-Allow-Headers") or ""), True)
        check("preflight فيه Content-Type مسموح", "Content-Type" in (h.get("Access-Control-Allow-Headers") or ""), True)
        check("preflight فيه POST", "POST" in (h.get("Access-Control-Allow-Methods") or ""), True)
        check("preflight Vary: Origin", h.get("Vary"), "Origin")

        print("== ردود عادية ==")
        st, h, raw = req("GET", "/families/fam-1/dashboard", token=None)
        check("طلب بلا توكن 401", st, 401)
        check("رد الـ401 فيه ACAO", h.get("Access-Control-Allow-Origin"), ORIGIN)

        st, h, raw = req("POST", "/auth/login", body={"memberId": "father"})
        check("login 200", st, 200)
        check("login فيه ACAO", h.get("Access-Control-Allow-Origin"), ORIGIN)
        token = json.loads(raw)["token"]

        st, h, raw = req("GET", "/families/fam-1/dashboard", token=token)
        check("dashboard 200", st, 200)
        check("dashboard فيه ACAO", h.get("Access-Control-Allow-Origin"), ORIGIN)

        st, h, raw = req("GET", "/families/fam-1/reports/export.xlsx", token=token)
        check("تصدير Excel 200", st, 200)
        check("Excel: اسم الملف مكشوف للواجهة", "Content-Disposition" in (h.get("Access-Control-Expose-Headers") or ""), True)
        check("Excel: Content-Disposition", "report-" in (h.get("Content-Disposition") or ""), True)

        print("== خطأ ==")
        st, h, raw = req("GET", "/families/fam-1/dashboard")
        check("بلا توكن 401", st, 401)
        check("الخطأ فيه ACAO كمان", h.get("Access-Control-Allow-Origin"), ORIGIN)

        print("== بلا Origin (curl/سكربت) ==")
        st, h, _ = req("GET", "/families/fam-1/dashboard", origin=None)
        check("بلا Origin → *", h.get("Access-Control-Allow-Origin"), "*")
    finally:
        proc.terminate()
        proc.wait(timeout=10)

    print(f"TEST CORS: {PASS} passed, {FAIL} failed")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
