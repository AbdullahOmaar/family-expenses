#!/usr/bin/env python3
# ============================================================
# PR #9 — ملكية المصروف في المزامنة: مالك الصف الموجود من القاعدة
# (HTTP حقيقي على خادم محلي)
# الثغرة اللي بيغطيها: قرار الملكية كان بياخد user_id من البيانات الواردة
# قبل ما يرجع لمالك الصف الموجود في القاعدة، فأي عضو يبعت تعديل على صف
# عضو تاني ومعاه user_id بتاعه بيعدّي الفحص ويعدّل الصف.
# الحالة المطلوبة: صف موجود → المالك من الصف في القاعدة، وأي user_id وارد
# عليه بيتجاهل؛ صف جديد → زي الأول (المالك من البيانات أو الحساب النشط).
# التشغيل: python3 test-pr9-owner.py — يخرج 1 عند أي فشل.
# ============================================================
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
PASS = 0
FAIL = 0
PORT = 0
ASOF = "2026-11-25"
os.environ.setdefault("IDEA07_TODAY", ASOF)  # تثبيت «اليوم» للسيرفر — اختبار حتمي
BASE = datetime.now(timezone.utc)


def check(name, actual, expected):
    global PASS, FAIL
    if actual == expected:
        PASS += 1
        print(f"  PASS {name}")
    else:
        FAIL += 1
        print(f"  FAIL {name} — got [{actual}] expected [{expected}]")


def t(seconds):
    return (BASE + timedelta(seconds=seconds)).strftime("%Y-%m-%dT%H:%M:%SZ")


def req(method, path, token=None, body=None, raw=None):
    from urllib.parse import quote
    url = f"http://127.0.0.1:{PORT}{quote(path, safe='/?=&%')}"
    data = raw.encode("utf-8") if raw is not None else (
        json.dumps(body).encode("utf-8") if body is not None else None
    )
    r = urllib.request.Request(url, data=data, method=method)
    r.add_header("Content-Type", "application/json")
    if token:
        r.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(r, timeout=5) as resp:
            return resp.status, resp.headers, resp.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers, e.read()


def j(method, path, token=None, body=None, raw=None):
    s, _h, data = req(method, path, token, body, raw)
    try:
        return s, json.loads(data.decode("utf-8"))
    except ValueError:
        return s, data


def login(member_id):
    s, b = j("POST", "/auth/login", body={"memberId": member_id})
    assert s == 200, f"login {member_id} failed: {b}"
    return b["token"]


def expense_row(conn, row_id):
    return conn.execute(
        "SELECT user_id, amount FROM expenses WHERE id = ?", (row_id,)
    ).fetchone()


def push(token, device, table, row_id, data=None, deleted=None, at=1):
    change = {"table": table, "id": row_id, "updatedAt": t(at)}
    if data is not None:
        change["data"] = data
    if deleted is not None:
        change["deleted"] = deleted
    return j("POST", "/families/fam-1/sync/push", token=token,
             body={"deviceId": device, "changes": [change]})


def main():
    global PORT
    tmp = tempfile.mkdtemp(prefix="idea07-pr9-")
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

        def exp(row_id, owner, amount):
            return {"id": row_id, "family_id": "fam-1", "user_id": owner,
                    "wallet_id": "wallet-cash", "category": "أكل وشرب",
                    "amount": amount, "date": "2026-11-25", "source": "manual"}

        # ---------- أساس: صفوف موجودة بمالكين مختلفين ----------
        s, b = push(father, "d-f", "expenses", "pr9-exp-m", exp("pr9-exp-m", "mother", 100))
        check("إنشاء مصروف للأم 200", s, 200)
        check("إنشاء مصروف للأم: تطبيق", [c["action"] for c in b["applied"]], ["insert"])
        check("إنشاء مصروف للأم: المالك في القاعدة", expense_row(conn, "pr9-exp-m")["user_id"], "mother")
        s, b = push(father, "d-f", "expenses", "pr9-exp-f", exp("pr9-exp-f", "father", 200))
        check("إنشاء مصروف للأب 200", s, 200)
        check("إنشاء مصروف للأب: المالك في القاعدة", expense_row(conn, "pr9-exp-f")["user_id"], "father")

        # ---------- الثغرة: عضو يعدّل صف عضو تاني ومعاه user_id بتاعه ----------
        attack = exp("pr9-exp-f", "mother", 999)
        s, b = push(mother, "d-m", "expenses", "pr9-exp-f", attack, at=2)
        check("تعديل صف الأب من الأم: 200", s, 200)
        check("تعديل صف الأب من الأم: الصف مرفوض", b["rejected"][0]["status"], 403)
        check("تعديل صف الأب من الأم: لا تطبيق", b["applied"], [])
        row = expense_row(conn, "pr9-exp-f")
        check("تعديل صف الأب من الأم: المبلغ لم يتغير", row["amount"], 200)
        check("تعديل صف الأب من الأم: المالك لم يتغير", row["user_id"], "father")

        attack = exp("pr9-exp-m", "kids", 777)
        s, b = push(kids, "d-k", "expenses", "pr9-exp-m", attack, at=2)
        check("تعديل صف الأم من الأولاد: 200", s, 200)
        check("تعديل صف الأم من الأولاد: الصف مرفوض", b["rejected"][0]["status"], 403)
        row = expense_row(conn, "pr9-exp-m")
        check("تعديل صف الأم من الأولاد: المبلغ لم يتغير", row["amount"], 100)
        check("تعديل صف الأم من الأولاد: المالك لم يتغير", row["user_id"], "mother")

        # نفس المحاولة من غير user_id في البيانات — لازم تفضل مرفوضة كمان.
        attack = exp("pr9-exp-f", "mother", 555)
        attack.pop("user_id")
        s, b = push(mother, "d-m", "expenses", "pr9-exp-f", attack, at=3)
        check("تعديل صف الأب بلا user_id: الصف مرفوض", b["rejected"][0]["status"], 403)
        check("تعديل صف الأب بلا user_id: المبلغ لم يتغير", expense_row(conn, "pr9-exp-f")["amount"], 200)

        # ---------- المسار المشروع: العضو يعدّل مصروفه ----------
        own = exp("pr9-exp-m", "mother", 150)
        s, b = push(mother, "d-m", "expenses", "pr9-exp-m", own, at=4)
        check("تعديل الأم لمصروفها 200", s, 200)
        check("تعديل الأم لمصروفها: تطبيق", [c["action"] for c in b["applied"]], ["update"])
        row = expense_row(conn, "pr9-exp-m")
        check("تعديل الأم لمصروفها: المبلغ اتحدّث", row["amount"], 150)
        check("تعديل الأم لمصروفها: المالك زي ما هو", row["user_id"], "mother")

        # ---------- محاولة إعادة إسناد صف موجود لنفسها/لغيرها ----------
        # user_id الوارد على صف موجود بيتجاهل: الصف يفضل بمالكه الأصلي.
        own = exp("pr9-exp-m", "father", 160)
        s, b = push(mother, "d-m", "expenses", "pr9-exp-m", own, at=5)
        check("إعادة إسناد صف الأم للأب: 200", s, 200)
        check("إعادة إسناد صف الأم للأب: المالك لم يتغير",
              expense_row(conn, "pr9-exp-m")["user_id"], "mother")

        # ---------- الصف الجديد زي ما هو: المالك من البيانات أو الحساب النشط ----------
        s, b = push(mother, "d-m", "expenses", "pr9-exp-new-m", exp("pr9-exp-new-m", "mother", 10), at=6)
        check("مصروف جديد للأم 200", s, 200)
        check("مصروف جديد للأم: المالك", expense_row(conn, "pr9-exp-new-m")["user_id"], "mother")
        s, b = push(mother, "d-m", "expenses", "pr9-exp-new-f", exp("pr9-exp-new-f", "father", 10), at=6)
        check("مصروف جديد باسم الأب من الأم: الصف مرفوض", b["rejected"][0]["status"], 403)
        check("مصروف جديد باسم الأب من الأم: مااتكتبش",
              conn.execute("SELECT COUNT(*) FROM expenses WHERE id='pr9-exp-new-f'").fetchone()[0], 0)

        # ---------- الحذف مش متأثر: العضو مايحذفش صف غيره ----------
        s, b = push(mother, "d-m", "expenses", "pr9-exp-f", None, deleted=True, at=7)
        check("حذف صف الأب من الأم: الصف مرفوض", b["rejected"][0]["status"], 403)
        check("حذف صف الأب من الأم: الصف موجود",
              conn.execute("SELECT COUNT(*) FROM expenses WHERE id='pr9-exp-f'").fetchone()[0], 1)
        s, b = push(mother, "d-m", "expenses", "pr9-exp-m", None, deleted=True, at=8)
        check("حذف الأم لمصروفها 200", s, 200)
        check("حذف الأم لمصروفها: تطبيق", [c["action"] for c in b["applied"]], ["delete"])
        check("حذف الأم لمصروفها: الصف اتشال",
              conn.execute("SELECT COUNT(*) FROM expenses WHERE id='pr9-exp-m'").fetchone()[0], 0)

        # ---------- الأب زي ما هو: يعدّل أي صف ----------
        f_edit = exp("pr9-exp-f", "father", 250)
        s, b = push(father, "d-f", "expenses", "pr9-exp-f", f_edit, at=9)
        check("تعديل الأب لصفه 200", s, 200)
        check("تعديل الأب لصفه: المبلغ", expense_row(conn, "pr9-exp-f")["amount"], 250)
        check("تعديل الأب لصفه: المالك", expense_row(conn, "pr9-exp-f")["user_id"], "father")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
        conn.close()

    print(f"\npr9-owner: {PASS} passed, {FAIL} failed")
    if FAIL:
        print("PR9 OWNER: FAILED")
        return 1
    print("PR9 OWNER: ALL PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
