#!/usr/bin/env python3
# ============================================================
# P3-1 خطوة 3 — اختبار: الالتزامات + المصروفات + المحافظ (HTTP حقيقي على خادم محلي)
# يبني قاعدة اختبار مؤقتة من schema.sql + seed.sql، ويشغّل server.py
# على منفذ حر، ثم يجري الطلبات ويتحقق من الردود ومن القاعدة مباشرة
# (للمشتقات المخزنة/المحسوبة: التقدم مخزَّن؛ والمتبقي محسوب لا مخزَّن).
# التشغيل: python3 test-step3.py — يخرج 1 عند أي فشل.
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

os.environ.setdefault("IDEA07_TODAY", "2026-11-25")  # تثبيت «اليوم» للسيرفر — اختبار حتمي

HERE = os.path.dirname(os.path.abspath(__file__))
PASS = 0
FAIL = 0
PORT = 0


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
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode("utf-8"))


def login(member_id):
    s, b = req("POST", "/auth/login", body={"memberId": member_id})
    assert s == 200, f"login {member_id} failed: {b}"
    return b["token"]


def main():
    global PORT
    tmp = tempfile.mkdtemp(prefix="idea07-step3-")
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

        print("== obligations ==")
        s, b = req("GET", "/families/fam-1/obligations", father)
        check("list 14", s, 200)
        check("list count", len(b["obligations"]), 14)
        fridge = next(o for o in b["obligations"] if o["id"] == "fridge")
        check("fridge progress stored 66", fridge["progress"], 66)
        check("fridge not overdue", fridge["overdue"], False)
        school = next(o for o in b["obligations"] if o["id"] == "school")
        check("school 2/4", (school["paidCount"], school["totalCount"]), (2, 4))
        s, b = req("GET", "/families/fam-1/obligations?type=bill", father)
        check("filter bill 6", len(b["obligations"]), 6)
        s, b = req("GET", "/families/fam-1/obligations?type=installment", father)
        check("filter installment 3", len(b["obligations"]), 3)
        s, b = req("GET", "/families/fam-1/obligations?status=paid", father)
        check("filter paid 3", len(b["obligations"]), 3)
        s, b = req("GET", "/families/fam-1/obligations/fridge", father)
        check("get fridge", (s, b["obligation"]["amount"]), (200, 1200))
        s, b = req("GET", "/families/fam-1/obligations/nope", father)
        check("get unknown 404", s, 404)
        s, b = req("GET", "/families/fam-1/obligations", mother)
        check("mother list 13 (no private debt)", len(b["obligations"]), 13)
        check("mother list has no debt1", "debt1" in [o["id"] for o in b["obligations"]], False)
        s, b = req("GET", "/families/fam-1/obligations/debt1", mother)
        check("mother get private 404", s, 404)
        s, b = req("GET", "/families/fam-1/obligations", kids)
        check("kids list empty", b["obligations"], [])

        s, b = req("POST", "/families/fam-1/obligations", father, body={
            "type": "installment", "title": "قسط تلفزيون", "amount": 500,
            "paidCount": 0, "totalCount": 10, "dueDate": "2026-12-15"})
        check("create installment 201", s, 201)
        ob_new = b["obligation"]["id"]
        check("new progress 0", b["obligation"]["progress"], 0)
        check("new status active", b["obligation"]["status"], "active")
        s, b = req("POST", "/families/fam-1/obligations", father, body={"type": "installment", "amount": 500})
        check("create missing title 400", s, 400)
        s, b = req("POST", "/families/fam-1/obligations", father, body={"type": "nope", "title": "x", "amount": 1})
        check("create bad type 400", s, 400)
        s, b = req("POST", "/families/fam-1/obligations", father, body={"type": "bill", "title": "x", "amount": -5})
        check("create negative amount 400", s, 400)
        s, b = req("POST", "/families/fam-1/obligations", mother, body={"type": "bill", "title": "x", "amount": 1})
        check("create as mother 403", s, 403)

        s, b = req("PATCH", f"/families/fam-1/obligations/fridge", father, body={"paidCount": 9})
        check("patch paid 9 progress 75", (s, b["obligation"]["progress"]), (200, 75))
        check("patch paid keeps active", b["obligation"]["status"], "active")
        s, b = req("PATCH", f"/families/fam-1/obligations/{ob_new}", father, body={"title": "قسط تلفزيون جديد"})
        check("patch title", (s, b["obligation"]["title"]), (200, "قسط تلفزيون جديد"))
        s, b = req("PATCH", "/families/fam-1/obligations/fridge", father, body={})
        check("patch empty 400", s, 400)

        s, b = req("POST", "/families/fam-1/obligations/washer/mark-paid", father, body={})
        check("mark-paid washer 200", s, 200)
        check("washer paid 12/12", (b["obligation"]["paidCount"], b["obligation"]["totalCount"]), (12, 12))
        check("washer progress 100", b["obligation"]["progress"], 100)
        check("washer status paid", b["obligation"]["status"], "paid")
        check("washer freed entry", b["freed"] is not None and b["freed"]["amount"], 750)
        frow = conn.execute("SELECT amount, status, note FROM freed_money WHERE obligation_id = 'washer'").fetchone()
        check("freed in DB", (frow[0], frow[1], frow[2]), (750, "unallocated", None))
        s, b = req("POST", "/families/fam-1/obligations/washer/mark-paid", father, body={})
        check("mark-paid again 409", s, 409)
        s, b = req("POST", "/families/fam-1/obligations/water/mark-paid", father, body={})
        check("mark-paid bill water paid", (s, b["obligation"]["status"]), (200, "paid"))
        check("bill paidCount unchanged", b["obligation"]["paidCount"], 0)

        s, b = req("POST", "/families/fam-1/obligations/internet/skip", father, body={})
        check("skip internet", (s, b["obligation"]["status"]), (200, "skipped"))
        check("skip advances cycleMonth", b["obligation"]["cycleMonth"], "2027-01")
        check("skip advances due", b["obligation"]["dueDate"], "2027-01-02")
        check("skip no rollover", b["obligation"]["rolledOver"], 0)
        check("skip renewal record", (b["renewal"]["month"], b["renewal"]["amount"], b["renewal"]["status"]),
              ("2026-12", 400, "skipped"))
        s, b = req("GET", "/families/fam-1/obligations/internet/renewals", father)
        check("skip renewal in log", (s, len(b["renewals"]), b["renewals"][0]["cycleMonth"], b["renewals"][0]["amount"]),
              (200, 1, "2026-12", 400))
        s, b = req("POST", "/families/fam-1/obligations/internet/skip", father, body={})
        check("skip again 400", s, 400)
        s, b = req("POST", "/families/fam-1/obligations/fridge/skip", father, body={})
        check("skip installment 400", s, 400)
        s, b = req("POST", "/families/fam-1/obligations/water/skip", father, body={})
        check("skip paid 400", s, 400)
        # قاعدة (أ): التجديد في الشهر الجديد يبدأ الدورة مستحقة
        s, b = req("POST", "/families/fam-1/obligations/internet/renew", father, body={"asOf": "2027-01-05"})
        check("renew after skip flips active", (b["renewed"], b["obligation"]["status"]), (0, "active"))
        # حافة يناير: تخطي نوفمبر ثم تجديد في يناير بلا تجديد في ديسمبر —
        # ديسمبر تُغلق «مرحَّلة» لا «متخطَّاة» (التخطي استُهلك في نوفمبر)
        s, b = req("POST", "/families/fam-1/obligations", father, body={
            "type": "bill", "title": "فاتورة اختبار", "amount": 100,
            "dueDate": "2026-11-30", "cycleMonth": "2026-11"})
        edge_id = b["obligation"]["id"]
        s, b = req("POST", f"/families/fam-1/obligations/{edge_id}/skip", father, body={})
        check("edge skip", (s, b["obligation"]["cycleMonth"]), (200, "2026-12"))
        s, b = req("POST", f"/families/fam-1/obligations/{edge_id}/renew", father, body={"asOf": "2027-01-10"})
        check("edge renew 1", b["renewed"], 1)
        check("edge Dec rolled not skipped", (b["renewals"][0]["month"], b["renewals"][0]["status"]),
              ("2026-12", "rolled"))
        check("edge rolledOver 100", b["obligation"]["rolledOver"], 100)
        check("edge cycleMonth 2027-01", b["obligation"]["cycleMonth"], "2027-01")
        s, b = req("GET", f"/families/fam-1/obligations/{edge_id}/renewals", father)
        check("edge renewals 2", len(b["renewals"]), 2)

        # renew: elec cycleMonth 2026-10 (unpaid) -> one rolled cycle to 2026-11
        conn.execute("UPDATE obligations SET cycle_month = '2026-10' WHERE id = 'elec'")
        conn.commit()
        s, b = req("POST", "/families/fam-1/obligations/elec/renew", father, body={"asOf": "2026-11-25"})
        check("renew elec 200", s, 200)
        check("renewed 1", b["renewed"], 1)
        check("renewal record", (b["renewals"][0]["month"], b["renewals"][0]["amount"], b["renewals"][0]["status"]),
              ("2026-10", 850, "rolled"))
        check("elec cycleMonth 2026-11", b["obligation"]["cycleMonth"], "2026-11")
        check("elec rolledOver 850", b["obligation"]["rolledOver"], 850)
        check("elec due advanced", b["obligation"]["dueDate"], "2026-11-28")
        s, b = req("GET", "/families/fam-1/obligations/elec/renewals", father)
        check("renewals list 1", (s, len(b["renewals"])), (200, 1))
        check("renewals row", (b["renewals"][0]["cycleMonth"], b["renewals"][0]["amount"]), ("2026-10", 850))
        s, b = req("POST", "/families/fam-1/obligations/internet/renew", father, body={"asOf": "2026-11-25"})
        check("renew current 0", b["renewed"], 0)
        s, b = req("POST", "/families/fam-1/obligations/fridge/renew", father, body={})
        check("renew installment 400", s, 400)

        s, b = req("DELETE", f"/families/fam-1/obligations/{ob_new}", father)
        check("delete new installment", (s, b["deleted"]), (200, True))
        check("delete freed note deleted", b["freed"] is not None and b["freed"]["note"], "deleted")
        s, b = req("GET", f"/families/fam-1/obligations/{ob_new}", father)
        check("deleted gone 404", s, 404)
        s, b = req("DELETE", "/families/fam-1/obligations/fridge", mother)
        check("delete as mother 403", s, 403)
        s, b = req("DELETE", "/families/fam-1/obligations/gamaya", father)
        check("delete gamaya", s, 200)
        check("gamaya rounds gone", conn.execute("SELECT COUNT(*) FROM gameya_rounds WHERE obligation_id = 'gamaya'").fetchone()[0], 0)
        check("gamaya members gone", conn.execute("SELECT COUNT(*) FROM gameya_members").fetchone()[0], 0)

        # remaining is computed, not stored: salary - reserved still 10,650 after mark-paid
        row = conn.execute("SELECT salary, reserved FROM family_settings WHERE family_id = 'fam-1'").fetchone()
        check("remaining computed 10650", row[0] - row[1], 10650)

        print("== wallets ==")
        s, b = req("GET", "/families/fam-1/wallets", father)
        check("wallets 3", (s, len(b["wallets"])), (200, 3))
        check("wallets total 10650", b["total"], 10650)
        s, b = req("POST", "/families/fam-1/wallets", father, body={"name": "جيب", "balance": 500})
        check("create wallet 201", s, 201)
        pocket = b["wallet"]["id"]
        s, b = req("GET", "/families/fam-1/wallets", father)
        check("total after create 11150", b["total"], 11150)
        s, b = req("PATCH", f"/families/fam-1/wallets/{pocket}", father, body={"name": "جيب السفر"})
        check("rename wallet", (s, b["wallet"]["name"]), (200, "جيب السفر"))
        s, b = req("POST", "/families/fam-1/wallets/transfer", father,
                   body={"fromId": "wallet-cash", "toId": "wallet-bank", "amount": 500, "date": "2026-11-25"})
        check("transfer 201", s, 201)
        check("transfer cash 1500", b["fromWallet"]["balance"], 1500)
        check("transfer bank 6500", b["toWallet"]["balance"], 6500)
        s, b = req("GET", "/families/fam-1/wallets/transfers", father)
        check("transfers list 1", len(b["transfers"]), 1)
        s, b = req("POST", "/families/fam-1/wallets/transfer", father,
                   body={"fromId": "wallet-cash", "toId": "wallet-cash", "amount": 10})
        check("transfer same wallet 400", s, 400)
        s, b = req("POST", "/families/fam-1/wallets/transfer", father,
                   body={"fromId": "wallet-cash", "toId": "wallet-bank", "amount": 0})
        check("transfer zero 400", s, 400)
        s, b = req("POST", "/families/fam-1/wallets/transfer", father,
                   body={"fromId": "wallet-cash", "toId": "nope", "amount": 10})
        check("transfer unknown 404", s, 404)
        s, b = req("POST", "/families/fam-1/wallets", mother, body={"name": "x"})
        check("create wallet as mother 403", s, 403)
        s, b = req("POST", "/families/fam-1/wallets/transfer", mother,
                   body={"fromId": "wallet-cash", "toId": "wallet-bank", "amount": 10})
        check("transfer as mother 403", s, 403)
        s, b = req("DELETE", f"/families/fam-1/wallets/{pocket}", father)
        check("delete wallet with balance 409", s, 409)
        # cash now: balance 1500 + has a transfer -> drain it, then the transfers guard fires
        s, b = req("POST", "/families/fam-1/wallets/transfer", father,
                   body={"fromId": "wallet-cash", "toId": "wallet-bank", "amount": 1500})
        check("drain cash", b["fromWallet"]["balance"], 0)
        s, b = req("DELETE", "/families/fam-1/wallets/wallet-cash", father)
        check("delete wallet with transfers 409", s, 409)
        s, b = req("POST", "/families/fam-1/wallets", father, body={"name": "فارغة", "balance": 0})
        empty_w = b["wallet"]["id"]
        s, b = req("DELETE", f"/families/fam-1/wallets/{empty_w}", father)
        check("delete empty wallet 200", s, 200)

        print("== expenses ==")
        s, b = req("GET", "/families/fam-1/expenses", father)
        check("expenses empty", (s, b["expenses"]), (200, []))
        s, b = req("POST", "/families/fam-1/expenses", father,
                   body={"amount": 120, "category": "أكل وشرب", "date": "2026-11-25", "walletId": "wallet-cash"})
        check("create expense 201", s, 201)
        check("cash balance -120", b["wallet"]["balance"], -120)
        check("negative balance warning", b["warning"], "رصيد المحفظة سالب")
        s, b = req("POST", "/families/fam-1/expenses", father,
                   body={"amount": 120, "category": "أكل وشرب", "date": "2026-11-25"})
        check("expense defaults to last wallet", b["wallet"]["id"], "wallet-cash")
        check("cash balance -240", b["wallet"]["balance"], -240)
        s, b = req("POST", "/families/fam-1/expenses", father,
                   body={"amount": 0, "category": "أكل وشرب"})
        check("expense zero 400", s, 400)
        s, b = req("POST", "/families/fam-1/expenses", father,
                   body={"amount": 10, "category": "لا شيء"})
        check("expense bad category 400", s, 400)
        s, b = req("POST", "/families/fam-1/expenses", father,
                   body={"amount": 10, "category": "بيت", "walletId": "nope"})
        check("expense unknown wallet 404", s, 404)
        s, b = req("POST", "/families/fam-1/expenses", mother,
                   body={"amount": 50, "category": "بيت", "date": "2026-11-25", "walletId": "wallet-bank"})
        check("expense as mother 201", (s, b["expense"]["userId"]), (201, "mother"))
        s, b = req("POST", "/families/fam-1/expenses", kids,
                   body={"amount": 30, "category": "ترفيه", "date": "2026-11-25", "walletId": "wallet-bank"})
        check("expense as kids 201", (s, b["expense"]["userId"]), (201, "kids"))
        s, b = req("GET", "/families/fam-1/expenses?category=أكل وشرب", father)
        check("filter category 2", len(b["expenses"]), 2)
        s, b = req("GET", "/families/fam-1/expenses", kids)
        check("kids see only own", len(b["expenses"]), 1)
        s, b = req("GET", "/families/fam-1/expenses", mother)
        check("mother sees all", len(b["expenses"]), 4)
        # expenses guard on delete: wallet with balance 0 but expenses
        s, b = req("POST", "/families/fam-1/wallets", father, body={"name": "مصاريف", "balance": 0})
        guard_w = b["wallet"]["id"]
        s, b = req("POST", "/families/fam-1/expenses", father,
                   body={"amount": 100, "category": "بيت", "walletId": guard_w})
        s, b = req("POST", "/families/fam-1/wallets/transfer", father,
                   body={"fromId": "wallet-bank", "toId": guard_w, "amount": 100})
        check("guard wallet back to 0", b["toWallet"]["balance"], 0)
        s, b = req("DELETE", f"/families/fam-1/wallets/{guard_w}", father)
        check("delete wallet with expenses 409", s, 409)

        print("== parsers ==")
        s, b = req("POST", "/families/fam-1/expenses/voice", father, body={"text": "صرفت 120 جنيه على القهوة"})
        check("voice 120 food", (s, b["amount"], b["category"]), (200, 120, "أكل وشرب"))
        s, b = req("POST", "/families/fam-1/expenses/voice", father, body={"text": "اشتريت بيتزا"})
        check("voice pizza food", b["category"], "أكل وشرب")
        s, b = req("POST", "/families/fam-1/expenses/voice", father, body={"text": "بنت"})
        check("voice بنت no category (minor 6)", b["category"], None)
        s, b = req("POST", "/families/fam-1/expenses/voice", father, body={"text": "صرفت ٥٠ جنيه مواصلات"})
        check("voice eastern digits", (b["amount"], b["category"]), (50, "مواصلات"))
        s, b = req("POST", "/families/fam-1/expenses/receipt", father, body={"text": "الإجمالي: 250 جنيه\n2026-11-20"})
        check("receipt total+iso date", (s, b["amount"], b["dateISO"]), (200, 250, "2026-11-20"))
        s, b = req("POST", "/families/fam-1/expenses/receipt", father, body={"text": "اتصل على 0223456789 الإجمالي 150"})
        check("receipt phone excluded (minor 7)", b["amount"], 150)
        s, b = req("POST", "/families/fam-1/expenses/receipt", father, body={"text": "المجموع 300"})
        check("receipt max", b["amount"], 300)
        s, b = req("POST", "/families/fam-1/expenses/sms", father,
                   body={"text": "تم خصم 120 جنيه من بطاقتك البنك الأهلي في كارفور"})
        check("sms NBE", (s, b["amount"], b["merchant"], b["category"], b["bank"]),
              (200, 120, "كارفور", "أكل وشرب", "البنك الأهلي المصري"))
        s, b = req("POST", "/families/fam-1/expenses/sms", father,
                   body={"text": "تم خصم 300 جنيه من بطاقة بنك مصر في سبينس"})
        check("sms Misr", (b["amount"], b["merchant"], b["bank"]), (300, "سبينس", "بنك مصر"))
        s, b = req("POST", "/families/fam-1/expenses/sms", father,
                   body={"text": "تم خصم 180 جنيه من بطاقة CIB في أوسكار"})
        check("sms CIB", (b["amount"], b["merchant"], b["bank"]), (180, "أوسكار", "CIB"))
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
    print(f"TEST STEP 3: {PASS} passed, {FAIL} failed")
    return 1 if FAIL else 0


if __name__ == "__main__":
    sys.exit(main())

