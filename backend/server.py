#!/usr/bin/env python3
# ============================================================
# مصاريف العيلة والفواتير — خادم الباك-إند (P3-1 خطوة 7)
# التصليد والاختبارات — حسب
# files/idea07-backend-design/api-contracts.md (كل النهايات)
# و files/idea07-backend-design/p3-1-plan.md (الخطوة 7) —
# بيئة تطوير محلية فقط.
#
# التشغيل (من هذا المجلد):
#   python3 server.py [--db dev/dev.db] [--port 8124]
# بلا أي اعتماد خارجي — مكتبة Python القياسية فقط (http.server + sqlite3 + zipfile).
# يربط 127.0.0.1 فقط — بلا نشر، بلا TLS هنا (متطلب السيرفر بعد قرار الاستضافة).
#
# النهايات المنفذة في هذه الخطوة (إضافة إلى خطوات 2–6):
#   GET  /families/:id                 (بيانات العائلة + الإعدادات — الأولاد: الاسم + الظرف فقط)
#   PATCH /families/:id/settings       (تعديل الإعدادات — الأب فقط؛ وبلا حقول PIN هنا)
#   GET  /families/:id/sms-log         (سجل الرسائل البنكية — الأب فقط)
#   POST /families/:id/sms-log         (إضافة رسالة محللة — الأب فقط)
#   DELETE /families/:id/sms-log/:id   (حذف قيد — الأب فقط؛ ولا يحذف المصروف المنشأ منه)
#
# مسح العقود (خطوة 7 — مقارنة api-contracts.md بالتنفيذ حرفياً):
#   العقد 82 نهاية (25 GET + 41 POST + 11 PATCH + 5 DELETE)؛ والسيرفر
#   كان ينفذ 77 — فـ7 نهايات من العقد بلا تنفيذ: العائلة/الإعدادات (2)،
#   وسجل الرسائل (3)، والنسخ الاحتياطي (2). فنفذتُ الخمس الأولى هنا
#   (صغيرة، ومحددة في العقد، وجداولها موجودة)؛ وبقيت نهايتا النسخ
#   (POST /backup/export|restore) استثناءً موثقاً — نطاق P2-5 الخطوة 7
#   (مذكور صراحةً في قرار خطوة 5 (6)) — لا P3-1. والسيرفر يضيف نهايتين
#   بلا صف في العقد: GET / (فحص صحة للتطوير فقط) وGET /families/:id/
#   obligations/:id (قراءة التزام واحد — مطابقةً لنمط القراءة في خطوات 2–4).
#   فصار المجموع 82 مساراً: 80 من العقد + نهايتان إضافيتان موثقتان.
#   واختبار خطوة 7 يغطي كل مسار (صحيح + خاطئ + بلا صلاحية + غير موجود)
#   حيث ينطبق، + المصفوفة الكاملة للصلاحيات + الترحيل.
#
# قرارات التصميم (موثقة هنا + في README):
#   (1) إعدادات العائلة: GET يرجع العائلة + الإعدادات كاملة للأب والأم
#       (الأم ترى أرقام العائلة في لوحتها أصلاً — والخاص وحده يُصفَّى)؛
#       والأولاد: الاسم + kidsEnvelopeWeekly فقط (مطابقةً للوحة الظرف).
#   (2) PATCH الإعدادات: الأب فقط؛ والحقول المسموحة 15 حقلاً (انظر الكود)؛
#       وحقول PIN (pinHash/pinFailures/pinLockedUntil) مرفوضة هنا (400) —
#       فالـPIN يدار بتدفق المصادقة وحده؛ وlastWalletId غير الموجود → 404
#       (مطابقةً لنمط المصروف على محفظة غير موجودة)؛ وحقل غير معروف → 400.
#   (3) سجل الرسائل: قراءة/كتابة/حذف للأب فقط (العقد)؛ والـid بصيغة
#       store.js نفسها («sms-» + الطابع + عشوائي)؛ والحذف يحذف القيد وحده
#       (بلا حذف للمصروف المنشأ منه — العقد)؛ وبلا خطوة تأكيد ثانية
#       (مطابقةً لباقي عمليات DELETE)؛ والجدول يبقى بلا مزامنة (قرار
#       خطوة 5 (7) — سجل جهاز محلي) — فالنهايات هنا قراءة/كتابة على نسخة
#       السيرفر وحدها.
#
# ---------- P3-6: التحليلات والتوقعات (نهايات فقط — الشاشة مؤجلة) ----------
# النهايات:
#   GET /families/:id/analytics/trends    (اتجاهات 6 أشهر — لكل تصنيف + لكل نوع التزام)
#   GET /families/:id/analytics/forecast  (تنبؤ نهاية الشهر — تقدير إحصائي، لا ضمان)
#   GET /families/:id/analytics/insights  (رؤى محسوبة من بيانات حقيقية — بلا رؤية بلا بيانات)
#   GET /families/:id/analytics/compare   (مقارنة شهر بشهر — الحالي مقابل السابق)
#   — الشاشة (عرض الاتجاهات/التنبؤ/الرؤى/المقارنة) مؤجلة: الفرونت مجمد @ f05a36f
#     (v1 مغلق) حتى فك التجميد في P2-5 خطوة 4 — النهايات هنا وحدها.
#   — العقد صار 86 نهاية (82 + 4 هنا)؛ والسيرفر 86 مساراً (84 من العقد +
#     نهايتان إضافيتان موثقتان) — والنسخ الاحتياطي يبقى الاستثناء الوحيد.
#
# قرارات التصميم (موثقة هنا + في README + api-contracts.md §التحليلات):
#   (1) بلا تغيير في المخطط — كل القيم محسوبة عند الطلب من obligations +
#       expenses + budgets؛ وmonthly_summaries لا تُستخدم هنا (انظر (4)).
#   (2) نسبة الشهر: الالتزامات تُنسب لشهر استحقاقها (due_date الحالي —
#       والتخطي يقدّم الاستحقاق للشهر التالي فلا يُحتسب في شهره؛ والمدفوع
#       بلا due_date — غاز/أرضي/نادي في البذرة — بلا شهر يُنسب إليه، فلا
#       يدخل إجماليات الأشهر؛ وإجمالي التقرير الشهري 15,345 يبقى مرجعه).
#       والمصاريف تُنسب لشهر تاريخها. والشهر بلا بيانات يُرجع hasData=false
#       مع ملاحظة صريحة — لا اختراع أرقام ولا تعبئة بأصفار صامتة.
#   (3) byCategory: التصنيفات الستة للمصاريف فقط (من expenses)؛ وbyType:
#       أنواع الالتزامات السبعة (من obligations) — بلا تعيين مخترع بينهما.
#   (4) المقارنة تحسب الشهرين بنفس الطريقة (استحقاق + مصاريف) — لا تخلط
#       إجمالياً مخزّناً (monthly_summaries — 13,900 لأكتوبر) بمحسوب؛
#       والشهر السابق بلا بيانات يعطي delta بلا نسبة (deltaPct=null) مع ملاحظة.
#   (5) التنبؤ: وتيرة = المصروف حتى اليوم ÷ أيام منقضية × أيام الشهر +
#       الالتزامات المعروفة المتبقية هذا الشهر؛ وestimate=true دائماً مع
#       إخلاء مسؤولية صريح في الرد («تقدير إحصائي — لا ضمان»)؛ وبلا بيانات
#       كافية يُرجع forecastTotal=null مع ملاحظة (لا صفر مضلل).
#   (6) الرؤى: تُصدر فقط من بيانات موجودة فعلاً (أكبر نوع التزام؛ وأكبر
#       تصنيف مصروف — فقط إن وُجدت مصاريف؛ وتحذيرات ميزانية — فقط عند
#       الاقتراب/التجاوز)؛ وبلا بيانات تُرجع قائمة فارغة مع ملاحظة.
#   (7) الصلاحيات كالتقرير الشهري: الأب والأم (الأم بلا الدين الخاص في
#       الالتزامات)؛ والأولاد 403 على النهايات الأربع (ليست من عرض الظرف).
#   (8) ?asOf=YYYY-MM-DD يحدد «اليوم» (كما في خطوة 4)؛ وcompare تقبل
#       ?month=YYYY-MM اختيارياً (الافتراضي: شهر asOf).
#
# النهايات المنفذة في خطوة 5 (المزامنة — إضافة إلى خطوات 2–4):
#   POST /families/:id/sync/push       (دفع التغييرات — معاملة واحدة)
#   POST /families/:id/sync/pull       (سحب التغييرات منذ ?since)
#   GET  /families/:id/sync/conflicts  (سجل التعارض — الأب فقط)
#   — تحت نطاق العائلة /families/:id/... كما في خطوات 3–4 (العقد يكتبها
#     مختصرة /sync/push|pull — ونمط التصميم نفسه هو نطاق العائلة).
#
# قرارات التصميم (موثقة هنا + في README — ومنها ما يحتاج قبولاً صريحاً في الحكم):
#   (1) ملء فجوة التصميم: خطة P2-5 (الخطوة 8) تتطلب «جدولاً مخصصاً في المخطط»
#       لسجل التعارض، وschema.md لا يعرّف أي جدول مزامنة/تعارض (بحث نصي = صفر).
#       فأُضيف جدولان إلى schema.sql (34 جدولاً بدل 32): sync_meta (إصدار كل صف:
#       table/row/updated_at/device/deleted) وsync_conflicts (سجل التعارض:
#       الفائز والخاسر كاملين). وverify-step1.sh حُدّث (70 فحصاً).
#   (2) إصدار كل صف: محفزات SQLite (72 — إدخال/تحديث/حذف على 24 جدولاً)
#       تكتب sync_meta عند كل كتابة (API أو مزامنة) — فلا تفقد المزامنة بيانات:
#       أي صف تغيّر على السيرفر يظهر في pull، وأي حذف يظهر كشاهد (tombstone).
#       ومعالج الدفع يكتب إصدار العميل فوق إصدار المحفز في نفس المعاملة.
#   (3) آخر كتابة تفوز: مقارنة updatedAt العميل بإصدار السيرفر — الأحدث يفوز؛
#       والتعادل يفوز فيه السيرفر (حتمي)؛ والخاسر يُسجَّل كاملاً في sync_conflicts
#       ويُرجع في الرد — لا حذف صامت أبداً.
#   (4) بلا كتابة جزئية: الدفع كله معاملة واحدة — أي خطأ (حقل، صلاحية، مفتاح
#       خارجي) يلغي الدفع كله قبل الكتابة.
#   (5) الصلاحيات مطابقة لنهايات الخطوات 2–4 لكل جدول؛ والسحب يُصفَّى بنفس
#       الرؤية (الأم بلا الدين الخاص؛ والأولاد طلباتهم + ظرفهم فقط).
#       قيد موثق: شواهد حذف الالتزامات لا تصل للأم (معرّف الالتزام وحده قد
#       يكشف ديناً خاصاً) — فقد تبقى نسختها المحلية صفاً محذوفاً حتى إعادة
#       سحب كاملة؛ وليس فقدان بيانات (السيرفر حذف الصف فعلاً).
#   (6) خارج النطاق في هذه الخطوة (P2-5 — بعد P3-1): /backup/export|restore،
#       وعميل sync.js (الطابور + حالة الاتصال)، ومؤشر الحالة، ولافتة عدم
#       الاتصال، وشاشة الإعداد، والجهاز الثاني — النهايات هنا وحدها.
#   (7) الجداول المشتقة لا تُزامَن (obligation_renewals, wallet_transfers,
#       monthly_summaries — تُبنى على السيرفر)؛ ولا sms_log (سجل جهاز محلي).
#
# النهايات المنفذة في هذه الخطوة (إضافة إلى خطوات 2–3):
#   GET /families/:id/dashboard
#   GET /families/:id/reports/monthly?month=YYYY-MM
#   GET /families/:id/reports/export.xlsx | export.pdf
#   GET/POST /families/:id/budgets        (كتابة: الأب فقط)
#   GET/POST /families/:id/goals          (كتابة: الأب فقط)
#   PATCH /families/:id/goals/:id         (الأب فقط)
#   POST /families/:id/goals/:id/contribute (الأب فقط)
#   GET /families/:id/gold
#   POST /families/:id/gold/items | /gold/transactions (الأب فقط)
#   PATCH /families/:id/gold/prices       (الأب فقط)
#   GET/POST /families/:id/receivables    (كتابة: الأب فقط)
#   POST /families/:id/receivables/:id/mark-received | /write-off (الأب فقط)
#   GET /families/:id/gameya
#   POST /families/:id/gameya/:id/mark-payout | /swap-turns (الأب فقط)
#   GET/POST /families/:id/seasonal       (كتابة: الأب فقط)
#   PATCH /families/:id/seasonal/:id      (الأب فقط)
#   POST /families/:id/seasonal/:id/complete (الأب فقط)
#   GET/POST /families/:id/allowance-requests (إنشاء: الأولاد فقط)
#   POST /families/:id/allowance-requests/:id/decide (الأب فقط)
#   POST /families/:id/allowance-requests/:id/cancel (الولد صاحب الطلب)
#   GET /families/:id/notifications
#   POST /families/:id/notifications/send (أي عضو — رابط مشاركة فقط)
#   GET /families/:id/zakat
#   PATCH /families/:id/zakat             (الأب فقط)
#   POST /families/:id/zakat/payments     (الأب فقط)
#   DELETE /families/:id/zakat/payments/:id (الأب فقط — ?confirm=true)
#   POST /families/:id/zakat/gold/:id/toggle (الأب فقط)
#   GET /families/:id/debt-plan
#   PATCH /families/:id/debt-plan         (الأب فقط)
#   POST /families/:id/debt-plan/:id/toggle (الأب فقط)
#   PATCH /families/:id/debt-plan/:id/monthly-payment | /interest-rate (الأب فقط)
#   POST /families/:id/debt-plan/:id/allocate-freed | /unallocate-freed (الأب فقط)
#   GET /families/:id/freed-money
#   POST /families/:id/freed-money/:id/allocate | /unallocate (الأب فقط)
#
# القواعد (من التصميم + سلوك v1):
#   - الـPIN واحد للتطبيق (على مستوى العائلة) — تجزئة djb2 مطابقة لـ store.js
#     (ليست تشفيراً — منصوص بصدق في الواجهة)؛ وبلا PIN مضبوط يفتح الدخول بلا قفل.
#   - الجلسة توكن في الذاكرة فقط (بلا جدول جلسات في المخطط المعتمد) — للتطوير فقط.
#   - كل كتابة تتحقق من الصلاحية على السيرفر (403 بلا صلاحية) — لا يكتفي بفحص الواجهة.
#   - الأخطاء موحدة: {error: {code, message}} — 400/401/403/404/409/500.
#   - الردود camelCase كما في مخزن التطبيق (allowanceWeekly)؛ والأعمدة snake_case في القاعدة.
#   - المشتقات تُحسب عند الطلب (المتبقي، المتاح الأسبوعي، المتأخر) — لا تُخزَّن.
#     والاستثناء: التقدم (progress) مخزَّن.
#   - القائمة المنسقة للوحة (elec/fridge/school/club) من بذرة v1 (data.js
#     dashboardUpcoming) — بلا جدول لها في المخطط المعتمد، فتُرجع بحالتها الحية.
#   - التصدير: xlsx حقيقي (4 أوراق كما في P2-4 — يُبنى بـ zipfile من المكتبة
#     القياسية)؛ وexport.pdf صفحة طباعة للمتصفح كما في P2-8 (HTML بأرقام
#     غربية — «حفظ كـ PDF» من نافذة الطباعة) — لا PDF ثنائياً بلا خط عربي مضمَّن.
#   - الحذف/الشطب/التبديل «بخطوتين»: يطلب {confirm: true} (أو ?confirm=true
#     للـ DELETE) — الخطوة الأولى عند العميل، والثانية عند السيرفر.
#   - GET /zakat يسجّل firstNisabDate مرة واحدة عند بلوغ الصافي النصاب أول مرة
#     (قرار P2-26 (3)) — كما يفعل zakatCalc في store.js تماماً.
# ============================================================
import os
import argparse
import calendar
import hashlib
import json
import random
import secrets
import sqlite3
import threading
import time
import traceback
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

ROLES = ("father", "mother", "kids")
PERMISSIONS = ("all", "shared", "envelope")
ROLE_PERMISSION = {"father": "all", "mother": "shared", "kids": "envelope"}
PIN_LOCK_SECONDS = 30
PIN_MAX_FAILURES = 3
# صلاحية الجلسة: سقف مطلق + مهلة خمول — التوكن بلا انتهاء كان ثغرة
# (قابلة للتغيير من البيئة للاختبار — القيم الافتراضية هي المعتمدة)
SESSION_TTL_SECONDS = int(os.environ.get("IDEA07_SESSION_TTL", 12 * 3600))
SESSION_IDLE_SECONDS = int(os.environ.get("IDEA07_SESSION_IDLE", 2 * 3600))
# حد محاولات الدخول لكل عضو (مستقل عن قفل الـPIN) — نافذة متحركة
LOGIN_MAX_FAILURES = int(os.environ.get("IDEA07_LOGIN_MAX_FAILURES", 8))
LOGIN_WINDOW_SECONDS = int(os.environ.get("IDEA07_LOGIN_WINDOW", 900))

# ---------- خطوة 3: الالتزامات والمصروفات والمحافظ ----------
OBLIGATION_KINDS = ("installment", "school", "bill", "subscription", "gamaya", "debt", "rent")
RENEWABLE_KINDS = ("bill", "subscription", "rent")
CATEGORIES = ("أكل وشرب", "مواصلات", "بيت", "مدارس", "صحة", "ترفيه")
OBLIGATION_STATUSES = ("active", "paid", "skipped", "paused")

# ---------- خطوة 5: المزامنة (push/pull) ----------
# الجداول القابلة للمزامنة (24): الحالة الكاملة للتطبيق.
# بلا الجداول المشتقة (obligation_renewals, wallet_transfers, monthly_summaries —
# تُبنى على السيرفر وتُقرأ من نهاياتها) وبلا سجل الجهاز المحلي (sms_log)
# وبلا جداول التصميم المستقبلي الفارغة (incomes, installments) وبلا families
# (لا تتغير بعد البذرة) وبلا backups (نطاق النسخ — P2-5 الخطوة 7).
# pk: عمود المفتاح (id | family_id | karat) — وrow_id في المزامنة هو قيمته.
# perm: father (الأب فقط — كما في نهايات الخطوات 2–4) | member (أي عضو —
# expenses: المالك هو الحساب النشط) | kids-own (الأولاد — طلباتهم فقط).
# أقصى عدد صفوف سجل تغييرات بنحتفظ بيها لكل عيلة (العميل بيحتفظ بـ٥٠).
CHANGE_LOG_KEEP = 200
# تقليم سجل التغييرات بالعدد وبالعمر مع بعض: العدد لوحده بيمسح يوم كامل في
# عيلة مشغولة، والعمر لوحده بيسيب سجل فاضي كبير.
CHANGE_LOG_KEEP_DAYS = 7
# سقف انحراف الساعة: updatedAt الجاي من الجهاز هو اللي بيحكم مين يكسب التعارض،
# فساعة مقدّمة كانت بتخلّي الجهاز يغلب السيرفر ويكتب فوقه. ٥ دقايق كفاية
# لانحراف ساعة حقيقي، وأي حاجة أبعد بترفض (مش بتقلّم بصمت).
SYNC_CLOCK_SKEW_SECONDS = 300

SYNC_TABLES = {
    "family_settings": {"pk": "family_id", "cols": {"family_id", "salary", "reserved", "weekly_base", "current_month", "greeting", "currency", "language", "budget_warn_pct", "reminder_days", "payday", "onboarded", "whatsapp_number", "whatsapp_group", "kids_envelope_weekly", "last_wallet_id", "permissions", "pin_hash", "pin_failures", "pin_locked_until"}, "json": {"reminder_days", "permissions"}, "perm": "father"},
    "change_log": {"pk": "id", "cols": {"id", "family_id", "at", "member_id", "member_name", "role", "area", "text"}, "json": set(), "perm": "member"},
    "users": {"pk": "id", "cols": {"id", "family_id", "name", "role", "permissions", "income", "allowance_weekly", "note", "pin_hash", "created_at"}, "json": {"permissions"}, "perm": "father"},
    "obligations": {"pk": "id", "cols": {"id", "family_id", "user_id", "type", "title", "amount", "entity", "due_date", "due_day", "frequency", "start_date", "end_date", "paid_count", "total_count", "progress", "status", "auto_renew", "cycle_month", "rolled_over", "private", "interest_rate", "icon", "details", "created_at"}, "json": {"details"}, "perm": "father"},
    "expenses": {"pk": "id", "cols": {"id", "family_id", "user_id", "wallet_id", "category", "amount", "date", "source", "receipt_text", "created_at"}, "json": set(), "perm": "member"},
    "wallets": {"pk": "id", "cols": {"id", "family_id", "name", "balance", "created_at"}, "json": set(), "perm": "father"},
    "budgets": {"pk": "id", "cols": {"id", "family_id", "category", "monthly_limit", "created_at"}, "json": set(), "perm": "father"},
    "goals": {"pk": "id", "cols": {"id", "family_id", "user_id", "name", "target", "current", "target_date", "status", "note", "created_at"}, "json": set(), "perm": "father"},
    "gold_holdings": {"pk": "id", "cols": {"id", "family_id", "name", "karat", "grams", "price_per_gram", "excluded_from_zakat", "created_at"}, "json": set(), "perm": "father"},
    "gold_prices": {"pk": "karat", "cols": {"family_id", "karat", "price_per_gram", "updated_at"}, "json": set(), "perm": "father"},
    "gold_transactions": {"pk": "id", "cols": {"id", "family_id", "holding_id", "type", "name", "karat", "grams", "price_per_gram", "date", "note"}, "json": set(), "perm": "father"},
    "receivables": {"pk": "id", "cols": {"id", "family_id", "debtor_name", "amount", "due_date", "status", "received_at", "created_at"}, "json": set(), "perm": "father"},
    "receivable_receipts": {"pk": "id", "cols": {"id", "receivable_id", "amount", "date", "created_at"}, "json": set(), "perm": "father", "family_via": ("receivables", "receivable_id")},
    "gameya_rounds": {"pk": "id", "cols": {"id", "family_id", "obligation_id", "name", "monthly_amount", "current_turn_user_id", "turn_month", "status"}, "json": set(), "perm": "father"},
    "gameya_members": {"pk": "id", "cols": {"id", "round_id", "user_id", "member_name", "turn_order", "paid_this_month"}, "json": set(), "perm": "father", "family_via": ("gameya_rounds", "round_id")},
    "gameya_payouts": {"pk": "id", "cols": {"id", "round_id", "member_id", "amount", "shortfall", "date"}, "json": set(), "perm": "father", "family_via": ("gameya_rounds", "round_id")},
    "gameya_turn_log": {"pk": "id", "cols": {"id", "round_id", "member_a_id", "member_b_id", "date"}, "json": set(), "perm": "father", "family_via": ("gameya_rounds", "round_id")},
    "seasonal_plans": {"pk": "id", "cols": {"id", "family_id", "name", "target_amount", "target_date", "monthly_set_aside", "monthly_override", "saved_so_far", "template", "status", "created_month", "monthly_at_start", "completed_at"}, "json": set(), "perm": "father"},
    "allowance_requests": {"pk": "id", "cols": {"id", "family_id", "kid_user_id", "member_name", "amount", "reason", "status", "reject_reason", "decided_by", "decided_at", "created_at"}, "json": set(), "perm": "kids-own"},
    "notifications": {"pk": "id", "cols": {"id", "family_id", "user_id", "obligation_id", "type", "title", "body", "channel", "sent_at", "confirmed", "read"}, "json": set(), "perm": "father"},
    "zakat": {"pk": "family_id", "cols": {"family_id", "saved_money", "nisab", "haul_date", "first_nisab_date", "created_at"}, "json": set(), "perm": "father"},
    "zakat_payments": {"pk": "id", "cols": {"id", "family_id", "amount", "date", "year", "created_at"}, "json": set(), "perm": "father"},
    "debt_plans": {"pk": "family_id", "cols": {"family_id", "method", "created_at"}, "json": set(), "perm": "father"},
    "debt_plan_overrides": {"pk": "id", "cols": {"id", "family_id", "obligation_id", "in_plan", "monthly_payment", "one_time_extra"}, "json": set(), "perm": "father"},
    "freed_money": {"pk": "id", "cols": {"id", "family_id", "obligation_id", "obligation_name", "amount", "status", "goal_id", "debt_id", "once", "freed_at", "note"}, "json": set(), "perm": "father"},
}

# كلمات التصنيف — مطابقة لـ app.js CATEGORY_KEYWORDS (بما فيها «بيتزا» في «أكل وشرب»).
CATEGORY_KEYWORDS = [
    {"cat": "أكل وشرب", "words": ["قهوة", "أكل", "شرب", "مطعم", "فطار", "غدا", "عشا", "سوبر ماركت", "خضار", "فاكهة", "عيش", "لبن", "بيتزا"]},
    {"cat": "مواصلات", "words": ["مواصلات", "أوبر", "تاكسي", "مترو", "بنزين", "عربية", "ميكروباص", "أوتوبيس"]},
    {"cat": "بيت", "words": ["بيت", "كهربا", "مياه", "غاز", "نت", "إنترنت", "تليفون", "صيانة", "سباكة"]},
    {"cat": "مدارس", "words": ["مدرسة", "مصاريف مدرسة", "كتب", "دروس", "مدرس"]},
    {"cat": "صحة", "words": ["دكتور", "صيدلية", "دواء", "علاج", "مستشفى", "تحاليل"]},
    {"cat": "ترفيه", "words": ["سينما", "فسحة", "لعبة", "نادي", "خروجة"]},
]
MERCHANT_CATEGORIES = [
    {"cat": "أكل وشرب", "words": ["كارفور", "سبينس", "أوسكار", "هايبر", "سوبر ماركت", "مطعم", "كشك"]},
    {"cat": "مواصلات", "words": ["أوبر", "كريم", "تاكسي", "مترو", "بنزين"]},
    {"cat": "بيت", "words": ["كهربا", "مياه", "غاز", "نت", "تليفون"]},
    {"cat": "مدارس", "words": ["مدرسة", "كتب", "دروس"]},
    {"cat": "صحة", "words": ["صيدلية", "دكتور", "مستشفى", "دواء"]},
    {"cat": "ترفيه", "words": ["سينما", "نادي", "نتفليكس"]},
]

_AR_DIGITS = "٠١٢٣٤٥٦٧٨٩"


def normalize_digits(s):
    return "".join(str(_AR_DIGITS.index(ch)) if ch in _AR_DIGITS else ch for ch in str(s or ""))


def clean_word(w):
    """مطابقة التصنيف بكلمة كاملة (minor 6 — حكم المراجعة): حذف «ال» و«ل» البادئة
    تكراراً، وحذف «ب/ف/و/ك» فقط حين تليها «ال». ولا تُحذف «ب» عمياءً:
    «بنت» ليست «بـ» + «نت»."""
    import re as _re
    x = str(w or "")
    while True:
        if x.startswith("ال"):
            x = x[2:]
            continue
        if x.startswith("ل") and len(x) > 1:
            x = x[1:]
            continue
        if _re.match(r"^[بفوك]ال", x):
            x = x[1:]
            continue
        break
    return x


def words_of(text):
    import re as _re
    return [w for w in (clean_word(p) for p in _re.split(r"[\s،,؛.!?]+", str(text or "")) if p) if w]


def match_category_words(words, entries):
    for entry in entries:
        for w in entry["words"]:
            kw = [k for k in (clean_word(p) for p in w.split()) if k]
            if not kw:
                continue
            if len(kw) == 1:
                if kw[0] in words:
                    return entry["cat"]
            else:
                for i in range(len(words) - len(kw) + 1):
                    if words[i:i + len(kw)] == kw:
                        return entry["cat"]
    return None


def parse_voice(text):
    """فهم جملة صوتية (مبلغ + تصنيف) — مطابقة لـ app.js parseVoiceTranscript."""
    import re as _re
    t = normalize_digits(str(text or ""))
    m = _re.search(r"(\d+(?:[.,]\d+)?)", t)
    amount = int(float(m.group(1).replace(",", "."))) if m else 0
    return {"amount": amount, "category": match_category_words(words_of(t), CATEGORY_KEYWORDS), "text": str(text or "").strip()}


def _amount_candidates(s):
    """أرقام مرشحة للمبلغ: تُستبعد أي سلسلة أرقام متواصلة من 10+ أرقام
    (قاعدة 7أ — minor 7: «0223456789» ليست مبلغاً) — التصفية على طول
    سلسلة الأرقام الخام قبل التحليل."""
    import re as _re
    out = []
    for x in _re.findall(r"\d[\d,]*\.?\d*", s):
        if len(_re.sub(r"[^0-9]", "", x)) >= 10:
            continue
        try:
            n = float(x.replace(",", ""))
        except ValueError:
            continue
        if n > 0:
            out.append(n)
    return out


def parse_receipt(text):
    """فهم نص إيصال (مبلغ + تاريخ) — مطابقة لـ app.js parseReceiptText.
    تواريخ ISO تُعرَف أولاً وتُحذف من مرشحي المبلغ (قاعدة 7ب)."""
    import re as _re
    t = normalize_digits(str(text or ""))
    iso = _re.search(r"(\d{4})[-/](\d{1,2})[-/](\d{1,2})", t)
    no_iso = _re.sub(r"\d{4}[-/]\d{1,2}[-/]\d{1,2}", " ", t)
    amount = 0
    for line in no_iso.split("\n"):
        if _re.search(r"الإجمالي|المجموع|المبلغ|Total|TOTAL", line, _re.IGNORECASE):
            nums = _amount_candidates(line)
            if nums:
                amount = max(nums)
                break
    if not amount:
        no_dates = _re.sub(r"\d{1,2}[/\-.]?\d{1,2}[/\-.]\d{2,4}", " ", no_iso)
        nums = _amount_candidates(no_dates)
        amount = max(nums) if nums else 0
    date = date_iso = None
    if iso:
        date = f"{iso.group(3)}/{iso.group(2)}/{iso.group(1)}"
        date_iso = f"{iso.group(1)}-{iso.group(2).zfill(2)}-{iso.group(3).zfill(2)}"
    else:
        dm = _re.search(r"(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})", t)
        if dm:
            y = ("20" + dm.group(3)) if len(dm.group(3)) == 2 else dm.group(3)
            date = f"{dm.group(1)}/{dm.group(2)}/{y}"
            date_iso = f"{y}-{dm.group(2).zfill(2)}-{dm.group(1).zfill(2)}"
    return {"amount": int(amount), "date": date, "dateISO": date_iso, "raw": str(text or "").strip()}


def parse_sms(text):
    """فهم نص رسالة بنكية — مطابقة لـ app.js parseSmsText.
    الرقم يليه «جنيه/ج.م/EGP» أولاً، وإلا أكبر رقم (بعد استبعاد التواريخ).
    التاجر بعد «في/لدى/عند» (آخر موضع)."""
    import re as _re
    raw = str(text or "").strip()
    t = normalize_digits(raw)
    amount = 0
    amt_m = _re.search(r"(\d[\d,]*\.?\d*)\s*(?:جنيه|ج\.م|EGP|LE|ج)", t, _re.IGNORECASE)
    if amt_m:
        amount = int(float(amt_m.group(1).replace(",", "")))
    if not amount:
        no_dates = _re.sub(r"\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}", " ", t)
        nums = [float(s.replace(",", "")) for s in _re.findall(r"\d[\d,]*\.?\d*", no_dates)]
        nums = [n for n in nums if n > 0]
        amount = int(max(nums)) if nums else 0
    merchant = ""
    merch = list(_re.finditer(r"(?:في|لدى|عند)\s+([^\n،,؛.!?]+)", t))
    if merch:
        seg = merch[-1].group(1).strip()
        parts = [w for w in seg.split() if not _re.match(r"^\d", w) and w not in ("بتاريخ", "يوم", "الساعة")]
        merchant = " ".join(parts[:2])
    bank = None
    if "الأهلي" in t:
        bank = "البنك الأهلي المصري"
    elif "بنك مصر" in t:
        bank = "بنك مصر"
    elif _re.search(r"CIB|التجاري الدولي", t, _re.IGNORECASE):
        bank = "CIB"
    hay = merchant + " " + t
    category = match_category_words(words_of(hay), MERCHANT_CATEGORIES)
    if not category:
        category = match_category_words(words_of(hay), CATEGORY_KEYWORDS)
    date_iso = None
    iso = _re.search(r"(\d{4})[-/](\d{1,2})[-/](\d{1,2})", t)
    if iso:
        date_iso = f"{iso.group(1)}-{iso.group(2).zfill(2)}-{iso.group(3).zfill(2)}"
    else:
        dm = _re.search(r"(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})", t)
        if dm:
            y = ("20" + dm.group(3)) if len(dm.group(3)) == 2 else dm.group(3)
            date_iso = f"{y}-{dm.group(2).zfill(2)}-{dm.group(1).zfill(2)}"
    return {"amount": amount, "merchant": merchant, "category": category, "bank": bank, "dateISO": date_iso, "raw": raw}


# ---------- مشتقات تُحسب عند الطلب — لا تُخزَّن (بوابة خطوة 3) ----------
def plan_progress(paid, total):
    return round(paid / total * 100) if total and total > 0 else 0


def obligation_amount(row):
    kind = row["type"]
    if kind in ("installment", "school"):
        return row["amount"]
    if kind == "gamaya":
        return row["amount"]
    return (row["amount"] or 0) + (row["rolled_over"] or 0)


def is_overdue(row, today):
    """المتأخر محسوب: تاريخ الاستحقاق < اليوم ولم يُدفع (والمستحق اليوم ليس متأخراً)."""
    if row["status"] in ("paid", "skipped"):
        return False
    due = row["due_date"]
    if not due:
        return False
    return due < today


def overdue_days(row, today):
    if not is_overdue(row, today):
        return 0
    d1 = datetime.strptime(row["due_date"], "%Y-%m-%d").date()
    d2 = datetime.strptime(today, "%Y-%m-%d").date()
    return (d2 - d1).days


def remaining_for(conn, family_id):
    row = conn.execute("SELECT salary, reserved FROM family_settings WHERE family_id = ?", (family_id,)).fetchone()
    if not row:
        return None
    return row["salary"] - row["reserved"]

# ---------- خطوة 4: اللوحة والتقارير والتصدير ----------
AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
KIND_LABELS = {
    "installment": "قسط", "school": "مدرسة", "bill": "فاتورة", "subscription": "اشتراك",
    "gamaya": "جمعية", "debt": "دين / سلفة", "rent": "إيجار",
}
# القائمة المنسقة للوحة من بذرة v1 (data.js dashboardUpcoming) — بلا جدول لها
# في المخطط المعتمد؛ تُرجع بحالتها الحية (حتى المدفوع منها يظهر — كما في v1).
DASHBOARD_UPCOMING = ["elec", "fridge", "school", "club"]
SEASONAL_CATEGORIES = {
    "school": "مدارس", "license": "مواصلات", "ramadan": "أكل وشرب",
    "eid-fitr": "أكل وشرب", "eid-adha": "أكل وشرب", "custom": "بيت",
}
SEASONAL_TEMPLATES = ("school", "ramadan", "eid-fitr", "eid-adha", "license", "custom")


def month_label(yyyymm):
    """«2026-11» → «نوفمبر 2026» (أسماء الأشهر العربية كما في store.js)."""
    try:
        y, m = [int(x) for x in str(yyyymm).split("-")]
        return f"{AR_MONTHS[m - 1]} {y}"
    except (ValueError, IndexError):
        return str(yyyymm)


def new_id(prefix):
    return prefix + str(int(time.time() * 1000)) + "-" + str(random.randint(0, 99999))


def week_bounds(today):
    """الأسبوع السبت–الجمعة (مطابقة لـ store.js weekBounds)."""
    d = today if isinstance(today, date) else datetime.strptime(str(today), "%Y-%m-%d").date()
    start = d - timedelta(days=(d.weekday() + 2) % 7)
    return start, start + timedelta(days=6)


def add_months(d, months):
    """اليوم + N شهراً (مع تثبيت اليوم على آخر الشهر إن لزم) — مطابقة لـ
    debtPayoffDate في store.js (setMonth مع تثبيت ضمني)."""
    m = d.month - 1 + months
    y = d.year + m // 12
    m = m % 12 + 1
    last = calendar.monthrange(y, m)[1]
    return date(y, m, min(d.day, last))


def seasonal_months_from(from_yyyymm, due):
    """أشهر من شهر YYYY-MM حتى أول وقوع لتاريخ الاستحقاق (شاملاً شهر
    الاستحقاق) — مطابقة لـ store.js seasonalMonthsFrom."""
    try:
        y, m = [int(x) for x in str(from_yyyymm).split("-")]
    except ValueError:
        return 1
    due_y = y
    if due.month < m:
        due_y = y + 1
    return max(1, (due_y - y) * 12 + (due.month - m) + 1)


def build_xlsx(sheets):
    """ملف xlsx حقيقي (4 أوراق) — zipfile + XML من المكتبة القياسية فقط.
    النصوص inlineStr (بلا sharedStrings)؛ والأرقام أرقام. sheets:
    [(name, [[cell, ...], ...]), ...] — والخلية int/float أو str."""
    import io
    import zipfile
    from xml.sax.saxutils import escape as _esc

    def cell_xml(v):
        if isinstance(v, bool):
            return f"<c t=\"inlineStr\"><is><t>{1 if v else 0}</t></is></c>"
        if isinstance(v, (int, float)):
            return f"<c><v>{v}</v></c>"
        return f"<c t=\"inlineStr\"><is><t>{_esc(str(v))}</t></is></c>"

    def sheet_xml(rows):
        body = "".join(
            "<row>" + "".join(cell_xml(v) for v in row) + "</row>" for row in rows
        )
        return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                f"<sheetData>{body}</sheetData></worksheet>")

    content_types = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                     '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                     '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                     '<Default Extension="xml" ContentType="application/xml"/>'
                     '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                     + "".join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                               for i in range(1, len(sheets) + 1))
                     + "</Types>")
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            "</Relationships>")
    sheets_xml = "".join(
        f'<sheet name="{_esc(name)}" sheetId="{i}" r:id="rId{i}"/>'
        for i, (name, _rows) in enumerate(sheets, start=1)
    )
    workbook = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                f"<sheets>{sheets_xml}</sheets></workbook>")
    wb_rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
               '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
               + "".join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>'
                         for i in range(1, len(sheets) + 1))
               + "</Relationships>")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", rels)
        zf.writestr("xl/workbook.xml", workbook)
        zf.writestr("xl/_rels/workbook.xml.rels", wb_rels)
        for i, (_name, rows) in enumerate(sheets, start=1):
            zf.writestr(f"xl/worksheets/sheet{i}.xml", sheet_xml(rows))
    return buf.getvalue()

SESSIONS = {}
SESSIONS_LOCK = threading.Lock()
LOGIN_FAILURES = {}  # member_id -> [datetime,...] محاولات فاشلة داخل النافذة


def djb2(pin):
    """تجزئة djb2 مطابقة لـ store.js pinHash — «pin-» + base36 (ليست تشفيراً)."""
    h = 5381
    for ch in str(pin or ""):
        h = ((h << 5) + h + ord(ch)) & 0xFFFFFFFF
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    out = ""
    n = h
    while n:
        out = digits[n % 36] + out
        n //= 36
    return "pin-" + (out or "0")


def decode_permission(value):
    """عمود permissions JSON في التصميم — يُخزَّن '"all"' ويُقرأ 'all' (مع رجوع للنص الخام)."""
    if value is None:
        return None
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
            return decoded if isinstance(decoded, str) else value
        except ValueError:
            return value
    return value


def now_utc():
    return datetime.now(timezone.utc)

def ref_today():
    """«اليوم» المرجعي الافتراضي — يمكن تثبيته للاختبار الحتمي عبر متغيّر
    البيئة IDEA07_TODAY=YYYY-MM-DD (بديل عام عن ?asOf في المسارات التي لا
    تقبل معاملاً). في التشغيل العادي بلا المتغيّر: تاريخ اليوم الحقيقي."""
    raw = os.environ.get("IDEA07_TODAY")
    if raw:
        try:
            return datetime.strptime(raw, "%Y-%m-%d").date()
        except ValueError:
            pass
    return date.today()


def ref_now():
    """الساعة المرجعية للسجلات: الوقت الحقيقي مع تثبيت التاريخ على
    IDEA07_TODAY عند ضبطه — كل مقارنة زمنية داخلية (الجلسات، النوافذ) تستخدمها
    حتى تبقى متسقة مع الطوابع المكتوبة بـref_ts. بلا أثر في التشغيل العادي."""
    now = now_utc()
    raw = os.environ.get("IDEA07_TODAY")
    if raw:
        try:
            d = datetime.strptime(raw, "%Y-%m-%d").date()
            now = now.replace(year=d.year, month=d.month, day=d.day)
        except ValueError:
            pass
    return now


def ref_ts():
    """طابع زمني نصي للسجلات — من ref_now() (نفس الساعة المرجعية)."""
    return ts(ref_now())



def ts(dt):
    return dt.strftime("%Y-%m-%d %H:%M:%S")


def ts_ms(dt):
    """طابع بمللي ثانية — لمقارنة since في السحب (انظر iso_ts_ms)."""
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3]


def parse_ts(s):
    if not s:
        return None
    return datetime.strptime(s, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)


def parse_sync_ts(value, field="updatedAt"):
    """طابع ISO من العميل → datetime UTC — يقبل Z والإزاحات والصيغة بمسافة والتاريخ فقط."""
    if not isinstance(value, str) or not value.strip():
        raise err(400, "invalid_field", f"{field} بصيغة ISO (مثال: 2026-11-25T18:00:00Z)")
    text = value.strip().replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        raise err(400, "invalid_field", f"{field} بصيغة ISO (مثال: 2026-11-25T18:00:00Z)")
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def iso_ts(dt):
    """datetime UTC → ISO مع Z (كما يراه العميل)."""
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def iso_ts_ms(dt):
    """datetime UTC → ISO مع Z ومللي ثانية — لوقت السيرفر في المزامنة.

    سبب الدقة: إصدارات المحفزات بمللي ثانية؛ ولو كان serverTime بثوانٍ فقط
    لفات سحبٌ بـ since=serverTime كتاباتٍ وقعت في نفس الثانية (رأيناها
    في اختبار خطوة 5 — كتابتا API ضاعتا من السحب)."""
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


class ApiError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def err(status, code, message):
    return ApiError(status, code, message)


class Handler(BaseHTTPRequestHandler):
    db_path = None
    protocol_version = "HTTP/1.1"

    # ---------- أدوات ----------
    def log_message(self, *args):
        pass

    def connect(self):
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def send_json(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _cors(self):
        """ترويسات CORS — الواجهة بتتخدم من منفذ تاني (أو ملف محلي) في التطوير،
        والتوكن في هيدر Authorization (بلا كوكيز)، فانعكاس Origin آمن هنا."""
        origin = self.headers.get("Origin")
        self.send_header("Access-Control-Allow-Origin", origin if origin else "*")
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Max-Age", "600")
        # عشان الواجهة تقرأ اسم ملف التصدير من Content-Disposition
        self.send_header("Access-Control-Expose-Headers", "Content-Disposition")

    def do_OPTIONS(self):
        """preflight — قبل أي طلب فيه Authorization/JSON من أصل تاني."""
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def send_bytes(self, status, body, content_type, filename=None):
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", content_type)
        if filename:
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_error_json(self, e):
        self.send_json(e.status, {"error": {"code": e.code, "message": e.message}})

    def read_body(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            raise err(400, "invalid_json", "جسم الطلب ليس JSON صالحاً")
        if not isinstance(data, dict):
            raise err(400, "invalid_json", "جسم الطلب يجب أن يكون كائناً")
        return data

    def bearer_token(self):
        auth = self.headers.get("Authorization") or ""
        if not auth.startswith("Bearer "):
            return None
        return auth[7:].strip() or None

    def session(self):
        token = self.bearer_token()
        if not token:
            raise err(401, "unauthorized", "سجّل الدخول أولاً")
        with SESSIONS_LOCK:
            sess = SESSIONS.get(token)
            if not sess:
                raise err(401, "unauthorized", "الجلسة منتهية — سجّل الدخول مجدداً")
            now = ref_now()
            created = parse_ts(sess.get("created_at"))
            last = parse_ts(sess.get("last_seen")) or created
            if (created and (now - created).total_seconds() > SESSION_TTL_SECONDS) or \
               (last and (now - last).total_seconds() > SESSION_IDLE_SECONDS):
                SESSIONS.pop(token, None)
                raise err(401, "session_expired", "انتهت صلاحية الجلسة — سجّل الدخول مجدداً")
            sess["last_seen"] = ref_ts()
        return token, sess

    def require_family(self, family_id, sess):
        if sess["family_id"] != family_id:
            raise err(403, "forbidden", "لا صلاحية لهذه العائلة")

    @staticmethod
    def family_or_404(conn, family_id):
        fam = conn.execute("SELECT 1 FROM families WHERE id = ?", (family_id,)).fetchone()
        if not fam:
            raise err(404, "not_found", "العائلة غير موجودة")

    def require_father(self, conn, sess):
        row = conn.execute(
            "SELECT permissions FROM users WHERE id = ? AND family_id = ?",
            (sess["user_id"], sess["family_id"]),
        ).fetchone()
        if not row or decode_permission(row["permissions"]) != "all":
            raise err(403, "forbidden", "هذه العملية للأب فقط")

    def perm_of(self, conn, sess):
        """صلاحية الحساب النشط — من جدول users (الجلسة نفسها لا تحمل الصلاحية)."""
        row = conn.execute(
            "SELECT permissions FROM users WHERE id = ? AND family_id = ?",
            (sess["user_id"], sess["family_id"]),
        ).fetchone()
        if not row:
            raise err(401, "unauthorized", "الجلسة منتهية — سجّل الدخول مجدداً")
        return decode_permission(row["permissions"])

    def as_of(self):
        """اليوم المرجعي للحسابات — ?asOf=YYYY-MM-DD (للاختبار الحتمي) أو اليوم
        الحقيقي. كل حسابات خطوة 4 المعتمدة على «اليوم» تمر من هنا."""
        q = parse_qs(urlparse(self.path).query)
        raw = (q.get("asOf") or [None])[0]
        if not raw:
            return ref_today()
        try:
            return datetime.strptime(raw, "%Y-%m-%d").date()
        except ValueError:
            raise err(400, "invalid_field", "asOf بصيغة YYYY-MM-DD")

    # ---------- حسابات مشتقة مشتركة (خطوة 4) — كلها عند الطلب، لا تُخزَّن ----------
    @staticmethod
    def settings_row(conn, family_id):
        row = conn.execute(
            "SELECT * FROM family_settings WHERE family_id = ?", (family_id,)
        ).fetchone()
        if not row:
            raise err(404, "not_found", "إعدادات العائلة غير موجودة")
        return row

    def visible_obligation_rows(self, conn, family_id, perm):
        """صفوف الالتزامات حسب الرؤية: الأب الكل؛ والأم بلا خاص؛ والأولاد بلا شيء."""
        rows = conn.execute(
            "SELECT * FROM obligations WHERE family_id = ? ORDER BY due_date, title",
            (family_id,),
        ).fetchall()
        if perm == "envelope":
            return []
        if perm == "shared":
            return [r for r in rows if not r["private"]]
        return list(rows)

    def gamaya_income_in_month(self, conn, family_id, year, month):
        """دخل قبض الجمعية المستلم فعلاً في شهر معين — مطابقة لـ
        store.js gamayaIncomeInMonth (مجموع المستلم، لا المتوقع)."""
        rows = conn.execute(
            "SELECT p.amount, p.date FROM gameya_payouts p"
            " JOIN gameya_rounds r ON r.id = p.round_id"
            " WHERE r.family_id = ?", (family_id,),
        ).fetchall()
        total = 0
        for r in rows:
            d = datetime.strptime(r["date"], "%Y-%m-%d").date()
            if d.year == year and d.month == month:
                total += r["amount"] or 0
        return total

    def outstanding_receivables(self, conn, family_id):
        """المستحقات المفتوحة (المبلغ − المستلم) — مطابقة لـ
        store.js outstandingReceivables (المستلم من سجل الإيصالات)."""
        total = 0
        for r in conn.execute(
            "SELECT * FROM receivables WHERE family_id = ? AND status = 'open'", (family_id,)
        ).fetchall():
            got = conn.execute(
                "SELECT COALESCE(SUM(amount), 0) AS s FROM receivable_receipts WHERE receivable_id = ?",
                (r["id"],),
            ).fetchone()["s"]
            total += max(0, (r["amount"] or 0) - (got or 0))
        return total

    def seasonal_monthly(self, conn, plan_row, today):
        """الحجز الشهري لخطة موسمية — مطابقة لـ store.js seasonalMonthly:
        تجاوز يدوي (floor) أو round((الهدف − المدخر) ÷ الشهور المتبقية)."""
        if plan_row["status"] != "active":
            return 0
        if plan_row["monthly_override"] is not None and plan_row["monthly_override"] > 0:
            return int(plan_row["monthly_override"])
        due = datetime.strptime(plan_row["target_date"], "%Y-%m-%d").date()
        months = seasonal_months_from(f"{today.year}-{today.month:02d}", due)
        return max(0, round(((plan_row["target_amount"] or 0) - (plan_row["saved_so_far"] or 0)) / months))

    def seasonal_monthly_total(self, conn, family_id, today):
        return sum(
            self.seasonal_monthly(conn, p, today)
            for p in conn.execute(
                "SELECT * FROM seasonal_plans WHERE family_id = ?", (family_id,)
            ).fetchall()
        )

    def freed_totals(self, conn, family_id):
        """مجاميع الفلوس المحررة حسب التخصيص — مطابقة لـ store.js
        (freedGoalAllocationsTotal / freedWeeklyTotal / freedDebtAllocationsTotal)."""
        out = {"goal": 0, "weekly": 0, "debt": 0, "unallocated": 0}
        for r in conn.execute(
            "SELECT status, amount FROM freed_money WHERE family_id = ?", (family_id,)
        ).fetchall():
            if r["status"] in out:
                out[r["status"]] += r["amount"] or 0
        return out

    def remaining_full(self, conn, family_id, today):
        """المتبقي الكامل — مطابقة لـ store.js remaining():
        الراتب − المحجوز − الحجز الموسمي + دخل قبض الجمعية
        − التخصيص الشهري للأهداف − التخصيص الشهري للديون."""
        s = self.settings_row(conn, family_id)
        ft = self.freed_totals(conn, family_id)
        return (s["salary"] - s["reserved"]
                - self.seasonal_monthly_total(conn, family_id, today)
                + self.gamaya_income_in_month(conn, family_id, today.year, today.month)
                - ft["goal"] - ft["debt"])

    def weekly_available(self, conn, family_id, today):
        """المتاح الأسبوعي — مطابقة لـ store.js weeklyAvailable():
        الأساس الأسبوعي − مصاريف الأسبوع − المستحقات المفتوحة
        + دخل قبض الجمعية − floor(الحجز الموسمي ÷ 4)
        + floor(المحرر للأسبوعي ÷ 4)."""
        s = self.settings_row(conn, family_id)
        start, end = week_bounds(today)
        spent = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS s FROM expenses"
            " WHERE family_id = ? AND date >= ? AND date <= ?",
            (family_id, start.isoformat(), end.isoformat()),
        ).fetchone()["s"]
        ft = self.freed_totals(conn, family_id)
        return (s["weekly_base"] - (spent or 0)
                - self.outstanding_receivables(conn, family_id)
                + self.gamaya_income_in_month(conn, family_id, today.year, today.month)
                - self.seasonal_monthly_total(conn, family_id, today) // 4
                + ft["weekly"] // 4)

    def wa_link(self, settings, text):
        """رابط واتساب للنص الجاهز — مطابقة لـ store.js waLink:
        مجموعة → رابط الدعوة (نسخ)؛ رقم → wa.me؛ بلا رقم → null."""
        group = (settings["whatsapp_group"] or "").strip()
        if group:
            return {"url": group, "copyText": True}
        digits = "".join(ch for ch in (settings["whatsapp_number"] or "") if ch.isdigit())
        if not digits:
            return None
        phone = "20" + digits[1:] if digits.startswith("0") else digits
        from urllib.parse import quote as _quote
        return {"url": "https://wa.me/" + phone + "?text=" + _quote(text), "copyText": False}

    @staticmethod
    def confirm_body(body, query):
        """تأكيد الخطوة الثانية — {confirm: true} في الجسم أو ?confirm=true."""
        if body.get("confirm") is True:
            return True
        q = parse_qs(query)
        return (q.get("confirm") or [""])[0].lower() == "true"

    # ---------- تشكيل الردود ----------
    @staticmethod
    def user_out(row):
        return {
            "id": row["id"],
            "name": row["name"],
            "role": row["role"],
            "permission": decode_permission(row["permissions"]),
            "income": row["income"],
            "allowanceWeekly": row["allowance_weekly"],
            "note": row["note"] or "",
        }

    # ---------- التوجيه ----------
    def do_GET(self):
        self.dispatch("GET")

    def do_POST(self):
        self.dispatch("POST")

    def do_PATCH(self):
        self.dispatch("PATCH")

    def do_DELETE(self):
        self.dispatch("DELETE")

    def dispatch(self, method):
        try:
            path = urlparse(self.path).path.rstrip("/") or "/"
            parts = [p for p in path.split("/") if p]
            if method == "GET" and path == "/":
                self.send_json(200, {"ok": True, "service": "idea07-backend", "step": "P3-1 step 7"})
            elif method == "POST" and path == "/auth/login":
                self.auth_login()
            elif method == "POST" and path == "/auth/logout":
                self.auth_logout()
            elif method == "GET" and path == "/auth/me":
                self.auth_me()
            # ---------- النسخ الاحتياطي (نطاق P2-5 الخطوة 7) ----------
            elif method == "POST" and path == "/backup/export":
                self.backup_export()
            elif method == "POST" and path == "/backup/restore":
                self.backup_restore()
            # ---------- خطوة 7: العائلة والإعدادات ----------
            elif len(parts) == 2 and parts[0] == "families":
                if method == "GET":
                    self.family_get(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "settings":
                if method == "PATCH":
                    self.family_settings_patch(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "members":
                if method == "GET":
                    self.members_list(parts[1])
                elif method == "POST":
                    self.members_create(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "members":
                if method == "PATCH":
                    self.members_patch(parts[1], parts[3])
                elif method == "DELETE":
                    self.members_delete(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "obligations":
                if method == "GET":
                    self.obligations_list(parts[1])
                elif method == "POST":
                    self.obligations_create(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "obligations":
                if method == "GET":
                    self.obligations_get(parts[1], parts[3])
                elif method == "PATCH":
                    self.obligations_patch(parts[1], parts[3])
                elif method == "DELETE":
                    self.obligations_delete(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 5 and parts[0] == "families" and parts[2] == "obligations":
                if method == "POST" and parts[4] == "mark-paid":
                    self.obligations_mark_paid(parts[1], parts[3])
                elif method == "POST" and parts[4] == "renew":
                    self.obligations_renew(parts[1], parts[3])
                elif method == "POST" and parts[4] == "skip":
                    self.obligations_skip(parts[1], parts[3])
                elif method == "GET" and parts[4] == "renewals":
                    self.obligations_renewals(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "expenses":
                if method == "GET":
                    self.expenses_list(parts[1])
                elif method == "POST":
                    self.expenses_create(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "expenses":
                if method == "POST" and parts[3] == "voice":
                    self.expenses_voice(parts[1])
                elif method == "POST" and parts[3] == "receipt":
                    self.expenses_receipt(parts[1])
                elif method == "POST" and parts[3] == "sms":
                    self.expenses_sms(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "wallets":
                if method == "GET":
                    self.wallets_list(parts[1])
                elif method == "POST":
                    self.wallets_create(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "wallets":
                if method == "GET" and parts[3] == "transfers":
                    self.wallets_transfers(parts[1])
                elif method == "POST" and parts[3] == "transfer":
                    self.wallets_transfer(parts[1])
                elif method == "PATCH":
                    self.wallets_patch(parts[1], parts[3])
                elif method == "DELETE":
                    self.wallets_delete(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            # ---------- خطوة 4: اللوحة والتقارير ----------
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "dashboard":
                if method == "GET":
                    self.dashboard(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "reports":
                if method == "GET" and parts[3] == "monthly":
                    self.report_monthly(parts[1])
                elif method == "GET" and parts[3] == "export.xlsx":
                    self.report_export_xlsx(parts[1])
                elif method == "GET" and parts[3] == "export.pdf":
                    self.report_export_pdf(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            # ---------- P3-6: التحليلات ----------
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "analytics":
                if method == "GET" and parts[3] == "trends":
                    self.analytics_trends(parts[1])
                elif method == "GET" and parts[3] == "forecast":
                    self.analytics_forecast(parts[1])
                elif method == "GET" and parts[3] == "insights":
                    self.analytics_insights(parts[1])
                elif method == "GET" and parts[3] == "compare":
                    self.analytics_compare(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "budgets":
                if method == "GET":
                    self.budgets_list(parts[1])
                elif method == "POST":
                    self.budgets_set(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "goals":
                if method == "GET":
                    self.goals_list(parts[1])
                elif method == "POST":
                    self.goals_create(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "goals":
                if method == "PATCH":
                    self.goals_patch(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 5 and parts[0] == "families" and parts[2] == "goals":
                if method == "POST" and parts[4] == "contribute":
                    self.goals_contribute(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "gold":
                if method == "GET":
                    self.gold_get(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "gold":
                if method == "POST" and parts[3] == "items":
                    self.gold_add_item(parts[1])
                elif method == "POST" and parts[3] == "transactions":
                    self.gold_add_transaction(parts[1])
                elif method == "PATCH" and parts[3] == "prices":
                    self.gold_set_price(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "receivables":
                if method == "GET":
                    self.receivables_list(parts[1])
                elif method == "POST":
                    self.receivables_create(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 5 and parts[0] == "families" and parts[2] == "receivables":
                if method == "POST" and parts[4] == "mark-received":
                    self.receivables_mark_received(parts[1], parts[3])
                elif method == "POST" and parts[4] == "write-off":
                    self.receivables_write_off(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "gameya":
                if method == "GET":
                    self.gameya_get(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 5 and parts[0] == "families" and parts[2] == "gameya":
                if method == "POST" and parts[4] == "mark-payout":
                    self.gameya_mark_payout(parts[1], parts[3])
                elif method == "POST" and parts[4] == "swap-turns":
                    self.gameya_swap_turns(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "seasonal":
                if method == "GET":
                    self.seasonal_list(parts[1])
                elif method == "POST":
                    self.seasonal_create(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "seasonal":
                if method == "PATCH":
                    self.seasonal_patch(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 5 and parts[0] == "families" and parts[2] == "seasonal":
                if method == "POST" and parts[4] == "complete":
                    self.seasonal_complete(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "allowance-requests":
                if method == "GET":
                    self.requests_list(parts[1])
                elif method == "POST":
                    self.requests_create(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 5 and parts[0] == "families" and parts[2] == "allowance-requests":
                if method == "POST" and parts[4] == "decide":
                    self.requests_decide(parts[1], parts[3])
                elif method == "POST" and parts[4] == "cancel":
                    self.requests_cancel(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "notifications":
                if method == "GET":
                    self.notifications_list(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "notifications":
                if method == "POST" and parts[3] == "send":
                    self.notifications_send(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            # ---------- خطوة 7: سجل الرسائل البنكية ----------
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "sms-log":
                if method == "GET":
                    self.sms_log_list(parts[1])
                elif method == "POST":
                    self.sms_log_create(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "sms-log":
                if method == "DELETE":
                    self.sms_log_delete(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "zakat":
                if method == "GET":
                    self.zakat_get(parts[1])
                elif method == "PATCH":
                    self.zakat_patch(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "zakat":
                if method == "POST" and parts[3] == "payments":
                    self.zakat_add_payment(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 5 and parts[0] == "families" and parts[2] == "zakat":
                if method == "DELETE" and parts[3] == "payments":
                    self.zakat_delete_payment(parts[1], parts[4])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 6 and parts[0] == "families" and parts[2] == "zakat":
                if method == "POST" and parts[3] == "gold" and parts[5] == "toggle":
                    self.zakat_toggle_gold(parts[1], parts[4])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "debt-plan":
                if method == "GET":
                    self.debt_plan_get(parts[1])
                elif method == "PATCH":
                    self.debt_plan_patch(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 5 and parts[0] == "families" and parts[2] == "debt-plan":
                if method == "POST" and parts[4] == "toggle":
                    self.debt_plan_toggle(parts[1], parts[3])
                elif method == "PATCH" and parts[4] == "monthly-payment":
                    self.debt_plan_monthly_payment(parts[1], parts[3])
                elif method == "PATCH" and parts[4] == "interest-rate":
                    self.debt_plan_interest_rate(parts[1], parts[3])
                elif method == "POST" and parts[4] == "allocate-freed":
                    self.debt_plan_allocate_freed(parts[1], parts[3])
                elif method == "POST" and parts[4] == "unallocate-freed":
                    self.debt_plan_unallocate_freed(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 3 and parts[0] == "families" and parts[2] == "freed-money":
                if method == "GET":
                    self.freed_list(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            elif len(parts) == 5 and parts[0] == "families" and parts[2] == "freed-money":
                if method == "POST" and parts[4] == "allocate":
                    self.freed_allocate(parts[1], parts[3])
                elif method == "POST" and parts[4] == "unallocate":
                    self.freed_unallocate(parts[1], parts[3])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            # ---------- خطوة 5: المزامنة ----------
            elif len(parts) == 4 and parts[0] == "families" and parts[2] == "sync":
                if method == "POST" and parts[3] == "push":
                    self.sync_push(parts[1])
                elif method == "POST" and parts[3] == "pull":
                    self.sync_pull(parts[1])
                elif method == "GET" and parts[3] == "conflicts":
                    self.sync_conflicts_list(parts[1])
                else:
                    raise err(404, "not_found", "النهاية غير موجودة")
            else:
                raise err(404, "not_found", "النهاية غير موجودة")
        except ApiError as e:
            self.send_error_json(e)
        except Exception:
            traceback.print_exc()
            self.send_error_json(err(500, "internal", "خطأ في الخادم"))

    # ---------- المصادقة ----------
    def auth_login(self):
        body = self.read_body()
        pin = body.get("pin")
        member_id = body.get("memberId") or "father"
        conn = self.connect()
        try:
            settings = conn.execute(
                "SELECT pin_hash, pin_failures, pin_locked_until FROM family_settings WHERE family_id = 'fam-1'"
            ).fetchone()
            # العائلة في بذرة العرض واحدة (fam-1) — والدخول عليها.
            if not settings:
                raise err(404, "not_found", "العائلة غير موجودة")
            member = conn.execute(
                "SELECT * FROM users WHERE id = ? AND family_id = 'fam-1'", (member_id,)
            ).fetchone()
            if not member:
                raise err(404, "not_found", "العضو غير موجود")
            now = ref_now()
            with SESSIONS_LOCK:
                fails = [t for t in LOGIN_FAILURES.get(member_id, [])
                         if (now - t).total_seconds() <= LOGIN_WINDOW_SECONDS]
                LOGIN_FAILURES[member_id] = fails
                if len(fails) >= LOGIN_MAX_FAILURES:
                    wait = int(LOGIN_WINDOW_SECONDS - (now - fails[0]).total_seconds()) + 1
                    raise err(429, "too_many_attempts",
                              f"محاولات دخول كثيرة — انتظر {wait} ثانية")
            pin_hash = settings["pin_hash"]
            if pin_hash:
                locked_until = parse_ts(settings["pin_locked_until"])
                if locked_until and locked_until > now_utc():
                    wait = int((locked_until - now_utc()).total_seconds()) + 1
                    raise err(401, "pin_locked", f"انتظر {wait} ثانية قبل المحاولة التالية")
                if djb2(pin) != pin_hash:
                    failures = (settings["pin_failures"] or 0) + 1
                    if failures >= PIN_MAX_FAILURES:
                        conn.execute(
                            "UPDATE family_settings SET pin_failures = 0, pin_locked_until = ? WHERE family_id = 'fam-1'",
                            (ts(now_utc() + timedelta(seconds=PIN_LOCK_SECONDS)),),
                        )
                    else:
                        conn.execute(
                            "UPDATE family_settings SET pin_failures = ? WHERE family_id = 'fam-1'",
                            (failures,),
                        )
                    conn.commit()
                    with SESSIONS_LOCK:
                        LOGIN_FAILURES.setdefault(member_id, []).append(ref_now())
                    raise err(401, "invalid_pin", "الـPIN غير صحيح")
                conn.execute(
                    "UPDATE family_settings SET pin_failures = 0, pin_locked_until = NULL WHERE family_id = 'fam-1'"
                )
                conn.commit()
            token = secrets.token_hex(32)
            with SESSIONS_LOCK:
                SESSIONS[token] = {"user_id": member["id"], "family_id": "fam-1",
                                   "created_at": ref_ts(), "last_seen": ref_ts()}
                LOGIN_FAILURES.pop(member_id, None)
            self.send_json(200, {"token": token, "user": self.user_out(member),
                                 "expiresIn": SESSION_TTL_SECONDS,
                                 "idleTimeout": SESSION_IDLE_SECONDS})
        finally:
            conn.close()

    def auth_logout(self):
        token, _sess = self.session()
        with SESSIONS_LOCK:
            SESSIONS.pop(token, None)
        self.send_json(200, {"ok": True})

    def auth_me(self):
        _token, sess = self.session()
        conn = self.connect()
        try:
            member = conn.execute(
                "SELECT * FROM users WHERE id = ? AND family_id = ?",
                (sess["user_id"], sess["family_id"]),
            ).fetchone()
            if not member:
                raise err(401, "unauthorized", "الجلسة منتهية — سجّل الدخول مجدداً")
            self.send_json(200, {"user": self.user_out(member)})
        finally:
            conn.close()

    # ---------- العائلة والإعدادات (خطوة 7 — من مسح العقود) ----------
    @staticmethod
    def settings_out(row):
        return {
            "salary": row["salary"],
            "reserved": row["reserved"],
            "weeklyBase": row["weekly_base"],
            "currentMonth": row["current_month"],
            "greeting": row["greeting"],
            "currency": row["currency"],
            "language": row["language"],
            "budgetWarnPct": row["budget_warn_pct"],
            "reminderDays": json.loads(row["reminder_days"]) if row["reminder_days"] else [7, 3, 1],
            "payday": row["payday"],
            "onboarded": bool(row["onboarded"]),
            "whatsappNumber": row["whatsapp_number"],
            "whatsappGroup": row["whatsapp_group"],
            "kidsEnvelopeWeekly": row["kids_envelope_weekly"],
            "lastWalletId": row["last_wallet_id"],
        }

    def family_get(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            fam = conn.execute("SELECT * FROM families WHERE id = ?", (family_id,)).fetchone()
            settings = self.settings_row(conn, family_id)
            if perm == "envelope":
                # الأولاد: الاسم + الظرف فقط — بلا أرقام العائلة (مطابقةً للوحة).
                self.send_json(200, {
                    "family": {"id": fam["id"], "name": fam["name"]},
                    "settings": {"kidsEnvelopeWeekly": settings["kids_envelope_weekly"]},
                })
                return
            self.send_json(200, {
                "family": {"id": fam["id"], "name": fam["name"], "createdAt": fam["created_at"]},
                "settings": self.settings_out(settings),
            })
        finally:
            conn.close()

    def family_settings_patch(self, family_id):
        _token, sess = self.session()
        body = self.read_body()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            allowed = {
                "salary": "salary", "reserved": "reserved", "weeklyBase": "weekly_base",
                "currentMonth": "current_month", "greeting": "greeting",
                "currency": "currency", "language": "language",
                "budgetWarnPct": "budget_warn_pct", "reminderDays": "reminder_days",
                "payday": "payday", "onboarded": "onboarded",
                "whatsappNumber": "whatsapp_number", "whatsappGroup": "whatsapp_group",
                "kidsEnvelopeWeekly": "kids_envelope_weekly", "lastWalletId": "last_wallet_id",
            }
            for k in body:
                if k not in allowed:
                    raise err(400, "invalid_field", "حقل غير قابل للتعديل هنا: %s" % k)
            if not body:
                raise err(400, "invalid_field", "لا حقل قابل للتعديل")
            updates = {}
            for k, col in allowed.items():
                if k not in body:
                    continue
                v = body[k]
                if k in ("salary", "reserved", "weeklyBase", "budgetWarnPct", "payday",
                         "kidsEnvelopeWeekly"):
                    if isinstance(v, bool) or not isinstance(v, int) or v < 0:
                        raise err(400, "invalid_field", "%s يجب أن يكون عدداً صحيحاً غير سالب" % k)
                    updates[col] = v
                elif k == "reminderDays":
                    if (not isinstance(v, list) or not v
                            or any(isinstance(x, bool) or not isinstance(x, int) or x < 0 for x in v)):
                        raise err(400, "invalid_field", "reminderDays يجب أن تكون قائمة أعداد صحيحة")
                    updates[col] = json.dumps(v)
                elif k == "onboarded":
                    if not isinstance(v, bool):
                        raise err(400, "invalid_field", "onboarded يجب أن تكون true/false")
                    updates[col] = 1 if v else 0
                elif k == "lastWalletId":
                    if v is not None:
                        w = conn.execute("SELECT 1 FROM wallets WHERE id = ? AND family_id = ?",
                                         (v, family_id)).fetchone()
                        if not w:
                            raise err(404, "not_found", "المحفظة غير موجودة")
                    updates[col] = v
                else:
                    if not isinstance(v, str):
                        raise err(400, "invalid_field", "%s يجب أن يكون نصاً" % k)
                    updates[col] = v
            sets = ", ".join("%s = ?" % c for c in updates)
            conn.execute("UPDATE family_settings SET %s WHERE family_id = ?" % sets,
                         (*updates.values(), family_id))
            conn.commit()
            settings = self.settings_row(conn, family_id)
            self.send_json(200, {"settings": self.settings_out(settings)})
        finally:
            conn.close()

    # ---------- الأعضاء ----------
    def members_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            rows = conn.execute(
                "SELECT * FROM users WHERE family_id = ? ORDER BY rowid", (family_id,)
            ).fetchall()
            self.send_json(200, {"members": [self.user_out(r) for r in rows]})
        finally:
            conn.close()

    def members_create(self, family_id):
        _token, sess = self.session()
        body = self.read_body()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            name = (body.get("name") or "").strip()
            if not name:
                raise err(400, "missing_field", "اسم العضو مطلوب")
            role = body.get("role") or "kids"
            if role not in ROLES:
                raise err(400, "invalid_field", "الدور غير صالح (father/mother/kids)")
            permission = body.get("permission") or ROLE_PERMISSION[role]
            if permission not in PERMISSIONS:
                raise err(400, "invalid_field", "الصلاحية غير صالحة (all/shared/envelope)")
            income = body.get("income", 0)
            allowance = body.get("allowanceWeekly", 0)
            if not isinstance(income, int) or income < 0 or not isinstance(allowance, int) or allowance < 0:
                raise err(400, "invalid_field", "الدخل ومصروف الأسبوع أعداد صحيحة غير سالبة")
            note = body.get("note") or ""
            member_id = (body.get("id") or "").strip() or ("member-" + secrets.token_hex(4))
            exists = conn.execute("SELECT 1 FROM users WHERE id = ?", (member_id,)).fetchone()
            if exists:
                raise err(409, "conflict", "عضو بهذا المعرف موجود بالفعل")
            conn.execute(
                "INSERT INTO users (id, family_id, name, role, permissions, income, allowance_weekly, note, pin_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)",
                (member_id, family_id, name, role, json.dumps(permission), income, allowance, note, ref_ts()),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (member_id,)).fetchone()
            self.send_json(201, {"member": self.user_out(row)})
        finally:
            conn.close()

    def members_patch(self, family_id, user_id):
        _token, sess = self.session()
        body = self.read_body()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM users WHERE id = ? AND family_id = ?", (user_id, family_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "العضو غير موجود")
            updates = {}
            if "name" in body:
                name = (body.get("name") or "").strip()
                if not name:
                    raise err(400, "missing_field", "اسم العضو مطلوب")
                updates["name"] = name
            if "income" in body:
                if not isinstance(body["income"], int) or body["income"] < 0:
                    raise err(400, "invalid_field", "الدخل عدد صحيح غير سالب")
                updates["income"] = body["income"]
            if "allowanceWeekly" in body:
                if not isinstance(body["allowanceWeekly"], int) or body["allowanceWeekly"] < 0:
                    raise err(400, "invalid_field", "مصروف الأسبوع عدد صحيح غير سالب")
                updates["allowance_weekly"] = body["allowanceWeekly"]
            if "permission" in body:
                if row["id"] == "father":
                    raise err(400, "cannot_change_father_permission", "لا يمكن تغيير صلاحية حساب الأب")
                if body["permission"] not in PERMISSIONS:
                    raise err(400, "invalid_field", "الصلاحية غير صالحة (all/shared/envelope)")
                updates["permissions"] = json.dumps(body["permission"])
            if "note" in body:
                updates["note"] = body.get("note") or ""
            if not updates:
                raise err(400, "missing_field", "لا حقول صالحة للتعديل")
            sets = ", ".join(f"{k} = ?" for k in updates)
            conn.execute(
                f"UPDATE users SET {sets} WHERE id = ? AND family_id = ?",
                (*updates.values(), user_id, family_id),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            self.send_json(200, {"member": self.user_out(row)})
        finally:
            conn.close()

    def members_delete(self, family_id, user_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM users WHERE id = ? AND family_id = ?", (user_id, family_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "العضو غير موجود")
            if row["role"] == "father":
                raise err(400, "cannot_delete_father", "لا يمكن حذف الأب")
            conn.execute("DELETE FROM users WHERE id = ? AND family_id = ?", (user_id, family_id))
            conn.commit()
            self.send_json(200, {"ok": True})
        finally:
            conn.close()


    # ---------- الالتزامات (خطوة 3) ----------
    def obligation_out(self, row, today):
        details = {}
        if row["details"]:
            try:
                details = json.loads(row["details"])
            except (ValueError, TypeError):
                details = {}
        return {
            "id": row["id"], "familyId": row["family_id"], "userId": row["user_id"],
            "type": row["type"], "title": row["title"], "entity": row["entity"],
            "amount": row["amount"], "dueDate": row["due_date"], "dueDay": row["due_day"],
            "frequency": row["frequency"], "startDate": row["start_date"], "endDate": row["end_date"],
            "paidCount": row["paid_count"], "totalCount": row["total_count"],
            "progress": row["progress"], "status": row["status"],
            "autoRenew": bool(row["auto_renew"]), "cycleMonth": row["cycle_month"],
            "rolledOver": row["rolled_over"], "private": bool(row["private"]),
            "interestRate": row["interest_rate"], "icon": row["icon"],
            "details": details, "createdAt": row["created_at"],
            "overdue": is_overdue(row, today), "overdueDays": overdue_days(row, today),
        }

    def obligation_row(self, conn, family_id, ob_id):
        row = conn.execute(
            "SELECT * FROM obligations WHERE family_id = ? AND id = ?", (family_id, ob_id)
        ).fetchone()
        if not row:
            raise err(404, "not_found", "الالتزام غير موجود")
        return row

    def visible_obligation(self, conn, family_id, ob_id, sess):
        """التزام واحد مع فحص الرؤية: الأم لا ترى الديون الخاصة (404 لا 403 —
        حتى لا يُكشف وجودها)؛ والأولاد لا يرون أي التزام."""
        row = self.obligation_row(conn, family_id, ob_id)
        perm = self.perm_of(conn, sess)
        if perm == "envelope":
            raise err(404, "not_found", "الالتزام غير موجود")
        if perm == "shared" and row["private"]:
            raise err(404, "not_found", "الالتزام غير موجود")
        return row

    def create_freed_entry(self, conn, family_id, ob_row, note):
        """سجل مبلغ محرر مرة واحدة لكل قسط/مدرسة (P2-21 قرار 3) — مطابقة لـ store.js."""
        if ob_row["type"] not in ("installment", "school"):
            return None
        existing = conn.execute(
            "SELECT id FROM freed_money WHERE family_id = ? AND obligation_id = ?",
            (family_id, ob_row["id"]),
        ).fetchone()
        if existing:
            return None
        fid = "freed-" + str(int(time.time() * 1000)) + "-" + str(random.randint(0, 99999))
        today = ref_today().isoformat()
        conn.execute(
            "INSERT INTO freed_money (id, family_id, obligation_id, obligation_name, amount, status, goal_id, debt_id, once, freed_at, note)"
            " VALUES (?, ?, ?, ?, ?, 'unallocated', NULL, NULL, 0, ?, ?)",
            (fid, family_id, ob_row["id"], ob_row["title"], obligation_amount(ob_row), today, note),
        )
        return {"id": fid, "obligationId": ob_row["id"], "obligationName": ob_row["title"],
                "amount": obligation_amount(ob_row), "status": "unallocated", "freedAt": today, "note": note}

    def obligations_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            q = parse_qs(urlparse(self.path).query)
            rows = conn.execute(
                "SELECT * FROM obligations WHERE family_id = ? ORDER BY due_date, title",
                (family_id,),
            ).fetchall()
            today = ref_today().isoformat()
            out = []
            for r in rows:
                if perm == "envelope":
                    continue
                if perm == "shared" and r["private"]:
                    continue
                if q.get("type") and r["type"] != q["type"][0]:
                    continue
                if q.get("status"):
                    st = q["status"][0]
                    if st == "due":
                        st = "active"
                    if r["status"] != st:
                        continue
                if q.get("userId") and r["user_id"] != q["userId"][0]:
                    continue
                out.append(self.obligation_out(r, today))
            self.send_json(200, {"obligations": out})
        finally:
            conn.close()

    def obligations_get(self, family_id, ob_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            row = self.visible_obligation(conn, family_id, ob_id, sess)
            self.send_json(200, {"obligation": self.obligation_out(row, ref_today().isoformat())})
        finally:
            conn.close()

    def obligations_create(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            kind = body.get("type")
            if kind not in OBLIGATION_KINDS:
                raise err(400, "invalid_field", "نوع الالتزام غير صالح")
            title = (body.get("title") or "").strip()
            if not title:
                raise err(400, "missing_field", "اسم الالتزام مطلوب")
            amount = body.get("amount")
            if not isinstance(amount, int) or isinstance(amount, bool) or amount < 0:
                raise err(400, "invalid_field", "المبلغ عدد صحيح غير سالب")
            paid = body.get("paidCount", 0)
            total = body.get("totalCount", 0)
            if not isinstance(paid, int) or isinstance(paid, bool) or paid < 0:
                raise err(400, "invalid_field", "paidCount عدد صحيح غير سالب")
            if not isinstance(total, int) or isinstance(total, bool) or total < 0:
                raise err(400, "invalid_field", "totalCount عدد صحيح غير سالب")
            progress = body.get("progress")
            if progress is None:
                progress = plan_progress(paid, total)
            elif not isinstance(progress, int) or isinstance(progress, bool) or progress < 0 or progress > 100:
                raise err(400, "invalid_field", "progress من 0 إلى 100")
            status = body.get("status", "active")
            if status == "due":
                status = "active"
            if status not in OBLIGATION_STATUSES:
                raise err(400, "invalid_field", "حالة الالتزام غير صالحة")
            due_date = body.get("dueDate")
            if due_date is not None:
                try:
                    datetime.strptime(due_date, "%Y-%m-%d")
                except ValueError:
                    raise err(400, "invalid_field", "dueDate بصيغة YYYY-MM-DD")
            due_day = body.get("dueDay")
            if due_day is not None and (not isinstance(due_day, int) or isinstance(due_day, bool) or due_day < 1 or due_day > 31):
                raise err(400, "invalid_field", "dueDay من 1 إلى 31")
            details = body.get("details", {})
            if not isinstance(details, dict):
                raise err(400, "invalid_field", "details كائن")
            auto_renew = body.get("autoRenew")
            if auto_renew is None:
                auto_renew = kind in RENEWABLE_KINDS
            ob_id = "ob-" + str(int(time.time() * 1000)) + "-" + str(random.randint(0, 99999))
            now = ref_ts()
            conn.execute(
                "INSERT INTO obligations (id, family_id, user_id, type, title, entity, amount, due_date, due_day,"
                " frequency, start_date, end_date, paid_count, total_count, progress, status, auto_renew,"
                " cycle_month, rolled_over, private, interest_rate, icon, details, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (ob_id, family_id, body.get("userId") or sess["user_id"], kind, title,
                 body.get("entity"), amount, due_date, due_day,
                 body.get("frequency", "monthly"), body.get("startDate"), body.get("endDate"),
                 paid, total, progress, status, 1 if auto_renew else 0,
                 body.get("cycleMonth"), body.get("rolledOver", 0) or 0,
                 1 if body.get("private") else 0, body.get("interestRate"), body.get("icon"),
                 json.dumps(details, ensure_ascii=False), now),
            )
            conn.commit()
            row = self.obligation_row(conn, family_id, ob_id)
            self.send_json(201, {"obligation": self.obligation_out(row, ref_today().isoformat())})
        finally:
            conn.close()

    def obligations_patch(self, family_id, ob_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = self.obligation_row(conn, family_id, ob_id)
            body = self.read_body()
            if not body:
                raise err(400, "invalid_field", "لا توجد حقول للتعديل")
            allowed = {"title", "amount", "entity", "dueDate", "dueDay", "frequency", "startDate",
                       "endDate", "paidCount", "totalCount", "progress", "status", "autoRenew",
                       "cycleMonth", "rolledOver", "private", "interestRate", "icon", "details", "userId"}
            for k in body:
                if k not in allowed:
                    raise err(400, "invalid_field", f"حقل غير مسموح: {k}")
            col = {"title": "title", "amount": "amount", "entity": "entity", "dueDate": "due_date",
                   "dueDay": "due_day", "frequency": "frequency", "startDate": "start_date",
                   "endDate": "end_date", "paidCount": "paid_count", "totalCount": "total_count",
                   "progress": "progress", "status": "status", "autoRenew": "auto_renew",
                   "cycleMonth": "cycle_month", "rolledOver": "rolled_over", "private": "private",
                   "interestRate": "interest_rate", "icon": "icon", "details": "details", "userId": "user_id"}
            sets, vals = [], []
            for k, v in body.items():
                c = col[k]
                if k == "status":
                    if v == "due":
                        v = "active"
                    if v not in OBLIGATION_STATUSES:
                        raise err(400, "invalid_field", "حالة الالتزام غير صالحة")
                if k in ("amount", "paidCount", "totalCount", "rolledOver") and (not isinstance(v, int) or isinstance(v, bool) or v < 0):
                    raise err(400, "invalid_field", f"{k} عدد صحيح غير سالب")
                if k == "progress" and (not isinstance(v, int) or isinstance(v, bool) or v < 0 or v > 100):
                    raise err(400, "invalid_field", "progress من 0 إلى 100")
                if k == "dueDay" and v is not None and (not isinstance(v, int) or isinstance(v, bool) or v < 1 or v > 31):
                    raise err(400, "invalid_field", "dueDay من 1 إلى 31")
                if k in ("dueDate", "startDate", "endDate") and v is not None:
                    try:
                        datetime.strptime(v, "%Y-%m-%d")
                    except ValueError:
                        raise err(400, "invalid_field", f"{k} بصيغة YYYY-MM-DD")
                if k == "details" and not isinstance(v, dict):
                    raise err(400, "invalid_field", "details كائن")
                if k in ("autoRenew", "private"):
                    v = 1 if v else 0
                if k == "details":
                    v = json.dumps(v, ensure_ascii=False)
                sets.append(f"{c} = ?")
                vals.append(v)
            # قاعدة v1 (updateObligation): إن تغيّر المدفوع أُعيد حساب التقدم (Math.round)
            # إلا إن أُعطي التقدم صراحة في نفس التعديل؛ وإن اكتمل صار paid، وإن نقص صار active.
            paid_changed = False
            new_paid, new_total = row["paid_count"], row["total_count"]
            if "paidCount" in body and body["paidCount"] != row["paid_count"]:
                paid_changed = True
                new_paid = body["paidCount"]
            if "totalCount" in body:
                new_total = body["totalCount"]
            if row["type"] in ("installment", "school") and paid_changed:
                if "progress" not in body:
                    sets.append("progress = ?")
                    vals.append(plan_progress(new_paid, new_total))
                if new_paid >= new_total:
                    sets.append("status = ?")
                    vals.append("paid")
                elif row["status"] == "paid":
                    sets.append("status = ?")
                    vals.append("active")
            vals.append(ob_id)
            conn.execute(f"UPDATE obligations SET {', '.join(sets)} WHERE id = ?", vals)
            conn.commit()
            row = self.obligation_row(conn, family_id, ob_id)
            self.send_json(200, {"obligation": self.obligation_out(row, ref_today().isoformat())})
        finally:
            conn.close()

    def obligations_delete(self, family_id, ob_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = self.obligation_row(conn, family_id, ob_id)
            freed = None
            # حذف/إغلاق قسط مبكراً يحرّر مبلغه الشهري (P2-21 قرار 6) — مطابقة لـ store.js.
            if row["type"] in ("installment", "school") and row["status"] == "active":
                freed = self.create_freed_entry(conn, family_id, row, "deleted")
            # حذف التبعيات صراحة (المخطط بلا ON DELETE CASCADE — الترجمة الأمينة للتصميم).
            conn.execute("DELETE FROM obligation_renewals WHERE obligation_id = ?", (ob_id,))
            conn.execute("DELETE FROM installments WHERE obligation_id = ?", (ob_id,))
            conn.execute("DELETE FROM gameya_members WHERE round_id IN (SELECT id FROM gameya_rounds WHERE obligation_id = ?)", (ob_id,))
            conn.execute("DELETE FROM gameya_payouts WHERE round_id IN (SELECT id FROM gameya_rounds WHERE obligation_id = ?)", (ob_id,))
            conn.execute("DELETE FROM gameya_turn_log WHERE round_id IN (SELECT id FROM gameya_rounds WHERE obligation_id = ?)", (ob_id,))
            conn.execute("DELETE FROM gameya_rounds WHERE obligation_id = ?", (ob_id,))
            conn.execute("DELETE FROM debt_plan_overrides WHERE obligation_id = ?", (ob_id,))
            conn.execute("DELETE FROM notifications WHERE obligation_id = ?", (ob_id,))
            # إلغاء تخصيص أي مبلغ محرر كان موجَّهاً لهذا الدين (قرار 6: الحذف يخرجه من خطة السداد).
            conn.execute(
                "UPDATE freed_money SET status = 'unallocated', debt_id = NULL, once = 0"
                " WHERE family_id = ? AND debt_id = ?", (family_id, ob_id),
            )
            # سجلات المبلغ المحرر التي أنشأها هذا الالتزام تبقى (المال ما زال محرراً)
            # لكن بلا رابط للالتزام المحذوف (المخطط بلا ON DELETE CASCADE).
            conn.execute(
                "UPDATE freed_money SET obligation_id = NULL WHERE obligation_id = ?", (ob_id,)
            )
            conn.execute("DELETE FROM obligations WHERE id = ?", (ob_id,))
            conn.commit()
            self.send_json(200, {"deleted": True, "id": ob_id, "freed": freed})
        finally:
            conn.close()

    def obligations_mark_paid(self, family_id, ob_id):
        """تسجيل دفعة — يزيد paid_count ويحدّث الحالة، ويعيد حساب التقدم (Math.round)
        عند تغيّر المدفوع (ملاحظة المراجعة 3)؛ وآخر دفعة تُنشئ سجل مبلغ محرر (P2-21)."""
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = self.obligation_row(conn, family_id, ob_id)
            if row["status"] == "paid":
                raise err(409, "already_paid", "الالتزام مدفوع بالفعل")
            freed = None
            if row["type"] in ("installment", "school"):
                new_paid = min(row["total_count"], row["paid_count"] + 1)
                new_progress = plan_progress(new_paid, row["total_count"])
                new_status = "paid" if new_paid >= row["total_count"] else row["status"]
                conn.execute(
                    "UPDATE obligations SET paid_count = ?, progress = ?, status = ? WHERE id = ?",
                    (new_paid, new_progress, new_status, ob_id),
                )
                if new_status == "paid":
                    fresh = self.obligation_row(conn, family_id, ob_id)
                    freed = self.create_freed_entry(conn, family_id, fresh, None)
            else:
                conn.execute("UPDATE obligations SET status = 'paid' WHERE id = ?", (ob_id,))
            conn.commit()
            row = self.obligation_row(conn, family_id, ob_id)
            self.send_json(200, {"obligation": self.obligation_out(row, ref_today().isoformat()), "freed": freed})
        finally:
            conn.close()

    def obligations_renew(self, family_id, ob_id):
        """تجديد دورة — مطابقة لـ maybeRenew في store.js (P2-14): لحاق بالأشهر الفائتة،
        سجل لكل شهر فائت (مدفوع/متخطَّى/مرحَّل)، والترحيل = مبلغ الدورة إن لم تُدفع
        ولم تُتخطَّ. الحالة في السجل تُرجَع في الرد فقط (لا عمود لها في التصميم)."""
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = self.obligation_row(conn, family_id, ob_id)
            if row["type"] not in RENEWABLE_KINDS:
                raise err(400, "cannot_renew", "هذا النوع لا يتجدد")
            if not row["auto_renew"]:
                raise err(400, "auto_renew_off", "التجديد التلقائي متوقف لهذا الالتزام")
            body = self.read_body() or {}
            as_of = body.get("asOf")
            if as_of is not None:
                try:
                    cur_date = datetime.strptime(as_of, "%Y-%m-%d").date()
                except ValueError:
                    raise err(400, "invalid_field", "asOf بصيغة YYYY-MM-DD")
            else:
                cur_date = ref_today()
            cur = f"{cur_date.year:04d}-{cur_date.month:02d}"
            due = row["due_date"]
            cyc = row["cycle_month"] or (due[:7] if due else cur)
            renewed = []
            cur_due = datetime.strptime(due, "%Y-%m-%d").date() if due else cur_date
            cur_status, cur_rolled = row["status"], row["rolled_over"]
            while cyc < cur:
                # حالة السجل للدورة المغلقة: «مدفوع» إن دُفعت؛ و«متخطَّى» إن كانت
                # الحالة متخطَّاة ولم تُستهلك بعد — تُستهلك مرة واحدة: إن وُجد سجل
                # للدورة السابقة مباشرة فالتخطي سُجّل به أصلاً (نهاية skip)،
                # والدورة الحالية تُغلق «مرحَّلة». وإلا «مرحَّل».
                if cur_status == "paid":
                    status = "paid"
                elif cur_status == "skipped":
                    py, pm = (int(x) for x in cyc.split("-"))
                    py, pm = (py - 1, 12) if pm == 1 else (py, pm - 1)
                    prev = f"{py:04d}-{pm:02d}"
                    prior = conn.execute(
                        "SELECT 1 FROM obligation_renewals WHERE obligation_id = ? AND cycle_month = ?",
                        (ob_id, prev),
                    ).fetchone()
                    status = "rolled" if prior else "skipped"
                else:
                    status = "rolled"
                amt = obligation_amount({**dict(row), "rolled_over": cur_rolled, "amount": row["amount"]})
                rid = "ren-" + str(int(time.time() * 1000)) + "-" + str(random.randint(0, 99999))
                y, m = (int(x) for x in cyc.split("-"))
                ny, nm = (y + 1, 1) if m == 12 else (y, m + 1)
                renewed_at = f"{ny:04d}-{nm:02d}-01"
                conn.execute(
                    "INSERT INTO obligation_renewals (id, obligation_id, cycle_month, amount, renewed_at)"
                    " VALUES (?, ?, ?, ?, ?)", (rid, ob_id, cyc, amt, renewed_at),
                )
                renewed.append({"month": cyc, "amount": amt, "status": status})
                # الترحيل يتبع حالة السجل لا حالة الصف: «متخطَّى»/«مدفوع» بلا ترحيل؛
                # و«مرحَّل» يرحّل المبلغ (قاعدة ب قد تفصل بينهما).
                carry = 0 if status in ("paid", "skipped") else amt
                last_day = calendar.monthrange(ny, nm)[1]
                cur_due = date(ny, nm, min(cur_due.day, last_day))
                cyc = f"{ny:04d}-{nm:02d}"
                cur_status = "active"
                cur_rolled = carry
            if renewed:
                conn.execute(
                    "UPDATE obligations SET due_date = ?, due_day = ?, cycle_month = ?, status = 'active', rolled_over = ? WHERE id = ?",
                    (cur_due.isoformat(), cur_due.day, cyc, cur_rolled, ob_id),
                )
                conn.commit()
            elif row["status"] == "skipped" and row["cycle_month"] == cur:
                # قاعدة (أ): لا دورات فائتة والحالة «متخطَّى» والدورة الحالية هي
                # دورة جديدة بعد التخطي — تبدأ الدورة مستحقة (active).
                conn.execute("UPDATE obligations SET status = 'active' WHERE id = ?", (ob_id,))
                conn.commit()
            row = self.obligation_row(conn, family_id, ob_id)
            self.send_json(200, {
                "obligation": self.obligation_out(row, ref_today().isoformat()),
                "renewed": len(renewed), "renewals": renewed,
            })
        finally:
            conn.close()

    def obligations_skip(self, family_id, ob_id):
        """تخطي هذا الشهر — قرار المنسق 18:29 قبل خطوة 3: نهاية مخصصة
        POST /obligations/:id/skip (الأب فقط) — تسجّل الدورة الحالية متخطَّاة
        في سجل التجديد (status skipped) وتقدّم cycle_month بلا أي ترحيل للمبلغ؛
        والصف يعرض «متخطَّى» بلا إجراءات — مطابقة لـ v1.
        قاعدتان تجعلان القرار متسقاً ذاتياً (موثقتان هنا وفي README):
        (أ) عند التجديد: إن كان cycle_month هو الشهر الحالي والحالة «متخطَّى»
        فالدورة المتخطَّاة انتهت — تبدأ الدورة الجديدة مستحقة (active).
        (ب) عند إغلاق دورة في التجديد: «متخطَّى» تُستهلك مرة واحدة فقط —
        إن وُجد سجل تجديد للدورة السابقة مباشرة فالحالة المتخطَّاة استُهلكت
        به، والدورة الحالية تُغلق «مرحَّلة» لا «متخطَّاة» (وإلا اختفى مبلغ
        شهر كامل من الخطة)."""
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = self.obligation_row(conn, family_id, ob_id)
            if row["type"] not in RENEWABLE_KINDS or row["status"] in ("paid", "skipped"):
                raise err(400, "cannot_skip", "لا يمكن تخطي هذا الالتزام")
            cur_cycle = row["cycle_month"] or (row["due_date"][:7] if row["due_date"] else ref_today().strftime("%Y-%m"))
            amt = obligation_amount(row)
            y, m = (int(x) for x in cur_cycle.split("-"))
            ny, nm = (y + 1, 1) if m == 12 else (y, m + 1)
            renewed_at = f"{ny:04d}-{nm:02d}-01"
            rid = "ren-" + str(int(time.time() * 1000)) + "-" + str(random.randint(0, 99999))
            conn.execute(
                "INSERT INTO obligation_renewals (id, obligation_id, cycle_month, amount, renewed_at)"
                " VALUES (?, ?, ?, ?, ?)", (rid, ob_id, cur_cycle, amt, renewed_at),
            )
            cur_due = datetime.strptime(row["due_date"], "%Y-%m-%d").date() if row["due_date"] else date(ny, nm, 1)
            last_day = calendar.monthrange(ny, nm)[1]
            new_due = date(ny, nm, min(cur_due.day, last_day))
            conn.execute(
                "UPDATE obligations SET status = 'skipped', cycle_month = ?, due_date = ?, due_day = ?, rolled_over = 0 WHERE id = ?",
                (f"{ny:04d}-{nm:02d}", new_due.isoformat(), new_due.day, ob_id),
            )
            conn.commit()
            row = self.obligation_row(conn, family_id, ob_id)
            self.send_json(200, {
                "obligation": self.obligation_out(row, ref_today().isoformat()),
                "renewal": {"month": cur_cycle, "amount": amt, "status": "skipped"},
            })
        finally:
            conn.close()

    def obligations_renewals(self, family_id, ob_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.visible_obligation(conn, family_id, ob_id, sess)
            rows = conn.execute(
                "SELECT * FROM obligation_renewals WHERE obligation_id = ? ORDER BY cycle_month DESC",
                (ob_id,),
            ).fetchall()
            self.send_json(200, {"renewals": [
                {"id": r["id"], "obligationId": r["obligation_id"], "cycleMonth": r["cycle_month"],
                 "amount": r["amount"], "renewedAt": r["renewed_at"]} for r in rows
            ]})
        finally:
            conn.close()

    # ---------- المصروفات (خطوة 3) ----------
    def expense_out(self, row):
        return {
            "id": row["id"], "familyId": row["family_id"], "userId": row["user_id"],
            "walletId": row["wallet_id"], "category": row["category"], "amount": row["amount"],
            "date": row["date"], "source": row["source"], "receiptText": row["receipt_text"],
            "createdAt": row["created_at"],
        }

    def wallet_out(self, row):
        return {"id": row["id"], "familyId": row["family_id"], "name": row["name"], "balance": row["balance"]}

    def expenses_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            q = parse_qs(urlparse(self.path).query)
            sql = "SELECT * FROM expenses WHERE family_id = ?"
            vals = [family_id]
            if perm == "envelope":
                sql += " AND user_id = ?"
                vals.append(sess["user_id"])
            elif q.get("userId"):
                sql += " AND user_id = ?"
                vals.append(q["userId"][0])
            if q.get("category"):
                sql += " AND category = ?"
                vals.append(q["category"][0])
            if q.get("walletId"):
                sql += " AND wallet_id = ?"
                vals.append(q["walletId"][0])
            if q.get("date"):
                sql += " AND date = ?"
                vals.append(q["date"][0])
            if q.get("dateFrom"):
                sql += " AND date >= ?"
                vals.append(q["dateFrom"][0])
            if q.get("dateTo"):
                sql += " AND date <= ?"
                vals.append(q["dateTo"][0])
            sql += " ORDER BY date DESC, created_at DESC"
            rows = conn.execute(sql, vals).fetchall()
            self.send_json(200, {"expenses": [self.expense_out(r) for r in rows]})
        finally:
            conn.close()

    def expenses_create(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            body = self.read_body()
            amount = body.get("amount")
            if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
                raise err(400, "invalid_field", "المبلغ عدد صحيح موجب")
            category = body.get("category")
            if category not in CATEGORIES:
                raise err(400, "invalid_field", "التصنيف غير صالح")
            exp_date = body.get("date") or ref_today().isoformat()
            try:
                datetime.strptime(exp_date, "%Y-%m-%d")
            except ValueError:
                raise err(400, "invalid_field", "date بصيغة YYYY-MM-DD")
            settings = conn.execute(
                "SELECT last_wallet_id FROM family_settings WHERE family_id = ?", (family_id,)
            ).fetchone()
            wallet_id = body.get("walletId") or (settings["last_wallet_id"] if settings else None)
            if not wallet_id:
                raise err(400, "missing_field", "لا توجد محفظة")
            wallet = conn.execute(
                "SELECT * FROM wallets WHERE family_id = ? AND id = ?", (family_id, wallet_id)
            ).fetchone()
            if not wallet:
                raise err(404, "not_found", "المحفظة غير موجودة")
            source = body.get("source", "manual")
            if source not in ("manual", "voice", "receipt", "sms"):
                raise err(400, "invalid_field", "مصدر المصروف غير صالح")
            exp_id = "exp-" + str(int(time.time() * 1000)) + "-" + str(random.randint(0, 99999))
            now = ref_ts()
            # المصروف يخصم من رصيد المحفظة (P2-22 قرار 2) — والرصيد قد يصبح سالباً
            # (تحذير فقط — بلا منع).
            new_balance = wallet["balance"] - amount
            conn.execute(
                "INSERT INTO expenses (id, family_id, user_id, wallet_id, category, amount, date, source, receipt_text, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (exp_id, family_id, sess["user_id"], wallet_id, category, amount, exp_date,
                 source, body.get("receiptText"), now),
            )
            conn.execute("UPDATE wallets SET balance = ? WHERE id = ?", (new_balance, wallet_id))
            conn.execute(
                "UPDATE family_settings SET last_wallet_id = ? WHERE family_id = ?", (wallet_id, family_id)
            )
            conn.commit()
            row = conn.execute("SELECT * FROM expenses WHERE id = ?", (exp_id,)).fetchone()
            warn = "رصيد المحفظة سالب" if new_balance < 0 else None
            self.send_json(201, {
                "expense": self.expense_out(row),
                "wallet": {"id": wallet_id, "name": wallet["name"], "balance": new_balance},
                "warning": warn,
            })
        finally:
            conn.close()

    def expenses_voice(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            body = self.read_body()
            text = body.get("text")
            if not text or not str(text).strip():
                raise err(400, "missing_field", "نص الصوت مطلوب")
            self.send_json(200, parse_voice(text))
        finally:
            conn.close()

    def expenses_receipt(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            body = self.read_body()
            text = body.get("text")
            if not text or not str(text).strip():
                raise err(400, "missing_field", "نص الإيصال مطلوب")
            self.send_json(200, parse_receipt(text))
        finally:
            conn.close()

    def expenses_sms(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            body = self.read_body()
            text = body.get("text")
            if not text or not str(text).strip():
                raise err(400, "missing_field", "نص الرسالة مطلوب")
            self.send_json(200, parse_sms(text))
        finally:
            conn.close()

    # ---------- المحافظ (خطوة 3) ----------
    def wallets_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                self.send_json(200, {"wallets": [], "total": 0})
                return
            rows = conn.execute(
                "SELECT * FROM wallets WHERE family_id = ? ORDER BY name", (family_id,)
            ).fetchall()
            wallets = [self.wallet_out(r) for r in rows]
            self.send_json(200, {"wallets": wallets, "total": sum(w["balance"] for w in wallets)})
        finally:
            conn.close()

    def wallets_create(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            name = (body.get("name") or "").strip()
            if not name:
                raise err(400, "missing_field", "اسم المحفظة مطلوب")
            balance = body.get("balance", 0)
            if not isinstance(balance, int) or isinstance(balance, bool):
                raise err(400, "invalid_field", "balance عدد صحيح")
            wid = "wallet-" + str(int(time.time() * 1000)) + "-" + str(random.randint(0, 99999))
            now = ref_ts()
            conn.execute(
                "INSERT INTO wallets (id, family_id, name, balance, created_at) VALUES (?, ?, ?, ?, ?)",
                (wid, family_id, name, balance, now),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM wallets WHERE id = ?", (wid,)).fetchone()
            self.send_json(201, {"wallet": self.wallet_out(row)})
        finally:
            conn.close()

    def wallets_patch(self, family_id, wallet_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM wallets WHERE family_id = ? AND id = ?", (family_id, wallet_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "المحفظة غير موجودة")
            body = self.read_body()
            if set(body) != {"name"}:
                raise err(400, "invalid_field", "إعادة التسمية فقط — الحقل الوحيد المسموح name")
            name = (body.get("name") or "").strip()
            if not name:
                raise err(400, "missing_field", "اسم المحفظة مطلوب")
            conn.execute("UPDATE wallets SET name = ? WHERE id = ?", (name, wallet_id))
            conn.commit()
            row = conn.execute("SELECT * FROM wallets WHERE id = ?", (wallet_id,)).fetchone()
            self.send_json(200, {"wallet": self.wallet_out(row)})
        finally:
            conn.close()

    def wallets_delete(self, family_id, wallet_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM wallets WHERE family_id = ? AND id = ?", (family_id, wallet_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "المحفظة غير موجودة")
            if row["balance"] != 0:
                raise err(409, "wallet_not_empty", "المحفظة فيها رصيد — انقل رصيدها أولاً")
            n_exp = conn.execute(
                "SELECT COUNT(*) FROM expenses WHERE wallet_id = ?", (wallet_id,)
            ).fetchone()[0]
            if n_exp:
                raise err(409, "wallet_not_empty", "المحفظة فيها مصاريف — لا يمكن حذفها")
            n_tr = conn.execute(
                "SELECT COUNT(*) FROM wallet_transfers WHERE from_wallet_id = ? OR to_wallet_id = ?",
                (wallet_id, wallet_id),
            ).fetchone()[0]
            if n_tr:
                raise err(409, "wallet_not_empty", "المحفظة فيها تحويلات — لا يمكن حذفها")
            settings = conn.execute(
                "SELECT last_wallet_id FROM family_settings WHERE family_id = ?", (family_id,)
            ).fetchone()
            conn.execute("DELETE FROM wallets WHERE id = ?", (wallet_id,))
            if settings and settings["last_wallet_id"] == wallet_id:
                other = conn.execute(
                    "SELECT id FROM wallets WHERE family_id = ? ORDER BY name LIMIT 1", (family_id,)
                ).fetchone()
                conn.execute(
                    "UPDATE family_settings SET last_wallet_id = ? WHERE family_id = ?",
                    (other["id"] if other else None, family_id),
                )
            conn.commit()
            self.send_json(200, {"deleted": True, "id": wallet_id})
        finally:
            conn.close()

    def wallets_transfer(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            from_id, to_id = body.get("fromId"), body.get("toId")
            amount = body.get("amount")
            if not from_id or not to_id:
                raise err(400, "missing_field", "fromId و toId مطلوبان")
            if from_id == to_id:
                raise err(400, "invalid_field", "التحويل بين محفظتين مختلفتين")
            if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
                raise err(400, "invalid_field", "المبلغ عدد صحيح موجب")
            tr_date = body.get("date") or ref_today().isoformat()
            try:
                datetime.strptime(tr_date, "%Y-%m-%d")
            except ValueError:
                raise err(400, "invalid_field", "date بصيغة YYYY-MM-DD")
            from_w = conn.execute(
                "SELECT * FROM wallets WHERE family_id = ? AND id = ?", (family_id, from_id)
            ).fetchone()
            to_w = conn.execute(
                "SELECT * FROM wallets WHERE family_id = ? AND id = ?", (family_id, to_id)
            ).fetchone()
            if not from_w or not to_w:
                raise err(404, "not_found", "المحفظة غير موجودة")
            tr_id = "tr-" + str(int(time.time() * 1000)) + "-" + str(random.randint(0, 99999))
            conn.execute("UPDATE wallets SET balance = balance - ? WHERE id = ?", (amount, from_id))
            conn.execute("UPDATE wallets SET balance = balance + ? WHERE id = ?", (amount, to_id))
            conn.execute(
                "INSERT INTO wallet_transfers (id, family_id, from_wallet_id, to_wallet_id, from_name, to_name, amount, date)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (tr_id, family_id, from_id, to_id, from_w["name"], to_w["name"], amount, tr_date),
            )
            conn.commit()
            from_w = conn.execute("SELECT * FROM wallets WHERE id = ?", (from_id,)).fetchone()
            to_w = conn.execute("SELECT * FROM wallets WHERE id = ?", (to_id,)).fetchone()
            self.send_json(201, {
                "transfer": {"id": tr_id, "fromId": from_id, "toId": to_id,
                             "fromName": from_w["name"], "toName": to_w["name"],
                             "amount": amount, "date": tr_date},
                "fromWallet": self.wallet_out(from_w),
                "toWallet": self.wallet_out(to_w),
            })
        finally:
            conn.close()

    def wallets_transfers(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                self.send_json(200, {"transfers": []})
                return
            rows = conn.execute(
                "SELECT * FROM wallet_transfers WHERE family_id = ? ORDER BY date DESC, id DESC",
                (family_id,),
            ).fetchall()
            self.send_json(200, {"transfers": [
                {"id": r["id"], "fromId": r["from_wallet_id"], "toId": r["to_wallet_id"],
                 "fromName": r["from_name"], "toName": r["to_name"],
                 "amount": r["amount"], "date": r["date"]} for r in rows
            ]})
        finally:
            conn.close()

    # ---------- اللوحة والتقارير والتصدير (خطوة 4) ----------
    def report_data(self, conn, family_id, month_yyyymm, perm, today):
        """بيانات التقرير الشهري — مطابقة لـ store.js report():
        الإجمالي = مجموع مبالغ كل الالتزامات (بلا فلترة بالشهر)؛ وأعلى 3؛
        والمقارنة من monthly_summaries؛ والمصاريف/المستحقات/دخل الجمعية
        لشهر التقرير. الأم: بلا التزامات خاصة. الأولاد: بلا تقرير (403)."""
        rows = self.visible_obligation_rows(conn, family_id, perm)
        items = sorted(
            [{"obligation": self.obligation_out(r, today.isoformat()), "amount": obligation_amount(r)} for r in rows],
            key=lambda x: -x["amount"],
        )
        total = sum(i["amount"] for i in items)
        try:
            y, m = [int(x) for x in month_yyyymm.split("-")]
        except ValueError:
            raise err(400, "invalid_field", "month بصيغة YYYY-MM")
        prev = add_months(date(y, m, 1), -1)
        prev_key = f"{prev.year}-{prev.month:02d}"
        last_row = conn.execute(
            "SELECT * FROM monthly_summaries WHERE family_id = ? AND month = ?",
            (family_id, prev_key),
        ).fetchone()
        last = None
        if last_row:
            last = {"month": prev_key, "monthLabel": month_label(prev_key), "total": last_row["total"]}
        month_exp = conn.execute(
            "SELECT * FROM expenses WHERE family_id = ? AND substr(date, 1, 7) = ?",
            (family_id, month_yyyymm),
        ).fetchall()
        exp_total = sum(e["amount"] for e in month_exp)
        return {
            "month": month_yyyymm,
            "monthLabel": month_label(month_yyyymm),
            "total": total,
            "top3": items[:3],
            "lastMonth": last,
            "diff": (total - last["total"]) if last else None,
            "expensesTotal": exp_total,
            "expensesCount": len(month_exp),
            "receivablesOpen": self.outstanding_receivables(conn, family_id),
            "receivablesCount": conn.execute(
                "SELECT COUNT(*) AS c FROM receivables WHERE family_id = ? AND status = 'open'",
                (family_id,),
            ).fetchone()["c"],
            "gamayaIncome": self.gamaya_income_in_month(conn, family_id, y, m),
            "gamayaIncomeCount": len([
                1 for r in conn.execute(
                    "SELECT p.date FROM gameya_payouts p JOIN gameya_rounds r ON r.id = p.round_id"
                    " WHERE r.family_id = ?", (family_id,),
                ).fetchall()
                if r["date"][:7] == month_yyyymm
            ]),
        }

    def dashboard(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            today = self.as_of()
            settings = self.settings_row(conn, family_id)
            month_key = f"{today.year}-{today.month:02d}"
            if perm == "envelope":
                # الأولاد: الظرف فقط — بلا أرقام العائلة (مطابقة لـ roleView في v1).
                env = self.envelope_remaining(conn, family_id, sess["user_id"], today)
                self.send_json(200, {
                    "month": month_key, "monthLabel": month_label(month_key),
                    "envelope": {"weekly": settings["kids_envelope_weekly"], "remaining": env},
                    "upcoming": [],
                })
                return
            rows = self.visible_obligation_rows(conn, family_id, perm)
            today_iso = today.isoformat()
            upcoming = []
            for ob_id in DASHBOARD_UPCOMING:
                r = next((x for x in rows if x["id"] == ob_id), None)
                if r:
                    upcoming.append(self.obligation_out(r, today_iso))
            wallets = [self.wallet_out(r) for r in conn.execute(
                "SELECT * FROM wallets WHERE family_id = ? ORDER BY name", (family_id,)).fetchall()]
            gold_total = self.gold_total(conn, family_id)
            goals = [self.goal_out(conn, g) for g in conn.execute(
                "SELECT * FROM goals WHERE family_id = ? ORDER BY created_at", (family_id,)).fetchall()]
            debts = self.debt_plan_ordered(conn, family_id, today, perm)
            subs = [r for r in rows if r["type"] == "subscription" and r["status"] != "cancelled"]
            subs_total = sum(
                round((r["amount"] or 0) / 12) if r["frequency"] == "yearly" else (r["amount"] or 0)
                for r in subs
            )
            z = self.zakat_calc(conn, family_id, today, perm)
            self.send_json(200, {
                "month": month_key, "monthLabel": month_label(month_key),
                "salary": settings["salary"], "reserved": settings["reserved"],
                "remaining": self.remaining_full(conn, family_id, today),
                "weeklyAvailable": self.weekly_available(conn, family_id, today),
                "upcoming": upcoming,
                "wallets": wallets,
                "walletsTotal": sum(w["balance"] for w in wallets),
                "goldTotal": gold_total,
                "goals": goals,
                "debtsTotalRemaining": sum(d["remaining"] for d in debts),
                "subscriptionsMonthlyTotal": subs_total,
                "zakat": {"due": z["due"], "zakat": z["zakat"],
                          "text": "لا زكاة مستحقة" if not z["due"] else f"الزكاة المستحقة: {z['zakat']} جنيه"},
                "receivablesOpen": self.outstanding_receivables(conn, family_id),
                "receivablesCount": conn.execute(
                    "SELECT COUNT(*) AS c FROM receivables WHERE family_id = ? AND status = 'open'",
                    (family_id,)).fetchone()["c"],
                "gamayaIncome": self.gamaya_income_in_month(conn, family_id, today.year, today.month),
            })
        finally:
            conn.close()

    def report_monthly(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                raise err(403, "forbidden", "التقرير الشهري ليس من عرض الأولاد — الظرف فقط")
            today = self.as_of()
            q = parse_qs(urlparse(self.path).query)
            month = (q.get("month") or [f"{today.year}-{today.month:02d}"])[0]
            self.send_json(200, self.report_data(conn, family_id, month, perm, today))
        finally:
            conn.close()

    def report_export_xlsx(self, family_id):
        """تصدير Excel — 4 أوراق كما في P2-4 (buildReportExport في app.js):
        التقرير / أكبر 3 بنود / الالتزامات / المصاريف. الأرقام بلا فواصل
        آلاف حتى تفضل أرقاماً في Excel."""
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                raise err(403, "forbidden", "التصدير ليس من عرض الأولاد — الظرف فقط")
            today = self.as_of()
            q = parse_qs(urlparse(self.path).query)
            month = (q.get("month") or [f"{today.year}-{today.month:02d}"])[0]
            r = self.report_data(conn, family_id, month, perm, today)
            last_label = r["lastMonth"]["monthLabel"] if r["lastMonth"] else "—"
            last_total = r["lastMonth"]["total"] if r["lastMonth"] else ""
            diff = r["diff"] if r["diff"] is not None else ""
            summary = [
                ["التقرير الشهري", r["monthLabel"]],
                ["إجمالي التزامات الشهر (جنيه)", r["total"]],
                [f"الشهر الماضي ({last_label}) (جنيه)", last_total],
                ["الفرق (جنيه)", diff],
                ["مصاريف مسجلة هذا الشهر (جنيه)", r["expensesTotal"]],
                ["عدد المصاريف المسجلة", r["expensesCount"]],
            ]
            top3 = [["الترتيب", "البند", "النوع", "المبلغ (جنيه)"],
                    *[[i + 1, it["obligation"]["title"], KIND_LABELS[it["obligation"]["type"]], it["amount"]]
                      for i, it in enumerate(r["top3"])]]
            rows = self.visible_obligation_rows(conn, family_id, perm)
            obligations = [["البند", "النوع", "المبلغ (جنيه)", "الاستحقاق", "الحالة"],
                           *[[o["title"], KIND_LABELS[o["type"]], obligation_amount(o),
                              o["due_date"] or "", "مدفوع" if o["status"] == "paid" else "متبقي"]
                             for o in rows]]
            month_exp = conn.execute(
                "SELECT * FROM expenses WHERE family_id = ? AND substr(date, 1, 7) = ? ORDER BY date",
                (family_id, month),
            ).fetchall()
            if month_exp:
                expenses = [["التاريخ", "التصنيف", "المبلغ (جنيه)"],
                            *[[e["date"], e["category"], e["amount"]] for e in month_exp],
                            ["الإجمالي", "", r["expensesTotal"]]]
            else:
                expenses = [["التاريخ", "التصنيف", "المبلغ (جنيه)"],
                            ["لا توجد مصاريف مسجلة هذا الشهر", "", ""]]
            data = build_xlsx([
                ("التقرير", summary), ("أكبر 3 بنود", top3),
                ("الالتزامات", obligations), ("المصاريف", expenses),
            ])
            self.send_bytes(200, data,
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                            f"report-{month}.xlsx")
        finally:
            conn.close()

    def report_export_pdf(self, family_id):
        """تصدير PDF — طباعة المتصفح كما في P2-8: صفحة HTML جاهزة للطباعة
        (بأرقام غربية — بلا أرقام مشرقية)؛ ومن نافذة الطباعة يُختار
        «حفظ كـ PDF». بلا PDF ثنائي — لا خط عربي مضمَّن في بيئة التطوير."""
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                raise err(403, "forbidden", "التصدير ليس من عرض الأولاد — الظرف فقط")
            today = self.as_of()
            q = parse_qs(urlparse(self.path).query)
            month = (q.get("month") or [f"{today.year}-{today.month:02d}"])[0]
            r = self.report_data(conn, family_id, month, perm, today)
            top_rows = "".join(
                f"<tr><td>{i + 1}</td><td>{it['obligation']['title']}</td>"
                f"<td>{KIND_LABELS[it['obligation']['type']]}</td><td>{it['amount']:,}</td></tr>"
                for i, it in enumerate(r["top3"])
            )
            last_line = (f"الشهر الماضي ({r['lastMonth']['monthLabel']}): {r['lastMonth']['total']:,} جنيه"
                         if r["lastMonth"] else "لا مقارنة بالشهر الماضي")
            diff_line = f"الفرق: {r['diff']:+,} جنيه" if r["diff"] is not None else ""
            html = (
                "<!DOCTYPE html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\">"
                "<title>تقرير مصاريف العيلة والفواتير</title>"
                "<style>body{font-family:sans-serif;color:#3A4552}h1{color:#5B8DC9}"
                "table{border-collapse:collapse;width:100%}td,th{border:1px solid #D9E6F2;padding:6px;text-align:right}"
                "@media print{.no-print{display:none}}</style></head><body>"
                "<h1>تقرير مصاريف العيلة والفواتير</h1>"
                f"<p>{r['monthLabel']} — طُبع في {today.isoformat()} {today.year}</p>"
                f"<p>التزامات هذا الشهر: {r['total']:,} جنيه</p>"
                f"<p>{last_line} — {diff_line}</p>"
                f"<p>مصاريف مسجلة هذا الشهر: {r['expensesTotal']:,} جنيه ({r['expensesCount']} مصروف)</p>"
                "<h2>أكبر 3 بنود</h2>"
                "<table><tr><th>الترتيب</th><th>البند</th><th>النوع</th><th>المبلغ (جنيه)</th></tr>"
                f"{top_rows}</table>"
                "<p class=\"no-print\">تصدير PDF عبر طباعة المتصفح — من نافذة الطباعة اختر «حفظ كـ PDF».</p>"
                "</body></html>"
            )
            self.send_bytes(200, html.encode("utf-8"), "text/html; charset=utf-8")
        finally:
            conn.close()

    # ---------- التحليلات والتوقعات (P3-6) — محسوبة عند الطلب، بلا مخطط جديد ----------
    def analytics_gate(self, family_id):
        """البوابة المشتركة لتحليلات P3-6: جلسة + وجود العائلة + نطاقها +
        صلاحية — الأولاد 403 (ليست من عرض الظرف — كالتقرير الشهري)."""
        _token, sess = self.session()
        conn = self.connect()
        self.family_or_404(conn, family_id)
        self.require_family(family_id, sess)
        perm = self.perm_of(conn, sess)
        if perm == "envelope":
            conn.close()
            raise err(403, "forbidden", "التحليلات ليست من عرض الأولاد — الظرف فقط")
        return conn, sess, perm

    def analytics_month(self, conn, family_id, perm, month_yyyymm):
        """إجماليات شهر واحد: التزامات مستحقة فيه (due_date الحالي — انظر
        قرار P3-6 (2) في الرأس) + مصاريف مسجلة فيه. الأم بلا خاص."""
        rows = self.visible_obligation_rows(conn, family_id, perm)
        by_type = {k: 0 for k in OBLIGATION_KINDS}
        ob_total = 0
        for r in rows:
            due = r["due_date"] or ""
            if due[:7] == month_yyyymm:
                amt = obligation_amount(r)
                by_type[r["type"]] += amt
                ob_total += amt
        by_cat = {c: 0 for c in CATEGORIES}
        exp_total = 0
        for e in conn.execute(
            "SELECT category, amount FROM expenses WHERE family_id = ? AND substr(date, 1, 7) = ?",
            (family_id, month_yyyymm),
        ).fetchall():
            by_cat[e["category"]] = by_cat.get(e["category"], 0) + (e["amount"] or 0)
            exp_total += e["amount"] or 0
        has_data = ob_total > 0 or exp_total > 0
        return {
            "month": month_yyyymm,
            "monthLabel": month_label(month_yyyymm),
            "total": ob_total + exp_total,
            "obligationsTotal": ob_total,
            "expensesTotal": exp_total,
            "byCategory": by_cat,
            "byType": by_type,
            "hasData": has_data,
            "note": None if has_data else "لا بيانات مسجلة لهذا الشهر",
        }

    @staticmethod
    def analytics_window(today):
        """آخر 6 أشهر منتهية بشهر «اليوم» (asOf) — الأقدم أولاً."""
        first = date(today.year, today.month, 1)
        return [add_months(first, i - 5) for i in range(6)]

    def analytics_trends(self, family_id):
        conn, _sess, perm = self.analytics_gate(family_id)
        try:
            today = self.as_of()
            months = [
                self.analytics_month(conn, family_id, perm, f"{m.year}-{m.month:02d}")
                for m in self.analytics_window(today)
            ]
            self.send_json(200, {
                "familyId": family_id,
                "asOf": today.isoformat(),
                "months": months,
            })
        finally:
            conn.close()

    def analytics_forecast(self, family_id):
        """تنبؤ نهاية الشهر: وتيرة = المصروف حتى اليوم ÷ أيام منقضية × أيام
        الشهر + الالتزامات المعروفة المتبقية هذا الشهر. تقدير إحصائي —
        لا ضمان (انظر قرار P3-6 (5) في الرأس)."""
        conn, _sess, perm = self.analytics_gate(family_id)
        try:
            today = self.as_of()
            month_key = f"{today.year}-{today.month:02d}"
            days_in_month = calendar.monthrange(today.year, today.month)[1]
            days_elapsed = today.day
            rows = self.visible_obligation_rows(conn, family_id, perm)
            spent = 0
            upcoming = 0
            for r in rows:
                due = r["due_date"] or ""
                if due[:7] != month_key:
                    continue
                amt = obligation_amount(r)
                if due <= today.isoformat():
                    spent += amt
                else:
                    upcoming += amt
            spent += conn.execute(
                "SELECT COALESCE(SUM(amount), 0) AS s FROM expenses"
                " WHERE family_id = ? AND substr(date, 1, 7) = ?",
                (family_id, month_key),
            ).fetchone()["s"] or 0
            pace = spent / days_elapsed if days_elapsed else 0
            projected = round(pace * days_in_month)
            has_basis = spent > 0 or upcoming > 0
            self.send_json(200, {
                "familyId": family_id,
                "month": month_key,
                "monthLabel": month_label(month_key),
                "asOf": today.isoformat(),
                "daysElapsed": days_elapsed,
                "daysInMonth": days_in_month,
                "spentSoFar": spent,
                "dailyPace": round(pace, 2),
                "projectedFromPace": projected if has_basis else None,
                "upcomingObligations": upcoming,
                "forecastTotal": (projected + upcoming) if has_basis else None,
                "estimate": True,
                "disclaimer": "تقدير إحصائي — لا ضمان؛ مبني على وتيرة المصروف حتى اليوم + الالتزامات المعروفة المتبقية هذا الشهر",
                "note": (None if has_basis else "لا بيانات كافية للتنبؤ هذا الشهر"),
            })
        finally:
            conn.close()

    def analytics_insights(self, family_id):
        """رؤى محسوبة من بيانات حقيقية في نافذة 6 أشهر: أكبر نوع التزام؛
        وأكبر تصنيف مصروف (فقط إن وُجدت مصاريف)؛ وتحذيرات ميزانية الشهر
        الحالي (فقط عند الاقتراب/التجاوز). بلا بيانات: قائمة فارغة."""
        conn, _sess, perm = self.analytics_gate(family_id)
        try:
            today = self.as_of()
            months = [f"{m.year}-{m.month:02d}" for m in self.analytics_window(today)]
            agg = [self.analytics_month(conn, family_id, perm, mk) for mk in months]
            window_total = sum(mo["total"] for mo in agg)
            insights = []
            by_type = {k: 0 for k in OBLIGATION_KINDS}
            by_cat = {c: 0 for c in CATEGORIES}
            exp_total = 0
            for mo in agg:
                for k, v in mo["byType"].items():
                    by_type[k] += v
                for c, v in mo["byCategory"].items():
                    by_cat[c] += v
                    exp_total += v
            if window_total > 0:
                top_type = max(by_type.items(), key=lambda kv: kv[1])
                if top_type[1] > 0:
                    share = round(top_type[1] / window_total * 100)
                    insights.append({
                        "kind": "top_obligation_type",
                        "type": top_type[0],
                        "label": KIND_LABELS[top_type[0]],
                        "amount": top_type[1],
                        "sharePct": share,
                        "text": f"«{KIND_LABELS[top_type[0]]}» أكبر بند — {top_type[1]:,} جنيه ({share}% من إجمالي {window_total:,} جنيه في آخر 6 أشهر)",
                    })
            if exp_total > 0:
                top_cat = max(by_cat.items(), key=lambda kv: kv[1])
                share = round(top_cat[1] / exp_total * 100)
                insights.append({
                    "kind": "top_expense_category",
                    "category": top_cat[0],
                    "amount": top_cat[1],
                    "sharePct": share,
                    "text": f"«{top_cat[0]}» أكبر تصنيف مصروف — {top_cat[1]:,} جنيه ({share}% من مصاريف {exp_total:,} جنيه في آخر 6 أشهر)",
                })
            for c in CATEGORIES:
                st = self.budget_status(conn, family_id, c, today)
                if st["state"] == "over":
                    insights.append({
                        "kind": "budget_warning",
                        "category": c,
                        "limit": st["limit"],
                        "spent": st["spent"],
                        "pct": st["pct"],
                        "text": f"تجاوزت حد «{c}» — صرفت {st['spent']:,} من حد {st['limit']:,} جنيه ({st['pct']}%)",
                    })
                elif st["state"] == "near":
                    insights.append({
                        "kind": "budget_warning",
                        "category": c,
                        "limit": st["limit"],
                        "spent": st["spent"],
                        "pct": st["pct"],
                        "text": f"اقتربت من حد «{c}» — صرفت {st['spent']:,} من حد {st['limit']:,} جنيه ({st['pct']}%)",
                    })
            self.send_json(200, {
                "familyId": family_id,
                "asOf": today.isoformat(),
                "window": {"from": months[0], "to": months[-1], "months": 6},
                "windowTotal": window_total,
                "insights": insights,
                "note": None if insights else "لا بيانات كافية لرؤى محسوبة",
            })
        finally:
            conn.close()

    def analytics_compare(self, family_id):
        """مقارنة شهر بشهر — الحالي مقابل السابق بنفس طريقة الحساب
        (استحقاق + مصاريف — انظر قرار P3-6 (4) في الرأس)؛ والشهر السابق
        بلا بيانات يعطي delta بلا نسبة (deltaPct=null) مع ملاحظة."""
        conn, _sess, perm = self.analytics_gate(family_id)
        try:
            today = self.as_of()
            q = parse_qs(urlparse(self.path).query)
            month = (q.get("month") or [f"{today.year}-{today.month:02d}"])[0]
            try:
                y, m = [int(x) for x in month.split("-")]
                if not 1 <= m <= 12:
                    raise ValueError
            except ValueError:
                raise err(400, "invalid_field", "month بصيغة YYYY-MM")
            prev = add_months(date(y, m, 1), -1)
            prev_key = f"{prev.year}-{prev.month:02d}"
            cur = self.analytics_month(conn, family_id, perm, month)
            prv = self.analytics_month(conn, family_id, perm, prev_key)
            delta = cur["total"] - prv["total"]
            delta_pct = round(delta / prv["total"] * 100) if prv["total"] > 0 else None
            note = None
            if not prv["hasData"]:
                note = f"{prv['monthLabel']} بلا بيانات مسجلة — لا نسبة مقارنة"
            self.send_json(200, {
                "familyId": family_id,
                "current": cur,
                "previous": prv,
                "delta": delta,
                "deltaPct": delta_pct,
                "note": note,
            })
        finally:
            conn.close()

    # ---------- الميزانيات والأهداف (خطوة 4) ----------
    def budget_status(self, conn, family_id, category, today):
        s = self.settings_row(conn, family_id)
        row = conn.execute(
            "SELECT monthly_limit FROM budgets WHERE family_id = ? AND category = ?",
            (family_id, category),
        ).fetchone()
        limit = row["monthly_limit"] if row else 0
        spent = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS s FROM expenses"
            " WHERE family_id = ? AND category = ? AND substr(date, 1, 7) = ?",
            (family_id, category, f"{today.year}-{today.month:02d}"),
        ).fetchone()["s"]
        if not limit:
            return {"category": category, "limit": 0, "spent": spent or 0, "pct": 0, "state": "none"}
        pct = round((spent or 0) / limit * 100)
        warn = s["budget_warn_pct"] or 80
        state = "over" if pct >= 100 else ("near" if pct >= warn else "ok")
        return {"category": category, "limit": limit, "spent": spent or 0, "pct": pct, "state": state}

    def budgets_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                self.send_json(200, {"budgets": []})
                return
            today = self.as_of()
            self.send_json(200, {"budgets": [self.budget_status(conn, family_id, c, today) for c in CATEGORIES]})
        finally:
            conn.close()

    def budgets_set(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            category = body.get("category")
            if category not in CATEGORIES:
                raise err(400, "invalid_field", "التصنيف غير صالح")
            limit = body.get("limit")
            if not isinstance(limit, int) or isinstance(limit, bool) or limit < 0:
                raise err(400, "invalid_field", "الحد عدد صحيح ≥ 0 (و0 = بلا حد)")
            now = ref_ts()
            # بلا قيد فريد على (family_id, category) في المخطط — فحص ثم إدراج/تحديث.
            existing = conn.execute(
                "SELECT id FROM budgets WHERE family_id = ? AND category = ?",
                (family_id, category),
            ).fetchone()
            if existing:
                conn.execute(
                    "UPDATE budgets SET monthly_limit = ? WHERE id = ?", (limit, existing["id"])
                )
            else:
                conn.execute(
                    "INSERT INTO budgets (id, family_id, category, monthly_limit, created_at)"
                    " VALUES (?, ?, ?, ?, ?)",
                    (new_id("budget-"), family_id, category, limit, now),
                )
            conn.commit()
            today = self.as_of()
            self.send_json(200, {"budget": self.budget_status(conn, family_id, category, today)})
        finally:
            conn.close()

    def goal_out(self, conn, row):
        alloc = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS s FROM freed_money"
            " WHERE family_id = ? AND status = 'goal' AND goal_id = ?",
            (row["family_id"], row["id"]),
        ).fetchone()["s"]
        target = row["target"] or 0
        pct = round((row["current"] or 0) / target * 100) if target else 0
        return {
            "id": row["id"], "name": row["name"], "target": target,
            "saved": row["current"] or 0, "targetDate": row["target_date"],
            "note": row["note"] or "", "status": row["status"],
            "progressPct": pct, "complete": (row["current"] or 0) >= target if target else False,
            "monthlyAllocation": alloc or 0,
        }

    def goals_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                self.send_json(200, {"goals": []})
                return
            rows = conn.execute(
                "SELECT * FROM goals WHERE family_id = ? ORDER BY created_at", (family_id,)
            ).fetchall()
            self.send_json(200, {"goals": [self.goal_out(conn, g) for g in rows]})
        finally:
            conn.close()

    def goals_create(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            name = (body.get("name") or "").strip()
            if not name:
                raise err(400, "missing_field", "اسم الهدف مطلوب")
            target = body.get("target")
            if not isinstance(target, int) or isinstance(target, bool) or target < 0:
                raise err(400, "invalid_field", "الهدف عدد صحيح ≥ 0")
            saved = body.get("saved", 0)
            if not isinstance(saved, int) or isinstance(saved, bool) or saved < 0:
                raise err(400, "invalid_field", "المدخر عدد صحيح ≥ 0")
            gid = new_id("goal-")
            now = ref_ts()
            conn.execute(
                "INSERT INTO goals (id, family_id, user_id, name, target, current, target_date, status, note, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)",
                (gid, family_id, sess["user_id"], name, target, saved,
                 (body.get("targetDate") or "").strip() or None, (body.get("note") or "").strip(), now),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM goals WHERE id = ?", (gid,)).fetchone()
            self.send_json(201, {"goal": self.goal_out(conn, row)})
        finally:
            conn.close()

    def goals_patch(self, family_id, goal_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM goals WHERE family_id = ? AND id = ?", (family_id, goal_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "الهدف غير موجود")
            body = self.read_body()
            if not body:
                raise err(400, "missing_field", "لا توجد حقول للتعديل")
            sets, vals = [], []
            if body.get("name") is not None:
                name = str(body["name"]).strip()
                if not name:
                    raise err(400, "invalid_field", "اسم الهدف لا يكون فارغاً")
                sets.append("name = ?"); vals.append(name)
            for field, col in (("target", "target"), ("saved", "current")):
                if body.get(field) is not None:
                    v = body[field]
                    if not isinstance(v, int) or isinstance(v, bool) or v < 0:
                        raise err(400, "invalid_field", f"{field} عدد صحيح ≥ 0")
                    sets.append(f"{col} = ?"); vals.append(v)
            if body.get("targetDate") is not None:
                sets.append("target_date = ?"); vals.append(str(body["targetDate"]).strip() or None)
            if body.get("note") is not None:
                sets.append("note = ?"); vals.append(str(body["note"]).strip())
            if body.get("status") is not None:
                if body["status"] not in ("active", "done"):
                    raise err(400, "invalid_field", "الحالة active أو done")
                sets.append("status = ?"); vals.append(body["status"])
            if not sets:
                raise err(400, "invalid_field", "لا حقول صالحة للتعديل")
            vals.extend([family_id, goal_id])
            conn.execute(f"UPDATE goals SET {', '.join(sets)} WHERE family_id = ? AND id = ?", vals)
            conn.commit()
            row = conn.execute("SELECT * FROM goals WHERE id = ?", (goal_id,)).fetchone()
            self.send_json(200, {"goal": self.goal_out(conn, row)})
        finally:
            conn.close()

    def goals_contribute(self, family_id, goal_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM goals WHERE family_id = ? AND id = ?", (family_id, goal_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "الهدف غير موجود")
            body = self.read_body()
            amount = body.get("amount")
            if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
                raise err(400, "invalid_field", "المبلغ عدد صحيح موجب")
            # تخصيص فقط — لا تخصم من المتاح ولا تحوّل فلوس فعلياً (P2-10).
            conn.execute(
                "UPDATE goals SET current = current + ? WHERE id = ?", (amount, goal_id)
            )
            conn.commit()
            row = conn.execute("SELECT * FROM goals WHERE id = ?", (goal_id,)).fetchone()
            self.send_json(200, {"goal": self.goal_out(conn, row)})
        finally:
            conn.close()

    # ---------- الذهب (خطوة 4) ----------
    def gold_prices_map(self, conn, family_id):
        return {r["karat"]: r["price_per_gram"] for r in conn.execute(
            "SELECT karat, price_per_gram FROM gold_prices WHERE family_id = ?", (family_id,)).fetchall()}

    def gold_total(self, conn, family_id):
        prices = self.gold_prices_map(conn, family_id)
        return sum((h["grams"] or 0) * prices.get(h["karat"], 0) for h in conn.execute(
            "SELECT * FROM gold_holdings WHERE family_id = ?", (family_id,)).fetchall())

    def gold_get(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                raise err(403, "forbidden", "الذهب ليس من عرض الأولاد — الظرف فقط")
            prices = self.gold_prices_map(conn, family_id)
            items = []
            for h in conn.execute(
                "SELECT * FROM gold_holdings WHERE family_id = ? ORDER BY created_at", (family_id,)).fetchall():
                price = prices.get(h["karat"], 0)
                items.append({
                    "id": h["id"], "name": h["name"], "karat": h["karat"],
                    "grams": h["grams"], "pricePerGram": price,
                    "value": (h["grams"] or 0) * price,
                    "excludedFromZakat": bool(h["excluded_from_zakat"]),
                    "note": "",
                })
            txs = conn.execute(
                "SELECT * FROM gold_transactions WHERE family_id = ? ORDER BY date DESC, rowid DESC",
                # gold_transactions بلا عمود created_at في المخطط المعتمد — الترتيب
                # بالتاريخ ثم بترتيب الإدراج (rowid).
                (family_id,)).fetchall()
            self.send_json(200, {
                "prices": {str(k): v for k, v in prices.items()},
                "items": items,
                "transactions": [{
                    "id": t["id"], "type": t["type"], "name": t["name"], "karat": t["karat"],
                    "grams": t["grams"], "price": t["price_per_gram"], "date": t["date"],
                    "holdingId": t["holding_id"], "note": t["note"] or "",
                } for t in txs],
                "total": sum(i["value"] for i in items),
            })
        finally:
            conn.close()

    def gold_add_item(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            name = (body.get("name") or "").strip()
            if not name:
                raise err(400, "missing_field", "اسم القطعة مطلوب")
            karat = body.get("karat")
            if karat not in (18, 21, 24):
                raise err(400, "invalid_field", "العيار 18 أو 21 أو 24")
            grams = body.get("grams")
            if not isinstance(grams, (int, float)) or isinstance(grams, bool) or grams <= 0:
                raise err(400, "invalid_field", "الجرامات عدد موجب")
            gid = new_id("gold-")
            now = ref_ts()
            prices = self.gold_prices_map(conn, family_id)
            conn.execute(
                "INSERT INTO gold_holdings (id, family_id, name, karat, grams, price_per_gram, excluded_from_zakat, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, 0, ?)",
                (gid, family_id, name, karat, grams, prices.get(karat, 0), now),
            )
            conn.commit()
            self.send_json(201, {"item": {
                "id": gid, "name": name, "karat": karat, "grams": grams,
                "pricePerGram": prices.get(karat, 0), "value": grams * prices.get(karat, 0),
                # بلا عمود note في gold_holdings بالمخطط المعتمد — لا يُحفظ.
                "excludedFromZakat": False, "note": "",
            }})
        finally:
            conn.close()

    def gold_add_transaction(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            tx_type = body.get("type")
            if tx_type not in ("buy", "sell"):
                raise err(400, "invalid_field", "النوع buy أو sell")
            grams = body.get("grams")
            if not isinstance(grams, (int, float)) or isinstance(grams, bool) or grams <= 0:
                raise err(400, "invalid_field", "الجرامات عدد موجب")
            tx_date = body.get("date") or ref_today().isoformat()
            try:
                datetime.strptime(tx_date, "%Y-%m-%d")
            except ValueError:
                raise err(400, "invalid_field", "date بصيغة YYYY-MM-DD")
            prices = self.gold_prices_map(conn, family_id)
            price = body.get("price")
            if price is None:
                price = None  # يُضبط من سعر العيار الحالي أدناه
            elif not isinstance(price, int) or isinstance(price, bool) or price < 0:
                raise err(400, "invalid_field", "السعر عدد صحيح ≥ 0")
            now = ref_ts()
            if tx_type == "buy":
                name = (body.get("name") or "").strip()
                if not name:
                    raise err(400, "missing_field", "اسم القطعة مطلوب للشراء")
                karat = body.get("karat")
                if karat not in (18, 21, 24):
                    raise err(400, "invalid_field", "العيار 18 أو 21 أو 24")
                if price is None:
                    price = prices.get(karat, 0)
                tx_id = new_id("gold-tx-")
                conn.execute(
                    "INSERT INTO gold_transactions (id, family_id, holding_id, type, name, karat, grams, price_per_gram, date, note)"
                    " VALUES (?, ?, NULL, 'buy', ?, ?, ?, ?, ?, ?)",
                    (tx_id, family_id, name, karat, grams, price, tx_date, (body.get("note") or "").strip() or None),
                )
                # الشراء يكبّر قطعة بنفس الاسم والعيار، أو ينشئها (مطابقة لـ store.js buyGold).
                existing = conn.execute(
                    "SELECT * FROM gold_holdings WHERE family_id = ? AND name = ? AND karat = ?",
                    (family_id, name, karat),
                ).fetchone()
                if existing:
                    conn.execute(
                        "UPDATE gold_holdings SET grams = grams + ? WHERE id = ?", (grams, existing["id"])
                    )
                    holding_id = existing["id"]
                else:
                    holding_id = new_id("gold-")
                    conn.execute(
                        "INSERT INTO gold_holdings (id, family_id, name, karat, grams, price_per_gram, excluded_from_zakat, created_at)"
                        " VALUES (?, ?, ?, ?, ?, ?, 0, ?)",
                        (holding_id, family_id, name, karat, grams, price, now),
                    )
                conn.execute("UPDATE gold_transactions SET holding_id = ? WHERE id = ?", (holding_id, tx_id))
                conn.commit()
                self.send_json(201, {"transaction": {
                    "id": tx_id, "type": "buy", "name": name, "karat": karat,
                    "grams": grams, "price": price, "date": tx_date, "holdingId": holding_id,
                }})
                return
            # sell
            item_id = body.get("itemId")
            item = conn.execute(
                "SELECT * FROM gold_holdings WHERE family_id = ? AND id = ?", (family_id, item_id)
            ).fetchone() if item_id else None
            if not item:
                raise err(404, "not_found", "القطعة غير موجودة")
            if grams > (item["grams"] or 0):
                raise err(400, "insufficient_gold", "الجرامات المباعة أكبر من المملوك")
            if price is None:
                price = prices.get(item["karat"], 0)
            tx_id = new_id("gold-tx-")
            conn.execute(
                "INSERT INTO gold_transactions (id, family_id, holding_id, type, name, karat, grams, price_per_gram, date, note)"
                " VALUES (?, ?, ?, 'sell', ?, ?, ?, ?, ?, ?)",
                (tx_id, family_id, item["id"], item["name"], item["karat"], grams, price, tx_date,
                 (body.get("note") or "").strip() or None),
            )
            new_grams = (item["grams"] or 0) - grams
            if new_grams <= 0:
                conn.execute("DELETE FROM gold_holdings WHERE id = ?", (item["id"],))
            else:
                conn.execute("UPDATE gold_holdings SET grams = ? WHERE id = ?", (new_grams, item["id"]))
            conn.commit()
            self.send_json(201, {"transaction": {
                "id": tx_id, "type": "sell", "name": item["name"], "karat": item["karat"],
                "grams": grams, "price": price, "date": tx_date, "holdingId": item["id"],
            }})
        finally:
            conn.close()

    def gold_set_price(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            karat = body.get("karat")
            if not isinstance(karat, int) or isinstance(karat, bool):
                raise err(400, "invalid_field", "العيار عدد صحيح")
            price = body.get("price")
            if not isinstance(price, int) or isinstance(price, bool) or price < 0:
                raise err(400, "invalid_field", "السعر عدد صحيح ≥ 0")
            now = ref_ts()
            conn.execute(
                "INSERT INTO gold_prices (family_id, karat, price_per_gram, updated_at)"
                " VALUES (?, ?, ?, ?) ON CONFLICT(family_id, karat) DO UPDATE SET price_per_gram = excluded.price_per_gram, updated_at = excluded.updated_at",
                (family_id, karat, price, now),
            )
            conn.commit()
            self.send_json(200, {"prices": {str(k): v for k, v in self.gold_prices_map(conn, family_id).items()}})
        finally:
            conn.close()

    # ---------- المستحقات والجمعية والموسمية (خطوة 4) ----------
    def receivable_out(self, conn, row, today):
        got = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS s FROM receivable_receipts WHERE receivable_id = ?",
            (row["id"],),
        ).fetchone()["s"]
        receipts = conn.execute(
            "SELECT * FROM receivable_receipts WHERE receivable_id = ? ORDER BY created_at, id",
            (row["id"],),
        ).fetchall()
        remaining = max(0, (row["amount"] or 0) - (got or 0))
        overdue = row["status"] == "open" and bool(row["due_date"]) and row["due_date"] < today.isoformat()
        od = 0
        if overdue:
            od = (today - datetime.strptime(row["due_date"], "%Y-%m-%d").date()).days
        return {
            "id": row["id"], "debtor": row["debtor_name"], "amount": row["amount"],
            "received": got or 0, "remaining": remaining, "due": row["due_date"],
            "date": (row["created_at"] or "")[:10], "status": row["status"],
            "receipts": [{"amount": x["amount"], "date": x["date"]} for x in receipts],
            "overdue": overdue, "overdueDays": od,
        }

    def receivables_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            today = self.as_of()
            if perm == "envelope":
                self.send_json(200, {"open": [], "received": [], "writtenOff": [], "outstanding": 0, "openCount": 0})
                return
            groups = {"open": [], "received": [], "writtenOff": []}
            for r in conn.execute(
                "SELECT * FROM receivables WHERE family_id = ? ORDER BY due_date", (family_id,)).fetchall():
                key = {"open": "open", "received": "received", "written-off": "writtenOff"}.get(r["status"], "open")
                groups[key].append(self.receivable_out(conn, r, today))
            self.send_json(200, {
                "open": groups["open"], "received": groups["received"], "writtenOff": groups["writtenOff"],
                "outstanding": self.outstanding_receivables(conn, family_id),
                "openCount": len(groups["open"]),
            })
        finally:
            conn.close()

    def receivables_create(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            debtor = (body.get("debtor") or "").strip()
            if not debtor:
                raise err(400, "missing_field", "اسم المدين مطلوب")
            amount = body.get("amount")
            if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
                raise err(400, "invalid_field", "المبلغ عدد صحيح موجب")
            due = body.get("due")
            if not due:
                raise err(400, "missing_field", "تاريخ الاستحقاق مطلوب")
            try:
                datetime.strptime(due, "%Y-%m-%d")
            except ValueError:
                raise err(400, "invalid_field", "due بصيغة YYYY-MM-DD")
            rid = new_id("rec-")
            now = ref_ts()
            conn.execute(
                "INSERT INTO receivables (id, family_id, debtor_name, amount, due_date, status, received_at, created_at)"
                " VALUES (?, ?, ?, ?, ?, 'open', NULL, ?)",
                (rid, family_id, debtor, amount, due, now),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM receivables WHERE id = ?", (rid,)).fetchone()
            self.send_json(201, {"receivable": self.receivable_out(conn, row, self.as_of())})
        finally:
            conn.close()

    def receivables_mark_received(self, family_id, rec_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM receivables WHERE family_id = ? AND id = ?", (family_id, rec_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "المستحق غير موجود")
            if row["status"] != "open":
                raise err(409, "not_open", "المستحق ليس مفتوحاً")
            body = self.read_body()
            amount = body.get("amount")
            if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
                raise err(400, "invalid_field", "المبلغ عدد صحيح موجب")
            rec_date = body.get("date") or ref_today().isoformat()
            try:
                datetime.strptime(rec_date, "%Y-%m-%d")
            except ValueError:
                raise err(400, "invalid_field", "date بصيغة YYYY-MM-DD")
            # الاستلام يُقتصر على المتبقي (مطابقة لـ store.js recordReceipt).
            got = conn.execute(
                "SELECT COALESCE(SUM(amount), 0) AS s FROM receivable_receipts WHERE receivable_id = ?",
                (rec_id,),
            ).fetchone()["s"]
            remaining = max(0, (row["amount"] or 0) - (got or 0))
            taken = min(amount, remaining)
            now = ref_ts()
            conn.execute(
                "INSERT INTO receivable_receipts (id, receivable_id, amount, date, created_at)"
                " VALUES (?, ?, ?, ?, ?)",
                (new_id("rec-rcpt-"), rec_id, taken, rec_date, now),
            )
            if (got or 0) + taken >= (row["amount"] or 0):
                conn.execute(
                    "UPDATE receivables SET status = 'received', received_at = ? WHERE id = ?",
                    (now, rec_id),
                )
            conn.commit()
            row = conn.execute("SELECT * FROM receivables WHERE id = ?", (rec_id,)).fetchone()
            self.send_json(200, {"receivable": self.receivable_out(conn, row, self.as_of())})
        finally:
            conn.close()

    def receivables_write_off(self, family_id, rec_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            if not self.confirm_body(body, urlparse(self.path).query):
                raise err(400, "confirm_required", "الشطب بخطوتين — أكّد أولاً (confirm: true)")
            row = conn.execute(
                "SELECT * FROM receivables WHERE family_id = ? AND id = ?", (family_id, rec_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "المستحق غير موجود")
            if row["status"] != "open":
                raise err(409, "not_open", "المستحق ليس مفتوحاً")
            # الشطب: المبلغ مفقود لا يُسترد، والسجل يبقى كمشطوب (P2-16 قرار 4).
            conn.execute("UPDATE receivables SET status = 'written-off' WHERE id = ?", (rec_id,))
            conn.commit()
            row = conn.execute("SELECT * FROM receivables WHERE id = ?", (rec_id,)).fetchone()
            self.send_json(200, {"receivable": self.receivable_out(conn, row, self.as_of())})
        finally:
            conn.close()

    def gameya_get(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                raise err(403, "forbidden", "الجمعية ليست من عرض الأولاد — الظرف فقط")
            today = self.as_of()
            rnd = conn.execute(
                "SELECT * FROM gameya_rounds WHERE family_id = ? AND status = 'active' LIMIT 1",
                (family_id,),
            ).fetchone()
            if not rnd:
                raise err(404, "not_found", "لا توجد جمعية نشطة")
            members = conn.execute(
                "SELECT * FROM gameya_members WHERE round_id = ? ORDER BY turn_order", (rnd["id"],)
            ).fetchall()
            payouts = conn.execute(
                "SELECT * FROM gameya_payouts WHERE round_id = ? ORDER BY date DESC, id",
                (rnd["id"],)).fetchall()
            paid_names = set()
            payout_out = []
            for p in payouts:
                m = next((x for x in members if x["id"] == p["member_id"]), None)
                name = m["member_name"] if m else ""
                paid_names.add(name)
                payout_out.append({
                    "id": p["id"], "memberId": p["member_id"], "member": name,
                    "expected": (p["amount"] or 0) + (p["shortfall"] or 0),
                    "received": p["amount"] or 0, "shortfall": p["shortfall"] or 0,
                    "date": p["date"], "cycle": (p["date"] or "")[:7],
                })
            # دور القبض الجاي: أول عضو بترتيب الدور لسه ما قبضش؛ ولو الكل قبض
            # تبدأ دورة جديدة من أول عضو (مطابقة لـ store.js gamayaNextPayout).
            nxt = next((m for m in members if m["member_name"] not in paid_names), members[0] if members else None)
            logs = conn.execute(
                "SELECT * FROM gameya_turn_log WHERE round_id = ? ORDER BY date DESC, id", (rnd["id"],)
            ).fetchall()
            log_out = []
            for lg in logs:
                ma = next((x for x in members if x["id"] == lg["member_a_id"]), None)
                mb = next((x for x in members if x["id"] == lg["member_b_id"]), None)
                log_out.append({"id": lg["id"],
                                "memberA": ma["member_name"] if ma else "",
                                "memberB": mb["member_name"] if mb else "",
                                "date": lg["date"]})
            self.send_json(200, {
                "round": {
                    "id": rnd["id"], "name": rnd["name"], "monthlyAmount": rnd["monthly_amount"],
                    "turnMonth": rnd["turn_month"], "status": rnd["status"],
                    "payoutAmount": (rnd["monthly_amount"] or 0) * len(members),
                    "members": [{"id": m["id"], "name": m["member_name"], "turn": m["turn_order"],
                                 "userId": m["user_id"], "paidThisMonth": bool(m["paid_this_month"])}
                                for m in members],
                    "nextPayout": ({"id": nxt["id"], "name": nxt["member_name"], "turn": nxt["turn_order"]}
                                   if nxt else None),
                    "payouts": payout_out,
                    "turnLog": log_out,
                    "gamayaIncomeThisMonth": self.gamaya_income_in_month(conn, family_id, today.year, today.month),
                },
            })
        finally:
            conn.close()

    def gameya_mark_payout(self, family_id, round_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            rnd = conn.execute(
                "SELECT * FROM gameya_rounds WHERE family_id = ? AND id = ?", (family_id, round_id)
            ).fetchone()
            if not rnd:
                raise err(404, "not_found", "الجمعية غير موجودة")
            body = self.read_body()
            member_name = (body.get("member") or "").strip()
            member = conn.execute(
                "SELECT * FROM gameya_members WHERE round_id = ? AND member_name = ?",
                (round_id, member_name),
            ).fetchone()
            if not member:
                raise err(400, "invalid_field", "العضو غير موجود في الجمعية")
            members = conn.execute(
                "SELECT * FROM gameya_members WHERE round_id = ?", (round_id,)).fetchall()
            expected = body.get("expected")
            if expected is None:
                expected = (rnd["monthly_amount"] or 0) * len(members)
            if not isinstance(expected, int) or isinstance(expected, bool) or expected <= 0:
                raise err(400, "invalid_field", "المتوقع عدد صحيح موجب")
            received = body.get("received")
            if not isinstance(received, int) or isinstance(received, bool) or received < 0:
                raise err(400, "invalid_field", "المستلم عدد صحيح ≥ 0")
            pdate = body.get("date") or ref_today().isoformat()
            try:
                datetime.strptime(pdate, "%Y-%m-%d")
            except ValueError:
                raise err(400, "invalid_field", "date بصيغة YYYY-MM-DD")
            shortfall = max(0, expected - received)
            pid = new_id("gamaya-pay-")
            conn.execute(
                "INSERT INTO gameya_payouts (id, round_id, member_id, amount, shortfall, date)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                (pid, round_id, member["id"], received, shortfall, pdate),
            )
            # قبض الأب يرفع علم «قبضت» على الالتزام (P2-17 قرار 6 — نفس السجل).
            if member["user_id"] == "father" and rnd["obligation_id"]:
                ob = conn.execute(
                    "SELECT details FROM obligations WHERE id = ?", (rnd["obligation_id"],)
                ).fetchone()
                if ob:
                    try:
                        det = json.loads(ob["details"] or "{}")
                    except ValueError:
                        det = {}
                    det["received"] = True
                    conn.execute(
                        "UPDATE obligations SET details = ? WHERE id = ?",
                        (json.dumps(det, ensure_ascii=False), rnd["obligation_id"]),
                    )
            receivable = None
            if body.get("shortfallAsReceivable") is True and shortfall > 0:
                # الناقص كمستحق — يُرجع في الرد؛ والربط لا يُحفظ (بلا عمود
                # receivable_id في gameya_payouts بالمخطط المعتمد).
                ob = conn.execute(
                    "SELECT due_date FROM obligations WHERE id = ?", (rnd["obligation_id"],)
                ).fetchone()
                rid = new_id("rec-")
                now = ref_ts()
                conn.execute(
                    "INSERT INTO receivables (id, family_id, debtor_name, amount, due_date, status, received_at, created_at)"
                    " VALUES (?, ?, ?, ?, ?, 'open', NULL, ?)",
                    (rid, family_id, member_name, shortfall,
                     ob["due_date"] if ob else pdate, now),
                )
                rrow = conn.execute("SELECT * FROM receivables WHERE id = ?", (rid,)).fetchone()
                receivable = self.receivable_out(conn, rrow, self.as_of())
            conn.commit()
            today = self.as_of()
            self.send_json(201, {
                "payout": {
                    "id": pid, "memberId": member["id"], "member": member_name,
                    "expected": expected, "received": received, "shortfall": shortfall,
                    "date": pdate, "cycle": pdate[:7],
                },
                "receivable": receivable,
                "gamayaIncomeThisMonth": self.gamaya_income_in_month(conn, family_id, today.year, today.month),
            })
        finally:
            conn.close()

    def gameya_swap_turns(self, family_id, round_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            if not self.confirm_body(body, urlparse(self.path).query):
                raise err(400, "confirm_required", "التبديل بخطوتين — أكّد أولاً (confirm: true)")
            rnd = conn.execute(
                "SELECT * FROM gameya_rounds WHERE family_id = ? AND id = ?", (family_id, round_id)
            ).fetchone()
            if not rnd:
                raise err(404, "not_found", "الجمعية غير موجودة")
            a_name = (body.get("memberA") or "").strip()
            b_name = (body.get("memberB") or "").strip()
            a = conn.execute(
                "SELECT * FROM gameya_members WHERE round_id = ? AND member_name = ?", (round_id, a_name)
            ).fetchone()
            b = conn.execute(
                "SELECT * FROM gameya_members WHERE round_id = ? AND member_name = ?", (round_id, b_name)
            ).fetchone()
            if not a or not b or a["id"] == b["id"]:
                raise err(400, "invalid_field", "عضوان مختلفان من الجمعية مطلوبان")
            conn.execute(
                "UPDATE gameya_members SET turn_order = ? WHERE id = ?", (b["turn_order"], a["id"])
            )
            conn.execute(
                "UPDATE gameya_members SET turn_order = ? WHERE id = ?", (a["turn_order"], b["id"])
            )
            log_id = new_id("gamaya-log-")
            log_date = ref_today().isoformat()
            conn.execute(
                "INSERT INTO gameya_turn_log (id, round_id, member_a_id, member_b_id, date)"
                " VALUES (?, ?, ?, ?, ?)",
                (log_id, round_id, a["id"], b["id"], log_date),
            )
            conn.commit()
            members = conn.execute(
                "SELECT * FROM gameya_members WHERE round_id = ? ORDER BY turn_order", (round_id,)
            ).fetchall()
            self.send_json(200, {
                "members": [{"id": m["id"], "name": m["member_name"], "turn": m["turn_order"]} for m in members],
                "log": {"id": log_id, "memberA": a_name, "memberB": b_name, "date": log_date},
            })
        finally:
            conn.close()

    # ---------- الخطط الموسمية (خطوة 4) ----------
    def seasonal_out(self, conn, plan_row, today):
        due = datetime.strptime(plan_row["target_date"], "%Y-%m-%d").date()
        months = seasonal_months_from(f"{today.year}-{today.month:02d}", due)
        monthly = self.seasonal_monthly(conn, plan_row, today)
        # تاريخ الاستحقاق القادم (هذه السنة إن لم يمر، وإلا السنة الجاية).
        cur = date(today.year, today.month, today.day)
        try:
            nxt = date(today.year, due.month, due.day)
        except ValueError:  # 29 فبراير في سنة غير كبيسة → 28 فبراير.
            nxt = date(today.year, due.month, 28)
        if nxt < cur:
            try:
                nxt = date(today.year + 1, due.month, due.day)
            except ValueError:
                nxt = date(today.year + 1, due.month, 28)
        created = plan_row["created_month"] or ""
        shortfall = 0
        try:
            cy, cm = [int(x) for x in created.split("-")]
            elapsed = max(0, (today.year - cy) * 12 + (today.month - cm))
            shortfall = max(0, (plan_row["monthly_at_start"] or 0) * elapsed - (plan_row["saved_so_far"] or 0))
        except ValueError:
            shortfall = 0
        return {
            "id": plan_row["id"], "name": plan_row["name"], "target": plan_row["target_amount"],
            "saved": plan_row["saved_so_far"] or 0,
            "monthlyOverride": plan_row["monthly_override"],
            "due": plan_row["target_date"], "template": plan_row["template"],
            "status": plan_row["status"], "createdMonth": created,
            "monthlyAtStart": plan_row["monthly_at_start"] or 0,
            "monthly": monthly, "monthsRemaining": months,
            "dueDate": nxt.isoformat(), "shortfall": shortfall,
            "weeklyShare": monthly // 4, "completedAt": plan_row["completed_at"],
        }

    def seasonal_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                self.send_json(200, {"plans": []})
                return
            today = self.as_of()
            rows = conn.execute(
                "SELECT * FROM seasonal_plans WHERE family_id = ? ORDER BY target_date", (family_id,)
            ).fetchall()
            self.send_json(200, {"plans": [self.seasonal_out(conn, p, today) for p in rows]})
        finally:
            conn.close()

    def seasonal_create(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            name = (body.get("name") or "").strip()
            if not name:
                raise err(400, "missing_field", "اسم الخطة مطلوب")
            target = body.get("target")
            if not isinstance(target, int) or isinstance(target, bool) or target <= 0:
                raise err(400, "invalid_field", "الهدف عدد صحيح موجب")
            due = body.get("due")
            if not due:
                raise err(400, "missing_field", "تاريخ الاستحقاق مطلوب")
            try:
                due_d = datetime.strptime(due, "%Y-%m-%d").date()
            except ValueError:
                raise err(400, "invalid_field", "due بصيغة YYYY-MM-DD")
            template = body.get("template") or "custom"
            if template not in SEASONAL_TEMPLATES:
                raise err(400, "invalid_field", "القالب غير صالح")
            override = body.get("monthlyOverride")
            if override is not None and (not isinstance(override, int) or isinstance(override, bool) or override <= 0):
                raise err(400, "invalid_field", "التجاوز الشهري عدد صحيح موجب أو null")
            created_month = body.get("createdMonth") or f"{ref_today().year}-{ref_today().month:02d}"
            try:
                [int(x) for x in created_month.split("-")]
            except ValueError:
                raise err(400, "invalid_field", "createdMonth بصيغة YYYY-MM")
            monthly_at_start = max(0, round(target / seasonal_months_from(created_month, due_d)))
            pid = new_id("sea-")
            conn.execute(
                "INSERT INTO seasonal_plans (id, family_id, name, target_amount, target_date, monthly_set_aside, monthly_override, saved_so_far, template, status, created_month, monthly_at_start, completed_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 'active', ?, ?, NULL)",
                (pid, family_id, name, target, due, monthly_at_start,
                 override if override else None, template, created_month, monthly_at_start),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM seasonal_plans WHERE id = ?", (pid,)).fetchone()
            self.send_json(201, {"plan": self.seasonal_out(conn, row, self.as_of())})
        finally:
            conn.close()

    def seasonal_patch(self, family_id, plan_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM seasonal_plans WHERE family_id = ? AND id = ?", (family_id, plan_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "الخطة غير موجودة")
            body = self.read_body()
            if not body:
                raise err(400, "missing_field", "لا توجد حقول للتعديل")
            sets, vals = [], []
            target = row["target_amount"]
            due_s = row["target_date"]
            if body.get("name") is not None:
                name = str(body["name"]).strip()
                if not name:
                    raise err(400, "invalid_field", "اسم الخطة لا يكون فارغاً")
                sets.append("name = ?"); vals.append(name)
            if body.get("target") is not None:
                v = body["target"]
                if not isinstance(v, int) or isinstance(v, bool) or v <= 0:
                    raise err(400, "invalid_field", "الهدف عدد صحيح موجب")
                sets.append("target_amount = ?"); vals.append(v); target = v
            if body.get("monthlyOverride") is not None:
                v = body["monthlyOverride"]
                if v is not None and (not isinstance(v, int) or isinstance(v, bool) or v <= 0):
                    raise err(400, "invalid_field", "التجاوز الشهري عدد صحيح موجب أو null")
                sets.append("monthly_override = ?"); vals.append(v)
            if body.get("due") is not None:
                try:
                    datetime.strptime(body["due"], "%Y-%m-%d")
                except ValueError:
                    raise err(400, "invalid_field", "due بصيغة YYYY-MM-DD")
                sets.append("target_date = ?"); vals.append(body["due"]); due_s = body["due"]
            if not sets:
                raise err(400, "invalid_field", "لا حقول صالحة للتعديل")
            # تغيّر الهدف أو التاريخ يعيد حساب الحجز عند البداية (من شهر الإنشاء).
            if "target_amount = ?" in sets or "target_date = ?" in sets:
                due_d = datetime.strptime(due_s, "%Y-%m-%d").date()
                mas = max(0, round(target / seasonal_months_from(row["created_month"], due_d)))
                sets.append("monthly_at_start = ?"); vals.append(mas)
                sets.append("monthly_set_aside = ?"); vals.append(mas)
            vals.extend([family_id, plan_id])
            conn.execute(f"UPDATE seasonal_plans SET {', '.join(sets)} WHERE family_id = ? AND id = ?", vals)
            conn.commit()
            row = conn.execute("SELECT * FROM seasonal_plans WHERE id = ?", (plan_id,)).fetchone()
            self.send_json(200, {"plan": self.seasonal_out(conn, row, self.as_of())})
        finally:
            conn.close()

    def seasonal_complete(self, family_id, plan_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM seasonal_plans WHERE family_id = ? AND id = ?", (family_id, plan_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "الخطة غير موجودة")
            if row["status"] != "active":
                raise err(409, "not_active", "الخطة ليست نشطة")
            body = self.read_body()
            amount = body.get("amount")
            if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
                raise err(400, "invalid_field", "المبلغ عدد صحيح موجب")
            exp_date = body.get("date") or ref_today().isoformat()
            try:
                datetime.strptime(exp_date, "%Y-%m-%d")
            except ValueError:
                raise err(400, "invalid_field", "date بصيغة YYYY-MM-DD")
            settings = self.settings_row(conn, family_id)
            wallet_id = settings["last_wallet_id"]
            wallet = conn.execute(
                "SELECT * FROM wallets WHERE family_id = ? AND id = ?", (family_id, wallet_id)
            ).fetchone() if wallet_id else None
            if not wallet:
                raise err(404, "not_found", "المحفظة غير موجودة")
            category = SEASONAL_CATEGORIES.get(row["template"], "بيت")
            exp_id = new_id("exp-")
            now = ref_ts()
            # الإكمال يسجّل المصروف مرة واحدة (بلا ازدواج) ويوقف الحجز (P2-15 قرار 3).
            new_balance = wallet["balance"] - amount
            conn.execute(
                "INSERT INTO expenses (id, family_id, user_id, wallet_id, category, amount, date, source, receipt_text, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', NULL, ?)",
                (exp_id, family_id, sess["user_id"], wallet_id, category, amount, exp_date, now),
            )
            conn.execute("UPDATE wallets SET balance = ? WHERE id = ?", (new_balance, wallet_id))
            conn.execute(
                "UPDATE seasonal_plans SET status = 'done', completed_at = ? WHERE id = ?",
                (exp_date, plan_id),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM seasonal_plans WHERE id = ?", (plan_id,)).fetchone()
            exp = conn.execute("SELECT * FROM expenses WHERE id = ?", (exp_id,)).fetchone()
            self.send_json(200, {
                "plan": self.seasonal_out(conn, row, self.as_of()),
                "expense": self.expense_out(exp),
                "wallet": {"id": wallet_id, "name": wallet["name"], "balance": new_balance},
                "warning": "رصيد المحفظة سالب" if new_balance < 0 else None,
            })
        finally:
            conn.close()

    # ---------- طلبات مصروف الأولاد والإشعارات (خطوة 4) ----------
    def envelope_remaining(self, conn, family_id, member_id, today):
        """المتبقي في ظرف العضو هذا الأسبوع — مطابقة لـ store.js
        envelopeRemaining: الظرف الأسبوعي − المعتمد هذا الأسبوع (السبت–الجمعة)."""
        m = conn.execute(
            "SELECT * FROM users WHERE family_id = ? AND id = ?", (family_id, member_id)
        ).fetchone()
        if not m or decode_permission(m["permissions"]) != "envelope":
            return None
        settings = self.settings_row(conn, family_id)
        start, end = week_bounds(today)
        approved = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS s FROM allowance_requests"
            " WHERE family_id = ? AND kid_user_id = ? AND status = 'approved'"
            " AND date(created_at) >= ? AND date(created_at) <= ?",
            (family_id, member_id, start.isoformat(), end.isoformat()),
        ).fetchone()["s"]
        return (settings["kids_envelope_weekly"] or 0) - (approved or 0)

    def request_out(self, conn, family_id, row, today):
        return {
            "id": row["id"], "memberId": row["kid_user_id"], "memberName": row["member_name"],
            "amount": row["amount"], "reason": row["reason"], "status": row["status"],
            "rejectReason": row["reject_reason"] or "",
            "createdAt": (row["created_at"] or "")[:10],
            "decidedAt": (row["decided_at"] or "")[:10] if row["decided_at"] else None,
            "envelopeRemaining": self.envelope_remaining(conn, family_id, row["kid_user_id"], today),
        }

    def requests_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            today = self.as_of()
            if perm == "envelope":
                rows = conn.execute(
                    "SELECT * FROM allowance_requests WHERE family_id = ? AND kid_user_id = ? ORDER BY created_at DESC",
                    (family_id, sess["user_id"]),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM allowance_requests WHERE family_id = ? ORDER BY created_at DESC",
                    (family_id,),
                ).fetchall()
            self.send_json(200, {"requests": [self.request_out(conn, family_id, r, today) for r in rows]})
        finally:
            conn.close()

    def requests_create(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm != "envelope":
                raise err(403, "forbidden", "طلب المصروف للأولاد فقط — ظرفهم")
            body = self.read_body()
            member_id = body.get("memberId") or sess["user_id"]
            if member_id != sess["user_id"]:
                raise err(403, "forbidden", "الطلب يكون من ظرفك أنت")
            amount = body.get("amount")
            if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
                raise err(400, "invalid_field", "المبلغ عدد صحيح موجب")
            reason = (body.get("reason") or "").strip()
            if not reason:
                raise err(400, "missing_field", "سبب الطلب مطلوب")
            member = conn.execute(
                "SELECT * FROM users WHERE family_id = ? AND id = ?", (family_id, sess["user_id"])
            ).fetchone()
            rid = new_id("req-")
            now = ref_ts()
            conn.execute(
                "INSERT INTO allowance_requests (id, family_id, kid_user_id, member_name, amount, reason, status, reject_reason, decided_by, decided_at, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, 'pending', '', NULL, NULL, ?)",
                (rid, family_id, sess["user_id"], member["name"], amount, reason, now),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM allowance_requests WHERE id = ?", (rid,)).fetchone()
            self.send_json(201, {"request": self.request_out(conn, family_id, row, self.as_of())})
        finally:
            conn.close()

    def requests_decide(self, family_id, req_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM allowance_requests WHERE family_id = ? AND id = ?", (family_id, req_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "الطلب غير موجود")
            if row["status"] != "pending":
                raise err(409, "not_pending", "الطلب ليس معلقاً")
            body = self.read_body()
            decision = body.get("decision")
            if decision not in ("approved", "rejected"):
                raise err(400, "invalid_field", "القرار approved أو rejected")
            reason = (body.get("reason") or "").strip()
            if decision == "rejected" and not reason:
                raise err(400, "missing_field", "سبب الرفض مطلوب")
            now = ref_ts()
            conn.execute(
                "UPDATE allowance_requests SET status = ?, reject_reason = ?, decided_by = ?, decided_at = ? WHERE id = ?",
                ("approved" if decision == "approved" else "rejected",
                 reason if decision == "rejected" else "", sess["user_id"], now, req_id),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM allowance_requests WHERE id = ?", (req_id,)).fetchone()
            self.send_json(200, {"request": self.request_out(conn, family_id, row, self.as_of())})
        finally:
            conn.close()

    def requests_cancel(self, family_id, req_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            row = conn.execute(
                "SELECT * FROM allowance_requests WHERE family_id = ? AND id = ?", (family_id, req_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "الطلب غير موجود")
            if row["kid_user_id"] != sess["user_id"]:
                raise err(403, "forbidden", "الإلغاء لصاحب الطلب فقط")
            if row["status"] != "pending":
                raise err(409, "not_pending", "الطلب ليس معلقاً")
            now = ref_ts()
            conn.execute(
                "UPDATE allowance_requests SET status = 'cancelled', decided_at = ? WHERE id = ?",
                (now, req_id),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM allowance_requests WHERE id = ?", (req_id,)).fetchone()
            self.send_json(200, {"request": self.request_out(conn, family_id, row, self.as_of())})
        finally:
            conn.close()

    def notification_out(self, row):
        return {
            "id": row["id"], "type": row["type"], "title": row["title"], "body": row["body"],
            "channel": row["channel"], "userId": row["user_id"], "obligationId": row["obligation_id"],
            "sentAt": row["sent_at"], "confirmed": bool(row["confirmed"]), "read": bool(row["read"]),
        }

    def notifications_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            today = self.as_of()
            if perm == "all":
                rows = conn.execute(
                    "SELECT * FROM notifications WHERE family_id = ? ORDER BY sent_at DESC", (family_id,)
                ).fetchall()
            elif perm == "shared":
                rows = conn.execute(
                    "SELECT * FROM notifications WHERE family_id = ? AND (user_id IS NULL OR user_id = ?)"
                    " ORDER BY sent_at DESC", (family_id, sess["user_id"]),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM notifications WHERE family_id = ? AND user_id = ? ORDER BY sent_at DESC",
                    (family_id, sess["user_id"]),
                ).fetchall()
            # المُشغِّل (P2-19): إشعار واحد ملخص عند الفتح عند وجود متأخرات —
            # محسوب عند الطلب، لا يُخزَّن (مطابقة لـ notifyOverdueOnOpen في app.js).
            overdue = [r for r in self.visible_obligation_rows(conn, family_id, perm)
                       if is_overdue(r, today.isoformat())]
            summary = None
            if overdue:
                summary = {
                    "type": "overdue-summary",
                    "title": "مصاريف العيلة والفواتير",
                    "body": f"في التزامات متأخرة غير مدفوعة ({len(overdue)}) — افتح التطبيق لتراجعها.",
                    "count": len(overdue),
                }
            self.send_json(200, {
                "notifications": [self.notification_out(r) for r in rows],
                "overdueSummary": summary,
            })
        finally:
            conn.close()

    def notifications_send(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            body = self.read_body()
            today = self.as_of()
            kind = body.get("kind") or "reminder"
            if kind not in ("reminder", "weekly-summary"):
                raise err(400, "invalid_field", "النوع reminder أو weekly-summary")
            settings = self.settings_row(conn, family_id)
            ob = None
            ob_id = body.get("obligationId")
            if ob_id:
                ob = conn.execute(
                    "SELECT * FROM obligations WHERE family_id = ? AND id = ?", (family_id, ob_id)
                ).fetchone()
                if not ob:
                    raise err(404, "not_found", "الالتزام غير موجود")
                if perm == "envelope" or (perm == "shared" and ob["private"]):
                    raise err(404, "not_found", "الالتزام غير موجود")
            text = (body.get("text") or "").strip()
            title = "تذكير"
            if not text and kind == "weekly-summary":
                # نص الملخص الأسبوعي الجاهز (مطابقة لـ weeklySummaryText في app.js).
                week = [r for r in self.visible_obligation_rows(conn, family_id, perm)
                        if r["status"] not in ("paid", "skipped")]
                end = today + timedelta(days=6)
                lines = []
                for r in week:
                    due = r["due_date"]
                    if not due:
                        continue
                    d = datetime.strptime(due, "%Y-%m-%d").date()
                    if d <= end:
                        od = overdue_days(r, today.isoformat())
                        lines.append(f"• {r['title']}: {obligation_amount(r)} جنيه — {due}"
                                     + (f" — اتأخر {od} يوم" if od else ""))
                text = (f"ملخص أسبوع مصاريف العيلة ({today.isoformat()}): المتبقي بعد الحجز "
                        f"{self.remaining_full(conn, family_id, today)} جنيه، والمتاح هذا الأسبوع "
                        f"{self.weekly_available(conn, family_id, today)} جنيه.\n"
                        f"اللي عليه الدور هذا الأسبوع:\n" + ("\n".join(lines) if lines else "مفيش التزامات هذا الأسبوع."))
                title = "ملخص أسبوعي"
            elif not text and ob:
                # نص التذكير الجاهز (مطابقة لـ waReminderText في app.js — بتاريخ ISO).
                od = overdue_days(ob, today.isoformat())
                text = (f"تذكير من مصاريف العيلة: {ob['title']} — {obligation_amount(ob)} جنيه"
                        f" — ميعاده {ob['due_date'] or ''}" + (f" — اتأخر {od} يوم" if od else ""))
                title = ob["title"]
            elif not text:
                raise err(400, "missing_field", "النص أو obligationId مطلوب")
            link = self.wa_link(settings, text)
            nid = new_id("notif-")
            now = ref_ts()
            # الواتساب رابط مشاركة فقط في v1 — بلا إرسال تلقائي؛ ويُسجَّل الضغط
            # لا الإرسال المؤكد (P2-19 قرار 4 — confirmed = 0).
            conn.execute(
                "INSERT INTO notifications (id, family_id, user_id, obligation_id, type, title, body, channel, sent_at, confirmed, read)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, 'whatsapp', ?, 0, 0)",
                (nid, family_id, sess["user_id"], ob_id, kind, title, text, now),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM notifications WHERE id = ?", (nid,)).fetchone()
            self.send_json(200, {
                "sent": False,
                "whatsapp": link,
                "notification": self.notification_out(row),
                "note": "رابط مشاركة فقط — بلا إرسال تلقائي"
                        + ("" if link else " — أضف رقم الواتساب في الإعدادات الأول"),
            })
        finally:
            conn.close()

    # ---------- الزكاة (خطوة 4) ----------
    def zakat_calc(self, conn, family_id, today, perm):
        """حاسبة الزكاة — مطابقة لـ store.js zakatCalc:
        الصافي = المدخر + الذهب (بلا المستبعد) − الديون (الخاصة + متبقي
        الأقساط/المدرسة)؛ والنصاب الافتراضي 85 جرام عيار 21 × سعر الجرام؛
        والزكاة 2.5% عند بلوغ النصاب. عند بلوغ الصافي النصاب أول مرة
        يُسجَّل firstNisabDate مرة واحدة (قرار P2-26 (3))."""
        z = conn.execute("SELECT * FROM zakat WHERE family_id = ?", (family_id,)).fetchone()
        if not z:
            raise err(404, "not_found", "سجل الزكاة غير موجود")
        prices = self.gold_prices_map(conn, family_id)
        saved = max(0, z["saved_money"] or 0)
        gold = 0
        for h in conn.execute(
            "SELECT * FROM gold_holdings WHERE family_id = ? AND excluded_from_zakat = 0", (family_id,)
        ).fetchall():
            gold += (h["grams"] or 0) * prices.get(h["karat"], 0)
        debts = 0
        for r in self.visible_obligation_rows(conn, family_id, perm):
            if r["status"] == "paid":
                continue
            if r["type"] == "debt":
                debts += r["amount"] or 0
            elif r["type"] in ("installment", "school"):
                debts += max(0, ((r["total_count"] or 0) - (r["paid_count"] or 0)) * (r["amount"] or 0))
        net = saved + gold - debts
        nisab = z["nisab"] if (z["nisab"] is not None and z["nisab"] > 0) else 85 * prices.get(21, 0)
        due = nisab > 0 and net >= nisab
        zakat = round(net * 0.025) if due else 0
        year = today.year
        paid = conn.execute(
            "SELECT 1 FROM zakat_payments WHERE family_id = ? AND year = ?", (family_id, year)
        ).fetchone() is not None
        first_nisab = z["first_nisab_date"]
        if due and not first_nisab:
            first_nisab = today.isoformat()
            conn.execute(
                "UPDATE zakat SET first_nisab_date = ? WHERE family_id = ?", (first_nisab, family_id)
            )
            conn.commit()
        haul = z["haul_date"] or first_nisab
        due_date = None
        if haul:
            h = datetime.strptime(haul, "%Y-%m-%d").date()
            due_date = date(h.year + 1, h.month, h.day).isoformat()
        return {
            "savedMoney": saved, "goldValue": gold, "debts": debts, "net": net,
            "nisab": nisab, "due": due, "zakat": zakat, "year": year, "paid": paid,
            "haulDate": z["haul_date"], "firstNisabDate": first_nisab, "dueDate": due_date,
            "note": "الزكاة دليل لا فتوى",
        }

    # ---------- سجل الرسائل البنكية (خطوة 7 — من مسح العقود) ----------
    @staticmethod
    def sms_out(row):
        return {
            "id": row["id"],
            "text": row["text"],
            "amount": row["amount"],
            "merchant": row["merchant"],
            "bank": row["bank"],
            "category": row["category"],
            "expenseId": row["expense_id"],
            "saved": bool(row["saved"]),
            "date": row["date"],
        }

    def sms_log_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            rows = conn.execute(
                "SELECT * FROM sms_log WHERE family_id = ? ORDER BY date DESC, rowid DESC",
                (family_id,),
            ).fetchall()
            self.send_json(200, {"messages": [self.sms_out(r) for r in rows]})
        finally:
            conn.close()

    def sms_log_create(self, family_id):
        _token, sess = self.session()
        body = self.read_body()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            text = (body.get("text") or "").strip()
            if not text:
                raise err(400, "missing_field", "text مطلوب")
            amount = body.get("amount")
            if amount is None:
                raise err(400, "missing_field", "amount مطلوب")
            if isinstance(amount, bool) or not isinstance(amount, int) or amount < 0:
                raise err(400, "invalid_field", "amount يجب أن يكون عدداً صحيحاً غير سالب")
            category = body.get("category")
            if category is not None and category not in CATEGORIES:
                raise err(400, "invalid_field", "تصنيف غير معروف: %r" % category)
            expense_id = body.get("expenseId")
            if expense_id is not None:
                ex = conn.execute("SELECT 1 FROM expenses WHERE id = ? AND family_id = ?",
                                  (expense_id, family_id)).fetchone()
                if not ex:
                    raise err(404, "not_found", "المصروف غير موجود")
            date_s = body.get("date") or ref_today().isoformat()
            try:
                datetime.strptime(date_s, "%Y-%m-%d")
            except ValueError:
                raise err(400, "invalid_field", "date بصيغة YYYY-MM-DD")
            # الـid بصيغة store.js نفسها («sms-» + الطابع + عشوائي).
            mid = "sms-%d%d" % (int(time.time() * 1000), random.randint(100, 999))
            conn.execute(
                "INSERT INTO sms_log (id, family_id, text, amount, merchant, bank, category,"
                " expense_id, saved, date) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (mid, family_id, text, amount, body.get("merchant"), body.get("bank"),
                 category, expense_id, 1 if body.get("saved") else 0, date_s))
            conn.commit()
            row = conn.execute("SELECT * FROM sms_log WHERE id = ?", (mid,)).fetchone()
            self.send_json(201, {"message": self.sms_out(row)})
        finally:
            conn.close()

    def sms_log_delete(self, family_id, msg_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT 1 FROM sms_log WHERE id = ? AND family_id = ?", (msg_id, family_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "الرسالة غير موجودة")
            # يحذف القيد وحده — بلا حذف للمصروف المنشأ منه (العقد).
            conn.execute("DELETE FROM sms_log WHERE id = ?", (msg_id,))
            conn.commit()
            self.send_json(200, {"deleted": True, "id": msg_id})
        finally:
            conn.close()

    def zakat_get(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                raise err(403, "forbidden", "الزكاة ليست من عرض الأولاد — الظرف فقط")
            today = self.as_of()
            calc = self.zakat_calc(conn, family_id, today, perm)
            payments = conn.execute(
                "SELECT * FROM zakat_payments WHERE family_id = ? ORDER BY date DESC",
                (family_id,)).fetchall()
            excluded = [h["id"] for h in conn.execute(
                "SELECT id FROM gold_holdings WHERE family_id = ? AND excluded_from_zakat = 1",
                (family_id,)).fetchall()]
            calc["payments"] = [{"id": p["id"], "amount": p["amount"], "date": p["date"], "year": p["year"]} for p in payments]
            calc["excludedGoldIds"] = excluded
            self.send_json(200, calc)
        finally:
            conn.close()

    def zakat_patch(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            if not body:
                raise err(400, "missing_field", "لا توجد حقول للتعديل")
            sets, vals = [], []
            if body.get("savedMoney") is not None:
                v = body["savedMoney"]
                if not isinstance(v, int) or isinstance(v, bool) or v < 0:
                    raise err(400, "invalid_field", "المال المدخر عدد صحيح ≥ 0")
                sets.append("saved_money = ?"); vals.append(v)
            if body.get("nisab") is not None:
                v = body["nisab"]
                if v is not None and (not isinstance(v, int) or isinstance(v, bool) or v < 0):
                    raise err(400, "invalid_field", "النصاب عدد صحيح ≥ 0 أو null")
                sets.append("nisab = ?"); vals.append(v)
            if body.get("haulDate") is not None:
                v = body["haulDate"]
                if v is not None:
                    try:
                        datetime.strptime(v, "%Y-%m-%d")
                    except ValueError:
                        raise err(400, "invalid_field", "haulDate بصيغة YYYY-MM-DD")
                sets.append("haul_date = ?"); vals.append(v)
            if not sets:
                raise err(400, "invalid_field", "لا حقول صالحة للتعديل")
            vals.append(family_id)
            conn.execute(f"UPDATE zakat SET {', '.join(sets)} WHERE family_id = ?", vals)
            conn.commit()
            today = self.as_of()
            self.send_json(200, self.zakat_calc(conn, family_id, today, self.perm_of(conn, sess)))
        finally:
            conn.close()

    def zakat_add_payment(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            amount = body.get("amount")
            if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
                raise err(400, "invalid_field", "المبلغ عدد صحيح موجب")
            pdate = body.get("date") or ref_today().isoformat()
            try:
                pdate_d = datetime.strptime(pdate, "%Y-%m-%d").date()
            except ValueError:
                raise err(400, "invalid_field", "date بصيغة YYYY-MM-DD")
            pid = new_id("zp-")
            now = ref_ts()
            conn.execute(
                "INSERT INTO zakat_payments (id, family_id, amount, date, year, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                (pid, family_id, amount, pdate, pdate_d.year, now),
            )
            conn.commit()
            today = self.as_of()
            calc = self.zakat_calc(conn, family_id, today, self.perm_of(conn, sess))
            self.send_json(201, {"payment": {"id": pid, "amount": amount, "date": pdate, "year": pdate_d.year}, "zakat": calc})
        finally:
            conn.close()

    def zakat_delete_payment(self, family_id, pay_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            if not self.confirm_body({}, urlparse(self.path).query):
                raise err(400, "confirm_required", "حذف الدفعة بخطوتين — أكّد أولاً (?confirm=true)")
            row = conn.execute(
                "SELECT * FROM zakat_payments WHERE family_id = ? AND id = ?", (family_id, pay_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "الدفعة غير موجودة")
            conn.execute("DELETE FROM zakat_payments WHERE id = ?", (pay_id,))
            conn.commit()
            today = self.as_of()
            calc = self.zakat_calc(conn, family_id, today, self.perm_of(conn, sess))
            self.send_json(200, {"deleted": True, "zakat": calc})
        finally:
            conn.close()

    def zakat_toggle_gold(self, family_id, gold_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = conn.execute(
                "SELECT * FROM gold_holdings WHERE family_id = ? AND id = ?", (family_id, gold_id)
            ).fetchone()
            if not row:
                raise err(404, "not_found", "القطعة غير موجودة")
            new_val = 0 if row["excluded_from_zakat"] else 1
            conn.execute(
                "UPDATE gold_holdings SET excluded_from_zakat = ? WHERE id = ?", (new_val, gold_id)
            )
            conn.commit()
            today = self.as_of()
            calc = self.zakat_calc(conn, family_id, today, self.perm_of(conn, sess))
            self.send_json(200, {"item": {"id": gold_id, "excludedFromZakat": bool(new_val)}, "zakat": calc})
        finally:
            conn.close()

    # ---------- خطة الديون والفلوس المحررة (خطوة 4) ----------
    def debt_overrides(self, conn, family_id):
        return {r["obligation_id"]: r for r in conn.execute(
            "SELECT * FROM debt_plan_overrides WHERE family_id = ?", (family_id,)).fetchall()}

    def override_set(self, conn, family_id, ob_id, field, value):
        """ضبط حقل واحد في تجاوز خطة الديون — صف واحد لكل التزام:
        إن وُجد يُحدَّث، وإلا يُدرج (بلا قيد فريد على obligation_id)."""
        row = conn.execute(
            "SELECT id FROM debt_plan_overrides WHERE family_id = ? AND obligation_id = ?",
            (family_id, ob_id),
        ).fetchone()
        if row:
            conn.execute(
                f"UPDATE debt_plan_overrides SET {field} = ? WHERE id = ?", (value, row["id"])
            )
        else:
            cols = {"in_plan": None, "monthly_payment": None, "one_time_extra": 0}
            cols[field] = value
            conn.execute(
                "INSERT INTO debt_plan_overrides (id, family_id, obligation_id, in_plan, monthly_payment, one_time_extra)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                (new_id("dp-ovr-"), family_id, ob_id,
                 cols["in_plan"], cols["monthly_payment"], cols["one_time_extra"]),
            )

    def debt_remaining(self, ob_row, overrides):
        extra = 0
        ov = overrides.get(ob_row["id"])
        if ov and ov["one_time_extra"]:
            extra = ov["one_time_extra"]
        if ob_row["type"] in ("installment", "school"):
            rem = ((ob_row["total_count"] or 0) - (ob_row["paid_count"] or 0)) * (ob_row["amount"] or 0)
        elif ob_row["type"] == "debt":
            rem = ob_row["amount"] or 0
        else:
            return 0
        return max(0, rem - extra)

    def debt_plan_default(self, ob_row, overrides):
        if not ob_row or ob_row["status"] == "paid":
            return False
        if ob_row["type"] not in ("debt", "installment", "school"):
            return False
        return self.debt_remaining(ob_row, overrides) > 0

    def debt_plan_in_plan(self, ob_row, overrides):
        ov = overrides.get(ob_row["id"])
        if ov is not None and ov["in_plan"] is not None:
            return bool(ov["in_plan"])
        return self.debt_plan_default(ob_row, overrides)

    def debt_monthly_allocation(self, conn, family_id, ob_id):
        return conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS s FROM freed_money"
            " WHERE family_id = ? AND status = 'debt' AND debt_id = ? AND once = 0",
            (family_id, ob_id),
        ).fetchone()["s"] or 0

    def debt_plan_ordered(self, conn, family_id, today, perm):
        method_row = conn.execute(
            "SELECT method FROM debt_plans WHERE family_id = ?", (family_id,)
        ).fetchone()
        method = method_row["method"] if method_row else "snowball"
        overrides = self.debt_overrides(conn, family_id)
        out = []
        for r in self.visible_obligation_rows(conn, family_id, perm):
            if not self.debt_plan_in_plan(r, overrides):
                continue
            rem = self.debt_remaining(r, overrides)
            ov = overrides.get(r["id"])
            base = (r["amount"] or 0) if r["type"] in ("installment", "school") else (
                (ov["monthly_payment"] or 0) if ov else 0)
            monthly = base + self.debt_monthly_allocation(conn, family_id, r["id"])
            payoff = None
            if monthly > 0:
                payoff = add_months(today, -(-rem // monthly)).isoformat()
            if r["type"] in ("installment", "school"):
                progress = {"paid": (r["paid_count"] or 0) * (r["amount"] or 0),
                            "total": (r["total_count"] or 0) * (r["amount"] or 0),
                            "pct": r["progress"] if r["progress"] is not None else 0}
            else:
                progress = {"paid": 0, "total": r["amount"] or 0, "pct": 0}
            out.append({
                "obligation": self.obligation_out(r, today.isoformat()),
                "remaining": rem, "monthlyPayment": monthly,
                "payoffDate": payoff, "progress": progress,
            })
        if method == "avalanche":
            out.sort(key=lambda d: (-(d["obligation"]["interestRate"] or 0), d["remaining"]))
        else:
            out.sort(key=lambda d: d["remaining"])
        return out

    def debt_plan_get(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                raise err(403, "forbidden", "خطة الديون ليست من عرض الأولاد — الظرف فقط")
            today = self.as_of()
            method_row = conn.execute(
                "SELECT method FROM debt_plans WHERE family_id = ?", (family_id,)
            ).fetchone()
            ordered = self.debt_plan_ordered(conn, family_id, today, perm)
            dates = [d["payoffDate"] for d in ordered if d["payoffDate"]]
            completed = [self.obligation_out(r, today.isoformat()) for r in
                         self.visible_obligation_rows(conn, family_id, perm)
                         if r["type"] in ("debt", "installment", "school") and r["status"] == "paid"]
            self.send_json(200, {
                "method": method_row["method"] if method_row else "snowball",
                "debts": ordered,
                "totals": {
                    "totalRemaining": sum(d["remaining"] for d in ordered),
                    "totalMonthly": sum(d["monthlyPayment"] for d in ordered),
                    "earliestPayoff": min(dates) if dates else None,
                    "allClear": max(dates) if dates else None,
                    "count": len(ordered),
                },
                "completed": completed,
            })
        finally:
            conn.close()

    def debt_plan_patch(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            body = self.read_body()
            method = body.get("method")
            if method not in ("snowball", "avalanche"):
                raise err(400, "invalid_field", "الطريقة snowball أو avalanche")
            now = ref_ts()
            conn.execute(
                "INSERT INTO debt_plans (family_id, method, created_at) VALUES (?, ?, ?)"
                " ON CONFLICT(family_id) DO UPDATE SET method = excluded.method",
                (family_id, method, now),
            )
            conn.commit()
            self.send_json(200, {"method": method})
        finally:
            conn.close()

    def debt_plan_toggle(self, family_id, ob_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = self.obligation_row(conn, family_id, ob_id)
            overrides = self.debt_overrides(conn, family_id)
            new_val = not self.debt_plan_in_plan(row, overrides)
            self.override_set(conn, family_id, ob_id, "in_plan", 1 if new_val else 0)
            conn.commit()
            today = self.as_of()
            ordered = self.debt_plan_ordered(conn, family_id, today, "all")
            entry = next((d for d in ordered if d["obligation"]["id"] == ob_id), None)
            self.send_json(200, {
                "obligation": {"id": ob_id, "inPlan": new_val},
                "payoffDate": entry["payoffDate"] if entry else None,
            })
        finally:
            conn.close()

    def debt_plan_monthly_payment(self, family_id, ob_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = self.obligation_row(conn, family_id, ob_id)
            if row["type"] != "debt":
                raise err(400, "invalid_field", "الدفعة الشهرية اليدوية للديون الخاصة فقط")
            body = self.read_body()
            amount = body.get("amount")
            if not isinstance(amount, int) or isinstance(amount, bool) or amount < 0:
                raise err(400, "invalid_field", "المبلغ عدد صحيح ≥ 0")
            self.override_set(conn, family_id, ob_id, "monthly_payment", amount)
            conn.commit()
            today = self.as_of()
            ordered = self.debt_plan_ordered(conn, family_id, today, "all")
            entry = next((d for d in ordered if d["obligation"]["id"] == ob_id), None)
            self.send_json(200, {
                "obligation": {"id": ob_id, "monthlyPayment": entry["monthlyPayment"] if entry else amount},
                "payoffDate": entry["payoffDate"] if entry else None,
            })
        finally:
            conn.close()

    def debt_plan_interest_rate(self, family_id, ob_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = self.obligation_row(conn, family_id, ob_id)
            body = self.read_body()
            rate = body.get("rate")
            if rate is not None and (not isinstance(rate, (int, float)) or isinstance(rate, bool) or rate < 0):
                raise err(400, "invalid_field", "المعدل عدد ≥ 0 أو null")
            conn.execute(
                "UPDATE obligations SET interest_rate = ? WHERE id = ?", (rate, ob_id)
            )
            conn.commit()
            row = self.obligation_row(conn, family_id, ob_id)
            self.send_json(200, {"obligation": self.obligation_out(row, self.as_of().isoformat())})
        finally:
            conn.close()

    def debt_plan_allocate_freed(self, family_id, ob_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = self.obligation_row(conn, family_id, ob_id)
            body = self.read_body()
            freed_id = body.get("freedId")
            kind = body.get("kind")
            if kind not in ("monthly", "once"):
                raise err(400, "invalid_field", "النوع monthly أو once")
            f = conn.execute(
                "SELECT * FROM freed_money WHERE family_id = ? AND id = ?", (family_id, freed_id)
            ).fetchone() if freed_id else None
            if not f:
                raise err(404, "not_found", "البند المحرر غير موجود")
            if f["status"] != "unallocated":
                raise err(409, "already_allocated", "البند المحرر مخصص بالفعل")
            if kind == "monthly":
                conn.execute(
                    "UPDATE freed_money SET status = 'debt', debt_id = ?, once = 0, goal_id = NULL WHERE id = ?",
                    (ob_id, freed_id),
                )
            else:
                # دفعة إضافية لمرة واحدة — تُضاف لمتراكم one_time_extra للدين.
                overrides = self.debt_overrides(conn, family_id)
                cur = 0
                if overrides.get(ob_id) and overrides[ob_id]["one_time_extra"]:
                    cur = overrides[ob_id]["one_time_extra"]
                self.override_set(conn, family_id, ob_id, "one_time_extra", cur + (f["amount"] or 0))
                conn.execute(
                    "UPDATE freed_money SET status = 'debt', debt_id = ?, once = 1, goal_id = NULL WHERE id = ?",
                    (ob_id, freed_id),
                )
            conn.commit()
            today = self.as_of()
            ordered = self.debt_plan_ordered(conn, family_id, today, "all")
            entry = next((d for d in ordered if d["obligation"]["id"] == ob_id), None)
            f2 = conn.execute("SELECT * FROM freed_money WHERE id = ?", (freed_id,)).fetchone()
            self.send_json(200, {
                "freed": self.freed_out(conn, f2),
                "obligation": {"id": ob_id, "monthlyPayment": entry["monthlyPayment"] if entry else None},
                "payoffDate": entry["payoffDate"] if entry else None,
            })
        finally:
            conn.close()

    def debt_plan_unallocate_freed(self, family_id, ob_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            row = self.obligation_row(conn, family_id, ob_id)
            entries = conn.execute(
                "SELECT * FROM freed_money WHERE family_id = ? AND status = 'debt' AND debt_id = ?",
                (family_id, ob_id),
            ).fetchall()
            for f in entries:
                self._unallocate_freed_row(conn, f)
            conn.commit()
            today = self.as_of()
            ordered = self.debt_plan_ordered(conn, family_id, today, "all")
            entry = next((d for d in ordered if d["obligation"]["id"] == ob_id), None)
            self.send_json(200, {
                "obligation": {"id": ob_id},
                "payoffDate": entry["payoffDate"] if entry else None,
                "unallocated": len(entries),
            })
        finally:
            conn.close()

    def _unallocate_freed_row(self, conn, f):
        """إلغاء تخصيص بند محرر — مطابقة لـ store.js unallocateFreed:
        إلغاء تخصيص دين لمرة واحدة يلغي أيضاً الدفعة الإضافية منه كلها
        (يُصفَّر one_time_extra للدين — سلوك v1 نفسه)."""
        if f["status"] == "debt" and f["once"] and f["debt_id"]:
            conn.execute(
                "UPDATE debt_plan_overrides SET one_time_extra = 0 WHERE family_id = ? AND obligation_id = ?",
                (f["family_id"], f["debt_id"]),
            )
        conn.execute(
            "UPDATE freed_money SET status = 'unallocated', goal_id = NULL, debt_id = NULL, once = 0 WHERE id = ?",
            (f["id"],),
        )

    def freed_out(self, conn, row):
        goal_name = None
        if row["goal_id"]:
            g = conn.execute("SELECT name FROM goals WHERE id = ?", (row["goal_id"],)).fetchone()
            goal_name = g["name"] if g else None
        debt_name = None
        if row["debt_id"]:
            d = conn.execute("SELECT title FROM obligations WHERE id = ?", (row["debt_id"],)).fetchone()
            debt_name = d["title"] if d else None
        return {
            "id": row["id"], "obligationId": row["obligation_id"],
            "obligationName": row["obligation_name"], "amount": row["amount"],
            "status": row["status"], "goalId": row["goal_id"], "goalName": goal_name,
            "debtId": row["debt_id"], "debtName": debt_name, "once": bool(row["once"]),
            "freedAt": row["freed_at"], "note": row["note"],
        }

    def freed_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            perm = self.perm_of(conn, sess)
            if perm == "envelope":
                self.send_json(200, {"freed": [], "unallocatedTotal": 0})
                return
            rows = conn.execute(
                "SELECT * FROM freed_money WHERE family_id = ? ORDER BY freed_at, id", (family_id,)
            ).fetchall()
            total = sum(r["amount"] or 0 for r in rows if r["status"] == "unallocated")
            self.send_json(200, {
                "freed": [self.freed_out(conn, r) for r in rows],
                "unallocatedTotal": total,
            })
        finally:
            conn.close()

    def freed_allocate(self, family_id, freed_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            f = conn.execute(
                "SELECT * FROM freed_money WHERE family_id = ? AND id = ?", (family_id, freed_id)
            ).fetchone()
            if not f:
                raise err(404, "not_found", "البند المحرر غير موجود")
            if f["status"] != "unallocated":
                raise err(409, "already_allocated", "البند المحرر مخصص بالفعل — ألغِ التخصيص أولاً")
            body = self.read_body()
            typ = body.get("type")
            if typ not in ("goal", "weekly", "debt"):
                raise err(400, "invalid_field", "النوع goal أو weekly أو debt")
            if typ == "goal":
                gid = body.get("goalId")
                g = conn.execute(
                    "SELECT id FROM goals WHERE family_id = ? AND id = ?", (family_id, gid)
                ).fetchone() if gid else None
                if not g:
                    raise err(404, "not_found", "الهدف غير موجود")
                conn.execute(
                    "UPDATE freed_money SET status = 'goal', goal_id = ?, debt_id = NULL, once = 0 WHERE id = ?",
                    (gid, freed_id),
                )
            elif typ == "weekly":
                conn.execute(
                    "UPDATE freed_money SET status = 'weekly', goal_id = NULL, debt_id = NULL, once = 0 WHERE id = ?",
                    (freed_id,),
                )
            else:
                did = body.get("debtId")
                d = conn.execute(
                    "SELECT id FROM obligations WHERE family_id = ? AND id = ?", (family_id, did)
                ).fetchone() if did else None
                if not d:
                    raise err(404, "not_found", "الدين غير موجود")
                conn.execute(
                    "UPDATE freed_money SET status = 'debt', debt_id = ?, goal_id = NULL, once = 0 WHERE id = ?",
                    (did, freed_id),
                )
            conn.commit()
            f2 = conn.execute("SELECT * FROM freed_money WHERE id = ?", (freed_id,)).fetchone()
            self.send_json(200, {"freed": self.freed_out(conn, f2)})
        finally:
            conn.close()

    def freed_unallocate(self, family_id, freed_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            f = conn.execute(
                "SELECT * FROM freed_money WHERE family_id = ? AND id = ?", (family_id, freed_id)
            ).fetchone()
            if not f:
                raise err(404, "not_found", "البند المحرر غير موجود")
            self._unallocate_freed_row(conn, f)
            conn.commit()
            f2 = conn.execute("SELECT * FROM freed_money WHERE id = ?", (freed_id,)).fetchone()
            self.send_json(200, {"freed": self.freed_out(conn, f2)})
        finally:
            conn.close()

    # ---------- النسخ الاحتياطي (P2-5 الخطوة 7) ----------
    # النهايتان الوحيدتان المتبقيتان من العقد: POST /backup/export و POST /backup/restore.
    # التصدير لقطة كاملة لجداول SYNC_TABLES الـ25 لعائلة الجلسة (نفس تعريف
    # المزامنة — أعمدة JSON مفكوكة)، مع بصمة sha256 وحجم في جدول backups.
    # الاسترجاع يستبدل بيانات العائلة داخل معاملة واحدة: حذف الأبناء أولاً
    # (عكس ترتيب الجداول) ثم الإدراج، بلا مساس بجدول families نفسه.
    def _backup_rows(self, conn, family_id, table):
        spec = SYNC_TABLES[table]
        if "family_via" in spec:
            parent_table, parent_col = spec["family_via"]
            return conn.execute(
                f"SELECT * FROM {table} WHERE {parent_col} IN"
                f" (SELECT id FROM {parent_table} WHERE family_id = ?)", (family_id,)
            ).fetchall()
        if "family_id" in spec["cols"]:
            return conn.execute(f"SELECT * FROM {table} WHERE family_id = ?", (family_id,)).fetchall()
        return []

    def backup_export(self):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.require_family(sess["family_id"], sess)
            self.require_father(conn, sess)
            family_id = sess["family_id"]
            tables = {}
            for table in SYNC_TABLES:
                rows = self._backup_rows(conn, family_id, table)
                if rows:
                    tables[table] = [self._sync_row_out(table, r) for r in rows]
            # المظروف مطابق لـexportData في store.js: {app, version, exportedAt, data}
            payload = {
                "app": "مصاريف العيلة والفواتير", "version": 1,
                "familyId": family_id, "exportedAt": ref_ts(), "data": tables,
            }
            blob = json.dumps(payload, ensure_ascii=False, sort_keys=True)
            size = len(blob.encode("utf-8"))
            checksum = hashlib.sha256(blob.encode("utf-8")).hexdigest()
            bid = new_id("bak-")
            conn.execute(
                "INSERT INTO backups (id, family_id, created_at, size, storage, checksum)"
                " VALUES (?, ?, ?, ?, 'inline', ?)",
                (bid, family_id, ref_ts(), size, checksum),
            )
            conn.commit()
            self.send_json(200, {
                "backup": {"id": bid, "createdAt": ref_ts(), "size": size,
                           "storage": "inline", "checksum": checksum,
                           "rowCount": sum(len(v) for v in tables.values())},
                "rowCount": sum(len(v) for v in tables.values()),
                "data": payload,
            })
        finally:
            conn.close()

    def backup_restore(self):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.require_family(sess["family_id"], sess)
            self.require_father(conn, sess)
            family_id = sess["family_id"]
            body = self.read_body()
            data = body.get("data")
            if not isinstance(data, dict):
                raise err(400, "invalid_field", "data مطلوب (لقطة تصدير كاملة)")
            if data.get("app") != "مصاريف العيلة والفواتير":
                raise err(400, "invalid_field", "لقطة غير معروفة (app لا يطابق)")
            if data.get("version") != 1:
                raise err(400, "invalid_field", "إصدار اللقطة غير مدعوم")
            # نقبل الشكلين: data = خريطة الجداول (الحالي)، أو data.tables (شكل قديم)
            tables = data.get("data")
            if not isinstance(tables, dict):
                tables = data.get("tables")
            if not isinstance(tables, dict):
                raise err(400, "invalid_field", "data مطلوبة (خريطة الجداول)")
            unknown_tables = sorted(set(tables) - set(SYNC_TABLES))
            if unknown_tables:
                raise err(400, "invalid_field", "جداول غير معروفة: " + ", ".join(unknown_tables))
            expected = body.get("checksum")
            if expected:
                blob = json.dumps(data, ensure_ascii=False, sort_keys=True)
                if hashlib.sha256(blob.encode("utf-8")).hexdigest() != expected:
                    raise err(409, "checksum_mismatch", "بصمة اللقطة لا تطابق البيانات")
            # تحقق مسبق من كل الصفوف قبل أي كتابة — لا حذف قبل التأكد
            prepared = {}
            for table, rows in tables.items():
                if not isinstance(rows, list):
                    raise err(400, "invalid_field", f"tables[{table}] يجب أن يكون قائمة")
                spec = SYNC_TABLES[table]
                clean = []
                for row in rows:
                    if not isinstance(row, dict):
                        raise err(400, "invalid_field", f"صف غير صالح في {table}")
                    unknown = sorted(set(row) - spec["cols"])
                    if unknown:
                        raise err(400, "invalid_field",
                                  f"أعمدة غير معروفة في {table}: {', '.join(unknown)}")
                    clean.append(self._sync_encode_row(table, row))
                prepared[table] = clean
            # ترتيب الإدراج في SYNC_TABLES ليس ترتيب التبعيات (expenses قبل
            # wallets مثلًا)، فنؤجل فحص المفاتيح الخارجية لآخر المعاملة.
            conn.execute("PRAGMA defer_foreign_keys = ON")
            counts = {}
            for table in reversed(list(SYNC_TABLES)):
                spec = SYNC_TABLES[table]
                if "family_via" in spec:
                    parent_table, parent_col = spec["family_via"]
                    conn.execute(
                        f"DELETE FROM {table} WHERE {parent_col} IN"
                        f" (SELECT id FROM {parent_table} WHERE family_id = ?)", (family_id,))
                elif "family_id" in spec["cols"]:
                    conn.execute(f"DELETE FROM {table} WHERE family_id = ?", (family_id,))
            for table in SYNC_TABLES:
                spec = SYNC_TABLES[table]
                rows = prepared.get(table, [])
                for row in rows:
                    if "family_id" in spec["cols"] and table != "families":
                        row["family_id"] = family_id
                    cols = [c for c in row if c in spec["cols"]]
                    conn.execute(
                        f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
                        tuple(row[c] for c in cols),
                    )
                counts[table] = len(rows)
            bid = new_id("bak-")
            conn.execute(
                "INSERT INTO backups (id, family_id, created_at, size, storage, checksum)"
                " VALUES (?, ?, ?, ?, 'restore', ?)",
                (bid, family_id, ref_ts(), 0, data.get("exportedAt") or ""),
            )
            conn.commit()
            self.send_json(200, {"restored": counts, "backupId": bid,
                                 "totalRows": sum(counts.values())})
        finally:
            conn.close()

    # ---------- خطوة 5: المزامنة (push/pull) ----------
    def _sync_row_out(self, table, row):
        """صف كامل كما يراه العميل — أعمدة JSON مفكوكة."""
        d = dict(row)
        for col in SYNC_TABLES[table]["json"]:
            v = d.get(col)
            if isinstance(v, str):
                try:
                    d[col] = json.loads(v)
                except ValueError:
                    pass
        return d

    def _sync_encode_row(self, table, data):
        """صف من العميل → قيم جاهزة للقاعدة — أعمدة JSON مشفّرة."""
        out = {}
        for col, v in data.items():
            if col in SYNC_TABLES[table]["json"]:
                if isinstance(v, str):
                    try:
                        parsed = json.loads(v)
                        if isinstance(parsed, (str, dict, list)):
                            v = parsed
                    except ValueError:
                        pass
                out[col] = json.dumps(v, ensure_ascii=False)
            else:
                out[col] = v
        return out

    def _sync_fetch_row(self, conn, family_id, table, row_id):
        """الصف الحالي (أو None) — مع التحقق أنه من هذه العائلة."""
        spec = SYNC_TABLES[table]
        pk = spec["pk"]
        if pk == "id":
            if "family_id" in spec["cols"]:
                row = conn.execute(
                    f"SELECT * FROM {table} WHERE id = ? AND family_id = ?", (row_id, family_id)
                ).fetchone()
            else:
                row = conn.execute(f"SELECT * FROM {table} WHERE id = ?", (row_id,)).fetchone()
        elif pk == "family_id":
            row = conn.execute(f"SELECT * FROM {table} WHERE family_id = ?", (family_id,)).fetchone()
        else:  # karat — gold_prices
            try:
                karat = int(row_id)
            except (TypeError, ValueError):
                return None
            row = conn.execute(
                f"SELECT * FROM {table} WHERE family_id = ? AND karat = ?", (family_id, karat)
            ).fetchone()
        if row is None:
            return None
        if "family_via" in spec:
            parent_table, parent_col = spec["family_via"]
            parent = conn.execute(
                f"SELECT family_id FROM {parent_table} WHERE id = ?", (row[parent_col],)
            ).fetchone()
            if parent is None or parent["family_id"] != family_id:
                return None
        return row

    def _sync_validate_data(self, conn, family_id, table, data, row_id):
        """حقول التغيير — أعمدة معروفة فقط + تطابق المعرفات + قيم التعدادات الثابتة."""
        spec = SYNC_TABLES[table]
        unknown = sorted(set(data) - spec["cols"])
        if unknown:
            raise err(400, "invalid_field", f"أعمدة غير معروفة في {table}: {', '.join(unknown)}")
        if "id" in data and str(data["id"]) != str(row_id):
            raise err(400, "invalid_field", "id في data يختلف عن id التغيير")
        if "family_id" in data and data["family_id"] != family_id:
            raise err(400, "invalid_field", "family_id في data يختلف عن العائلة")
        if spec["pk"] == "karat" and "karat" in data:
            try:
                if int(data["karat"]) != int(row_id):
                    raise err(400, "invalid_field", "karat في data يختلف عن id التغيير")
            except (TypeError, ValueError):
                raise err(400, "invalid_field", "karat عدد صحيح (21/18/24)")
        if table == "users":
            if "role" in data and data["role"] not in ROLES:
                raise err(400, "invalid_field", "role غير صالح")
            if "permissions" in data and data["permissions"] not in PERMISSIONS:
                raise err(400, "invalid_field", "permissions غير صالحة")
        if table == "obligations":
            if "type" in data and data["type"] not in OBLIGATION_KINDS:
                raise err(400, "invalid_field", "type التزام غير صالح")
            if "status" in data:
                status = data["status"]
                if status == "due":
                    data["status"] = "active"  # مرادف كما في PATCH خطوة 3
                elif status not in OBLIGATION_STATUSES:
                    raise err(400, "invalid_field", "status التزام غير صالح")
        if table == "expenses" and "category" in data and data["category"] not in CATEGORIES:
            raise err(400, "invalid_field", "category غير صالح")
        if table == "gold_transactions" and "type" in data and data["type"] not in ("buy", "sell"):
            raise err(400, "invalid_field", "type ذهب غير صالح (buy/sell)")
        if "family_via" in spec:
            parent_table, parent_col = spec["family_via"]
            parent_id = data.get(parent_col)
            if parent_id is None:
                raise err(400, "missing_field", f"{parent_col} مطلوب")
            parent = conn.execute(
                f"SELECT family_id FROM {parent_table} WHERE id = ?", (parent_id,)
            ).fetchone()
            if parent is None or parent["family_id"] != family_id:
                raise err(400, "invalid_field", f"{parent_col} غير موجود في هذه العائلة")

    # ---------- قرارات الكتابة في المزامنة ----------
    # الصلاحية الأول، والوجود بعدين: لو العكس، العضو يعرف الصف موجود ولا لأ من
    # فرق الرد (403 مقابل 404).
    def sync_write_decision(self, sess, is_father, table):
        """قرار الكتابة على مستوى الجدول — قبل أي قراءة للصف."""
        perm = SYNC_TABLES[table]["perm"]
        if perm == "father" and not is_father:
            return {"allow": False, "code": "forbidden", "message": "هذه العملية للأب فقط"}
        if perm == "kids-own" and not is_father and sess["user_id"] != "kids":
            return {"allow": False, "code": "forbidden", "message": "الطلبات للأولاد أو الأب"}
        return {"allow": True}

    def _sync_owner_decision(self, sess, is_father, table, server_row, data, deleted):
        """قرار الملكية — بعد ما نعرف الصف الحالي والبيانات الواردة."""
        if is_father:
            return {"allow": True}
        if table == "change_log":
            # سجل التغييرات دليل: صف عضو تاني مايتعدّلش ولا يتمسح.
            if server_row is not None and server_row["member_id"] != sess["user_id"]:
                return {"allow": False, "code": "forbidden",
                        "message": "سجل التغييرات بتاع عضو تاني — ممنوع"}
            return {"allow": True}
        if table == "expenses":
            # الملكية من الصف الموجود في القاعدة — مش من user_id الوارد.
            # لو الوارد اتقدّم على الصف، أي عضو يبعت تعديل على صف عضو تاني
            # ومعاه user_id بتاعه يعدّي الفحص ويعدّل صف غيره. الصف الجديد
            # بس هو اللي مالكه بيتقرا من البيانات (والافتراضي الحساب النشط).
            owner = server_row["user_id"] if server_row is not None else (data or {}).get("user_id")
            if owner is not None and owner != sess["user_id"]:
                return {"allow": False, "code": "forbidden", "message": "المصروف لصاحبه فقط"}
        elif table == "allowance_requests":
            owner = (data or {}).get("kid_user_id") if data else None
            if owner is None and server_row is not None:
                owner = server_row["kid_user_id"]
            if owner is not None and owner != "kids":
                return {"allow": False, "code": "forbidden", "message": "الولد يغيّر طلبه هو فقط"}
        return {"allow": True}

    def sync_log_attribution(self, conn, family_id, sess, data):
        """هوية كاتب سجل التغييرات وتاريخه — من السيرفر، مش من الجهاز.

        member_id/member_name/role من الجلسة، و`at` من ساعة السيرفر: تاريخ
        العميل مايتكتبش في السجل أبداً (كان بيسمح بسجل بتاريخ ٢٠٢٠).
        """
        who = conn.execute(
            "SELECT name, role FROM users WHERE id = ? AND family_id = ?",
            (sess["user_id"], family_id),
        ).fetchone()
        out = dict(data)
        out["member_id"] = sess["user_id"]
        out["member_name"] = (who["name"] if who else None) or sess["user_id"]
        out["role"] = (who["role"] if who else None) or "member"
        out["at"] = ts(now_utc())
        return out

    def _sync_log_witness(self, conn, family_id, sess, table, row_id, text):
        """شاهد على حذف صف مش موجود — عشان الحذف اليتيم مايفضلش صامت."""
        if not table or table not in SYNC_TABLES or not row_id:
            return
        ch_id = new_id("chg-")
        data = self.sync_log_attribution(conn, family_id, sess, {
            "id": ch_id, "family_id": family_id, "area": "sync", "text": text,
        })
        encoded = self._sync_encode_row("change_log", data)
        self._sync_insert_row(conn, family_id, "change_log", ch_id, encoded)
        self._sync_meta_upsert(conn, family_id, "change_log", ch_id, now_utc(), "server", False)

    def _sync_begin(self, conn):
        """معاملة صريحة للدفعة كلها — بدل الاعتماد على الـcommit الضمني."""
        if conn.isolation_level is not None:
            conn.isolation_level = None  # تحكّم يدوي كامل
        if not conn.in_transaction:
            conn.execute("BEGIN IMMEDIATE")

    def _sync_insert_row(self, conn, family_id, table, row_id, encoded):
        spec = SYNC_TABLES[table]
        data = dict(encoded)
        if spec["pk"] == "id":
            data.setdefault("id", row_id)
            if "family_id" in spec["cols"]:
                data.setdefault("family_id", family_id)
        elif spec["pk"] == "family_id":
            data["family_id"] = family_id
        else:  # karat
            data["family_id"] = family_id
            data["karat"] = int(row_id)
        cols = [c for c in data if c in spec["cols"]]
        conn.execute(
            f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({', '.join('?' for _ in cols)})",
            tuple(data[c] for c in cols),
        )
        if table == "change_log":
            self._prune_change_log(conn, family_id)

    # سجل التغييرات بيكبر بلا حد: كل تعديل بيضيف صف، وأي جهاز جديد بيسحب
    # التاريخ كله. بنسيب آخر CHANGE_LOG_KEEP صف لكل عيلة والباقي بيتشال.
    def _prune_change_log(self, conn, family_id):
        # بالعمر: أي صف أقدم من CHANGE_LOG_KEEP_DAYS يتشال.
        cutoff = ts(now_utc() - timedelta(days=CHANGE_LOG_KEEP_DAYS))
        conn.execute(
            "DELETE FROM change_log WHERE family_id = ? AND (at IS NULL OR at < ?)",
            (family_id, cutoff),
        )
        # بالعدد: آخر CHANGE_LOG_KEEP صف لكل عيلة والباقي بيتشال.
        conn.execute(
            "DELETE FROM change_log WHERE family_id = ? AND id NOT IN ("
            " SELECT id FROM change_log WHERE family_id = ? ORDER BY at DESC, id DESC LIMIT ?"
            ")",
            (family_id, family_id, CHANGE_LOG_KEEP),
        )

    def _sync_update_row(self, conn, family_id, table, row_id, encoded):
        """تحديث الأعمدة الواردة فقط (دمج — لا مسح لما لم يرسله العميل)."""
        spec = SYNC_TABLES[table]
        data = {c: v for c, v in encoded.items() if c in spec["cols"] and c not in ("id", "family_id", "karat")}
        if not data:
            return
        pk = spec["pk"]
        if pk == "id":
            where, params = "id = ?", (row_id,)
        elif pk == "family_id":
            where, params = "family_id = ?", (family_id,)
        else:
            where, params = "family_id = ? AND karat = ?", (family_id, int(row_id))
        conn.execute(
            f"UPDATE {table} SET {', '.join(c + ' = ?' for c in data)} WHERE {where}",
            tuple(data.values()) + params,
        )

    def _sync_delete_row(self, conn, family_id, table, row_id):
        pk = SYNC_TABLES[table]["pk"]
        if pk == "id":
            conn.execute(f"DELETE FROM {table} WHERE id = ?", (row_id,))
        elif pk == "family_id":
            conn.execute(f"DELETE FROM {table} WHERE family_id = ?", (family_id,))
        else:
            conn.execute(
                f"DELETE FROM {table} WHERE family_id = ? AND karat = ?", (family_id, int(row_id))
            )

    def _sync_meta_upsert(self, conn, family_id, table, row_id, updated_at, device_id, deleted):
        """إصدار المزامنة = وقت كتابة العميل (يفوق ما كتبه المحفز للتو في نفس المعاملة)."""
        conn.execute(
            "INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)"
            " VALUES (?,?,?,?,?,?) ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET"
            " updated_at = excluded.updated_at, device_id = excluded.device_id,"
            " deleted = excluded.deleted",
            (family_id, table, row_id, ts(updated_at), device_id, 1 if deleted else 0),
        )

    def _sync_apply_change(self, conn, family_id, sess, device_id, ch, is_father, applied, conflicts):
        if not isinstance(ch, dict):
            raise err(400, "invalid_field", "كل تغيير كائن")
        table = ch.get("table")
        if table not in SYNC_TABLES:
            raise err(400, "invalid_field", f"الجدول غير قابل للمزامنة: {table}")
        spec = SYNC_TABLES[table]
        row_id = ch.get("id")
        if not isinstance(row_id, str) or not row_id.strip():
            raise err(400, "missing_field", "id مطلوب لكل تغيير")
        row_id = row_id.strip()
        incoming_dt = parse_sync_ts(ch.get("updatedAt"))
        if incoming_dt is None:
            raise err(400, "missing_field", "updatedAt مطلوب لكل تغيير")
        # ساعة مقدّمة بتغلب السيرفر وتكتب فوق أحدث منه — بترفض، مش بتقلّم.
        if incoming_dt > now_utc() + timedelta(seconds=SYNC_CLOCK_SKEW_SECONDS):
            raise err(400, "clock_skew", "وقت التغيير أبعد من المسموح في المستقبل")
        deleted = ch.get("deleted", False)
        if not isinstance(deleted, bool):
            raise err(400, "invalid_field", "deleted منطقي (true/false)")
        if deleted and spec["pk"] in ("family_id", "karat"):
            raise err(400, "invalid_field", "السطر الوحيد (الإعدادات/الزكاة/الأسعار) لا يُحذف بالمزامنة")
        # ١) قرار الجدول قبل أي قراءة للصف.
        decision = self.sync_write_decision(sess, is_father, table)
        if not decision["allow"]:
            raise err(403, decision["code"], decision["message"])
        server_row = self._sync_fetch_row(conn, family_id, table, row_id)
        data = ch.get("data") if not deleted else None
        # ٢) قرار الملكية: صف حد تاني مايتعدّلش ولا يتمسح.
        decision = self._sync_owner_decision(sess, is_father, table, server_row, data, deleted)
        if not decision["allow"]:
            raise err(403, decision["code"], decision["message"])
        # ٣) حذف صف مش موجود: مرفوض والشاهد بيتكتب بعد تراجع الـSAVEPOINT.
        if deleted and server_row is None:
            raise err(404, "not_found", "الصف مش موجود — الحذف مااتطبقش")
        # الإصدار الحالي على السيرفر (المحفز يكتبه عند كل كتابة API أو مزامنة).
        meta = conn.execute(
            "SELECT updated_at FROM sync_meta WHERE family_id = ? AND table_name = ? AND row_id = ?",
            (family_id, table, row_id),
        ).fetchone()
        meta_dt = parse_sync_ts(meta["updated_at"]) if meta else None
        if meta_dt is not None and incoming_dt <= meta_dt:
            # تعارض: إصدار السيرفر أحدث — أو مساوٍ (التعادل يفوز فيه السيرفر).
            # الفائز يُحفَظ كاملاً والخاسر يُحفَظ كاملاً — لا حذف صامت أبداً.
            winner = self._sync_row_out(table, server_row) if server_row is not None else {"deleted": True}
            loser = {"deleted": True} if deleted else dict(data or {})
            cid = new_id("sc-")
            now = now_utc()
            conn.execute(
                "INSERT INTO sync_conflicts (id, family_id, table_name, row_id, device_id,"
                " winner_source, winner_json, loser_json, resolved_at)"
                " VALUES (?,?,?,?,?,?,?,?,?)",
                (cid, family_id, table, row_id, device_id, "server",
                 json.dumps(winner, ensure_ascii=False),
                 json.dumps(loser, ensure_ascii=False), ts(now)),
            )
            conflicts.append({
                "id": cid, "table": table, "rowId": row_id, "deviceId": device_id,
                "winnerSource": "server", "winner": winner, "loser": loser,
                "resolvedAt": iso_ts(now),
            })
            return
        # التطبيق (الفائز: العميل) — في معاملة واحدة؛ وأي خطأ يلغي الدفع كله.
        if deleted:
            if server_row is not None:
                self._sync_delete_row(conn, family_id, table, row_id)
            action = "delete"
        else:
            if not isinstance(data, dict):
                raise err(400, "missing_field", "data كائن مطلوب (إلا للحذف)")
            if table == "expenses":
                data = dict(data)
                if server_row is not None:
                    # مالك صف موجود مايتغيّرش من المزامنة: أي user_id وارد
                    # بيتثبت على مالك الصف في القاعدة (الإسناد وقت الإنشاء بس).
                    data["user_id"] = server_row["user_id"]
                elif not data.get("user_id"):
                    data["user_id"] = sess["user_id"]  # المالك هو الحساب النشط
            # سجل التغييرات دليل، والدليل مايتكتبش باسم حد تاني: هوية الكاتب
            # بتتاخد من الجلسة دايمًا — مش من البيانات اللي الجهاز بيبعتها.
            # (من غير كده أي عضو يقدر يكتب صف باسم الأب.)
            if table == "change_log":
                # الهوية والتاريخ من السيرفر — مش من البيانات اللي الجهاز بيبعتها.
                data = self.sync_log_attribution(conn, family_id, sess, data)
            self._sync_validate_data(conn, family_id, table, data, row_id)
            encoded = self._sync_encode_row(table, data)
            if server_row is None:
                self._sync_insert_row(conn, family_id, table, row_id, encoded)
                action = "insert"
            else:
                self._sync_update_row(conn, family_id, table, row_id, encoded)
                action = "update"
        self._sync_meta_upsert(conn, family_id, table, row_id, incoming_dt, device_id, deleted)
        applied.append({"table": table, "id": row_id, "action": action})

    def sync_push(self, family_id):
        _token, sess = self.session()
        body = self.read_body()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            device_id = body.get("deviceId")
            if not isinstance(device_id, str) or not device_id.strip():
                raise err(400, "missing_field", "deviceId مطلوب (معرف الجهاز)")
            device_id = device_id.strip()
            changes = body.get("changes")
            if not isinstance(changes, list):
                raise err(400, "missing_field", "changes قائمة مطلوبة")
            is_father = self.perm_of(conn, sess) == "all"
            applied, conflicts, rejected = [], [], []
            # الدفعة كلها في معاملة واحدة، وكل صف في SAVEPOINT: الصف المرفوض
            # بيرجع لوحده من غير ما يمسح اللي قبله، وأي خطأ غير متوقع بيلغي الدفعة.
            self._sync_begin(conn)
            for ch in changes:
                conn.execute("SAVEPOINT push_row")
                try:
                    self._sync_apply_change(conn, family_id, sess, device_id, ch, is_father, applied, conflicts)
                    conn.execute("RELEASE push_row")
                except ApiError as e:
                    conn.execute("ROLLBACK TO push_row")
                    conn.execute("RELEASE push_row")
                    if e.status not in (400, 403, 404):
                        raise
                    table = ch.get("table") if isinstance(ch, dict) else None
                    row_id = ch.get("id") if isinstance(ch, dict) else None
                    if e.code == "not_found":
                        # شاهد الحذف اليتيم — بره الـSAVEPOINT اللي اترجع.
                        self._sync_log_witness(conn, family_id, sess, table, row_id,
                                               f"محاولة حذف صف مش موجود: {table}/{row_id}")
                    rejected.append({
                        "table": table,
                        "id": row_id,
                        "status": e.status,
                        "code": e.code,
                        "message": e.message,
                    })
                except sqlite3.IntegrityError:
                    conn.execute("ROLLBACK TO push_row")
                    conn.execute("RELEASE push_row")
                    rejected.append({
                        "table": ch.get("table") if isinstance(ch, dict) else None,
                        "id": ch.get("id") if isinstance(ch, dict) else None,
                        "status": 400,
                        "code": "invalid_reference",
                        "message": "مرجع غير موجود (مفتاح خارجي) — الصف ده ماتطبقش",
                    })
            conn.commit()
            self.send_json(200, {"applied": applied, "conflicts": conflicts, "rejected": rejected,
                                 "serverTime": iso_ts_ms(now_utc())})
        finally:
            conn.close()

    def _sync_pull_visible(self, conn, family_id, sess, is_father, table, row_id, row, deleted):
        """هل يرى الحساب النشط هذا الصف في السحب؟ — مطابقة لرؤية الخطوات 2–4."""
        if is_father:
            return True
        perm = self.perm_of(conn, sess)
        if perm == "envelope":
            # الأولاد: طلباتهم فقط + الإعدادات (تُصفَّى بياناتها في السحب).
            return table in ("allowance_requests", "family_settings")
        # الأم (shared):
        if deleted and table == "obligations":
            # شاهد حذف التزام لا يصل للأم: معرّف الالتزام وحده قد يكشف ديناً خاصاً.
            return False
        if row is None:
            return True
        if table == "obligations" and row["private"]:
            return False
        if table == "freed_money" and row["obligation_id"]:
            priv = conn.execute(
                "SELECT private FROM obligations WHERE id = ?", (row["obligation_id"],)
            ).fetchone()
            if priv is not None and priv["private"]:
                return False
        if table == "notifications" and row["user_id"] not in (None, sess["user_id"]):
            return False
        return True

    def sync_pull(self, family_id):
        _token, sess = self.session()
        body = self.read_body()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            since = body.get("since")
            since_dt = parse_sync_ts(since) if since is not None else datetime(1970, 1, 1, tzinfo=timezone.utc)
            # بمللي ثانية — لا تقطيع للثواني: تقطيع since كان يعيد صفوف البذرة
            # المكتوبة في نفس الثانية (رأيناها في اختبار خطوة 5).
            since_s = ts_ms(since_dt)
            is_father = self.perm_of(conn, sess) == "all"
            meta_rows = conn.execute(
                "SELECT table_name, row_id, updated_at, deleted FROM sync_meta"
                " WHERE family_id = ? AND updated_at > ?"
                " ORDER BY updated_at, table_name, row_id",
                (family_id, since_s),
            ).fetchall()
            changes = []
            for m in meta_rows:
                table, row_id = m["table_name"], m["row_id"]
                if table not in SYNC_TABLES:
                    continue
                deleted = bool(m["deleted"])
                row = None if deleted else self._sync_fetch_row(conn, family_id, table, row_id)
                if not deleted and row is None:
                    continue
                if not self._sync_pull_visible(conn, family_id, sess, is_father, table, row_id, row, deleted):
                    continue
                data = None
                if not deleted:
                    data = self._sync_row_out(table, row)
                    if table == "family_settings" and not is_father:
                        # الأولاد يرون من الإعدادات ظرفهم فقط.
                        data = {"family_id": data.get("family_id"),
                                "kids_envelope_weekly": data.get("kids_envelope_weekly")}
                changes.append({
                    "table": table, "id": row_id, "data": data,
                    "updatedAt": iso_ts(parse_sync_ts(m["updated_at"])), "deleted": deleted,
                })
            self.send_json(200, {"changes": changes, "serverTime": iso_ts_ms(now_utc()), "count": len(changes)})
        finally:
            conn.close()

    def sync_conflicts_list(self, family_id):
        _token, sess = self.session()
        conn = self.connect()
        try:
            self.family_or_404(conn, family_id)
            self.require_family(family_id, sess)
            self.require_father(conn, sess)
            rows = conn.execute(
                "SELECT * FROM sync_conflicts WHERE family_id = ? ORDER BY resolved_at DESC, rowid DESC",
                (family_id,),
            ).fetchall()
            out = []
            for r in rows:
                out.append({
                    "id": r["id"], "table": r["table_name"], "rowId": r["row_id"],
                    "deviceId": r["device_id"], "winnerSource": r["winner_source"],
                    "winner": json.loads(r["winner_json"]) if r["winner_json"] else None,
                    "loser": json.loads(r["loser_json"]) if r["loser_json"] else None,
                    "resolvedAt": iso_ts(parse_sync_ts(r["resolved_at"])),
                })
            self.send_json(200, {"conflicts": out, "count": len(out)})
        finally:
            conn.close()

def main():
    here = __file__.rsplit("/", 1)[0]
    parser = argparse.ArgumentParser(description="idea07 backend — P3-1 step 2 (local dev only)")
    parser.add_argument("--db", default=f"{here}/dev/dev.db")
    parser.add_argument("--port", type=int, default=8124)
    parser.add_argument("--host", default="127.0.0.1")
    args = parser.parse_args()
    Handler.db_path = args.db
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"listening on {args.host}:{server.server_address[1]}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()

