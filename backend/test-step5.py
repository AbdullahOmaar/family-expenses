#!/usr/bin/env python3
# ============================================================
# P3-1 خطوة 5 — اختبار: المزامنة push/pull — آخر كتابة تفوز مع سجل
# (HTTP حقيقي على خادم محلي)
# يبني قاعدة اختبار مؤقتة من schema.sql + seed.sql، ويشغّل server.py
# على منفذ حر، ثم يجري الطلبات ويتحقق من الردود ومن القاعدة مباشرة.
# الطوابع الزمنية للدفع تُحسب من ساعة الاختبار (base + دقائق) — فإصدارات
# البذرة (وقت بناء القاعدة) أقدم منها دائماً، والمقارنات حتمية.
# التشغيل: python3 test-step5.py — يخرج 1 عند أي فشل.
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

HERE = os.path.dirname(os.path.abspath(__file__))
PASS = 0
FAIL = 0
PORT = 0
ASOF = "2026-11-25"
os.environ.setdefault("IDEA07_TODAY", ASOF)  # تثبيت «اليوم» للسيرفر — اختبار حتمي
BASE = datetime.now(timezone.utc)
# الطوابع هنا ترتيبية بحتة: t(n) = BASE + n ثانية. الثواني مش الدقايق لأن
# السيرفر بيرفض أي updatedAt أبعد من SYNC_CLOCK_SKEW_SECONDS (٥ دقايق) في
# المستقبل — وt(6) فما فوق كانت بتقع بره السقف.


def check(name, actual, expected):
    global PASS, FAIL
    if actual == expected:
        PASS += 1
        print(f"  PASS {name}")
    else:
        FAIL += 1
        print(f"  FAIL {name} — got [{actual}] expected [{expected}]")


def t(minutes):
    return (BASE + timedelta(seconds=minutes)).strftime("%Y-%m-%dT%H:%M:%SZ")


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


def main():
    global PORT
    tmp = tempfile.mkdtemp(prefix="idea07-step5-")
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

        # ---------- أساس: صحة + مصادقة ----------
        s, b = j("GET", "/")
        check("health step 7", b.get("step"), "P3-1 step 7")  # صيانة اختبار: خطوة 7
        s, b = j("POST", f"{F}/sync/push", body={"deviceId": "d1", "changes": []})
        check("push بلا توكن 401", s, 401)
        s, b = j("POST", f"{F}/sync/pull", body={})
        check("pull بلا توكن 401", s, 401)
        s, b = j("GET", f"{F}/sync/conflicts")
        check("conflicts بلا توكن 401", s, 401)
        s, b = j("POST", "/families/nope/sync/push", token=father,
                 body={"deviceId": "d1", "changes": []})
        check("push عائلة غير موجودة 404", s, 404)
        s, b = j("POST", "/families/nope/sync/pull", token=father, body={})
        check("pull عائلة غير موجودة 404", s, 404)

        # ---------- الأرقام قبل الدورة (قاعدة P2-5: تُتحقق قبل وبعد كل تبديل) ----------
        s, b = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("dashboard قبل: salary", b["salary"], 25000)
        check("dashboard قبل: reserved", b["reserved"], 14350)
        check("dashboard قبل: remaining", b["remaining"], 10650)
        check("dashboard قبل: weekly", b["weeklyAvailable"], 2400)
        s, b = j("GET", f"{F}/reports/monthly?month=2026-11&asOf={ASOF}", token=father)
        check("report قبل: total", b["total"], 15345)

        # ---------- أ) السحب الأساسي (الأب) ----------
        meta_count = conn.execute("SELECT COUNT(*) FROM sync_meta").fetchone()[0]
        s, b = j("POST", f"{F}/sync/pull", token=father, body={})
        check("pull أولي 200", s, 200)
        check("pull أولي: count = meta", b["count"], meta_count)
        tables = {(c["table"], c["id"]) for c in b["changes"]}
        check("pull أولي: fridge موجود", ("obligations", "fridge") in tables, True)
        check("pull أولي: settings موجود", ("family_settings", "fam-1") in tables, True)
        check("pull أولي: debt1 موجود للأب", ("obligations", "debt1") in tables, True)
        settings = next(c for c in b["changes"] if c["table"] == "family_settings")
        check("pull أولي: salary في settings", settings["data"]["salary"], 25000)
        check("pull أولي: لا حذف في البذرة", all(not c["deleted"] for c in b["changes"]), True)
        t0 = b["serverTime"]

        # ---------- ب) الدفع: تحديث + إدخال ----------
        fridge = conn.execute("SELECT * FROM obligations WHERE id='fridge'").fetchone()
        fridge_data = dict(fridge)
        fridge_data["title"] = "قسط التلاجة — جهاز أ"
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "obligations", "id": "fridge", "data": fridge_data, "updatedAt": t(2)}],
        })
        check("push تحديث 200", s, 200)
        check("push تحديث: applied واحد", b["applied"], [{"table": "obligations", "id": "fridge", "action": "update"}])
        check("push تحديث: بلا تعارض", b["conflicts"], [])
        s, b = j("GET", f"{F}/obligations/fridge?asOf={ASOF}", token=father)
        check("fridge بعد الدفع: العنوان", b["obligation"]["title"], "قسط التلاجة — جهاز أ")
        s, b = j("POST", f"{F}/sync/pull", token=father, body={"since": t0})
        got = {(c["table"], c["id"]) for c in b["changes"]}
        check("pull منذ t0: fridge فقط", got, {("obligations", "fridge")})
        check("pull منذ t0: updatedAt كما دُفع", b["changes"][0]["updatedAt"], t(2))

        # إدخال مصروف جديد (بلا user_id — المالك هو الحساب النشط = الأب)
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "expenses", "id": "exp-sync-1",
                         "data": {"id": "exp-sync-1", "family_id": "fam-1", "wallet_id": "wallet-cash",
                                  "category": "بيت", "amount": 120, "date": "2026-11-25", "source": "manual"},
                         "updatedAt": t(3)}],
        })
        check("push إدخال مصروف 200", s, 200)
        check("push إدخال: action insert", b["applied"][0]["action"], "insert")
        row = conn.execute("SELECT user_id, amount FROM expenses WHERE id='exp-sync-1'").fetchone()
        check("مصروف الدفع: المالك الأب", row["user_id"], "father")
        check("مصروف الدفع: المبلغ", row["amount"], 120)
        # إدخال هدف جديد
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "goals", "id": "goal-sync",
                         "data": {"id": "goal-sync", "family_id": "fam-1", "name": "هدف مزامنة",
                                  "target": 1000, "current": 0, "target_date": "2027-06-01",
                                  "status": "active", "note": ""},
                         "updatedAt": t(3)}],
        })
        check("push إدخال هدف 200", s, 200)
        check("push إدخال هدف: insert", b["applied"][0]["action"], "insert")

        # ---------- ج) التعارض: آخر كتابة تفوز مع سجل ----------
        fridge_b = dict(conn.execute("SELECT * FROM obligations WHERE id='fridge'").fetchone())
        fridge_b["title"] = "قسط التلاجة — جهاز ب (أقدم)"
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-b",
            "changes": [{"table": "obligations", "id": "fridge", "data": fridge_b, "updatedAt": t(1)}],
        })
        check("push متعارض 200", s, 200)
        check("push متعارض: بلا applied", b["applied"], [])
        check("push متعارض: تعارض واحد", len(b["conflicts"]), 1)
        c0 = b["conflicts"][0]
        check("تعارض: الجدول والصف", (c0["table"], c0["rowId"]), ("obligations", "fridge"))
        check("تعارض: الجهاز", c0["deviceId"], "device-b")
        check("تعارض: الفائز السيرفر", c0["winnerSource"], "server")
        check("تعارض: الفائز عنوان أ", c0["winner"]["title"], "قسط التلاجة — جهاز أ")
        check("تعارض: الخاسر عنوان ب", c0["loser"]["title"], "قسط التلاجة — جهاز ب (أقدم)")
        s, b = j("GET", f"{F}/obligations/fridge?asOf={ASOF}", token=father)
        check("fridge بعد التعارض: عنوان أ باقٍ", b["obligation"]["title"], "قسط التلاجة — جهاز أ")
        # التعادل يفوز فيه السيرفر
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-b",
            "changes": [{"table": "obligations", "id": "fridge", "data": fridge_b, "updatedAt": t(2)}],
        })
        check("push بنفس الطابع: تعارض", len(b["conflicts"]), 1)
        check("push بنفس الطابع: بلا applied", b["applied"], [])
        # سجل التعارض — الأب فقط
        s, b = j("GET", f"{F}/sync/conflicts", token=father)
        check("conflicts للأب 200", s, 200)
        check("conflicts: قيدان", b["count"], 2)
        check("conflicts: الأحدث أولاً", b["conflicts"][0]["loser"]["title"], "قسط التلاجة — جهاز ب (أقدم)")
        check("conflicts: الفائز محفوظ", b["conflicts"][0]["winner"]["title"], "قسط التلاجة — جهاز أ")
        s, b = j("GET", f"{F}/sync/conflicts", token=mother)
        check("conflicts للأم 403", s, 403)
        s, b = j("GET", f"{F}/sync/conflicts", token=kids)
        check("conflicts للأولاد 403", s, 403)

        # ---------- د) بلا كتابة جزئية + تحقق المدخلات ----------
        before = conn.execute("SELECT COUNT(*) FROM expenses").fetchone()[0]
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [
                {"table": "expenses", "id": "exp-sync-bad",
                 "data": {"id": "exp-sync-bad", "family_id": "fam-1", "wallet_id": "wallet-cash",
                          "category": "بيت", "amount": 50, "date": "2026-11-25", "source": "manual"},
                 "updatedAt": t(4)},
                {"table": "obligations", "id": "fridge",
                 "data": {"id": "fridge", "no_such_column": 1}, "updatedAt": t(4)},
            ],
        })
        # عقد جديد: الصف المرفوض بيرجع في rejected والدفعة تكمّل.
        check("دفعة فيها صف بعمود مجهول: 200", s, 200)
        check("الصف المرفوض رجع في rejected", b["rejected"][0]["code"], "invalid_field")
        check("الصف السليم في نفس الدفعة اتطبق", len(b["applied"]), 1)
        after = conn.execute("SELECT COUNT(*) FROM expenses").fetchone()[0]
        check("الصف السليم اتكتب فعلًا", after, before + 1)
        # تنظيف: نشيله تاني عشان أرقام الاختبارات اللي بعده تفضل زي ما هي.
        conn.execute("DELETE FROM expenses WHERE id = 'exp-sync-bad'")
        conn.commit()
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "nope", "id": "x", "data": {}, "updatedAt": t(4)}],
        })
        check("push جدول مجهول: 200 والصف مرفوض", (s, b["rejected"][0]["code"]), (200, "invalid_field"))
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "obligations", "id": "fridge", "data": {}, "updatedAt": "ليس تاريخاً"}],
        })
        check("push طابع غير صالح: 200 والصف مرفوض", (s, b["rejected"][0]["status"]), (200, 400))
        s, b = j("POST", f"{F}/sync/push", token=father, body={"changes": []})
        check("push بلا deviceId 400", s, 400)
        s, b = j("POST", f"{F}/sync/push", token=father, body={"deviceId": "d1", "changes": {}})
        check("push changes ليست قائمة 400", s, 400)
        s, b = j("POST", f"{F}/sync/push", token=father, body={"deviceId": "d1", "changes": []})
        check("push قائمة فارغة 200", s, 200)
        check("push قائمة فارغة: بلا applied", b["applied"], [])
        # مفتاح خارجي: محفظة غير موجودة — يلغي الدفع كله
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "expenses", "id": "exp-sync-fk",
                         "data": {"id": "exp-sync-fk", "family_id": "fam-1", "wallet_id": "nope",
                                  "category": "بيت", "amount": 10, "date": "2026-11-25", "source": "manual"},
                         "updatedAt": t(4)}],
        })
        check("push بمحفظة مجهولة: الصف مرفوض", (s, b["rejected"][0]["status"]), (200, 400))
        check("push بمحفظة مجهولة: لم يُدخَل",
              conn.execute("SELECT COUNT(*) FROM expenses WHERE id='exp-sync-fk'").fetchone()[0], 0)

        # ---------- هـ) الحذف + الشاهد (tombstone) ----------
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "expenses", "id": "exp-sync-del",
                         "data": {"id": "exp-sync-del", "family_id": "fam-1", "wallet_id": "wallet-cash",
                                  "category": "بيت", "amount": 30, "date": "2026-11-25", "source": "manual"},
                         "updatedAt": t(5)}],
        })
        check("push إدخال للحذف 200", s, 200)
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "expenses", "id": "exp-sync-del", "deleted": True, "updatedAt": t(6)}],
        })
        check("push حذف 200", s, 200)
        check("push حذف: action delete", b["applied"][0]["action"], "delete")
        check("push حذف: الصف اختفى",
              conn.execute("SELECT COUNT(*) FROM expenses WHERE id='exp-sync-del'").fetchone()[0], 0)
        s, b = j("POST", f"{F}/sync/pull", token=father, body={"since": t(5)})
        tomb = [c for c in b["changes"] if c["table"] == "expenses" and c["id"] == "exp-sync-del"]
        check("pull: شاهد الحذف موجود", len(tomb), 1)
        check("pull: الشاهد deleted=true", tomb[0]["deleted"], True)
        check("pull: الشاهد بلا data", tomb[0]["data"], None)
        # حذف السطر الوحيد مرفوض
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "family_settings", "id": "fam-1", "deleted": True, "updatedAt": t(6)}],
        })
        check("push حذف الإعدادات: الصف مرفوض", (s, b["rejected"][0]["status"]), (200, 400))

        # ---------- و) الصلاحيات ----------
        fridge_m = dict(conn.execute("SELECT * FROM obligations WHERE id='fridge'").fetchone())
        fridge_m["title"] = "محاولة الأم"
        s, b = j("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "device-m",
            "changes": [{"table": "obligations", "id": "fridge", "data": fridge_m, "updatedAt": t(7)}],
        })
        check("push التزام من الأم: الصف مرفوض", (s, b["rejected"][0]["status"]), (200, 403))
        check("push الأم: العنوان لم يتغير",
              conn.execute("SELECT title FROM obligations WHERE id='fridge'").fetchone()[0],
              "قسط التلاجة — جهاز أ")
        s, b = j("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "device-m",
            "changes": [{"table": "expenses", "id": "exp-sync-m",
                         "data": {"id": "exp-sync-m", "family_id": "fam-1", "user_id": "mother",
                                  "wallet_id": "wallet-cash", "category": "أكل وشرب", "amount": 80,
                                  "date": "2026-11-25", "source": "manual"},
                         "updatedAt": t(7)}],
        })
        check("push مصروف من الأم 200", s, 200)
        check("push مصروف الأم: المالك الأم",
              conn.execute("SELECT user_id FROM expenses WHERE id='exp-sync-m'").fetchone()[0], "mother")
        s, b = j("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "device-m",
            "changes": [{"table": "expenses", "id": "exp-sync-m2",
                         "data": {"id": "exp-sync-m2", "family_id": "fam-1", "user_id": "father",
                                  "wallet_id": "wallet-cash", "category": "بيت", "amount": 80,
                                  "date": "2026-11-25", "source": "manual"},
                         "updatedAt": t(7)}],
        })
        check("push مصروف باسم الأب من الأم: الصف مرفوض", (s, b["rejected"][0]["status"]), (200, 403))
        # الأولاد يسجّلون مصروفاً كأي عضو (كما في POST /expenses خطوة 3 — «expense as kids 201») —
        # المالك هو الحساب النشط؛ وما يُمنع هو مصروف باسم عضو آخر.
        s, b = j("POST", f"{F}/sync/push", token=kids, body={
            "deviceId": "device-k",
            "changes": [{"table": "expenses", "id": "exp-sync-k",
                         "data": {"id": "exp-sync-k", "family_id": "fam-1", "wallet_id": "wallet-cash",
                                  "category": "بيت", "amount": 10, "date": "2026-11-25", "source": "manual"},
                         "updatedAt": t(7)}],
        })
        check("push مصروف من الأولاد 200", s, 200)
        check("push مصروف الأولاد: المالك الأولاد",
              conn.execute("SELECT user_id FROM expenses WHERE id='exp-sync-k'").fetchone()[0], "kids")
        s, b = j("POST", f"{F}/sync/push", token=kids, body={
            "deviceId": "device-k",
            "changes": [{"table": "expenses", "id": "exp-sync-k2",
                         "data": {"id": "exp-sync-k2", "family_id": "fam-1", "user_id": "father",
                                  "wallet_id": "wallet-cash", "category": "بيت", "amount": 10,
                                  "date": "2026-11-25", "source": "manual"},
                         "updatedAt": t(7)}],
        })
        check("push مصروف باسم الأب من الأولاد: الصف مرفوض", (s, b["rejected"][0]["status"]), (200, 403))
        s, b = j("POST", f"{F}/sync/push", token=kids, body={
            "deviceId": "device-k",
            "changes": [{"table": "allowance_requests", "id": "req-sync-1",
                         "data": {"id": "req-sync-1", "family_id": "fam-1", "kid_user_id": "kids",
                                  "member_name": "سارة وكريم", "amount": 100, "reason": "لعبة",
                                  "status": "pending"},
                         "updatedAt": t(7)}],
        })
        check("push طلب من الأولاد 200", s, 200)
        s, b = j("POST", f"{F}/sync/push", token=kids, body={
            "deviceId": "device-k",
            "changes": [{"table": "allowance_requests", "id": "req-sync-2",
                         "data": {"id": "req-sync-2", "family_id": "fam-1", "kid_user_id": "father",
                                  "member_name": "أبو كريم", "amount": 100, "reason": "x",
                                  "status": "pending"},
                         "updatedAt": t(7)}],
        })
        check("push طلب باسم الأب من الأولاد: الصف مرفوض", (s, b["rejected"][0]["status"]), (200, 403))
        s, b = j("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "device-m",
            "changes": [{"table": "allowance_requests", "id": "req-sync-3",
                         "data": {"id": "req-sync-3", "family_id": "fam-1", "kid_user_id": "kids",
                                  "member_name": "سارة وكريم", "amount": 50, "reason": "x",
                                  "status": "pending"},
                         "updatedAt": t(7)}],
        })
        check("push طلب من الأم: الصف مرفوض", (s, b["rejected"][0]["status"]), (200, 403))

        # ---------- ز) رؤية السحب حسب الصلاحية ----------
        s, b = j("POST", f"{F}/sync/pull", token=mother, body={})
        check("pull الأم 200", s, 200)
        m_tables = {(c["table"], c["id"]) for c in b["changes"]}
        check("pull الأم: بلا debt1 الخاص", ("obligations", "debt1") not in m_tables, True)
        check("pull الأم: fridge موجود", ("obligations", "fridge") in m_tables, True)
        s, b = j("POST", f"{F}/sync/pull", token=kids, body={})
        check("pull الأولاد 200", s, 200)
        k_tables = {c["table"] for c in b["changes"]}
        check("pull الأولاد: جداول الطلبات والإعدادات فقط", k_tables, {"allowance_requests", "family_settings"})
        k_settings = next(c for c in b["changes"] if c["table"] == "family_settings")
        check("pull الأولاد: الإعدادات ظرف فقط",
              sorted(k_settings["data"].keys()), ["family_id", "kids_envelope_weekly"])
        check("pull الأولاد: الظرف 300", k_settings["data"]["kids_envelope_weekly"], 300)
        check("pull الأولاد: طلبهم موجود",
              ("allowance_requests", "req-sync-1") in {(c["table"], c["id"]) for c in b["changes"]}, True)

        # ---------- ح) المحفزات: كتابة API تظهر في السحب ----------
        s, b = j("POST", f"{F}/sync/pull", token=father, body={})
        t1 = b["serverTime"]
        time.sleep(0.05)  # تأمين: كتابة API بعد serverTime بمللي ثوانٍ
        s, b = j("POST", f"{F}/expenses", token=father, body={
            "category": "بيت", "amount": 45, "walletId": "wallet-cash", "date": "2026-11-25"})
        check("API: إدخال مصروف 201", s, 201)
        exp_id = b["expense"]["id"]
        s, b = j("POST", f"{F}/sync/pull", token=father, body={"since": t1})
        got = {(c["table"], c["id"]) for c in b["changes"]}
        check("المحفز INSERT: المصروف في السحب", ("expenses", exp_id) in got, True)
        s, b = j("POST", f"{F}/sync/pull", token=father, body={})
        t2 = b["serverTime"]
        time.sleep(0.05)  # تأمين: كتابة API بعد serverTime بمللي ثوانٍ
        s, b = j("PATCH", f"{F}/wallets/wallet-cash", token=father, body={"name": "نقدي — محدث"})
        check("API: إعادة تسمية محفظة 200", s, 200)
        s, b = j("POST", f"{F}/sync/pull", token=father, body={"since": t2})
        got = {(c["table"], c["id"]) for c in b["changes"]}
        check("المحفز UPDATE: المحفظة في السحب", ("wallets", "wallet-cash") in got, True)
        s, b = j("GET", f"{F}/wallets", token=father)
        check("المحفظة بعد إعادة التسمية",
              next(w for w in b["wallets"] if w["id"] == "wallet-cash")["name"], "نقدي — محدث")

        # ---------- ط) مسارات المفاتيح الخاصة (karat + settings) ----------
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "gold_prices", "id": "21",
                         "data": {"family_id": "fam-1", "karat": 21, "price_per_gram": 4100},
                         "updatedAt": t(8)}],
        })
        check("push سعر ذهب 200", s, 200)
        s, b = j("GET", f"{F}/gold", token=father)
        check("الذهب بعد الدفع: سعر 21", b["prices"]["21"], 4100)
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "gold_prices", "id": "21",
                         "data": {"family_id": "fam-1", "karat": 21, "price_per_gram": 4100},
                         "updatedAt": t(8)}],
        })
        check("push سعر ذهب بنفس الطابع: تعارض", len(b["conflicts"]), 1)
        # الإعدادات: نفس القيم (اختبار المسار) ثم weekly_base ذهاباً وإياباً
        settings_row = dict(conn.execute("SELECT * FROM family_settings WHERE family_id='fam-1'").fetchone())
        settings_row["reminder_days"] = json.loads(settings_row["reminder_days"])
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "family_settings", "id": "fam-1", "data": settings_row, "updatedAt": t(9)}],
        })
        check("push الإعدادات 200", s, 200)
        check("push الإعدادات: update", b["applied"][0]["action"], "update")
        settings_row["weekly_base"] = 2500
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "family_settings", "id": "fam-1", "data": settings_row, "updatedAt": t(10)}],
        })
        check("push weekly_base 2500", s, 200)
        s, b = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        # المتاح = الأساس 2500 − مصروفات الاختبار في الأسبوع (255)
        check("dashboard بعد 2500: weekly", b["weeklyAvailable"], 2245)
        settings_row["weekly_base"] = 2400
        s, b = j("POST", f"{F}/sync/push", token=father, body={
            "deviceId": "device-a",
            "changes": [{"table": "family_settings", "id": "fam-1", "data": settings_row, "updatedAt": t(11)}],
        })
        check("push weekly_base عودة 2400", s, 200)

        # ---------- ي) الأرقام بعد الدورة كاملة ----------
        s, b = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("dashboard بعد: salary", b["salary"], 25000)
        check("dashboard بعد: reserved", b["reserved"], 14350)
        check("dashboard بعد: remaining", b["remaining"], 10650)
        # المتاح = الأساس 2400 − مصروفات الاختبار في الأسبوع (255)
        check("dashboard بعد: weekly", b["weeklyAvailable"], 2145)
        s, b = j("GET", f"{F}/reports/monthly?month=2026-11&asOf={ASOF}", token=father)
        check("report بعد: total", b["total"], 15345)
        # الأم: تقريرها يستثني الدين الخاص (13,845) — كما في خطوة 4
        s, b = j("GET", f"{F}/reports/monthly?month=2026-11&asOf={ASOF}", token=mother)
        check("report الأم بعد: total", b["total"], 13845)

        # ---------- سجل التغييرات (0039) ----------
        # الأم بتسجّل مصروف، والعميل بيسجّل معاه صف في change_log. قبل كده
        # كان السجل للأب فقط، فكان بيرجع 403 ويلغي الدفعة كلها (والمصروف يضيع).
        s, b = j("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "device-m-log",
            "changes": [
                {"table": "expenses", "id": "exp-log-mother",
                 "data": {"id": "exp-log-mother", "family_id": "fam-1", "user_id": "mother",
                          "wallet_id": "wallet-cash", "category": "أكل وشرب", "amount": 120,
                          "date": "2026-11-25"},
                 "updatedAt": t(6)},
                {"table": "change_log", "id": "chg-mother-1",
                 "data": {"id": "chg-mother-1", "family_id": "fam-1", "at": "2026-11-25T10:00:00Z",
                          "member_id": "mother", "member_name": "أم كريم", "role": "mother",
                          "area": "expenses", "text": "مصروف أكل وشرب 120"},
                 "updatedAt": t(6)},
            ],
        })
        check("الأم تدفع مصروف + سجل في نفس الدفعة: 200", s, 200)
        check("الدفعة مفيش فيها صفوف مرفوضة", b["rejected"], [])
        check("المصروف اتسجل", conn.execute("SELECT COUNT(*) FROM expenses WHERE id='exp-log-mother'").fetchone()[0], 1)
        check("السجل اتسجل", conn.execute("SELECT COUNT(*) FROM change_log WHERE id='chg-mother-1'").fetchone()[0], 1)
        s, b = j("POST", f"{F}/sync/pull", token=father, body={"since": "1970-01-01T00:00:00.000Z"})
        check("الأب بيشوف سجل الأم في السحب",
              any(x.get("table") == "change_log" and x.get("id") == "chg-mother-1" for x in b.get("changes", b.get("rows", []))), True)

        # تزوير الهوية في السجل: الأم بتبعت صف مكتوب فيه إنه الأب.
        # الهوية بتتاخد من الجلسة دايمًا — السجل دليل، والدليل مايتكتبش باسم حد تاني.
        s, b = j("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "device-m-log",
            "changes": [
                {"table": "change_log", "id": "chg-forged-1",
                 "data": {"id": "chg-forged-1", "family_id": "fam-1", "at": "2026-11-25T10:00:00Z",
                          "member_id": "father", "member_name": "الأب", "role": "father",
                          "area": "expenses", "text": "حذف مصروف 5000 جنيه"},
                 "updatedAt": t(7)},
            ],
        })
        forged = conn.execute(
            "SELECT member_id, member_name, role FROM change_log WHERE id='chg-forged-1'").fetchone()
        check("السجل بياخد الهوية من الجلسة مش من العميل",
              (forged["member_id"], forged["role"]) if forged else None, ("mother", "mother"))
        check("اسم الكاتب من جدول الأعضاء مش من العميل",
              forged["member_name"] if forged else None, "أم كريم")
        # ونفس الهجوم على المصاريف لازم يترفض (المالك مش الأم)
        s, b = j("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "device-m-log",
            "changes": [
                {"table": "expenses", "id": "exp-forged-1",
                 "data": {"id": "exp-forged-1", "family_id": "fam-1", "user_id": "father",
                          "wallet_id": "wallet-cash", "category": "بيت", "amount": 5000,
                          "date": "2026-11-25"},
                 "updatedAt": t(8)},
            ],
        })
        check("مصروف باسم الأب مرفوض من الأم",
              [x.get("code") for x in b.get("rejected", [])], ["forbidden"])

        # تقليم السجل: آخر CHANGE_LOG_KEEP صف بس
        for i in range(210):
            j("POST", f"{F}/sync/push", token=father, body={
                "deviceId": "device-log",
                "changes": [{"table": "change_log", "id": f"chg-bulk-{i:03d}",
                             "data": {"id": f"chg-bulk-{i:03d}", "family_id": "fam-1",
                                      "at": f"2026-11-25T12:{i // 60:02d}:{i % 60:02d}Z",
                                      "member_id": "father", "member_name": "أبو كريم",
                                      "role": "father", "area": "settings", "text": f"تغيير {i}"},
                             "updatedAt": t(6)}],
            })
        rows = conn.execute("SELECT COUNT(*) FROM change_log").fetchone()[0]
        check("السجل بيتقلّم على السيرفر (٢٠٠ لكل عيلة)", rows <= 200, True)
        conn.execute("DELETE FROM expenses WHERE id='exp-log-mother'")
        conn.execute("DELETE FROM change_log")
        conn.commit()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("")
    print(f"TEST STEP 5: {PASS} passed, {FAIL} failed")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()

