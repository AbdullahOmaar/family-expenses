-- ============================================================
-- مصاريف العيلة والفواتير — مخطط قاعدة البيانات (P3-1 خطوة 1)
-- المصدر: files/idea07-backend-design/schema.md (32 جدولاً — تصميم P2-11 المعتمد)
-- قاعدة التطوير المحلية: SQLite (sqlite3) — بلا سيرفر، بلا نشر، بلا بيانات حقيقية.
-- قواعد الترجمة (SQLite):
--   - TEXT / INTEGER / REAL / DATE / TIMESTAMP كما في التصميم.
--   - BOOLEAN في التصميم ← INTEGER (0/1) — لا نوع منطقي أصلي في SQLite.
--   - JSON في التصميم ← TEXT (سلسلة JSON؛ وSQLite 3.45 فيه دوال JSON).
--   - المفاتيح الخارجية REFERENCES كما في التصميم؛ وبلا ON DELETE CASCADE —
--     التصميم يقول «مع ON DELETE CASCADE حيث يُذكر» ولم يُذكر في أي جدول،
--     فالترجمة الأمينة بلا CASCADE (يُضاف بقرار تصميم لاحق إن لزم).
--   - بلا قيم افتراضية — البذرة (seed.sql) تورد كل قيمة صراحة.
-- ============================================================

PRAGMA foreign_keys = ON;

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
  reminder_days TEXT, -- JSON: [7,3,1]
  payday INTEGER,
  onboarded INTEGER, -- BOOLEAN 0/1
  whatsapp_number TEXT,
  whatsapp_group TEXT,
  kids_envelope_weekly INTEGER,
  last_wallet_id TEXT REFERENCES wallets(id),
  permissions TEXT, -- JSON: {"father":{...},"mother":{...},"kids":{...}} — مصفوفة صلاحيات التعديل (0039)
  pin_hash TEXT,
  pin_failures INTEGER,
  pin_locked_until TIMESTAMP
);

-- سجل التغييرات (0039): مين عدّل إيه وامتى — بيتزامن بين الأجهزة.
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
  permissions TEXT, -- JSON: all/shared/envelope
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
  auto_renew INTEGER, -- BOOLEAN 0/1
  cycle_month TEXT,
  rolled_over INTEGER,
  private INTEGER, -- BOOLEAN 0/1
  interest_rate REAL,
  icon TEXT,
  details TEXT, -- JSON: school/debt/subscription/gamaya/rent + last
  created_at TIMESTAMP
);

CREATE TABLE installments (
  id TEXT PRIMARY KEY,
  obligation_id TEXT REFERENCES obligations(id),
  amount INTEGER,
  due_date DATE,
  paid INTEGER, -- BOOLEAN 0/1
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
  excluded_from_zakat INTEGER, -- BOOLEAN 0/1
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
  paid_this_month INTEGER -- BOOLEAN 0/1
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
  confirmed INTEGER, -- BOOLEAN 0/1
  read INTEGER -- BOOLEAN 0/1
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
  saved INTEGER, -- BOOLEAN 0/1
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
  in_plan INTEGER, -- BOOLEAN 0/1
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
  once INTEGER, -- BOOLEAN 0/1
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


CREATE TRIGGER sync_meta_users_ins AFTER INSERT ON users BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'users', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_users_upd AFTER UPDATE ON users BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'users', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_users_del AFTER DELETE ON users BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'users', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_obligations_ins AFTER INSERT ON obligations BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'obligations', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_obligations_upd AFTER UPDATE ON obligations BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'obligations', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_obligations_del AFTER DELETE ON obligations BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'obligations', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_expenses_ins AFTER INSERT ON expenses BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'expenses', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_expenses_upd AFTER UPDATE ON expenses BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'expenses', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_expenses_del AFTER DELETE ON expenses BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'expenses', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_wallets_ins AFTER INSERT ON wallets BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'wallets', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_wallets_upd AFTER UPDATE ON wallets BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'wallets', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_wallets_del AFTER DELETE ON wallets BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'wallets', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_budgets_ins AFTER INSERT ON budgets BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'budgets', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_budgets_upd AFTER UPDATE ON budgets BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'budgets', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_budgets_del AFTER DELETE ON budgets BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'budgets', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_goals_ins AFTER INSERT ON goals BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'goals', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_goals_upd AFTER UPDATE ON goals BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'goals', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_goals_del AFTER DELETE ON goals BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'goals', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gold_holdings_ins AFTER INSERT ON gold_holdings BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'gold_holdings', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gold_holdings_upd AFTER UPDATE ON gold_holdings BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'gold_holdings', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gold_holdings_del AFTER DELETE ON gold_holdings BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'gold_holdings', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gold_transactions_ins AFTER INSERT ON gold_transactions BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'gold_transactions', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gold_transactions_upd AFTER UPDATE ON gold_transactions BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'gold_transactions', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gold_transactions_del AFTER DELETE ON gold_transactions BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'gold_transactions', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_receivables_ins AFTER INSERT ON receivables BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'receivables', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_receivables_upd AFTER UPDATE ON receivables BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'receivables', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_receivables_del AFTER DELETE ON receivables BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'receivables', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_seasonal_plans_ins AFTER INSERT ON seasonal_plans BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'seasonal_plans', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_seasonal_plans_upd AFTER UPDATE ON seasonal_plans BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'seasonal_plans', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_seasonal_plans_del AFTER DELETE ON seasonal_plans BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'seasonal_plans', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_allowance_requests_ins AFTER INSERT ON allowance_requests BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'allowance_requests', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_allowance_requests_upd AFTER UPDATE ON allowance_requests BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'allowance_requests', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_allowance_requests_del AFTER DELETE ON allowance_requests BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'allowance_requests', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_notifications_ins AFTER INSERT ON notifications BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'notifications', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_notifications_upd AFTER UPDATE ON notifications BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'notifications', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_notifications_del AFTER DELETE ON notifications BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'notifications', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_debt_plan_overrides_ins AFTER INSERT ON debt_plan_overrides BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'debt_plan_overrides', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_debt_plan_overrides_upd AFTER UPDATE ON debt_plan_overrides BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'debt_plan_overrides', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_debt_plan_overrides_del AFTER DELETE ON debt_plan_overrides BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'debt_plan_overrides', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_freed_money_ins AFTER INSERT ON freed_money BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'freed_money', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_freed_money_upd AFTER UPDATE ON freed_money BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'freed_money', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_freed_money_del AFTER DELETE ON freed_money BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'freed_money', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_zakat_payments_ins AFTER INSERT ON zakat_payments BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'zakat_payments', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_zakat_payments_upd AFTER UPDATE ON zakat_payments BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'zakat_payments', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_zakat_payments_del AFTER DELETE ON zakat_payments BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'zakat_payments', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_rounds_ins AFTER INSERT ON gameya_rounds BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'gameya_rounds', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_rounds_upd AFTER UPDATE ON gameya_rounds BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'gameya_rounds', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_rounds_del AFTER DELETE ON gameya_rounds BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'gameya_rounds', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_family_settings_ins AFTER INSERT ON family_settings BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'family_settings', NEW.family_id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_family_settings_upd AFTER UPDATE ON family_settings BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'family_settings', NEW.family_id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_family_settings_del AFTER DELETE ON family_settings BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'family_settings', OLD.family_id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gold_prices_ins AFTER INSERT ON gold_prices BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'gold_prices', CAST(NEW.karat AS TEXT), strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gold_prices_upd AFTER UPDATE ON gold_prices BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'gold_prices', CAST(NEW.karat AS TEXT), strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gold_prices_del AFTER DELETE ON gold_prices BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'gold_prices', CAST(OLD.karat AS TEXT), strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_zakat_ins AFTER INSERT ON zakat BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'zakat', NEW.family_id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_zakat_upd AFTER UPDATE ON zakat BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'zakat', NEW.family_id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_zakat_del AFTER DELETE ON zakat BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'zakat', OLD.family_id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_debt_plans_ins AFTER INSERT ON debt_plans BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'debt_plans', NEW.family_id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_debt_plans_upd AFTER UPDATE ON debt_plans BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (NEW.family_id, 'debt_plans', NEW.family_id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_debt_plans_del AFTER DELETE ON debt_plans BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES (OLD.family_id, 'debt_plans', OLD.family_id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_receivable_receipts_ins AFTER INSERT ON receivable_receipts BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM receivables WHERE id = NEW.receivable_id), 'receivable_receipts', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_receivable_receipts_upd AFTER UPDATE ON receivable_receipts BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM receivables WHERE id = NEW.receivable_id), 'receivable_receipts', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_receivable_receipts_del AFTER DELETE ON receivable_receipts BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM receivables WHERE id = OLD.receivable_id), 'receivable_receipts', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_members_ins AFTER INSERT ON gameya_members BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM gameya_rounds WHERE id = NEW.round_id), 'gameya_members', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_members_upd AFTER UPDATE ON gameya_members BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM gameya_rounds WHERE id = NEW.round_id), 'gameya_members', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_members_del AFTER DELETE ON gameya_members BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM gameya_rounds WHERE id = OLD.round_id), 'gameya_members', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_payouts_ins AFTER INSERT ON gameya_payouts BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM gameya_rounds WHERE id = NEW.round_id), 'gameya_payouts', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_payouts_upd AFTER UPDATE ON gameya_payouts BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM gameya_rounds WHERE id = NEW.round_id), 'gameya_payouts', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_payouts_del AFTER DELETE ON gameya_payouts BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM gameya_rounds WHERE id = OLD.round_id), 'gameya_payouts', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_turn_log_ins AFTER INSERT ON gameya_turn_log BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM gameya_rounds WHERE id = NEW.round_id), 'gameya_turn_log', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_turn_log_upd AFTER UPDATE ON gameya_turn_log BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM gameya_rounds WHERE id = NEW.round_id), 'gameya_turn_log', NEW.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 0)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;

CREATE TRIGGER sync_meta_gameya_turn_log_del AFTER DELETE ON gameya_turn_log BEGIN
  INSERT INTO sync_meta (family_id, table_name, row_id, updated_at, device_id, deleted)
  VALUES ((SELECT family_id FROM gameya_rounds WHERE id = OLD.round_id), 'gameya_turn_log', OLD.id, strftime('%Y-%m-%d %H:%M:%f', 'now'), 'server', 1)
  ON CONFLICT(family_id, table_name, row_id) DO UPDATE SET
    updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted;
END;
