#!/usr/bin/env python3
# ============================================================
# P3-1 خطوة 4 — اختبار: اللوحة + التقارير والتصدير + الميزانيات/
# الأهداف/الذهب/المستحقات/الجمعية/الموسمية/الطلبات/الإشعارات/
# الزكاة/خطة الديون/الفلوس المحررة (HTTP حقيقي على خادم محلي)
# يبني قاعدة اختبار مؤقتة من schema.sql + seed.sql، ويشغّل server.py
# على منفذ حر، ثم يجري الطلبات ويتحقق من الردود ومن القاعدة مباشرة.
# «اليوم» المرجعي للاختبار: 2026-11-25 عبر ?asOf= — بلا اعتماد على ساعة
# الجهاز إلا حيث يفرض v1 ذلك (تواريخ الإنشاء — في نفس الأسبوع).
# التشغيل: python3 test-step4.py — يخرج 1 عند أي فشل.
# ============================================================
import io
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import zipfile
import xml.etree.ElementTree as ET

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
    tmp = tempfile.mkdtemp(prefix="idea07-step4-")
    db = os.path.join(tmp, "test.db")
    conn = sqlite3.connect(db)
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
        F = f"/families/fam-1"

        # ---------- أساس: صحة + مصادقة ----------
        s, b = j("GET", "/")
        check("health step 7", b.get("step"), "P3-1 step 7")  # التسمية تتبع الخطوة الحالية (كانت step 5 في خطوة 5)
        s, b = j("GET", f"{F}/dashboard")
        check("dashboard بلا توكن 401", s, 401)
        s, b = j("GET", f"{F}/dashboard", token=father)
        check("dashboard father 200", s, 200)

        # ---------- أ) اللوحة — الأب ----------
        check("dashboard salary", b["salary"], 25000)
        check("dashboard reserved", b["reserved"], 14350)
        check("dashboard remaining", b["remaining"], 10650)
        check("dashboard weeklyAvailable", b["weeklyAvailable"], 2400)
        check("dashboard monthLabel", b["monthLabel"], "نوفمبر 2026")
        check("dashboard upcoming ids",
              [o["id"] for o in b["upcoming"]], ["elec", "fridge", "school", "club"])
        check("dashboard walletsTotal", b["walletsTotal"], 10650)
        check("dashboard wallets count", len(b["wallets"]), 3)
        check("dashboard goldTotal", b["goldTotal"], 40000)
        check("dashboard goals Umrah pct", b["goals"][0]["progressPct"], 10)
        check("dashboard goals Umrah saved", b["goals"][0]["saved"], 5000)
        check("dashboard debtsTotalRemaining", b["debtsTotalRemaining"], 20350)
        check("dashboard subscriptionsMonthlyTotal", b["subscriptionsMonthlyTotal"], 600)
        check("dashboard zakat due", b["zakat"]["due"], False)
        check("dashboard zakat text", b["zakat"]["text"], "لا زكاة مستحقة")
        check("dashboard receivablesOpen", b["receivablesOpen"], 0)
        check("dashboard gamayaIncome", b["gamayaIncome"], 0)

        # ---------- أ) اللوحة — الأم (بلا الدين الخاص) والأولاد (الظرف فقط) ----------
        s, bm = j("GET", f"{F}/dashboard?asOf={ASOF}", token=mother)
        check("dashboard mother debtsTotalRemaining", bm["debtsTotalRemaining"], 18850)
        check("dashboard mother remaining", bm["remaining"], 10650)
        check("dashboard mother upcoming ids",
              [o["id"] for o in bm["upcoming"]], ["elec", "fridge", "school", "club"])
        s, bk = j("GET", f"{F}/dashboard?asOf={ASOF}", token=kids)
        check("dashboard kids envelope weekly", bk["envelope"]["weekly"], 300)
        check("dashboard kids envelope remaining", bk["envelope"]["remaining"], 300)
        check("dashboard kids upcoming empty", bk["upcoming"], [])

        # ---------- ب) التقرير الشهري ----------
        s, r = j("GET", f"{F}/reports/monthly?month=2026-11&asOf={ASOF}", token=father)
        check("report total", r["total"], 15345)
        check("report top3 amounts", [t["amount"] for t in r["top3"]], [3500, 3000, 2000])
        check("report top3 ids",
              [t["obligation"]["id"] for t in r["top3"]], ["school", "rent", "gamaya"])
        check("report lastMonth total", r["lastMonth"]["total"], 13900)
        check("report lastMonth label", r["lastMonth"]["monthLabel"], "أكتوبر 2026")
        check("report diff", r["diff"], 1445)
        check("report expensesTotal", r["expensesTotal"], 0)
        check("report expensesCount", r["expensesCount"], 0)
        check("report gamayaIncome", r["gamayaIncome"], 0)
        s, rm = j("GET", f"{F}/reports/monthly?month=2026-11&asOf={ASOF}", token=mother)
        check("report mother total (بلا الدين الخاص)", rm["total"], 13845)
        check("report mother top3", [t["amount"] for t in rm["top3"]], [3500, 3000, 2000])
        s, b = j("GET", f"{F}/reports/monthly?month=2026-11&asOf={ASOF}", token=kids)
        check("report kids 403", s, 403)
        s, r2 = j("GET", f"{F}/reports/monthly?asOf={ASOF}", token=father)
        check("report default month", r2["month"], "2026-11")
        s, r3 = j("GET", f"{F}/reports/monthly?month=2027-01&asOf={ASOF}", token=father)
        check("report unknown prev month null", r3["lastMonth"], None)
        check("report unknown prev diff null", r3["diff"], None)

        # ---------- ج) التصدير ----------
        s, h, data = req("GET", f"{F}/reports/export.xlsx?month=2026-11&asOf={ASOF}", token=father)
        check("xlsx 200", s, 200)
        check("xlsx content-type", "spreadsheetml" in h.get_content_type(), True)
        zf = zipfile.ZipFile(io.BytesIO(data))
        check("xlsx zip valid", zf.testzip(), None)
        wb = ET.fromstring(zf.read("xl/workbook.xml"))
        ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        names = [sh.get("name") for sh in wb.find("m:sheets", ns)]
        check("xlsx 4 sheets", names, ["التقرير", "أكبر 3 بنود", "الالتزامات", "المصاريف"])
        s1 = zf.read("xl/worksheets/sheet1.xml").decode("utf-8")
        check("xlsx summary total 15345", "15345" in s1, True)
        check("xlsx summary lastMonth 13900", "13900" in s1, True)
        s2 = zf.read("xl/worksheets/sheet2.xml").decode("utf-8")
        check("xlsx top3 3500", "3500" in s2, True)
        check("xlsx top3 school", "قسط المدرسة" in s2, True)
        s3 = zf.read("xl/worksheets/sheet3.xml").decode("utf-8")
        check("xlsx obligations 14 rows + header", s3.count("<row>"), 15)
        s4 = zf.read("xl/worksheets/sheet4.xml").decode("utf-8")
        check("xlsx expenses empty line", "لا توجد مصاريف مسجلة هذا الشهر" in s4, True)
        s, b = j("GET", f"{F}/reports/export.xlsx?month=2026-11&asOf={ASOF}", token=kids)
        check("xlsx kids 403", s, 403)
        s, h, data = req("GET", f"{F}/reports/export.pdf?month=2026-11&asOf={ASOF}", token=father)
        check("pdf 200", s, 200)
        check("pdf content-type html", "text/html" in h.get_content_type(), True)
        html = data.decode("utf-8")
        check("pdf total 15,345", "15,345" in html, True)
        check("pdf print date western", "2026-11-25" in html, True)
        check("pdf no eastern digits", any(ch in html for ch in "٠١٢٣٤٥٦٧٨٩"), False)
        check("pdf top3 school", "قسط المدرسة" in html, True)

        # ---------- ك) الإشعارات (قبل أي تعديل — بلا متأخرات في 25 نوفمبر) ----------
        s, n = j("GET", f"{F}/notifications?asOf={ASOF}", token=father)
        check("notifications empty", n["notifications"], [])
        check("notifications no overdue summary", n["overdueSummary"], None)
        s, n5 = j("GET", f"{F}/notifications?asOf=2026-12-05", token=father)
        check("notifications overdue count 6", n5["overdueSummary"]["count"], 6)
        check("notifications overdue text",
              "في التزامات متأخرة غير مدفوعة (6)" in n5["overdueSummary"]["body"], True)
        s, b = j("POST", f"{F}/notifications/send?asOf={ASOF}", token=father,
                 body={"obligationId": "elec"})
        check("send reminder 200", s, 200)
        check("send sent false", b["sent"], False)
        check("send whatsapp null (بلا رقم)", b["whatsapp"], None)
        check("send logged channel", b["notification"]["channel"], "whatsapp")
        check("send logged not confirmed", b["notification"]["confirmed"], False)
        check("send reminder text", "الكهرباء" in b["notification"]["body"], True)
        s, b = j("POST", f"{F}/notifications/send?asOf={ASOF}", token=father,
                 body={"kind": "weekly-summary"})
        check("send weekly summary text", "ملخص أسبوع" in b["notification"]["body"], True)
        check("send weekly summary remaining",
              "10650" in b["notification"]["body"].replace(",", ""), True)
        s, b = j("POST", f"{F}/notifications/send?asOf={ASOF}", token=father, body={})
        check("send empty 400", s, 400)
        s, n = j("GET", f"{F}/notifications?asOf={ASOF}", token=father)
        check("notifications logged 2", len(n["notifications"]), 2)

        # ---------- د) الميزانيات ----------
        s, b = j("GET", f"{F}/budgets?asOf={ASOF}", token=father)
        check("budgets 6", len(b["budgets"]), 6)
        check("budgets limits",
              {x["category"]: x["limit"] for x in b["budgets"]},
              {"أكل وشرب": 2000, "مواصلات": 800, "بيت": 1500, "مدارس": 1000, "صحة": 500, "ترفيه": 600})
        check("budgets spent 0", all(x["spent"] == 0 for x in b["budgets"]), True)
        check("budgets state ok", all(x["state"] == "ok" for x in b["budgets"]), True)
        s, b = j("POST", f"{F}/budgets", token=father, body={"category": "أكل وشرب", "limit": 2500})
        check("budget set 2500", b["budget"]["limit"], 2500)
        s, b = j("POST", f"{F}/budgets", token=father, body={"category": "أكل وشرب", "limit": 0})
        check("budget 0 = none", b["budget"]["state"], "none")
        s, b = j("POST", f"{F}/budgets", token=father, body={"category": "أكل وشرب", "limit": 2000})
        check("budget restore 2000", b["budget"]["limit"], 2000)
        s, b = j("POST", f"{F}/budgets", token=father, body={"category": "سفر", "limit": 100})
        check("budget bad category 400", s, 400)
        s, b = j("POST", f"{F}/budgets", token=mother, body={"category": "أكل وشرب", "limit": 100})
        check("budget mother 403", s, 403)
        s, b = j("GET", f"{F}/budgets?asOf={ASOF}", token=kids)
        check("budgets kids empty", b["budgets"], [])

        # ---------- هـ) الأهداف ----------
        s, g = j("GET", f"{F}/goals", token=father)
        check("goals 1", len(g["goals"]), 1)
        check("goals Umrah pct", g["goals"][0]["progressPct"], 10)
        check("goals Umrah targetDate", g["goals"][0]["targetDate"], "يونيو 2027")
        check("goals Umrah monthlyAllocation", g["goals"][0]["monthlyAllocation"], 0)
        s, b = j("POST", f"{F}/goals", token=father,
                 body={"name": "سيارة", "target": 100000, "targetDate": "ديسمبر 2027"})
        check("goal create 201", s, 201)
        car_id = b["goal"]["id"]
        check("goal create pct 0", b["goal"]["progressPct"], 0)
        s, b = j("PATCH", f"{F}/goals/{car_id}", token=father, body={"target": 120000})
        check("goal patch target", b["goal"]["target"], 120000)
        s, b = j("POST", f"{F}/goals/goal-umrah/contribute", token=father, body={"amount": 1000})
        check("goal contribute saved", b["goal"]["saved"], 6000)
        check("goal contribute pct", b["goal"]["progressPct"], 12)
        s, b = j("POST", f"{F}/goals/goal-umrah/contribute", token=father, body={"amount": 0})
        check("goal contribute 0 → 400", s, 400)
        s, b = j("POST", f"{F}/goals", token=mother, body={"name": "x", "target": 1})
        check("goal mother 403", s, 403)
        s, b = j("GET", f"{F}/goals", token=kids)
        check("goals kids empty", b["goals"], [])
        s, b = j("PATCH", f"{F}/goals/nope", token=father, body={"target": 1})
        check("goal unknown 404", s, 404)

        # ---------- ل) الزكاة (قبل تعديل الذهب) ----------
        s, z = j("GET", f"{F}/zakat?asOf={ASOF}", token=father)
        check("zakat saved", z["savedMoney"], 0)
        check("zakat goldValue", z["goldValue"], 40000)
        check("zakat debts", z["debts"], 20350)
        check("zakat net", z["net"], 19650)
        check("zakat nisab", z["nisab"], 340000)
        check("zakat due false", z["due"], False)
        check("zakat amount 0", z["zakat"], 0)
        check("zakat paid false", z["paid"], False)
        check("zakat haulDate null", z["haulDate"], None)
        check("zakat firstNisabDate null", z["firstNisabDate"], None)
        check("zakat note", z["note"], "الزكاة دليل لا فتوى")
        s, zm = j("GET", f"{F}/zakat?asOf={ASOF}", token=mother)
        check("zakat mother debts (بلا الخاص)", zm["debts"], 18850)
        check("zakat mother net", zm["net"], 21150)
        s, b = j("GET", f"{F}/zakat?asOf={ASOF}", token=kids)
        check("zakat kids 403", s, 403)
        s, z = j("PATCH", f"{F}/zakat", token=father, body={"savedMoney": 500000})
        check("zakat due true", z["due"], True)
        check("zakat amount 12991", z["zakat"], 12991)
        check("zakat firstNisabDate set", z["firstNisabDate"], ASOF)
        check("zakat dueDate +1y", z["dueDate"], "2027-11-25")
        s, b = j("POST", f"{F}/zakat/payments", token=father,
                 body={"amount": 12991, "date": ASOF})
        check("zakat payment 201", s, 201)
        pay_id = b["payment"]["id"]
        check("zakat paid true", b["zakat"]["paid"], True)
        s, b = j("DELETE", f"{F}/zakat/payments/{pay_id}", token=father)
        check("zakat delete w/o confirm 400", s, 400)
        s, b = j("DELETE", f"{F}/zakat/payments/{pay_id}?confirm=true", token=father)
        check("zakat delete confirmed", b["deleted"], True)
        check("zakat paid false again", b["zakat"]["paid"], False)
        s, z = j("PATCH", f"{F}/zakat", token=father, body={"savedMoney": 0})
        check("zakat back due false", z["due"], False)
        check("zakat firstNisabDate stays", z["firstNisabDate"], ASOF)
        s, b = j("POST", f"{F}/zakat/gold/gold-1/toggle", token=father, body={})
        check("zakat toggle gold excluded", b["item"]["excludedFromZakat"], True)
        check("zakat goldValue 0 after toggle", b["zakat"]["goldValue"], 0)
        check("zakat net negative", b["zakat"]["net"], -20350)
        s, b = j("POST", f"{F}/zakat/gold/gold-1/toggle", token=father, body={})
        check("zakat toggle gold back", b["item"]["excludedFromZakat"], False)
        check("zakat goldValue back", b["zakat"]["goldValue"], 40000)

        # ---------- و) الذهب ----------
        s, gd = j("GET", f"{F}/gold", token=father)
        check("gold prices", gd["prices"], {"21": 4000, "18": 3428, "24": 4571})
        check("gold items 1", len(gd["items"]), 1)
        check("gold ghawayesh value", gd["items"][0]["value"], 40000)
        check("gold total", gd["total"], 40000)
        check("gold txs 1", len(gd["transactions"]), 1)
        s, b = j("POST", f"{F}/gold/items", token=father,
                 body={"name": "خاتم", "karat": 21, "grams": 5})
        check("gold add item 201", s, 201)
        ring_id = b["item"]["id"]
        check("gold ring value", b["item"]["value"], 20000)
        s, b = j("POST", f"{F}/gold/transactions", token=father,
                 body={"type": "buy", "name": "غوايش", "karat": 21, "grams": 2, "date": ASOF})
        check("gold buy grows", b["transaction"]["type"], "buy")
        s, gd = j("GET", f"{F}/gold", token=father)
        check("gold total after buy", gd["total"], 68000)
        check("gold ghawayesh grams 12",
              [i for i in gd["items"] if i["id"] == "gold-1"][0]["grams"], 12)
        s, b = j("POST", f"{F}/gold/transactions", token=father,
                 body={"type": "sell", "itemId": "gold-1", "grams": 3, "date": ASOF})
        check("gold sell 201", s, 201)
        s, b = j("POST", f"{F}/gold/transactions", token=father,
                 body={"type": "sell", "itemId": "gold-1", "grams": 99, "date": ASOF})
        check("gold sell over owned 400", s, 400)
        s, gd = j("GET", f"{F}/gold", token=father)
        check("gold total after sell", gd["total"], 56000)
        s, b = j("PATCH", f"{F}/gold/prices", token=father, body={"karat": 21, "price": 4500})
        check("gold price 21 → 4500", b["prices"]["21"], 4500)
        s, gd = j("GET", f"{F}/gold", token=father)
        check("gold total after reprice", gd["total"], 63000)
        s, b = j("POST", f"{F}/gold/items", token=mother,
                 body={"name": "x", "karat": 21, "grams": 1})
        check("gold mother 403", s, 403)
        s, b = j("GET", f"{F}/gold", token=kids)
        check("gold kids 403", s, 403)

        # ---------- ز) المستحقات ----------
        s, rc = j("GET", f"{F}/receivables?asOf={ASOF}", token=father)
        check("receivables empty", rc["open"], [])
        check("receivables outstanding 0", rc["outstanding"], 0)
        s, b = j("POST", f"{F}/receivables", token=father,
                 body={"debtor": "أحمد", "amount": 500, "due": "2026-12-10"})
        check("receivable create 201", s, 201)
        rec_id = b["receivable"]["id"]
        check("receivable remaining 500", b["receivable"]["remaining"], 500)
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("weekly 1900 with open receivable", d["weeklyAvailable"], 1900)
        s, b = j("POST", f"{F}/receivables/{rec_id}/mark-received", token=father,
                 body={"amount": 200, "date": ASOF})
        check("receivable partial remaining", b["receivable"]["remaining"], 300)
        check("receivable still open", b["receivable"]["status"], "open")
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("weekly 2100 after partial", d["weeklyAvailable"], 2100)
        s, b = j("POST", f"{F}/receivables/{rec_id}/mark-received", token=father,
                 body={"amount": 999, "date": ASOF})
        check("receivable clamped to remaining", b["receivable"]["received"], 500)
        check("receivable closed", b["receivable"]["status"], "received")
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("weekly back 2400", d["weeklyAvailable"], 2400)
        s, b = j("POST", f"{F}/receivables", token=father,
                 body={"debtor": "محمد", "amount": 400, "due": "2026-12-15"})
        rec2 = b["receivable"]["id"]
        s, b = j("POST", f"{F}/receivables/{rec2}/write-off", token=father, body={})
        check("write-off w/o confirm 400", s, 400)
        s, b = j("POST", f"{F}/receivables/{rec2}/write-off", token=father, body={"confirm": True})
        check("write-off confirmed", b["receivable"]["status"], "written-off")
        s, rc = j("GET", f"{F}/receivables?asOf={ASOF}", token=father)
        check("receivables writtenOff 1", len(rc["writtenOff"]), 1)
        check("receivables outstanding still 0", rc["outstanding"], 0)
        s, b = j("POST", f"{F}/receivables/{rec_id}/mark-received", token=father,
                 body={"amount": 10, "date": ASOF})
        check("mark-received closed 409", s, 409)

        # ---------- ح) الجمعية ----------
        s, gm = j("GET", f"{F}/gameya?asOf={ASOF}", token=father)
        check("gameya payoutAmount", gm["round"]["payoutAmount"], 10000)
        check("gameya members 5", len(gm["round"]["members"]), 5)
        check("gameya nextPayout", gm["round"]["nextPayout"]["name"], "أبو كريم")
        check("gameya income 0", gm["round"]["gamayaIncomeThisMonth"], 0)
        s, b = j("POST", f"{F}/gameya/gamaya-round-1/mark-payout", token=father,
                 body={"member": "أبو كريم", "received": 10000, "date": ASOF})
        check("gameya payout 201", s, 201)
        check("gameya payout shortfall 0", b["payout"]["shortfall"], 0)
        check("gameya income 10000", b["gamayaIncomeThisMonth"], 10000)
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("P2-17 remaining 20650", d["remaining"], 20650)
        check("P2-17 weekly 12400", d["weeklyAvailable"], 12400)
        s, b = j("POST", f"{F}/gameya/gamaya-round-1/mark-payout", token=father,
                 body={"member": "عم محمد", "received": 8000, "date": ASOF,
                       "shortfallAsReceivable": True})
        check("gameya shortfall 2000", b["payout"]["shortfall"], 2000)
        check("gameya shortfall receivable", b["receivable"]["amount"], 2000)
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("remaining 28650 after 2nd payout", d["remaining"], 28650)
        check("weekly 18400 after shortfall receivable", d["weeklyAvailable"], 18400)
        s, b = j("POST", f"{F}/gameya/gamaya-round-1/swap-turns", token=father,
                 body={"memberA": "أبو كريم", "memberB": "عم محمد"})
        check("swap w/o confirm 400", s, 400)
        s, b = j("POST", f"{F}/gameya/gamaya-round-1/swap-turns", token=father,
                 body={"memberA": "أبو كريم", "memberB": "عم محمد", "confirm": True})
        check("swap turns", [m["name"] for m in b["members"]][:2], ["عم محمد", "أبو كريم"])
        check("swap logged", len(b["log"]) > 0, True)
        s, b = j("POST", f"{F}/gameya/gamaya-round-1/swap-turns", token=father,
                 body={"memberA": "أبو كريم", "memberB": "غريب", "confirm": True})
        check("swap unknown member 400", s, 400)
        s, b = j("POST", f"{F}/gameya/gamaya-round-1/mark-payout", token=mother,
                 body={"member": "أبو كريم", "received": 1, "date": ASOF})
        check("gameya mother 403", s, 403)

        # ---------- ط) الموسمية ----------
        s, sp = j("GET", f"{F}/seasonal?asOf={ASOF}", token=father)
        check("seasonal empty", sp["plans"], [])
        s, b = j("POST", f"{F}/seasonal", token=father,
                 body={"name": "دخول مدارس", "target": 6000, "due": "2027-09-01",
                       "template": "school", "createdMonth": "2026-11"})
        check("seasonal create 201", s, 201)
        sea_id = b["plan"]["id"]
        check("seasonal monthlyAtStart 545", b["plan"]["monthlyAtStart"], 545)
        check("seasonal monthsRemaining 11", b["plan"]["monthsRemaining"], 11)
        check("seasonal monthly 545", b["plan"]["monthly"], 545)
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("remaining 28105 with seasonal", d["remaining"], 28105)
        check("weekly 18264 with seasonal", d["weeklyAvailable"], 18264)
        s, b = j("PATCH", f"{F}/seasonal/{sea_id}", token=father, body={"monthlyOverride": 600})
        check("seasonal override 600", b["plan"]["monthly"], 600)
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("remaining 28050 with override", d["remaining"], 28050)
        s, b = j("POST", f"{F}/seasonal/{sea_id}/complete", token=father,
                 body={"amount": 6600, "date": ASOF})
        check("seasonal complete 200", s, 200)
        check("seasonal complete expense category", b["expense"]["category"], "مدارس")
        check("seasonal complete wallet negative", b["wallet"]["balance"], -4600)
        check("seasonal complete warning", b["warning"], "رصيد المحفظة سالب")
        check("seasonal plan done", b["plan"]["status"], "done")
        check("seasonal monthly 0 after done", b["plan"]["monthly"], 0)
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("remaining back 28650", d["remaining"], 28650)
        check("weekly 11800 (expense in week)", d["weeklyAvailable"], 11800)
        check("walletsTotal 4050", d["walletsTotal"], 4050)
        s, b = j("POST", f"{F}/seasonal/{sea_id}/complete", token=father,
                 body={"amount": 1, "date": ASOF})
        check("seasonal complete again 409", s, 409)

        # ---------- ي) الطلبات ----------
        s, rq = j("GET", f"{F}/allowance-requests?asOf={ASOF}", token=father)
        check("requests empty", rq["requests"], [])
        s, b = j("POST", f"{F}/allowance-requests", token=kids,
                 body={"amount": 100, "reason": "كتاب"})
        check("request create 201", s, 201)
        req1 = b["request"]["id"]
        check("request pending", b["request"]["status"], "pending")
        check("request envelope 300", b["request"]["envelopeRemaining"], 300)
        s, b = j("POST", f"{F}/allowance-requests", token=father,
                 body={"amount": 10, "reason": "x"})
        check("request father 403", s, 403)
        s, b = j("POST", f"{F}/allowance-requests", token=kids, body={"amount": 0, "reason": "x"})
        check("request amount 0 → 400", s, 400)
        s, b = j("POST", f"{F}/allowance-requests", token=kids, body={"amount": 10, "reason": ""})
        check("request no reason 400", s, 400)
        s, b = j("POST", f"{F}/allowance-requests/{req1}/decide", token=mother,
                 body={"decision": "approved"})
        check("decide mother 403", s, 403)
        s, b = j("POST", f"{F}/allowance-requests/{req1}/decide", token=father,
                 body={"decision": "rejected"})
        check("reject w/o reason 400", s, 400)
        s, b = j("POST", f"{F}/allowance-requests/{req1}/decide", token=father,
                 body={"decision": "approved"})
        check("request approved", b["request"]["status"], "approved")
        check("envelope 200 after approve", b["request"]["envelopeRemaining"], 200)
        s, b = j("POST", f"{F}/allowance-requests", token=kids,
                 body={"amount": 250, "reason": "لعبة"})
        req2 = b["request"]["id"]
        s, b = j("POST", f"{F}/allowance-requests/{req2}/decide", token=father,
                 body={"decision": "rejected", "reason": "كفاية مصاريف"})
        check("request rejected", b["request"]["status"], "rejected")
        check("reject reason kept", b["request"]["rejectReason"], "كفاية مصاريف")
        s, b = j("POST", f"{F}/allowance-requests", token=kids,
                 body={"amount": 50, "reason": "عصير"})
        req3 = b["request"]["id"]
        s, b = j("POST", f"{F}/allowance-requests/{req3}/cancel", token=father, body={})
        check("cancel by father 403", s, 403)
        s, b = j("POST", f"{F}/allowance-requests/{req3}/cancel", token=kids, body={})
        check("request cancelled", b["request"]["status"], "cancelled")
        s, b = j("POST", f"{F}/allowance-requests/{req3}/cancel", token=kids, body={})
        check("cancel again 409", s, 409)
        s, rq = j("GET", f"{F}/allowance-requests?asOf={ASOF}", token=kids)
        check("kids see own 3", len(rq["requests"]), 3)

        # ---------- م) خطة الديون (قبل أي دفع — حالة البذرة) ----------
        s, dp = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=father)
        check("debt plan method", dp["method"], "snowball")
        check("debt plan count 5", dp["totals"]["count"], 5)
        check("debt plan totalRemaining", dp["totals"]["totalRemaining"], 20350)
        check("debt plan totalMonthly", dp["totals"]["totalMonthly"], 6350)
        check("debt plan earliestPayoff", dp["totals"]["earliestPayoff"], "2026-12-25")
        check("debt plan allClear", dp["totals"]["allClear"], "2027-06-25")
        check("debt plan snowball order",
              [d["obligation"]["id"] for d in dp["debts"]],
              ["washer", "debt1", "fridge", "mobile", "school"])
        check("debt plan remaining order",
              [d["remaining"] for d in dp["debts"]], [750, 1500, 4800, 6300, 7000])
        check("debt plan fridge pct stored", dp["debts"][2]["progress"]["pct"], 66)
        check("debt plan washer payoff", dp["debts"][0]["payoffDate"], "2026-12-25")
        check("debt plan completed empty", dp["completed"], [])
        s, dm = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=mother)
        check("debt plan mother count 4", dm["totals"]["count"], 4)
        check("debt plan mother total", dm["totals"]["totalRemaining"], 18850)
        s, b = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=kids)
        check("debt plan kids 403", s, 403)
        s, b = j("PATCH", f"{F}/debt-plan", token=father, body={"method": "avalanche"})
        check("debt plan method avalanche", b["method"], "avalanche")
        s, b = j("PATCH", f"{F}/debt-plan/fridge/interest-rate", token=father, body={"rate": 5})
        check("interest rate set", b["obligation"]["interestRate"], 5)
        s, dp = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=father)
        check("avalanche fridge first", dp["debts"][0]["obligation"]["id"], "fridge")
        s, b = j("PATCH", f"{F}/debt-plan/fridge/interest-rate", token=father, body={"rate": None})
        check("interest rate cleared", b["obligation"]["interestRate"], None)
        s, b = j("PATCH", f"{F}/debt-plan", token=father, body={"method": "snowball"})
        check("debt plan back snowball", b["method"], "snowball")
        s, b = j("PATCH", f"{F}/debt-plan/debt1/monthly-payment", token=father, body={"amount": 500})
        check("debt1 monthly 500", b["obligation"]["monthlyPayment"], 500)
        check("debt1 payoff 2027-02-25", b["payoffDate"], "2027-02-25")
        s, dp = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=father)
        check("debt plan totalMonthly 6850", dp["totals"]["totalMonthly"], 6850)
        s, b = j("PATCH", f"{F}/debt-plan/debt1/monthly-payment", token=father, body={"amount": 0})
        check("debt1 monthly back 0", b["obligation"]["monthlyPayment"], 0)
        s, b = j("PATCH", f"{F}/debt-plan/fridge/monthly-payment", token=father, body={"amount": 1})
        check("monthly-payment non-debt 400", s, 400)
        s, b = j("POST", f"{F}/debt-plan/fridge/toggle", token=father, body={})
        check("toggle fridge out", b["obligation"]["inPlan"], False)
        s, dp = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=father)
        check("debt plan count 4 after toggle", dp["totals"]["count"], 4)
        s, b = j("POST", f"{F}/debt-plan/fridge/toggle", token=father, body={})
        check("toggle fridge back in", b["obligation"]["inPlan"], True)

        # ---------- ن) الفلوس المحررة (دفع آخر قسط للغسالة يحرّر 750) ----------
        s, b = j("POST", f"{F}/obligations/washer/mark-paid", token=father, body={})
        check("washer mark-paid 200", s, 200)
        check("washer paid 12/12", b["obligation"]["paidCount"], 12)
        s, fm = j("GET", f"{F}/freed-money", token=father)
        check("freed 1 entry", len(fm["freed"]), 1)
        check("freed unallocatedTotal 750", fm["unallocatedTotal"], 750)
        freed_id = fm["freed"][0]["id"]
        check("freed obligation washer", fm["freed"][0]["obligationId"], "washer")
        check("freed amount 750", fm["freed"][0]["amount"], 750)
        s, dp = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=father)
        check("debt plan count 4 after washer paid", dp["totals"]["count"], 4)
        check("debt plan totalRemaining 19600", dp["totals"]["totalRemaining"], 19600)
        check("debt plan earliest 2027-01-25", dp["totals"]["earliestPayoff"], "2027-01-25")
        check("debt plan completed washer", [c["id"] for c in dp["completed"]], ["washer"])
        s, b = j("POST", f"{F}/freed-money/{freed_id}/allocate", token=father,
                 body={"type": "goal", "goalId": "goal-umrah"})
        check("freed allocate goal", b["freed"]["status"], "goal")
        s, g = j("GET", f"{F}/goals", token=father)
        umrah = [x for x in g["goals"] if x["id"] == "goal-umrah"][0]
        check("goal monthlyAllocation 750", umrah["monthlyAllocation"], 750)
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("remaining 27900 with goal alloc", d["remaining"], 27900)
        s, b = j("POST", f"{F}/freed-money/{freed_id}/allocate", token=father,
                 body={"type": "weekly"})
        check("freed re-allocate 409", s, 409)
        s, b = j("POST", f"{F}/freed-money/{freed_id}/unallocate", token=father, body={})
        check("freed unallocate", b["freed"]["status"], "unallocated")
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("remaining back 28650", d["remaining"], 28650)
        s, b = j("POST", f"{F}/debt-plan/fridge/allocate-freed", token=father,
                 body={"freedId": freed_id, "kind": "monthly"})
        check("freed allocate debt monthly", b["freed"]["status"], "debt")
        check("fridge monthly 1950", b["obligation"]["monthlyPayment"], 1950)
        check("fridge payoff 2027-02-25", b["payoffDate"], "2027-02-25")
        s, d = j("GET", f"{F}/dashboard?asOf={ASOF}", token=father)
        check("remaining 27900 with debt alloc", d["remaining"], 27900)
        s, b = j("POST", f"{F}/debt-plan/fridge/unallocate-freed", token=father, body={})
        check("unallocate-freed count 1", b["unallocated"], 1)
        check("fridge payoff back 2027-03-25", b["payoffDate"], "2027-03-25")
        s, b = j("POST", f"{F}/debt-plan/mobile/allocate-freed", token=father,
                 body={"freedId": freed_id, "kind": "once"})
        check("freed allocate once", b["freed"]["once"], True)
        s, dp = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=father)
        mob = [x for x in dp["debts"] if x["obligation"]["id"] == "mobile"][0]
        check("mobile remaining 5550 after once", mob["remaining"], 5550)
        s, b = j("POST", f"{F}/debt-plan/mobile/unallocate-freed", token=father, body={})
        check("unallocate once count 1", b["unallocated"], 1)
        s, dp = j("GET", f"{F}/debt-plan?asOf={ASOF}", token=father)
        mob = [x for x in dp["debts"] if x["obligation"]["id"] == "mobile"][0]
        check("mobile remaining back 6300", mob["remaining"], 6300)
        s, b = j("POST", f"{F}/freed-money/{freed_id}/allocate", token=mother,
                 body={"type": "weekly"})
        check("freed mother 403", s, 403)

        # ---------- س) أخطاء عامة ----------
        s, b = j("GET", f"{F}/dashboard", token=father)
        check("dashboard bad asOf 400", j("GET", f"{F}/dashboard?asOf=x", token=father)[0], 400)
        s, b = j("GET", "/families/nope/dashboard", token=father)
        check("unknown family 404", s, 404)
        check("error shape", set(b.get("error", {}).keys()), {"code", "message"})
        s, b = j("POST", f"{F}/goals", token=father, raw="{bad json")
        check("invalid json 400", s, 400)
        s, b = j("GET", f"{F}/nope", token=father)
        check("unknown route 404", s, 404)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
    print(f"\nTEST STEP 4: {PASS} passed, {FAIL} failed")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()

