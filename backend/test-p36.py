#!/usr/bin/env python3
# ============================================================
# P3-6 — اختبار التحليلات: اتجاهات + تنبؤ + رؤى + مقارنة
# (HTTP حقيقي على خادم محلي)
# يبني قاعدة اختبار مؤقتة من schema.sql + seed.sql، ويشغّل server.py
# على منفذ حر، ثم يجري الطلبات ويتحقق من الردود.
# الأقسام: (أ) اتجاهات على البذرة النظيفة؛ (ب) تنبؤ على البذرة؛
# (ج) رؤى على البذرة؛ (د) مقارنة على البذرة؛ (هـ) ديسمبر (رؤية الأم
# بلا الدين الخاص)؛ (و) مصادقة/صلاحيات/مدخلات خاطئة؛ (ز) مصاريف
# اصطناعية ثم إعادة فحص النهايات الأربع + تحذير ميزانية.
# الترتيب مقصود: فحوص البذرة أولاً، ثم المصادقة (قراءة فقط)، ثم
# الكتابات الاصطناعية، ثم تحذير الميزانية أخيراً (يغيّر أرقام نوفمبر).
# التشغيل: python3 test-p36.py — يخرج 1 عند أي فشل.
# ============================================================
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from datetime import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
PASS = 0
FAIL = 0
PORT = 0
ASOF = "2026-11-25"
os.environ.setdefault("IDEA07_TODAY", ASOF)  # تثبيت «اليوم» للسيرفر — اختبار حتمي
ASOF_DEC = "2026-12-15"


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
    tmp = tempfile.mkdtemp(prefix="idea07-p36-")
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

        # ---------- (أ) اتجاهات على البذرة النظيفة ----------
        s, b = j("GET", "/")
        check("health step 7 (بلا تغيير)", b.get("step"), "P3-1 step 7")
        s, b = j("GET", f"{F}/analytics/trends?asOf={ASOF}", token=father)
        check("trends: status", s, 200)
        check("trends: 6 أشهر", len(b["months"]), 6)
        check("trends: أول شهر", b["months"][0]["month"], "2026-06")
        check("trends: آخر شهر", b["months"][5]["month"], "2026-11")
        for i in range(5):
            check(f"trends: شهر {b['months'][i]['month']} بلا بيانات",
                  (b["months"][i]["total"], b["months"][i]["hasData"],
                   b["months"][i]["note"]),
                  (0, False, "لا بيانات مسجلة لهذا الشهر"))
        nov = b["months"][5]
        check("trends نوفمبر: total", nov["total"], 970)
        check("trends نوفمبر: obligationsTotal", nov["obligationsTotal"], 970)
        check("trends نوفمبر: expensesTotal", nov["expensesTotal"], 0)
        check("trends نوفمبر: byType فاتورة", nov["byType"]["bill"], 970)
        check("trends نوفمبر: byType قسط", nov["byType"]["installment"], 0)
        check("trends نوفمبر: byType مدرسة", nov["byType"]["school"], 0)
        check("trends نوفمبر: byType جمعية", nov["byType"]["gamaya"], 0)
        check("trends نوفمبر: byType دين", nov["byType"]["debt"], 0)
        check("trends نوفمبر: byType إيجار", nov["byType"]["rent"], 0)
        check("trends نوفمبر: byType اشتراك", nov["byType"]["subscription"], 0)
        check("trends نوفمبر: byCategory أكل", nov["byCategory"]["أكل وشرب"], 0)
        check("trends نوفمبر: byCategory بيت", nov["byCategory"]["بيت"], 0)
        check("trends نوفمبر: hasData", (nov["hasData"], nov["note"]), (True, None))
        check("trends نوفمبر: مجموع byType = الالتزامات",
              sum(nov["byType"].values()), nov["obligationsTotal"])
        check("trends نوفمبر: مجموع byCategory = المصاريف",
              sum(nov["byCategory"].values()), nov["expensesTotal"])
        s, bm = j("GET", f"{F}/analytics/trends?asOf={ASOF}", token=mother)
        check("trends الأم نوفمبر: total", bm["months"][5]["total"], 970)

        # ---------- (ب) تنبؤ على البذرة ----------
        s, b = j("GET", f"{F}/analytics/forecast?asOf={ASOF}", token=father)
        check("forecast: status", s, 200)
        check("forecast: month", b["month"], "2026-11")
        check("forecast: daysElapsed", b["daysElapsed"], 25)
        check("forecast: daysInMonth", b["daysInMonth"], 30)
        check("forecast: spentSoFar", b["spentSoFar"], 0)
        check("forecast: dailyPace", b["dailyPace"], 0.0)
        check("forecast: projectedFromPace", b["projectedFromPace"], 0)
        check("forecast: upcomingObligations", b["upcomingObligations"], 970)
        check("forecast: forecastTotal", b["forecastTotal"], 970)
        check("forecast: estimate", b["estimate"], True)
        check("forecast: إخلاء المسؤولية", "لا ضمان" in b["disclaimer"], True)
        check("forecast: note None (يوجد أساس: 970 متبقٍّ)",
              b["note"], None)
        s, b0 = j("GET", f"{F}/analytics/forecast?asOf=2026-10-15", token=father)
        check("forecast بلا أساس: status", s, 200)
        check("forecast بلا أساس: spentSoFar", b0["spentSoFar"], 0)
        check("forecast بلا أساس: upcoming", b0["upcomingObligations"], 0)
        check("forecast بلا أساس: forecastTotal null", b0["forecastTotal"], None)
        check("forecast بلا أساس: note", b0["note"], "لا بيانات كافية للتنبؤ هذا الشهر")
        s, bm = j("GET", f"{F}/analytics/forecast?asOf={ASOF}", token=mother)
        check("forecast الأم: forecastTotal", bm["forecastTotal"], 970)

        # ---------- (ج) رؤى على البذرة ----------
        s, b = j("GET", f"{F}/analytics/insights?asOf={ASOF}", token=father)
        check("insights: status", s, 200)
        check("insights: windowTotal", b["windowTotal"], 970)
        check("insights: عدد الرؤى", len(b["insights"]), 1)
        ins = b["insights"][0]
        check("insights: kind", ins["kind"], "top_obligation_type")
        check("insights: type", ins["type"], "bill")
        check("insights: label", ins["label"], "فاتورة")
        check("insights: amount", ins["amount"], 970)
        check("insights: sharePct", ins["sharePct"], 100)
        check("insights: بلا رؤية تصنيف (بلا مصاريف)",
              [i["kind"] for i in b["insights"]].count("top_expense_category"), 0)
        check("insights: note", b["note"], None)
        s, bm = j("GET", f"{F}/analytics/insights?asOf={ASOF}", token=mother)
        check("insights الأم: عدد الرؤى", len(bm["insights"]), 1)

        # ---------- (د) مقارنة على البذرة ----------
        s, b = j("GET", f"{F}/analytics/compare?asOf={ASOF}", token=father)
        check("compare: status", s, 200)
        check("compare: current total", b["current"]["total"], 970)
        check("compare: current month", b["current"]["month"], "2026-11")
        check("compare: previous total", b["previous"]["total"], 0)
        check("compare: previous month", b["previous"]["month"], "2026-10")
        check("compare: previous hasData", b["previous"]["hasData"], False)
        check("compare: delta", b["delta"], 970)
        check("compare: deltaPct بلا نسبة", b["deltaPct"], None)
        check("compare: note بلا بيانات سابقة", "بلا بيانات" in (b["note"] or ""), True)
        s, bm = j("GET", f"{F}/analytics/compare?asOf={ASOF}", token=mother)
        check("compare الأم: delta", bm["delta"], 970)
        s, b = j("GET", f"{F}/analytics/compare?month=2026-10&asOf={ASOF}", token=father)
        check("compare أكتوبر: current 0", b["current"]["total"], 0)
        check("compare أكتوبر: previous 0", b["previous"]["total"], 0)
        check("compare أكتوبر: delta 0", b["delta"], 0)

        # ---------- (هـ) ديسمبر — رؤية الأم بلا الدين الخاص ----------
        s, b = j("GET", f"{F}/analytics/trends?asOf={ASOF_DEC}", token=father)
        dec = b["months"][5]
        check("trends ديسمبر الأب: total", dec["total"], 13500)
        check("trends ديسمبر الأب: قسط", dec["byType"]["installment"], 2850)
        check("trends ديسمبر الأب: مدرسة", dec["byType"]["school"], 3500)
        check("trends ديسمبر الأب: فاتورة", dec["byType"]["bill"], 650)
        check("trends ديسمبر الأب: إيجار", dec["byType"]["rent"], 3000)
        check("trends ديسمبر الأب: جمعية", dec["byType"]["gamaya"], 2000)
        check("trends ديسمبر الأب: دين", dec["byType"]["debt"], 1500)
        check("trends ديسمبر الأب: اشتراك", dec["byType"]["subscription"], 0)
        s, bm = j("GET", f"{F}/analytics/trends?asOf={ASOF_DEC}", token=mother)
        check("trends ديسمبر الأم: total بلا الخاص", bm["months"][5]["total"], 12000)
        check("trends ديسمبر الأم: دين 0", bm["months"][5]["byType"]["debt"], 0)
        s, b = j("GET", f"{F}/analytics/forecast?asOf={ASOF_DEC}", token=father)
        check("forecast ديسمبر الأب: spentSoFar", b["spentSoFar"], 13500)
        check("forecast ديسمبر الأب: dailyPace", b["dailyPace"], 900.0)
        check("forecast ديسمبر الأب: projected", b["projectedFromPace"], 27900)
        check("forecast ديسمبر الأب: upcoming", b["upcomingObligations"], 0)
        check("forecast ديسمبر الأب: total", b["forecastTotal"], 27900)
        s, bm = j("GET", f"{F}/analytics/forecast?asOf={ASOF_DEC}", token=mother)
        check("forecast ديسمبر الأم: spentSoFar", bm["spentSoFar"], 12000)
        check("forecast ديسمبر الأم: dailyPace", bm["dailyPace"], 800.0)
        check("forecast ديسمبر الأم: total", bm["forecastTotal"], 24800)

        # ---------- (و) مصادقة/صلاحيات/مدخلات خاطئة ----------
        s, _b = j("GET", f"{F}/analytics/trends?asOf={ASOF}")
        check("trends بلا توكن: 401", s, 401)
        s, _b = j("GET", f"{F}/analytics/forecast?asOf={ASOF}")
        check("forecast بلا توكن: 401", s, 401)
        for name in ("trends", "forecast", "insights", "compare"):
            s, _b = j("GET", f"{F}/analytics/{name}?asOf={ASOF}", token=kids)
            check(f"{name} الأولاد: 403", s, 403)
        s, _b = j("GET", "/families/nope/analytics/trends", token=father)
        check("trends عائلة مجهولة: 404", s, 404)
        s, _b = j("GET", f"{F}/analytics/trends?asOf=2026-13-40", token=father)
        check("trends asOf خاطئ: 400", s, 400)
        s, _b = j("GET", f"{F}/analytics/compare?month=2026-13", token=father)
        check("compare month خاطئ: 400", s, 400)
        s, _b = j("POST", f"{F}/analytics/trends", token=father, body={})
        check("POST trends: 404", s, 404)
        s, _b = j("GET", f"{F}/analytics/unknown?asOf={ASOF}", token=father)
        check("analytics مجهولة: 404", s, 404)

        # ---------- (ز) مصاريف اصطناعية ثم إعادة فحص ----------
        for amt, cat, d, tok in (
            (120, "أكل وشرب", "2026-10-05", father),
            (80, "مواصلات", "2026-10-20", father),
            (200, "أكل وشرب", "2026-11-10", father),
            (50, "أكل وشرب", "2026-11-12", kids),
        ):
            s, b = j("POST", f"{F}/expenses", token=tok,
                     body={"amount": amt, "category": cat, "date": d,
                           "walletId": "wallet-cash"})
            check(f"إضافة مصروف {amt} {cat} {d}: 201", s, 201)
        s, b = j("GET", f"{F}/analytics/trends?asOf={ASOF}", token=father)
        oct_m = b["months"][4]
        nov = b["months"][5]
        check("trends أكتوبر بعد المصاريف: total", oct_m["total"], 200)
        check("trends أكتوبر: expensesTotal", oct_m["expensesTotal"], 200)
        check("trends أكتوبر: أكل", oct_m["byCategory"]["أكل وشرب"], 120)
        check("trends أكتوبر: مواصلات", oct_m["byCategory"]["مواصلات"], 80)
        check("trends أكتوبر: hasData", (oct_m["hasData"], oct_m["note"]), (True, None))
        check("trends نوفمبر بعد المصاريف: total", nov["total"], 1220)
        check("trends نوفمبر: expensesTotal", nov["expensesTotal"], 250)
        check("trends نوفمبر: أكل", nov["byCategory"]["أكل وشرب"], 250)
        check("trends نوفمبر: مجموع byCategory = المصاريف",
              sum(nov["byCategory"].values()), nov["expensesTotal"])
        s, bm = j("GET", f"{F}/analytics/trends?asOf={ASOF}", token=mother)
        check("trends الأم نوفمبر بعد المصاريف: total", bm["months"][5]["total"], 1220)
        s, b = j("GET", f"{F}/analytics/forecast?asOf={ASOF}", token=father)
        check("forecast بعد المصاريف: spentSoFar", b["spentSoFar"], 250)
        check("forecast بعد المصاريف: dailyPace", b["dailyPace"], 10.0)
        check("forecast بعد المصاريف: projected", b["projectedFromPace"], 300)
        check("forecast بعد المصاريف: upcoming", b["upcomingObligations"], 970)
        check("forecast بعد المصاريف: total", b["forecastTotal"], 1270)
        check("forecast بعد المصاريف: note None", b["note"], None)
        s, bm = j("GET", f"{F}/analytics/forecast?asOf={ASOF}", token=mother)
        check("forecast الأم بعد المصاريف: total", bm["forecastTotal"], 1270)
        s, b = j("GET", f"{F}/analytics/insights?asOf={ASOF}", token=father)
        check("insights بعد المصاريف: windowTotal", b["windowTotal"], 1420)
        check("insights بعد المصاريف: عدد الرؤى", len(b["insights"]), 2)
        check("insights بعد المصاريف: أكبر نوع", b["insights"][0]["kind"], "top_obligation_type")
        check("insights بعد المصاريف: أكبر نوع amount", b["insights"][0]["amount"], 970)
        check("insights بعد المصاريف: أكبر نوع share", b["insights"][0]["sharePct"], 68)
        check("insights بعد المصاريف: أكبر تصنيف", b["insights"][1]["kind"], "top_expense_category")
        check("insights بعد المصاريف: أكبر تصنيف category", b["insights"][1]["category"], "أكل وشرب")
        check("insights بعد المصاريف: أكبر تصنيف amount", b["insights"][1]["amount"], 370)
        check("insights بعد المصاريف: أكبر تصنيف share", b["insights"][1]["sharePct"], 82)
        s, bm = j("GET", f"{F}/analytics/insights?asOf={ASOF}", token=mother)
        check("insights الأم بعد المصاريف: عدد الرؤى", len(bm["insights"]), 2)
        s, b = j("GET", f"{F}/analytics/compare?asOf={ASOF}", token=father)
        check("compare بعد المصاريف: current", b["current"]["total"], 1220)
        check("compare بعد المصاريف: previous", b["previous"]["total"], 200)
        check("compare بعد المصاريف: delta", b["delta"], 1020)
        check("compare بعد المصاريف: deltaPct", b["deltaPct"], 510)
        check("compare بعد المصاريف: note None", b["note"], None)
        s, bm = j("GET", f"{F}/analytics/compare?asOf={ASOF}", token=mother)
        check("compare الأم بعد المصاريف: deltaPct", bm["deltaPct"], 510)
        s, b = j("GET", f"{F}/analytics/compare?month=2026-10&asOf={ASOF}", token=father)
        check("compare أكتوبر بعد المصاريف: current", b["current"]["total"], 200)
        check("compare أكتوبر بعد المصاريف: previous", b["previous"]["total"], 0)
        check("compare أكتوبر بعد المصاريف: delta", b["delta"], 200)
        check("compare أكتوبر بعد المصاريف: deltaPct بلا نسبة", b["deltaPct"], None)

        # ---------- تحذير ميزانية (أخيراً — يغيّر أرقام نوفمبر) ----------
        s, b = j("POST", f"{F}/expenses", token=father,
                 body={"amount": 2150, "category": "أكل وشرب", "date": "2026-11-20",
                       "walletId": "wallet-cash"})
        check("إضافة مصروف تجاوز الحد: 201", s, 201)
        s, b = j("GET", f"{F}/analytics/insights?asOf={ASOF}", token=father)
        warns = [i for i in b["insights"] if i["kind"] == "budget_warning"]
        check("insights: تحذير ميزانية واحد", len(warns), 1)
        check("insights: تحذير التصنيف", warns[0]["category"], "أكل وشرب")
        check("insights: تحذير الحد", warns[0]["limit"], 2000)
        check("insights: تحذير المصروف", warns[0]["spent"], 2400)
        check("insights: تحذير النسبة", warns[0]["pct"], 120)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print(f"\nP3-6: {PASS} passed, {FAIL} failed")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()

