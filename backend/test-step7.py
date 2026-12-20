#!/usr/bin/env python3
# ============================================================
# P3-1 خطوة 7 — اختبار التصليد: مسح العقود + مصفوفة الصلاحيات + الترحيل
# (HTTP حقيقي على خادم محلي)
# يبني قاعدة اختبار مؤقتة من schema.sql + seed.sql، ويشغّل server.py
# على منفذ حر، ثم يجري الطلبات ويتحقق من الردود ومن القاعدة مباشرة.
# الأقسام: (أ) مسح العقود — كل مسار (صحيح + خاطئ + بلا صلاحية +
# غير موجود) حيث ينطبق؛ (ب) مصفوفة الصلاحيات الكاملة؛ (ج) الترحيل
# (إعادة تشغيل كاملة + فحص إصلاح unknown() لكل مجموعة).
# الترتيب مقصود: فحوص الأرقام أولاً على البذرة النظيفة، ثم فحوص
# القراءة، ثم مصفوفة 401/404، ثم الطلبات الخاطئة (بلا كتابة)، ثم
# الكتابات الصحيحة (تغيّر الحالة)، ثم الصلاحيات، ثم الترحيل
# (قواعد مؤقتة مستقلة).
# التشغيل: python3 test-step7.py — يخرج 1 عند أي فشل.
# ============================================================
import importlib.util
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from datetime import datetime, timezone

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
    tmp = tempfile.mkdtemp(prefix="idea07-step7-")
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

        # ---------- (أ1) الأرقام على البذرة النظيفة (قبل أي كتابة) ----------
        s, b = j("GET", "/")
        check("health step 7", b.get("step"), "P3-1 step 7")
        s, b = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("dashboard: salary", b["salary"], 25000)
        check("dashboard: reserved", b["reserved"], 14350)
        check("dashboard: remaining", b["remaining"], 10650)
        check("dashboard: weekly", b["weeklyAvailable"], 2400)
        check("dashboard: walletsTotal", b["walletsTotal"], 10650)
        check("dashboard: goldTotal", b["goldTotal"], 40000)
        s, b = j("GET", f"{F}/reports/monthly?month=2026-11&asOf={ASOF}", token=father)
        check("report: total", b["total"], 15345)
        check("report: top3[0]", b["top3"][0]["amount"], 3500)
        check("report: lastMonth", b["lastMonth"]["total"], 13900)
        check("report: diff", b["diff"], 1445)
        s, b = j("GET", f"{F}/reports/monthly?month=2026-11&asOf={ASOF}", token=mother)
        check("report الأم: total", b["total"], 13845)
        s, b = j("GET", f"{F}/gold", token=father)
        check("gold: total", b["total"], 40000)
        check("gold: سعر 21", b["prices"]["21"], 4000)
        check("gold: سعر 18", b["prices"]["18"], 3428)
        check("gold: سعر 24", b["prices"]["24"], 4571)
        s, b = j("GET", f"{F}/zakat?asOf={ASOF}", token=father)
        check("zakat: net", b["net"], 19650)
        check("zakat: nisab", b["nisab"], 340000)
        check("zakat: بلا استحقاق", b["due"], False)
        s, b = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=father)
        check("debt-plan: totalRemaining", b["totals"]["totalRemaining"], 20350)
        check("debt-plan: totalMonthly", b["totals"]["totalMonthly"], 6350)
        check("debt-plan: method", b["method"], "snowball")

        # ---------- (أ2) القراءة الصحيحة — كل مسار GET (بذرة نظيفة) ----------
        s, b = j("GET", f"{F}", token=father)
        check("family GET: 200", s, 200)
        check("family GET: الاسم", b["family"]["name"], "عيلة أبو كريم")
        check("family GET: salary", b["settings"]["salary"], 25000)
        check("family GET: reserved", b["settings"]["reserved"], 14350)
        check("family GET: reminderDays", b["settings"]["reminderDays"], [7, 3, 1])
        check("family GET: kidsEnvelopeWeekly", b["settings"]["kidsEnvelopeWeekly"], 300)
        check("family GET: بلا pinHash", "pinHash" not in b["settings"], True)
        s, b = j("GET", f"{F}", token=mother)
        check("family GET للأم: salary", b["settings"]["salary"], 25000)
        s, b = j("GET", f"{F}", token=kids)
        check("family GET للأولاد: الاسم فقط", b["family"], {"id": "fam-1", "name": "عيلة أبو كريم"})
        check("family GET للأولاد: الظرف فقط",
              b["settings"], {"kidsEnvelopeWeekly": 300})
        s, b = j("GET", f"{F}/members", token=father)
        check("members: 3", len(b["members"]), 3)
        s, b = j("GET", f"{F}/obligations?asOf={ASOF}", token=father)
        check("obligations الأب: 14", len(b["obligations"]), 14)
        s, b = j("GET", f"{F}/obligations?asOf={ASOF}", token=mother)
        check("obligations الأم: 13 بلا الخاص", len(b["obligations"]), 13)
        check("obligations الأم: بلا debt1",
              all(o["id"] != "debt1" for o in b["obligations"]), True)
        s, b = j("GET", f"{F}/obligations?asOf={ASOF}", token=kids)
        check("obligations الأولاد: فارغة", b["obligations"], [])
        s, b = j("GET", f"{F}/obligations/fridge?asOf={ASOF}", token=father)
        check("obligation واحدة: fridge", b["obligation"]["title"], "قسط التلاجة")
        check("obligation واحدة: progress", b["obligation"]["progress"], 66)
        s, b = j("GET", f"{F}/obligations/debt1?asOf={ASOF}", token=mother)
        check("obligation الخاص للأم 404", s, 404)
        s, b = j("GET", f"{F}/obligations/fridge?asOf={ASOF}", token=kids)
        check("obligation للأولاد 404", s, 404)
        s, b = j("GET", f"{F}/obligations/fridge/renewals", token=father)
        check("renewals البذرة: فارغة", b["renewals"], [])
        s, b = j("GET", f"{F}/expenses", token=father)
        check("expenses البذرة: فارغة", b["expenses"], [])
        s, b = j("GET", f"{F}/wallets", token=father)
        check("wallets: 3", len(b["wallets"]), 3)
        check("wallets: total", b["total"], 10650)
        s, b = j("GET", f"{F}/wallets", token=kids)
        check("wallets الأولاد: فارغة", b["wallets"], [])
        check("wallets الأولاد: total صفر", b["total"], 0)
        s, b = j("GET", f"{F}/wallets/transfers", token=father)
        check("transfers البذرة: فارغة", b["transfers"], [])
        s, b = j("GET", f"{F}/reports/export.xlsx?asOf={ASOF}", token=father)
        check("xlsx: 200", s, 200)
        s, b = j("GET", f"{F}/reports/export.pdf?asOf={ASOF}", token=father)
        check("pdf: 200", s, 200)
        s, b = j("GET", f"{F}/budgets", token=father)
        check("budgets: 6", len(b["budgets"]), 6)
        s, b = j("GET", f"{F}/goals", token=father)
        check("goals: 1", len(b["goals"]), 1)
        check("goals: الاسم", b["goals"][0]["name"], "عمرة")
        s, b = j("GET", f"{F}/receivables", token=father)
        check("receivables البذرة: فارغة", b["open"], [])
        check("receivables البذرة: outstanding صفر", b["outstanding"], 0)
        s, b = j("GET", f"{F}/gameya?asOf={ASOF}", token=father)
        check("gameya: الأعضاء 5", len(b["round"]["members"]), 5)
        s, b = j("GET", f"{F}/seasonal", token=father)
        check("seasonal البذرة: فارغة", b["plans"], [])
        s, b = j("GET", f"{F}/allowance-requests", token=father)
        check("requests البذرة: فارغة", b["requests"], [])
        s, b = j("GET", f"{F}/notifications?asOf={ASOF}", token=father)
        check("notifications البذرة: فارغة", b["notifications"], [])
        check("notifications: بلا ملخص متأخرات", b["overdueSummary"], None)
        s, b = j("GET", f"{F}/freed-money", token=father)
        check("freed البذرة: فارغة", b["freed"], [])
        s, b = j("GET", f"{F}/sync/conflicts", token=father)
        check("conflicts البذرة: فارغة", b["conflicts"], [])
        check("conflicts: count صفر", b["count"], 0)
        s, b = j("GET", f"{F}/sms-log", token=father)
        check("sms-log البذرة: فارغة", b["messages"], [])
        # الأولاد: 403 على التقرير والتصدير والذهب والجمعية والزكاة وخطة الديون
        for path in ("reports/monthly?month=2026-11&asOf=" + ASOF,
                     "reports/export.xlsx?asOf=" + ASOF, "reports/export.pdf?asOf=" + ASOF,
                     "gold", "gameya?asOf=" + ASOF, "zakat?asOf=" + ASOF,
                     "debt-plan?asOf=" + ASOF):
            s, b = j("GET", f"{F}/{path}", token=kids)
            check(f"الأولاد 403 على {path.split('?')[0]}", s, 403)
        # الأولاد: قوائم فارغة (لا 403) — الميزانيات/الأهداف/المستحقات/الموسمية/المحرر
        for path, key in (("budgets", "budgets"), ("goals", "goals"),
                          ("receivables", "open"), ("seasonal", "plans"),
                          ("freed-money", "freed")):
            s, b = j("GET", f"{F}/{path}", token=kids)
            check(f"الأولاد: {path} فارغة", b[key], [])

        # ---------- (أ3) مصفوفة 401/404 — كل مسار (بلا توكن / عائلة مجهولة) ----------
        ROUTES = [
            ("POST", "/auth/login"), ("POST", "/auth/logout"), ("GET", "/auth/me"),
            ("GET", F), ("PATCH", f"{F}/settings"),
            ("GET", f"{F}/members"), ("POST", f"{F}/members"),
            ("PATCH", f"{F}/members/mother"), ("DELETE", f"{F}/members/mother"),
            ("GET", f"{F}/obligations"), ("POST", f"{F}/obligations"),
            ("GET", f"{F}/obligations/fridge"), ("PATCH", f"{F}/obligations/fridge"),
            ("DELETE", f"{F}/obligations/fridge"),
            ("POST", f"{F}/obligations/fridge/mark-paid"),
            ("POST", f"{F}/obligations/fridge/renew"),
            ("POST", f"{F}/obligations/fridge/skip"),
            ("GET", f"{F}/obligations/fridge/renewals"),
            ("GET", f"{F}/expenses"), ("POST", f"{F}/expenses"),
            ("POST", f"{F}/expenses/voice"), ("POST", f"{F}/expenses/receipt"),
            ("POST", f"{F}/expenses/sms"),
            ("GET", f"{F}/wallets"), ("POST", f"{F}/wallets"),
            ("GET", f"{F}/wallets/transfers"), ("POST", f"{F}/wallets/transfer"),
            ("PATCH", f"{F}/wallets/wallet-cash"), ("DELETE", f"{F}/wallets/wallet-cash"),
            ("GET", f"{F}/dashboard"), ("GET", f"{F}/reports/monthly"),
            ("GET", f"{F}/reports/export.xlsx"), ("GET", f"{F}/reports/export.pdf"),
            ("GET", f"{F}/budgets"), ("POST", f"{F}/budgets"),
            ("GET", f"{F}/goals"), ("POST", f"{F}/goals"),
            ("PATCH", f"{F}/goals/goal-umrah"),
            ("POST", f"{F}/goals/goal-umrah/contribute"),
            ("GET", f"{F}/gold"), ("POST", f"{F}/gold/items"),
            ("POST", f"{F}/gold/transactions"), ("PATCH", f"{F}/gold/prices"),
            ("GET", f"{F}/receivables"), ("POST", f"{F}/receivables"),
            ("POST", f"{F}/receivables/x/mark-received"),
            ("POST", f"{F}/receivables/x/write-off"),
            ("GET", f"{F}/gameya"),
            ("POST", f"{F}/gameya/gamaya-round-1/mark-payout"),
            ("POST", f"{F}/gameya/gamaya-round-1/swap-turns"),
            ("GET", f"{F}/seasonal"), ("POST", f"{F}/seasonal"),
            ("PATCH", f"{F}/seasonal/x"), ("POST", f"{F}/seasonal/x/complete"),
            ("GET", f"{F}/allowance-requests"), ("POST", f"{F}/allowance-requests"),
            ("POST", f"{F}/allowance-requests/x/decide"),
            ("POST", f"{F}/allowance-requests/x/cancel"),
            ("GET", f"{F}/notifications"), ("POST", f"{F}/notifications/send"),
            ("GET", f"{F}/zakat"), ("PATCH", f"{F}/zakat"),
            ("POST", f"{F}/zakat/payments"),
            ("DELETE", f"{F}/zakat/payments/x"),
            ("POST", f"{F}/zakat/gold/gold-1/toggle"),
            ("GET", f"{F}/debt-plan"), ("PATCH", f"{F}/debt-plan"),
            ("POST", f"{F}/debt-plan/debt1/toggle"),
            ("PATCH", f"{F}/debt-plan/debt1/monthly-payment"),
            ("PATCH", f"{F}/debt-plan/debt1/interest-rate"),
            ("POST", f"{F}/debt-plan/debt1/allocate-freed"),
            ("POST", f"{F}/debt-plan/debt1/unallocate-freed"),
            ("GET", f"{F}/freed-money"),
            ("POST", f"{F}/freed-money/x/allocate"),
            ("POST", f"{F}/freed-money/x/unallocate"),
            ("POST", f"{F}/sync/push"), ("POST", f"{F}/sync/pull"),
            ("GET", f"{F}/sync/conflicts"),
            ("GET", f"{F}/sms-log"), ("POST", f"{F}/sms-log"),
            ("DELETE", f"{F}/sms-log/x"),
        ]
        # المسح: 82 نهاية في العقد − استثناءا النسخ (P2-5) + نهاية إضافية
        # للخادم (قراءة التزام واحد) = 81 مساراً. (الصحة GET / خارج الجدول
        # لأنها ليست مسار عائلة؛ وهي مفحوصة في (أ1).)
        check("المسح: عدد المسارات", len(ROUTES), 81)
        for method, path in ROUTES:
            if path.startswith("/auth/"):
                continue
            s, b = j(method, path)
            check(f"401 {method} {path}", s, 401)
            s, b = j(method, path.replace("/families/fam-1", "/families/nope"), token=father)
            check(f"404 عائلة {method} {path}", s, 404)
        # المصادقة: دخول بعضو مجهول 404؛ وخروج/أنا بتوكن باطل 401
        s, b = j("POST", "/auth/login", body={"memberId": "nope"})
        check("login عضو مجهول 404", s, 404)
        s, b = j("POST", "/auth/logout", token="bad-token")
        check("logout توكن باطل 401", s, 401)
        s, b = j("GET", "/auth/me", token="bad-token")
        check("me توكن باطل 401", s, 401)
        s, b = j("POST", "/auth/login", body={})
        check("login بلا PIN في البذرة 200", s, 200)
        # الاستثناءان الموثقان: النسخ الاحتياطي نطاق P2-5 الخطوة 7 — لا P3-1
        for p in ("backup/export", "backup/restore"):
            s, b = j("POST", f"{F}/{p}", token=father, body={})
            check(f"النسخ {p} استثناء موثق 404", s, 404)
            check(f"النسخ {p}: الكود not_found", b["error"]["code"], "not_found")
        # معرّف مجهول داخل عائلة صحيحة → 404 (عيّنة)
        for method, path in (("GET", f"{F}/obligations/nope"),
                             ("PATCH", f"{F}/obligations/nope"),
                             ("DELETE", f"{F}/obligations/nope"),
                             ("POST", f"{F}/obligations/nope/mark-paid"),
                             ("PATCH", f"{F}/members/nope"),
                             ("DELETE", f"{F}/members/nope"),
                             ("PATCH", f"{F}/wallets/nope"),
                             ("DELETE", f"{F}/wallets/nope"),
                             ("PATCH", f"{F}/goals/nope"),
                             ("POST", f"{F}/receivables/nope/mark-received"),
                             ("POST", f"{F}/gameya/nope/mark-payout"),
                             ("PATCH", f"{F}/seasonal/nope"),
                             ("POST", f"{F}/allowance-requests/nope/decide"),
                             ("DELETE", f"{F}/zakat/payments/nope"),
                             ("POST", f"{F}/freed-money/nope/allocate"),
                             ("DELETE", f"{F}/sms-log/nope")):
            # حذف دفعة زكاة يفحص التأكيد قبل الصف — والتأكيد عبر ?confirm=true
            # (الخادم لا يقرأ جسماً في DELETE).
            p = path + "?confirm=true" if path.endswith("/zakat/payments/nope") else path
            s, b = j(method, p, token=father, body={})
            check(f"404 معرّف {method} {path.split('/')[-1]}", s, 404)
        # طريقة خاطئة على مسار معروف → 404
        for method, path in (("DELETE", f"{F}/dashboard"),
                             ("POST", f"{F}/dashboard"),
                             ("GET", f"{F}/sync/push"),
                             ("DELETE", f"{F}/members"),
                             ("GET", f"{F}/settings")):
            s, b = j(method, path, token=father)
            check(f"طريقة خاطئة 404 {method} {path.split('/')[-1]}", s, 404)
        # جسم ليس JSON → 400 invalid_json
        s, b = j("POST", f"{F}/expenses", token=father, raw="{not json")
        check("جسم ليس JSON 400", s, 400)
        check("جسم ليس JSON: الكود", b["error"]["code"], "invalid_json")

        # ---------- (أ4) الطلبات الخاطئة (400) — بلا كتابة ----------
        # asOf بصيغة خاطئة → 400 على كل نهاية تستخدمه
        for path in ("dashboard", "reports/monthly?month=2026-11", "reports/export.xlsx",
                     "reports/export.pdf", "budgets", "receivables", "gameya",
                     "seasonal", "allowance-requests", "notifications", "zakat", "debt-plan"):
            s, b = j("GET", f"{F}/{path}?asOf=bad-date", token=father)
            check(f"asOf خاطئ 400 على {path.split('?')[0]}", s, 400)
        # حقول خاطئة/ناقصة
        cases_400 = [
            ("POST", f"{F}/members", {"role": "nope"}, "عضو بدور خاطئ"),
            ("POST", f"{F}/members", {"role": "nope"}, "عضو بدور خاطئ"),
            ("POST", f"{F}/members", {"name": "x", "role": "mother", "permission": "nope"}, "عضو بصلاحية خاطئة"),
            ("POST", f"{F}/obligations", {"type": "nope", "title": "x", "amount": 1}, "التزام بنوع خاطئ"),
            ("POST", f"{F}/obligations", {"type": "bill", "amount": 1}, "التزام بلا عنوان"),
            ("POST", f"{F}/obligations", {"type": "bill", "title": "x", "amount": -5}, "التزام بمبلغ سالب"),
            ("POST", f"{F}/obligations", {"type": "bill", "title": "x", "amount": 1, "progress": 150}, "التزام بتقدم >100"),
            ("POST", f"{F}/obligations", {"type": "bill", "title": "x", "amount": 1, "dueDate": "ليس تاريخاً"}, "التزام بتاريخ خاطئ"),
            ("POST", f"{F}/expenses", {"amount": 0, "category": "بيت"}, "مصروف بمبلغ صفر"),
            ("POST", f"{F}/expenses", {"amount": 10, "category": "لا تصنيف"}, "مصروف بتصنيف خاطئ"),
            ("POST", f"{F}/expenses/voice", {}, "صوت بلا نص"),
            ("POST", f"{F}/expenses/receipt", {}, "إيصال بلا نص"),
            ("POST", f"{F}/expenses/sms", {}, "رسالة بلا نص"),
            ("POST", f"{F}/wallets", {}, "محفظة بلا اسم"),
            ("PATCH", f"{F}/wallets/wallet-cash", {"balance": 5}, "محفظة بحقل غير الاسم"),
            ("POST", f"{F}/wallets/transfer", {"fromId": "wallet-cash", "toId": "wallet-cash", "amount": 10}, "تحويل لنفس المحفظة"),
            ("POST", f"{F}/wallets/transfer", {"fromId": "wallet-cash", "toId": "wallet-bank", "amount": 0}, "تحويل بمبلغ صفر"),
            ("POST", f"{F}/budgets", {"category": "لا تصنيف", "limit": 100}, "ميزانية بتصنيف خاطئ"),
            ("POST", f"{F}/goals", {"target": 100}, "هدف بلا اسم"),
            ("POST", f"{F}/goals/goal-umrah/contribute", {"amount": -10}, "مساهمة سالبة"),
            ("POST", f"{F}/gold/items", {"name": "x", "karat": 99, "grams": 1}, "ذهب بعيار خاطئ"),
            ("POST", f"{F}/gold/transactions", {"type": "nope", "name": "x", "karat": 21, "grams": 1}, "معاملة ذهب بنوع خاطئ"),
            ("PATCH", f"{F}/gold/prices", {"karat": 21, "price": -1}, "سعر ذهب سالب"),
            ("POST", f"{F}/receivables", {"debtor": "x", "amount": -1}, "مستحق سالب"),
            ("POST", f"{F}/receivables", {"amount": 1}, "مستحق بلا مدين"),
            ("POST", f"{F}/seasonal", {"name": "x"}, "موسمية بلا هدف"),
            ("POST", f"{F}/zakat/payments", {"amount": -5, "date": "2026-11-20"}, "دفعة زكاة سالبة"),
            ("POST", f"{F}/zakat/gold/gold-1/toggle", {}, "تبديل ذهب الزكاة — صحيح (يُختبر لاحقاً)"),
            ("PATCH", f"{F}/debt-plan", {"method": "nope"}, "خطة ديون بطريقة خاطئة"),
            ("PATCH", f"{F}/debt-plan/debt1/monthly-payment", {"amount": -1}, "دفعة دين سالبة"),
            ("PATCH", f"{F}/debt-plan/debt1/interest-rate", {"rate": -1}, "فائدة سالبة"),
            ("POST", f"{F}/sync/push", {"deviceId": "d1", "changes": {}}, "دفع changes ليست قائمة"),
            ("POST", f"{F}/sync/push", {"changes": []}, "دفع بلا deviceId"),
            ("PATCH", f"{F}/settings", {"pinHash": "x"}, "إعدادات بحقل PIN مرفوض"),
            ("PATCH", f"{F}/settings", {"salary": -1}, "إعدادات براتب سالب"),
            ("PATCH", f"{F}/settings", {"reminderDays": "7"}, "إعدادات بأيام تذكير ليست قائمة"),
            ("PATCH", f"{F}/settings", {}, "إعدادات بلا حقول"),
            ("PATCH", f"{F}/settings", {"nope": 1}, "إعدادات بحقل مجهول"),
            ("POST", f"{F}/sms-log", {"amount": 5}, "رسالة بلا نص"),
            ("POST", f"{F}/sms-log", {"text": "x"}, "رسالة بلا مبلغ"),
            ("POST", f"{F}/sms-log", {"text": "x", "amount": 5, "category": "لا تصنيف"}, "رسالة بتصنيف خاطئ"),
        ]
        for method, path, body, name in cases_400:
            if name.startswith("تبديل ذهب الزكاة"):
                continue  # حالة صحيحة — تُختبر في (أ5)
            s, b = j(method, path, token=father, body=body)
            check(f"400 — {name}", s, 400)
        # حالات 404 داخل جسم صحيح (المحفظة/المصروف غير موجودين — نمط خطوة 3)
        s, b = j("POST", f"{F}/expenses", token=father,
                 body={"amount": 10, "category": "بيت", "walletId": "nope"})
        check("مصروف على محفظة مجهولة 404", s, 404)
        s, b = j("PATCH", f"{F}/settings", token=father, body={"lastWalletId": "nope"})
        check("إعدادات بمحفظة مجهولة 404", s, 404)
        s, b = j("POST", f"{F}/sms-log", token=father,
                 body={"text": "x", "amount": 5, "expenseId": "nope"})
        check("رسالة بمصروف مجهول 404", s, 404)
        # الدور الافتراضي عند إنشاء عضو: بلا دور → kids (سلوك موثق في خطوة 2)
        s, b = j("POST", f"{F}/members", token=father, body={"name": "عضو بلا دور"})
        check("عضو بلا دور: 201", s, 201)
        check("عضو بلا دور: الدور kids", b["member"]["role"], "kids")
        s, b = j("DELETE", f"{F}/members/{b['member']['id']}", token=father)
        check("عضو بلا دور: حذف التنظيف 200", s, 200)
        # طلب الأولاد بمبلغ صفر → 400 (بتوكن الأولاد — فالأب يأخذ 403 أصلاً)
        s, b = j("POST", f"{F}/allowance-requests", token=kids,
                 body={"amount": 0, "reason": "x"})
        check("طلب الأولاد بمبلغ صفر 400", s, 400)
        # PATCH الأم بصلاحية all: مسموح في الكود (التقييد على الأب فقط) — تحقق سلوكي صريح
        s, b = j("PATCH", f"{F}/members/mother", token=father, body={"permission": "shared"})
        check("PATCH الأم بصلاحية shared 200", s, 200)
        s, b = j("PATCH", f"{F}/members/father", token=father, body={"permission": "shared"})
        check("تغيير صلاحية الأب 400", s, 400)
        s, b = j("DELETE", f"{F}/members/father", token=father)
        check("حذف الأب 400", s, 400)
        s, b = j("POST", f"{F}/obligations/water/mark-paid", token=father, body={})
        check("mark-paid على فاتورة 200", s, 200)
        s, b = j("POST", f"{F}/obligations/water/mark-paid", token=father, body={})
        check("mark-paid مرتين 409", s, 409)
        s, b = j("POST", f"{F}/obligations/fridge/renew", token=father, body={})
        check("renew على قسط (غير متجدد) 400", s, 400)
        s, b = j("POST", f"{F}/obligations/elec/renew", token=father, body={})
        check("renew بلا دورة فائتة 200", s, 200)
        check("renew بلا دورة: renewed صفر", b["renewed"], 0)
        s, b = j("POST", f"{F}/obligations/fridge/skip", token=father, body={})
        check("skip على التلاجة (غير متجددة) 400", s, 400)
        s, b = j("POST", f"{F}/receivables/x/write-off", token=father, body={})
        check("write-off بلا confirm 400", s, 400)
        s, b = j("POST", f"{F}/gameya/gamaya-round-1/swap-turns", token=father, body={"memberA": "عم محمد", "memberB": "خال أحمد"})
        check("swap-turns بلا confirm 400", s, 400)
        s, b = j("DELETE", f"{F}/zakat/payments/x", token=father)
        check("حذف دفعة زكاة بلا confirm 400", s, 400)

        # ---------- (أ5) الكتابات الصحيحة — كل مسار كتابة (تغيّر الحالة) ----------
        # الأعضاء
        s, b = j("POST", f"{F}/members", token=father, body={"name": "عضو اختبار", "role": "mother"})
        check("members create 201", s, 201)
        member_id = b["member"]["id"]
        s, b = j("PATCH", f"{F}/members/{member_id}", token=father, body={"name": "عضو اختبار 2"})
        check("members patch 200", s, 200)
        check("members patch: الاسم", b["member"]["name"], "عضو اختبار 2")
        # الالتزامات
        s, b = j("POST", f"{F}/obligations", token=father,
                 body={"type": "bill", "title": "فاتورة اختبار", "amount": 100, "dueDate": "2026-12-10"})
        check("obligations create 201", s, 201)
        ob_id = b["obligation"]["id"]
        s, b = j("PATCH", f"{F}/obligations/{ob_id}", token=father, body={"title": "فاتورة اختبار 2"})
        check("obligations patch 200", s, 200)
        s, b = j("POST", f"{F}/obligations/{ob_id}/mark-paid", token=father, body={})
        check("mark-paid على فاتورة 200", s, 200)
        check("mark-paid: الحالة paid", b["obligation"]["status"], "paid")
        s, b = j("POST", f"{F}/obligations", token=father,
                 body={"type": "bill", "title": "فاتورة للتجديد", "amount": 50,
                       "dueDate": "2026-11-05", "cycleMonth": "2026-10"})
        check("obligations create للتجديد 201", s, 201)
        renew_id = b["obligation"]["id"]
        s, b = j("POST", f"{F}/obligations/{renew_id}/renew", token=father, body={"asOf": ASOF})
        check("renew 200", s, 200)
        check("renew: دورة واحدة", b["renewed"], 1)
        s, b = j("GET", f"{F}/obligations/{renew_id}/renewals", token=father)
        check("renewals بعد التجديد: 1", len(b["renewals"]), 1)
        s, b = j("POST", f"{F}/obligations", token=father,
                 body={"type": "bill", "title": "فاتورة للتخطي", "amount": 60,
                       "dueDate": "2026-11-20", "cycleMonth": "2026-11"})
        check("obligations create للتخطي 201", s, 201)
        skip_id = b["obligation"]["id"]
        s, b = j("POST", f"{F}/obligations/{skip_id}/skip", token=father, body={})
        check("skip 200", s, 200)
        check("skip: الحالة skipped", b["obligation"]["status"], "skipped")
        s, b = j("DELETE", f"{F}/obligations/{ob_id}", token=father)
        check("obligations delete 200", s, 200)
        # قسط مكتمل → بند محرر (لاختبارات الفلوس المحررة وخطة الديون)
        s, b = j("POST", f"{F}/obligations", token=father,
                 body={"type": "installment", "title": "قسط اختبار", "amount": 200,
                       "paidCount": 0, "totalCount": 1, "dueDate": "2026-12-01"})
        check("obligations create قسط 201", s, 201)
        inst_id = b["obligation"]["id"]
        s, b = j("POST", f"{F}/obligations/{inst_id}/mark-paid", token=father, body={})
        check("mark-paid يكمل القسط 200", s, 200)
        s, b = j("GET", f"{F}/freed-money", token=father)
        freed_rows = [f for f in b["freed"] if f["obligationId"] == inst_id]
        check("بند محرر بعد إكمال القسط", len(freed_rows), 1)
        freed_id = freed_rows[0]["id"]
        check("البند المحرر: المبلغ", freed_rows[0]["amount"], 200)
        # المصروفات + التحليل
        s, b = j("POST", f"{F}/expenses", token=father,
                 body={"amount": 50, "category": "بيت", "walletId": "wallet-cash", "date": ASOF})
        check("expenses create 201", s, 201)
        exp_id = b["expense"]["id"]
        check("expense: المالك الأب", b["expense"]["userId"], "father")
        s, b = j("POST", f"{F}/expenses/voice", token=father, body={"text": "دفعت 120 جنيه أكل من كارفور"})
        check("voice 200", s, 200)
        check("voice: المبلغ", b["amount"], 120)
        check("voice: التصنيف", b["category"], "أكل وشرب")
        s, b = j("POST", f"{F}/expenses/receipt", token=father, body={"text": "الإجمالي 250 جنيه"})
        check("receipt 200", s, 200)
        check("receipt: المبلغ", b["amount"], 250)
        s, b = j("POST", f"{F}/expenses/sms", token=father, body={"text": "تم خصم 120 جنيه من حسابك لدى كارفور"})
        check("sms 200", s, 200)
        check("sms: المبلغ", b["amount"], 120)
        check("sms: التاجر", b["merchant"], "كارفور")
        # المحافظ
        s, b = j("POST", f"{F}/wallets", token=father, body={"name": "محفظة اختبار"})
        check("wallets create 201", s, 201)
        wallet_id = b["wallet"]["id"]
        s, b = j("PATCH", f"{F}/wallets/{wallet_id}", token=father, body={"name": "محفظة اختبار 2"})
        check("wallets patch 200", s, 200)
        s, b = j("POST", f"{F}/wallets/transfer", token=father,
                 body={"fromId": "wallet-cash", "toId": "wallet-bank", "amount": 100, "date": ASOF})
        check("transfer 201", s, 201)
        s, b = j("GET", f"{F}/wallets", token=father)
        check("wallet-cash بعد التحويل",
              next(w for w in b["wallets"] if w["id"] == "wallet-cash")["balance"], 1850)
        s, b = j("GET", f"{F}/wallets/transfers", token=father)
        check("transfers بعد التحويل: 1", len(b["transfers"]), 1)
        s, b = j("DELETE", f"{F}/wallets/{wallet_id}", token=father)
        check("wallets delete 200", s, 200)
        s, b = j("DELETE", f"{F}/wallets/wallet-cash", token=father)
        check("حذف محفظة فيها رصيد 409", s, 409)
        # الميزانيات والأهداف
        s, b = j("POST", f"{F}/budgets", token=father, body={"category": "بيت", "limit": 1500})
        check("budgets set 200", s, 200)
        s, b = j("GET", f"{F}/budgets", token=father)
        check("budget بيت بعد الضبط",
              next(x for x in b["budgets"] if x["category"] == "بيت")["limit"], 1500)
        s, b = j("POST", f"{F}/goals", token=father, body={"name": "هدف اختبار", "target": 5000})
        check("goals create 201", s, 201)
        goal_id = b["goal"]["id"]
        s, b = j("PATCH", f"{F}/goals/{goal_id}", token=father, body={"name": "هدف اختبار 2"})
        check("goals patch 200", s, 200)
        s, b = j("POST", f"{F}/goals/{goal_id}/contribute", token=father, body={"amount": 500})
        check("goals contribute 200", s, 200)
        check("contribute: saved", b["goal"]["saved"], 500)
        # الذهب
        s, b = j("POST", f"{F}/gold/items", token=father, body={"name": "قطعة اختبار", "karat": 21, "grams": 5})
        check("gold items 201", s, 201)
        check("gold item: القيمة", b["item"]["value"], 20000)
        s, b = j("POST", f"{F}/gold/transactions", token=father,
                 body={"type": "buy", "name": "قطعة اختبار", "karat": 21, "grams": 2,
                       "price": 4000, "date": "2026-11-20"})
        check("gold transactions 201", s, 201)
        s, b = j("PATCH", f"{F}/gold/prices", token=father, body={"karat": 21, "price": 4100})
        check("gold prices 200", s, 200)
        s, b = j("GET", f"{F}/gold", token=father)
        check("gold بعد تغيير السعر: 21", b["prices"]["21"], 4100)
        s, b = j("PATCH", f"{F}/gold/prices", token=father, body={"karat": 21, "price": 4000})
        check("gold prices عودة 4000", s, 200)
        # المستحقات
        s, b = j("POST", f"{F}/receivables", token=father,
                 body={"debtor": "مدين اختبار", "amount": 500, "due": "2026-12-15"})
        check("receivables create 201", s, 201)
        recv_id = b["receivable"]["id"]
        s, b = j("POST", f"{F}/receivables/{recv_id}/mark-received", token=father,
                 body={"amount": 200, "date": ASOF})
        check("mark-received 200", s, 200)
        check("mark-received: المتبقي", b["receivable"]["remaining"], 300)
        s, b = j("POST", f"{F}/receivables/{recv_id}/write-off", token=father, body={"confirm": True})
        check("write-off 200", s, 200)
        check("write-off: الحالة", b["receivable"]["status"], "written-off")
        # الجمعية
        s, b = j("POST", f"{F}/gameya/gamaya-round-1/mark-payout", token=father,
                 body={"member": "أبو كريم", "received": 10000, "date": "2026-11-15"})
        check("mark-payout 201", s, 201)
        s, b = j("POST", f"{F}/gameya/gamaya-round-1/swap-turns", token=father,
                 body={"memberA": "عم محمد", "memberB": "خال أحمد", "confirm": True})
        check("swap-turns 200", s, 200)
        s, b = j("GET", f"{F}/gameya?asOf={ASOF}", token=father)
        turns = {m["name"]: m["turn"] for m in b["round"]["members"]}
        check("swap: عم محمد صار 3", turns["عم محمد"], 3)
        check("swap: خال أحمد صار 2", turns["خال أحمد"], 2)
        # الموسمية
        s, b = j("POST", f"{F}/seasonal", token=father,
                 body={"name": "خطة اختبار", "target": 6000, "due": "2026-09-01"})
        check("seasonal create 201", s, 201)
        sea_id = b["plan"]["id"]
        s, b = j("PATCH", f"{F}/seasonal/{sea_id}", token=father, body={"target": 7000})
        check("seasonal patch 200", s, 200)
        s, b = j("POST", f"{F}/seasonal/{sea_id}/complete", token=father,
                 body={"amount": 1000, "date": ASOF})
        check("seasonal complete 200", s, 200)
        # الطلبات
        s, b = j("POST", f"{F}/allowance-requests", token=kids, body={"amount": 50, "reason": "اختبار"})
        check("requests create (الأولاد) 201", s, 201)
        req_id = b["request"]["id"]
        s, b = j("POST", f"{F}/allowance-requests/{req_id}/decide", token=father,
                 body={"decision": "approved", "reason": "موافق"})
        check("requests decide 200", s, 200)
        check("decide: approved", b["request"]["status"], "approved")
        s, b = j("POST", f"{F}/allowance-requests", token=kids, body={"amount": 30, "reason": "للإلغاء"})
        check("requests create ثانٍ 201", s, 201)
        req2_id = b["request"]["id"]
        s, b = j("POST", f"{F}/allowance-requests/{req2_id}/cancel", token=kids, body={})
        check("requests cancel 200", s, 200)
        check("cancel: cancelled", b["request"]["status"], "cancelled")
        s, b = j("POST", f"{F}/allowance-requests/{req2_id}/cancel", token=kids, body={})
        check("cancel مرتين 409", s, 409)
        # الإشعارات
        s, b = j("POST", f"{F}/notifications/send", token=father,
                 body={"kind": "reminder", "obligationId": "fridge"})
        check("notifications send 200", s, 200)
        check("send: بلا إرسال تلقائي", b["sent"], False)
        check("send: بلا رقم واتساب في البذرة", b["whatsapp"], None)
        check("send: الملاحظة تطلب الرقم", "أضف رقم الواتساب" in b["note"], True)
        s, b = j("GET", f"{F}/notifications?asOf={ASOF}", token=father)
        check("notifications الأب: 1", len(b["notifications"]), 1)
        s, b = j("GET", f"{F}/notifications?asOf={ASOF}", token=mother)
        check("notifications الأم: بلا إشعارات الآخرين", len(b["notifications"]), 0)
        s, b = j("GET", f"{F}/notifications?asOf={ASOF}", token=kids)
        check("notifications الأولاد: بلا إشعارات الآخرين", len(b["notifications"]), 0)
        # الزكاة
        s, b = j("PATCH", f"{F}/zakat", token=father, body={"savedMoney": 10000})
        check("zakat patch 200", s, 200)
        check("zakat patch: savedMoney", b["savedMoney"], 10000)
        s, b = j("POST", f"{F}/zakat/payments", token=father, body={"amount": 100, "date": "2026-11-20"})
        check("zakat payments 201", s, 201)
        zpay_id = b["payment"]["id"]
        s, b = j("DELETE", f"{F}/zakat/payments/{zpay_id}", token=father)
        check("حذف دفعة زكاة بلا confirm 400", s, 400)
        s, b = j("DELETE", f"{F}/zakat/payments/{zpay_id}?confirm=true", token=father)
        check("حذف دفعة زكاة 200", s, 200)
        s, b = j("POST", f"{F}/zakat/gold/gold-1/toggle", token=father, body={})
        check("zakat gold toggle 200", s, 200)
        check("toggle: excluded", b["item"]["excludedFromZakat"], True)
        s, b = j("POST", f"{F}/zakat/gold/gold-1/toggle", token=father, body={})
        check("toggle عودة: excluded", b["item"]["excludedFromZakat"], False)
        # خطة الديون
        s, b = j("PATCH", f"{F}/debt-plan", token=father, body={"method": "avalanche"})
        check("debt-plan patch 200", s, 200)
        s, b = j("PATCH", f"{F}/debt-plan", token=father, body={"method": "snowball"})
        check("debt-plan عودة snowball", s, 200)
        s, b = j("POST", f"{F}/debt-plan/fridge/toggle", token=father, body={})
        check("debt-plan toggle 200", s, 200)
        s, b = j("POST", f"{F}/debt-plan/fridge/toggle", token=father, body={})
        check("debt-plan toggle عودة 200", s, 200)
        s, b = j("PATCH", f"{F}/debt-plan/debt1/monthly-payment", token=father, body={"amount": 1500})
        check("monthly-payment 200", s, 200)
        s, b = j("PATCH", f"{F}/debt-plan/debt1/interest-rate", token=father, body={"rate": 5})
        check("interest-rate 200", s, 200)
        s, b = j("POST", f"{F}/debt-plan/debt1/allocate-freed", token=father,
                 body={"freedId": freed_id, "kind": "monthly"})
        check("allocate-freed 200", s, 200)
        s, b = j("POST", f"{F}/debt-plan/debt1/unallocate-freed", token=father, body={"freedId": freed_id})
        check("unallocate-freed 200", s, 200)
        # الفلوس المحررة (على البند نفسه بعد إلغاء تخصيص الدين)
        s, b = j("POST", f"{F}/freed-money/{freed_id}/allocate", token=father,
                 body={"type": "goal", "goalId": "goal-umrah"})
        check("freed allocate 200", s, 200)
        s, b = j("POST", f"{F}/freed-money/{freed_id}/allocate", token=father,
                 body={"type": "goal", "goalId": "goal-umrah"})
        check("freed allocate مرتين 409", s, 409)
        s, b = j("POST", f"{F}/freed-money/{freed_id}/unallocate", token=father, body={})
        check("freed unallocate 200", s, 200)
        s, b = j("POST", f"{F}/freed-money/{freed_id}/allocate", token=father, body={"type": "nope"})
        check("freed allocate بنوع خاطئ 400", s, 400)
        # الإعدادات (خطوة 7)
        s, b = j("PATCH", f"{F}/settings", token=father, body={"greeting": "أهلاً، أبو كريم — اختبار"})
        check("settings patch 200", s, 200)
        check("settings patch: greeting", b["settings"]["greeting"], "أهلاً، أبو كريم — اختبار")
        s, b = j("PATCH", f"{F}/settings", token=father, body={"greeting": "أهلًا، أبو كريم"})
        check("settings patch عودة 200", s, 200)
        # سجل الرسائل (خطوة 7)
        s, b = j("POST", f"{F}/sms-log", token=father,
                 body={"text": "تم خصم 50 جنيه", "amount": 50, "merchant": "كارفور",
                       "bank": "البنك الأهلي المصري", "category": "أكل وشرب", "date": ASOF})
        check("sms-log create 201", s, 201)
        sms_id = b["message"]["id"]
        check("sms-log: id بصيغة sms-", sms_id.startswith("sms-"), True)
        s, b = j("GET", f"{F}/sms-log", token=father)
        check("sms-log بعد الإدخال: 1", len(b["messages"]), 1)
        s, b = j("DELETE", f"{F}/sms-log/{sms_id}", token=father)
        check("sms-log delete 200", s, 200)
        check("sms-log delete: deleted", b["deleted"], True)
        s, b = j("GET", f"{F}/sms-log", token=father)
        check("sms-log بعد الحذف: فارغة", b["messages"], [])
        # المزامنة (دخان — العمق في خطوة 5)
        s, b = j("POST", f"{F}/sync/push", token=father, body={"deviceId": "d7", "changes": []})
        check("sync push فارغ 200", s, 200)
        s, b = j("POST", f"{F}/sync/pull", token=father, body={})
        check("sync pull 200", s, 200)
        check("sync pull: count > 0", b["count"] > 0, True)
        # حذف العضو المُنشأ أخيراً (تنظيف)
        s, b = j("DELETE", f"{F}/members/{member_id}", token=father)
        check("members delete 200", s, 200)

        # ---------- (ب) مصفوفة الصلاحيات الكاملة ----------
        # كل كتابة للأب فقط — الأم والأولاد 403 (ما عدا الاستثناءات الموثقة أدناه).
        WRITE_403 = [
            ("POST", f"{F}/members", {"name": "x", "role": "mother"}),
            ("PATCH", f"{F}/members/mother", {"name": "x"}),
            ("DELETE", f"{F}/members/mother", None),
            ("POST", f"{F}/obligations", {"type": "bill", "title": "x", "amount": 1}),
            ("PATCH", f"{F}/obligations/fridge", {"title": "x"}),
            ("DELETE", f"{F}/obligations/fridge", None),
            ("POST", f"{F}/obligations/fridge/mark-paid", {}),
            ("POST", f"{F}/obligations/elec/renew", {}),
            ("POST", f"{F}/obligations/elec/skip", {}),
            ("POST", f"{F}/wallets", {"name": "x"}),
            ("PATCH", f"{F}/wallets/wallet-cash", {"name": "x"}),
            ("DELETE", f"{F}/wallets/wallet-cash", None),
            ("POST", f"{F}/wallets/transfer", {"fromId": "wallet-cash", "toId": "wallet-bank", "amount": 1}),
            ("POST", f"{F}/budgets", {"category": "بيت", "limit": 1}),
            ("POST", f"{F}/goals", {"name": "x", "target": 1}),
            ("PATCH", f"{F}/goals/goal-umrah", {"name": "x"}),
            ("POST", f"{F}/goals/goal-umrah/contribute", {"amount": 1}),
            ("POST", f"{F}/gold/items", {"name": "x", "karat": 21, "grams": 1}),
            ("POST", f"{F}/gold/transactions", {"type": "buy", "name": "x", "karat": 21, "grams": 1}),
            ("PATCH", f"{F}/gold/prices", {"karat": 21, "price": 1}),
            ("POST", f"{F}/receivables", {"debtor": "x", "amount": 1, "due": "2026-12-15"}),
            ("POST", f"{F}/receivables/{recv_id}/mark-received", {"amount": 1, "date": ASOF}),
            ("POST", f"{F}/receivables/{recv_id}/write-off", {"confirm": True}),
            ("POST", f"{F}/gameya/gamaya-round-1/mark-payout", {"member": "أبو كريم", "received": 1, "date": ASOF}),
            ("POST", f"{F}/gameya/gamaya-round-1/swap-turns", {"memberA": "عم محمد", "memberB": "خال أحمد", "confirm": True}),
            ("POST", f"{F}/seasonal", {"name": "x", "target": 1, "due": "2026-09-01"}),
            ("PATCH", f"{F}/seasonal/{sea_id}", {"target": 1}),
            ("POST", f"{F}/seasonal/{sea_id}/complete", {"amount": 1, "date": ASOF}),
            ("POST", f"{F}/allowance-requests/{req_id}/decide", {"decision": "approved", "reason": "x"}),
            ("PATCH", f"{F}/zakat", {"savedMoney": 1}),
            ("POST", f"{F}/zakat/payments", {"amount": 1, "date": ASOF}),
            ("DELETE", f"{F}/zakat/payments/x", None),
            ("POST", f"{F}/zakat/gold/gold-1/toggle", {}),
            ("PATCH", f"{F}/debt-plan", {"method": "snowball"}),
            ("POST", f"{F}/debt-plan/debt1/toggle", {}),
            ("PATCH", f"{F}/debt-plan/debt1/monthly-payment", {"amount": 1}),
            ("PATCH", f"{F}/debt-plan/debt1/interest-rate", {"rate": 1}),
            ("POST", f"{F}/debt-plan/debt1/allocate-freed", {"freedId": freed_id, "kind": "monthly"}),
            ("POST", f"{F}/debt-plan/debt1/unallocate-freed", {"freedId": freed_id}),
            ("POST", f"{F}/freed-money/{freed_id}/allocate", {"type": "weekly"}),
            ("POST", f"{F}/freed-money/{freed_id}/unallocate", {}),
            ("PATCH", f"{F}/settings", {"greeting": "x"}),
            ("POST", f"{F}/sms-log", {"text": "x", "amount": 1}),
            ("DELETE", f"{F}/sms-log/x", None),
        ]
        for method, path, body in WRITE_403:
            s, b = j(method, path, token=mother, body=body)
            check(f"403 الأم {method} {path.split('/')[-1]}", s, 403)
            s, b = j(method, path, token=kids, body=body)
            check(f"403 الأولاد {method} {path.split('/')[-1]}", s, 403)
        # الاستثناءات الموثقة:
        # - المصروف: أي عضو (المالك هو الحساب النشط).
        s, b = j("POST", f"{F}/expenses", token=mother,
                 body={"amount": 10, "category": "بيت", "walletId": "wallet-cash", "date": ASOF})
        check("مصروف من الأم 201", s, 201)
        s, b = j("POST", f"{F}/expenses", token=kids,
                 body={"amount": 10, "category": "بيت", "walletId": "wallet-cash", "date": ASOF})
        check("مصروف من الأولاد 201", s, 201)
        # - الطلب: الأولاد فقط؛ والأب والأم 403.
        s, b = j("POST", f"{F}/allowance-requests", token=father, body={"amount": 10, "reason": "x"})
        check("طلب من الأب 403", s, 403)
        s, b = j("POST", f"{F}/allowance-requests", token=mother, body={"amount": 10, "reason": "x"})
        check("طلب من الأم 403", s, 403)
        s, b = j("POST", f"{F}/allowance-requests", token=kids, body={"amount": 10, "reason": "مصفوفة"})
        check("طلب من الأولاد 201", s, 201)
        req3_id = b["request"]["id"]
        s, b = j("POST", f"{F}/allowance-requests/{req3_id}/cancel", token=father, body={})
        check("إلغاء طلب من الأب 403", s, 403)
        s, b = j("POST", f"{F}/allowance-requests/{req3_id}/cancel", token=mother, body={})
        check("إلغاء طلب من الأم 403", s, 403)
        # - الإرسال: أي عضو (رابط مشاركة فقط).
        s, b = j("POST", f"{F}/notifications/send", token=mother,
                 body={"kind": "reminder", "obligationId": "fridge"})
        check("إرسال من الأم 200", s, 200)
        # الأولاد لا يرون الالتزامات — فالتذكير على التزام يعطيهم 404 (صحيح)؛
        # والملخص الأسبوعي بلا التزام يعمل لهم (200).
        s, b = j("POST", f"{F}/notifications/send", token=kids,
                 body={"kind": "reminder", "obligationId": "fridge"})
        check("تذكير من الأولاد على التزام 404", s, 404)
        s, b = j("POST", f"{F}/notifications/send", token=kids,
                 body={"kind": "weekly-summary"})
        check("إرسال من الأولاد 200", s, 200)
        # - المزامنة: دفع التزام من الأم 403 (العمق في خطوة 5).
        fridge_m = dict(conn.execute("SELECT * FROM obligations WHERE id='fridge'").fetchone())
        fridge_m["title"] = "محاولة الأم"
        s, b = j("POST", f"{F}/sync/push", token=mother, body={
            "deviceId": "device-m7",
            "changes": [{"table": "obligations", "id": "fridge", "data": fridge_m,
                         "updatedAt": "2026-11-25T20:00:00Z"}],
        })
        # عقد جديد: رفض الصلاحية بيرجع صفًا في rejected بدل ما يلغي الدفعة.
        check("sync push التزام من الأم: مرفوض للأب فقط", (s, b["rejected"][0]["code"]), (200, "forbidden"))
        # رؤية الأم: خطة الديون بلا الخاص (18,850)؛ والزكاة بلا الخاص — الفرق
        # بين صافي الأم والأب هو الدين الخاص نفسه (1,500) مهما تغيّرت الحالة
        # في (أ5) (مدخرات/ذهب مضافة).
        s, b = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=mother)
        check("debt-plan الأم: totalRemaining", b["totals"]["totalRemaining"], 18850)
        s, b = j("GET", f"{F}/zakat?asOf={ASOF}", token=father)
        father_net = b["net"]
        s, b = j("GET", f"{F}/zakat?asOf={ASOF}", token=mother)
        check("zakat: صافي الأم − الأب = الدين الخاص", b["net"] - father_net, 1500)
        # رؤية الأولاد: اللوحة ظرف فقط؛ وطلباتهم فقط.
        s, b = j("GET", f"{F}/dashboard?asOf={ASOF}", token=kids)
        check("dashboard الأولاد: مفاتيح الظرف فقط", sorted(b.keys()),
              ["envelope", "month", "monthLabel", "upcoming"])
        check("dashboard الأولاد: الظرف الأسبوعي", b["envelope"]["weekly"], 300)
        s, b = j("GET", f"{F}/allowance-requests", token=kids)
        check("requests الأولاد: طلباتهم فقط",
              all(r["memberId"] == "kids" for r in b["requests"]), True)
        check("requests الأولاد: 3 طلبات", len(b["requests"]), 3)
        s, b = j("GET", f"{F}/allowance-requests", token=mother)
        check("requests الأم: ترى الكل", len(b["requests"]), 3)

        # ---------- (ج) الترحيل — إعادة تشغيل كاملة + إصلاح unknown() ----------
        spec = importlib.util.spec_from_file_location("t6", os.path.join(HERE, "test-step6.py"))
        t6 = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(t6)
        # (ج1) تصدير البذرة → ترحيل → أرقام عبر الـAPI
        mig_tmp = tempfile.mkdtemp(prefix="idea07-step7-mig-")
        mig_db = os.path.join(mig_tmp, "mig.db")
        c2 = sqlite3.connect(mig_db)
        with open(os.path.join(HERE, "schema.sql"), encoding="utf-8") as f:
            c2.executescript(f.read())
        c2.commit()
        c2.close()
        ex_path = os.path.join(mig_tmp, "export.json")
        with open(ex_path, "w", encoding="utf-8") as f:
            json.dump(t6.build_export(), f, ensure_ascii=False)
        r = subprocess.run([sys.executable, os.path.join(HERE, "import-migration.py"),
                            "--db", mig_db, "--export", ex_path],
                           capture_output=True, text=True)
        check("ترحيل البذرة: exit 0", r.returncode, 0)
        check("ترحيل البذرة: MIGRATION OK", "MIGRATION OK" in r.stdout, True)
        proc2, port2 = t6.start_server(mig_db)
        try:
            s, b = t6.req(port2, "POST", "/auth/login", body={"memberId": "father"})
            check("مهرَّج: دخول 200", s, 200)
            tok = b["token"]
            s, b = t6.req(port2, "GET", f"/families/fam-1/dashboard?asOf={ASOF}", token=tok)
            check("مهرَّج: salary", b["salary"], 25000)
            check("مهرَّج: reserved", b["reserved"], 14350)
            check("مهرَّج: remaining", b["remaining"], 10650)
            check("مهرَّج: weekly", b["weeklyAvailable"], 2400)
            s, b = t6.req(port2, "GET", f"/families/fam-1/reports/monthly?month=2026-11&asOf={ASOF}", token=tok)
            check("مهرَّج: report total", b["total"], 15345)
            s, b = t6.req(port2, "GET", f"/families/fam-1/gold", token=tok)
            check("مهرَّج: gold total", b["total"], 40000)
            s, b = t6.req(port2, "GET", f"/families/fam-1/debt-plan?asOf={ASOF}", token=tok)
            check("مهرَّج: debt totalRemaining", b["totals"]["totalRemaining"], 20350)
            check("مهرَّج: debt totalMonthly", b["totals"]["totalMonthly"], 6350)
        finally:
            proc2.terminate()
            proc2.wait(timeout=5)
        # (ج2) حقل غريب في كل مجموعة — يجب أن يسجَّله التقرير (إصلاح خطوة 7)
        syn = t6.build_synthetic()
        d = syn["data"]
        d["transfers"][0]["mystery"] = 1
        d["receivables"][0]["note"] = "ملاحظة غريبة"
        d["gold"]["items"][0]["mystery"] = 1
        d["gold"]["transactions"][0]["mystery"] = 1
        d["expenses"][0]["mystery"] = 1
        d["seasonal"][0]["mystery"] = 1
        d["requests"][0]["mystery"] = 1
        d["deliveryLog"] = [{"id": "notif-1", "obligationId": "fridge", "kind": "reminder",
                             "obligationName": "قسط التلاجة", "text": "تذكير", "channel": "whatsapp",
                             "at": "2026-11-25", "mystery": 1}]
        d["zakat"]["mystery"] = 1
        d["zakat"]["payments"][0]["mystery"] = 1
        d["debtPlan"]["mystery"] = 1
        d["freed"][0]["mystery"] = 1
        d["smsLog"][0]["mystery"] = 1
        d["lastMonth"]["mystery"] = 1
        gam = d["obligations"][11]
        gam["members"][0]["mystery"] = 1
        gam["payouts"][0]["mystery"] = 1
        gam["turnLog"][0]["mystery"] = 1
        d["obligations"][0]["renewals"][0]["mystery"] = 1
        d["receivables"][0]["receipts"][0]["mystery"] = 1
        mig_db2 = os.path.join(mig_tmp, "mig2.db")
        c3 = sqlite3.connect(mig_db2)
        with open(os.path.join(HERE, "schema.sql"), encoding="utf-8") as f:
            c3.executescript(f.read())
        c3.commit()
        c3.close()
        ex2_path = os.path.join(mig_tmp, "export2.json")
        with open(ex2_path, "w", encoding="utf-8") as f:
            json.dump(syn, f, ensure_ascii=False)
        r2 = subprocess.run([sys.executable, os.path.join(HERE, "import-migration.py"),
                             "--db", mig_db2, "--export", ex2_path],
                            capture_output=True, text=True)
        check("ترحيل اصطناعي: exit 0", r2.returncode, 0)
        out = r2.stdout
        for path in (
            "transfers[tr-1].mystery", "receivables[recv-1].note",
            "gold.items[gold-1].mystery", "gold.transactions[gold-tx-1].mystery",
            "expenses[exp-1].mystery", "seasonal[seas-1].mystery",
            "requests[req-1].mystery", "deliveryLog[notif-1].mystery",
            "zakat.mystery", "zakat.payments[zpay-1].mystery",
            "debtPlan.mystery", "freed[freed-1].mystery",
            "smsLog[sms-1].mystery", "lastMonth.mystery",
            "obligations[gamaya].members[1].mystery",
            "obligations[gamaya].payouts[].mystery",
            "obligations[gamaya].turnLog[].mystery",
            "obligations[fridge].renewals[].mystery",
            "receivables[recv-1].receipts[].mystery",
            "receivables[recv-1].received",
        ):
            check(f"التقرير يسجّل {path}", path in out, True)
        check("ترحيل اصطناعي: MIGRATION OK", "MIGRATION OK" in out, True)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("")
    print(f"TEST STEP 7: {PASS} passed, {FAIL} failed")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()

