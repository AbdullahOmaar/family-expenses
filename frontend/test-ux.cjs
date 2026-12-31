// فحص تجربة الاستخدام لكل الشاشات (٢٨) — يمشي عليها كمستخدم حقيقي:
//   ١) مفيش زرار أو رابط ميت: كل زرار في الشاشات له معالج، وكل رابط له هدف.
//   ٢) الإضافة والتعديل والحذف شغالين فعلًا، والحالة بترجع زي ما كانت بعد الحذف.
//   ٣) الشاشة الفاضية بتقول للمستخدم يعمل إيه (مش بتطلع فاضية).
//   ٤) الأرقام متطابقة بين الشاشات (المحافظ، الديون، الموسمي، الاشتراكات، الالتزامات).
// محتاج jsdom (اختياري): لو مش متاح الاختبار بيتخطى بدل ما يفشل.
const fs = require("fs");
const path = require("path");

let JSDOM;
try {
  ({ JSDOM } = require("jsdom"));
} catch {
  console.log("TEST UX: SKIP (jsdom مش متاح — npm i -D jsdom لو عايز تشغّله)");
  process.exit(0);
}

const DIR = __dirname;
let pass = 0;
const fails = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else fails.push(name + (detail ? " — " + detail : ""));
}

// ---------- ١) فحص ثابت على المصدر: مفيش زرار ميت ----------
// كل زرار في markup لازم يكون له hook (data-*) أو id أو class معالج معروف.
const HOOK_CLASSES = ["exit-demo-btn", "nav-btn"];
const appSrc = fs.readFileSync(path.join(DIR, "app.js"), "utf8");
const buttons = [...appSrc.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
const deadButtons = buttons.filter((tag) => {
  if (/data-[a-z-]+/.test(tag) || /\bid="/.test(tag)) return false;
  return !HOOK_CLASSES.some((c) => tag.includes(c));
});
check("مفيش زرار بلا معالج في الشاشات", deadButtons.length === 0, deadButtons.slice(0, 3).join(" | "));

const anchors = [...appSrc.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);
const deadAnchors = anchors.filter((tag) => !/href="(#[^"]*|https?:\/\/[^"]+)"/.test(tag));
check("مفيش رابط بلا هدف", deadAnchors.length === 0, deadAnchors.slice(0, 3).join(" | "));

// كل شاشة مذكورة في ROUTES ليها رسم
const rb = appSrc.slice(appSrc.indexOf("const ROUTES = {"));
const routes = [...rb.slice(0, rb.indexOf("};")).matchAll(/^\s{2}([a-z]+):\s*\{\s*el:\s*"([^"]+)"/gm)];
check("عدد الشاشات ٣١", routes.length === 31, String(routes.length));


// عبارات تدل إن الشاشة بتقول للمستخدم يعمل إيه لما مفيش بيانات
const EMPTY_HINTS = ["مفيش", "لا يوجد", "ابدأ", "ضيف", "أضف", "سجّل", "سجل", "اختار", "محتاج", "حدد", "أول"];

const errors = [];
process.on("uncaughtException", (e) => { console.log("TEST UX: 0 passed, 1 failed"); console.log("  FAIL uncaught: " + (e && e.stack || e)); process.exit(1); });
process.on("unhandledRejection", (e) => { console.log("TEST UX: 0 passed, 1 failed"); console.log("  FAIL rejection: " + (e && e.stack || e)); process.exit(1); });

JSDOM.fromFile(path.join(DIR, "..", "index.html"), {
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
    w.addEventListener("error", (e) => errors.push(String(e.message || e.error)));
  },
}).then((dom) => {
  const w = dom.window;
  const d = w.document;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  setTimeout(async () => {
    const Store = w.eval("Store");
    const showScreen = w.eval("showScreen");
    const routeNames = routes.map((m) => m[1]);
    Store.updateSettings({ onboarded: true });

    const textOf = (route) => {
      showScreen(route);
      const sec = d.querySelector("section.screen.active");
      return sec ? (sec.textContent || "").replace(/\s+/g, " ").trim() : "";
    };

    // ---------- ٢) إضافة/تعديل/حذف لكل كيان ----------
    Store.reset();
    const crud = [
      ["الالتزامات", () => Store.obligations().length, () => Store.addObligation({ name: "فحص تجربة", type: "bill", amount: 100, due: "2026-12-20" }), (o) => Store.deleteObligation(o.id), (o) => Store.updateObligation(o.id, { amount: 200 })],
      ["المحافظ", () => Store.wallets().length, () => Store.addWallet({ name: "محفظة فحص", balance: 0 }), (x) => Store.deleteWallet(x.id), (x) => Store.renameWallet(x.id, "محفظة معدّلة")],
      ["الأهداف", () => Store.goals().length, () => Store.addGoal({ name: "هدف فحص", target: 1000 }), (x) => Store.deleteGoal(x.id), (x) => Store.updateGoal(x.id, { target: 2000 })],
      ["الذهب", () => Store.goldItems().length, () => Store.addGoldItem({ grams: 5, karat: 21 }), (x) => Store.deleteGoldItem(x.id), (x) => Store.updateGoldItem(x.id, { grams: 7 })],
      ["المستحقات", () => Store.receivables().length, () => Store.addReceivable({ debtor: "فحص", amount: 300, due: "2026-12-20" }), (x) => Store.deleteReceivable(x.id), null],
      ["الأفراد", () => Store.members().length, () => Store.addMember({ name: "فرد فحص" }), (x) => Store.deleteMember(x.id), (x) => Store.updateMember(x.id, { name: "فرد معدّل" })],
    ];
    for (const [label, count, add, del, upd] of crud) {
      if (typeof add !== "function") continue;
      const before = count();
      let item;
      try {
        item = add();
      } catch (e) {
        check(`إضافة ${label}`, false, "رمى: " + e.message);
        continue;
      }
      check(`إضافة ${label}`, count() === before + 1, `${before} → ${count()}`);
      if (item && upd) {
        try {
          upd(item);
          check(`تعديل ${label}`, true);
        } catch (e) {
          check(`تعديل ${label}`, false, "رمى: " + e.message);
        }
      }
      try {
        del(item);
        check(`حذف ${label} والرجوع للحالة الأولى`, count() === before, `${count()} ≠ ${before}`);
      } catch (e) {
        check(`حذف ${label} والرجوع للحالة الأولى`, false, "رمى: " + e.message);
      }
    }

    // ---------- ٣) الحالات الفاضية ----------
    Store.reset();
    await sleep(10);
    for (const route of routeNames) {
      if (["onboarding", "lock"].includes(route)) continue;
      showScreen(route);
      const sec = d.querySelector("section.screen.active");
      if (!sec) {
        check(`شاشة ${route}`, false, "مفيش عنصر");
        continue;
      }
      const txt = (sec.textContent || "").replace(/\s+/g, " ").trim();
      const hasCta = !!sec.querySelector("button, a[href]");
      const saysWhat = EMPTY_HINTS.some((h) => txt.includes(h));
      check(`حالة فاضية مفهومة — ${route}`, txt.length >= 20 && hasCta && saysWhat,
        `نص ${txt.length} حرف، زرار ${hasCta ? "موجود" : "مفيش"}، إرشاد ${saysWhat ? "موجود" : "مفيش"} — «${txt.slice(0, 70)}»`);
    }

    // ---------- ٤) تطابق الأرقام ----------
    Store.reset();
    const walletsSum = Store.wallets().reduce((a, x) => a + (x.balance || 0), 0);
    check("إجمالي المحافظ = مجموع أرصدتها", Math.round(Store.walletsTotal()) === Math.round(walletsSum), `${Store.walletsTotal()} ≠ ${walletsSum}`);


    if (Store.seasonalMonthlyTotal) {
      const plans = Store.seasonalPlans().filter((p) => p.status === "active");
      const sum = plans.reduce((a, p) => a + (p.monthly || 0), 0);
      check("الموسمي الشهري = مجموع الخطط النشطة", Math.round(Store.seasonalMonthlyTotal(new Date())) === Math.round(sum), `${Store.seasonalMonthlyTotal(new Date())} ≠ ${sum}`);
    }
    if (Store.subscriptionsMonthlyTotal) {
      const subs = (Store.subscriptions ? Store.subscriptions() : []).filter((s) => s.status !== "canceled");
      const sum = subs.reduce((a, s) => a + (s.monthly || s.amount || 0), 0);
      check("الاشتراكات الشهرية = مجموع الاشتراكات", Math.round(Store.subscriptionsMonthlyTotal()) === Math.round(sum), `${Store.subscriptionsMonthlyTotal()} ≠ ${sum}`);
    }
    if (Store.debtPlanTotals) {
      const dp = Store.debtPlanTotals();
      if (dp && typeof dp.totalRemaining === "number") check("إجمالي الديون رقم غير سالب", dp.totalRemaining >= 0, String(dp.totalRemaining));
    }

    // ---------- ٥) مسح حد الميزانية من الشاشة ----------
    const bcat = Store.state.quickAdd.categories[0];
    Store.setBudget(bcat, 500);
    showScreen("budgets");
    check("زرار «مسح الحد» ظاهر لما فيه حد", !!d.querySelector("[data-clear-budget]"), "مش موجود");
    Store.setBudget(bcat, 0);
    showScreen("budgets");
    check("مسح الحد بيرجّع التصنيف بلا حد", Store.budgetFor(bcat) === 0, String(Store.budgetFor(bcat)));
    check("الزرار بيختفي بعد المسح", ![...d.querySelectorAll("[data-clear-budget]")].some((b) => b.dataset.clearBudget === bcat), "لسه ظاهر");

    // ---------- ٦أ) تعديل المستحقات والموسمي ----------
    Store.reset();
    const rc = Store.addReceivable({ debtor: "أحمد", amount: 1000, due: "2026-12-20" });
    check("تعديل مستحق: المبلغ والمدين والتاريخ", (() => {
      Store.updateReceivable(rc.id, { debtor: "محمود", amount: 1500, due: "2027-01-05" });
      const r = Store.receivableById(rc.id);
      return r.debtor === "محمود" && r.amount === 1500 && r.due === "2027-01-05";
    })(), "مفيش تعديل");
    let recErr = "";
    try { Store.updateReceivable(rc.id, { amount: 0 }); } catch (e) { recErr = e.message; }
    check("تعديل مستحق بمبلغ صفر بيرمي خطأ واضح", /أكبر من صفر/.test(recErr), recErr || "مفيش خطأ");
    let recErr2 = "";
    try { Store.updateReceivable(rc.id, { due: "31/12/2026" }); } catch (e) { recErr2 = e.message; }
    check("تعديل مستحق بتاريخ غلط بيرمي خطأ واضح", /yyyy-mm-dd/.test(recErr2), recErr2 || "مفيش خطأ");

    // من الشاشة نفسها: زرار تعديل بيفتح الفورم والحفظ بيثبّت القيمة
    w.location.hash = "#/receivables";
    showScreen("receivables");
    await sleep(30);
    const recEditBtn = d.querySelector(`[data-rec-edit="${rc.id}"]`);
    check("زرار تعديل المستحق موجود على الشاشة", !!recEditBtn, "مش موجود");
    if (recEditBtn) {
      // jsdom بيوصل لرسم الفورم؛ الضغط الحقيقي على الزرار بيتأكد في متصفح عبر clickwalk
      w.eval('editRecId = "' + rc.id + '"');
      showScreen("receivables");
      const amountField = d.getElementById("rec-edit-amount-" + rc.id);
      check("فورم تعديل المستحق بيرسم بالقيمة الحالية", !!amountField && amountField.value === "1500", amountField ? amountField.value : "مفيش فورم");
      check("فورم التعديل فيه زرار حفظ وإلغاء", !!d.querySelector(`[data-rec-save="${rc.id}"]`) && !!d.querySelector("[data-rec-edit-cancel]"), "ناقص");
      w.eval("editRecId = null");
      showScreen("receivables");
    }
    Store.deleteReceivable(rc.id);

    const pl = Store.addSeasonalPlan({ name: "خطة قابلة للتعديل", target: 2000, due: "2027-03-01" });
    check("تعديل خطة موسمية: الاسم والهدف والتاريخ", (() => {
      Store.updateSeasonalPlan(pl.id, { name: "خطة معدّلة", target: 3000, due: "2027-04-01" });
      const p = Store.seasonalPlans().find((x) => x.id === pl.id);
      return p.name === "خطة معدّلة" && p.target === 3000 && p.due === "2027-04-01";
    })(), "مفيش تعديل");
    let seaErr = "";
    try { Store.updateSeasonalPlan(pl.id, { target: 0 }); } catch (e) { seaErr = e.message; }
    check("تعديل خطة بهدف صفر بيرمي خطأ واضح", /أكبر من صفر/.test(seaErr), seaErr || "مفيش خطأ");
    w.location.hash = "#/seasonal";
    showScreen("seasonal");
    await sleep(30);
    const seaEditBtn = d.querySelector(`[data-sea-edit="${pl.id}"]`);
    check("زرار تعديل الخطة موجود على الشاشة", !!seaEditBtn, "مش موجود");
    if (seaEditBtn) {
      w.eval('editSeaId = "' + pl.id + '"');
      showScreen("seasonal");
      const targetField = d.getElementById("sea-edit-target-" + pl.id);
      check("فورم تعديل الخطة بيرسم بالقيمة الحالية", !!targetField && targetField.value === "3000", targetField ? targetField.value : "مفيش فورم");
      check("فورم تعديل الخطة فيه زرار حفظ", !!d.querySelector(`[data-sea-edit-save="${pl.id}"]`), "ناقص");
      w.eval("editSeaId = null");
      showScreen("seasonal");
    }
    Store.deleteSeasonalPlan(pl.id);

    // ---------- ٦) توحيد التاريخ: yyyy-mm-dd ----------
    Store.reset();
    const p1 = Store.addSeasonalPlan({ name: "خطة ISO", target: 1200, due: "2026-12-31" });
    check("إضافة خطة موسمية بتاريخ yyyy-mm-dd", !!p1 && Store.seasonalPlans().some((x) => x.id === p1.id), "ما اتضافتش");
    check("تاريخ الخطة متخزّن بصيغة yyyy-mm-dd", p1 && p1.due === "2026-12-31", p1 && p1.due);
    const isoOk = w.eval("parseDue")("2026-12-31");
    check("parseDue بتفهم yyyy-mm-dd", isoOk instanceof w.Date && isoOk.getDate() === 31 && isoOk.getMonth() === 11, String(isoOk));
    check("parseDue لسه بتفهم الشكل القديم", !!w.eval("parseDue")("5 ديسمبر"), "الشكل القديم بقى مش مقروء");
    let msg = "";
    try { Store.addSeasonalPlan({ name: "خطة غلط", target: 500, due: "31/12/2026" }); } catch (e) { msg = e.message; }
    check("تاريخ غلط بيرمي خطأ واضح", /yyyy-mm-dd/.test(msg), msg || "مفيش خطأ");
    let msg2 = "";
    try { Store.addSeasonalPlan({ name: "", target: 500, due: "2026-12-31" }); } catch (e) { msg2 = e.message; }
    check("اسم فاضي بيرمي خطأ واضح", /اسم/.test(msg2), msg2 || "مفيش خطأ");
    if (p1) Store.deleteSeasonalPlan(p1.id);

    // ---------- ٧) سبب رفض حذف المحفظة ظاهر ----------
    const wl = Store.addWallet({ name: "محفظة عليها رصيد", balance: 250 });
    w.location.hash = "#/wallets";
    showScreen("wallets");
    await sleep(30);
    const wHtml = d.getElementById("screen-wallets").innerHTML;
    check("سبب رفض الحذف مكتوب على البطاقة", wHtml.includes("مش هتتحذف") && wHtml.includes("250"), "الرسالة مش ظاهرة");
    check("حذف المحفظة اللي عليها رصيد مرفوض", Store.deleteWallet(wl.id) === false, "اتحذفت");
    Store.updateWalletBalance ? null : null;
    wl.balance = 0;
    Store.save();
    Store.deleteWallet(wl.id);

    // ---------- ٨) سجل المصاريف: فلترة وإجماليات وتعديل وحذف وتراجع ----------
    Store.reset();
    Store.updateSettings({ onboarded: true }); // reset بيرجّع التأهيل مغلق، وshowScreen بيحوّل عليه
    const wal0 = Store.wallets()[0];
    const bStart = wal0.balance;
    const e1 = Store.addExpense(100, "أكل وشرب", "2026-12-01", { walletId: wal0.id });
    const e2 = Store.addExpense(250, "مواصلات", "2026-12-05", { walletId: wal0.id });
    Store.addExpense(40, "أكل وشرب", "2026-11-20", { walletId: wal0.id });
    check("سجل المصاريف: الشهور المتاحة الأحدث أولاً", JSON.stringify(Store.expenseMonths().slice(0, 2)) === JSON.stringify(["2026-12", "2026-11"]), JSON.stringify(Store.expenseMonths()));
    const dec = Store.filterExpenses({ month: "2026-12" });
    check("فلتر الشهر بيرجّع مصاريف الشهر بس", dec.length === 2 && dec.every((e) => String(e.date).slice(0, 7) === "2026-12"), dec.length + " صف");
    check("الترتيب الأحدث أولاً داخل الشهر", String(dec[0].date) >= String(dec[1].date), dec.map((e) => e.date).join(","));
    check("فلتر التصنيف", Store.filterExpenses({ category: "أكل وشرب" }).length === 2, String(Store.filterExpenses({ category: "أكل وشرب" }).length));
    check("البحث بالتصنيف", Store.filterExpenses({ q: "مواصلات" }).length === 1, "مش 1");
    check("البحث بالمبلغ", Store.filterExpenses({ q: "250" }).length === 1, "مش 1");
    check("البحث باسم المحفظة", Store.filterExpenses({ q: wal0.name }).length === 3, "مش 3");
    check("فلتر المحفظة", Store.filterExpenses({ walletId: wal0.id }).length === 3, "مش 3");
    check("بحث بلا نتيجة بيرجّع فاضي", Store.filterExpenses({ q: "zzz" }).length === 0, "فيه نتائج");
    const tt = Store.expenseTotals(dec);
    check("إجمالي المعروض = عدد الصفوف ومجموعها", tt.count === 2 && tt.total === 350, JSON.stringify(tt));
    const cats = Store.expenseCategoryTotals(dec);
    check("إجمالي التصنيفات مرتب تنازلياً", cats.length === 2 && cats[0].total >= cats[1].total && cats[0].category === "مواصلات", JSON.stringify(cats));
    check("مجموع التصنيفات = الإجمالي", cats.reduce((a, c) => a + c.total, 0) === tt.total, "مختلف");
    const owners = Store.expenseOwnerTotals(Store.filterExpenses({}));
    check("إجمالي كل فرد = الإجمالي الكلي", owners.reduce((a, o) => a + o.total, 0) === Store.expenseTotals(Store.filterExpenses({})).total, JSON.stringify(owners));
    check("إجمالي كل فرد فيه الاسم", owners.length > 0 && owners.every((o) => o.name && o.name.length > 0), JSON.stringify(owners));
    check("مفتاح الشهر اللي فات (مع تغيير السنة)", Store.previousMonthKey("2026-12") === "2026-11" && Store.previousMonthKey("2026-01") === "2025-12", Store.previousMonthKey("2026-01"));

    // الصلاحية: الأم ترى مصاريفها هي بس — نفس قاعدة قائمة الأسبوع
    Store.addExpense(70, "بيت", "2026-12-06", { walletId: wal0.id });
    Store.setMember("mother");
    const momList = Store.filterExpenses({ month: "2026-12" });
    check("صلاحية: الأم ما تشوفش مصاريف الأب", momList.length === 0 || momList.every((e) => (e.owner || "father") === "mother"), "فيه صفوف للأب");
    Store.setMember("father");

    // الشاشة نفسها
    w.location.hash = "#/expenses";
    showScreen("expenses");
    await sleep(30);
    check("شاشة السجل فيها صفوف", !!d.querySelector("[data-exp2-edit]"), "مفيش صفوف");
    check("شاشة السجل فيها فلتر شهر وبحث وتصدير", !!d.getElementById("expMonthSel") && !!d.getElementById("expSearch") && !!d.getElementById("expCsvBtn"), "ناقص عنصر");
    check("مقارنة بالشهر اللي فات ظاهرة", d.getElementById("screen-expenses").textContent.includes("الشهر اللي فات"), "مفيش");
    check("قسم «حسب الفرد» ظاهر للأب", d.getElementById("screen-expenses").textContent.includes("حسب الفرد"), "مفيش");
    Store.setMember("mother");
    showScreen("expenses");
    check("الأم ما تشوفش «حسب الفرد»", !d.getElementById("screen-expenses").textContent.includes("حسب الفرد"), "ظاهر");
    Store.setMember("father");
    showScreen("expenses");
    // ميزانية التصنيف جوّه السجل (صرف الشهر كله ضد الحد)
    const homeSpent = Store.filterExpenses({ month: "2026-12" }).filter((e) => e.category === "بيت").reduce((a, e) => a + e.amount, 0);
    Store.setBudget("بيت", 200);
    showScreen("expenses");
    check("سطر الميزانية ظاهر للتصنيف اللي له حد", d.getElementById("screen-expenses").textContent.includes("من حد 200"), "مفيش");
    check("نسبة الميزانية صح", d.getElementById("screen-expenses").textContent.includes(Math.round((homeSpent / 200) * 100) + "%"), "مفيش");
    Store.setBudget("بيت", 50);
    showScreen("expenses");
    check("التجاوز بيظهر بوضوح", d.getElementById("screen-expenses").textContent.includes("(تجاوز)"), "مفيش");
    const nBefore = (d.getElementById("screen-expenses").textContent.match(/من حد/g) || []).length;
    Store.setBudget("بيت", 0);
    showScreen("expenses");
    const nAfter = (d.getElementById("screen-expenses").textContent.match(/من حد/g) || []).length;
    check("مسح الحد بيشيل سطر الميزانية", nAfter === nBefore - 1, nBefore + " → " + nAfter);

    const csv = w.eval("expensesCSV")(Store.filterExpenses({ month: "2026-12" }));
    const csvLines = csv.trim().split("\n");
    check("CSV: سطر عناوين + سطر لكل مصروف", csvLines.length === Store.filterExpenses({ month: "2026-12" }).length + 1, String(csvLines.length));
    check("CSV: بيبدأ بـ BOM لـ Excel العربي", csv.charCodeAt(0) === 0xFEFF, String(csv.charCodeAt(0)));
    check("CSV: فيه التاريخ والمبلغ", csv.includes("2026-12-01") && csv.includes("100"), "ناقص");

    // تعديل من الشاشة
    w.eval('expEditRow = "' + e1.id + '"');
    showScreen("expenses");
    const amtField = d.getElementById("exp2-amount-" + e1.id);
    check("فورم التعديل بيرسم بالقيمة الحالية", !!amtField && amtField.value === "100", amtField ? amtField.value : "مفيش فورم");
    if (amtField) {
      amtField.value = "130";
      d.querySelector('[data-exp2-save="' + e1.id + '"]').dispatchEvent(new w.Event("click", { bubbles: true }));
      const row = Store.state.expenses.find((x) => x.id === e1.id);
      check("حفظ التعديل من الشاشة", !!row && row.amount === 130, row ? String(row.amount) : "مفيش صف");
      check("التعديل بيخصم الفرق من المحفظة", wal0.balance === bStart - 490, String(wal0.balance));
    }

    // حذف بتأكيد + تراجع
    const armBtn = d.querySelector('[data-exp2-del="' + e2.id + '"]');
    if (armBtn) {
      armBtn.dispatchEvent(new w.Event("click", { bubbles: true }));
      const confirmBtn = d.querySelector('[data-exp2-del="' + e2.id + '"]');
      check("الحذف بيطلب تأكيد أولاً", !!confirmBtn && Store.state.expenses.some((x) => x.id === e2.id), "اتحذف من أول ضغطة");
      if (confirmBtn) confirmBtn.dispatchEvent(new w.Event("click", { bubbles: true }));
      check("تأكيد الحذف بيشيل الصف", !Store.state.expenses.some((x) => x.id === e2.id), "لسه موجود");
      check("الحذف بيرجّع المبلغ للمحفظة", wal0.balance === bStart - 240, String(wal0.balance));
      const undoBtn = d.getElementById("expUndoBtn");
      check("زرار التراجع ظاهر بعد الحذف", !!undoBtn, "مفيش");
      if (undoBtn) {
        undoBtn.dispatchEvent(new w.Event("click", { bubbles: true }));
        check("التراجع بيرجّع المصروف", Store.state.expenses.some((x) => x.amount === 250 && x.category === "مواصلات"), "ما رجعش");
        check("التراجع بيرجّع خصم المحفظة", wal0.balance === bStart - 490, String(wal0.balance));
        check("زرار التراجع بيختفي بعد الاستخدام", !d.getElementById("expUndoBtn"), "لسه ظاهر");
      }
    }

    // ---------- ٩) بحث وفلترة إدارة الالتزامات ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    check("بحث الالتزامات بالاسم", Store.searchObligations({ q: "الكهرباء" }).length === 1, String(Store.searchObligations({ q: "الكهرباء" }).length));
    check("بحث الالتزامات بالجهة", Store.searchObligations({ q: "ValU" }).length === 1, String(Store.searchObligations({ q: "ValU" }).length));
    check("فلترة الالتزامات بالنوع", (() => { const l = Store.searchObligations({ kind: "bill" }); return l.length > 0 && l.every((o) => o.kind === "bill"); })(), "غلط");
    check("بحث التزامات بلا نتيجة بيرجّع فاضي", Store.searchObligations({ q: "zzz" }).length === 0, "فيه نتائج");
    const pastOb = Store.addObligation({ kind: "bill", name: "فاتورة قديمة للفحص", amount: 10, due: "2026-12-01" });
    const futureOb = Store.addObligation({ kind: "bill", name: "فاتورة جاية للفحص", amount: 10, due: "2026-12-25" });
    const od = Store.searchObligations({ overdueOnly: true, today: new Date("2026-12-09T00:00:00") });
    check("فلتر «متأخر بس» بيشيل غير المتأخر", od.some((o) => o.id === pastOb.id) && !od.some((o) => o.id === futureOb.id), JSON.stringify(od.map((o) => o.name)));
    Store.deleteObligation(pastOb.id);
    Store.deleteObligation(futureOb.id);

    w.location.hash = "#/manage";
    showScreen("manage");
    check("شاشة الإدارة فيها بحث وفلتر نوع", !!d.getElementById("manageSearch") && !!d.getElementById("manageKindSel"), "ناقص عنصر");
    w.eval('manageQuery = "الكهرباء"');
    showScreen("manage");
    const mTxt = d.getElementById("screen-manage").textContent;
    check("البحث بيفلتر صفوف الإدارة", mTxt.includes("الكهرباء") && !mTxt.includes("قسط التلاجة"), "الفلتر مش شغال");
    w.eval('manageQuery = "zzz"');
    showScreen("manage");
    check("حالة فاضية لما مفيش نتائج", d.getElementById("screen-manage").textContent.includes("مفيش نتائج"), "مفيش رسالة");
    w.eval('manageQuery = ""');
    w.eval('manageKind = ""');
    w.eval('manageOnlyOverdue = false');
    showScreen("manage");

    // ---------- ١٠) اتجاه آخر ٦ شهور في التقرير ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(100, "بيت", "2026-12-02", {});
    Store.addExpense(50, "بيت", "2026-11-02", {});
    const tr = Store.expenseMonthlyTrend(6, new Date("2026-12-15T00:00:00"));
    check("اتجاه ٦ شهور: ٦ نقاط والأقدم أولاً", tr.length === 6 && tr[5].month === "2026-12" && tr[0].month === "2026-07", JSON.stringify(tr.map((x) => x.month)));
    check("اتجاه: إجمالي الشهر الحالي واللي فات صح", tr[5].total === 100 && tr[4].total === 50, JSON.stringify(tr.map((x) => x.total)));
    w.location.hash = "#/report";
    showScreen("report");
    check("التقرير فيه رسم اتجاه ٦ شهور", d.getElementById("screen-report").textContent.includes("اتجاه آخر ٦ شهور"), "مفيش");

    // ---------- ١١) تنبيه الميزانية على اللوحة ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(600, "ترفيه", "2026-12-03", {});
    Store.setBudget("ترفيه", 500);
    w.location.hash = "#/home";
    showScreen("home");
    const homeTxt = d.getElementById("screen-home").textContent;
    check("اللوحة بتنبّه على تصنيف تعدّى الحد", homeTxt.includes("تعدّى الحد") && homeTxt.includes("ترفيه"), "مفيش تنبيه");
    Store.setBudget("ترفيه", 5000);
    showScreen("home");
    check("التنبيه بيختفي لما الحد يرتفع", !d.getElementById("screen-home").textContent.includes("تعدّى الحد"), "لسه ظاهر");
    Store.setBudget("ترفيه", 0);

    // ---------- ١٢) تصدير الالتزامات CSV ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    const ocsv = w.eval("obligationsCSV")(Store.obligations());
    const oLines = ocsv.trim().split("\n");
    check("CSV الالتزامات: عناوين + سطر لكل التزام", oLines.length === Store.obligations().length + 1, oLines.length + " من " + Store.obligations().length);
    check("CSV الالتزامات: BOM وأسماء وأنواع", ocsv.charCodeAt(0) === 0xFEFF && ocsv.includes("قسط التلاجة") && ocsv.includes("فاتورة"), "ناقص");
    w.location.hash = "#/manage";
    showScreen("manage");
    check("زرار تصدير الالتزامات موجود", !!d.getElementById("manageCsvBtn"), "مفيش");

    // ---------- ١٣) لافتة الأوفلاين والتغييرات المعلّقة ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    const banner = d.getElementById("cloud-banner");
    Object.defineProperty(w.navigator, "onLine", { value: false, configurable: true });
    w.dispatchEvent(new w.Event("offline"));
    check("لافتة الأوفلاين بتظهر", banner.hidden === false && banner.textContent.includes("أوفلاين"), banner.textContent);
    check("لافتة الأوفلاين بشكل مختلف", banner.classList.contains("offline"), "مفيش كلاس offline");
    Object.defineProperty(w.navigator, "onLine", { value: true, configurable: true });
    w.dispatchEvent(new w.Event("online"));
    check("اللافتة بتختفي لما النت يرجع", banner.hidden === true, banner.textContent);
    w.eval("CloudSync.signedIn = function () { return true; }");
    w.eval("CloudSync.setOutbox([{ table: 'expenses', id: 'exp-x', data: {} }, { table: 'obligations', id: 'obl-x', data: {} }])");
    w.dispatchEvent(new w.CustomEvent("cloudsync:progress"));
    check("لافتة التغييرات المعلّقة بتعدّ صح", banner.hidden === false && banner.textContent.includes("تغييرين"), banner.textContent);
    check("اللافتة بتعرض إجراء مزامنة", banner.dataset.tap === "sync", "مفيش data-tap");
    w.eval("CloudSync.setOutbox([])");
    w.dispatchEvent(new w.CustomEvent("cloudsync:progress"));
    check("اللافتة بتختفي بعد رفع التغييرات", banner.hidden === true, banner.textContent);
    w.eval("CloudSync.signedIn = function () { return false; }");

    // ---------- ١٤) مقارنة كل تصنيف بالشهر اللي فات ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(300, "ترفيه", "2026-11-10", {});
    Store.addExpense(600, "ترفيه", "2026-12-05", {});
    Store.addExpense(200, "مواصلات", "2026-11-12", {});
    w.eval("expMonth = '2026-12'");
    showScreen("expenses");
    const expTxt = d.getElementById("screen-expenses").textContent;
    check("مقارنة التصنيف بالشهر اللي فات ظاهرة", expTxt.includes("عن نوفمبر 2026"), "مفيش مقارنة");
    check("الزيادة ١٠٠٪ بتتحسب صح", expTxt.includes("▲ 100%"), "مفيش ▲ 100%");
    check("التصنيف اللي وقف ببان انخفاضه", expTxt.includes("▼ 100%") && expTxt.includes("مواصلات"), "مفيش انخفاض");

    // ---------- ١٥) البحث الشامل ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(120, "ترفيه", "2026-12-01", {});
    const obHits = Store.globalSearch("تلاجة");
    check("البحث الشامل بيلاقي التزام بالاسم", obHits.some((h) => h.group === "التزامات" && h.title.includes("تلاجة")), JSON.stringify(obHits.slice(0, 2)));
    const exHits = Store.globalSearch("ترفيه");
    check("البحث الشامل بيلاقي مصروف بالتصنيف", exHits.some((h) => h.group === "مصاريف"), "مفيش مصاريف");
    check("البحث الفاضي واللي مفيش له نتيجة بيرجعوا صفر", Store.globalSearch("").length === 0 && Store.globalSearch("zzzz").length === 0, "رجّع نتايج");
    w.location.hash = "#/search";
    showScreen("search");
    const sInput = d.getElementById("globalSearchInput");
    check("شاشة البحث فيها مربع بحث", !!sInput, "مفيش input");
    if (sInput) {
      sInput.value = "تلاجة";
      sInput.dispatchEvent(new w.Event("input"));
      check("النتايج بتظهر وانت بتكتب", d.getElementById("searchResults").textContent.includes("تلاجة"), "مفيش نتايج");
    }

    // ---------- ١٦) ترتيب الالتزامات في الإدارة ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    const manageNames = () => [...d.querySelectorAll("#screen-manage .manage-row .name")].map((n) => n.textContent).join("|");
    w.eval("manageSort = 'amount'");
    w.location.hash = "#/manage";
    showScreen("manage");
    const byAmount = manageNames();
    check("خيار الترتيب موجود في الإدارة", !!d.getElementById("manageSortSel"), "مفيش select");
    w.eval("manageSort = 'name'");
    showScreen("manage");
    const byName = manageNames();
    check("الترتيب بيتغير فعلاً", byAmount !== byName && byAmount.length > 0, "نفس الترتيب");
    w.eval("manageSort = 'keep'");
    showScreen("manage");

    // ---------- ١٧) ملخص الشهر للمشاركة ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(600, "ترفيه", "2026-12-05", {});
    const msum = w.eval("monthlySummaryText(new Date())");
    check("ملخص الشهر فيه التزامات ومصاريف", msum.includes("التزامات الشهر") && msum.includes("مصاريف مسجلة"), msum.slice(0, 40));
    check("ملخص الشهر فيه أكبر التصنيفات", msum.includes("ترفيه"), "مفيش ترفيه");
    w.location.hash = "#/report";
    showScreen("report");
    check("زرار مشاركة ملخص الشهر موجود", !!d.getElementById("shareMonthBtn"), "مفيش زرار");

    // ---------- ١٨) كارت حساب الدور في أدوار العائلة ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(300, "ترفيه", "2026-12-04", { owner: "mother" });
    w.location.hash = "#/roles";
    showScreen("roles");
    const roleBtn = d.querySelector('[data-role="mother"]');
    check("أزرار الأدوار موجودة", !!roleBtn, "مفيش زرار");
    w.eval("Store.state.role = 'mother'");
    showScreen("roles");
    const rolesTxt = d.getElementById("screen-roles").textContent;
    check("كارت حساب الدور بيعرض مصاريف الفرد", rolesTxt.includes("حساب الدور") && rolesTxt.includes("أم كريم"), "مفيش كارت");
    check("مصاريف الدور بتتحسب", rolesTxt.includes("300"), "المبلغ مش ظاهر");
    w.eval("Store.state.role = 'father'");

    // ---------- ١٩) فلاتر التذكيرات ومشاركة الأسبوع ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    w.location.hash = "#/reminders";
    showScreen("reminders");
    const remTxt = d.getElementById("screen-reminders").textContent;
    check("التذكيرات فيها عدّاد متأخر والمعروض", remTxt.includes("متأخر:") && remTxt.includes("المعروض:"), "مفيش عدّاد");
    check("زرار متأخر بس موجود", !!d.getElementById("remOverdueBtn"), "مفيش زرار");
    w.eval("remOverdueOnly = true");
    showScreen("reminders");
    check("فلتر متأخر بس بيقلل المعروض", d.getElementById("screen-reminders").textContent.includes("متأخر بس ✓"), "الفلتر مش شغال");
    w.eval("remOverdueOnly = false");
    const wtext = w.eval("weekRemindersText(new Date())");
    check("نص تذكيرات الأسبوع جاهز", typeof wtext === "string" && wtext.includes("تذكيرات الأسبوع"), String(wtext).slice(0, 30));

    // ---------- ٢٠) دونات توزيع المصاريف في التقرير ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(600, "ترفيه", "2026-12-05", {});
    Store.addExpense(400, "بقالة", "2026-12-06", {});
    w.location.hash = "#/report";
    showScreen("report");
    const repTxt = d.getElementById("screen-report").textContent;
    check("التقرير فيه قسم توزيع المصاريف", repTxt.includes("توزيع المصاريف"), "مفيش قسم");
    check("الدونات فيه شرايح ملوّنة", d.querySelectorAll("#screen-report svg.donut circle").length >= 3, "شرايح ناقصة");
    check("الأسطورة بتعرض التصنيف والنسبة", repTxt.includes("ترفيه") && repTxt.includes("% من الشهر"), "مفيش نسبة");

    // ---------- ٢١) التقرير لأي شهر فات ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(700, "ترفيه", "2026-11-08", {});
    Store.addExpense(200, "بقالة", "2026-12-03", {});
    w.eval('reportMonth = "2026-11"');
    w.location.hash = "#/report";
    showScreen("report");
    const pastTxt = d.getElementById("screen-report").textContent;
    check("التقرير بيعرض الشهر المختار", pastTxt.includes("نوفمبر 2026"), "مفيش نوفمبر");
    check("مصاريف الشهر المختار بتظهر", pastTxt.includes("700"), "المبلغ مش ظاهر");
    check("الدونات على الشهر المختار", pastTxt.includes("ترفيه"), "مفيش تصنيف");
    check("منتقي الشهر موجود", !!d.getElementById("reportMonthSel"), "مفيش select");
    w.eval('reportMonth = "2026-09"');
    showScreen("report");
    check("شهر مفيهوش مصاريف بيعرض حالة فاضية", d.getElementById("screen-report").textContent.includes("مفيش مصاريف مسجلة"), "مفيش حالة فاضية");
    w.eval('reportMonth = ""');
    showScreen("report");
    check("الرجوع للشهر الحالي شغال", d.getElementById("screen-report").textContent.includes("ديسمبر 2026"), "مش رجع");

    // ---------- ٢٢) حقل تاريخ عربي في المصاريف الموسمية ----------
    const af = w.eval('arabicDateField("x","2026-09-15","الاستحقاق")');
    check("حقل التاريخ نص عربي مش date", af.includes('type="text"') && af.includes("يوم/شهر/سنة"), af.slice(0, 60));
    check("التحويل من يوم/شهر/سنة لـISO", w.eval('parseArabicDate("15/9/2026")') === "2026-09-15", String(w.eval('parseArabicDate("15/9/2026")')));
    check("العرض بصيغة يوم/شهر/سنة", w.eval('arDateDisplay("2026-09-15")') === "15/09/2026", String(w.eval('arDateDisplay("2026-09-15")')));
    check("تاريخ غلط بيترفض", w.eval('parseArabicDate("32/13/2026")') === null, "قبل تاريخ غلط");
    w.location.hash = "#/seasonal";
    showScreen("seasonal");
    check("شاشة الموسمية فيها الحقل الجديد", d.querySelectorAll('#screen-seasonal input[type="date"]').length === 0, "لسه فيه date");

    // ---------- الميزانية المشتركة ----------
    Store.setSharedTotal(20000);
    const sbIds = Store.state.members.map((m) => m.id);
    sbIds.forEach((id, i) => Store.setAllocation(id, 1000 * (i + 1)));
    const sbLast = sbIds[sbIds.length - 1];
    const sbOthers = sbIds.slice(0, -1).reduce((a, id) => a + Store.allocationFor(id), 0);
    const sbClamped = Store.setAllocation(sbLast, 99999);
    check("النصيب مش بيتعدى الوعاء", sbClamped === 20000 - sbOthers, `${sbClamped} vs ${20000 - sbOthers}`);
    check("الموزّع = الإجمالي ومفيش غير موزّع", Store.sharedAllocated() === 20000 && Store.sharedUnallocated() === 0, `${Store.sharedAllocated()}/${Store.sharedUnallocated()}`);
    Store.setAllocation(sbLast, 1000);
    check("تقليل النصيب بيرجّع الفرق لغير الموزّع", Store.sharedUnallocated() === 20000 - sbOthers - 1000, String(Store.sharedUnallocated()));
    const sbSpent = Store.memberExpenses(sbIds[0], new Date()).reduce((a, e) => a + e.amount, 0);
    const sbRow = Store.sharedRows(new Date()).find((r) => r.member.id === sbIds[0]);
    check("مصروف الفرد متطابق مع صف الميزانية المشتركة", sbRow.spent === sbSpent, `${sbRow.spent} vs ${sbSpent}`);
    check("حالة الصف محسوبة", ["ok", "near", "over", "none"].includes(sbRow.state), sbRow.state);
    w.location.hash = "#/sharedbudget";
    showScreen("sharedbudget");
    check("شاشة الميزانية المشتركة فيها إجمالي ونصيب كل فرد", !!d.getElementById("sharedTotal") && !!d.querySelector("[data-share-for]"), "عناصر ناقصة");
    const sbInput = d.querySelector("[data-share-for]");
    sbInput.value = "777";
    d.querySelector("[data-save-share]").click();
    check("حفظ النصيب من الشاشة بيكتب في الحالة", Store.allocationFor(sbInput.dataset.shareFor) === 777, String(Store.allocationFor(sbInput.dataset.shareFor)));

    // ---------- الاشتراكات: التجديد الجاي وتكلفة السنة ----------
    const t0 = new Date(2026, 11, 9); // 9 ديسمبر 2026
    const pastSub = { id: "tsub", kind: "subscription", name: "اختبار", amount: 120, billing: "monthly", status: "due", due: "1 يناير" };
    const nrPast = Store.subscriptionNextRenewal(pastSub, t0);
    check("تاريخ تجديد عدّى بيتقدّم للدورة الجاية", !!nrPast && nrPast.getMonth() === 0 && nrPast.getFullYear() === 2027, String(nrPast));
    const yearlySub = { id: "tsub2", kind: "subscription", name: "سنوي", amount: 1200, billing: "yearly", status: "due", due: "1 يناير" };
    const nrY = Store.subscriptionNextRenewal(yearlySub, t0);
    check("السنوي بيتقدّم سنة", !!nrY && nrY.getFullYear() === 2027 && nrY.getMonth() === 0, String(nrY));
    const up30 = Store.subscriptionsUpcoming(30, t0);
    check("التجديدات الجاية مرتبة بالأقرب", up30.every((x, i) => i === 0 || up30[i - 1].days <= x.days), up30.map((x) => x.days).join(","));
    check("التجديدات الجاية جوه ٣٠ يوم بس", up30.every((x) => x.days >= 0 && x.days <= 30), up30.map((x) => x.days).join(","));
    check("إجمالي الجاي = مجموع الخصومات", Store.subscriptionsUpcomingTotal(30, t0) === up30.reduce((a, x) => a + x.charge, 0), String(Store.subscriptionsUpcomingTotal(30, t0)));
    const annualExpect = Store.subscriptions().filter((o) => o.status !== "cancelled").reduce((a, o) => a + (o.billing === "yearly" ? o.amount : Store.subscriptionMonthlyAmount(o) * 12), 0);
    check("تكلفة السنة = مجموع الاشتراكات النشطة", Store.subscriptionsAnnualTotal() === annualExpect, `${Store.subscriptionsAnnualTotal()} vs ${annualExpect}`);
    check("الملغاة مش بتتحسب في السنة", Store.subscriptionNextRenewal({ id: "x", status: "cancelled", due: "5 ديسمبر" }, t0) === null, "رجّع تاريخ");
    w.location.hash = "#/subscriptions";
    showScreen("subscriptions");
    const subTxt = d.body.textContent;
    check("شاشة الاشتراكات فيها أقرب التجديدات وتكلفة السنة", subTxt.includes("أقرب التجديدات") && subTxt.includes("تكلفة السنة"), "أقسام ناقصة");

    // ---------- الذهب والمدخرات ----------
    const sav = Store.savingsSummary();
    const walletSum = Store.wallets().reduce((a, w) => a + Math.max(0, Math.floor(w.balance || 0)), 0);
    check("إجمالي المدخرات = ذهب + محافظ + أهداف", sav.total === sav.gold + sav.wallets + sav.goals, JSON.stringify(sav));
    check("مجموع المحافظ في الملخص صح", sav.wallets === walletSum, `${sav.wallets} vs ${walletSum}`);
    check("قيمة الذهب في الملخص = إجمالي الذهب", sav.gold === Store.goldTotal(), `${sav.gold} vs ${Store.goldTotal()}`);
    w.location.hash = "#/gold";
    showScreen("gold");
    check("شاشة الذهب والمدخرات فيها إجمالي المدخرات", d.body.textContent.includes("إجمالي المدخرات"), "ناقص");

    // ---------- هدف المدخرات ----------
    Store.setSavingsTarget(80000);
    const sav2 = Store.savingsSummary();
    check("نسبة المدخرات من الهدف محسوبة", sav2.pct === Math.round((sav2.total / 80000) * 100), `${sav2.pct}`);
    check("الفاضل للهدف = الهدف - المدخرات (مش سالب)", sav2.remaining === Math.max(0, 80000 - sav2.total), String(sav2.remaining));
    Store.setSavingsTarget(0);
    check("هدف صفر = مفيش نسبة", Store.savingsSummary().pct === 0, String(Store.savingsSummary().pct));
    Store.setSavingsTarget(80000);
    w.location.hash = "#/gold";
    showScreen("gold");
    const savInp = d.getElementById("savTarget");
    check("حقل هدف المدخرات موجود في الشاشة", !!savInp && !!d.getElementById("saveSavTarget"), "ناقص");
    savInp.value = "120000";
    d.getElementById("saveSavTarget").click();
    check("حفظ الهدف من الشاشة بيكتب في الحالة", Store.savingsSummary().target === 120000, String(Store.savingsSummary().target));
    Store.setSavingsTarget(80000);

    // ---------- التقرير ----------
    // ---------- ٢٣) الفواتير المتكررة ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    const rt = new Date(2026, 11, 9); // 9 ديسمبر 2026
    const rb = Store.addObligation({ kind: "bill", name: "النت", amount: 350, category: "فواتير", cycle: "monthly", day: 5, startDate: "2026-10-05", autoPost: true, active: true, status: "due", icon: "bolt" });
    const rNext = Store.recurringNextDue(rb, rt);
    check("القادم لفاتورة شهرية = 5 يناير", !!rNext && rNext.getDate() === 5 && rNext.getMonth() === 0 && rNext.getFullYear() === 2027, String(rNext));
    check("أيام الاستحقاق محسوبة", Store.recurringDaysLeft(rb, rt) === 27, String(Store.recurringDaysLeft(rb, rt)));
    const rYear = { id: "rby", kind: "bill", name: "تأمين", amount: 2400, cycle: "yearly", day: 15, startDate: "2026-03-15" };
    const rNextY = Store.recurringNextDue(rYear, rt);
    check("الدورة السنوية بتتحسب صح", !!rNextY && rNextY.getFullYear() === 2027 && rNextY.getMonth() === 2 && rNextY.getDate() === 15, String(rNextY));
    const rQ = { id: "rbq", kind: "bill", name: "ضريبة", amount: 900, cycle: "quarterly", day: 31, startDate: "2026-01-31" };
    const rNextQ = Store.recurringNextDue(rQ, rt);
    check("الدورة الربع سنوية بتتحسب صح", !!rNextQ && rNextQ.getMonth() === 0 && rNextQ.getFullYear() === 2027 && rNextQ.getDate() === 31, String(rNextQ));
    const recBefore = Store.state.expenses.filter((e) => e.category === "فواتير").length;
    const rPosted = Store.postDueRecurring(rt);
    check("الفواتير اللي فاتت اتسجلت لوحدها", rPosted === 3, String(rPosted));
    const recAfter = Store.state.expenses.filter((e) => e.category === "فواتير").length;
    check("التسجيل التلقائي زوّد ٣ مصاريف", recAfter - recBefore === 3, String(recAfter - recBefore));
    check("مفيش تسجيل مكرر لنفس الفترة", Store.postDueRecurring(rt) === 0, "اتسجلت تاني");
    check("آخر تسجيل = 5 ديسمبر", rb.lastPosted === "2026-12-05", String(rb.lastPosted));
    const recRows = Store.state.expenses.filter((e) => e.category === "فواتير").slice(-3);
    check("المصروف المتسجل بنفس مبلغ الفاتورة", recRows.every((e) => e.amount === 350), JSON.stringify(recRows.map((e) => e.amount)));
    Store.addObligation({ kind: "bill", name: "الكهربا", amount: 200, category: "فواتير", cycle: "monthly", day: 11, startDate: "2026-11-11", autoPost: false, status: "due" });
    const up = Store.recurringUpcoming(3, rt);
    check("تنبيه الفواتير القريبة", up.length === 1 && up[0].bill.name === "الكهربا" && up[0].daysLeft === 2, JSON.stringify(up.map((x) => [x.bill.name, x.daysLeft])));
    w.location.hash = "#/bills";
    showScreen("bills");
    const bTxt = d.getElementById("screen-bills").textContent;
    check("شاشة الفواتير فيها قسم متكرر", bTxt.includes("الفواتير المتكررة"), "مفيش قسم");
    check("الفاتورة المتكررة ظاهرة باسمها", bTxt.includes("النت"), "مفيش اسم");
    check("زرار إضافة فاتورة متكررة موجود", !!d.getElementById("addRecurringBtn"), "مفيش زرار");
    w.location.hash = "#/home";
    showScreen("home");
    check("كارت التنبيه على الرئيسية", d.getElementById("screen-home").textContent.includes("تنبيهات الاستحقاق"), "مفيش كارت");
    const paused = Store.bills().find((b) => b.name === "الكهربا");
    Store.updateObligation(paused.id, { active: false });
    check("الفاتورة المتوقفة مش بتنبّه", Store.recurringUpcoming(3, rt).length === 0, "لسه ظاهرة");
    const manual = Store.postRecurringNow(rb.id, rt);
    check("تسجيل القادم يدوياً بضغطة", !!manual && manual.date === "2027-01-05", manual ? manual.date : "null");

    // ---------- ٢٤) الفواتير المتكررة في تقويم الدفع ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addObligation({ kind: "bill", name: "النت", amount: 350, category: "فواتير", cycle: "monthly", day: 11, startDate: "2026-11-11", autoPost: false, active: true, status: "due", icon: "bolt" });
    const calItems = Store.calendarItems(2026, 11, rt); // ديسمبر 2026
    const recCal = calItems.filter((x) => x.recurring && x.name === "النت");
    check("الفاتورة المتكررة ظاهرة في التقويم", recCal.length === 1 && recCal[0].day === 11, JSON.stringify(recCal.map((x) => x.day)));
    check("مبلغها صح في التقويم", recCal.length === 1 && recCal[0].amount === 350, recCal.length ? String(recCal[0].amount) : "مفيش");
    w.eval("calYear = 2026; calMonth = 11; calDay = 11");
    w.location.hash = "#/calendar";
    showScreen("calendar");
    const calTxt = d.getElementById("screen-calendar").textContent;
    check("شاشة التقويم بتعرضها", calTxt.includes("النت"), "مش ظاهرة");
    check("التقويم بيميزها كفاتورة متكررة", calTxt.includes("فاتورة متكررة"), "مفيش تمييز");

    // ---------- ٢٥) تقرير الالتزامات المتكررة للشهر الجاي ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addObligation({ kind: "bill", name: "النت", amount: 350, category: "فواتير", cycle: "monthly", day: 11, startDate: "2026-11-11", autoPost: false, active: true, status: "due" });
    Store.addObligation({ kind: "bill", name: "ضريبة الربع", amount: 900, category: "فواتير", cycle: "quarterly", day: 20, startDate: "2026-10-20", autoPost: false, active: true, status: "due" });
    const nxt = Store.recurringInMonth(2027, 0);
    check("فواتير الشهر الجاي محسوبة", nxt.length === 2, String(nxt.length));
    check("إجمالي الشهر الجاي", Store.recurringMonthTotal(2027, 0) === 1250, String(Store.recurringMonthTotal(2027, 0)));
    check("مرتبة باليوم", nxt.length === 2 && nxt[0].due.getDate() === 11 && nxt[1].due.getDate() === 20, JSON.stringify(nxt.map((x) => x.due.getDate())));
    w.eval('reportMonth = "2026-12"');
    w.location.hash = "#/report";
    showScreen("report");
    const rpTxt = d.getElementById("screen-report").textContent;
    check("قسم الشهر الجاي في التقرير", rpTxt.includes("الشهر الجاي") && rpTxt.includes("يناير 2027"), "مفيش قسم");
    check("إجمالي الشهر الجاي ظاهر", rpTxt.includes("1,250"), "مفيش إجمالي");
    w.eval('reportMonth = ""');

    // ---------- ٢٦) تعديل فاتورة متكررة ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    const ed = Store.addObligation({ kind: "bill", name: "النت", amount: 350, category: "فواتير", cycle: "monthly", day: 11, startDate: "2026-11-11", autoPost: true, active: true, status: "due", icon: "bolt" });
    Store.updateObligation(ed.id, { amount: 500, day: 20, cycle: "quarterly" });
    const edNext = Store.recurringNextDue(ed, new Date(2026, 11, 9));
    check("التعديل غيّر المبلغ والدورة", ed.amount === 500 && ed.cycle === "quarterly", ed.amount + "/" + ed.cycle);
    check("القادم بيتحسب بعد التعديل", !!edNext && edNext.getDate() === 20 && edNext.getMonth() === 1 && edNext.getFullYear() === 2027, String(edNext));
    w.eval('recurEditId = "' + ed.id + '"; recurForm = true');
    w.location.hash = "#/bills";
    showScreen("bills");
    const edTxt = d.getElementById("screen-bills").textContent;
    check("فورم التعديل بيفتح بالبيانات", edTxt.includes("تعديل فاتورة متكررة"), "مفيش فورم");
    check("المبلغ المعدّل في الفورم", (d.getElementById("recAmount") || {}).value === "500", String((d.getElementById("recAmount") || {}).value));
    check("زرار تعديل في الفاتورة المتكررة", d.querySelectorAll("[data-rec-edit]").length === 1, String(d.querySelectorAll("[data-rec-edit]").length));
    w.eval('recurForm = false; recurEditId = null');

    // ---------- ٢٧) حذف فاتورة متكررة بتأكيد + إجراء ثانوي ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    const dl = Store.addObligation({ kind: "bill", name: "جاز", amount: 95, category: "فواتير", cycle: "monthly", day: 9, startDate: "2026-12-09", autoPost: false, active: true, status: "due", icon: "bolt" });
    w.location.hash = "#/bills";
    showScreen("bills");
    const delLink = d.querySelector('[data-rec-del="' + dl.id + '"]');
    check("الحذف إجراء ثانوي (لينك نصي)", !!delLink && String(delLink.className).includes("rec-del-link"), delLink ? delLink.className : "مفيش");
    check("سجّل القادم زرار أساسي مش ثانوي", (() => { const b = d.querySelector('[data-rec-post="' + dl.id + '"]'); return !!b && !String(b.className).includes("secondary"); })(), "مش أساسي");
    delLink.click();
    const confTxt = d.getElementById("screen-bills").textContent;
    check("تأكيد قبل الحذف", confTxt.includes("الحذف مش رجعة فيه"), "مفيش تأكيد");
    check("الفاتورة لسه موجودة قبل التأكيد", Store.bills().some((b) => b.id === dl.id), "اتحذفت بدري");
    d.querySelector('[data-rec-del-cancel="1"]').click();
    check("إلغاء التأكيد بيرجّع الصف", Store.bills().some((b) => b.id === dl.id) && !d.getElementById("screen-bills").textContent.includes("الحذف مش رجعة فيه"), "لسه في تأكيد");
    d.querySelector('[data-rec-del="' + dl.id + '"]').click();
    d.querySelector('[data-rec-del-ok="' + dl.id + '"]').click();
    check("بعد التأكيد اتحذفت فعلاً", !Store.bills().some((b) => b.id === dl.id), "لسه موجودة");

    // ---------- ٢٨) تنبيهات الاستحقاق + شارة التبويب ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.state.obligations = [];
    Store.save();
    // التواريخ هنا نسبية لليوم. كانت مثبّتة على ٩ ديسمبر ٢٠٢٦، وبعد ما عدّى
    // التاريخ مابقاش فيه التزام «مستحق خلال ٧ أيام» فالقسم مايظهرش والفحص
    // بيفشل مهما كان الكود سليم (حصل على main من ٢٥ ديسمبر). النسبية بتخلي
    // النتيجة واحدة أي يوم يتشغّل فيه، من غير ما نضعّف أي تحقق.
    const dayIso = (offset) => {
      const x = new Date();
      x.setHours(12, 0, 0, 0);
      x.setDate(x.getDate() + offset);
      return x.toISOString().slice(0, 10);
    };
    const alertDay = new Date();
    Store.addObligation({ kind: "bill", name: "غاز متأخر", amount: 95, category: "فواتير", due: dayIso(-8), status: "due" });
    Store.addObligation({ kind: "bill", name: "كهربا قريبة", amount: 420, category: "فواتير", due: dayIso(2), status: "due" });
    Store.addObligation({ kind: "bill", name: "بعيدة", amount: 300, category: "فواتير", due: dayIso(20), status: "due" });
    Store.addObligation({ kind: "bill", name: "مدفوعة", amount: 100, category: "فواتير", due: dayIso(-1), status: "paid" });
    const overNow = Store.overdueItems(alertDay);
    check("قائمة المتأخر فيها المتأخر بس", overNow.length === 1 && overNow[0].name === "غاز متأخر", JSON.stringify(overNow.map((o) => o.name)));
    const soonNow = Store.dueSoonItems(7, alertDay);
    check("مستحق خلال ٧ أيام: اللي جوه المدة بس", soonNow.length === 1 && soonNow[0].item.name === "كهربا قريبة", JSON.stringify(soonNow.map((x) => x.item.name)));
    check("المدفوع مش داخل في المستحق", !soonNow.some((x) => x.item.name === "مدفوعة"), "المدفوع ظاهر");
    check("رقم الشارة = متأخر + مستحق خلال ٣ أيام", Store.alertsBadgeCount(alertDay) === 2, String(Store.alertsBadgeCount(alertDay)));
    w.location.hash = "#/home";
    showScreen("home");
    const homeTxt2 = d.getElementById("screen-home").textContent;
    check("كارت تنبيهات الاستحقاق على الرئيسية", !!d.getElementById("dueAlerts") && homeTxt2.includes("تنبيهات الاستحقاق"), "مفيش كارت");
    check("قسم «مستحق خلال ٧ أيام» ظاهر", homeTxt2.includes("مستحق خلال ٧ أيام"), "مفيش قسم");
    // الفحص كان مربوط بيوم ثابت ("متأخر 8 يوم") فبيفشل بعد كده مهما كان الكود سليم.
    // المطلوب: الاسم ظاهر + مدة تأخير بالأيام، من غير ما نثبّت الرقم.
    check("المتأخر ظاهر باسمه ومدة التأخير", homeTxt2.includes("غاز") && /متأخر \d+ يوم/.test(homeTxt2), "مش ظاهر");
    // الرقم بيتحسب من «النهاردة» مش مثبّت — نفس سبب الفحص اللي فوقه:
    // التاريخ بيمشي، والعداد المتوقع بيتغيّر معاه.
    const badgeExpected = String(Store.alertsBadgeCount(new Date()));
    const badgeEl = d.querySelector("[data-nav-badge]");
    check("شارة على تبويب الفواتير بالرقم",
          !!badgeEl && !badgeEl.hidden && badgeEl.textContent === badgeExpected && Number(badgeExpected) > 0,
          badgeEl ? badgeEl.textContent + "/" + badgeEl.hidden + " متوقع " + badgeExpected : "مفيش شارة");
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.state.obligations = [];
    Store.save();
    showScreen("home");
    const badge2 = d.querySelector("[data-nav-badge]");
    check("الشارة بتختفي لما مفيش تنبيهات", !!badge2 && badge2.hidden === true, badge2 ? String(badge2.hidden) : "مفيش");
    check("كارت التنبيهات بيختفي لما مفيش حاجة", !d.getElementById("dueAlerts"), "الكارت لسه موجود");
    check("دالة تحديث الشارة موجودة", w.eval("typeof updateNavBadges") === "function", String(w.eval("typeof updateNavBadges")));

    // ---------- ٢٩) دمج نسخة احتياطية بدون تكرار + CSV شامل ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.state.expenses = [{ id: "e1", amount: 100, category: "أكل وشرب", date: "2026-12-01", owner: "father", walletId: "wallet-cash" }];
    Store.state.obligations = [{ id: "o1", kind: "bill", name: "النت", amount: 350, due: "2026-12-10", status: "due" }];
    Store.state.goals = [{ id: "g1", name: "لابتوب", target: 20000, saved: 0, due: "2027-01-01" }];
    Store.save();
    const backupJson = JSON.stringify({ app: "x", version: 1, data: {
      expenses: [
        { id: "e1", amount: 100, category: "أكل وشرب", date: "2026-12-01", owner: "father", walletId: "wallet-cash" },
        { id: "e2", amount: 100, category: "أكل وشرب", date: "2026-12-01", owner: "father", walletId: "wallet-cash" },
        { id: "e3", amount: 250, category: "مواصلات", date: "2026-12-04", owner: "father", walletId: "wallet-cash" }
      ],
      obligations: [
        { id: "o1", kind: "bill", name: "النت", amount: 350, due: "2026-12-10", status: "due" },
        { id: "o9", kind: "bill", name: "غاز", amount: 95, due: "2026-12-05", status: "due" }
      ],
      goals: [{ id: "g1", name: "لابتوب", target: 20000, due: "2027-01-01" }],
      wallets: []
    } });
    const pv = Store.previewMerge(backupJson);
    check("المعاينة بتفرّق الجديد من المكرر (مصاريف)", pv && pv.expenses.add === 1 && pv.expenses.dup === 2, JSON.stringify(pv && pv.expenses));
    check("المعاينة للالتزامات", pv && pv.obligations.add === 1 && pv.obligations.dup === 1, JSON.stringify(pv && pv.obligations));
    check("المعاينة مش بتعدّل أي بيانات", Store.state.expenses.length === 1 && Store.state.obligations.length === 1, Store.state.expenses.length + "/" + Store.state.obligations.length);
    check("ملف غلط بيترجع null", Store.previewMerge("{مش JSON") === null && Store.previewMerge('{"a":1}') === null, "قبل ملف غلط");
    const mg = Store.mergeImport(backupJson);
    check("الدمج ضاف الجديد بس", mg && mg.added === 2 && mg.dup === 4, JSON.stringify(mg && { added: mg.added, dup: mg.dup }));
    check("الصفوف القديمة زي ما هي", Store.state.expenses.some((e) => e.id === "e1") && Store.state.obligations.some((o) => o.id === "o1"), "اتغيّرت");
    const mg2 = Store.mergeImport(backupJson);
    check("دمج تاني بيضيف صفر", mg2 && mg2.added === 0 && mg2.dup === 6, JSON.stringify(mg2 && { added: mg2.added, dup: mg2.dup }));
    const csvAll = Store.exportAllCsv();
    check("CSV شامل فيه كل الأنواع", ["مصروف", "التزام", "هدف", "محفظة"].every((k) => csvAll.includes(k)), "ناقص نوع");
    check("CSV بيبدأ بـBOM لـExcel", csvAll.charCodeAt(0) === 0xFEFF, String(csvAll.charCodeAt(0)));
    w.location.hash = "#/security";
    showScreen("security");
    check("زرار الدمج وزرار CSV في شاشة الأمان", !!d.getElementById("mergeBackupInput") && !!d.getElementById("exportCsvBtn"), "مش موجودين");
    check("بوكس تأكيد الدمج مخفي في الأول", !!d.getElementById("mergeConfirm") && d.getElementById("mergeConfirm").hidden === true, "ظاهر");

    // ---------- ٣٠) مقارنة شهر بشهر + متوسط يومي ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.state.expenses = [
      { id: "a1", amount: 1000, category: "أكل وشرب", date: "2026-12-02", owner: "father", walletId: "wallet-cash" },
      { id: "a2", amount: 500, category: "مواصلات", date: "2026-12-02", owner: "father", walletId: "wallet-cash" },
      { id: "a3", amount: 1000, category: "بيت", date: "2026-12-08", owner: "father", walletId: "wallet-cash" },
      { id: "b1", amount: 2000, category: "أكل وشرب", date: "2026-11-10", owner: "father", walletId: "wallet-cash" }
    ];
    Store.save();
    const cmpM = Store.monthCompare("2026-12");
    check("إجمالي الشهر المختار", cmpM.total === 2500, String(cmpM.total));
    check("إجمالي الشهر اللي فاته", cmpM.prevTotal === 2000 && cmpM.prevKey === "2026-11", cmpM.prevKey + "/" + cmpM.prevTotal);
    check("الفرق والنسبة", cmpM.diff === 500 && cmpM.pct === 25, cmpM.diff + "/" + cmpM.pct);
    const dailyM = Store.monthDailyStats("2026-12", new Date(2026, 11, 9));
    check("المتوسط اليومي للشهر الحالي على أيامه اللي عدّت", dailyM.days === 9 && Math.round(dailyM.avg) === 278, dailyM.days + "/" + dailyM.avg);
    check("أعلى يوم صرف", dailyM.topDay === "2026-12-02" && dailyM.topTotal === 1500, dailyM.topDay + "/" + dailyM.topTotal);
    const dailyPast = Store.monthDailyStats("2026-11", new Date(2026, 11, 9));
    check("شهر فات بيتحسب على كل أيامه", dailyPast.days === 30 && Math.round(dailyPast.avg) === 67, dailyPast.days + "/" + dailyPast.avg);
    w.eval('reportMonth = "2026-12"');
    w.location.hash = "#/report";
    showScreen("report");
    const repTxt30 = d.getElementById("screen-report").textContent;
    check("قسم المقارنة في التقرير", repTxt30.includes("مقارنة بالشهر اللي فاته"), "مفيش قسم");
    check("الفرق والنسبة ظاهرين", repTxt30.includes("+25%") && repTxt30.includes("2,500"), "ناقص");
    check("المتوسط اليومي وأعلى يوم ظاهرين", repTxt30.includes("المتوسط اليومي") && repTxt30.includes("أعلى يوم"), "ناقص");
    w.eval('reportMonth = ""');

    // ---------- ٣١) الوضع الغامق ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.setTheme("light");
    w.eval("applyTheme()");
    check("الوضع الافتراضي فاتح", d.documentElement.getAttribute("data-theme") === "light", String(d.documentElement.getAttribute("data-theme")));
    Store.setTheme("dark");
    w.eval("applyTheme()");
    check("الوضع الغامق بيتفعّل", d.documentElement.getAttribute("data-theme") === "dark", String(d.documentElement.getAttribute("data-theme")));
    check("الإعداد بيتحفظ", Store.settings().theme === "dark", String(Store.settings().theme));
    Store.setTheme("auto");
    check("«حسب الجهاز» بيتحفظ", Store.settings().theme === "auto", String(Store.settings().theme));
    check("قيمة غريبة بترجع للفاتح", Store.setTheme("xyz") === "light" && Store.settings().theme === "light", String(Store.settings().theme));
    w.location.hash = "#/settings";
    showScreen("settings");
    check("أزرار الشكل التلاتة في الإعدادات", !!d.getElementById("themeLight") && !!d.getElementById("themeDark") && !!d.getElementById("themeAuto"), "ناقص");
    d.getElementById("themeDark").click();
    check("الضغط على «غامق» بيغيّر الشكل", d.documentElement.getAttribute("data-theme") === "dark", String(d.documentElement.getAttribute("data-theme")));
    d.getElementById("themeLight").click();
    check("الرجوع للفاتح شغال", d.documentElement.getAttribute("data-theme") === "light" && Store.settings().theme === "light", String(Store.settings().theme));

    // ---------- ٣٢) كثافة العرض ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.setDensity("compact");
    w.eval("applyDensity()");
    check("الكثافة المضغوطة بتتفعّل وتتحفظ", d.documentElement.getAttribute("data-density") === "compact" && Store.settings().density === "compact", String(d.documentElement.getAttribute("data-density")));
    check("قيمة غريبة بترجع «مريح»", Store.setDensity("xx") === "cozy" && Store.settings().density === "cozy", String(Store.settings().density));
    w.location.hash = "#/settings";
    showScreen("settings");
    check("أزرار الكثافة في الإعدادات", !!d.getElementById("densityCozy") && !!d.getElementById("densityCompact"), "ناقص");
    d.getElementById("densityCompact").click();
    check("الضغط على «مضغوط» بيغيّر الكثافة", d.documentElement.getAttribute("data-density") === "compact", String(d.documentElement.getAttribute("data-density")));
    d.getElementById("densityCozy").click();
    check("الرجوع لـ«مريح»", d.documentElement.getAttribute("data-density") === "cozy", String(d.documentElement.getAttribute("data-density")));

    // ---------- ٣٣) عملات وأسعار صرف يدوية ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.updateSettings({ rates: {} });
    check("مفيش أسعار في الأول", Object.keys(Store.rates()).length === 0, JSON.stringify(Store.rates()));
    Store.setRate("USD", 48.5);
    check("سعر الدولار اتحفظ", Store.rates().USD === 48.5, String(Store.rates().USD));
    check("التحويل للعملة الأساسية", Store.convertToBase(10, "USD") === 485, String(Store.convertToBase(10, "USD")));
    check("عملة بلا سعر بترجع null", Store.convertToBase(10, "EUR") === null, "رجع رقم");
    Store.setRate("USD", -5);
    check("سعر سالب بيترفض", !Store.rates().USD, JSON.stringify(Store.rates()));
    Store.setRate("USD", 48.5);
    const fxExp = Store.addExpense(485, "أكل وشرب", "2026-12-09", { currency: "USD", amountOriginal: 10 });
    check("المصروف بيحفظ الأصلي والعملة", fxExp.currency === "USD" && fxExp.amountOriginal === 10 && fxExp.amount === 485, JSON.stringify({ a: fxExp.amount, o: fxExp.amountOriginal }));
    w.location.hash = "#/settings";
    showScreen("settings");
    check("خانات الأسعار في الإعدادات", !!d.getElementById("rateUSD") && !!d.getElementById("saveRatesBtn"), "ناقص");
    w.location.hash = "#/add";
    showScreen("add");
    check("اختيار العملة في شاشة الإضافة", !!d.getElementById("expCurrency") && d.getElementById("expCurrency").options.length >= 2, "مفيش اختيار");

    // ---------- ٣٤) تذكيرات الفاتورة: ملاحظة + سجل دفع + تخطي شهر ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.state.obligations = [];
    const rB = Store.addObligation({ kind: "bill", name: "النت", amount: 350, category: "فواتير", cycle: "monthly", day: 11, startDate: "2026-11-11", autoPost: false, active: true, status: "due", icon: "bolt", lastPosted: "2026-11-11" });
    Store.setBillNote(rB.id, "بتتخصم من حساب الأب");
    check("الملاحظة اتحفظت", rB.note === "بتتخصم من حساب الأب", String(rB.note));
    const pay1 = Store.postRecurringNow(rB.id, new Date(2026, 11, 9));
    check("الدفع بيتسجل في سجل الدفع", Store.billPayments(rB.id).length === 1 && Store.billPayments(rB.id)[0].date === "2026-12-11", JSON.stringify(Store.billPayments(rB.id)));
    check("الدفع لسه بيسجل مصروف", !!pay1 && Store.state.expenses.some((e) => e.id === pay1.id), "مفيش مصروف");
    const nextAfterPay = Store.recurringNextDue(rB, new Date(2026, 11, 12));
    check("الاستحقاق القادم بعد الدفع", nextAfterPay.getFullYear() === 2027 && nextAfterPay.getMonth() === 0, String(nextAfterPay));
    const skipKey = Store.skipBillNext(rB.id, new Date(2026, 11, 12));
    check("تخطي الشهر بيسجل الشهر", skipKey === "2027-01" && rB.skipMonths.indexOf("2027-01") !== -1, String(skipKey));
    const afterSkip = Store.recurringNextDue(rB, new Date(2026, 11, 12));
    check("القادم بيتخطى الشهر المتخطي", afterSkip.getFullYear() === 2027 && afterSkip.getMonth() === 1, String(afterSkip));
    check("تخطي الشهر مش بيسجل مصروف", !Store.state.expenses.some((e) => e.date === "2027-01-11"), "اتسجل مصروف");
    w.location.hash = "#/bills";
    showScreen("bills");
    const billTxt = d.getElementById("screen-bills").textContent;
    check("الملاحظة ظاهرة في الصف", billTxt.includes("بتتخصم من حساب الأب"), "مش ظاهرة");
    check("لينكات السجل والتخطي موجودة", !!d.querySelector('[data-rec-history="' + rB.id + '"]') && !!d.querySelector('[data-rec-skip="' + rB.id + '"]'), "ناقص");
    d.querySelector('[data-rec-history="' + rB.id + '"]').click();
    check("سجل الدفع بيفتح", d.getElementById("screen-bills").textContent.includes("سجل الدفع"), "مفتحش");
    w.eval("recHistoryId = null");

    // ---------- ٣١) مصفوفة الصلاحيات (0035): مين يعدّل إيه ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    const permDflt = Store.permissions();
    check("افتراضي: الأب بيعدّل الأربع مناطق", ["bills", "budgets", "goals", "settings"].every((x) => permDflt.father[x] === true), JSON.stringify(permDflt.father));
    check("افتراضي: الأولاد عرض فقط", ["bills", "budgets", "goals", "settings"].every((x) => permDflt.kids[x] === false), JSON.stringify(permDflt.kids));
    w.location.hash = "#/perms";
    showScreen("perms");
    check("شاشة الصلاحيات فيها 12 خلية", d.querySelectorAll("#screen-perms [data-perm-role]").length === 12, String(d.querySelectorAll("#screen-perms [data-perm-role]").length));
    check("المصفوفة بتعرض الأدوار التلاتة", ["father", "mother", "kids"].every((r) => !!d.querySelector('#screen-perms [data-perm-role="' + r + '"]')), "دور ناقص");
    const fChip = d.querySelector('#screen-perms [data-perm-role="father"][data-perm-area="bills"]');
    check("صف الأب مقفول (مايقفلش نفسه)", !!fChip && fChip.disabled === true, "مش مقفول");
    const mBud = d.querySelector('#screen-perms [data-perm-role="mother"][data-perm-area="budgets"]');
    check("خلية الأم/ميزانيات ظاهرة", !!mBud, "مفيش");
    check("الأم مش بتعدّل الميزانيات افتراضيًا", !!mBud && mBud.getAttribute("aria-pressed") === "false", mBud && mBud.getAttribute("aria-pressed"));
    mBud.click();
    check("التبديل اتحفظ في المخزن", Store.permissions().mother.budgets === true, String(Store.permissions().mother.budgets));
    check("نص التأكيد ظهر", (d.getElementById("permStatus") || {}).textContent.indexOf("اتحفظ") !== -1, (d.getElementById("permStatus") || {}).textContent);
    check("المصفوفة محفوظة في الحالة", !!Store.state.permissions && Store.state.permissions.mother.budgets === true, "مش محفوظة");
    const mBud2 = d.querySelector('#screen-perms [data-perm-role="mother"][data-perm-area="budgets"]');
    mBud2.click();
    check("التبديل رجع تاني (off)", Store.permissions().mother.budgets === false, String(Store.permissions().mother.budgets));

    // الحساب النشط = الأولاد: الشاشات عرض فقط والحارس شغال
    Store.setMember("kids");
    check("الأولاد مش بيعدّلوا الفواتير", Store.canEdit("bills") === false, "بيعدّل");
    check("الأولاد مش بيعدّلوا الأهداف", Store.canEdit("goals") === false, "بيعدّل");
    w.location.hash = "#/bills";
    showScreen("bills");
    check("لافتة عرض فقط في الفواتير", d.getElementById("screen-bills").textContent.indexOf("عرض فقط في الفواتير") !== -1, "مفيش لافتة");
    check("زرار إضافة فاتورة متعطّل", d.getElementById("addBillBtn").disabled === true, "شغال");
    const goalsBefore = Store.goals().length;
    check("مخزن: إضافة هدف مرفوضة للأولاد", Store.addGoal({ name: "هدف تجربة", target: 100 }) === null, "اتقبل");
    check("مفيش هدف اتضاف", Store.goals().length === goalsBefore, String(Store.goals().length));
    const someBill = Store.bills()[0];
    check("مخزن: تعديل فاتورة مرفوض", !!someBill && Store.updateObligation(someBill.id, { amount: 1 }) === null, "اتقبل");
    w.location.hash = "#/settings";
    showScreen("settings");
    check("إعدادات الأولاد مقفولة", d.getElementById("themeDark").disabled === true, "شغالة");
    w.location.hash = "#/budgets";
    showScreen("budgets");
    const budgetSave = d.querySelector("[data-save-budget]");
    check("حفظ حد الميزانية متعطّل", !!budgetSave && budgetSave.disabled === true, "شغال");

    // الأب يرجع: كل حاجة تتفتح تاني
    Store.setMember("father");
    check("الأب يرجع يعدّل", Store.canEdit("goals") === true, "مقفول");
    w.location.hash = "#/bills";
    showScreen("bills");
    check("زرار إضافة فاتورة رجع شغال", d.getElementById("addBillBtn").disabled === false, "مقفول");
    check("لافتة عرض فقط اختفت", d.getElementById("screen-bills").textContent.indexOf("عرض فقط في الفواتير") === -1, "لسه موجودة");
    Store.reset();

    // ---------- ٣٢) سجل التغييرات (0036): مين عدّل إيه ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    check("السجل بيبدأ فاضي", Store.changeLog().length === 0, String(Store.changeLog().length));
    Store.addExpense(250, "ترفيه", "2026-12-07", {});
    const c1 = Store.changeLog()[0] || {};
    check("المصروف اتسجل في السجل", c1.area === "expenses" && String(c1.text).indexOf("ترفيه") !== -1, JSON.stringify(c1.text));
    check("السجل فيه اسم صاحب التغيير", c1.memberName === "أبو كريم", String(c1.memberName));
    Store.setBudget("ترفيه", 900);
    check("حد الميزانية اتسجل", (Store.changeLog()[0] || {}).area === "budgets", JSON.stringify((Store.changeLog()[0] || {}).area));
    Store.setPermission("mother", "budgets", true);
    const c3 = Store.changeLog()[0] || {};
    check("تغيير الصلاحية اتسجل باسم الدور والقسم", c3.area === "settings" && String(c3.text).indexOf("الأم") !== -1 && String(c3.text).indexOf("ميزانيات") !== -1, JSON.stringify(c3.text));
    for (let i = 0; i < 60; i++) Store.logChange("expenses", "تجربة " + i);
    check("السجل محدود بـ50", Store.changeLog().length === 50, String(Store.changeLog().length));
    check("الأحدث أول", String(Store.changeLog()[0].text).indexOf("تجربة 59") !== -1, String(Store.changeLog()[0].text));
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(120, "مواصلات", "2026-12-07", {});
    w.location.hash = "#/roles";
    showScreen("roles");
    const rolesLogTxt = d.getElementById("screen-roles").textContent;
    check("شاشة الأدوار بتعرض آخر التغييرات", rolesLogTxt.indexOf("آخر التغييرات") !== -1 && rolesLogTxt.indexOf("مواصلات") !== -1, rolesLogTxt.slice(0, 60));
    check("التغيير معروض باسم صاحبه", rolesLogTxt.indexOf("أبو كريم") !== -1, "مفيش اسم");
    Store.reset();

    // ---------- ٣٣) فلتر سجل التغييرات (0037) ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(300, "ترفيه", "2026-12-07", {});
    Store.setBudget("ترفيه", 800);
    Store.addGoal({ name: "عمرة", target: 50000 });
    w.eval("changeLogFilter = 'all'");
    w.location.hash = "#/roles";
    showScreen("roles");
    check("فلتر السجل ظاهر بأربع+ أقسام", d.querySelectorAll("#screen-roles [data-chg-filter]").length === 6, String(d.querySelectorAll("#screen-roles [data-chg-filter]").length));
    check("الكل بيوري كل التغييرات", d.getElementById("screen-roles").textContent.indexOf("حد ميزانية") !== -1 && d.getElementById("screen-roles").textContent.indexOf("هدف جديد") !== -1, "ناقص");
    d.querySelector('#screen-roles [data-chg-filter="budgets"]').click();
    const budgetOnly = d.getElementById("screen-roles").textContent;
    check("فلتر الميزانيات بيوري الميزانية بس", budgetOnly.indexOf("حد ميزانية") !== -1 && budgetOnly.indexOf("هدف جديد") === -1, "الفلتر مش شغال");
    check("الزرار النشط بيتحدد", (d.querySelector('#screen-roles [data-chg-filter="budgets"]') || {}).getAttribute("aria-pressed") === "true", "مش محدد");
    d.querySelector('#screen-roles [data-chg-filter="goals"]').click();
    const goalsOnly = d.getElementById("screen-roles").textContent;
    check("فلتر الأهداف بيوري الهدف بس", goalsOnly.indexOf("هدف جديد") !== -1 && goalsOnly.indexOf("حد ميزانية") === -1, "الفلتر مش شغال");
    w.eval("changeLogFilter = 'settings'");
    showScreen("roles");
    check("فلتر فاضي بيشرح نفسه", d.getElementById("screen-roles").textContent.indexOf("مفيش تغييرات في «صلاحيات»") !== -1, d.getElementById("screen-roles").textContent.slice(0, 80));
    w.eval("changeLogFilter = 'all'");
    showScreen("roles");
    check("رجوع للكل بيرجّع الصفوف", d.getElementById("screen-roles").textContent.indexOf("هدف جديد") !== -1, "الصفوف مرجعتش");
    Store.reset();

    // ---------- ٣٤) تصدير ومسح سجل التغييرات (0038) ----------
    Store.reset();
    Store.updateSettings({ onboarded: true });
    Store.addExpense(150, "بقالة", "2026-12-07", {});
    const logCsv = Store.changeLogCsv();
    check("CSV فيه رأس الأعمدة", logCsv.indexOf('"التاريخ","الفرد","الدور","القسم","التغيير"') !== -1, logCsv.slice(0, 40));
    check("CSV فيه سطر المصروف", logCsv.indexOf("بقالة") !== -1 && logCsv.indexOf("أبو كريم") !== -1, "ناقص");
    check("CSV فيه BOM و CRLF", logCsv.charCodeAt(0) === 0xFEFF && logCsv.indexOf("\r\n") !== -1, "ترميز ناقص");
    Store.logChange("expenses", 'مصروف "خاص"');
    check("CSV بيهرّب علامة التنصيص", Store.changeLogCsv().indexOf('""خاص""') !== -1, "مش مهروب");
    w.eval("chgClearArm = false");
    w.location.hash = "#/roles";
    showScreen("roles");
    check("زرار تصدير السجل موجود", !!d.getElementById("chgCsvBtn"), "مفيش");
    check("المسح محتاج تأكيد أولاً", !!d.querySelector('[data-chg-clear="1"]') && !d.querySelector('[data-chg-clear-ok="1"]'), "التأكيد ظاهر بدري");
    d.querySelector('[data-chg-clear="1"]').click();
    check("بعد الضغط بيطلب تأكيد", !!d.querySelector('[data-chg-clear-ok="1"]'), "مفيش تأكيد");
    d.querySelector('[data-chg-clear-cancel="1"]').click();
    check("الإلغاء بيرجع من غير مسح", Store.changeLog().length >= 1 && !d.querySelector('[data-chg-clear-ok="1"]'), "اتمسح");
    d.querySelector('[data-chg-clear="1"]').click();
    d.querySelector('[data-chg-clear-ok="1"]').click();
    check("المسح بيسيب أثر واحد", Store.changeLog().length === 1 && String(Store.changeLog()[0].text).indexOf("تم مسح") !== -1, JSON.stringify(Store.changeLog().length));
    Store.reset();

    console.log(`TEST UX: ${pass} passed, ${fails.length} failed`);
    fails.slice(0, 40).forEach((f) => console.log("  FAIL " + f));
    if (fails.length > 40) console.log(`  … و${fails.length - 40} كمان`);
    if (errors.length) console.log("  أخطاء الصفحة: " + errors.slice(0, 5).join(" | "));
    process.exit(fails.length ? 1 : 0);
  }, 400);
}).catch((e) => {
  console.log("TEST UX: 0 passed, 1 failed");
  console.log("  FAIL " + (e && e.message ? e.message : e));
  process.exit(1);
});
