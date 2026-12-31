#!/usr/bin/env node
// ============================================================
// test-sync.cjs — اختبار طبقة الربط (frontend/api.js + sync.js)
// بلا شبكة: fetch وlocalStorage مستبدلين. يختبر:
//   1) خرائط الحقول Store ↔ جداول السيرفر لكل الجداول الـ24 (اتجاهين)
//   2) توليد دفعة التغييرات من حالة Store
//   3) تطبيق صفوف السيرفر على الحالة (تحديث وإضافة)
//   4) طابور الأوفلاين في api.js (حفظ، تفريغ، رفض دائم، انتهاء توكن)
// التشغيل: node test-sync.cjs — يخرج 1 عند أي فشل.
// ============================================================
const fs = require("fs");
const path = require("path");

let PASS = 0;
let FAIL = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    PASS += 1;
    console.log("  PASS " + name);
  } else {
    FAIL += 1;
    console.log("  FAIL " + name + " — got [" + a + "] expected [" + e + "]");
  }
}

// ---------- بيئة متظاهرة ----------
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v);
  },
  removeItem: (k) => {
    delete store[k];
  },
};
globalThis.navigator = { onLine: true };
globalThis.location = undefined;

const HERE = __dirname;
const Sync = require(path.join(HERE, "sync.js"));
const Api = require(path.join(HERE, "api.js"));

const seedSrc = fs.readFileSync(path.join(HERE, "data.js"), "utf8");
const SEED = new Function(seedSrc + "\n; return SEED;")();
const fresh = () => JSON.parse(JSON.stringify(SEED));
const E = Sync.ENTITIES;

// ---------- 1) الجداول الأساسية ----------
console.log("== الجداول الأساسية ==");
check("عدد الجداول = SYNC_TABLES", Object.keys(E).length, 25);

const fridgeRow = E.obligations.rows(fresh()).find((r) => r.id === "fridge");
check("obligation → type", fridgeRow.type, "installment");
check("obligation → title", fridgeRow.title, "قسط التلاجة");
check("obligation → amount", fridgeRow.amount, 1200);
check("obligation → paid_count", fridgeRow.paid_count, 8);
check("obligation → status active", fridgeRow.status, "active");
check("حقل مش موجود مش بيتكتب", "due" in fridgeRow, false);

const gamayaRow = E.obligations.rows(fresh()).find((r) => r.id === "gamaya");
check("جمعية → amount من round", gamayaRow.amount, 2000);

const memberRow = E.users.rows(fresh())[2];
check("member → permissions", memberRow.permissions, "envelope");
check("member → allowance_weekly", memberRow.allowance_weekly, 300);

const settingsRow = E.family_settings.rows(fresh())[0];
check("settings → weekly_base", settingsRow.weekly_base, 2400);
check("settings → kids_envelope_weekly", settingsRow.kids_envelope_weekly, 300);
check("settings id = fam-1", E.family_settings.id(settingsRow), "fam-1");

const expRow = E.expenses.rows(Object.assign(fresh(), {
  expenses: [{ id: "exp-1", amount: 250, category: "أكل وشرب", date: "2026-11-25", owner: "father", walletId: "wallet-cash" }],
}))[0];
check("expense → user_id", expRow.user_id, "father");
check("expense → wallet_id", expRow.wallet_id, "wallet-cash");

// ---------- 2) الجداول المشتقة ----------
console.log("== الجداول المشتقة ==");
const budgetRows = E.budgets.rows(fresh());
check("budgets: عدد التصنيفات", budgetRows.length, 6);
check("budget → monthly_limit", budgetRows.find((b) => b.category === "أكل وشرب").monthly_limit, 2000);
check("budget id ثابت", E.budgets.id(budgetRows[0]).startsWith("budget-"), true);

const goalRow = E.goals.rows(fresh())[0];
check("goal → current (من saved)", goalRow.current, 5000);
check("goal → target", goalRow.target, 50000);

const priceRows = E.gold_prices.rows(fresh());
check("gold_prices: ٣ عيارات", priceRows.length, 3);
check("gold price 21 = 4000", priceRows.find((p) => p.karat === 21).price_per_gram, 4000);
check("gold karat عدد صحيح", typeof priceRows[0].karat, "number");

const holdingRow = E.gold_holdings.rows(fresh())[0];
check("gold holding → grams", holdingRow.grams, 10);
check("gold holding → excluded 0", holdingRow.excluded_from_zakat, 0);

const txRow = E.gold_transactions.rows(fresh())[0];
check("gold tx → price_per_gram", txRow.price_per_gram, 4000);
check("gold tx → type", txRow.type, "buy");

const recState = Object.assign(fresh(), {
  receivables: [{ id: "recv-1", debtor: "عم محمد", amount: 3000, status: "open", date: "2026-11-20",
    receipts: [{ id: "rcpt-1", amount: 1000, date: "2026-11-22" }] }],
});
const recRow = E.receivables.rows(recState)[0];
check("receivable → debtor_name", recRow.debtor_name, "عم محمد");
const rcptRow = E.receivable_receipts.rows(recState)[0];
check("receipt → receivable_id", rcptRow.receivable_id, "recv-1");
check("receipt → amount", rcptRow.amount, 1000);

const seaState = Object.assign(fresh(), {
  seasonal: [{ id: "sea-1", name: "مصاريف المدرسة", target: 6600, saved: 1200, monthly: 545,
    monthlyOverride: null, due: "2026-09-01", template: "school", status: "active",
    createdMonth: "2026-11", monthlyAtStart: 545, completedAt: null }],
});
const seaRow = E.seasonal_plans.rows(seaState)[0];
check("seasonal → target_amount", seaRow.target_amount, 6600);
check("seasonal → saved_so_far", seaRow.saved_so_far, 1200);
check("seasonal → target_date ISO", seaRow.target_date, "2026-09-01");
const seaArState = Object.assign(fresh(), { seasonal: [{ id: "sea-2", name: "x", target: 100, due: "15 ديسمبر" }] });
check("seasonal: تاريخ عربي مش بيتحول", E.seasonal_plans.rows(seaArState)[0].target_date, undefined);

const zRow = E.zakat.rows(fresh())[0];
check("zakat → saved_money", zRow.saved_money, 0);
check("zakat id = fam-1", E.zakat.id(zRow), "fam-1");

const dpRow = E.debt_plans.rows(fresh())[0];
check("debt_plans → method", dpRow.method, "snowball");

const dpState = Object.assign(fresh(), {
  debtPlan: { method: "avalanche", excludedIds: ["club"], includedIds: [],
    monthlyPayments: { debt1: 500 }, oneTimeExtras: { debt1: 1000 } },
});
const overrides = E.debt_plan_overrides.rows(dpState);
check("overrides: عدد", overrides.length, 2);
check("override مستبعد → in_plan 0", overrides.find((o) => o.obligation_id === "club").in_plan, 0);
check("override دفعة شهرية", overrides.find((o) => o.obligation_id === "debt1").monthly_payment, 500);
check("override إضافية مرة واحدة", overrides.find((o) => o.obligation_id === "debt1").one_time_extra, 1000);

const freedState = Object.assign(fresh(), {
  freed: [{ id: "freed-1", obligationId: "fridge", obligationName: "قسط التلاجة", amount: 1200,
    status: "unallocated", freedAt: "2026-11-25", note: "بعد آخر قسط" }],
});
const freedRow = E.freed_money.rows(freedState)[0];
check("freed → obligation_name", freedRow.obligation_name, "قسط التلاجة");
check("freed → once 0", freedRow.once, 0);

const rounds = E.gameya_rounds.rows(fresh());
check("gameya_rounds: دورة واحدة", rounds.length, 1);
check("round id مشتق", rounds[0].id, "gr-gamaya");
check("round → monthly_amount", rounds[0].monthly_amount, 2000);
const gMembers = E.gameya_members.rows(fresh());
check("gameya_members: ٥ أعضاء", gMembers.length, 5);
check("member turn_order", gMembers[0].turn_order, 1);
check("member round_id", gMembers[0].round_id, "gr-gamaya");

const notifState = Object.assign(fresh(), {
  notifications: [{ id: "ntf-1", userId: "father", obligationId: "fridge", type: "due",
    title: "تذكير", body: "قسط التلاجة", channel: "in_app", sentAt: "2026-11-25", read: false }],
});
const ntfRow = E.notifications.rows(notifState)[0];
check("notification → obligation_id", ntfRow.obligation_id, "fridge");
check("notification → read 0", ntfRow.read, 0);

// ---------- 3) دفعة التغييرات ----------
console.log("== changesFrom ==");
const full = Object.assign(fresh(), {
  expenses: [{ id: "exp-1", amount: 250, category: "أكل وشرب", date: "2026-11-25", owner: "father", walletId: "wallet-cash" }],
  requests: [{ id: "req-1", memberId: "kids", memberName: "سارة وكريم", amount: 100, reason: "كتاب",
    status: "pending", rejectReason: "", createdAt: "2026-11-25", decidedAt: null }],
  receivables: [{ id: "recv-1", debtor: "عم محمد", amount: 3000, status: "open", date: "2026-11-20",
    receipts: [{ id: "rcpt-1", amount: 1000, date: "2026-11-22" }] }],
  freed: [{ id: "freed-1", obligationId: "fridge", obligationName: "قسط التلاجة", amount: 1200, status: "unallocated" }],
  notifications: [{ id: "ntf-1", userId: "father", obligationId: "fridge", type: "due", title: "تذكير", body: "x", channel: "in_app" }],
  seasonal: [{ id: "sea-1", name: "مصاريف المدرسة", target: 6600, saved: 1200, monthly: 545,
    due: "2026-09-01", template: "school", status: "active", createdMonth: "2026-11",
    monthlyAtStart: 545, completedAt: null }],
  zakat: { savedMoney: 5000, nisab: 85000, haulDate: "2027-11-25", firstNisabDate: "2026-11-25",
    payments: [{ id: "zp-1", amount: 250, date: "2026-11-25", year: 2026 }], excludedGoldIds: [] },
  debtPlan: { method: "snowball", excludedIds: ["club"], includedIds: [],
    monthlyPayments: { debt1: 500 }, oneTimeExtras: {} },
});
// الجمعية: قبض ودور سابق عشان جداولها الأربعة تولّد صفوف
full.obligations = full.obligations.map((o) =>
  o.kind === "gamaya"
    ? Object.assign({}, o, {
        payouts: [{ id: "gp-1", member: "أبو كريم", amount: 10000, date: "2026-10-15" }],
        turnLog: [{ id: "gt-1", a: "أبو كريم", b: "عم محمد", date: "2026-10-15" }],
      })
    : o
);
const changes = Sync.changesFrom(full, "2026-11-25T10:00:00Z");
const tables = new Set(changes.map((c) => c.table));
check("كل الجداول الـ24 مولّدة", tables.size, 24);
check("updatedAt محفوظ", changes[0].updatedAt, "2026-11-25T10:00:00Z");
check("deleted=false", changes[0].deleted, false);
check("كل تغيير له id", changes.every((c) => typeof c.id === "string" && c.id.length > 0), true);
check("مفيش قيم undefined في data",
  changes.every((c) => Object.values(c.data).every((v) => v !== undefined)), true);
check("budgets: ٦ صفوف", changes.filter((c) => c.table === "budgets").length, 6);
check("gameya_members: ٥ صفوف", changes.filter((c) => c.table === "gameya_members").length, 5);
check("debt_plan_overrides: ٢ في حالة الاختبار", changes.filter((c) => c.table === "debt_plan_overrides").length, 2);

// ---------- 4) تطبيق صفوف السيرفر ----------
console.log("== applyRows ==");
const st = fresh();
const applied = Sync.applyRows(st, [
  { table: "obligations", id: "fridge", data: { id: "fridge", type: "installment", title: "قسط التلاجة (محدّث)",
    entity: "ValU", amount: 1300, paid_count: 9, total_count: 12, progress: 75, status: "active", icon: "fridge", due_date: "2026-12-01" } },
  { table: "obligations", id: "new-one", data: { id: "new-one", type: "bill", title: "فاتورة كهرباء",
    amount: 400, paid_count: 0, total_count: 1, progress: 0, status: "active", icon: "elec", due_date: "2026-12-10" } },
  { table: "budgets", id: "budget-بيت", data: { id: "budget-بيت", category: "بيت", monthly_limit: 1800 } },
  { table: "zakat", id: "fam-1", data: { family_id: "fam-1", saved_money: 15000, nisab: 85000 } },
  { table: "debt_plans", id: "fam-1", data: { family_id: "fam-1", method: "avalanche" } },
  { table: "debt_plan_overrides", id: "dpo-club", data: { id: "dpo-club", obligation_id: "club", in_plan: 0, monthly_payment: 300 } },
  { table: "gameya_members", id: "gm-gamaya-1", data: { id: "gm-gamaya-1", round_id: "gr-gamaya", member_name: "أبو كريم", turn_order: 1, paid_this_month: 1 } },
  { table: "unknown_table", id: "x", data: {} },
]);
check("٧ صفوف اتطبقوا", applied.updated, 7);
check("صف مرفوض واحد", applied.skipped.length, 1);
check("التحديث طبق الاسم", st.obligations.find((o) => o.id === "fridge").name, "قسط التلاجة (محدّث)");
check("الإضافة ظهرت", st.obligations.some((o) => o.id === "new-one"), true);
check("budget اتحدّث", st.budgets["بيت"], 1800);
check("zakat savedMoney", st.zakat.savedMoney, 15000);
check("debtPlan method", st.debtPlan.method, "avalanche");
check("override استبعاد", st.debtPlan.excludedIds.includes("club"), true);
check("override دفعة", st.debtPlan.monthlyPayments["club"], 300);
check("عضو جمعية paid", st.obligations.find((o) => o.id === "gamaya").members[0].paidThisMonth, true);

// ---------- 5) طابور الأوفلاين ----------
console.log("== أوفلاين ==");
globalThis.navigator.onLine = false;
(async () => {
  const r1 = await Api.pushChanges([{ table: "expenses", id: "e1", data: {} }], "web");
  check("أوفلاين: اتحفظ في الطابور", r1.queued, true);
  check("الطابور فيه دفعة", Api.outbox().length, 1);

  globalThis.navigator.onLine = true;
  Api.token = "t0ken";
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body) });
    return { ok: true, status: 200, text: async () => JSON.stringify({ applied: 1 }) };
  };
  const sent = await Api.drain();
  check("التفريغ بعت دفعة", sent, 1);
  check("الطابور فضي", Api.outbox().length, 0);
  check("راح على sync/push", calls[0].url.includes("/families/fam-1/sync/push"), true);

  const rejected = [];
  Api.on("change", (ev) => {
    if (ev.type === "pushRejected") rejected.push(ev.error);
  });
  globalThis.navigator.onLine = false;
  await Api.pushChanges([{ table: "expenses", id: "e2", data: {} }], "web");
  globalThis.navigator.onLine = true;
  globalThis.fetch = async () => ({ ok: false, status: 400, text: async () => JSON.stringify({ error: { code: "invalid_field" } }) });
  await Api.drain();
  check("الدفعة المرفوضة اتشالت", Api.outbox().length, 0);
  check("الرفض اتبلّغ", rejected, ["invalid_field"]);

  let lost = null;
  Api.on("authLost", (code) => {
    lost = code;
  });
  globalThis.fetch = async () => ({ ok: false, status: 401, text: async () => JSON.stringify({ error: { code: "session_expired" } }) });
  try {
    await Api.request("GET", "/auth/me");
  } catch (e) {}
  check("التوكن اتمسح بعد 401", Api.token, null);
  check("authLost اتبلّغ", lost, "session_expired");

// ---------- ٢٥) مزامنة الصلاحيات وسجل التغييرات (0039) ----------
console.log("== الصلاحيات وسجل التغييرات ==");
{
  const st = fresh();
  st.permissions = {
    father: { bills: true, budgets: true, goals: true, settings: true },
    mother: { bills: true, budgets: true, goals: true, settings: false },
    kids: { bills: false, budgets: false, goals: false, settings: false }
  };
  st.changeLog = [{ id: "chg-x", at: "2026-12-09T10:00:00.000Z", memberId: "mother", memberName: "أم كريم", role: "mother", area: "budgets", text: "حد ميزانية أكل وشرب: 4000" }];

  const row = E.family_settings.rows(st)[0];
  check("صف العيلة بيشيل مصفوفة الصلاحيات", row.permissions.mother.budgets, true);

  const a = fresh();
  E.family_settings.apply(a, row);
  check("تطبيق صف السيرفر بيرجّع المصفوفة", a.permissions.mother.budgets, true);

  const b = fresh();
  E.family_settings.apply(b, { salary: 25000, reserved: 0, weekly_base: 2400 });
  check("صف قديم بلا مصفوفة مايمسحش المحلي", b.permissions, undefined);

  check("جدول سجل التغييرات موجود", typeof E.change_log, "object");
  const logRows = E.change_log.rows(st);
  check("عدد صفوف السجل", logRows.length, 1);
  check("سجل → اسم الفرد", logRows[0].member_name, "أم كريم");
  check("سجل → القسم", logRows[0].area, "budgets");

  const c = fresh();
  c.changeLog = [];
  E.change_log.apply(c, logRows[0]);
  check("تطبيق صف السجل بيضيفه محليًا", c.changeLog.length, 1);
  check("نص التغيير وصل", c.changeLog[0].text.indexOf("4000") !== -1, true);
  E.change_log.apply(c, Object.assign({}, logRows[0], { id: "chg-y", at: "2026-12-09T11:00:00.000Z", text: "أحدث" }));
  check("الأحدث بيتحط الأول", c.changeLog[0].id, "chg-y");
  E.change_log.apply(c, logRows[0]);
  check("مفيش تكرار لنفس الصف", c.changeLog.filter((x) => x.id === "chg-x").length, 1);

  // مسح السجل لازم يبعت حذف للسيرفر، وإلا السحب بيرجّعه تاني.
  const storeSrc = fs.readFileSync(path.join(HERE, "store.js"), "utf8");
  const StoreClear = new Function(seedSrc + "\n" + storeSrc + "\n; return Store;")();
  StoreClear.load();
  StoreClear.state.changeLog = [
    { id: "chg-a", at: "2026-12-09T10:00:00.000Z", memberId: "father", memberName: "أبو كريم", role: "father", area: "expenses", text: "أ" },
    { id: "chg-b", at: "2026-12-09T11:00:00.000Z", memberId: "father", memberName: "أبو كريم", role: "father", area: "goals", text: "ب" }
  ];
  StoreClear.state.syncDeleted = [];
  StoreClear.clearChangeLog();
  check("مسح السجل بيسيب سطر الأثر", StoreClear.state.changeLog.length, 1);
  const tombs = (StoreClear.state.syncDeleted || []).filter((t) => t.table === "change_log").map((t) => t.id).sort();
  check("مسح السجل بيبعت بصمة حذف لكل صف", tombs, ["chg-a", "chg-b"]);
  const push = Sync.changesFrom(StoreClear.state, "2026-12-09T12:00:00.000Z").filter((x) => x.table === "change_log" && x.deleted);
  check("البصمات بتتحول لصفوف deleted", push.map((x) => x.id).sort(), ["chg-a", "chg-b"]);

  // سجل التغييرات معروض مقلّم (آخر ٥٠). الصف اللي بيخرج من النافذة مش حذف:
  // السيرفر لسه محتفظ بيه، والتقليم مسؤوليته. من غير DISPLAY_CAPPED كان
  // كل صف قديم بيتحسب حذف ويتبعت tombstone بيمسحه من كل الأجهزة.
  const mkLog = (n) => Array.from({ length: n }, (_, i) => ({
    id: "chg-" + i, at: "2026-12-09T10:00:00.000Z", memberId: "father",
    memberName: "أبو كريم", role: "father", area: "expenses", text: "س" + i,
  }));
  const beforeState = { changeLog: mkLog(60), goals: [{ id: "goal-1", name: "هدف" }] };
  const afterState = { changeLog: mkLog(60).slice(1), goals: [] };
  const removed = Sync.removalsBetween(beforeState, afterState);
  check("سجل التغييرات المقلّم مابيبعتش حذف",
        removed.filter((x) => x.table === "change_log"), []);
  check("الحذف الحقيقي في جدول تاني لسه بيتبعت",
        removed.filter((x) => x.table === "goals").map((x) => x.id), ["goal-1"]);
  check("DISPLAY_CAPPED فيه change_log", Sync.DISPLAY_CAPPED.change_log, true);
}

  console.log("");
  console.log("TEST SYNC: " + PASS + " passed, " + FAIL + " failed");
  process.exit(FAIL ? 1 : 0);
})();
