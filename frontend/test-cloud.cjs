#!/usr/bin/env node
// ============================================================
// test-cloud.cjs — اختبار ربط الواجهة بالسيرفر (frontend/cloud.js)
// قسمان:
//   (أ) بلا شبكة: fetch متظاهر — تتبّع التغييرات، الدفع، الأوفلاين،
//       401، اللافتة، نص الحالة.
//   (ب) تكامل حقيقي: يشغّل backend/server.py على قاعدة مؤقتة (schema+seed)
//       ويدخل ويعدّل ويزامن بجهازين — يتخطى نفسه لو python3 مش موجود.
// التشغيل: node test-cloud.cjs — يخرج 1 عند أي فشل.
// ============================================================
const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawn, spawnSync } = require("child_process");

const HERE = __dirname;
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// fetch الحقيقي بيتاخد قبل ما نستبدله بالوهمي — قسم التكامل بيستخدمه.
const realFetch = globalThis.fetch;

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

const Sync = require(path.join(HERE, "sync.js"));
const Api = require(path.join(HERE, "api.js"));
const Cloud = require(path.join(HERE, "cloud.js"));
const seedSrc = fs.readFileSync(path.join(HERE, "data.js"), "utf8");
const SEED = new Function(seedSrc + "\n; return SEED;")();

// Store حقيقي (data.js + store.js في نفس النطاق) — بنفس منطق التطبيق.
function makeStore() {
  const storeSrc = fs.readFileSync(path.join(HERE, "store.js"), "utf8");
  const S = new Function(seedSrc + "\n" + storeSrc + "\n; return Store;")();
  S.state = JSON.parse(JSON.stringify(SEED));
  return S;
}

// ---------- سيرفر وهمي ----------
const server = {
  token: "tok-1",
  pushes: [],
  fail: null, // {status, code} للتحكم في الردود
  rows: [], // changes اللي بيرجعها pull
  mode: "ok",
};
function jsonResponse(status, obj) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(obj),
  };
}
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  const body = opts && opts.body ? JSON.parse(opts.body) : {};
  if (server.fail) {
    const f = server.fail;
    return jsonResponse(f.status, { error: { code: f.code, message: f.code } });
  }
  if (u.endsWith("/auth/login")) return jsonResponse(200, { token: server.token, user: { id: "father", name: "أبو كريم" } });
  if (u.endsWith("/auth/logout")) return jsonResponse(200, { ok: true });
  if (u.includes("/sync/push")) {
    server.pushes.push(body);
    return jsonResponse(200, { applied: (body.changes || []).length, conflicts: [], serverTime: "2026-12-06T00:00:00.000Z" });
  }
  if (u.includes("/sync/pull")) return jsonResponse(200, { changes: server.rows, count: server.rows.length, serverTime: "2026-12-06T00:00:00.000Z" });
  return jsonResponse(404, { error: { code: "not_found" } });
};

(async function unit() {
  console.log("== (أ) بلا شبكة ==");
  const Store = makeStore();
  let saves = 0;
  const realSave = Store.save.bind(Store);
  Store.save = () => {
    saves += 1;
    return realSave();
  };
  Cloud.init({ Api, Store, Sync });
  const banner = { hidden: true, textContent: "" };
  globalThis.document = { getElementById: (id) => (id === "cloud-banner" ? banner : null), addEventListener() {}, visibilityState: "visible" };

  check("قبل الدخول: الحالة محلية", Cloud.status().signedIn, false);
  check("نص الحالة قبل الدخول", Cloud.statusText().startsWith("مش متصل بسيرفر"), true);
  check("اللافتة مخفية قبل الدخول", banner.hidden, true);

  // تعديل محلي → الجداول اللي اتغيرت بس
  Store.state.expenses.push({ id: "exp-x", amount: 100, category: "أكل وشرب", date: "2026-12-06", owner: "father", walletId: "wallet-cash" });
  Store.save();
  check("حفظ محلي: جداول متسخة = expenses", Cloud._internals.dirty, ["expenses"]);

  check("دفع بلا توكن بيتخطى", (await Cloud.flushNow()).reason, "not_signed_in");
  check("مفيش دفعات اتبعتت", server.pushes.length, 0);

  // دخول + سحب أول مرة
  server.rows = [
    { table: "family_settings", id: "fam-1", data: { family_id: "fam-1", salary: 31000, reserved: 14350, weekly_base: 2400 }, updatedAt: "2026-12-06T05:00:00.000Z", deleted: false },
    { table: "users", id: "father", data: { id: "father", family_id: "fam-1", name: "أبو كريم", role: "father", permissions: "all", income: 25000 }, updatedAt: "2026-12-06T05:00:01.000Z", deleted: false },
  ];
  const login = await Cloud.signIn({ memberId: "father", pin: "1234", baseUrl: "http://srv.test" });
  check("الدخول نجح", login.ok, true);
  check("الاسم من السيرفر", Cloud.status().member, "أبو كريم");
  check("السحب طبّق راتب السيرفر", Store.state.salary, 31000);
  check("المؤشر = أحدث updatedAt", Cloud.status().cursor, "2026-12-06T05:00:01.000Z");
  check("المؤشر اتحفظ في التخزين", localStorage.getItem(Cloud.CURSOR_KEY), "2026-12-06T05:00:01.000Z");
  check("التوكن اتحفظ", Api.token, "tok-1");

  // أول اتصال: السيرفر مرجع — التغيير المحلي اللي قبل الدخول بيتسقط مش بيتبعت
  await sleep(30);
  check("التغيير المحلي قبل الدخول اتسقط", login.dropped, ["expenses"]);
  check("مفيش دفع للسيرفر عند أول اتصال", server.pushes.length, 0);
  check("بعد الدخول: مفيش معلّق", Cloud.status().pending, 0);

  // تعديل جديد → flushNow صريح
  const before = server.pushes.length;
  Store.state.salary = 32000;
  Store.save();
  await Cloud.flushNow();
  check("دفعة جديدة اتبعتت", server.pushes.length, before + 1);
  check("الدفعة فيها family_settings بس", [...new Set(server.pushes[server.pushes.length - 1].changes.map((c) => c.table))], ["family_settings"]);
  check("lastSync اتسجّل", !!Cloud.status().lastSync, true);

  // أوفلاين: التغيير بيتخزن في الطابور
  globalThis.navigator.onLine = false;
  Store.state.salary = 33000;
  Store.save();
  const queued = await Cloud.flushNow();
  check("أوفلاين: اتحفظ في الطابور", queued.queued, true);
  check("أوفلاين: معلّق ١", Cloud.status().pending, 1);
  check("أوفلاين: اللافتة ظاهرة", banner.hidden, false);
  check("أوفلاين: نص اللافتة", banner.textContent.startsWith("أوفلاين"), true);

  // رجوع الاتصال: التفريغ
  globalThis.navigator.onLine = true;
  const drained = await Api.drain();
  check("التفريغ بعت الدفعة", drained, 1);
  check("الطابور فضى", Api.outbox().length, 0);
  await Cloud.pullNow();
  check("بعد الرجوع: مفيش معلّق", Cloud.status().pending, 0);
  check("بعد الرجوع: اللافتة اتخفت", banner.hidden, true);

  // 401: التوكن بيتمسح والحالة بترجع محلية
  server.fail = { status: 401, code: "session_expired" };
  const lost = await Cloud.pullNow();
  check("401: الخطأ اتبلّغ", lost.error, "session_expired");
  check("401: التوكن اتمسح", Api.token, null);
  check("401: الحالة بقت محلية", Cloud.status().signedIn, false);
  check("401: نص الحالة", Cloud.statusText().startsWith("مش متصل بسيرفر"), true);
  server.fail = null;

  // تعارضات: بتتعد في الحالة
  await Cloud.signIn({ memberId: "father" });
  server.pushes.length = 0;
  globalThis.fetch = (orig => async (url, opts) => {
    if (String(url).includes("/sync/push"))
      return jsonResponse(200, { applied: 1, conflicts: [{ table: "expenses", id: "exp-x" }], serverTime: "2026-12-06T00:00:00.000Z" });
    return orig(url, opts);
  })(globalThis.fetch);
  Store.state.salary = 34000;
  Store.save();
  await Cloud.flushNow();
  check("التعارضات بتتسجّل", Cloud.status().conflicts, 1);
  check("نص الحالة بيقول فيه تعارض", Cloud.statusText().includes("تعارض"), true);

  // ---------- (ب) تكامل حقيقي مع السيرفر ----------
  console.log("== (ب) تكامل حقيقي مع backend/server.py ==");
  const hasPython = spawnSync("python3", ["--version"]).status === 0;
  if (!hasPython) {
    console.log("  SKIP python3 مش متاح");
  } else {
    await e2e();
  }

  console.log(`TEST CLOUD: ${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})().catch((e) => {
  console.log("TEST CLOUD: 0 passed, 1 failed");
  console.log("  FAIL استثناء — " + (e && e.stack ? e.stack.split("\n")[0] : e));
  process.exit(1);
});

async function e2e() {
  const backend = path.join(HERE, "..", "backend");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "idea07-e2e-"));
  const db = path.join(tmp, "e2e.db");
  const built = spawnSync("python3", ["-c", `
import sqlite3, sys
db = sys.argv[1]; here = sys.argv[2]
conn = sqlite3.connect(db)
conn.executescript(open(here + "/schema.sql", encoding="utf-8").read())
conn.executescript(open(here + "/seed.sql", encoding="utf-8").read())
conn.commit(); conn.close()
`, db, backend]);
  if (built.status !== 0) {
    check("بناء قاعدة الاختبار", String(built.stderr || "").slice(0, 200), "ok");
    return;
  }

  const port = 8300 + Math.floor(Math.random() * 400);
  const proc = spawn("python3", [path.join(backend, "server.py"), "--db", db, "--port", String(port)], {
    env: Object.assign({}, process.env, { IDEA07_TODAY: "2026-12-06" }),
  });
  let out = "";
  proc.stdout.on("data", (d) => (out += String(d)));
  proc.stderr.on("data", (d) => (out += String(d)));
  const base = "http://127.0.0.1:" + port;
  // الجاهزية: مش بس إن البورت سامع. لازم الدخول نفسه يرد 200، وإلا أول
  // اختبار بيسأل قبل ما السيرفر يبقى جاهز ويفشل بشكل عشوائي (حصل فعلًا في CI).
  let up = false;
  let lastProbe = "(لسه ما اتجربش)";
  for (let i = 0; i < 40 && !up; i++) {
    await sleep(250);
    try {
      const h = await fetch(base + "/health");
      const r = await fetch(base + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: "father", pin: "1234" }),
      });
      const body = await r.text();
      lastProbe = "health=" + h.status + " login=" + r.status + " " + body.slice(0, 120);
      up = h.status < 500 && r.status === 200;
    } catch (e) {
      lastProbe = "فشل الاتصال: " + (e && e.message ? e.message : e);
    }
  }
  check("السيرفر جاهز (health + login)", up, true);
  if (!up) {
    console.log("    آخر محاولة: " + lastProbe);
    proc.kill("SIGKILL");
    console.log("    " + out.slice(0, 300));
    return;
  }

  try {
    globalThis.fetch = realFetch;
    // إعداد نظيف: توكن قديم من القسم (أ) يتمسح
    Api.token = null;
    localStorage.removeItem(Cloud.CURSOR_KEY);
    localStorage.removeItem(Cloud.LAST_SYNC_KEY);

    const Store = makeStore();
    Cloud.init({ Api, Store, Sync });
    const login = await Cloud.signIn({ memberId: "father", pin: "1234", baseUrl: base });
    check("دخول على السيرفر الحقيقي", login.ok, true);
    check("سحب أول مرة من السيرفر", Store.state.salary, 25000);
    check("الالتزامات جت من السيرفر", Store.state.obligations.length > 0, true);

    // ---------- الداشبورد / التقرير / التصدير من السيرفر ----------
    const dash = await Cloud.dashboard();
    check("الداشبورد من السيرفر", dash.ok, true);
    check("داشبورد: الراتب", dash.data && dash.data.salary, 25000);
    check("داشبورد: إجمالي المحافظ رقم", typeof (dash.data || {}).walletsTotal, "number");
    check("داشبورد: الالتزامات القادمة", Array.isArray((dash.data || {}).upcoming), true);

    const rep = await Cloud.report("2026-12");
    check("تقرير الشهر من السيرفر", rep.ok, true);
    check("تقرير: فيه أكبر 3 بنود", ((rep.data || {}).top3 || []).length, 3);
    check("تقرير: إجمالي الالتزامات رقم", typeof (rep.data || {}).total, "number");

    const xlsx = await Api.exportXlsx("2026-12");
    const xbytes = new Uint8Array(await xlsx.blob.arrayBuffer());
    check("Excel: الاسم", xlsx.filename, "report-2026-12.xlsx");
    check("Excel: ملف zip فعلي (PK)", [xbytes[0], xbytes[1]], [80, 75]);
    check("Excel: حجم معقول", xbytes.length > 1000, true);

    const pdf = await Api.exportPdf("2026-12");
    const pdfText = await pdf.blob.text();
    check("PDF: اسم صفحة الطباعة", pdf.filename, "report-2026-12.html");
    check("PDF: صفحة طباعة عربية", pdfText.includes("تقرير مصاريف العيلة والفواتير"), true);

    const dl = await Cloud.downloadExport("xlsx", "2026-12");
    if (process.env.DBG) console.log("    DBG dl", JSON.stringify(dl));
    check("تنزيل من السيرفر بلا متصفح بيرجع الملف", [dl.ok, dl.downloaded], [true, false]);

    // كتابة محلية → السيرفر
    const beforeCount = Store.state.expenses.length;
    Store.addExpense(275, "أكل وشرب");
    check("مصروف محلي اتضاف", Store.state.expenses.length, beforeCount + 1);
    const pushed = await Cloud.flushNow();
    check("الدفع للسيرفر نجح", !!(pushed && (pushed.queued === false || pushed.result)), true);

    // جهاز تاني: حالة نظيفة + سحب → المصروف موجود
    const device2 = makeStore();
    const fresh = Sync.applyRows(device2.state, (await Api.pull()).changes || []);
    check("الجهاز التاني شاف الصفوف", fresh.updated > 0, true);
    const seen = device2.state.expenses.some((e) => e.amount === 275);
    check("الجهاز التاني شاف المصروف", seen, true);

    // تعديل على السيرفر من الجهاز التاني → الجهاز الأول بيسحبه
    const st = device2.state;
    const firstExpense = st.expenses.find((e) => e.amount === 275);
    firstExpense.amount = 300;
    device2.save();
    // بصمة أحدث من بصمة الجهاز الأول بثانية — التعديل اللاحق هو اللي بيفوز.
    const later = new Date(Date.now() + 1000).toISOString();
    const push2 = await Api.pushChanges(Sync.changesFrom(st, later, ["expenses"]), "device2");
    check("مفيش تعارض على التعديل اللاحق", ((push2.result && push2.result.conflicts) || []).length, 0);
    check("دفع الجهاز التاني اتقبل", !!(push2 && push2.result), true);
    const pull2 = await Cloud.pullNow();
    check("السحب على الجهاز الأول رجع صفوف", pull2.applied > 0, true);
    if (process.env.DBG) {
      console.log("    DBG firstExpense", JSON.stringify(firstExpense && { id: firstExpense.id, amount: firstExpense.amount }));
      console.log("    DBG device1 rows", JSON.stringify(Store.state.expenses.map((e) => ({ id: e.id, amount: e.amount }))));
      console.log("    DBG device2 rows", JSON.stringify(st.expenses.map((e) => ({ id: e.id, amount: e.amount }))));
      console.log("    DBG pull2", JSON.stringify(pull2));
      console.log("    DBG push2", JSON.stringify(push2).slice(0, 300));
    }
    check("التعديل رجع للجهاز الأول", Store.state.expenses.find((e) => e.id === firstExpense.id).amount, 300);

    // أوفلاين حقيقي: السيرفر بيقف → الطابور → يرجع → يتفرّغ
    proc.kill("SIGKILL");
    await sleep(400);
    globalThis.navigator.onLine = true; // الجهاز شايف نفسه أونلاين — السيرفر هو اللي واقع
    Store.addExpense(90, "مواصلات");
    const q = await Cloud.flushNow();
    check("السيرفر واقع: الدفعة في الطابور", q.queued === true || q.error === "offline", true);
    check("معلّق في الطابور", Api.outbox().length, 1);
  } finally {
    try {
      proc.kill("SIGKILL");
    } catch (e) {}
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch (e) {}
  }
}
