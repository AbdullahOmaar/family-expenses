-- ============================================================
-- مصاريف العيلة والفواتير — مخطط قاعدة البيانات — لهجة Postgres
-- **مسودة للمراجعة فقط — لم تُطبَّق على أي قاعدة — بلا توفير.**
-- المصدر: schema.sql على main @ 02d648f (P3-1 خطوة 1 + خطوة 5)
--   — 34 جدولاً (32 من تصميم P2-11 المعتمد + sync_meta + sync_conflicts)
--   — 57 مفتاحاً أجنبياً — 72 محفز مزامنة.
-- الهدف: Neon Postgres (Free) — بيئة تطوير فقط، بلا بيانات حقيقية.
--
-- قرارات الترجمة (Postgres) — مثبَّتة هنا لا في مكان آخر:
--   1. سطر `PRAGMA foreign_keys = ON;` محذوف — Postgres يفرض المفاتيح
--      الخارجية افتراضياً، ولا توجد PRAGMA في Postgres.
--   2. BOOLEAN في التصميم ← BOOLEAN أصلي (11 عموداً — انظر أدناه)؛
--      أما SQLite فكانت تترجمها INTEGER (0/1) لعدم وجود نوع منطقي.
--   3. JSON في التصميم ← JSONB أصلي (3 أعمدة: family_settings.reminder_days
--      وusers.permissions وobligations.details)؛ أما SQLite فكانت TEXT.
--   4. sync_meta.deleted يبقى INTEGER (0/1) كما في schema.sql — فهو إضافة
--      خطوة 5 لا عمود BOOLEAN في التصميم؛ وsync_meta.updated_at يبقى
--      TIMESTAMP كما هو معلَن (السلسلة النصية تُحوَّل عند الإدخال).
--   5. المحفزات الـ72: صيغة SQLite (`CREATE TRIGGER ... BEGIN ... END`)
--      لا تعمل في Postgres — أُعيدت كتابتها 24 دالة plpgsql (دالة لكل جدول
--      قابلة للمزامنة، تتفرع على TG_OP) + 72 جملة CREATE TRIGGER تناديها.
--      منطق كل محفز كما هو: إدخال/تحديث ← NEW مع deleted=0؛ وحذف ← OLD
--      مع deleted=1؛ وupsert على (family_id, table_name, row_id).
--   6. التوقيت: `strftime('%Y-%m-%d %H:%M:%f', 'now')` في SQLite ←
--      `to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS')` في Postgres
--      — نفس الصيغة النصية بدقة الميلي ثانية التي يتوقعها السيرفر
--      (parse_sync_ts)؛ وclock_timestamp() (لا now()) لأنها وقت التنفيذ
--      الفعلي لكل كتابة — كما يفعل 'now' في SQLite.
--   7. المفاتيح الخارجية REFERENCES كما في التصميم؛ وبلا ON DELETE CASCADE —
--      التصميم يقول «مع ON DELETE CASCADE حيث يُذكر» ولم يُذكر في أي جدول.
--   8. بلا قيم افتراضية — البذرة (seed.sql) تورد كل قيمة صراحةً (بعد حذف
--      سطر PRAGMA الوحيد فيها — سطر 19 — فإدخالاتها صالحة كما هي).
--   9. TEXT / INTEGER / REAL / DATE / TIMESTAMP كما في التصميم.
-- قائمة المراجعة جدولاً جدولاً مقابل schema.sql:
--   hidden_files/schema-postgres-review.md
-- ============================================================

CREATE TABLE families (
  id TEXT PRIMARY KEY,
  name TEXT,
  created_at TIMESTAMP
);

CREATE TABLE family_settings (
  family_id TEXT PRIMARY KEY REFERENCES families(id),
  salary INTEGER,
  reserved INTEGER,
  weekly_base INTEGER,
  current_month TEXT,
  greeting TEXT,
  currency TEXT,
  language TEXT,
  budget_warn_pct INTEGER,
  reminder_days JSONB, -- JSON: [7,3,1]
  payday INTEGER,
  onboarded BOOLEAN, -- BOOLEAN
  whatsapp_number TEXT,
  whatsapp_group TEXT,
  kids_envelope_weekly INTEGER,
  last_wallet_id TEXT REFERENCES wallets(id),
  permissions JSONB, -- مصفوفة صلاحيات التعديل (0039)
  pin_hash TEXT,
  pin_failures INTEGER,
  pin_locked_until TIMESTAMP
);

-- سجل التغييرات (0039)
CREATE TABLE change_log (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  at TEXT,
  member_id TEXT,
  member_name TEXT,
  role TEXT,
  area TEXT,
  text TEXT
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  name TEXT,
  role TEXT,
  permissions JSONB, -- JSON: all/shared/envelope
  income INTEGER,
  allowance_weekly INTEGER,
  note TEXT,
  pin_hash TEXT,
  created_at TIMESTAMP
);

CREATE TABLE incomes (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  user_id TEXT REFERENCES users(id),
  source TEXT,
  amount INTEGER,
  date DATE
);

CREATE TABLE obligations (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  user_id TEXT REFERENCES users(id),
  type TEXT,
  title TEXT,
  amount INTEGER,
  entity TEXT,
  due_date DATE,
  due_day INTEGER,
  frequency TEXT,
  start_date DATE,
  end_date DATE,
  paid_count INTEGER,
  total_count INTEGER,
  progress INTEGER,
  status TEXT,
  auto_renew BOOLEAN, -- BOOLEAN
  cycle_month TEXT,
  rolled_over INTEGER,
  private BOOLEAN, -- BOOLEAN
  interest_rate REAL,
  icon TEXT,
  details JSONB, -- JSON: school/debt/subscription/gamaya/rent + last
  created_at TIMESTAMP
);

CREATE TABLE installments (
  id TEXT PRIMARY KEY,
  obligation_id TEXT REFERENCES obligations(id),
  amount INTEGER,
  due_date DATE,
  paid BOOLEAN, -- BOOLEAN
  paid_at TIMESTAMP
);

CREATE TABLE obligation_renewals (
  id TEXT PRIMARY KEY,
  obligation_id TEXT REFERENCES obligations(id),
  cycle_month TEXT,
  amount INTEGER,
  renewed_at DATE
);

CREATE TABLE expenses (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  user_id TEXT REFERENCES users(id),
  wallet_id TEXT REFERENCES wallets(id),
  category TEXT,
  amount INTEGER,
  date DATE,
  source TEXT,
  receipt_text TEXT,
  created_at TIMESTAMP
);

CREATE TABLE wallets (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  name TEXT,
  balance INTEGER,
  created_at TIMESTAMP
);

CREATE TABLE wallet_transfers (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  from_wallet_id TEXT REFERENCES wallets(id),
  to_wallet_id TEXT REFERENCES wallets(id),
  from_name TEXT,
  to_name TEXT,
  amount INTEGER,
  date DATE
);

CREATE TABLE budgets (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  category TEXT,
  monthly_limit INTEGER,
  created_at TIMESTAMP
);

CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  user_id TEXT REFERENCES users(id),
  name TEXT,
  target INTEGER,
  current INTEGER,
  target_date TEXT,
  status TEXT,
  note TEXT,
  created_at TIMESTAMP
);

CREATE TABLE gold_holdings (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  name TEXT,
  karat INTEGER,
  grams REAL,
  price_per_gram INTEGER,
  excluded_from_zakat BOOLEAN, -- BOOLEAN
  created_at TIMESTAMP
);

CREATE TABLE gold_prices (
  family_id TEXT REFERENCES families(id),
  karat INTEGER,
  price_per_gram INTEGER,
  updated_at TIMESTAMP,
  PRIMARY KEY (family_id, karat)
);

CREATE TABLE gold_transactions (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  holding_id TEXT REFERENCES gold_holdings(id),
  type TEXT,
  name TEXT,
  karat INTEGER,
  grams REAL,
  price_per_gram INTEGER,
  date DATE,
  note TEXT
);

CREATE TABLE receivables (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  debtor_name TEXT,
  amount INTEGER,
  due_date DATE,
  status TEXT,
  received_at TIMESTAMP,
  created_at TIMESTAMP
);

CREATE TABLE receivable_receipts (
  id TEXT PRIMARY KEY,
  receivable_id TEXT REFERENCES receivables(id),
  amount INTEGER,
  date DATE,
  created_at TIMESTAMP
);

CREATE TABLE gameya_rounds (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  obligation_id TEXT REFERENCES obligations(id),
  name TEXT,
  monthly_amount INTEGER,
  current_turn_user_id TEXT REFERENCES users(id),
  turn_month TEXT,
  status TEXT
);

CREATE TABLE gameya_members (
  id TEXT PRIMARY KEY,
  round_id TEXT REFERENCES gameya_rounds(id),
  user_id TEXT REFERENCES users(id),
  member_name TEXT,
  turn_order INTEGER,
  paid_this_month BOOLEAN -- BOOLEAN
);

CREATE TABLE gameya_payouts (
  id TEXT PRIMARY KEY,
  round_id TEXT REFERENCES gameya_rounds(id),
  member_id TEXT REFERENCES gameya_members(id),
  amount INTEGER,
  shortfall INTEGER,
  date DATE
);

CREATE TABLE gameya_turn_log (
  id TEXT PRIMARY KEY,
  round_id TEXT REFERENCES gameya_rounds(id),
  member_a_id TEXT REFERENCES gameya_members(id),
  member_b_id TEXT REFERENCES gameya_members(id),
  date DATE
);

CREATE TABLE seasonal_plans (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  name TEXT,
  target_amount INTEGER,
  target_date DATE,
  monthly_set_aside INTEGER,
  monthly_override INTEGER,
  saved_so_far INTEGER,
  template TEXT,
  status TEXT,
  created_month TEXT,
  monthly_at_start INTEGER,
  completed_at DATE
);

CREATE TABLE allowance_requests (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  kid_user_id TEXT REFERENCES users(id),
  member_name TEXT,
  amount INTEGER,
  reason TEXT,
  status TEXT,
  reject_reason TEXT,
  decided_by TEXT REFERENCES users(id),
  decided_at TIMESTAMP,
  created_at TIMESTAMP
);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  user_id TEXT REFERENCES users(id),
  obligation_id TEXT REFERENCES obligations(id),
  type TEXT,
  title TEXT,
  body TEXT,
  channel TEXT,
  sent_at TIMESTAMP,
  confirmed BOOLEAN, -- BOOLEAN
  read BOOLEAN -- BOOLEAN
);

CREATE TABLE sms_log (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  text TEXT,
  amount INTEGER,
  merchant TEXT,
  bank TEXT,
  category TEXT,
  expense_id TEXT REFERENCES expenses(id),
  saved BOOLEAN, -- BOOLEAN
  date DATE
);

CREATE TABLE zakat (
  family_id TEXT PRIMARY KEY REFERENCES families(id),
  saved_money INTEGER,
  nisab INTEGER,
  haul_date DATE,
  first_nisab_date DATE,
  created_at TIMESTAMP
);

CREATE TABLE zakat_payments (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  amount INTEGER,
  date DATE,
  year INTEGER,
  created_at TIMESTAMP
);

CREATE TABLE debt_plans (
  family_id TEXT PRIMARY KEY REFERENCES families(id),
  method TEXT,
  created_at TIMESTAMP
);

CREATE TABLE debt_plan_overrides (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  obligation_id TEXT REFERENCES obligations(id),
  in_plan BOOLEAN, -- BOOLEAN
  monthly_payment INTEGER,
  one_time_extra INTEGER
);

CREATE TABLE freed_money (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  obligation_id TEXT REFERENCES obligations(id),
  obligation_name TEXT,
  amount INTEGER,
  status TEXT,
  goal_id TEXT REFERENCES goals(id),
  debt_id TEXT REFERENCES obligations(id),
  once BOOLEAN, -- BOOLEAN
  freed_at DATE,
  note TEXT
);

CREATE TABLE monthly_summaries (
  family_id TEXT REFERENCES families(id),
  month TEXT,
  total INTEGER,
  created_at TIMESTAMP,
  PRIMARY KEY (family_id, month)
);

CREATE TABLE backups (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  created_at TIMESTAMP,
  size INTEGER,
  storage TEXT,
  checksum TEXT
);

-- ============================================================
-- P3-1 خطوة 5 — المزامنة (push/pull) — ملء فجوة تصميم موثقة:
-- خطة P2-5 (الخطوة 8) تتطلب «جدولاً مخصصاً في المخطط» لسجل التعارض
-- («سيرفر (حفظ القيود)»)، وschema.md لا يعرّف أي جدول مزامنة/تعارض
-- (بحث نصي = صفر) — فهذان الجدولان يملآن الفجوة حرفياً من نص الخطة،
-- بلا تغيير في الجداول الـ32 المعتمدة. والمحفزات (72) تُصدر كل كتابة
-- (API أو مزامنة) في sync_meta — فالمزامنة لا تفقد بيانات: أي صف
-- تغيّر على السيرفر يظهر في pull، وأي حذف يظهر كشاهد (tombstone).
-- المحفز لا يكتب إلا في sync_meta (بلا محفزات على sync_meta نفسه) —
-- ومعالج الدفع يكتب إصدار العميل فوق إصدار المحفز في نفس المعاملة.
-- ============================================================
CREATE TABLE sync_meta (
  family_id TEXT REFERENCES families(id),
  table_name TEXT,
  row_id TEXT,
  updated_at TIMESTAMP,
  device_id TEXT,
  deleted INTEGER,
  PRIMARY KEY (family_id, table_name, row_id)
);

CREATE TABLE sync_conflicts (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  table_name TEXT,
  row_id TEXT,
  device_id TEXT,
  winner_source TEXT,
  winner_json TEXT,
  loser_json TEXT,
  resolved_at TIMESTAMP
);

-- ============================================================
-- محفزات المزامنة — 24 دالة plpgsql (دالة لكل جدول قابل للمزامنة)
-- تتفرع على TG_OP: إدخال/تحديث ← NEW مع deleted=0؛ وحذف ← OLD مع
-- deleted=1 — ثم upsert في sync_meta. تُستدعى من 72 جملة
-- CREATE TRIGGER أدناه (3 لكل جدول). بلا محفزات على sync_meta نفسه.
-- ============================================================

CREATE OR REPLACE FUNCTION sync_meta_family_settings_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.family_id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.family_id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'family_settings', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_users_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'users', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_obligations_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'obligations', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_expenses_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'expenses', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_wallets_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'wallets', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_budgets_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'budgets', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_goals_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'goals', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_gold_holdings_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'gold_holdings', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_gold_prices_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.karat::TEXT;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.karat::TEXT;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'gold_prices', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_gold_transactions_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'gold_transactions', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_receivables_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'receivables', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_receivable_receipts_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := (SELECT family_id FROM receivables WHERE id = OLD.receivable_id);
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := (SELECT family_id FROM receivables WHERE id = NEW.receivable_id);
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'receivable_receipts', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_gameya_rounds_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'gameya_rounds', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_gameya_members_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := (SELECT family_id FROM gameya_rounds WHERE id = OLD.round_id);
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := (SELECT family_id FROM gameya_rounds WHERE id = NEW.round_id);
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'gameya_members', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_gameya_payouts_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := (SELECT family_id FROM gameya_rounds WHERE id = OLD.round_id);
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := (SELECT family_id FROM gameya_rounds WHERE id = NEW.round_id);
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'gameya_payouts', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_gameya_turn_log_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := (SELECT family_id FROM gameya_rounds WHERE id = OLD.round_id);
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := (SELECT family_id FROM gameya_rounds WHERE id = NEW.round_id);
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'gameya_turn_log', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_seasonal_plans_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'seasonal_plans', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_allowance_requests_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'allowance_requests', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_notifications_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'notifications', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_zakat_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.family_id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.family_id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'zakat', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_zakat_payments_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'zakat_payments', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_debt_plans_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.family_id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.family_id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'debt_plans', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_debt_plan_overrides_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'debt_plan_overrides', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION sync_meta_freed_money_fn() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_family TEXT;
  v_row TEXT;
  v_deleted INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_family := OLD.family_id;
    v_row := OLD.id;
    v_deleted := 1;
  ELSE
    v_family := NEW.family_id;
    v_row := NEW.id;
    v_deleted := 0;
  END IF;
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (v_family, 'freed_money', v_row, to_char(clock_timestamp(), 'YYYY-MM-DD HH24:MI:SS.MS'), 'server', v_deleted)
  ON CONFLICT (family_id, table_name, row_id) DO UPDATE SET
    updated_at = EXCLUDED.updated_at, device_id = EXCLUDED.device_id, deleted = EXCLUDED.deleted;
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- ============================================================
-- ربط المحفزات — 72 جملة (3 لكل جدول: إدخال/تحديث/حذف)
-- ============================================================

CREATE TRIGGER sync_meta_family_settings_ins AFTER INSERT ON family_settings FOR EACH ROW EXECUTE FUNCTION sync_meta_family_settings_fn();
CREATE TRIGGER sync_meta_family_settings_upd AFTER UPDATE ON family_settings FOR EACH ROW EXECUTE FUNCTION sync_meta_family_settings_fn();
CREATE TRIGGER sync_meta_family_settings_del AFTER DELETE ON family_settings FOR EACH ROW EXECUTE FUNCTION sync_meta_family_settings_fn();

CREATE TRIGGER sync_meta_users_ins AFTER INSERT ON users FOR EACH ROW EXECUTE FUNCTION sync_meta_users_fn();
CREATE TRIGGER sync_meta_users_upd AFTER UPDATE ON users FOR EACH ROW EXECUTE FUNCTION sync_meta_users_fn();
CREATE TRIGGER sync_meta_users_del AFTER DELETE ON users FOR EACH ROW EXECUTE FUNCTION sync_meta_users_fn();

CREATE TRIGGER sync_meta_obligations_ins AFTER INSERT ON obligations FOR EACH ROW EXECUTE FUNCTION sync_meta_obligations_fn();
CREATE TRIGGER sync_meta_obligations_upd AFTER UPDATE ON obligations FOR EACH ROW EXECUTE FUNCTION sync_meta_obligations_fn();
CREATE TRIGGER sync_meta_obligations_del AFTER DELETE ON obligations FOR EACH ROW EXECUTE FUNCTION sync_meta_obligations_fn();

CREATE TRIGGER sync_meta_expenses_ins AFTER INSERT ON expenses FOR EACH ROW EXECUTE FUNCTION sync_meta_expenses_fn();
CREATE TRIGGER sync_meta_expenses_upd AFTER UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION sync_meta_expenses_fn();
CREATE TRIGGER sync_meta_expenses_del AFTER DELETE ON expenses FOR EACH ROW EXECUTE FUNCTION sync_meta_expenses_fn();

CREATE TRIGGER sync_meta_wallets_ins AFTER INSERT ON wallets FOR EACH ROW EXECUTE FUNCTION sync_meta_wallets_fn();
CREATE TRIGGER sync_meta_wallets_upd AFTER UPDATE ON wallets FOR EACH ROW EXECUTE FUNCTION sync_meta_wallets_fn();
CREATE TRIGGER sync_meta_wallets_del AFTER DELETE ON wallets FOR EACH ROW EXECUTE FUNCTION sync_meta_wallets_fn();

CREATE TRIGGER sync_meta_budgets_ins AFTER INSERT ON budgets FOR EACH ROW EXECUTE FUNCTION sync_meta_budgets_fn();
CREATE TRIGGER sync_meta_budgets_upd AFTER UPDATE ON budgets FOR EACH ROW EXECUTE FUNCTION sync_meta_budgets_fn();
CREATE TRIGGER sync_meta_budgets_del AFTER DELETE ON budgets FOR EACH ROW EXECUTE FUNCTION sync_meta_budgets_fn();

CREATE TRIGGER sync_meta_goals_ins AFTER INSERT ON goals FOR EACH ROW EXECUTE FUNCTION sync_meta_goals_fn();
CREATE TRIGGER sync_meta_goals_upd AFTER UPDATE ON goals FOR EACH ROW EXECUTE FUNCTION sync_meta_goals_fn();
CREATE TRIGGER sync_meta_goals_del AFTER DELETE ON goals FOR EACH ROW EXECUTE FUNCTION sync_meta_goals_fn();

CREATE TRIGGER sync_meta_gold_holdings_ins AFTER INSERT ON gold_holdings FOR EACH ROW EXECUTE FUNCTION sync_meta_gold_holdings_fn();
CREATE TRIGGER sync_meta_gold_holdings_upd AFTER UPDATE ON gold_holdings FOR EACH ROW EXECUTE FUNCTION sync_meta_gold_holdings_fn();
CREATE TRIGGER sync_meta_gold_holdings_del AFTER DELETE ON gold_holdings FOR EACH ROW EXECUTE FUNCTION sync_meta_gold_holdings_fn();

CREATE TRIGGER sync_meta_gold_prices_ins AFTER INSERT ON gold_prices FOR EACH ROW EXECUTE FUNCTION sync_meta_gold_prices_fn();
CREATE TRIGGER sync_meta_gold_prices_upd AFTER UPDATE ON gold_prices FOR EACH ROW EXECUTE FUNCTION sync_meta_gold_prices_fn();
CREATE TRIGGER sync_meta_gold_prices_del AFTER DELETE ON gold_prices FOR EACH ROW EXECUTE FUNCTION sync_meta_gold_prices_fn();

CREATE TRIGGER sync_meta_gold_transactions_ins AFTER INSERT ON gold_transactions FOR EACH ROW EXECUTE FUNCTION sync_meta_gold_transactions_fn();
CREATE TRIGGER sync_meta_gold_transactions_upd AFTER UPDATE ON gold_transactions FOR EACH ROW EXECUTE FUNCTION sync_meta_gold_transactions_fn();
CREATE TRIGGER sync_meta_gold_transactions_del AFTER DELETE ON gold_transactions FOR EACH ROW EXECUTE FUNCTION sync_meta_gold_transactions_fn();

CREATE TRIGGER sync_meta_receivables_ins AFTER INSERT ON receivables FOR EACH ROW EXECUTE FUNCTION sync_meta_receivables_fn();
CREATE TRIGGER sync_meta_receivables_upd AFTER UPDATE ON receivables FOR EACH ROW EXECUTE FUNCTION sync_meta_receivables_fn();
CREATE TRIGGER sync_meta_receivables_del AFTER DELETE ON receivables FOR EACH ROW EXECUTE FUNCTION sync_meta_receivables_fn();

CREATE TRIGGER sync_meta_receivable_receipts_ins AFTER INSERT ON receivable_receipts FOR EACH ROW EXECUTE FUNCTION sync_meta_receivable_receipts_fn();
CREATE TRIGGER sync_meta_receivable_receipts_upd AFTER UPDATE ON receivable_receipts FOR EACH ROW EXECUTE FUNCTION sync_meta_receivable_receipts_fn();
CREATE TRIGGER sync_meta_receivable_receipts_del AFTER DELETE ON receivable_receipts FOR EACH ROW EXECUTE FUNCTION sync_meta_receivable_receipts_fn();

CREATE TRIGGER sync_meta_gameya_rounds_ins AFTER INSERT ON gameya_rounds FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_rounds_fn();
CREATE TRIGGER sync_meta_gameya_rounds_upd AFTER UPDATE ON gameya_rounds FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_rounds_fn();
CREATE TRIGGER sync_meta_gameya_rounds_del AFTER DELETE ON gameya_rounds FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_rounds_fn();

CREATE TRIGGER sync_meta_gameya_members_ins AFTER INSERT ON gameya_members FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_members_fn();
CREATE TRIGGER sync_meta_gameya_members_upd AFTER UPDATE ON gameya_members FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_members_fn();
CREATE TRIGGER sync_meta_gameya_members_del AFTER DELETE ON gameya_members FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_members_fn();

CREATE TRIGGER sync_meta_gameya_payouts_ins AFTER INSERT ON gameya_payouts FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_payouts_fn();
CREATE TRIGGER sync_meta_gameya_payouts_upd AFTER UPDATE ON gameya_payouts FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_payouts_fn();
CREATE TRIGGER sync_meta_gameya_payouts_del AFTER DELETE ON gameya_payouts FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_payouts_fn();

CREATE TRIGGER sync_meta_gameya_turn_log_ins AFTER INSERT ON gameya_turn_log FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_turn_log_fn();
CREATE TRIGGER sync_meta_gameya_turn_log_upd AFTER UPDATE ON gameya_turn_log FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_turn_log_fn();
CREATE TRIGGER sync_meta_gameya_turn_log_del AFTER DELETE ON gameya_turn_log FOR EACH ROW EXECUTE FUNCTION sync_meta_gameya_turn_log_fn();

CREATE TRIGGER sync_meta_seasonal_plans_ins AFTER INSERT ON seasonal_plans FOR EACH ROW EXECUTE FUNCTION sync_meta_seasonal_plans_fn();
CREATE TRIGGER sync_meta_seasonal_plans_upd AFTER UPDATE ON seasonal_plans FOR EACH ROW EXECUTE FUNCTION sync_meta_seasonal_plans_fn();
CREATE TRIGGER sync_meta_seasonal_plans_del AFTER DELETE ON seasonal_plans FOR EACH ROW EXECUTE FUNCTION sync_meta_seasonal_plans_fn();

CREATE TRIGGER sync_meta_allowance_requests_ins AFTER INSERT ON allowance_requests FOR EACH ROW EXECUTE FUNCTION sync_meta_allowance_requests_fn();
CREATE TRIGGER sync_meta_allowance_requests_upd AFTER UPDATE ON allowance_requests FOR EACH ROW EXECUTE FUNCTION sync_meta_allowance_requests_fn();
CREATE TRIGGER sync_meta_allowance_requests_del AFTER DELETE ON allowance_requests FOR EACH ROW EXECUTE FUNCTION sync_meta_allowance_requests_fn();

CREATE TRIGGER sync_meta_notifications_ins AFTER INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION sync_meta_notifications_fn();
CREATE TRIGGER sync_meta_notifications_upd AFTER UPDATE ON notifications FOR EACH ROW EXECUTE FUNCTION sync_meta_notifications_fn();
CREATE TRIGGER sync_meta_notifications_del AFTER DELETE ON notifications FOR EACH ROW EXECUTE FUNCTION sync_meta_notifications_fn();

CREATE TRIGGER sync_meta_zakat_ins AFTER INSERT ON zakat FOR EACH ROW EXECUTE FUNCTION sync_meta_zakat_fn();
CREATE TRIGGER sync_meta_zakat_upd AFTER UPDATE ON zakat FOR EACH ROW EXECUTE FUNCTION sync_meta_zakat_fn();
CREATE TRIGGER sync_meta_zakat_del AFTER DELETE ON zakat FOR EACH ROW EXECUTE FUNCTION sync_meta_zakat_fn();

CREATE TRIGGER sync_meta_zakat_payments_ins AFTER INSERT ON zakat_payments FOR EACH ROW EXECUTE FUNCTION sync_meta_zakat_payments_fn();
CREATE TRIGGER sync_meta_zakat_payments_upd AFTER UPDATE ON zakat_payments FOR EACH ROW EXECUTE FUNCTION sync_meta_zakat_payments_fn();
CREATE TRIGGER sync_meta_zakat_payments_del AFTER DELETE ON zakat_payments FOR EACH ROW EXECUTE FUNCTION sync_meta_zakat_payments_fn();

CREATE TRIGGER sync_meta_debt_plans_ins AFTER INSERT ON debt_plans FOR EACH ROW EXECUTE FUNCTION sync_meta_debt_plans_fn();
CREATE TRIGGER sync_meta_debt_plans_upd AFTER UPDATE ON debt_plans FOR EACH ROW EXECUTE FUNCTION sync_meta_debt_plans_fn();
CREATE TRIGGER sync_meta_debt_plans_del AFTER DELETE ON debt_plans FOR EACH ROW EXECUTE FUNCTION sync_meta_debt_plans_fn();

CREATE TRIGGER sync_meta_debt_plan_overrides_ins AFTER INSERT ON debt_plan_overrides FOR EACH ROW EXECUTE FUNCTION sync_meta_debt_plan_overrides_fn();
CREATE TRIGGER sync_meta_debt_plan_overrides_upd AFTER UPDATE ON debt_plan_overrides FOR EACH ROW EXECUTE FUNCTION sync_meta_debt_plan_overrides_fn();
CREATE TRIGGER sync_meta_debt_plan_overrides_del AFTER DELETE ON debt_plan_overrides FOR EACH ROW EXECUTE FUNCTION sync_meta_debt_plan_overrides_fn();

CREATE TRIGGER sync_meta_freed_money_ins AFTER INSERT ON freed_money FOR EACH ROW EXECUTE FUNCTION sync_meta_freed_money_fn();
CREATE TRIGGER sync_meta_freed_money_upd AFTER UPDATE ON freed_money FOR EACH ROW EXECUTE FUNCTION sync_meta_freed_money_fn();
CREATE TRIGGER sync_meta_freed_money_del AFTER DELETE ON freed_money FOR EACH ROW EXECUTE FUNCTION sync_meta_freed_money_fn();

