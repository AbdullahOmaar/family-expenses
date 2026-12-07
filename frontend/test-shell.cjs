// فحص الشل (index.html في جذر الريبو): هل الصفحة بتحمّل السكربتات بالترتيب الصح،
// الشاشات الـ٢٧ موجودة بأرقامها، التنقل السفلي شغال، وكل شاشة بترسم محتوى.
// محتاج jsdom (اختياري): لو مش متاح الاختبار بيتخطى بدل ما يفشل.
const fs = require("fs");
const path = require("path");

let JSDOM;
try {
  ({ JSDOM } = require("jsdom"));
} catch {
  console.log("TEST SHELL: SKIP (jsdom مش متاح — npm i -D jsdom لو عايز تشغّله)");
  process.exit(0);
}

const DIR = __dirname;
let pass = 0;
const fails = [];
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) pass++;
  else fails.push(`${name} — got ${JSON.stringify(actual)} expected ${JSON.stringify(expected)}`);
}

// أرقام الشاشات المتوقعة (نفس مفاتيح ROUTES في app.js)
const appSrc = fs.readFileSync(path.join(DIR, "app.js"), "utf8");
const routesBlock = appSrc.slice(appSrc.indexOf("const ROUTES = {"));
const routePairs = [...routesBlock.slice(0, routesBlock.indexOf("};")).matchAll(/^\s{2}([a-z]+):\s*\{\s*el:\s*"([^"]+)"/gm)]
  .map((m) => [m[1], m[2]]);

const errors = [];
JSDOM.fromFile(path.join(DIR, "..", "index.html"), {
  runScripts: "dangerously",
  resources: "usable",
  pretendToBeVisual: true,
  beforeParse(w) {
    w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    w.scrollTo = () => {};
    w.addEventListener("error", (e) => errors.push(String(e.message || e.error)));
  }
}).then((dom) => {
  const w = dom.window;
  setTimeout(() => {
    const d = w.document;
    const sections = [...d.querySelectorAll("main section.screen")].map((s) => s.id);

    check("عدد الشاشات في الشل = عدد ROUTES", sections.length, routePairs.length);
    check("كل شاشة في ROUTES ليها عنصر", routePairs.every(([, id]) => d.getElementById(id)), true);
    check("مفيش شاشة زايدة في الشل", sections.filter((id) => !routePairs.some(([, r]) => r === id)), []);
    check("التنقل السفلي ٤ تبويبات", [...d.querySelectorAll(".bottom-nav .nav-btn")].map((b) => b.dataset.route), ["home", "installments", "bills", "add"]);
    check("عنصر التوست موجود", !!d.getElementById("toast"), true);
    check("لافتة المزامنة موجودة ومخفية", [!!d.getElementById("cloud-banner"), d.getElementById("cloud-banner").hidden], [true, true]);
    check("ترتيب السكربتات", [...d.querySelectorAll("script[src]")].map((x) => x.getAttribute("src").replace("frontend/", "")), ["data.js", "store.js", "config.js", "api.js", "sync.js", "cloud.js", "cloud-sync.js", "app.js"]);
    check("مفيش أخطاء تحميل", errors, []);

    // عدّي التأهيل لو ظاهر (٣ خطوات) لحد ما نوصل لشاشة عادية
    let guard = 0;
    while (d.querySelector("section.screen.active")?.id === "screen-onboarding" && guard++ < 8) {
      const btn = d.querySelector("#screen-onboarding .btn");
      if (!btn) break;
      btn.click();
    }
    const afterOnb = d.querySelector("section.screen.active")?.id;
    check("بعد التأهيل بنستقر على الرئيسية", afterOnb, "screen-home");
    check("الرئيسية فيها محتوى", (d.getElementById("screen-home").innerHTML.length > 500), true);
    check("تبويب الرئيسية نشط", [...d.querySelectorAll(".nav-btn.active")].map((b) => b.dataset.route), ["home"]);

    // التنقل بالتبويبات السفلية
    for (const tab of ["installments", "bills", "add", "home"]) {
      d.querySelector(`.nav-btn[data-route="${tab}"]`).click();
      w.dispatchEvent(new w.HashChangeEvent("hashchange"));
      check(`التبويب ${tab} بيفتح شاشته`, d.querySelector("section.screen.active")?.id, `screen-${tab}`);
      check(`التبويب ${tab} بقى نشط`, d.querySelector(".nav-btn.active")?.dataset.route, tab);
    }

    // كل شاشة بترسم محتوى لما تتفتح بالهاش
    const empty = [];
    for (const [route, id] of routePairs) {
      w.location.hash = "#/" + route;
      w.dispatchEvent(new w.HashChangeEvent("hashchange"));
      const el = d.getElementById(id);
      if (!el || el.innerHTML.trim().length < 20) empty.push(route);
    }
    check("كل شاشة بترسم محتوى", empty, []);

    // عيب معروف اتصلح: زرار جوه list-row بيعصر النص في عمود ضيق
    w.location.hash = "#/home";
    w.dispatchEvent(new w.HashChangeEvent("hashchange"));
    check("مفيش زرار جوه صف list-row في الرئيسية", d.querySelectorAll("#screen-home .list-row button").length, 0);
    w.location.hash = "#/goals";
    w.dispatchEvent(new w.HashChangeEvent("hashchange"));
    check("أزرار الهدف بتلفّ بدل ما تتزنق", d.querySelectorAll("#screen-goals .btn-row.wrap").length > 0, true);

    // كارت المزامنة في الإعدادات
    w.location.hash = "#/settings";
    w.dispatchEvent(new w.HashChangeEvent("hashchange"));
    check("كارت المزامنة موجود", !!d.getElementById("cloudCard"), true);
    check("حالة المزامنة قبل الاتصال", (d.getElementById("cloudStatus") || {}).textContent || "", "مش متصل بسيرفر — كل الشغل محلي في الجهاز، والبيانات بتتحفظ عادي.");
    check("زرار الاتصال موجود", !!d.getElementById("cloudConnectBtn"), true);
    check("بلا اتصال: مفيش كارت تقرير من السيرفر", !!d.getElementById("serverReportBtn"), false);
    check("بلا اتصال: مفيش ملخص سيرفر في الرئيسية", d.getElementById("screen-home").textContent.includes("ملخص السيرفر"), false);
    check("مفيش أخطاء أثناء التنقل", errors, []);

    console.log(`TEST SHELL: ${pass} passed, ${fails.length} failed`);
    if (fails.length) {
      fails.forEach((f) => console.log("  FAIL " + f));
      process.exit(1);
    }
    process.exit(0);
  }, 1200);
}).catch((e) => {
  console.log("TEST SHELL: 0 passed, 1 failed");
  console.log("  FAIL تحميل index.html — " + e.message);
  process.exit(1);
});
