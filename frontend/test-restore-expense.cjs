#!/usr/bin/env node
// ============================================================
// test-restore-expense.cjs — اختبار إجراء «رجّع» (استرجاع مصروف محذوف)
// بلا شبكة وبلا متصفح: Store الحقيقي (data.js + store.js) + طبقة الربط.
// بيغطي:
//   1) الحذف بيرجّع المبلغ للمحفظة وبيسيب بصمة حذف
//   2) «رجّع» بيرجّع نفس الصف بنفس الـid ويخصم المبلغ تاني
//   3) بصمة الحذف بتتشال (وإلا السيرفر هيمسح المصروف تاني في أول مزامنة)
//   4) الاسترجاع المكرر والـid الغلط مرفوضين من غير أي تغيير في الحالة
// التشغيل: node test-restore-expense.cjs — يخرج 1 عند أي فشل.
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
const mem = {};
globalThis.localStorage = {
  getItem: (k) => (k in mem ? mem[k] : null),
  setItem: (k, v) => {
    mem[k] = String(v);
  },
  removeItem: (k) => {
    delete mem[k];
  }
};

const HERE = __dirname;
const seedSrc = fs.readFileSync(path.join(HERE, "data.js"), "utf8");
const storeSrc = fs.readFileSync(path.join(HERE, "store.js"), "utf8");
const Sync = require(path.join(HERE, "sync.js"));

function makeStore() {
  const S = new Function(seedSrc + "\n" + storeSrc + "\n; return Store;")();
  S.load();
  S.state.settings.onboarded = true;
  S.state.expenses = [];
  S.state.syncDeleted = [];
  S.state.deletedExpenses = [];
  return S;
}

const Store = makeStore();
const WALLET = "wallet-cash";
const walletBefore = Store.walletById(WALLET).balance;

// ---------- 1) الحذف ----------
console.log("== الحذف ==");
const exp = Store.addExpense(100, "أكل وشرب", "2026-12-20", { walletId: WALLET });
check("الإضافة بتخصم من المحفظة", Store.walletById(WALLET).balance, walletBefore - 100);

const gone = Store.removeExpense(exp.id);
check("الحذف بيرجّع المصروف المحذوف", gone && gone.id, exp.id);
check("المصروف خرج من القائمة", Store.state.expenses.length, 0);
check("الحذف رجّع المبلغ للمحفظة", Store.walletById(WALLET).balance, walletBefore);
check("الحذف ساب بصمة حذف", Store.state.syncDeleted.filter((t) => t.table === "expenses" && t.id === exp.id).length, 1);
check("الحذف حفظ نسخة من المصروف", (Store.state.deletedExpenses[0] || {}).expense && Store.state.deletedExpenses[0].expense.id, exp.id);

const pushAfterDelete = Sync.changesFrom(Store.state, "2026-12-20T10:00:00Z").filter((c) => c.table === "expenses" && c.id === exp.id);
check("المزامنة بتبعت الحذف كصف deleted", pushAfterDelete.map((c) => c.deleted), [true]);

// ---------- 2) الاسترجاع ----------
console.log("== الاسترجاع ==");
const back = Store.restoreExpense(exp.id);
check("الاسترجاع بيرجّع نفس الـid", back && back.id, exp.id);
check("المصروف رجع بنفس المبلغ والتصنيف", Store.state.expenses.map((e) => [e.id, e.amount, e.category]), [[exp.id, 100, "أكل وشرب"]]);
check("الاسترجاع خصم المبلغ من المحفظة تاني", Store.walletById(WALLET).balance, walletBefore - 100);
check("الاسترجاع شال بصمة الحذف", Store.state.syncDeleted.filter((t) => t.table === "expenses" && t.id === exp.id).length, 0);

const pushAfterRestore = Sync.changesFrom(Store.state, "2026-12-20T10:05:00Z").filter((c) => c.table === "expenses" && c.id === exp.id);
check("المزامنة مبقتش بتبعت deleted للمصروف", pushAfterRestore.map((c) => c.deleted), [false]);

// ---------- 3) الرفض ----------
console.log("== الرفض ==");
const beforeReject = JSON.stringify(Store.state);
const again = Store.restoreExpense(exp.id);
const wrong = Store.restoreExpense("exp-not-there");
check("الاسترجاع المكرر والـid الغلط بيرجعوا null", [again, wrong], [null, null]);
check("المحاولات المرفوضة ماغيّرتش الحالة", JSON.stringify(Store.state), beforeReject);

console.log("\n" + PASS + " passed, " + FAIL + " failed");
process.exit(FAIL ? 1 : 0);
