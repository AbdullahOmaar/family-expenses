#!/usr/bin/env python3
# ============================================================
# فحص إصلاحات المزامنة (PR #2 — الإصلاحات الناقصة)
# يبني قاعدة اختبار مؤقتة من schema.sql + seed.sql، ويشغّل server.py على
# منفذ حر، ويتحقق من كل بند في قائمة الناقص — بتشغيل فعلي مش بقراءة كود.
#
# البنود:
#   ١) العضو مايعدّلش ولا يمسح سجل غيره            → rejected 403
#   ٢) الهوية في سجل التغييرات من الجلسة            → member_id/member_name/role
#   ٣) `at` من السيرفر مش من العميل                 → تاريخ ٢٠٢٠ مايتكتبش
#   ٤) سقف انحراف الساعة (٥ دقايق مستقبل)           → rejected 400 clock_skew
#   ٥) الحذف اليتيم (صف مش موجود)                   → rejected 404 not_found
#      + شاهد في سجل التغييرات + مفيش tombstone
#   ٦) SAVEPOINT لكل صف: المرفوض مايلغيش اللي قبله  → الدفعة الجزئية
#   ٧) ترتيب الإذن قبل الوجود                       → نفس الرد لصف موجود ومش موجود
#   ٨) قائمة المرفوض بشكلها                          → table/id/status/code/message
#   ٩) التقليم: بالعدد (٢٠٠) وبالعمر (٧ أيام)
#
# التشغيل: python3 test-pr2-fixes.py — يخرج 1 عند أي فشل.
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
from datetime import datetime, timedelta, timezone

os.environ.setdefault("IDEA07_TODAY", "2026-11-25")

HERE = os.path.dirname(os.path.abspath(__file__))
PASS = 0
FAIL = 0
PORT = None
BASE = datetime.now(timezone.utc)


def t(seconds):
    """طابع ترتيبي: BASE + n ثانية (جوّه سقف انحراف الساعة)."""
    return (BASE + timedelta(seconds=seconds)).strftime("%Y-%m-%dT%H:%M:%SZ")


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
        with urllib.request.urlopen(r, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8")
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, {"raw": raw}


def rejected_of(b):
    return b.get("rejected") or []


def applied_of(b):
    return b.get("applied") or []


def main():
    global PORT
    tmp = tempfile.mkdtemp(prefix="idea07-pr2fixes-")
    db = os.path.join(tmp, "test.db")
    conn = sqlite3.connect(db)
    conn.execute("PRAGMA foreign_keys = ON")
    for f in ("schema.sql", "seed.sql"):
        with open(os.path.join(HERE, f), encoding="utf-8") as fh:
            conn.executescript(fh.read())
    conn.close()

    proc = subprocess.Popen(
        [sys.executable, os.path.join(HERE, "server.py"), "--db", db, "--port", "0"],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
    )
    line = proc.stdout.readline().strip()
    if "listening on" not in line:
        print("server failed to start:", line)
        sys.exit(1)
    PORT = int(line.rsplit(":", 1)[1])
    dbc = sqlite3.connect(db, check_same_thread=False)
    dbc.row_factory = sqlite3.Row
    F = "/families/fam-1"

    try:
        s, b = req("POST", "/auth/login", body={"memberId": "father"})
        father = b["token"]
        s, b = req("POST", "/auth/login", body={"memberId": "mother"})
        mother = b["token"]
        s, b = req("POST", "/auth/login", body={"memberId": "kids"})
        kids = b["token"]

        # ============================================================
        print("\n== ٠) الأساس: الأب يكتب صف سجل تغييرات ==")
        s, b = req("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "dev-father",
            "changes": [{"table": "change_log", "id": "ch-f1",
                         "data": {"id": "ch-f1", "family_id": "fam-1",
                                  "at": "2020-01-01T00:00:00Z", "area": "expenses",
                                  "text": "الأب ضاف مصروف الكهرباء"},
                         "updatedAt": t(1)}],
        })
        check("push الأب 200", s, 200)
        check("push الأب: الصف اتطبق", applied_of(b), [{"table": "change_log", "id": "ch-f1", "action": "insert"}])
        row = dbc.execute("SELECT * FROM change_log WHERE id='ch-f1'").fetchone()
        check("الصف اتكتب", row is not None, True)
        check("كاتب الصف = الأب", row["member_id"], "father")

        # ============================================================
        print("\n== ١) العضو مايعدّلش سجل غيره ==")
        s, b = req("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "dev-mother",
            "changes": [{"table": "change_log", "id": "ch-f1",
                         "data": {"id": "ch-f1", "family_id": "fam-1",
                                  "area": "expenses", "text": "نص اتغيّر بواسطة الأم"},
                         "updatedAt": t(2)}],
        })
        rej = rejected_of(b)
        check("تعديل الأم لصف الأب: مرفوض", len(rej), 1)
        check("تعديل الأم لصف الأب: 403", rej[0]["status"] if rej else None, 403)
        check("تعديل الأم لصف الأب: forbidden", rej[0]["code"] if rej else None, "forbidden")
        check("تعديل الأم: مفيش applied", applied_of(b), [])
        row = dbc.execute("SELECT text, member_id FROM change_log WHERE id='ch-f1'").fetchone()
        check("النص مااتغيّرش", row["text"], "الأب ضاف مصروف الكهرباء")
        check("الكاتب مااتغيّرش", row["member_id"], "father")

        print("\n== ١ب) العضو مايمسحش سجل غيره ==")
        s, b = req("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "dev-mother",
            "changes": [{"table": "change_log", "id": "ch-f1", "deleted": True, "updatedAt": t(3)}],
        })
        rej = rejected_of(b)
        check("مسح الأم لصف الأب: مرفوض", len(rej), 1)
        check("مسح الأم لصف الأب: 403", rej[0]["status"] if rej else None, 403)
        check("الصف لسه موجود",
              dbc.execute("SELECT COUNT(*) FROM change_log WHERE id='ch-f1'").fetchone()[0], 1)

        print("\n== ١ج) العضو يعدّل ويمسح سجله هو ==")
        s, b = req("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "dev-mother",
            "changes": [{"table": "change_log", "id": "ch-m1",
                         "data": {"id": "ch-m1", "family_id": "fam-1",
                                  "area": "expenses", "text": "الأم ضافت مصروف"},
                         "updatedAt": t(4)}],
        })
        check("إدخال الأم لسجلها", applied_of(b), [{"table": "change_log", "id": "ch-m1", "action": "insert"}])
        s, b = req("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "dev-mother",
            "changes": [{"table": "change_log", "id": "ch-m1",
                         "data": {"id": "ch-m1", "family_id": "fam-1",
                                  "area": "expenses", "text": "الأم عدّلت سجلها"},
                         "updatedAt": t(5)}],
        })
        check("تعديل الأم لسجلها", applied_of(b), [{"table": "change_log", "id": "ch-m1", "action": "update"}])
        s, b = req("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "dev-mother",
            "changes": [{"table": "change_log", "id": "ch-m1", "deleted": True, "updatedAt": t(6)}],
        })
        check("مسح الأم لسجلها", applied_of(b), [{"table": "change_log", "id": "ch-m1", "action": "delete"}])

        print("\n== ١د) الأب يعدّل سجل عضو (مسموح) ==")
        s, b = req("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "dev-father",
            "changes": [{"table": "change_log", "id": "ch-f1",
                         "data": {"id": "ch-f1", "family_id": "fam-1",
                                  "area": "expenses", "text": "الأب عدّل سجله"},
                         "updatedAt": t(7)}],
        })
        check("الأب يعدّل سجله", applied_of(b), [{"table": "change_log", "id": "ch-f1", "action": "update"}])

        # ============================================================
        print("\n== ٢) الهوية من الجلسة مش من العميل ==")
        s, b = req("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "dev-mother",
            "changes": [{"table": "change_log", "id": "ch-forge",
                         "data": {"id": "ch-forge", "family_id": "fam-1", "area": "expenses",
                                  "text": "منتحل", "member_id": "father",
                                  "member_name": "أبو كريم", "role": "father"},
                         "updatedAt": t(8)}],
        })
        check("الإدخال المنتحل اتطبق", applied_of(b), [{"table": "change_log", "id": "ch-forge", "action": "insert"}])
        row = dbc.execute("SELECT member_id, member_name, role FROM change_log WHERE id='ch-forge'").fetchone()
        check("member_id من الجلسة", row["member_id"], "mother")
        check("member_name من جدول الأعضاء", row["member_name"], "أم كريم")
        check("role من جدول الأعضاء", row["role"], "mother")

        # ============================================================
        print("\n== ٣) `at` من السيرفر ==")
        row = dbc.execute("SELECT at FROM change_log WHERE id='ch-forge'").fetchone()
        at_val = row["at"]
        parsed = datetime.strptime(at_val, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
        check("`at` مش تاريخ العميل (٢٠٢٠)", parsed.year != 2020, True)
        check("`at` قريب من وقت السيرفر (أقل من ٥ دقايق)",
              abs((datetime.now(timezone.utc) - parsed).total_seconds()) < 300, True)
        row = dbc.execute("SELECT at FROM change_log WHERE id='ch-f1'").fetchone()
        check("`at` القديم اللي العميل بعته مااتكتبش",
              row["at"].startswith("2020"), False)

        # ============================================================
        print("\n== ٤) سقف انحراف الساعة ==")
        before = dbc.execute("SELECT title FROM obligations WHERE id='fridge'").fetchone()["title"]
        s, b = req("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "dev-skew",
            "changes": [{"table": "obligations", "id": "fridge",
                         "data": {"id": "fridge", "family_id": "fam-1", "title": "ساعة ٢٠٣٠",
                                  "amount": 1200, "type": "installment", "status": "active"},
                         "updatedAt": "2030-01-01T00:00:00Z"}],
        })
        rej = rejected_of(b)
        check("ساعة ٢٠٣٠: مرفوض", len(rej), 1)
        check("ساعة ٢٠٣٠: 400", rej[0]["status"] if rej else None, 400)
        check("ساعة ٢٠٣٠: clock_skew", rej[0]["code"] if rej else None, "clock_skew")
        check("ساعة ٢٠٣٠: الصف مااتغيّرش",
              dbc.execute("SELECT title FROM obligations WHERE id='fridge'").fetchone()["title"], before)

        s, b = req("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "dev-skew",
            "changes": [{"table": "obligations", "id": "fridge",
                         "data": {"id": "fridge", "family_id": "fam-1", "title": "ساعة مقدّمة دقيقة",
                                  "amount": 1200, "type": "installment", "status": "active"},
                         "updatedAt": (datetime.now(timezone.utc) + timedelta(minutes=1)).strftime("%Y-%m-%dT%H:%M:%SZ")}],
        })
        check("ساعة مقدّمة دقيقة: مقبولة", applied_of(b),
              [{"table": "obligations", "id": "fridge", "action": "update"}])
        check("ساعة مقدّمة دقيقة: اتكتبت",
              dbc.execute("SELECT title FROM obligations WHERE id='fridge'").fetchone()["title"],
              "ساعة مقدّمة دقيقة")

        # ============================================================
        print("\n== ٥) الحذف اليتيم: رفض + شاهد ==")
        witness_before = dbc.execute(
            "SELECT COUNT(*) FROM change_log WHERE text LIKE '%exp-ghost%'").fetchone()[0]
        s, b = req("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "dev-mother",
            "changes": [{"table": "expenses", "id": "exp-ghost", "deleted": True, "updatedAt": t(9)}],
        })
        rej = rejected_of(b)
        check("حذف صف مش موجود: مرفوض", len(rej), 1)
        check("حذف صف مش موجود: 404", rej[0]["status"] if rej else None, 404)
        check("حذف صف مش موجود: not_found", rej[0]["code"] if rej else None, "not_found")
        check("مفيش tombstone",
              dbc.execute("SELECT COUNT(*) FROM sync_meta WHERE table_name='expenses'"
                          " AND row_id='exp-ghost'").fetchone()[0], 0)
        witness_after = dbc.execute(
            "SELECT COUNT(*) FROM change_log WHERE text LIKE '%exp-ghost%'").fetchone()[0]
        check("اتكتب شاهد في السجل", witness_after - witness_before, 1)
        s, b = req("POST", f"{F}/sync/pull", token=father, body={})
        seen = [c for c in b["changes"] if c["table"] == "change_log" and "exp-ghost" in (c["data"] or {}).get("text", "")]
        check("الشاهد بيوصل في السحب", len(seen), 1)
        check("الشاهد كاتبه الأم", seen[0]["data"]["member_id"] if seen else None, "mother")

        # ============================================================
        print("\n== ٦) SAVEPOINT: المرفوض مايلغيش اللي قبله ==")
        s, b = req("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "dev-batch",
            "changes": [
                {"table": "goals", "id": "goal-a",
                 "data": {"id": "goal-a", "family_id": "fam-1", "name": "هدف أ", "target": 100,
                          "current": 0, "target_date": "2027-01-01", "status": "active", "note": ""},
                 "updatedAt": t(10)},
                {"table": "expenses", "id": "exp-of-father",
                 "data": {"id": "exp-of-father", "family_id": "fam-1", "wallet_id": "wallet-cash",
                          "category": "بيت", "amount": 50, "date": "2026-11-25",
                          "source": "manual", "user_id": "father"},
                 "updatedAt": t(11)},
                {"table": "goals", "id": "goal-b",
                 "data": {"id": "goal-b", "family_id": "fam-1", "name": "هدف ب", "target": 200,
                          "current": 0, "target_date": "2027-02-01", "status": "active", "note": ""},
                 "updatedAt": t(12)},
            ],
        })
        # الدفعة السابقة بالأب: كلها مسموحة — تأكيد إن التجميع شغال
        check("دفعة كاملة بالأب: ٣ صفوف", len(applied_of(b)), 3)

        s, b = req("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "dev-batch",
            "changes": [
                {"table": "change_log", "id": "ch-batch-1",
                 "data": {"id": "ch-batch-1", "family_id": "fam-1", "area": "expenses", "text": "قبل المرفوض"},
                 "updatedAt": t(13)},
                {"table": "change_log", "id": "ch-f1",
                 "data": {"id": "ch-f1", "family_id": "fam-1", "area": "expenses", "text": "مرفوض"},
                 "updatedAt": t(14)},
                {"table": "change_log", "id": "ch-batch-2",
                 "data": {"id": "ch-batch-2", "family_id": "fam-1", "area": "expenses", "text": "بعد المرفوض"},
                 "updatedAt": t(15)},
            ],
        })
        check("دفعة فيها مرفوض: صفين اتطبقوا", len(applied_of(b)), 2)
        check("دفعة فيها مرفوض: صف واحد مرفوض", len(rejected_of(b)), 1)
        check("الصف اللي قبل المرفوض اتكتب",
              dbc.execute("SELECT COUNT(*) FROM change_log WHERE id='ch-batch-1'").fetchone()[0], 1)
        check("الصف اللي بعد المرفوض اتكتب",
              dbc.execute("SELECT COUNT(*) FROM change_log WHERE id='ch-batch-2'").fetchone()[0], 1)
        check("سجل الأب مااتغيّرش",
              dbc.execute("SELECT text FROM change_log WHERE id='ch-f1'").fetchone()["text"],
              "الأب عدّل سجله")

        print("\n== ٦ب) صف بمرجع غلط مايلغيش الدفعة ==")
        s, b = req("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "dev-batch",
            "changes": [
                {"table": "goals", "id": "goal-c",
                 "data": {"id": "goal-c", "family_id": "fam-1", "name": "هدف ج", "target": 300,
                          "current": 0, "target_date": "2027-03-01", "status": "active", "note": ""},
                 "updatedAt": t(16)},
                {"table": "expenses", "id": "exp-bad-fk",
                 "data": {"id": "exp-bad-fk", "family_id": "fam-1", "wallet_id": "nope",
                          "category": "بيت", "amount": 10, "date": "2026-11-25", "source": "manual"},
                 "updatedAt": t(17)},
            ],
        })
        check("مرجع غلط: السليم اتطبق", applied_of(b), [{"table": "goals", "id": "goal-c", "action": "insert"}])
        check("مرجع غلط: الغلط مرفوض", len(rejected_of(b)), 1)
        check("مرجع غلط: invalid_reference", rejected_of(b)[0]["code"] if rejected_of(b) else None, "invalid_reference")
        check("مرجع غلط: مااتكتبش",
              dbc.execute("SELECT COUNT(*) FROM expenses WHERE id='exp-bad-fk'").fetchone()[0], 0)

        # ============================================================
        print("\n== ٧) الإذن قبل الوجود (مفيش تسريب وجود) ==")
        s1, b1 = req("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "dev-mother",
            "changes": [{"table": "obligations", "id": "fridge",
                         "data": {"id": "fridge", "family_id": "fam-1", "title": "محاولة الأم"},
                         "updatedAt": t(18)}],
        })
        s2, b2 = req("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "dev-mother",
            "changes": [{"table": "obligations", "id": "does-not-exist",
                         "data": {"id": "does-not-exist", "family_id": "fam-1", "title": "صف وهمي"},
                         "updatedAt": t(19)}],
        })
        r1, r2 = rejected_of(b1), rejected_of(b2)
        check("صف موجود: 403", r1[0]["status"] if r1 else None, 403)
        check("صف مش موجود: 403 برضه", r2[0]["status"] if r2 else None, 403)
        check("نفس الكود في الحالتين", (r1[0]["code"] if r1 else None), (r2[0]["code"] if r2 else None))
        check("مفيش فرق يكشف الوجود", (s1, len(r1)), (s2, len(r2)))

        # ============================================================
        print("\n== ٨) شكل قائمة المرفوض ==")
        keys = sorted(rejected_of(b1)[0].keys()) if rejected_of(b1) else []
        check("حقول المرفوض", keys, ["code", "id", "message", "status", "table"])

        # ============================================================
        print("\n== ٩) التقليم: بالعدد وبالعمر ==")
        old_at = (datetime.now(timezone.utc) - timedelta(days=30)).strftime("%Y-%m-%d %H:%M:%S")
        recent_at = (datetime.now(timezone.utc) - timedelta(hours=1)).strftime("%Y-%m-%d %H:%M:%S")
        dbc.execute(
            "INSERT INTO change_log (id, family_id, at, member_id, member_name, role, area, text)"
            " VALUES ('ch-old-1','fam-1',?, 'father','أبو كريم','father','expenses','قديم')", (old_at,))
        dbc.execute(
            "INSERT INTO change_log (id, family_id, at, member_id, member_name, role, area, text)"
            " VALUES ('ch-recent-1','fam-1',?, 'father','أبو كريم','father','expenses','حديث')", (recent_at,))
        dbc.commit()
        s, b = req("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "dev-father",
            "changes": [{"table": "change_log", "id": "ch-trim",
                         "data": {"id": "ch-trim", "family_id": "fam-1", "area": "expenses", "text": "بيقلّم"},
                         "updatedAt": t(20)}],
        })
        check("push بعد التقليم 200", s, 200)
        check("الصف الأقدم من ٧ أيام اتشال",
              dbc.execute("SELECT COUNT(*) FROM change_log WHERE id='ch-old-1'").fetchone()[0], 0)
        check("الصف الحديث لسه موجود",
              dbc.execute("SELECT COUNT(*) FROM change_log WHERE id='ch-recent-1'").fetchone()[0], 1)

        # السقف العددي: ٢٠٠ صف لكل عيلة
        now_s = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        for i in range(230):
            dbc.execute(
                "INSERT OR REPLACE INTO change_log (id, family_id, at, member_id, member_name, role, area, text)"
                " VALUES (?, 'fam-1', ?, 'father','أبو كريم','father','expenses', ?)",
                (f"ch-bulk-{i}", now_s, f"صف {i}"))
        dbc.commit()
        s, b = req("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "dev-father",
            "changes": [{"table": "change_log", "id": "ch-trim-2",
                         "data": {"id": "ch-trim-2", "family_id": "fam-1", "area": "expenses", "text": "سقف"},
                         "updatedAt": t(21)}],
        })
        cnt = dbc.execute("SELECT COUNT(*) FROM change_log WHERE family_id='fam-1'").fetchone()[0]
        check("السقف العددي ٢٠٠", cnt, 200)

    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        dbc.close()

    print(f"\nTEST PR2 FIXES: {PASS} passed, {FAIL} failed")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
