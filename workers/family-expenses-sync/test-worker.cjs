#!/usr/bin/env node
// ============================================================
// test-worker.cjs — اختبار Worker المزامنة بلا شبكة وبلا Cloudflare.
// بيحمّل الـbundle نفسه (index.js) ويشتغل على D1 وهمي في الذاكرة
// بيدعم الاستعلامات اللي الكود بيستخدمها بس.
// التشغيل: node test-worker.cjs — يخرج 1 عند أي فشل.
// ============================================================
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");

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

// ---------- D1 وهمي ----------
function fakeD1() {
  const db = { families: [], tokens: [], rows: [], seq: 0 };
  function stmt(sql) {
    let params = [];
    const api = {
      bind(...args) {
        params = args;
        return api;
      },
      async first() {
        if (sql.includes("FROM families WHERE id = ?")) {
          return db.families.find((f) => f.id === params[0]) || null;
        }
        if (sql.includes("FROM families WHERE code_hash = ?")) {
          return db.families.find((f) => f.code_hash === params[0]) || null;
        }
        if (sql.includes("FROM tokens WHERE token_hash = ?")) {
          return db.tokens.find((t) => t.token_hash === params[0]) || null;
        }
        if (sql.includes("FROM rows WHERE family_id = ? AND tbl = ? AND row_id = ?")) {
          return db.rows.find((r) => r.family_id === params[0] && r.tbl === params[1] && r.row_id === params[2]) || null;
        }
        if (sql.includes("MAX(seq)")) {
          const mine = db.rows.filter((r) => r.family_id === params[0]);
          return { s: mine.length ? Math.max(...mine.map((r) => r.seq)) : 0 };
        }
        throw new Error("fake d1: unhandled first: " + sql.slice(0, 60));
      },
      async run() {
        if (sql.startsWith("INSERT INTO families")) {
          db.families.push({
            id: params[0], code_hash: params[1], pin_hash: params[2], salt: params[3],
            token_hash: params[4], created_at: params[5],
          });
          return { success: true };
        }
        if (sql.startsWith("INSERT INTO tokens")) {
          db.tokens.push({ token_hash: params[0], family_id: params[1], device_id: params[2], created_at: params[3] });
          return { success: true };
        }
        if (sql.startsWith("UPDATE families")) {
          const f = db.families.find((x) => x.id === params[2]);
          if (f) {
            f.token_hash = params[0];
            f.pin_hash = params[1];
          }
          return { success: true };
        }
        if (sql.startsWith("INSERT INTO rows")) {
          const [family_id, tbl, row_id, data, updated_at, device_id, deleted] = params;
          const existing = db.rows.find((r) => r.family_id === family_id && r.tbl === tbl && r.row_id === row_id);
          if (existing) {
            Object.assign(existing, { data, updated_at, device_id, deleted, seq: ++db.seq });
          } else {
            db.rows.push({ family_id, tbl, row_id, data, updated_at, device_id, deleted, seq: ++db.seq });
          }
          return { success: true };
        }
        throw new Error("fake d1: unhandled run: " + sql.slice(0, 60));
      },
      async all() {
        if (sql.includes("FROM rows WHERE family_id = ? AND seq > ?")) {
          const out = db.rows
            .filter((r) => r.family_id === params[0] && r.seq > params[1])
            .sort((a, b) => a.seq - b.seq)
            .slice(0, params[2]);
          return { results: out };
        }
        throw new Error("fake d1: unhandled all: " + sql.slice(0, 60));
      },
    };
    return api;
  }
  return { db, prepare: stmt };
}

(async () => {
  const src = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
  const tmp = path.join(os.tmpdir(), "worker-under-test-" + process.pid + ".mjs");
  fs.writeFileSync(tmp, src, "utf8");
  const mod = await import(pathToFileURL(tmp).href);
  const worker = mod.default;
  const d1 = fakeD1();
  const env = { DB: d1 };
  const base = "https://sync.test";
  const call = async (method, p, body, token) => {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    const req = new Request(base + p, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const res = await worker.fetch(req, env);
    let data = null;
    try {
      data = await res.clone().json();
    } catch (e) {
      data = null;
    }
    return { status: res.status, data };
  };

  console.log("== الدخول والإنشاء ==");
  check("فحص الحياة", (await call("GET", "/health")).status, 200);

  const miss = await call("POST", "/auth/setup", { familyCode: "بيت٩٩", pin: "1234", deviceId: "d1" });
  check("كود مش موجود: رفض 404", [miss.status, miss.data && miss.data.error], [404, "family_not_found"]);
  check("كود مش موجود: مفيش عيلة اتعملت", d1.db.families.length, 0);

  const made = await call("POST", "/auth/create", { familyCode: "بيت٩٩", pin: "1234", deviceId: "d1" });
  check("إنشاء عيلة: 201 وتوكن", [made.status, typeof made.data.token], [201, "string"]);
  check("الإنشاء عمل عيلة واحدة", d1.db.families.length, 1);

  const again = await call("POST", "/auth/create", { familyCode: "بيت٩٩", pin: "1234", deviceId: "d2" });
  check("إنشاء بكود مستخدم: 409", [again.status, again.data && again.data.error], [409, "family_exists"]);

  const joined = await call("POST", "/auth/setup", { familyCode: "بيت٩٩", pin: "1234", deviceId: "d2" });
  check("دخول بكود موجود: 200 وتوكن", [joined.status, typeof joined.data.token], [200, "string"]);

  const badPin = await call("POST", "/auth/setup", { familyCode: "بيت٩٩", pin: "9999", deviceId: "d3" });
  check("PIN غلط: 403", [badPin.status, badPin.data && badPin.data.error], [403, "bad_pin"]);

  console.log("== المزامنة ==");
  const noToken = await call("POST", "/sync/push", { changes: [], deviceId: "d1" });
  check("بلا توكن: 401", noToken.status, 401);

  const tok = joined.data.token;
  const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
  const change = {
    table: "expenses", id: "exp-1", updatedAt: iso(5 * 60 * 1000),
    deviceId: "d2", deleted: false,
    data: { amount: 120, category: "أكل وشرب" },
  };
  const pushed = await call("POST", "/sync/push", { changes: [change], deviceId: "d2" }, tok);
  check("دفع صف: مقبول", [pushed.status, pushed.data.accepted.length, pushed.data.rejected.length], [200, 1, 0]);

  const pulled = await call("GET", "/sync/pull?since=0", undefined, tok);
  check("السحب بيرجّع الصف", [pulled.status, pulled.data.rows.length, pulled.data.rows[0].id], [200, 1, "exp-1"]);

  const stale = Object.assign({}, change, { updatedAt: iso(60 * 60 * 1000), data: { amount: 999 } });
  const pushedOld = await call("POST", "/sync/push", { changes: [stale], deviceId: "d1" }, tok);
  check("نسخة أقدم مرفوضة", [pushedOld.data.accepted.length, pushedOld.data.rejected.length], [0, 1]);

  console.log("== انحراف الساعة ==");
  const future = Object.assign({}, change, { id: "exp-future", updatedAt: iso(-48 * 60 * 60 * 1000) });
  const pf = await call("POST", "/sync/push", { changes: [future], deviceId: "d1" }, tok);
  check("ساعة مقدّمة يومين: مرفوضة", [pf.data.accepted.length, pf.data.rejected[0].reason], [0, "clock_skew"]);
  // جهاز فضل أوفلاين يومين: تغييراته لازم تتقبل (التطبيق محلي أولًا).
  const past = Object.assign({}, change, { id: "exp-past", updatedAt: iso(48 * 60 * 60 * 1000) });
  const pp = await call("POST", "/sync/push", { changes: [past], deviceId: "d1" }, tok);
  check("طابع قديم يومين (أوفلاين): مقبول", [pp.data.accepted.length, pp.data.rejected.length], [1, 0]);
  const near = Object.assign({}, change, { id: "exp-near", updatedAt: iso(2 * 60 * 60 * 1000) });
  const pn = await call("POST", "/sync/push", { changes: [near], deviceId: "d1" }, tok);
  check("ساعة الفرق ساعتين: مقبولة", pn.data.accepted.length, 1);

  fs.unlinkSync(tmp);
  console.log("\n" + PASS + " passed, " + FAIL + " failed");
  process.exit(FAIL ? 1 : 0);
})().catch((e) => {
  console.log("FAIL — " + (e && e.stack ? e.stack : e));
  process.exit(1);
});
