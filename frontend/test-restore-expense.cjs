#!/usr/bin/env node
// ============================================================
// test-restore-expense.cjs — اختبار إجراء «رجّع» (استرجاع مصروف محذوف)
// بلا شبكة وبلا متصفح: Store الحقيقي (data.js + store.js) + طبقة الربط.
// بيغطي:
//   1) الحذف بيرجّع المبلغ للمحفظة وبيسيب بصمة حذف
//   2) سجل المصاريف المحذوفة (deletedExpensesList) — الأحدث الأول، ونسخة مش مرجع
//   3) «رجّع» بيرجّع نفس الصف بنفس الـid ويخصم المبلغ تاني
//   4) بصمة الحذف بتتشال (وإلا السيرفر هيمسح المصروف تاني في أول مزامنة)
//   5) الاسترجاع المكرر والـid الغلط مرفوضين من غير أي تغيير في الحالة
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

// ---------- 2) سجل المحذوفات ----------
console.log("== سجل المحذوفات ==");
check("القائمة بترجع المصروف المحذوف", Store.deletedExpensesList().map((d) => d.expense.id), [exp.id]);

const exp2 = Store.addExpense(50, "مواصلات", "2026-12-20", { walletId: WALLET });
Store.removeExpense(exp2.id);
// ترتيب زمني مضبوط: exp حُذف الأول، exp2 بعده.
Store.state.deletedExpenses.forEach((d) => {
  if (d.expense.id === exp.id) d.deletedAt = "2026-12-20T10:00:00.000Z";
  if (d.expense.id === exp2.id) d.deletedAt = "2026-12-20T11:00:00.000Z";
});
check("الأحدث حذفاً الأول", Store.deletedExpensesList().map((d) => d.expense.id), [exp2.id, exp.id]);

const listed = Store.deletedExpensesList();
listed[0].expense.amount = 999;
check("القائمة نسخة مش مرجع للحالة", Store.state.deletedExpenses.find((d) => d.expense.id === exp2.id).expense.amount, 50);

// ---------- 3) الاسترجاع ----------
console.log("== الاسترجاع ==");
const back = Store.restoreExpense(exp.id);
check("الاسترجاع بيرجّع نفس الـid", back && back.id, exp.id);
check("المصروف رجع بنفس المبلغ والتصنيف", Store.state.expenses.map((e) => [e.id, e.amount, e.category]), [[exp.id, 100, "أكل وشرب"]]);
check("الاسترجاع خصم المبلغ من المحفظة تاني", Store.walletById(WALLET).balance, walletBefore - 100);
check("الاسترجاع شال بصمة الحذف", Store.state.syncDeleted.filter((t) => t.table === "expenses" && t.id === exp.id).length, 0);
check("الاسترجاع شال المصروف من سجل المحذوفات", Store.deletedExpensesList().map((d) => d.expense.id), [exp2.id]);

const pushAfterRestore = Sync.changesFrom(Store.state, "2026-12-20T10:05:00Z").filter((c) => c.table === "expenses" && c.id === exp.id);
check("المزامنة مبقتش بتبعت deleted للمصروف", pushAfterRestore.map((c) => c.deleted), [false]);

// ---------- 4) الرفض ----------
console.log("== الرفض ==");
const beforeReject = JSON.stringify(Store.state);
const again = Store.restoreExpense(exp.id);
const wrong = Store.restoreExpense("exp-not-there");
check("الاسترجاع المكرر والـid الغلط بيرجعوا null", [again, wrong], [null, null]);
check("المحاولات المرفوضة ماغيّرتش الحالة", JSON.stringify(Store.state), beforeReject);

Store.restoreExpense(exp2.id);
check("السجل بيفضى لما مفيش محذوفات", Store.deletedExpensesList().length, 0);

// id رقم (مش نص): صف جاي من السيرفر ممكن يكون بـid رقم، وdataset في
// الواجهة بيرجّع نص — الاسترجاع لازم يشتغل في الحالتين.
Store.state.expenses.push({ id: 987654, amount: 60, category: "بيت", date: "2026-12-20", owner: "father", walletId: WALLET });
const walletBeforeNum = Store.walletById(WALLET).balance;
Store.removeExpense(987654);
const backNum = Store.restoreExpense("987654");
check("id رقم: الاسترجاع بالـid النصي بيرجّعه ويشيل البصمة", [
  !!backNum,
  Store.state.expenses.some((e) => String(e.id) === "987654"),
  Store.state.syncDeleted.filter((t) => String(t.id) === "987654").length,
  Store.walletById(WALLET).balance
], [true, true, 0, walletBeforeNum]);

// ---------- 5) الواجهة: قسم «مصاريف محذوفة» (jsdom، بيتخطى لو مش متاح) ----------
(async () => {
  let JSDOM;
  try {
    ({ JSDOM } = require("jsdom"));
  } catch (e) {
    console.log("== الواجهة ==");
    console.log("  SKIP فحص الواجهة — jsdom مش متاح (npm i -D jsdom)");
    return finish();
  }
  console.log("== الواجهة ==");
  const dom = await JSDOM.fromFile(path.join(HERE, "..", "index.html"), {
    runScripts: "dangerously",
    resources: "usable",
    pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
      w.scrollTo = () => {};
      w.open = () => null;
      w.print = () => {};
      w.URL.createObjectURL = () => "blob:stub";
      w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function () {};
    }
  });
  await new Promise((r) => setTimeout(r, 1200));
  const w = dom.window;
  const d = w.document;
  const UiStore = w.eval("Store");
  const showScreen = w.eval("showScreen");
  UiStore.updateSettings({ onboarded: true });

  const doomed = UiStore.addExpense(70, "أكل وشرب", "2026-12-20", { walletId: "wallet-cash" });
  UiStore.removeExpense(doomed.id);
  showScreen("add");
  const hasSection = () => [...d.querySelectorAll(".field-label")].some((el) => el.textContent.indexOf("مصاريف محذوفة") >= 0);
  check("قسم «مصاريف محذوفة» بيظهر بعد الحذف", hasSection(), true);

  const btn = d.querySelector('[data-exp-restore="' + doomed.id + '"]');
  check("القسم فيه زر «رجّع» للمصروف المحذوف", btn ? btn.textContent.trim() : null, "رجّع");

  if (btn) btn.click();
  check("الضغط على «رجّع» بيرجّع المصروف للقائمة", UiStore.state.expenses.some((e) => e.id === doomed.id), true);
  check("القسم بيختفي بعد ما السجل يفضى", hasSection(), false);

  dom.window.close();
  finish();
})().catch((e) => {
  FAIL += 1;
  console.log("  FAIL فحص الواجهة — " + (e && e.message ? e.message : e));
  finish();
});

function finish() {
  console.log("\n" + PASS + " passed, " + FAIL + " failed");
  process.exit(FAIL ? 1 : 0);
}
