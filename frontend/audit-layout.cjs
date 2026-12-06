#!/usr/bin/env node
// ============================================================
// audit-layout.cjs — فحص تخطيط الموبايل لكل الشاشات
// بيفتح كل شاشة في Chrome headless على عرض موبايل حقيقي (358px)
// ويقيس أربع حاجات:
//   1) نص أو عنصر محتواه أعرض من إطاره (بيتزنق أو يتقص أفقياً)
//   2) زرار نصه مقطوع رأسياً
//   3) زرار نصّه أضيق من ٥٦px
//   4) الصفحة نفسها بتسحب أفقياً (مع اسم العنصر السبب)
// محتاج Chrome/Chromium + python3 (سيرفر ملفات محلي). لو مش موجودين
// بيتخطى نفسه (SKIP) بدل ما يفشل.
// التشغيل:
//   node audit-layout.cjs [--width 358] [--shots /tmp/shots] [--routes home,budgets]
// ============================================================
const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const { spawn, spawnSync } = require("child_process");

const HERE = __dirname;
const ROOT = path.join(HERE, "..");

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "google-chrome",
    "google-chrome-stable",
    "chromium",
    "chromium-browser",
  ].filter(Boolean);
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

// عميل CDP صغير: بنكلم Chrome على WebSocket مباشرة من غير أي مكتبة.
function connectCDP(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const events = [];
    const waiters = [];
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || "CDP error"));
        else res(msg.result);
        return;
      }
      events.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].match(msg)) {
          waiters[i].res(msg);
          waiters.splice(i, 1);
        }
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
            }, 60000);
          });
        },
        waitFor(match, ms) {
          const hit = events.find(match);
          if (hit) return Promise.resolve(hit);
          return new Promise((res, rej) => {
            const w = { match, res };
            waiters.push(w);
            setTimeout(() => {
              const i = waiters.indexOf(w);
              if (i >= 0) {
                waiters.splice(i, 1);
                rej(new Error("CDP wait timeout"));
              }
            }, ms || 30000);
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
  const width = parseInt(val("--width") || "358", 10);
  const shotsDir = val("--shots");
  const onlyRoutes = (val("--routes") || "").split(",").map((s) => s.trim()).filter(Boolean);

  const chrome = findChrome();
  if (!chrome) {
    console.log("TEST LAYOUT: SKIP (مفيش Chrome/Chromium على الجهاز)");
    process.exit(0);
  }
  // في الـCI بنتخطى الفحص: خطوط العربي على الـrunner بتغيّر عرض الأزرار وبتطلّع ملاحظات مش حقيقية
  if (typeof WebSocket === "undefined" || process.env.SKIP_LAYOUT_AUDIT) {
    console.log("TEST LAYOUT: SKIP (مفيش WebSocket أو الفحص متعطّل في البيئة دي)");
    process.exit(0);
  }
  if (spawnSync("python3", ["--version"]).status !== 0) {
    console.log("TEST LAYOUT: SKIP (مفيش python3 لتشغيل سيرفر الملفات)");
    process.exit(0);
  }

  const httpPort = await freePort();
  const cdpPort = await freePort();
  const http = spawn("python3", ["-m", "http.server", String(httpPort), "--bind", "127.0.0.1"], {
    cwd: ROOT,
    stdio: "ignore",
    detached: true, // مجموعة عمليات لوحدها عشان نقفلها كلها مرة واحدة
  });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "idea07-layout-"));
  const browser = spawn(
    chrome,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--hide-scrollbars",
      `--user-data-dir=${profile}`,
      `--remote-debugging-port=${cdpPort}`,
      "about:blank",
    ],
    { stdio: "ignore", detached: true }
  );

  let cdp = null;
  try {
    await sleep(500);
    const version = await getVersion(cdpPort);
    cdp = await connectCDP(version.webSocketDebuggerUrl);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send(
      "Emulation.setDeviceMetricsOverride",
      { width, height: 900, deviceScaleFactor: 2, mobile: true },
      sessionId
    );

    const base = `http://127.0.0.1:${httpPort}/frontend/audit-harness.html`;
    await cdp.send("Page.navigate", { url: `${base}?w=${width}` }, sessionId);

    // بنستنى الأداة تخلص وتكتب النتيجة.
    let text = "";
    for (let i = 0; i < 120; i++) {
      const res = await cdp.send(
        "Runtime.evaluate",
        {
          expression:
            "(() => { const o = document.getElementById('out'); return o && window.__auditDone ? o.textContent : ''; })()",
          returnByValue: true,
        },
        sessionId
      );
      text = res.result && res.result.value ? res.result.value : "";
      if (text) break;
      await sleep(250);
    }
    if (!text) throw new Error("مقدرتش أقرأ نتيجة الفحص من الصفحة");

    let result;
    try {
      result = JSON.parse(text);
    } catch (e) {
      throw new Error("نتيجة الفحص مش JSON صالح — " + text.slice(0, 200));
    }

    // صور الشاشات (اختياري) — بنفتح كل شاشة لوحدها ونصوّرها.
    if (shotsDir) {
      fs.mkdirSync(shotsDir, { recursive: true });
      const routes = onlyRoutes.length
        ? onlyRoutes
        : Array.from(new Set((result.problems || []).map((p) => p.route)));
      const focus = val("--focus");
      for (const route of routes) {
        const extra = focus ? `&f=${encodeURIComponent(focus)}` : "";
        await cdp.send("Page.navigate", { url: `${base}?w=${width}&r=${route}${extra}` }, sessionId);
        for (let i = 0; i < 80; i++) {
          const r = await cdp.send(
            "Runtime.evaluate",
            { expression: "!!window.__auditDone", returnByValue: true },
            sessionId
          );
          if (r.result && r.result.value) break;
          await sleep(150);
        }
        await sleep(150);
        const shot = await cdp.send(
          "Page.captureScreenshot",
          { format: "png", captureBeyondViewport: !focus },
          sessionId
        );
        fs.writeFileSync(path.join(shotsDir, `${route}.png`), Buffer.from(shot.data, "base64"));
      }
      console.log(`صور الشاشات: ${shotsDir}`);
    }

    const outFile = val("--out");
    if (outFile) fs.writeFileSync(outFile, JSON.stringify(result, null, 1));

    const problems = result.problems || [];
    const byRoute = {};
    problems.forEach((p) => {
      byRoute[p.route] = byRoute[p.route] || [];
      byRoute[p.route].push(p);
    });
    console.log(`فحص ${result.checked} شاشة على عرض ${result.width}px — ${problems.length} ملاحظة`);
    Object.keys(byRoute).forEach((route) => {
      console.log(`  ${route}:`);
      byRoute[route].slice(0, 12).forEach((p) => {
        const why = p.culprits && p.culprits.length ? " ← " + p.culprits.map((c) => c.el).join(" | ") : "";
        console.log(`    - ${p.kind} (${p.px}px) ${p.el}${why}`);
      });
    });
    console.log(`TEST LAYOUT: ${problems.length ? 0 : result.checked} passed, ${problems.length ? 1 : 0} failed`);
    process.exit(problems.length ? 1 : 0);
  } catch (e) {
    console.log("TEST LAYOUT: 0 passed, 1 failed");
    console.log("  FAIL " + (e && e.message ? e.message : e));
    process.exit(1);
  } finally {
    if (cdp) cdp.close();
    // بنقفل مجموعة العمليات كلها — Chrome بيعمل عمليات فرعية كتير
    for (const child of [browser, http]) {
      try { process.kill(-child.pid, "SIGKILL"); } catch (e) {
        try { child.kill("SIGKILL"); } catch (e2) {}
      }
    }
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
})();
