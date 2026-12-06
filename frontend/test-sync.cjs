#!/usr/bin/env node
// ============================================================
// test-sync.cjs — اختبار طبقة الربط (frontend/api.js + sync.js)
// بلا شبكة: fetch وlocalStorage مستبدلين. يختبر:
//   1) خرائط الحقول Store ↔ جداول السيرفر (اتجاهين)
//   2) توليد دفعة التغييرات من حالة Store
//   3) تطبيق صفوف السيرفر على الحالة (تحديث وإضافة)
//   4) طابور الأوفلاين في api.js (حفظ، تفريغ، رفض دائم)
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
const localStorageStub = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v);
  },
  removeItem: (k) => {
    delete store[k];
  },
};
globalThis.localStorage = localStorageStub;
globalThis.navigator = { onLine: true };
globalThis.location = undefined;

const HERE = __dirname;
const Sync = require(path.join(HERE, "sync.js"));
const Api = require(path.join(HERE, "api.js"));

// SEED من data.js (ملف مش module — بنقيّمه في دالة)
const seedSrc = fs.readFileSync(path.join(HERE, "data.js"), "utf8");
const SEED = new Function(seedSrc + "\n; return SEED;")();
const state = JSON.parse(JSON.stringify(SEED));

// ---------- 1) الخرائط ----------
console.log("== الخرائط ==");
const fridge = SEED.obligations.find((o) => o.id === "fridge");
const fridgeRow = Sync.MAPS.obligations.toServer(fridge);
check("obligation → type", fridgeRow.type, "installment");
check("obligation → title", fridgeRow.title, "قسط التلاجة");
check("obligation → amount", fridgeRow.amount, 1200);
check("obligation → paid_count", fridgeRow.paid_count, 8);
check("obligation → total_count", fridgeRow.total_count, 12);
check("obligation → status active", fridgeRow.status, "active");
check("obligation → family_id", fridgeRow.family_id, "fam-1");
check("حقل مش موجود مش بيتكتب", "due" in fridgeRow, false);

const back = Sync.MAPS.obligations.fromServer({
  id: "fridge", type: "installment", title: "قسط التلاجة", entity: "ValU",
  amount: 1200, paid_count: 8, total_count: 12, progress: 66, status: "active", icon: "fridge",
  due_date: "2026-12-01",
});
check("server → kind", back.kind, "installment");
check("server → monthly", back.monthly, 1200);
check("server → status due", back.status, "due");
check("server → due_date", back.due, "2026-12-01");

const member = Sync.MAPS.users.toServer(SEED.members[2]);
check("member → permissions", member.permissions, "envelope");
check("member → allowance_weekly", member.allowance_weekly, 300);

const settingsRow = Sync.MAPS.family_settings.toServer(SEED);
check("settings → weekly_base", settingsRow.weekly_base, 2400);
check("settings → kids_envelope_weekly", settingsRow.kids_envelope_weekly, 300);
check("settings → id = family", settingsRow.family_id, "fam-1");

const expRow = Sync.MAPS.expenses.toServer({
  id: "exp-1", amount: 250, category: "أكل وشرب", date: "2026-11-25",
  owner: "father", walletId: "wallet-cash",
});
check("expense → user_id", expRow.user_id, "father");
check("expense → wallet_id", expRow.wallet_id, "wallet-cash");

// ---------- 2) دفعة التغييرات ----------
console.log("== changesFrom ==");
const changes = Sync.changesFrom(state, "2026-11-25T10:00:00Z");
const tables = changes.map((c) => c.table);
// الجداول الفاضية (expenses, allowance_requests في البذرة) مش بتولّد تغييرات
check("عدد الجداول المغطاة", new Set(tables).size, 4);
check("جدول فاضي مش بيولّد تغيير", tables.includes("expenses"), false);
check("عدد الأعضاء", changes.filter((c) => c.table === "users").length, 3);
check("عدد المحافظ", changes.filter((c) => c.table === "wallets").length, 3);
check("إعدادات واحدة", changes.filter((c) => c.table === "family_settings").length, 1);
check("id الإعدادات = fam-1",
  changes.find((c) => c.table === "family_settings").id, "fam-1");
check("updatedAt محفوظ", changes[0].updatedAt, "2026-11-25T10:00:00Z");
check("deleted=false", changes[0].deleted, false);
check("كل تغيير له id", changes.every((c) => typeof c.id === "string" && c.id.length > 0), true);

// ---------- 3) تطبيق صفوف السيرفر ----------
console.log("== applyRows ==");
const applied = Sync.applyRows(state, [
  { table: "obligations", id: "fridge", data: { id: "fridge", type: "installment",
    title: "قسط التلاجة (محدّث)", entity: "ValU", amount: 1300, paid_count: 9,
    total_count: 12, progress: 75, status: "active", icon: "fridge", due_date: "2026-12-01" } },
  { table: "obligations", id: "new-one", data: { id: "new-one", type: "bill",
    title: "فاتورة كهرباء", entity: "شركة الكهرباء", amount: 400, paid_count: 0,
    total_count: 1, progress: 0, status: "active", icon: "elec", due_date: "2026-12-10" } },
  { table: "unknown_table", id: "x", data: {} },
]);
check("صفين اتطبقوا", applied.updated, 2);
check("صف مرفوض واحد", applied.skipped.length, 1);
const f2 = state.obligations.find((o) => o.id === "fridge");
check("التحديث طبق الاسم", f2.name, "قسط التلاجة (محدّث)");
check("التحديث طبق المبلغ", f2.monthly, 1300);
check("الإضافة ظهرت", state.obligations.some((o) => o.id === "new-one"), true);

// ---------- 4) طابور الأوفلاين ----------
console.log("== أوفلاين ==");
globalThis.navigator.onLine = false;
(async () => {
  const r1 = await Api.pushChanges([{ table: "expenses", id: "e1", data: {} }], "web");
  check("أوفلاين: اتحفظ في الطابور", r1.queued, true);
  check("الطابور فيه دفعة", Api.outbox().length, 1);

  // رجوع الاتصال: تفريغ الطابور عبر fetch متظاهر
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

  // دفعة مرفوضة دائمًا (400) تتشال من الطابور ومتُبلَّغ
  const rejected = [];
  Api.on("change", (ev) => {
    if (ev.type === "pushRejected") rejected.push(ev.error);
  });
  globalThis.navigator.onLine = false;
  await Api.pushChanges([{ table: "expenses", id: "e2", data: {} }], "web");
  globalThis.navigator.onLine = true;
  globalThis.fetch = async () => ({ ok: false, status: 400, text: async () => JSON.stringify({ error: { code: "invalid_field" } }) });
  const sent2 = await Api.drain();
  check("الدفعة المرفوضة اتشالت", Api.outbox().length, 0);
  check("الرفض اتبلّغ", rejected, ["invalid_field"]);

  // 401 session_expired بيمسح التوكن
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

  console.log("");
  console.log("TEST SYNC: " + PASS + " passed, " + FAIL + " failed");
  process.exit(FAIL ? 1 : 0);
})();
