#!/usr/bin/env python3
# ============================================================
# P2-5 خطوة 7 — اختبار: النسخ الاحتياطي (POST /backup/export | /backup/restore)
# (HTTP حقيقي على خادم محلي)
# يبني قاعدة اختبار مؤقتة من schema.sql + seed.sql، ويشغّل server.py
# على منفذ حر، ثم: تصدير لقطة، تغيير بيانات، استرجاع اللقطة، والتحقق أن
# البيانات رجعت بالحرف — مع كل حالات الرفض (401/403/400/409).
# التشغيل: python3 test-backup.py — يخرج 1 عند أي فشل.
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
ASOF = "2026-11-25"
os.environ.setdefault("IDEA07_TODAY", ASOF)  # تثبيت «اليوم» للسيرفر — اختبار حتمي


def check(name, actual, expected):
    global PASS, FAIL
    if actual == expected:
        PASS += 1
        print(f"  PASS {name}")
    else:
        FAIL += 1
        print(f"  FAIL {name} — got [{actual}] expected [{expected}]")


def req(method, path, token=None, body=None):
    from urllib.parse import quote
    url = f"http://127.0.0.1:{PORT}{quote(path, safe='/?=&%')}"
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


def login(member_id):
    s, b = req("POST", "/auth/login", body={"memberId": member_id})
    assert s == 200, f"login {member_id} failed: {b}"
    return b["token"]


def main():
    global PORT
    tmp = tempfile.mkdtemp(prefix="idea07-backup-")
    db = os.path.join(tmp, "test.db")
    conn = sqlite3.connect(db)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    with open(os.path.join(HERE, "schema.sql"), encoding="utf-8") as f:
        conn.executescript(f.read())
    with open(os.path.join(HERE, "seed.sql"), encoding="utf-8") as f:
        conn.executescript(f.read())
    conn.commit()

    proc = subprocess.Popen(
        [sys.executable, os.path.join(HERE, "server.py"), "--db", db, "--port", "0"],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
    )
    line = proc.stdout.readline()
    PORT = int(line.strip().rsplit(":", 1)[1])
    try:
        father = login("father")
        mother = login("mother")
        kids = login("kids")
        F = "/families/fam-1"

        # ---------- أ) الصلاحيات ----------
        s, b = req("POST", "/backup/export")
        check("export بلا توكن 401", s, 401)
        s, b = req("POST", "/backup/restore", body={"data": {}})
        check("restore بلا توكن 401", s, 401)
        s, b = req("POST", "/backup/export", token=mother)
        check("export الأم 403", s, 403)
        s, b = req("POST", "/backup/export", token=kids)
        check("export الأولاد 403", s, 403)
        s, b = req("POST", "/backup/restore", token=mother, body={"data": {}})
        check("restore الأم 403", s, 403)

        # ---------- ب) تصدير ----------
        s, exp1 = req("POST", "/backup/export", token=father)
        check("export 200", s, 200)
        check("export checksum طول 64", len(exp1["backup"]["checksum"]), 64)
        check("export rowCount موجب", exp1["backup"]["rowCount"] > 0, True)
        check("export storage inline", exp1["backup"]["storage"], "inline")
        check("export app", exp1["data"]["app"], "مصاريف العيلة والفواتير")
        check("export version", exp1["data"]["version"], 1)
        check("export فيه obligations", "obligations" in exp1["data"]["tables"], True)
        check("export فيه family_settings", "family_settings" in exp1["data"]["tables"], True)
        check("export 14 التزام", len(exp1["data"]["tables"]["obligations"]), 14)
        check("export بلا جداول فارغة", "incomes" in exp1["data"]["tables"], False)
        check("backup id بادئة", exp1["backup"]["id"].startswith("bak-"), True)
        s, exp2 = req("POST", "/backup/export", token=father)
        check("export تاني id مختلف", exp2["backup"]["id"] != exp1["backup"]["id"], True)
        check("export تاني نفس البصمة", exp2["backup"]["checksum"], exp1["backup"]["checksum"])
        check("سجل backups", conn.execute("SELECT COUNT(*) FROM backups").fetchone()[0], 2)

        # ---------- ج) تغيير البيانات بعد اللقطة ----------
        s, w = req("GET", f"{F}/wallets", token=father)
        wallet_id = w["wallets"][0]["id"]
        s, b = req("POST", f"{F}/expenses", token=father,
                   body={"amount": 100, "category": "أكل وشرب", "walletId": wallet_id, "date": ASOF})
        check("إضافة مصروف 201", s, 201)
        s, e1 = req("GET", f"{F}/expenses", token=father)
        check("بعد الإضافة: مصروف واحد", len(e1["expenses"]), 1)

        # ---------- د) الاسترجاع ----------
        s, b = req("POST", "/backup/restore", token=father,
                   body={"data": exp1["data"], "checksum": exp1["backup"]["checksum"]})
        check("restore 200", s, 200)
        check("restore totalRows = rowCount", b["totalRows"], exp1["backup"]["rowCount"])
        check("restore التزامات 14", b["restored"]["obligations"], 14)
        s, d = req("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("بعد الاسترجاع: remaining رجع", d["remaining"], 10650)
        check("بعد الاسترجاع: salary", d["salary"], 25000)
        check("بعد الاسترجاع: reserved", d["reserved"], 14350)
        s, e = req("GET", f"{F}/expenses", token=father)
        check("بعد الاسترجاع: المصروف اتشال", len(e["expenses"]), 0)
        s, r = req("POST", "/backup/restore", token=father, body={"data": exp1["data"]})
        check("restore بلا checksum 200", s, 200)
        check("restore سجل في backups", conn.execute("SELECT COUNT(*) FROM backups").fetchone()[0], 4)

        # ---------- هـ) حالات الرفض ----------
        bad = json.loads(json.dumps(exp1["data"]))
        s, b = req("POST", "/backup/restore", token=father, body={"data": bad, "checksum": "0" * 64})
        check("checksum غلط 409", s, 409)
        bad2 = json.loads(json.dumps(exp1["data"]))
        bad2["tables"]["nope"] = []
        s, b = req("POST", "/backup/restore", token=father, body={"data": bad2})
        check("جدول غير معروف 400", s, 400)
        bad3 = json.loads(json.dumps(exp1["data"]))
        bad3["tables"]["obligations"][0]["hacked"] = 1
        s, b = req("POST", "/backup/restore", token=father, body={"data": bad3})
        check("عمود غير معروف 400", s, 400)
        bad4 = json.loads(json.dumps(exp1["data"]))
        bad4["app"] = "تطبيق تاني"
        s, b = req("POST", "/backup/restore", token=father, body={"data": bad4})
        check("app غير معروف 400", s, 400)
        bad5 = json.loads(json.dumps(exp1["data"]))
        bad5["version"] = 99
        s, b = req("POST", "/backup/restore", token=father, body={"data": bad5})
        check("version غير مدعوم 400", s, 400)
        s, b = req("POST", "/backup/restore", token=father, body={})
        check("بلا data 400", s, 400)
        s, b = req("POST", "/backup/restore", token=father, body={"data": {"app": exp1["data"]["app"], "version": 1}})
        check("بلا tables 400", s, 400)

        # ---------- و) البيانات ما اتغيرتش بعد الرفض ----------
        s, d = req("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("بعد الرفض: remaining ثابت", d["remaining"], 10650)
        s, rq = req("GET", f"{F}/allowance-requests?asOf={ASOF}", token=father)
        check("بعد الاسترجاع: الطلبات رجعت", rq["requests"], [])
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("")
    print(f"TEST BACKUP: {PASS} passed, {FAIL} failed")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
