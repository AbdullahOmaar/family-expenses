#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""اختبار P3-1 خطوة 6 — الترحيل من localStorage (import-migration.py).

يبني قاعدة جديدة من schema.sql (بلا بذرة) ويستورد نسخة JSON الاحتياطية
(نفس بنية P2-18 — من SEED في data.js) ثم يتحقق:
  - الإجماليات قبل/بعد مطابَقة (25,000/14,350/10,650؛ 6,350/18,850؛ 1,895؛ 10,650؛ 66/30/92/50)
  - الصفوف كما في البذرة (14 التزاماً + الأعضاء + المحافظ + ...) + التحويلات
    (تواريخ عربية ← حقيقية؛ due ← active؛ والتقدم مخزَّن كما هو)
  - البيانات المهاجرة تُخدَم صح عبر الـAPI (اللوحة + التقرير + تقرير الأم + الذهب + خطة الديون)
  - مسارات الرفض: إصدار أحدث؛ وحقل إلزامي ناقص؛ وإجمالي مختلف؛ ونوع غير معروف؛
    واستيراد مرتين — كلها بلا كتابة (الجداول كما كانت)
  - --dry-run: تحقق وتحويل كاملان بلا كتابة
  - --expect: توقع خاطئ يرفض؛ وتوقع صحيح يقبل
  - ملحق اصطناعي: PIN + تجديد + مصروف + مستحق + موسمية + طلب + SMS + تحويل
    + محرر + دفعة زكاة + تبديل خطة ديون + قبض جمعية + تبديل أدوار
    (كل المسارات التي تتركها البذرة فارغة) + حقل غير معروف في التقرير
"""
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import urllib.request
from datetime import datetime, timezone

os.environ.setdefault("IDEA07_TODAY", "2026-11-25")  # تثبيت «اليوم» للسيرفر — اختبار حتمي

HERE = os.path.dirname(os.path.abspath(__file__))
SCHEMA = os.path.join(HERE, "schema.sql")
SCRIPT = os.path.join(HERE, "import-migration.py")
SERVER = os.path.join(HERE, "server.py")

PASSED = 0
FAILED = 0
FAILURES = []


def check(name, got, expected):
    global PASSED, FAILED
    if got == expected:
        PASSED += 1
    else:
        FAILED += 1
        FAILURES.append("%s — got %r expected %r" % (name, got, expected))
        print("FAIL: %s — got %r expected %r" % (name, got, expected))


def fresh_db():
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    with open(SCHEMA, "r", encoding="utf-8") as f:
        sql = f.read()
    conn = sqlite3.connect(path)
    conn.executescript(sql)
    conn.commit()
    conn.close()
    return path


def run_import(db, export_path, extra=None):
    cmd = [sys.executable, SCRIPT, "--db", db, "--export", export_path] + (extra or [])
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    return r.returncode, r.stdout, r.stderr


def write_json(obj):
    fd, path = tempfile.mkstemp(suffix=".json")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False)
    return path


def db_count(db, table):
    conn = sqlite3.connect(db)
    n = conn.execute("SELECT COUNT(*) FROM %s" % table).fetchone()[0]
    conn.close()
    return n


def db_row(db, sql, params=()):
    conn = sqlite3.connect(db)
    row = conn.execute(sql, params).fetchone()
    conn.close()
    return row


# ---------- نسخة التصدير — من SEED في data.js حرفياً ----------
def build_export():
    return {
        "version": 1,
        "exportedAt": "2026-11-25T00:00:00.000Z",
        "data": {
            "title": "مصاريف العيلة والفواتير",
            "month": "نوفمبر 2026",
            "greeting": "أهلًا، أبو كريم",
            "salary": 25000,
            "reserved": 14350,
            "weeklyBase": 2400,
            "versionNote": "فيرجن 1 — فرونت شغال، بيانات لوكال",
            "kidsEnvelope": {"weekly": 300, "note": "مصروف الأولاد الأسبوعي"},
            "lastMonth": {"month": "أكتوبر 2026", "total": 13900},
            "role": "father",
            "currentMember": "father",
            "members": [
                {"id": "father", "name": "أبو كريم", "role": "father", "permission": "all",
                 "income": 25000, "allowanceWeekly": 0, "note": "الأب — يرى كل شيء ويدير الحسابات"},
                {"id": "mother", "name": "أم كريم", "role": "mother", "permission": "shared",
                 "income": 0, "allowanceWeekly": 0, "note": "الأم — ترى المشترك فقط"},
                {"id": "kids", "name": "سارة وكريم", "role": "kids", "permission": "envelope",
                 "income": 0, "allowanceWeekly": 300, "note": "الأولاد — ظرف المصروف فقط"},
            ],
            "obligations": [
                {"id": "fridge", "kind": "installment", "name": "قسط التلاجة", "entity": "ValU",
                 "monthly": 1200, "paid": 8, "total": 12, "progress": 66, "due": "1 ديسمبر",
                 "status": "due", "icon": "fridge", "renewals": []},
                {"id": "mobile", "kind": "installment", "name": "قسط الموبايل", "entity": "Contact",
                 "monthly": 900, "paid": 3, "total": 10, "progress": 30, "due": "10 ديسمبر",
                 "status": "due", "icon": "phone", "renewals": []},
                {"id": "washer", "kind": "installment", "name": "قسط الغسالة", "entity": "محل",
                 "monthly": 750, "paid": 11, "total": 12, "progress": 92, "due": "3 ديسمبر",
                 "status": "due", "icon": "washer", "last": True, "renewals": []},
                {"id": "school", "kind": "school", "name": "قسط المدرسة", "child": "سارة",
                 "term": "القسط الثاني", "monthly": 3500, "paid": 2, "total": 4, "progress": 50,
                 "due": "5 ديسمبر", "status": "due", "icon": "school", "bus": "—", "uniform": "—",
                 "renewals": []},
                {"id": "water", "kind": "bill", "name": "المياه", "entity": "شركة المياه",
                 "amount": 120, "due": "30 نوفمبر", "status": "due", "icon": "drop",
                 "autoRenew": True, "cycleMonth": "2026-11", "renewals": [], "rolledOver": 0},
                {"id": "elec", "kind": "bill", "name": "الكهرباء", "entity": "شركة الكهرباء",
                 "amount": 850, "due": "28 نوفمبر", "status": "due", "icon": "bolt",
                 "autoRenew": True, "cycleMonth": "2026-11", "renewals": [], "rolledOver": 0},
                {"id": "internet", "kind": "bill", "name": "الإنترنت", "entity": "شركة الإنترنت",
                 "amount": 400, "due": "2 ديسمبر", "status": "due", "icon": "wifi",
                 "autoRenew": True, "cycleMonth": "2026-12", "renewals": [], "rolledOver": 0},
                {"id": "gas", "kind": "bill", "name": "الغاز", "entity": "شركة الغاز",
                 "amount": 95, "due": "مدفوعة", "status": "paid", "icon": "flame", "renewals": []},
                {"id": "landline", "kind": "bill", "name": "التليفون الأرضي", "entity": "شركة التليفون",
                 "amount": 180, "due": "مدفوع", "status": "paid", "icon": "phone", "renewals": []},
                {"id": "streaming", "kind": "bill", "name": "اشتراك منصة مشاهدة", "entity": "المنصة",
                 "amount": 250, "due": "يتجدد 5 ديسمبر", "status": "due", "icon": "play",
                 "autoRenew": True, "cycleMonth": "2026-12", "renewals": [], "rolledOver": 0},
                {"id": "club", "kind": "subscription", "name": "اشتراك النادي", "entity": "النادي",
                 "amount": 600, "due": "مدفوع", "status": "paid", "renewal": "شهري",
                 "alertBefore": True, "icon": "flag", "renewals": []},
                {"id": "gamaya", "kind": "gamaya", "name": "جمعية العيلة", "round": 2000,
                 "turn": "15 ديسمبر", "received": False, "due": "15 ديسمبر", "status": "due",
                 "icon": "users", "renewals": [],
                 "members": [{"name": "أبو كريم", "turn": 1}, {"name": "عم محمد", "turn": 2},
                             {"name": "خال أحمد", "turn": 3}, {"name": "جارنا سعيد", "turn": 4},
                             {"name": "صاحبي محمود", "turn": 5}],
                 "payouts": [], "turnLog": []},
                {"id": "debt1", "kind": "debt", "name": "سلفة", "toWhom": "أخي", "amount": 1500,
                 "repay": "10 ديسمبر", "due": "10 ديسمبر", "status": "due", "private": True,
                 "icon": "wallet", "renewals": []},
                {"id": "rent", "kind": "rent", "name": "إيجار الشقة", "amount": 3000,
                 "due": "1 ديسمبر", "status": "due", "icon": "home",
                 "autoRenew": True, "cycleMonth": "2026-12", "renewals": [], "rolledOver": 0},
            ],
            "expenses": [],
            "dashboardUpcoming": ["elec", "fridge", "school", "club"],
            "quickAdd": {"amount": 120, "example": "صرفت 120 جنيه على القهوة",
                         "categories": ["أكل وشرب", "مواصلات", "بيت", "مدارس", "صحة", "ترفيه"],
                         "defaultCategory": "أكل وشرب"},
            "budgets": {"أكل وشرب": 2000, "مواصلات": 800, "بيت": 1500,
                        "مدارس": 1000, "صحة": 500, "ترفيه": 600},
            "goals": [{"id": "goal-umrah", "name": "عمرة", "target": 50000, "saved": 5000,
                       "targetDate": "يونيو 2027", "note": "هدف تجريبي — قابل للتعديل والحذف"}],
            "gold": {
                "prices": {"21": 4000, "18": 3428, "24": 4571},
                "items": [{"id": "gold-1", "name": "غوايش", "karat": 21, "grams": 10,
                           "note": "ذهب تجريبي — قابل للتعديل والحذف"}],
                "transactions": [{"id": "gold-tx-1", "type": "buy", "name": "غوايش", "karat": 21,
                                  "grams": 10, "price": 4000, "date": "2026-11-01"}],
            },
            "smsLog": [],
            "receivables": [],
            "seasonal": [],
            "deliveryLog": [],
            "requests": [],
            "zakat": {"savedMoney": 0, "nisab": None, "haulDate": None, "firstNisabDate": None,
                      "payments": [], "excludedGoldIds": []},
            "debtPlan": {"method": "snowball", "excludedIds": [], "includedIds": [],
                         "monthlyPayments": {}, "oneTimeExtras": {}},
            "freed": [],
            "wallets": [
                {"id": "wallet-cash", "name": "كاش", "balance": 2000},
                {"id": "wallet-bank", "name": "بنك", "balance": 6000},
                {"id": "wallet-ewallet", "name": "محفظة إلكترونية", "balance": 2650},
            ],
            "transfers": [],
            "lastWalletId": "wallet-cash",
            "settings": {"currency": "جنيه", "language": "ar", "budgetWarnPct": 80,
                         "reminderDays": [7, 3, 1], "payday": 25, "onboarded": False,
                         "whatsappNumber": "", "whatsappGroup": ""},
            "security": {"pinHash": None, "pinFailures": 0, "pinLockedUntil": 0,
                         "lastBackupAt": None},
        },
    }


def build_synthetic():
    """البذرة + كل المسارات التي تتركها البذرة فارغة (اصطناعي — للاختبار فقط)."""
    ex = build_export()
    d = ex["data"]
    pin_ts = int(datetime(2026, 11, 25, tzinfo=timezone.utc).timestamp() * 1000)
    d["security"] = {"pinHash": "pin-synthetic", "pinFailures": 2, "pinLockedUntil": pin_ts,
                     "lastBackupAt": None}
    d["obligations"][0]["renewals"] = [{"month": "2026-10", "amount": 1200, "status": "paid"}]
    d["obligations"][0]["mystery"] = 1  # حقل غير معروف — يجب أن يظهر في التقرير
    d["expenses"] = [{"id": "exp-1", "amount": 120, "category": "أكل وشرب",
                      "date": "2026-11-25", "owner": "father", "walletId": "wallet-cash",
                      "source": "manual"}]
    d["receivables"] = [{"id": "recv-1", "debtor": "أحمد", "amount": 1000, "received": 400,
                         "receipts": [{"amount": 400, "date": "2026-11-15"}],
                         "due": "15 ديسمبر", "date": "2026-11-10", "status": "open"}]
    d["seasonal"] = [{"id": "seas-1", "name": "مصاريف المدارس", "target": 6000, "saved": 1000,
                      "monthlyOverride": None, "due": "1 سبتمبر", "template": "school",
                      "status": "active", "createdMonth": "2026-11", "monthlyAtStart": 545,
                      "completedAt": None}]
    d["requests"] = [{"id": "req-1", "memberId": "kids", "memberName": "سارة وكريم",
                      "amount": 50, "reason": "مصروف", "status": "pending",
                      "rejectReason": None, "createdAt": "2026-11-25", "decidedAt": None}]
    d["smsLog"] = [{"id": "sms-1", "text": "تم خصم 120 جنيه من حسابك", "amount": 120,
                    "merchant": "كارفور", "category": "أكل وشرب",
                    "bank": "البنك الأهلي المصري", "date": "2026-11-25",
                    "createdAt": "2026-11-25", "saved": False, "expenseId": None}]
    d["transfers"] = [{"id": "tr-1", "fromId": "wallet-cash", "toId": "wallet-bank",
                       "fromName": "كاش", "toName": "بنك", "amount": 500, "date": "2026-11-20"}]
    d["freed"] = [{"id": "freed-1", "obligationId": "washer", "obligationName": "قسط الغسالة",
                   "amount": 750, "status": "unallocated", "goalId": None, "goalName": "عمرة",
                   "debtId": None, "debtName": None, "once": False, "freedAt": "2026-11-25",
                   "note": None}]
    d["zakat"]["payments"] = [{"id": "zpay-1", "amount": 500, "date": "2026-11-20", "year": 2026}]
    d["debtPlan"] = {"method": "snowball", "excludedIds": ["debt1"], "includedIds": [],
                     "monthlyPayments": {"debt1": 1000}, "oneTimeExtras": {}}
    gam = d["obligations"][11]
    gam["payouts"] = [{"member": "أبو كريم", "expected": 10000, "received": 10000,
                       "shortfall": 0, "date": "2026-11-15", "cycle": "2026-11",
                       "receivableId": None}]
    gam["turnLog"] = [{"date": "2026-11-20", "a": "عم محمد", "b": "خال أحمد", "action": "swap"}]
    d["gold"]["transactions"][0]["note"] = "شراء أول"
    d["foobar"] = "x"  # حقل مستوى أعلى غير معروف — يجب أن يظهر في التقرير
    return ex


# ---------- HTTP helpers (نفس نمط اختبارات الخطوات 2–5) ----------
def start_server(db):
    proc = subprocess.Popen([sys.executable, SERVER, "--db", db, "--port", "0"],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    line = proc.stdout.readline()
    port = int(line.strip().rsplit(":", 1)[-1])
    return proc, port


def req(port, method, path, body=None, token=None):
    url = "http://127.0.0.1:%d%s" % (port, path)
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method)
    r.add_header("Content-Type", "application/json")
    if token:
        r.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())


def main():
    # ---------- (أ) المسار السعيد — البذرة كاملة ----------
    db = fresh_db()
    ex_path = write_json(build_export())
    rc, out, err = run_import(db, ex_path)
    check("import exit 0", rc, 0)
    check("import MIGRATION OK", "MIGRATION OK" in out, True)
    check("import totals before", "salary=25000 reserved=14350 remaining=10650" in out, True)
    check("import totals installments", "installments_monthly=6350 installments_remaining=18850" in out, True)
    check("import totals bills+wallets", "bills=1895 wallets=10650" in out, True)
    check("import progress", "fridge': 66" in out or '"fridge": 66' in out or "66" in out, True)
    check("import families=1", "families=1" in out, True)
    check("import obligations=14", "obligations=14" in out, True)
    for t, n in (("families", 1), ("users", 3), ("wallets", 3), ("obligations", 14),
                 ("budgets", 6), ("goals", 1), ("gold_prices", 3), ("gold_holdings", 1),
                 ("gold_transactions", 1), ("monthly_summaries", 1), ("zakat", 1),
                 ("debt_plans", 1), ("gameya_rounds", 1), ("gameya_members", 5),
                 ("expenses", 0), ("receivables", 0), ("seasonal_plans", 0),
                 ("allowance_requests", 0), ("sms_log", 0), ("freed_money", 0),
                 ("sync_conflicts", 0)):
        check("count %s" % t, db_count(db, t), n)
    check("sync_meta populated (triggers fired)", db_count(db, "sync_meta") > 0, True)
    # صفوف محددة — التحويل حرفي.
    check("fridge due", db_row(db, "SELECT due_date FROM obligations WHERE id='fridge'")[0], "2026-12-01")
    check("fridge progress stored", db_row(db, "SELECT progress FROM obligations WHERE id='fridge'")[0], 66)
    check("fridge status", db_row(db, "SELECT status FROM obligations WHERE id='fridge'")[0], "active")
    check("fridge due_day NULL (installment)", db_row(db, "SELECT due_day FROM obligations WHERE id='fridge'")[0], None)
    check("school progress", db_row(db, "SELECT progress FROM obligations WHERE id='school'")[0], 50)
    check("school details child", "سارة" in db_row(db, "SELECT details FROM obligations WHERE id='school'")[0], True)
    check("water due_day", db_row(db, "SELECT due_day FROM obligations WHERE id='water'")[0], 30)
    check("gas due NULL + paid", db_row(db, "SELECT due_date, status FROM obligations WHERE id='gas'"), (None, "paid"))
    check("streaming due (يتجدد)", db_row(db, "SELECT due_date FROM obligations WHERE id='streaming'")[0], "2026-12-05")
    check("debt1 private", db_row(db, "SELECT private FROM obligations WHERE id='debt1'")[0], 1)
    check("debt1 details toWhom", "أخي" in db_row(db, "SELECT details FROM obligations WHERE id='debt1'")[0], True)
    check("club details renewal", "شهري" in db_row(db, "SELECT details FROM obligations WHERE id='club'")[0], True)
    check("washer details last", "true" in db_row(db, "SELECT details FROM obligations WHERE id='washer'")[0], True)
    check("gamaya round", db_row(db, "SELECT name, monthly_amount, turn_month FROM gameya_rounds WHERE id='gamaya-round-1'"),
          ("جمعية العيلة", 2000, "2026-12"))
    check("gamaya member father", db_row(db, "SELECT user_id FROM gameya_members WHERE id='gamaya-m1'")[0], "father")
    check("gamaya member outsider NULL", db_row(db, "SELECT user_id FROM gameya_members WHERE id='gamaya-m2'")[0], None)
    check("families.name = title (mapping)", db_row(db, "SELECT name FROM families WHERE id='fam-1'")[0],
          "مصاريف العيلة والفواتير")
    check("settings salary/reserved", db_row(db, "SELECT salary, reserved FROM family_settings WHERE family_id='fam-1'"),
          (25000, 14350))
    check("settings last_wallet", db_row(db, "SELECT last_wallet_id FROM family_settings WHERE family_id='fam-1'")[0],
          "wallet-cash")
    check("settings pin NULL (seed has none)", db_row(db, "SELECT pin_hash, pin_failures, pin_locked_until FROM family_settings WHERE family_id='fam-1'"),
          (None, 0, None))
    check("budget food id", db_row(db, "SELECT monthly_limit FROM budgets WHERE id='budget-food'")[0], 2000)
    check("goal umrah", db_row(db, "SELECT target, current, target_date FROM goals WHERE id='goal-umrah'"),
          (50000, 5000, "يونيو 2027"))
    check("gold holding price", db_row(db, "SELECT price_per_gram FROM gold_holdings WHERE id='gold-1'")[0], 4000)
    check("gold tx holding derived", db_row(db, "SELECT holding_id FROM gold_transactions WHERE id='gold-tx-1'")[0], "gold-1")
    check("lastMonth month", db_row(db, "SELECT month, total FROM monthly_summaries WHERE family_id='fam-1'"),
          ("2026-10", 13900))
    check("report logs quickAdd.wallet", "quickAdd.wallet" in out, True)
    check("report logs gold item note", "gold.items[gold-1].note" in out, True)
    check("report logs version", "data.version" in out, True)

    # ---------- (ب) البيانات المهاجرة تُخدَم صح عبر الـAPI ----------
    proc, port = start_server(db)
    try:
        s, b = req(port, "POST", "/auth/login", {"pin": ""})
        check("login no PIN", s, 200)
        tok = b["token"]
        s, b = req(port, "GET", "/families/fam-1/dashboard?asOf=2026-11-25", token=tok)
        check("dashboard salary", b["salary"], 25000)
        check("dashboard reserved", b["reserved"], 14350)
        check("dashboard remaining", b["remaining"], 10650)
        check("dashboard weekly", b["weeklyAvailable"], 2400)
        check("dashboard wallets total", b["walletsTotal"], 10650)
        s, b = req(port, "GET", "/families/fam-1/reports/monthly?month=2026-11&asOf=2026-11-25", token=tok)
        check("report total", b["total"], 15345)
        check("report top1", b["top3"][0]["amount"], 3500)
        check("report lastMonth", b["lastMonth"]["total"], 13900)
        check("report diff", b["diff"], 1445)
        s, b = req(port, "POST", "/auth/login", {"pin": "", "memberId": "mother"})
        mtok = b["token"]
        s, b = req(port, "GET", "/families/fam-1/reports/monthly?month=2026-11&asOf=2026-11-25", token=mtok)
        check("mother report total", b["total"], 13845)
        s, b = req(port, "GET", "/families/fam-1/gold", token=tok)
        check("gold total value", b["total"], 40000)
        s, b = req(port, "GET", "/families/fam-1/debt-plan?asOf=2026-11-25", token=tok)
        check("debt plan total", b["totals"]["totalRemaining"], 20350)
        check("debt plan monthly", b["totals"]["totalMonthly"], 6350)
    finally:
        proc.terminate()
        proc.wait(timeout=10)

    # ---------- (ج) مسارات الرفض — بلا كتابة ----------
    def refused(name, mutate=None, version=None, drop=None, extra=None):
        ex = build_export()
        if version is not None:
            ex["version"] = version
        if drop:
            del ex["data"][drop]
        if mutate:
            mutate(ex["data"])
        p = write_json(ex)
        d2 = fresh_db()
        rc, out, err = run_import(d2, p, extra)
        check(name + " exit 1", rc, 1)
        check(name + " families still 0", db_count(d2, "families"), 0)
        check(name + " obligations still 0", db_count(d2, "obligations"), 0)
        os.unlink(d2)
        os.unlink(p)

    refused("version 2", version=2)
    refused("missing salary", drop="salary")
    refused("missing wallets", drop="wallets")
    refused("tampered monthly", mutate=lambda d: d["obligations"][0].update({"monthly": 1300}))
    refused("invalid kind", mutate=lambda d: d["obligations"][0].update({"kind": "قسط غريب"}))
    refused("bad due date", mutate=lambda d: d["obligations"][0].update({"due": "أول الشهر"}))
    # استيراد مرتين — مرفوض والقاعدة كما هي.
    rc, out, err = run_import(db, ex_path)
    check("second run exit 1", rc, 1)
    check("second run families still 1", db_count(db, "families"), 1)
    check("second run obligations still 14", db_count(db, "obligations"), 14)

    # ---------- (د) --dry-run ----------
    d3 = fresh_db()
    rc, out, err = run_import(d3, ex_path, ["--dry-run"])
    check("dry-run exit 0", rc, 0)
    check("dry-run label", "DRY RUN" in out, True)
    check("dry-run DB still empty", db_count(d3, "families"), 0)
    os.unlink(d3)

    # ---------- (هـ) --expect ----------
    exp_ok = write_json({"salary": 25000, "reserved": 14350, "remaining": 10650,
                         "installments_monthly": 6350, "installments_remaining": 18850,
                         "bills": 1895, "wallets": 10650,
                         "progress": {"fridge": 66, "mobile": 30, "washer": 92, "school": 50}})
    d4 = fresh_db()
    rc, out, err = run_import(d4, ex_path, ["--expect", exp_ok])
    check("expect correct exit 0", rc, 0)
    check("expect correct families=1", db_count(d4, "families"), 1)
    os.unlink(d4)
    exp_bad = write_json({"salary": 24999})
    d5 = fresh_db()
    rc, out, err = run_import(d5, ex_path, ["--expect", exp_bad])
    check("expect wrong exit 1", rc, 1)
    check("expect wrong families still 0", db_count(d5, "families"), 0)
    os.unlink(d5)

    # ---------- (و) الملحق الاصطناعي — المسارات الفارغة في البذرة ----------
    db2 = fresh_db()
    ex2_path = write_json(build_synthetic())
    rc, out, err = run_import(db2, ex2_path)
    check("synthetic exit 0", rc, 0)
    check("synthetic PIN hash", db_row(db2, "SELECT pin_hash FROM family_settings WHERE family_id='fam-1'")[0],
          "pin-synthetic")
    check("synthetic PIN failures", db_row(db2, "SELECT pin_failures FROM family_settings WHERE family_id='fam-1'")[0], 2)
    check("synthetic PIN locked", db_row(db2, "SELECT pin_locked_until FROM family_settings WHERE family_id='fam-1'")[0],
          "2026-11-25 00:00:00")
    check("synthetic renewal", db_row(db2, "SELECT cycle_month, amount, renewed_at FROM obligation_renewals WHERE id='fridge-2026-10'"),
          ("2026-10", 1200, "2026-11-01"))
    check("synthetic expense", db_row(db2, "SELECT amount, category, wallet_id FROM expenses WHERE id='exp-1'"),
          (120, "أكل وشرب", "wallet-cash"))
    check("synthetic receivable", db_row(db2, "SELECT debtor_name, amount, due_date, status FROM receivables WHERE id='recv-1'"),
          ("أحمد", 1000, "2026-12-15", "open"))
    check("synthetic receipt", db_row(db2, "SELECT amount, date FROM receivable_receipts WHERE receivable_id='recv-1'"),
          (400, "2026-11-15"))
    check("synthetic seasonal", db_row(db2, "SELECT target_amount, monthly_set_aside, template FROM seasonal_plans WHERE id='seas-1'"),
          (6000, 545, "school"))
    check("synthetic request", db_row(db2, "SELECT kid_user_id, amount, status FROM allowance_requests WHERE id='req-1'"),
          ("kids", 50, "pending"))
    check("synthetic sms", db_row(db2, "SELECT merchant, amount, saved FROM sms_log WHERE id='sms-1'"),
          ("كارفور", 120, 0))
    check("synthetic transfer", db_row(db2, "SELECT from_wallet_id, to_wallet_id, amount FROM wallet_transfers WHERE id='tr-1'"),
          ("wallet-cash", "wallet-bank", 500))
    check("synthetic freed", db_row(db2, "SELECT obligation_id, amount, status FROM freed_money WHERE id='freed-1'"),
          ("washer", 750, "unallocated"))
    check("synthetic zakat payment", db_row(db2, "SELECT amount, year FROM zakat_payments WHERE id='zpay-1'"),
          (500, 2026))
    check("synthetic debt override", db_row(db2, "SELECT in_plan, monthly_payment FROM debt_plan_overrides WHERE obligation_id='debt1'"),
          (0, 1000))
    check("synthetic gamaya payout", db_row(db2, "SELECT member_id, amount, shortfall FROM gameya_payouts WHERE round_id='gamaya-round-1'"),
          ("gamaya-m1", 10000, 0))
    check("synthetic turn log", db_row(db2, "SELECT member_a_id, member_b_id FROM gameya_turn_log WHERE round_id='gamaya-round-1'"),
          ("gamaya-m2", "gamaya-m3"))
    check("synthetic gold tx note", db_row(db2, "SELECT note FROM gold_transactions WHERE id='gold-tx-1'")[0], "شراء أول")
    check("synthetic wallets unchanged by transfer", db_row(db2, "SELECT balance FROM wallets WHERE id='wallet-cash'")[0], 2000)
    check("report logs unknown top field", "data.foobar" in out, True)
    check("report logs unknown obligation field", "obligations[fridge].mystery" in out, True)
    check("report logs renewal status", "renewals[].status" in out, True)
    os.unlink(db2)
    os.unlink(ex2_path)

    print("TEST STEP 6: %d passed, %d failed" % (PASSED, FAILED))
    if FAILURES:
        print("FAILURES:")
        for f in FAILURES:
            print("  - " + f)
    return 1 if FAILED else 0


if __name__ == "__main__":
    sys.exit(main())

