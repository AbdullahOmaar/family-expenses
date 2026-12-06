#!/usr/bin/env node
// ============================================================
// clickwalk.cjs — «المشي اليدوي» على أهم الشاشات في متصفح حقيقي.
// بيفتح كل شاشة في Chrome headless ويدوس على كل زرار/رابط فيها،
// ويقارن الحالة قبل وبعد: لو مفيش أي تغيير يبقى الزرار ميت.
//
//   node clickwalk.cjs                      # الستة المهمين
//   node clickwalk.cjs --routes home,budgets
//   node clickwalk.cjs --shots /tmp/walk    # صور للشاشات اللي فيها ملاحظات
//
// محتاج Chrome/Chromium + python3 — لو مش موجودين بيتخطى نفسه (SKIP).
// ============================================================
const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const { spawn, spawnSync } = require("child_process");

const HERE = __dirname;
const ROOT = path.join(HERE, "..");
const DEFAULT_ROUTES = ["home", "add", "budgets", "manage", "wallets", "report"];

function findChrome() {
  const candidates = [process.env.CHROME_PATH, "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].filter(Boolean);
  for (const bin of candidates) {
    const res = spawnSync(bin, ["--version"], { encoding: "utf8" });
    if (res.status === 0) return bin;
  }
  return null;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connectCDP(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || "CDP error"));
        else res(msg.result);
      }
    };
    ws.onerror = () => reject(new Error("مقدرتش أتصل بـChrome (WebSocket)"));
    ws.onopen = () =>
      resolve({
        send(method, params, sessionId) {
          const id = nextId++;
          const payload = { id, method, params: params || {} };
          if (sessionId) payload.sessionId = sessionId;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify(payload));
            setTimeout(() => {
              if (pending.has(id)) {
                pending.delete(id);
                rej(new Error("CDP timeout: " + method));
              }
            }, 120000);
          });
        },
        close() {
          try { ws.close(); } catch (e) {}
        },
      });
  });
}

async function getVersion(port, tries) {
  for (let i = 0; i < (tries || 60); i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch (e) {}
    await sleep(250);
  }
  throw new Error("Chrome ما فتحش منفذ التصحيح");
}

(async function main() {
  const args = process.argv.slice(2);
  const val = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : null;
  };
  const routes = (val("--routes") || DEFAULT_ROUTES.join(",")).split(",").map((s) => s.trim()).filter(Boolean);
  const shotsDir = val("--shots");

  const chrome = findChrome();
  if (!chrome) {
    console.log("TEST CLICKWALK: SKIP (مفيش Chrome/Chromium على الجهاز)");
    process.exit(0);
  }
  if (spawnSync("python3", ["--version"]).status !== 0) {
    console.log("TEST CLICKWALK: SKIP (مفيش python3 لتشغيل سيرفر الملفات)");
    process.exit(0);
  }

  const httpPort = await freePort();
  const cdpPort = await freePort();
  const http = spawn("python3", ["-m", "http.server", String(httpPort), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore", detached: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "idea07-walk-"));
  const browser = spawn(
    chrome,
    ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${cdpPort}`, "about:blank"],
    { stdio: "ignore", detached: true }
  );

  let cdp = null;
  let failed = false;
  try {
    await sleep(500);
    const version = await getVersion(cdpPort);
    cdp = await connectCDP(version.webSocketDebuggerUrl);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 2, mobile: true }, sessionId);

    const base = `http://127.0.0.1:${httpPort}/frontend/audit-harness.html`;
    const evalJs = async (expr) => {
      const res = await cdp.send("Runtime.evaluate", { expression: expr, returnByValue: true }, sessionId);
      return res.result ? res.result.value : undefined;
    };
    const load = async (url) => {
      await cdp.send("Page.navigate", { url }, sessionId);
      for (let i = 0; i < 80; i++) {
        const ready = await evalJs("typeof window.__walkOne === 'function'");
        if (ready) return true;
        await sleep(60);
      }
      return false;
    };
    const all = [];
    let n = 0;
    for (const route of routes) {
      const url = `${base}?walk=1&r=${route}`;
      if (!(await load(`${url}&n=${n++}`))) {
        console.log(`  ${route}: الصفحة ما حملتش`);
        failed = true;
        continue;
      }
      const count = await evalJs(`window.__walkCount(${JSON.stringify(route)})`);
      const found = [];
      for (let i = 0; i < (count || 0); i++) {
        // صفحة نضيفة لكل عنصر — عشان حالة الضغطة اللي قبلها ما تخليش الزرار يبان ميت
        if (!(await load(`${url}&n=${n++}`))) continue;
        const raw = await evalJs(`JSON.stringify(window.__walkOne(${JSON.stringify(route)}, ${i}))`);
        let r;
        try { r = JSON.parse(raw); } catch (e) { continue; }
        if (r.skip) continue;
        if (r.err) found.push({ label: r.label, error: r.err });
        else if (!r.changed) found.push({ label: r.label, dead: true, html: r.html });
      }
      // مسار التعديل الكامل (تعديل → حفظ → إلغاء) على الشاشتين اللي فيهم تعديل
      if (route === "receivables" || route === "seasonal") {
        const rawFlow = await evalJs(`JSON.stringify(window.__editFlow ? window.__editFlow(${JSON.stringify(route)}) : [])`);
        let flow = [];
        try { flow = JSON.parse(rawFlow); } catch (e) {}
        flow.forEach((c) => {
          console.log(`    ${c.ok ? "PASS" : "FAIL"} ${c.check}${c.ok || !c.detail ? "" : " — " + c.detail}`);
          if (!c.ok) found.push({ label: c.check, error: c.detail || "فحص فاشل" });
        });
      }
      found.forEach((f) => all.push(Object.assign({ route }, f)));
      console.log(`  ${route}: ${count || 0} عنصر — ${found.length} ملاحظة`);
      if (shotsDir && found.length) {
        fs.mkdirSync(shotsDir, { recursive: true });
        await cdp.send("Page.navigate", { url: `${base}?w=390&r=${route}` }, sessionId);
        for (let i = 0; i < 60; i++) {
          const ready = await evalJs("!!window.__auditDone");
          if (ready) break;
          await sleep(150);
        }
        await sleep(150);
        const shot = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sessionId);
        fs.writeFileSync(path.join(shotsDir, `${route}.png`), Buffer.from(shot.data, "base64"));
      }
    }

    console.log(`فحص المشي: ${routes.length} شاشة — ${all.length} ملاحظة`);
    all.forEach((f) => console.log(`  - ${f.route}: ${f.dead ? "ميت" : "خطأ"} «${f.label}»${f.error ? " — " + f.error : ""}${f.html ? " — " + f.html : ""}`));
    console.log(`TEST CLICKWALK: ${all.length || failed ? 0 : routes.length} passed, ${all.length || failed ? 1 : 0} failed`);
    process.exit(all.length || failed ? 1 : 0);
  } catch (e) {
    console.log("TEST CLICKWALK: 0 passed, 1 failed");
    console.log("  FAIL " + (e && e.message ? e.message : e));
    process.exit(1);
  } finally {
    if (cdp) cdp.close();
    for (const child of [browser, http]) {
      try { process.kill(-child.pid, "SIGKILL"); } catch (e) {
        try { child.kill("SIGKILL"); } catch (e2) {}
      }
    }
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
})();
