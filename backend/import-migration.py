#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
مصاريف العيلة والفواتير — الترحيل من localStorage إلى السيرفر (P3-1 خطوة 6).

سكربت لمرة واحدة (dev-only) — يقرأ نسخة JSON الاحتياطية (P2-18) ويكتبها
في قاعدة التطوير المحلية (SQLite) — بلا نهاية API جديدة على السيرفر
(العقود بلا نهاية ترحيل؛ والتبديل نفسه خارج هذه الخطوة — انظر «التبديل» أدناه).

الاستخدام:
    python3 import-migration.py --db <مسار قاعدة البيانات> --export <ملف JSON>
        [--expect <ملف JSON بالإجماليات المتوقعة>] [--dry-run]

الخطوات (حسب migration-plan.md §2):
    1. قراءة الملف والتحقق من الصيغة (version = 1؛ والحقول الإلزامية:
       salary وreserved وobligations وwallets) — أي خلل يرفض الاستيراد
       برسالة واضحة، بلا كتابة جزئية.
    2. حساب إجماليات «قبل» من الملف ومقارنتها بالإجماليات المتوقعة
       (الافتراضي: الأرقام المعتمدة لبذرة العرض — انظر EXPECTED؛
       و--expect يبدّلها لتصدير آخر) — أي فرق يوقف الترحيل قبل الكتابة.
    3. التحويل حسب schema.md §3 + قاعدة رأس seed.sql (تواريخ عربية ←
       حقيقية؛ والحالات due ← active؛ والتقدم مخزَّن كما هو).
    4. الكتابة في معاملة واحدة (كل شيء أو لا شيء) — بالترتيب الذي
       تفرضه المفاتيح الخارجية (العائلات ← الأعضاء ← المحافظ ←
       الإعدادات ← الالتزامات ← الباقي).
    5. التحقق «بعد» بإعادة قراءة الإجماليات من القاعدة ومقارنتها
       بإجماليات «قبل» — أي فرق يلغي الكتابة كلها (تراجع).
    6. طباعة تقرير الترحيل (صفوف كل جدول + الإجماليات قبل/بعد +
       كل حقل بلا مقابل — لا يُسكت عنه).

البوابات:
    - بذرة العرض فقط — بلا بيانات حقيقية (قبل P3-3).
    - قاعدة الهدف يجب أن تكون فارغة (بلا صفوف عائلات) — الاستيراد
      مرتين مرفوض (يمنع التكرار).
    - localStorage لا تُمسح هنا أبداً — التبديل (مصدر البيانات
      localStorage ← السيرفر) خارج هذه الخطوة (P2-5)؛ وهذا السكربت
      يملأ قاعدة التطوير فقط ويتحقق منها.

قرارات التنفيذ (موثقة — للمراجعة البصرية):
    1. الشكل: سكربت لمرة واحدة لا نهاية API — لأن الترحيل عملية
       تطوير لمرة واحدة، والعقود بلا نهاية ترحيل (فيها POST
       /backup/restore فقط — وهي P2-5 خطوة 7 لا هذه الخطوة)؛ فإضافة
       نهاية دائمة كانت سطحاً زائداً بلا عقد.
    2. الإجماليات المتوقعة افتراضياً = الأرقام المعتمدة لبذرة العرض
       (migration-plan §2 خطوة 4 تذكرها حرفياً كقيم الفحص)؛ و--expect
       يبدّلها لتصدير آخر — فالسكربت عام، والافتراضي للعرض.
    3. التواريخ العربية بنفس قاعدة رأس seed.sql (سنة 2026؛ وشهر
       عربي ← رقم) — لا محلل جديد؛ والترحيل الكامل عبر parseDue
       هو P3-3. و«مدفوعة»/«مدفوع» ← due_date NULL. و«يتجدد
       5 ديسمبر» ← 2026-12-05. وبلا تحويل هجري (migration-plan §5).
    4. due_day = يوم الاستحقاق إن كان النوع (bill/subscription/
       rent/gamaya) وله تاريخ، وإلا NULL — مطابقةً للبذرة حرفياً.
    5. families.name = data.title حرفياً (حسب schema.md §3) —
       وهو «مصاريف العيلة والفواتير»، ويختلف عن اسم العرض في
       seed.sql («عيلة أبو كريم») — التعيين هو الحاكم لا البذرة.
    6. frequency = 'monthly' لكل الالتزامات (المخزن لا يحمل
       frequency؛ والبذرة تضبطها 'monthly' للكل).
    7. user_id = 'father' لكل الالتزامات (المخزن بلا مالك لكل
       التزام؛ والبذرة تضبطها 'father' للكل).
    8. created_at لكل الصفوف = exportedAt (ISO ← 'YYYY-MM-DD
       HH:MM:SS') — فبذرة العرض (exportedAt = 2026-11-25)
       تطابق created_at في seed.sql حرفياً.
    9. ميزانيات: budgets{} كائن بلا معرفات — والمعرفات في البذرة
       ('budget-food'...) مشتقة من التصنيف عبر تعيين موثق للتصنيفات
       الستة؛ وتصنيف غير معروف ← 'budget-' + التصنيف نفسه.
    10. quickAdd: بلا عمود في المخطط (تعيين schema.md §3 يقول
        «family_settings (JSON)» بلا عمود يستقبله؛ والبذرة لا تخزن
        شيئاً له) — فيُسقط ويُسجَّل في التقرير (انحراف موثق عن
        جدول المطابقة). وquickAdd.wallet يُسقط أيضاً (حقل ميت).
    11. ملاحظة عنصر الذهب (gold.items[].note): بلا عمود في
        gold_holdings — تُسقط وتُسجَّل في التقرير.
    12. معاملة الذهب: holding_id تُستنتج بمطابقة (name + karat)
        مع عنصر مهاجر، وإلا NULL.
    13. سجل تجديد: renewed_at = أول يوم في الشهر التالي لدورة
        السجل (مطابقةً لاتفاقية renew في server.py)؛ وحالة السجل
        (paid/skipped/rolled) بلا عمود — تُسقط وتُسجَّل.
    14. قبض الجمعية: amount = المستلم (per step-4 decision 8)؛
        وexpected تُستنتج (amount + shortfall) فلا تُخزَّن؛
        وreceivableId بلا عمود — تُسقط وتُسجَّل.
    15. pinLockedUntil: 0 ← NULL؛ وقيمة غير صفر (epoch بالمللي
        ثانية) ← ISO UTC (مطابقةً لصيغة server.py).
    16. lastMonth.month العربي («أكتوبر 2026») ← 'YYYY-MM'.
    17. المحفزات الـ72 تُصدر الكتابة تلقائياً في sync_meta
        (الاستيراد كتابة عادية)؛ وsync_conflicts يبقى فارغاً
        (بلا تعارض في استيراد جديد).
    18. ترتيب الكتابة يخالف ترتيب migration-plan §2 خطوة 5 في
        نقطة واحدة: family_settings بعد wallets لا قبلها — لأن
        last_wallet_id مفتاح خارجي إلى wallets (والا فشل الإدراج).
    19. (خطوة 7 — إصلاح الملاحظة المنخفضة من حكم خطوة 6): استدعاء
        unknown() لكل مجموعة بلا استثناء — فالتسجيل الجزئي (المستوى
        الأعلى + الأعضاء + المحافظ + الالتزامات + الأهداف فقط) كان
        يُسقط بصمت أي حقل غريب في الذهب/التحويلات/المستحقات/
        الموسمية/الطلبات/سجل التسليم/الزكاة/خطة الديون/المحرر/
        SMS/الشهر الماضي/أعضاء الجمعية وقبضها وسجل أدوارها.
"""

import argparse
import json
import sqlite3
import sys
from datetime import datetime, timezone

AR_MONTHS = {
    "يناير": 1, "فبراير": 2, "مارس": 3, "أبريل": 4, "مايو": 5, "يونيو": 6,
    "يوليو": 7, "أغسطس": 8, "سبتمبر": 9, "أكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12,
}
# الأرقام المعتمدة لبذرة العرض (migration-plan §2 خطوة 4 — قيم الفحص حرفياً).
EXPECTED = {
    "salary": 25000,
    "reserved": 14350,
    "remaining": 10650,
    "installments_monthly": 6350,
    "installments_remaining": 18850,
    "bills": 1895,
    "wallets": 10650,
    "progress": {"fridge": 66, "mobile": 30, "washer": 92, "school": 50},
}
KINDS = ("installment", "bill", "school", "subscription", "gamaya", "debt", "rent")
ROLES = ("father", "mother", "kids")
PERMISSIONS = ("all", "shared", "envelope")
CATEGORIES = ("أكل وشرب", "مواصلات", "بيت", "مدارس", "صحة", "ترفيه")
# معرفات الميزانيات في البذرة — تعيين موثق للتصنيفات الستة (قرار 9).
BUDGET_IDS = {
    "أكل وشرب": "budget-food", "مواصلات": "budget-transport", "بيت": "budget-home",
    "مدارس": "budget-school", "صحة": "budget-health", "ترفيه": "budget-fun",
}
DUE_DAY_KINDS = ("bill", "subscription", "rent", "gamaya")


class MigrationError(Exception):
    pass


def parse_due(s):
    """«1 ديسمبر» ← '2026-12-01'؛ و«يتجدد 5 ديسمبر» ← '2026-12-05'؛
    و«مدفوعة»/«مدفوع» ← None؛ وISO ← كما هو؛ وNone/'' ← None.
    (قاعدة رأس seed.sql — سنة 2026؛ وبلا تحويل هجري.)"""
    if s is None:
        return None
    s = str(s).strip()
    if not s or s in ("مدفوعة", "مدفوع"):
        return None
    if s.startswith("يتجدد "):
        s = s[len("يتجدد "):].strip()
    if len(s) == 10 and s[4] == "-" and s[7] == "-":
        return s  # ISO كما هو
    parts = s.split()
    if len(parts) == 2 and parts[0].isdigit() and parts[1] in AR_MONTHS:
        return "2026-%02d-%02d" % (AR_MONTHS[parts[1]], int(parts[0]))
    raise MigrationError("تاريخ استحقاق غير معروف الصيغة: %r" % s)


def parse_month_year(s):
    """«أكتوبر 2026» ← '2026-10'؛ و'YYYY-MM' ← كما هو."""
    if s is None:
        return None
    s = str(s).strip()
    if len(s) == 7 and s[4] == "-":
        return s
    parts = s.split()
    if len(parts) == 2 and parts[0] in AR_MONTHS and parts[1].isdigit():
        return "%s-%02d" % (parts[1], AR_MONTHS[parts[0]])
    raise MigrationError("شهر غير معروف الصيغة: %r" % s)


def iso_to_ts(s):
    """'2026-11-25T00:00:00.000Z' ← '2026-11-25 00:00:00'."""
    if s is None:
        return "2026-11-25 00:00:00"
    dt = datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def epoch_ms_to_ts(ms):
    """مللي ثانية epoch ← ISO UTC؛ و0/None ← None."""
    if not ms:
        return None
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def as_int(v, what):
    if isinstance(v, bool) or not isinstance(v, int):
        raise MigrationError("%s يجب أن يكون عدداً صحيحاً — got %r" % (what, v))
    return v


def nonneg_int(v, what):
    v = as_int(v, what)
    if v < 0:
        raise MigrationError("%s سالب — got %r" % (what, v))
    return v


class Importer:
    def __init__(self, conn, export, expected, created_at):
        self.conn = conn
        self.data = export["data"]
        self.expected = expected
        self.created_at = created_at
        self.unmatched = []  # (path, reason)
        self.counts = {}

    def skip(self, path, reason):
        self.unmatched.append((path, reason))

    def unknown(self, rec, known, path):
        """أي حقل في السجل بلا مقابل — يُسجَّل لا يُسكت عنه."""
        for k in rec:
            if k not in known:
                self.skip("%s.%s" % (path, k), "حقل غير معروف — بلا مقابل في المخطط")

    # ---------- التحقق من الصيغة (خطوة 2) ----------
    def validate_format(self, export):
        if not isinstance(export, dict):
            raise MigrationError("ملف التصدير ليس كائن JSON")
        if export.get("version") != 1:
            raise MigrationError("إصدار غير مدعوم: %r (المدعوم 1)" % (export.get("version"),))
        if not isinstance(export.get("data"), dict):
            raise MigrationError("الملف بلا data")
        d = self.data
        for f in ("salary", "reserved", "obligations", "wallets"):
            if f not in d:
                raise MigrationError("حقل إلزامي ناقص: data.%s" % f)
        if not isinstance(d["obligations"], list) or not isinstance(d["wallets"], list):
            raise MigrationError("obligations/wallets يجب أن تكونا قائمتين")

    # ---------- إجماليات «قبل» (خطوة 4) ----------
    def totals_before(self):
        d = self.data
        salary = nonneg_int(d["salary"], "salary")
        reserved = nonneg_int(d["reserved"], "reserved")
        inst_m = 0
        inst_r = 0
        bills = 0
        progress = {}
        for o in d["obligations"]:
            self._validate_obligation(o)
            if o["kind"] in ("installment", "school"):
                m = nonneg_int(o.get("monthly", o.get("amount")), "monthly of %s" % o.get("id"))
                inst_m += m
                inst_r += (nonneg_int(o.get("total", 0), "total") - nonneg_int(o.get("paid", 0), "paid")) * m
                if o.get("progress") is not None:
                    progress[o["id"]] = nonneg_int(o["progress"], "progress")
            elif o["kind"] == "bill":
                bills += nonneg_int(o.get("amount", 0), "amount of %s" % o.get("id"))
        wallets = sum(nonneg_int(w.get("balance", 0), "balance of %s" % w.get("id")) for w in d["wallets"])
        return {
            "salary": salary, "reserved": reserved, "remaining": salary - reserved,
            "installments_monthly": inst_m, "installments_remaining": inst_r,
            "bills": bills, "wallets": wallets, "progress": progress,
        }

    def _validate_obligation(self, o):
        if not isinstance(o, dict) or not o.get("id"):
            raise MigrationError("التزام بلا id: %r" % (o,))
        if o.get("kind") not in KINDS:
            raise MigrationError("نوع التزام غير معروف: %r (id=%s)" % (o.get("kind"), o.get("id")))
        if not o.get("name"):
            raise MigrationError("التزام بلا name: %s" % o.get("id"))

    def check_expected(self, before):
        for k in ("salary", "reserved", "remaining", "installments_monthly",
                  "installments_remaining", "bills", "wallets"):
            if before[k] != self.expected[k]:
                raise MigrationError(
                    "إجمالي قبل الترحيل لا يطابق المتوقع: %s = %s (المتوقع %s) — الترحيل متوقف قبل الكتابة"
                    % (k, before[k], self.expected[k]))
        exp_p = self.expected.get("progress", {})
        for oid, p in exp_p.items():
            if before["progress"].get(oid) != p:
                raise MigrationError(
                    "التقدم المخزن لا يطابق المتوقع: %s = %s (المتوقع %s) — الترحيل متوقف قبل الكتابة"
                    % (oid, before["progress"].get(oid), p))

    # ---------- التحويل والكتابة (خطوات 3 + 5) ----------
    def run(self):
        c = self.conn.cursor()
        d = self.data
        fam = "fam-1"
        # العائلة + الأعضاء + المحافظ أولاً (المفاتيح الخارجية).
        c.execute("INSERT INTO families (id, name, created_at) VALUES (?, ?, ?)",
                  (fam, d.get("title", ""), self.created_at))
        users = {}
        for m in d.get("members", []):
            self.unknown(m, {"id", "name", "role", "permission", "income", "allowanceWeekly", "note"},
                         "members[%s]" % m.get("id"))
            if m.get("role") not in ROLES:
                raise MigrationError("دور عضو غير معروف: %r" % (m.get("role"),))
            if m.get("permission") not in PERMISSIONS:
                raise MigrationError("صلاحية غير معروفة: %r" % (m.get("permission"),))
            c.execute(
                "INSERT INTO users (id, family_id, name, role, permissions, income,"
                " allowance_weekly, note, pin_hash, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (m["id"], fam, m.get("name", ""), m["role"], json.dumps(m.get("permission", "shared")),
                 nonneg_int(m.get("income", 0), "income"), nonneg_int(m.get("allowanceWeekly", 0), "allowanceWeekly"),
                 m.get("note"), None, self.created_at))
            users[m["id"]] = m
            users[m.get("name", "")] = m
        wallets = {}
        for w in d["wallets"]:
            self.unknown(w, {"id", "name", "balance"}, "wallets[%s]" % w.get("id"))
            c.execute("INSERT INTO wallets (id, family_id, name, balance, created_at) VALUES (?,?,?,?,?)",
                      (w["id"], fam, w.get("name", ""), nonneg_int(w.get("balance", 0), "balance"),
                       self.created_at))
            wallets[w["id"]] = w
        # الإعدادات (بعد المحافظ — last_wallet_id مفتاح خارجي).
        s = d.get("settings", {})
        sec = d.get("security", {})
        ke = d.get("kidsEnvelope", {})
        c.execute(
            "INSERT INTO family_settings (family_id, salary, reserved, weekly_base, current_month,"
            " greeting, currency, language, budget_warn_pct, reminder_days, payday, onboarded,"
            " whatsapp_number, whatsapp_group, kids_envelope_weekly, last_wallet_id,"
            " pin_hash, pin_failures, pin_locked_until) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (fam, nonneg_int(d["salary"], "salary"), nonneg_int(d["reserved"], "reserved"),
             nonneg_int(d.get("weeklyBase", 0), "weeklyBase"), d.get("month"),
             d.get("greeting"), s.get("currency"), s.get("language"),
             nonneg_int(s.get("budgetWarnPct", 80), "budgetWarnPct"),
             json.dumps(s.get("reminderDays", [7, 3, 1])),
             nonneg_int(s.get("payday", 25), "payday"), 1 if s.get("onboarded") else 0,
             s.get("whatsappNumber", ""), s.get("whatsappGroup", ""),
             nonneg_int(ke.get("weekly", 0), "kidsEnvelope.weekly"), d.get("lastWalletId"),
             sec.get("pinHash"), nonneg_int(sec.get("pinFailures", 0), "pinFailures"),
             epoch_ms_to_ts(sec.get("pinLockedUntil"))))
        # الالتزامات + الجمعية.
        for o in d["obligations"]:
            self._insert_obligation(c, fam, o, users)
        # باقي المجموعات.
        self._insert_budgets(c, fam)
        self._insert_goals(c, fam)
        self._insert_gold(c, fam)
        self._insert_expenses(c, fam, wallets)
        self._insert_transfers(c, fam, wallets)
        self._insert_receivables(c, fam)
        self._insert_seasonal(c, fam)
        self._insert_requests(c, fam)
        self._insert_delivery_log(c, fam)
        self._insert_zakat(c, fam)
        self._insert_debt_plan(c, fam)
        self._insert_freed(c, fam)
        self._insert_sms_log(c, fam)
        self._insert_last_month(c, fam)
        self._count_all(c)
        # حقول بلا مقابل — تُسجَّل لا تُسكت عنها.
        for path, reason in (
            ("version", "إصدار المخزن المحلي — لا يُرحَّل (يُستبدل بإصدار المخطط)"),
            ("versionNote", "ملاحظة عرض — لا تُرحَّل"),
            ("dashboardUpcoming", "مشتق من الالتزامات — لا يُرحَّل"),
            ("kidsEnvelope.note", "تسمية ثابتة — لا تُرحَّل كبيانات"),
            ("role", "جلسة (المستخدم النشط) — يحددها تسجيل الدخول"),
            ("currentMember", "جلسة (المستخدم النشط) — يحددها تسجيل الدخول"),
            ("quickAdd", "إعدادات واجهة (إضافة سريعة) — بلا عمود في المخطط؛ والبذرة لا تخزن شيئاً لها"),
            ("quickAdd.wallet", "حقل بذرة ميت — يُسقط (ملاحظة التلميع (د))"),
            ("security.lastBackupAt", "مشتق — بلا صف backups في البذرة"),
        ):
            self.skip("data." + path, reason)

    def _insert_obligation(self, c, fam, o, users):
        self.unknown(o, {"id", "kind", "name", "entity", "monthly", "amount", "paid", "total",
                         "progress", "due", "status", "icon", "renewals", "autoRenew",
                         "cycleMonth", "rolledOver", "private", "interestRate", "last",
                         "child", "term", "bus", "uniform", "toWhom", "repay", "renewal",
                         "alertBefore", "round", "turn", "received", "members", "payouts",
                         "turnLog"}, "obligations[%s]" % o.get("id"))
        kind = o["kind"]
        if kind == "gamaya":
            amount = o.get("round")  # مبلغ الدور — بلا monthly/amount
        elif kind in ("installment", "school"):
            amount = o.get("monthly", o.get("amount"))
        else:
            amount = o.get("amount")
        amount = nonneg_int(amount, "amount of %s" % o["id"])
        due = parse_due(o.get("due"))
        due_day = None
        if kind in DUE_DAY_KINDS and due is not None:
            due_day = int(due[8:10])
        status = {"due": "active", "paid": "paid"}.get(o.get("status"), o.get("status"))
        if status not in ("active", "paid", "skipped", "paused"):
            raise MigrationError("حالة التزام غير معروفة: %r (%s)" % (o.get("status"), o["id"]))
        details = {}
        for f in ("renewal", "alertBefore", "child", "term", "bus", "uniform",
                  "toWhom", "repay", "last", "round", "turn", "received"):
            if f in o:
                details[f] = o[f]
        c.execute(
            "INSERT INTO obligations (id, family_id, user_id, type, title, amount, entity,"
            " due_date, due_day, frequency, start_date, end_date, paid_count, total_count,"
            " progress, status, auto_renew, cycle_month, rolled_over, private, interest_rate,"
            " icon, details, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (o["id"], fam, "father", kind, o.get("name", ""), amount, o.get("entity"),
             due, due_day, "monthly", None, None,
             nonneg_int(o.get("paid", 0), "paid"), nonneg_int(o.get("total", 0), "total"),
             o.get("progress"), status, 1 if o.get("autoRenew") else 0,
             o.get("cycleMonth"), nonneg_int(o.get("rolledOver", 0), "rolledOver"),
             1 if o.get("private") else 0, o.get("interestRate"), o.get("icon"),
             json.dumps(details, ensure_ascii=False), self.created_at))
        for r in o.get("renewals", []) or []:
            self.unknown(r, {"month", "cycle_month", "amount", "status"},
                         "obligations[%s].renewals[]" % o["id"])
            cm = r.get("month") or r.get("cycle_month")
            if not cm:
                raise MigrationError("سجل تجديد بلا شهر: %s" % o["id"])
            y, m = int(cm[:4]), int(cm[5:7])
            ny, nm = (y + 1, 1) if m == 12 else (y, m + 1)
            c.execute(
                "INSERT INTO obligation_renewals (id, obligation_id, cycle_month, amount, renewed_at)"
                " VALUES (?,?,?,?,?)",
                ("%s-%s" % (o["id"], cm), o["id"], cm,
                 nonneg_int(r.get("amount", 0), "renewal amount"), "%04d-%02d-01" % (ny, nm)))
            if "status" in r:
                self.skip("obligations[%s].renewals[].status" % o["id"],
                          "بلا عمود في obligation_renewals — تُستنتج من حالة دورة الالتزام")
        if kind == "gamaya":
            self._insert_gamaya(c, fam, o, users)

    def _insert_gamaya(self, c, fam, o, users):
        round_id = "%s-round-1" % o["id"]
        members = o.get("members", []) or []
        turn1 = next((m for m in members if m.get("turn") == 1), None)
        turn_user = None
        if turn1:
            u = users.get(turn1.get("name"))
            turn_user = u["id"] if u else None
        turn_month = None
        if o.get("turn"):
            turn_month = parse_due(o.get("turn"))[:7]  # «15 ديسمبر» ← '2026-12'
        if turn_month is None and o.get("due"):
            turn_month = parse_due(o.get("due"))[:7]
        c.execute(
            "INSERT INTO gameya_rounds (id, family_id, obligation_id, name, monthly_amount,"
            " current_turn_user_id, turn_month, status) VALUES (?,?,?,?,?,?,?,?)",
            (round_id, fam, o["id"], o.get("name", ""), nonneg_int(o.get("round", 0), "round"),
             turn_user, turn_month, "active"))
        member_ids = {}
        for m in members:
            self.unknown(m, {"name", "turn"}, "obligations[%s].members[%s]" % (o["id"], m.get("turn")))
            mid = "%s-m%s" % (o["id"], m.get("turn"))
            u = users.get(m.get("name"))
            c.execute(
                "INSERT INTO gameya_members (id, round_id, user_id, member_name, turn_order,"
                " paid_this_month) VALUES (?,?,?,?,?,?)",
                (mid, round_id, u["id"] if u else None, m.get("name"), m.get("turn"), 0))
            member_ids[m.get("name")] = mid
        for i, p in enumerate(o.get("payouts", []) or []):
            self.unknown(p, {"member", "received", "shortfall", "date", "expected", "cycle",
                             "receivableId"}, "obligations[%s].payouts[]" % o["id"])
            mid = member_ids.get(p.get("member"))
            if mid is None:
                raise MigrationError("قبض جمعية لعضو غير موجود: %r" % (p.get("member"),))
            c.execute(
                "INSERT INTO gameya_payouts (id, round_id, member_id, amount, shortfall, date)"
                " VALUES (?,?,?,?,?,?)",
                ("%s-p%d" % (round_id, i + 1), round_id, mid,
                 nonneg_int(p.get("received", 0), "payout received"),
                 nonneg_int(p.get("shortfall", 0), "payout shortfall"), p.get("date")))
            for f in ("expected", "cycle", "receivableId"):
                if f in p:
                    self.skip("obligations[%s].payouts[].%s" % (o["id"], f),
                              "تُستنتج (expected = amount + shortfall) أو بلا عمود")
        for i, t in enumerate(o.get("turnLog", []) or []):
            self.unknown(t, {"a", "b", "date", "action"}, "obligations[%s].turnLog[]" % o["id"])
            a = member_ids.get(t.get("a"))
            b = member_ids.get(t.get("b"))
            if a is None or b is None:
                raise MigrationError("تبديل أدوار لعضو غير موجود: %r/%r" % (t.get("a"), t.get("b")))
            c.execute(
                "INSERT INTO gameya_turn_log (id, round_id, member_a_id, member_b_id, date)"
                " VALUES (?,?,?,?,?)",
                ("%s-t%d" % (round_id, i + 1), round_id, a, b, t.get("date")))
            if "action" in t:
                self.skip("obligations[%s].turnLog[].action" % o["id"],
                          "الفعل الوحيد هو swap — بلا عمود")

    def _insert_budgets(self, c, fam):
        for cat, limit in (self.data.get("budgets") or {}).items():
            bid = BUDGET_IDS.get(cat, "budget-" + cat)
            c.execute("INSERT INTO budgets (id, family_id, category, monthly_limit, created_at)"
                      " VALUES (?,?,?,?,?)",
                      (bid, fam, cat, nonneg_int(limit, "budget %s" % cat), self.created_at))

    def _insert_goals(self, c, fam):
        for g in self.data.get("goals", []) or []:
            self.unknown(g, {"id", "name", "target", "saved", "targetDate", "note", "userId"},
                         "goals[%s]" % g.get("id"))
            c.execute(
                "INSERT INTO goals (id, family_id, user_id, name, target, current, target_date,"
                " status, note, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (g["id"], fam, g.get("userId"), g.get("name", ""),
                 nonneg_int(g.get("target", 0), "goal target"),
                 nonneg_int(g.get("saved", 0), "goal saved"), g.get("targetDate"),
                 "active", g.get("note"), self.created_at))

    def _insert_gold(self, c, fam):
        gold = self.data.get("gold", {}) or {}
        for karat, price in (gold.get("prices") or {}).items():
            c.execute("INSERT INTO gold_prices (family_id, karat, price_per_gram, updated_at)"
                      " VALUES (?,?,?,?)",
                      (fam, int(karat), nonneg_int(price, "gold price"), self.created_at))
        excluded = set((self.data.get("zakat", {}) or {}).get("excludedGoldIds", []) or [])
        holdings = {}
        for it in gold.get("items", []) or []:
            self.unknown(it, {"id", "name", "karat", "grams", "price", "note"},
                         "gold.items[%s]" % it.get("id"))
            c.execute(
                "INSERT INTO gold_holdings (id, family_id, name, karat, grams, price_per_gram,"
                " excluded_from_zakat, created_at) VALUES (?,?,?,?,?,?,?,?)",
                (it["id"], fam, it.get("name", ""), it.get("karat"), it.get("grams"),
                 nonneg_int(it.get("price", gold.get("prices", {}).get(str(it.get("karat")), 0)),
                            "gold price"),
                 1 if it["id"] in excluded else 0, self.created_at))
            holdings[(it.get("name"), it.get("karat"))] = it["id"]
            if "note" in it:
                self.skip("gold.items[%s].note" % it["id"],
                          "بلا عمود في gold_holdings — تُسقط")
        for tx in gold.get("transactions", []) or []:
            self.unknown(tx, {"id", "type", "name", "karat", "grams", "price", "date", "note"},
                         "gold.transactions[%s]" % tx.get("id"))
            hid = holdings.get((tx.get("name"), tx.get("karat")))
            c.execute(
                "INSERT INTO gold_transactions (id, family_id, holding_id, type, name, karat,"
                " grams, price_per_gram, date, note) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (tx["id"], fam, hid, tx.get("type"), tx.get("name"), tx.get("karat"),
                 tx.get("grams"), nonneg_int(tx.get("price", 0), "gold tx price"),
                 tx.get("date"), tx.get("note")))

    def _insert_expenses(self, c, fam, wallets):
        for e in self.data.get("expenses", []) or []:
            self.unknown(e, {"id", "category", "walletId", "owner", "amount", "date",
                             "source", "receiptText"}, "expenses[%s]" % e.get("id"))
            if e.get("category") not in CATEGORIES:
                raise MigrationError("تصنيف مصروف غير معروف: %r" % (e.get("category"),))
            if e.get("walletId") not in wallets:
                raise MigrationError("مصروف على محفظة غير موجودة: %r" % (e.get("walletId"),))
            c.execute(
                "INSERT INTO expenses (id, family_id, user_id, wallet_id, category, amount,"
                " date, source, receipt_text, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (e["id"], fam, e.get("owner") or self.data.get("currentMember") or "father",
                 e.get("walletId"), e.get("category"), nonneg_int(e.get("amount", 0), "expense"),
                 e.get("date"), e.get("source", "manual"), e.get("receiptText"),
                 self.created_at))

    def _insert_transfers(self, c, fam, wallets):
        for t in self.data.get("transfers", []) or []:
            self.unknown(t, {"id", "fromId", "toId", "fromName", "toName", "amount", "date"},
                         "transfers[%s]" % t.get("id"))
            if t.get("fromId") not in wallets or t.get("toId") not in wallets:
                raise MigrationError("تحويل على محفظة غير موجودة: %r → %r" % (t.get("fromId"), t.get("toId")))
            c.execute(
                "INSERT INTO wallet_transfers (id, family_id, from_wallet_id, to_wallet_id,"
                " from_name, to_name, amount, date) VALUES (?,?,?,?,?,?,?,?)",
                (t["id"], fam, t.get("fromId"), t.get("toId"), t.get("fromName"), t.get("toName"),
                 nonneg_int(t.get("amount", 0), "transfer"), t.get("date")))
        # ملاحظة: التحويل سجل تاريخ فقط — أرصدة المحافظ تؤخذ من wallets[] كما هي.

    def _insert_receivables(self, c, fam):
        for r in self.data.get("receivables", []) or []:
            self.unknown(r, {"id", "debtor", "amount", "due", "status", "date", "receipts"},
                         "receivables[%s]" % r.get("id"))
            c.execute(
                "INSERT INTO receivables (id, family_id, debtor_name, amount, due_date, status,"
                " received_at, created_at) VALUES (?,?,?,?,?,?,?,?)",
                (r["id"], fam, r.get("debtor"), nonneg_int(r.get("amount", 0), "receivable"),
                 parse_due(r.get("due")), r.get("status"),
                 r.get("date") if r.get("status") == "received" else None, self.created_at))
            for i, rc in enumerate(r.get("receipts", []) or []):
                self.unknown(rc, {"amount", "date"},
                             "receivables[%s].receipts[]" % r.get("id"))
                c.execute(
                    "INSERT INTO receivable_receipts (id, receivable_id, amount, date, created_at)"
                    " VALUES (?,?,?,?,?)",
                    ("%s-r%d" % (r["id"], i + 1), r["id"],
                     nonneg_int(rc.get("amount", 0), "receipt"), rc.get("date"), self.created_at))

    def _insert_seasonal(self, c, fam):
        for s in self.data.get("seasonal", []) or []:
            self.unknown(s, {"id", "name", "target", "due", "monthlyAtStart",
                             "monthlyOverride", "saved", "template", "status",
                             "createdMonth", "completedAt"}, "seasonal[%s]" % s.get("id"))
            c.execute(
                "INSERT INTO seasonal_plans (id, family_id, name, target_amount, target_date,"
                " monthly_set_aside, monthly_override, saved_so_far, template, status,"
                " created_month, monthly_at_start, completed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (s["id"], fam, s.get("name"), nonneg_int(s.get("target", 0), "seasonal target"),
                 parse_due(s.get("due")), s.get("monthlyAtStart"), s.get("monthlyOverride"),
                 nonneg_int(s.get("saved", 0), "seasonal saved"), s.get("template"),
                 s.get("status"), s.get("createdMonth"), s.get("monthlyAtStart"),
                 parse_due(s.get("completedAt")) if s.get("completedAt") else None))

    def _insert_requests(self, c, fam):
        for r in self.data.get("requests", []) or []:
            self.unknown(r, {"id", "memberId", "memberName", "amount", "reason", "status",
                             "rejectReason", "decidedAt", "createdAt"}, "requests[%s]" % r.get("id"))
            c.execute(
                "INSERT INTO allowance_requests (id, family_id, kid_user_id, member_name, amount,"
                " reason, status, reject_reason, decided_by, decided_at, created_at)"
                " VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (r["id"], fam, r.get("memberId"), r.get("memberName"),
                 nonneg_int(r.get("amount", 0), "request"), r.get("reason"), r.get("status"),
                 r.get("rejectReason"), None, r.get("decidedAt"), r.get("createdAt") or self.created_at))

    def _insert_delivery_log(self, c, fam):
        for n in self.data.get("deliveryLog", []) or []:
            self.unknown(n, {"id", "obligationId", "kind", "obligationName", "text",
                             "channel", "at"}, "deliveryLog[%s]" % n.get("id"))
            c.execute(
                "INSERT INTO notifications (id, family_id, user_id, obligation_id, type, title,"
                " body, channel, sent_at, confirmed, read) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (n["id"], fam, None, n.get("obligationId"), n.get("kind"),
                 n.get("obligationName"), n.get("text"), n.get("channel"), n.get("at"), 0, 0))

    def _insert_zakat(self, c, fam):
        z = self.data.get("zakat", {}) or {}
        self.unknown(z, {"savedMoney", "nisab", "haulDate", "firstNisabDate",
                         "excludedGoldIds", "payments"}, "zakat")
        c.execute(
            "INSERT INTO zakat (family_id, saved_money, nisab, haul_date, first_nisab_date,"
            " created_at) VALUES (?,?,?,?,?,?)",
            (fam, nonneg_int(z.get("savedMoney", 0), "zakat saved"),
             z.get("nisab"), z.get("haulDate"), z.get("firstNisabDate"), self.created_at))
        for p in z.get("payments", []) or []:
            self.unknown(p, {"id", "amount", "date", "year"}, "zakat.payments[%s]" % p.get("id"))
            c.execute(
                "INSERT INTO zakat_payments (id, family_id, amount, date, year, created_at)"
                " VALUES (?,?,?,?,?,?)",
                (p["id"], fam, nonneg_int(p.get("amount", 0), "zakat payment"),
                 p.get("date"), p.get("year"), self.created_at))

    def _insert_debt_plan(self, c, fam):
        dp = self.data.get("debtPlan", {}) or {}
        self.unknown(dp, {"method", "excludedIds", "includedIds", "monthlyPayments",
                          "oneTimeExtras"}, "debtPlan")
        c.execute("INSERT INTO debt_plans (family_id, method, created_at) VALUES (?,?,?)",
                  (fam, dp.get("method", "snowball"), self.created_at))
        overrides = {}
        for oid in dp.get("excludedIds", []) or []:
            overrides.setdefault(oid, {})["in_plan"] = 0
        for oid in dp.get("includedIds", []) or []:
            overrides.setdefault(oid, {})["in_plan"] = 1
        for oid, v in (dp.get("monthlyPayments", {}) or {}).items():
            overrides.setdefault(oid, {})["monthly_payment"] = v
        for oid, v in (dp.get("oneTimeExtras", {}) or {}).items():
            overrides.setdefault(oid, {})["one_time_extra"] = v
        for oid, o in overrides.items():
            c.execute(
                "INSERT INTO debt_plan_overrides (id, family_id, obligation_id, in_plan,"
                " monthly_payment, one_time_extra) VALUES (?,?,?,?,?,?)",
                ("ovr-" + oid, fam, oid, o.get("in_plan", 1),
                 o.get("monthly_payment"), o.get("one_time_extra", 0)))

    def _insert_freed(self, c, fam):
        for f in self.data.get("freed", []) or []:
            self.unknown(f, {"id", "obligationId", "obligationName", "amount", "status",
                             "goalId", "debtId", "once", "freedAt", "note", "goalName",
                             "debtName"}, "freed[%s]" % f.get("id"))
            c.execute(
                "INSERT INTO freed_money (id, family_id, obligation_id, obligation_name, amount,"
                " status, goal_id, debt_id, once, freed_at, note) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (f["id"], fam, f.get("obligationId"), f.get("obligationName"),
                 nonneg_int(f.get("amount", 0), "freed"), f.get("status"), f.get("goalId"),
                 f.get("debtId"), 1 if f.get("once") else 0, f.get("freedAt"), f.get("note")))
            for fld in ("goalName", "debtName"):
                if fld in f:
                    self.skip("freed[%s].%s" % (f["id"], fld),
                              "تُستنتج من السجل المرتبط — بلا عمود")

    def _insert_sms_log(self, c, fam):
        for e in self.data.get("smsLog", []) or []:
            self.unknown(e, {"id", "text", "amount", "merchant", "bank", "category",
                             "expenseId", "saved", "date", "createdAt"}, "smsLog[%s]" % e.get("id"))
            c.execute(
                "INSERT INTO sms_log (id, family_id, text, amount, merchant, bank, category,"
                " expense_id, saved, date) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (e["id"], fam, e.get("text"), nonneg_int(e.get("amount", 0), "sms amount"),
                 e.get("merchant"), e.get("bank"), e.get("category"), e.get("expenseId"),
                 1 if e.get("saved") else 0, e.get("date")))
            if "createdAt" in e:
                self.skip("smsLog[%s].createdAt" % e["id"],
                          "تاريخ القيد — بلا عمود (الجدول يحمل تاريخ الرسالة فقط)")

    def _insert_last_month(self, c, fam):
        lm = self.data.get("lastMonth") or {}
        if lm:
            self.unknown(lm, {"month", "total"}, "lastMonth")
            c.execute("INSERT INTO monthly_summaries (family_id, month, total, created_at)"
                      " VALUES (?,?,?,?)",
                      (fam, parse_month_year(lm.get("month")),
                       nonneg_int(lm.get("total", 0), "lastMonth total"), self.created_at))

    def _count_all(self, c):
        tables = ["families", "family_settings", "users", "wallets", "obligations",
                  "obligation_renewals", "expenses", "wallet_transfers", "budgets", "goals",
                  "gold_holdings", "gold_prices", "gold_transactions", "receivables",
                  "receivable_receipts", "gameya_rounds", "gameya_members", "gameya_payouts",
                  "gameya_turn_log", "seasonal_plans", "allowance_requests", "notifications",
                  "sms_log", "zakat", "zakat_payments", "debt_plans", "debt_plan_overrides",
                  "freed_money", "monthly_summaries", "backups", "sync_meta", "sync_conflicts"]
        for t in tables:
            self.counts[t] = c.execute("SELECT COUNT(*) FROM %s" % t).fetchone()[0]

    # ---------- إجماليات «بعد» (خطوة 6) ----------
    def totals_after(self):
        c = self.conn.cursor()
        fam = "fam-1"
        s = c.execute("SELECT salary, reserved FROM family_settings WHERE family_id = ?",
                      (fam,)).fetchone()
        rows = c.execute(
            "SELECT type, amount, paid_count, total_count, progress FROM obligations"
            " WHERE family_id = ?", (fam,)).fetchall()
        inst_m = sum(r[1] for r in rows if r[0] in ("installment", "school"))
        inst_r = sum((r[3] - r[2]) * r[1] for r in rows if r[0] in ("installment", "school"))
        bills = sum(r[1] for r in rows if r[0] == "bill")
        wallets = c.execute("SELECT COALESCE(SUM(balance), 0) FROM wallets WHERE family_id = ?",
                            (fam,)).fetchone()[0]
        progress = {}
        for r in c.execute(
                "SELECT id, progress FROM obligations WHERE family_id = ?"
                " AND type IN ('installment','school')", (fam,)).fetchall():
            if r[1] is not None:
                progress[r[0]] = r[1]
        return {
            "salary": s[0], "reserved": s[1], "remaining": s[0] - s[1],
            "installments_monthly": inst_m, "installments_remaining": inst_r,
            "bills": bills, "wallets": wallets, "progress": progress,
        }


def check_totals_equal(before, after):
    for k in ("salary", "reserved", "remaining", "installments_monthly",
              "installments_remaining", "bills", "wallets"):
        if before[k] != after[k]:
            raise MigrationError(
                "إجمالي بعد الترحيل لا يطابق قبل: %s قبل=%s بعد=%s — التراجع (بلا كتابة)"
                % (k, before[k], after[k]))
    if before["progress"] != after["progress"]:
        raise MigrationError(
            "التقدم المخزن بعد الترحيل لا يطابق قبل: قبل=%s بعد=%s — التراجع (بلا كتابة)"
            % (before["progress"], after["progress"]))


def main(argv=None):
    ap = argparse.ArgumentParser(description="ترحيل نسخة JSON الاحتياطية (P2-18) إلى قاعدة التطوير (P3-1 خطوة 6)")
    ap.add_argument("--db", required=True, help="مسار قاعدة SQLite (يجب أن تحمل المخطط وأن تكون فارغة)")
    ap.add_argument("--export", required=True, help="ملف JSON للتصدير")
    ap.add_argument("--expect", help="ملف JSON بالإجماليات المتوقعة (الافتراضي: الأرقام المعتمدة لبذرة العرض)")
    ap.add_argument("--dry-run", action="store_true", help="تحقق وتحويل فقط — بلا كتابة")
    args = ap.parse_args(argv)

    try:
        with open(args.export, "r", encoding="utf-8") as f:
            export = json.load(f)
    except (OSError, ValueError) as e:
        print("MIGRATION REFUSED: لا يمكن قراءة ملف التصدير: %s" % e, file=sys.stderr)
        return 1
    expected = dict(EXPECTED)
    if args.expect:
        try:
            with open(args.expect, "r", encoding="utf-8") as f:
                expected.update(json.load(f))
        except (OSError, ValueError) as e:
            print("MIGRATION REFUSED: لا يمكن قراءة ملف التوقعات: %s" % e, file=sys.stderr)
            return 1

    try:
        conn = sqlite3.connect(args.db)
    except sqlite3.Error as e:
        print("MIGRATION REFUSED: لا يمكن فتح قاعدة البيانات: %s" % e, file=sys.stderr)
        return 1
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        has = conn.execute(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='families'").fetchone()[0]
        if not has:
            raise MigrationError("قاعدة البيانات بلا مخطط — شغّل verify-step1.sh أولاً")
        if conn.execute("SELECT COUNT(*) FROM families").fetchone()[0] > 0:
            raise MigrationError("قاعدة الهدف ليست فارغة (فيها عائلات) — الاستيراد مرتين مرفوض")
        imp = Importer(conn, export, expected, iso_to_ts(export.get("exportedAt")))
        imp.validate_format(export)
        before = imp.totals_before()
        imp.check_expected(before)
        # حقول المستوى الأعلى بلا مقابل — تُسجَّل (في data فقط).
        known_top = {"version", "title", "month", "greeting", "salary", "reserved", "weeklyBase",
                     "versionNote", "kidsEnvelope", "lastMonth", "role", "currentMember", "members",
                     "obligations", "expenses", "dashboardUpcoming", "quickAdd", "budgets", "goals",
                     "gold", "smsLog", "receivables", "seasonal", "deliveryLog", "requests",
                     "zakat", "debtPlan", "freed", "wallets", "transfers", "lastWalletId",
                     "settings", "security"}
        for k in imp.data:
            if k not in known_top:
                imp.skip("data." + k, "حقل غير معروف — بلا مقابل في المخطط")
        if args.dry_run:
            # تحقق وتحويل كاملان داخل نقطة حفظ — ثم التراجع (بلا كتابة).
            conn.execute("SAVEPOINT dry_run")
            try:
                imp.run()
                after = imp.totals_after()
                check_totals_equal(before, after)
            finally:
                conn.execute("ROLLBACK TO SAVEPOINT dry_run")
                conn.execute("RELEASE SAVEPOINT dry_run")
            print("DRY RUN — تحقق وتحويل كاملان — بلا كتابة")
        else:
            with conn:
                imp.run()
                after = imp.totals_after()
                check_totals_equal(before, after)
            print("MIGRATION OK — الترحيل مكتمل")
        print("TOTALS before: salary=%d reserved=%d remaining=%d installments_monthly=%d"
              " installments_remaining=%d bills=%d wallets=%d progress=%s"
              % (before["salary"], before["reserved"], before["remaining"],
                 before["installments_monthly"], before["installments_remaining"],
                 before["bills"], before["wallets"], before["progress"]))
        print("TOTALS after:  salary=%d reserved=%d remaining=%d installments_monthly=%d"
              " installments_remaining=%d bills=%d wallets=%d progress=%s"
              % (after["salary"], after["reserved"], after["remaining"],
                 after["installments_monthly"], after["installments_remaining"],
                 after["bills"], after["wallets"], after["progress"]))
        print("ROWS: " + ", ".join("%s=%d" % (t, n) for t, n in imp.counts.items() if n > 0))
        print("UNMATCHED (%d):" % len(imp.unmatched))
        for path, reason in imp.unmatched:
            print("  - %s: %s" % (path, reason))
        print("NOTE: التبديل (مصدر البيانات localStorage ← السيرفر) خارج هذه الخطوة (P2-5)؛"
              " وlocalStorage لا تُمسح هنا أبداً.")
        return 0
    except MigrationError as e:
        conn.rollback()
        print("MIGRATION REFUSED: %s" % e, file=sys.stderr)
        return 1
    except sqlite3.Error as e:
        conn.rollback()
        print("MIGRATION REFUSED: خطأ قاعدة بيانات (تراجع كامل): %s" % e, file=sys.stderr)
        return 1
    finally:
        conn.close()


if __name__ == "__main__":
    sys.exit(main())

