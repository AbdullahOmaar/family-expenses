-- ============================================================
-- مصاريف العيلة والفواتير — بذرة العرض (P3-1 خطوة 1)
-- المصدر: files/idea07-frontend-v1/data.js (SEED) — main @ f05a36f — كما هي، بلا إعادة حساب.
-- الأرقام المعتمدة: راتب 25,000 / محجوز 14,350 / متاح أسبوعي 2,400 / ظرف أولاد 300.
-- بلا بيانات حقيقية — بيانات عرض تجريبية فقط (بوابة خطوة 1).
-- قواعد التحويل (موثقة هنا — الترحيل الكامل في P3-3 عبر parseDue):
--   - تواريخ الاستحقاق العربية ← تواريخ ميلادية حقيقية (سنة 2026):
--     «1 ديسمبر» ← 2026-12-01؛ «10 ديسمبر» ← 2026-12-10؛ «3 ديسمبر» ← 2026-12-03؛
--     «5 ديسمبر» ← 2026-12-05؛ «30 نوفمبر» ← 2026-11-30؛ «28 نوفمبر» ← 2026-11-28؛
--     «2 ديسمبر» ← 2026-12-02؛ «15 ديسمبر» ← 2026-12-15.
--   - «مدفوعة»/«مدفوع» (بلا تاريخ) ← due_date NULL؛ و«يتجدد 5 ديسمبر» ← 2026-12-05.
--   - due_day = يوم الاستحقاق من الشهر للالتزامات الدورية؛ وNULL لغير الدورية.
--   - status: due ← active؛ وpaid ← paid (مطابقة التصميم §3).
--   - progress مخزَّن كما هو (66/30/92/50) — لا يُعاد حسابه عند العرض.
--   - family_id للعرض: 'fam-1' — اسم العائلة من مثال التصميم («عيلة أبو كريم»).
--   - current_turn_user_id للجمعية = 'father' (الدور الأول أبو كريم)؛ وباقي الأعضاء خارج العائلة (user_id NULL).
-- ============================================================

PRAGMA foreign_keys = ON;

INSERT INTO families (id, name, created_at) VALUES
  ('fam-1', 'عيلة أبو كريم', '2026-11-25 00:00:00');

INSERT INTO users (id, family_id, name, role, permissions, income, allowance_weekly, note, pin_hash, created_at) VALUES
  ('father', 'fam-1', 'أبو كريم', 'father', '"all"', 25000, 0, 'الأب — يرى كل شيء ويدير الحسابات', NULL, '2026-11-25 00:00:00'),
  ('mother', 'fam-1', 'أم كريم', 'mother', '"shared"', 0, 0, 'الأم — ترى المشترك فقط', NULL, '2026-11-25 00:00:00'),
  ('kids', 'fam-1', 'سارة وكريم', 'kids', '"envelope"', 0, 300, 'الأولاد — ظرف المصروف فقط', NULL, '2026-11-25 00:00:00');

INSERT INTO wallets (id, family_id, name, balance, created_at) VALUES
  ('wallet-cash', 'fam-1', 'كاش', 2000, '2026-11-25 00:00:00'),
  ('wallet-bank', 'fam-1', 'بنك', 6000, '2026-11-25 00:00:00'),
  ('wallet-ewallet', 'fam-1', 'محفظة إلكترونية', 2650, '2026-11-25 00:00:00');

INSERT INTO family_settings (family_id, salary, reserved, weekly_base, current_month, greeting, currency, language, budget_warn_pct, reminder_days, payday, onboarded, whatsapp_number, whatsapp_group, kids_envelope_weekly, last_wallet_id, pin_hash, pin_failures, pin_locked_until) VALUES
  ('fam-1', 25000, 14350, 2400, 'نوفمبر 2026', 'أهلًا، أبو كريم', 'جنيه', 'ar', 80, '[7,3,1]', 25, 0, '', '', 300, 'wallet-cash', NULL, 0, NULL);

-- الالتزامات الـ14 (amount: قسط/مدرسة = شهري؛ فاتورة/اشتراك/إيجار = دوري؛ جمعية = الدور؛ دين = الكلي)
INSERT INTO obligations (id, family_id, user_id, type, title, amount, entity, due_date, due_day, frequency, start_date, end_date, paid_count, total_count, progress, status, auto_renew, cycle_month, rolled_over, private, interest_rate, icon, details, created_at) VALUES
  ('fridge', 'fam-1', 'father', 'installment', 'قسط التلاجة', 1200, 'ValU', '2026-12-01', NULL, 'monthly', NULL, NULL, 8, 12, 66, 'active', 0, NULL, 0, 0, NULL, 'fridge', '{}', '2026-11-25 00:00:00'),
  ('mobile', 'fam-1', 'father', 'installment', 'قسط الموبايل', 900, 'Contact', '2026-12-10', NULL, 'monthly', NULL, NULL, 3, 10, 30, 'active', 0, NULL, 0, 0, NULL, 'phone', '{}', '2026-11-25 00:00:00'),
  ('washer', 'fam-1', 'father', 'installment', 'قسط الغسالة', 750, 'محل', '2026-12-03', NULL, 'monthly', NULL, NULL, 11, 12, 92, 'active', 0, NULL, 0, 0, NULL, 'washer', '{"last":true}', '2026-11-25 00:00:00'),
  ('school', 'fam-1', 'father', 'school', 'قسط المدرسة', 3500, NULL, '2026-12-05', NULL, 'monthly', NULL, NULL, 2, 4, 50, 'active', 0, NULL, 0, 0, NULL, 'school', '{"child":"سارة","term":"القسط الثاني","bus":"—","uniform":"—"}', '2026-11-25 00:00:00'),
  ('water', 'fam-1', 'father', 'bill', 'المياه', 120, 'شركة المياه', '2026-11-30', 30, 'monthly', NULL, NULL, 0, 0, NULL, 'active', 1, '2026-11', 0, 0, NULL, 'drop', '{}', '2026-11-25 00:00:00'),
  ('elec', 'fam-1', 'father', 'bill', 'الكهرباء', 850, 'شركة الكهرباء', '2026-11-28', 28, 'monthly', NULL, NULL, 0, 0, NULL, 'active', 1, '2026-11', 0, 0, NULL, 'bolt', '{}', '2026-11-25 00:00:00'),
  ('internet', 'fam-1', 'father', 'bill', 'الإنترنت', 400, 'شركة الإنترنت', '2026-12-02', 2, 'monthly', NULL, NULL, 0, 0, NULL, 'active', 1, '2026-12', 0, 0, NULL, 'wifi', '{}', '2026-11-25 00:00:00'),
  ('gas', 'fam-1', 'father', 'bill', 'الغاز', 95, 'شركة الغاز', NULL, NULL, 'monthly', NULL, NULL, 0, 0, NULL, 'paid', 0, NULL, 0, 0, NULL, 'flame', '{}', '2026-11-25 00:00:00'),
  ('landline', 'fam-1', 'father', 'bill', 'التليفون الأرضي', 180, 'شركة التليفون', NULL, NULL, 'monthly', NULL, NULL, 0, 0, NULL, 'paid', 0, NULL, 0, 0, NULL, 'phone', '{}', '2026-11-25 00:00:00'),
  ('streaming', 'fam-1', 'father', 'bill', 'اشتراك منصة مشاهدة', 250, 'المنصة', '2026-12-05', 5, 'monthly', NULL, NULL, 0, 0, NULL, 'active', 1, '2026-12', 0, 0, NULL, 'play', '{}', '2026-11-25 00:00:00'),
  ('club', 'fam-1', 'father', 'subscription', 'اشتراك النادي', 600, 'النادي', NULL, NULL, 'monthly', NULL, NULL, 0, 0, NULL, 'paid', 0, NULL, 0, 0, NULL, 'flag', '{"renewal":"شهري","alertBefore":true}', '2026-11-25 00:00:00'),
  ('gamaya', 'fam-1', 'father', 'gamaya', 'جمعية العيلة', 2000, NULL, '2026-12-15', 15, 'monthly', NULL, NULL, 0, 0, NULL, 'active', 0, NULL, 0, 0, NULL, 'users', '{"round":2000,"turn":"15 ديسمبر","received":false}', '2026-11-25 00:00:00'),
  ('debt1', 'fam-1', 'father', 'debt', 'سلفة', 1500, NULL, '2026-12-10', NULL, 'monthly', NULL, NULL, 0, 0, NULL, 'active', 0, NULL, 0, 1, NULL, 'wallet', '{"toWhom":"أخي","repay":"10 ديسمبر"}', '2026-11-25 00:00:00'),
  ('rent', 'fam-1', 'father', 'rent', 'إيجار الشقة', 3000, NULL, '2026-12-01', 1, 'monthly', NULL, NULL, 0, 0, NULL, 'active', 1, '2026-12', 0, 0, NULL, 'home', '{}', '2026-11-25 00:00:00');

-- الجمعية: جولة واحدة + 5 أعضاء (payouts وturnLog فارغان في البذرة)
INSERT INTO gameya_rounds (id, family_id, obligation_id, name, monthly_amount, current_turn_user_id, turn_month, status) VALUES
  ('gamaya-round-1', 'fam-1', 'gamaya', 'جمعية العيلة', 2000, 'father', '2026-12', 'active');

INSERT INTO gameya_members (id, round_id, user_id, member_name, turn_order, paid_this_month) VALUES
  ('gamaya-m1', 'gamaya-round-1', 'father', 'أبو كريم', 1, 0),
  ('gamaya-m2', 'gamaya-round-1', NULL, 'عم محمد', 2, 0),
  ('gamaya-m3', 'gamaya-round-1', NULL, 'خال أحمد', 3, 0),
  ('gamaya-m4', 'gamaya-round-1', NULL, 'جارنا سعيد', 4, 0),
  ('gamaya-m5', 'gamaya-round-1', NULL, 'صاحبي محمود', 5, 0);

-- الميزانيات الست (0 = بلا حد — لا صفر هنا)
INSERT INTO budgets (id, family_id, category, monthly_limit, created_at) VALUES
  ('budget-food', 'fam-1', 'أكل وشرب', 2000, '2026-11-25 00:00:00'),
  ('budget-transport', 'fam-1', 'مواصلات', 800, '2026-11-25 00:00:00'),
  ('budget-home', 'fam-1', 'بيت', 1500, '2026-11-25 00:00:00'),
  ('budget-school', 'fam-1', 'مدارس', 1000, '2026-11-25 00:00:00'),
  ('budget-health', 'fam-1', 'صحة', 500, '2026-11-25 00:00:00'),
  ('budget-fun', 'fam-1', 'ترفيه', 600, '2026-11-25 00:00:00');

-- هدف ادخار واحد (عمرة — 5,000 من 50,000 — نشط)
INSERT INTO goals (id, family_id, user_id, name, target, current, target_date, status, note, created_at) VALUES
  ('goal-umrah', 'fam-1', NULL, 'عمرة', 50000, 5000, 'يونيو 2027', 'active', 'هدف تجريبي — قابل للتعديل والحذف', '2026-11-25 00:00:00');

-- الذهب: أسعار يدوية + قطعة + معاملة شراء واحدة
INSERT INTO gold_prices (family_id, karat, price_per_gram, updated_at) VALUES
  ('fam-1', 21, 4000, '2026-11-25 00:00:00'),
  ('fam-1', 18, 3428, '2026-11-25 00:00:00'),
  ('fam-1', 24, 4571, '2026-11-25 00:00:00');

INSERT INTO gold_holdings (id, family_id, name, karat, grams, price_per_gram, excluded_from_zakat, created_at) VALUES
  ('gold-1', 'fam-1', 'غوايش', 21, 10, 4000, 0, '2026-11-25 00:00:00');

INSERT INTO gold_transactions (id, family_id, holding_id, type, name, karat, grams, price_per_gram, date, note) VALUES
  ('gold-tx-1', 'fam-1', 'gold-1', 'buy', 'غوايش', 21, 10, 4000, '2026-11-01', NULL);

-- الشهر الماضي (أكتوبر 2026 — 13,900)
INSERT INTO monthly_summaries (family_id, month, total, created_at) VALUES
  ('fam-1', '2026-10', 13900, '2026-11-25 00:00:00');

-- الزكاة (مدخر 0 — نصاب افتراضي — بلا حول مدخل — بلا دفعات)
INSERT INTO zakat (family_id, saved_money, nisab, haul_date, first_nisab_date, created_at) VALUES
  ('fam-1', 0, NULL, NULL, NULL, '2026-11-25 00:00:00');

-- خطة سداد الديون (كرة الثلج — بلا تبديلات في البذرة)
INSERT INTO debt_plans (family_id, method, created_at) VALUES
  ('fam-1', 'snowball', '2026-11-25 00:00:00');

-- الجداول الفارغة عمداً في البذرة: expenses, incomes, installments, obligation_renewals,
-- wallet_transfers, receivables, receivable_receipts, gameya_payouts, gameya_turn_log,
-- seasonal_plans, allowance_requests, notifications, sms_log, zakat_payments,
-- debt_plan_overrides, freed_money, backups — بلا صفوف.

