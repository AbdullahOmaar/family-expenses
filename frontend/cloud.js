// ============================================================
// cloud.js — توصيل الواجهة بالسيرفر فعليًا (فوق api.js و sync.js)
// الواجهة بتفضل محلية أولًا: Store هو المصدر الفوري، وده الملف بيربط
// كل حفظ محلي بدفعة مزامنة، وبيسحب اللي على السيرفر ويدمجه.
//
// اللي بيعمله:
//   ١. يلفّ Store.save: أي تغيير في الحالة → يحسب الجداول اللي اتغيرت
//      (بمقارنة صفوف Sync.ENTITIES قبل/بعد) ويبعت دفعة واحدة بـdebounce.
//   ٢. عند التشغيل: لو فيه توكن، يفرّغ الطابور ويسحب ويطبّق.
//   ٣. أوفلاين: الدفعات تتخزن في outbox (api.js) وتتفرّغ لما الاتصال يرجع.
//   ٤. مؤشر حالة + لافتة أوفلاين (اختيارية — العنصر #cloud-banner لو موجود).
// ============================================================
(function (root, factory) {
  const mod = factory(root);
  if (typeof module === "object" && module.exports) module.exports = mod;
  root.Cloud = mod;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const LAST_SYNC_KEY = "idea07.lastSync";
  const CURSOR_KEY = "idea07.syncCursor";
  const DEBOUNCE_MS = 1200;
  const POLL_MS = 60000;

  const listeners = { change: [], applied: [] };
  const status = {
    signedIn: false,
    online: true,
    pending: 0,
    lastSync: null,
    lastError: null,
    cursor: null,
    member: null,
    conflicts: 0,
    busy: false,
  };

  let Api = null;
  let Store = null;
  let Sync = null;
  let current = null;
  let prevSnap = null;
  let dirty = new Set();
  let flushTimer = null;
  let pollTimer = null;
  let applying = false;
  let started = false;

  const mem = {};
  function sGet(k) {
    try {
      return root.localStorage ? root.localStorage.getItem(k) : mem[k] || null;
    } catch (e) {
      return mem[k] || null;
    }
  }
  function sSet(k, v) {
    mem[k] = v;
    try {
      if (root.localStorage) root.localStorage.setItem(k, v);
    } catch (e) {}
  }

  function emit(name, data) {
    (listeners[name] || []).forEach((cb) => {
      try {
        cb(data);
      } catch (e) {}
    });
  }
  function emitChange() {
    renderBanner();
    emit("change", publicStatus());
  }

  /** لقطة من صفوف كل الجداول — أساس حساب اللي اتغير فعلاً. */
  function snapshot() {
    const snap = {};
    const src = current || Store;
    Object.keys(Sync.ENTITIES).forEach((table) => {
      try {
        snap[table] = JSON.stringify(Sync.ENTITIES[table].rows(src.state));
      } catch (e) {
        snap[table] = "!";
      }
    });
    return snap;
  }

  function changedTables(prev, next) {
    return Object.keys(next).filter((t) => prev[t] !== next[t]);
  }

  function touchSync(at) {
    status.lastSync = at || new Date().toISOString();
    sSet(LAST_SYNC_KEY, status.lastSync);
  }

  const patchedStores = new WeakMap(); // Store → دالة save الأصلية

  function init(opts) {
    opts = opts || {};
    Api = opts.Api || Api;
    Store = opts.Store || Store;
    Sync = opts.Sync || Sync;
    if (!Api || !Store || !Sync) return false;
    status.online = Api.online();
    status.pending = Api.outbox().length;
    status.cursor = sGet(CURSOR_KEY) || null;
    status.lastSync = sGet(LAST_SYNC_KEY) || null;
    // نلفّ save مرة واحدة لكل Store — أي حفظ بعد كده بيحسب الجداول اللي اتغيرت.
    if (!patchedStores.has(Store)) {
      const orig = Store.save.bind(Store);
      patchedStores.set(Store, orig);
      Store.save = function patchedSave() {
        const out = orig.apply(Store, arguments);
        if (!applying && Store === current) {
          const next = snapshot();
          const changed = changedTables(prevSnap, next);
          prevSnap = next;
          if (changed.length) {
            changed.forEach((t) => dirty.add(t));
            scheduleFlush();
          }
        }
        return out;
      };
    }
    current = Store;
    prevSnap = snapshot();
    Api.on("authLost", (code) => {
      status.signedIn = false;
      status.member = null;
      status.lastError = code || "session_expired";
      emitChange();
    });
    return true;
  }

  function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flushNow();
    }, DEBOUNCE_MS);
    if (flushTimer && typeof flushTimer.unref === "function") flushTimer.unref();
  }

  /** يبعت اللي اتغير (أو يخزنه في الطابور لو أوفلاين). */
  async function flushNow(tables) {
    if (!Api || !Api.token) return { skipped: true, reason: "not_signed_in" };
    const list = tables && tables.length ? tables.slice() : Array.from(dirty);
    dirty.clear();
    if (!list.length) return { skipped: true, reason: "nothing_changed" };
    status.busy = true;
    emitChange();
    try {
      const res = await Sync.flush(Api, Store, list);
      if (res && res.queued) {
        status.pending = res.pending || Api.outbox().length;
        status.online = false;
      } else {
        const result = (res && res.result) || {};
        status.pending = Api.outbox().length;
        status.online = true;
        status.lastError = null;
        status.conflicts = Array.isArray(result.conflicts) ? result.conflicts.length : 0;
        touchSync();
      }
      return res || { ok: true };
    } catch (e) {
      if (e && e.code === "offline") {
        status.online = false;
        status.pending = Api.outbox().length;
      } else {
        status.lastError = (e && (e.code || e.message)) || "error";
      }
      return { error: status.lastError || "offline" };
    } finally {
      status.busy = false;
      emitChange();
    }
  }

  /** يسحب اللي على السيرفر ويطبّقه على Store. */
  async function pullNow() {
    if (!Api || !Api.token) return { skipped: true, reason: "not_signed_in" };
    status.busy = true;
    emitChange();
    try {
      const res = await Api.pull(status.cursor || undefined);
      const applied = { updated: 0, skipped: [] };
      applying = true;
      try {
        const out = Sync.applyRows(Store.state, (res && res.changes) || []);
        applied.updated = out.updated;
        applied.skipped = out.skipped;
      } finally {
        applying = false;
      }
      // السحب بيرجع changes بـupdatedAt لكل صف؛ المؤشر = أحدث updatedAt.
      const changes = (res && res.changes) || [];
      const newest = changes.reduce((acc, ch) => {
        const t = ch && ch.updatedAt;
        return t && (!acc || String(t) > String(acc)) ? t : acc;
      }, null);
      status.cursor = newest || (res && (res.cursor || res.asOf)) || status.cursor;
      if (status.cursor) sSet(CURSOR_KEY, status.cursor);
      prevSnap = snapshot();
      if (applied.updated) {
        const orig = patchedStores.get(Store);
        if (orig) orig();
        emit("applied", applied);
      }
      status.online = true;
      status.lastError = null;
      status.pending = Api.outbox().length;
      touchSync();
      return { applied: applied.updated, skipped: applied.skipped };
    } catch (e) {
      if (e && e.code === "offline") status.online = false;
      else status.lastError = (e && (e.code || e.message)) || "error";
      return { error: status.lastError || "offline" };
    } finally {
      status.busy = false;
      emitChange();
    }
  }

  /** دخول + سحب أول مرة. بيرجع {ok, member} أو {ok:false, error}. */
  async function signIn(opts) {
    opts = opts || {};
    if (!Api) return { ok: false, error: "not_ready" };
    if (opts.baseUrl) Api.setBaseUrl(opts.baseUrl);
    status.busy = true;
    emitChange();
    try {
      const data = await Api.login(opts.memberId, opts.pin);
      const user = (data && data.user) || {};
      status.signedIn = true;
      status.member = user.name || user.id || opts.memberId || null;
      status.online = true;
      // أول اتصال: السيرفر هو المرجع. أي تغيير محلي مش مرفوع بيتم إسقاطه
      // بدل ما يكتب فوق بيانات العيلة على السيرفر بتاريخ النهارده.
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      const dropped = Array.from(dirty);
      dirty.clear();
      const drained = await Api.drain();
      const pulled = await pullNow();
      status.pending = Api.outbox().length;
      return { ok: true, member: status.member, drained, pulled, dropped };
    } catch (e) {
      status.signedIn = !!Api.token;
      status.lastError = (e && (e.code || e.message)) || "login_failed";
      return { ok: false, error: status.lastError };
    } finally {
      status.busy = false;
      emitChange();
    }
  }

  async function signOut() {
    if (!Api) return { ok: true };
    try {
      await Api.logout();
    } catch (e) {}
    status.signedIn = false;
    status.member = null;
    status.pending = 0;
    status.conflicts = 0;
    status.lastError = null;
    emitChange();
    return { ok: true };
  }

  /** أرقام الداشبورد من السيرفر — نفس حساب السيرفر (محافظ/ذهب/ديون/اشتراكات). */
  async function dashboard() {
    if (!Api || !Api.token) return { skipped: true, reason: "not_signed_in" };
    try {
      const data = await Api.dashboard();
      status.online = true;
      status.lastError = null;
      return { ok: true, data };
    } catch (e) {
      if (e && e.code === "offline") status.online = false;
      else status.lastError = (e && (e.code || e.message)) || "error";
      emitChange();
      return { ok: false, error: status.lastError || "offline" };
    }
  }

  /** التقرير الشهري من السيرفر لشهر محدد (YYYY-MM) أو الشهر الحالي. */
  async function report(month) {
    if (!Api || !Api.token) return { skipped: true, reason: "not_signed_in" };
    try {
      const data = await Api.reportMonthly(month);
      status.online = true;
      status.lastError = null;
      return { ok: true, data };
    } catch (e) {
      if (e && e.code === "offline") status.online = false;
      else status.lastError = (e && (e.code || e.message)) || "error";
      emitChange();
      return { ok: false, error: status.lastError || "offline" };
    }
  }

  /** تنزيل تصدير من السيرفر: kind = "xlsx" | "pdf". */
  async function downloadExport(kind, month) {
    if (!Api || !Api.token) return { skipped: true, reason: "not_signed_in" };
    try {
      const out = kind === "pdf" ? await Api.exportPdf(month) : await Api.exportXlsx(month);
      const doc = root.document;
      if (!doc || typeof doc.createElement !== "function" || !doc.body || !root.URL || typeof root.URL.createObjectURL !== "function") {
        return { ok: true, filename: out.filename, blob: out.blob, downloaded: false };
      }
      const url = root.URL.createObjectURL(out.blob);
      const a = doc.createElement("a");
      a.href = url;
      a.download = out.filename;
      doc.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => root.URL.revokeObjectURL(url), 4000);
      return { ok: true, filename: out.filename, downloaded: true };
    } catch (e) {
      if (e && e.code === "offline") status.online = false;
      else status.lastError = (e && (e.code || e.message)) || "error";
      emitChange();
      return { ok: false, error: status.lastError || "offline" };
    }
  }

  function publicStatus() {
    return Object.assign({}, status);
  }

  function timeLabel(iso) {
    if (!iso) return "لسه";
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      return iso;
    }
  }

  /** نص الحالة — بيستخدمه كارت الإعدادات واللافتة. */
  function statusText() {
    if (!Api || !Api.token) return "مش متصل بسيرفر — كل الشغل محلي في الجهاز، والبيانات بتتحفظ عادي.";
    if (!status.online)
      return "أوفلاين — " + status.pending + " تغيير محفوظ في الجهاز وهيروح لوحده لما الاتصال يرجع.";
    if (status.lastError) return "آخر محاولة فشلت (" + status.lastError + "). جرّب «مزامنة الآن».";
    let text = "متصل" + (status.member ? " — " + status.member : "") + " — آخر مزامنة " + timeLabel(status.lastSync) + ".";
    if (status.pending) text += " " + status.pending + " تغيير مستني الرفع.";
    if (status.conflicts) text += " " + status.conflicts + " تعارض اتسجّل على السيرفر.";
    return text;
  }

  /** لافتة صغيرة فوق المحتوى — تظهر بس لو فيه مشكلة أو شغل معلّق. */
  function renderBanner() {
    const el = root.document && root.document.getElementById("cloud-banner");
    if (!el) return;
    const show = !!Api && !!Api.token && (!status.online || status.pending > 0 || !!status.lastError);
    if (!show) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.hidden = false;
    el.textContent = statusText();
  }

  function on(name, cb) {
    if (!listeners[name]) listeners[name] = [];
    listeners[name].push(cb);
    return () => {
      listeners[name] = listeners[name].filter((f) => f !== cb);
    };
  }

  /** تشغيل عند فتح التطبيق: لو فيه توكن → فرّغ و اسحب، وراقب الاتصال. */
  function start(opts) {
    if (started) return publicStatus();
    if (!Api || !Store || !Sync) {
      if (!init(opts || { Api: root.Api, Store: root.Store, Sync: root.Sync })) return publicStatus();
    }
    started = true;
    status.signedIn = !!Api.token;
    if (root.addEventListener) {
      root.addEventListener("online", () => {
        status.online = true;
        emitChange();
        if (Api.token) {
          Api.drain().then(() => pullNow());
        }
      });
      root.addEventListener("offline", () => {
        status.online = false;
        emitChange();
      });
      if (root.document && root.document.addEventListener) {
        root.document.addEventListener("visibilitychange", () => {
          if (root.document.visibilityState === "visible" && Api.token && Api.online()) pullNow();
        });
      }
    }
    if (status.signedIn) {
      Api.drain()
        .catch(() => 0)
        .then(() => pullNow());
    }
    if (pollTimer === null && typeof setInterval === "function") {
      pollTimer = setInterval(() => {
        if (!Api.token) return;
        if (root.document && root.document.visibilityState === "hidden") return;
        if (!Api.online()) return;
        pullNow();
      }, POLL_MS);
      if (pollTimer && typeof pollTimer.unref === "function") pollTimer.unref();
    }
    renderBanner();
    return publicStatus();
  }

  function stop() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    started = false;
  }

  return {
    LAST_SYNC_KEY,
    CURSOR_KEY,
    DEBOUNCE_MS,
    init,
    start,
    stop,
    signIn,
    signOut,
    pullNow,
    flushNow,
    dashboard,
    report,
    downloadExport,
    status: publicStatus,
    statusText,
    on,
    _internals: { snapshot, changedTables, get dirty() { return Array.from(dirty); } },
  };
});
