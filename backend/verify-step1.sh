#!/usr/bin/env bash
# ============================================================
# P3-1 خطوة 1 — التحقق: إنشاء المخطط على قاعدة تطوير محلية (SQLite)
# يعيد بناء dev/dev.db من الصفر: schema.sql + seed.sql — ثم يتحقق:
#   1) كل الجداول الـ34 موجودة؛ 2) المفاتيح الخارجية معلنة (57) ومفعّلة
#      (إدخال بمفتاح خاطئ يفشل؛ وسلسلة صحيحة تنجح)؛ 3) بلا مخالفات FK؛
#   4) البيانات التجريبية كما هي (25,000 / 14,350 / 10,650 + المشتقات).
#   5) محفزات المزامنة الـ72 موجودة (خطوة 5 — ملء فجوة التصميم).
# بلا بيانات حقيقية — بذرة عرض فقط. قاعدة التطوير ملف محلي (dev/) — لا تُحفظ في git.
# التشغيل: ./verify-step1.sh — يخرج 1 عند أي فشل.
# ملاحظة: العدد كان 32 جدولاً / 55 مفتاحاً حتى خطوة 4؛ وخطوة 5 أضافت
# جدولَي المزامنة (sync_meta + sync_conflicts) — انظر README «ما تحقق في خطوة 5».
# ============================================================
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
DB="$DIR/dev/dev.db"
mkdir -p "$DIR/dev"
rm -f "$DB"

PASS=0
FAIL=0
check() { # check <name> <actual> <expected>
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "  PASS $1";
  else FAIL=$((FAIL+1)); echo "  FAIL $1 — got [$2] expected [$3]"; fi
}
sql() { sqlite3 -noheader -list "$DB" "$1"; }

sqlite3 "$DB" < "$DIR/schema.sql" || { echo "FAIL schema.sql did not apply"; exit 1; }
{ echo "PRAGMA foreign_keys = ON;"; cat "$DIR/seed.sql"; } | sqlite3 "$DB" || { echo "FAIL seed.sql did not apply"; exit 1; }
echo "== schema applied + seed applied =="

# 1) الجداول الـ34
check "tables count = 34" "$(sql "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';")" "34"
for t in families family_settings users incomes obligations installments obligation_renewals expenses wallets wallet_transfers budgets goals gold_holdings gold_prices gold_transactions receivables receivable_receipts gameya_rounds gameya_members gameya_payouts gameya_turn_log seasonal_plans allowance_requests notifications sms_log zakat zakat_payments debt_plans debt_plan_overrides freed_money monthly_summaries backups sync_meta sync_conflicts; do
  check "table exists: $t" "$(sql "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='$t';")" "1"
done

# 2) المفاتيح الخارجية: 57 معلنة في المخطط
FK_TOTAL=$(sql "SELECT SUM(n) FROM (SELECT COUNT(*) AS n FROM pragma_foreign_key_list('families') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('family_settings') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('users') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('incomes') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('obligations') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('installments') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('obligation_renewals') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('expenses') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('wallets') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('wallet_transfers') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('budgets') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('goals') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('gold_holdings') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('gold_prices') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('gold_transactions') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('receivables') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('receivable_receipts') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('gameya_rounds') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('gameya_members') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('gameya_payouts') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('gameya_turn_log') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('seasonal_plans') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('allowance_requests') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('notifications') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('sms_log') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('zakat') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('zakat_payments') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('debt_plans') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('debt_plan_overrides') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('freed_money') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('monthly_summaries') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('backups') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('sync_meta') UNION ALL SELECT COUNT(*) FROM pragma_foreign_key_list('sync_conflicts'));")
check "foreign keys declared = 57" "$FK_TOTAL" "57"
check "foreign_key_check = no violations" "$(sql "PRAGMA foreign_key_check;" | wc -l | tr -d ' ')" "0"
check "sync triggers = 72" "$(sql "SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'sync_meta_%';")" "72"

# 2-أ) فرض المفاتيح: إدخال بمفتاح خاطئ يفشل
BAD_OUT=$(sqlite3 "$DB" "PRAGMA foreign_keys = ON; INSERT INTO expenses (id, family_id, user_id, wallet_id, category, amount, date, source) VALUES ('fk-bad', 'nope', 'father', 'wallet-cash', 'بيت', 100, '2026-11-25', 'manual');" 2>&1)
case "$BAD_OUT" in *"FOREIGN KEY constraint failed"*) check "FK enforcement: bad family_id rejected" "rejected" "rejected";; *) check "FK enforcement: bad family_id rejected" "$BAD_OUT" "rejected";; esac
# 2-ب) سلسلة صحيحة تنجح ثم تُحذف
GOOD_OUT=$(sqlite3 "$DB" "PRAGMA foreign_keys = ON; INSERT INTO expenses (id, family_id, user_id, wallet_id, category, amount, date, source) VALUES ('fk-ok', 'fam-1', 'father', 'wallet-cash', 'بيت', 100, '2026-11-25', 'manual'); SELECT COUNT(*) FROM expenses WHERE id='fk-ok'; DELETE FROM expenses WHERE id='fk-ok';" 2>&1)
check "FK enforcement: valid chain inserts" "$(echo "$GOOD_OUT" | tr -d ' ')" "1"

# 3) البيانات التجريبية كما هي
check "salary 25,000" "$(sql "SELECT salary FROM family_settings WHERE family_id='fam-1';")" "25000"
check "reserved 14,350" "$(sql "SELECT reserved FROM family_settings WHERE family_id='fam-1';")" "14350"
check "remaining = salary - reserved = 10,650" "$(sql "SELECT salary - reserved FROM family_settings WHERE family_id='fam-1';")" "10650"
check "weekly_base 2,400" "$(sql "SELECT weekly_base FROM family_settings WHERE family_id='fam-1';")" "2400"
check "wallets sum 10,650" "$(sql "SELECT SUM(balance) FROM wallets;")" "10650"
check "installments monthly 6,350" "$(sql "SELECT SUM(amount) FROM obligations WHERE type IN ('installment','school');")" "6350"
check "installments remaining 18,850" "$(sql "SELECT SUM((total_count - paid_count) * amount) FROM obligations WHERE type IN ('installment','school');")" "18850"
check "bills total 1,895" "$(sql "SELECT SUM(amount) FROM obligations WHERE type='bill';")" "1895"
check "bills paid 275" "$(sql "SELECT SUM(amount) FROM obligations WHERE type='bill' AND status='paid';")" "275"
check "bills remaining 1,620" "$(sql "SELECT SUM(amount) FROM obligations WHERE type='bill' AND status='active';")" "1620"
check "progress fridge 66" "$(sql "SELECT progress FROM obligations WHERE id='fridge';")" "66"
check "progress mobile 30" "$(sql "SELECT progress FROM obligations WHERE id='mobile';")" "30"
check "progress washer 92" "$(sql "SELECT progress FROM obligations WHERE id='washer';")" "92"
check "progress school 50" "$(sql "SELECT progress FROM obligations WHERE id='school';")" "50"
check "gold total 40,000" "$(sql "SELECT CAST(SUM(grams * price_per_gram) AS INTEGER) FROM gold_holdings;")" "40000"
check "report-equivalent total 15,345" "$(sql "SELECT (SELECT SUM(amount) FROM obligations WHERE type IN ('installment','school')) + (SELECT SUM(amount) FROM obligations WHERE type='bill') + (SELECT amount FROM obligations WHERE id='club') + (SELECT amount FROM obligations WHERE id='rent') + (SELECT amount FROM obligations WHERE id='gamaya') + (SELECT amount FROM obligations WHERE id='debt1');")" "15345"
check "last month Oct 2026 = 13,900" "$(sql "SELECT total FROM monthly_summaries WHERE month='2026-10';")" "13900"
check "obligations count 14" "$(sql "SELECT COUNT(*) FROM obligations;")" "14"
check "users count 3" "$(sql "SELECT COUNT(*) FROM users;")" "3"
check "budgets count 6" "$(sql "SELECT COUNT(*) FROM budgets;")" "6"
check "gameya members 5" "$(sql "SELECT COUNT(*) FROM gameya_members;")" "5"
check "gold prices 3" "$(sql "SELECT COUNT(*) FROM gold_prices;")" "3"
check "expenses empty (seed)" "$(sql "SELECT COUNT(*) FROM expenses;")" "0"
check "receivables empty (seed)" "$(sql "SELECT COUNT(*) FROM receivables;")" "0"
check "seasonal empty (seed)" "$(sql "SELECT COUNT(*) FROM seasonal_plans;")" "0"
check "requests empty (seed)" "$(sql "SELECT COUNT(*) FROM allowance_requests;")" "0"
check "freed empty (seed)" "$(sql "SELECT COUNT(*) FROM freed_money;")" "0"
check "sms_log empty (seed)" "$(sql "SELECT COUNT(*) FROM sms_log;")" "0"
check "debt1 private = 1" "$(sql "SELECT private FROM obligations WHERE id='debt1';")" "1"
check "zakat saved 0" "$(sql "SELECT saved_money FROM zakat WHERE family_id='fam-1';")" "0"

echo ""
echo "VERIFY STEP 1: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ] || exit 1

