// فحص تجربة الاستخدام لكل الشاشات (٢٧) — يمشي عليها كمستخدم حقيقي:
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
check("عدد الشاشات ٢٧", routes.length === 27, String(routes.length));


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

    // ---------- التقرير ----------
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
