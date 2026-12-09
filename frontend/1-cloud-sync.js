// ============================================================
// cloud-sync.js — مزامنة بين الأجهزة فوق Worker + D1 (أو سيرفر التطوير المحلي).
// محلي أولًا: Store هو المصدر الفوري، والتعديلات بتتطابق مع السيرفر في الخلفية.
//
//   • أول دخول على جهاز: بنبعت **كل** البيانات المحلية الأول (مفيش فقدان)،
//     وبعدين بنسحب — فالجهاز الجديد بياخد اللي على السيرفر والقديم ما بيخسرش حاجة.
//   • أوفلاين: التعديلات بتتخزن في طابور (idea07.syncOutbox) وبتتفرّغ لما النت يرجع.
//   • تعارض: الصف اللي updatedAt بتاعه أحدث بيكسب، ولو نفس اللحظة الجهاز الأكبر
//     في الترتيب الأبجدي بيكسب (نفس قاعدة السيرفر في worker/sync-core.js).
//     الخسارة بتتحسب في status.conflicts وبتتعرض للمستخدم — مش بتضيع بصمت.
// ============================================================
(function (root, factory) {
  const mod = factory(root);
  if (typeof module === "object" && module.exports) module.exports = mod;
  root.CloudSync = mod;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const K = {
    token: "idea07.syncToken",
    family: "idea07.syncFamily",
    cursor: "idea07.syncCursor",
    device: "idea07.deviceId",
    outbox: "idea07.syncOutbox",
    fullPull: "idea07.syncFullPull",
  };
  const mem = {};
  const ls = {
    get(k) {
      try {
        return root.localStorage ? root.localStorage.getItem(k) : mem[k] || null;
      } catch (e) {
        return mem[k] || null;
      }
    },
    set(k, v) {
      mem[k] = v;
      try {
        if (root.localStorage) root.localStorage.setItem(k, v);
      } catch (e) {}
    },
    del(k) {
      delete mem[k];
      try {
        if (root.localStorage) root.localStorage.removeItem(k);
      } catch (e) {}
    },
  };

  const status = { on: false, pending: 0, lastSync: null, lastError: null, conflicts: 0, busy: false, family: null, phase: null, done: 0, total: 0 };

  // إشعار الواجهة بأي تغيير في الحالة — عشان سطر الحالة يتحدث لوحده بلا reload.
  function emit() {
    try {
      if (typeof root.dispatchEvent === "function" && typeof root.CustomEvent === "function") {
        root.dispatchEvent(new root.CustomEvent("cloudsync:progress"));
      }
    } catch (e) {}
  }

  function baseUrl() {
    const cfg = root.IDEA07_CONFIG && root.IDEA07_CONFIG.syncUrl;
    return cfg ? String(cfg).replace(/\/+$/, "") : "";
  }

  function deviceId() {
    let d = ls.get(K.device);
    if (!d) {
      d = "dev-" + Math.random().toString(36).slice(2, 10);
      ls.set(K.device, d);
    }
    return d;
  }

  function outbox() {
    try {
      return JSON.parse(ls.get(K.outbox) || "[]");
    } catch (e) {
      return [];
    }
  }
  function setOutbox(list) {
    ls.set(K.outbox, JSON.stringify(list.slice(-2000)));
    status.pending = list.length;
  }

  async function call(path, opts) {
    const url = baseUrl() + path;
    if (!baseUrl()) throw new Error("مفيش عنوان مزامنة (syncUrl) في الإعدادات");
    const token = ls.get(K.token);
    const res = await fetch(url, {
      method: (opts && opts.method) || "GET",
      headers: Object.assign({ "Content-Type": "application/json" }, token ? { Authorization: "Bearer " + token } : {}),
      body: opts && opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let data = null;
    try {
      data = await res.json();
    } catch (e) {}
    if (!res.ok) {
      const msg = (data && (data.message || data.error)) || "HTTP " + res.status;
      throw new Error(msg);
    }
    return data;
  }

  // ---------- تطبيق صفوف السيرفر على الحالة ----------
  function removeById(state, id) {
    Object.keys(state).forEach((k) => {
      if (Array.isArray(state[k])) state[k] = state[k].filter((x) => !x || x.id !== id);
    });
  }

  function applyRows(state, rows, Sync) {
    let changed = 0;
    let removed = 0;
    (rows || []).forEach((r) => {
      if (r.deleted) {
        removeById(state, r.id);
        removed += 1;
        return;
      }
      const ent = Sync && Sync.ENTITIES ? Sync.ENTITIES[r.table] : null;
      if (!ent || !r.data) return;
      // لو الصف المحلي أحدث من اللي جاي من السيرفر، مانلمسوش (تعديل محلي
      // لسه ما اترفعش مايضيعش بسحب)
      const localList = ent.rows(state) || [];
      const local = localList.find((x) => ent.id(x) === r.id);
      if (local && local.updatedAt && r.updatedAt && new Date(local.updatedAt) > new Date(r.updatedAt)) return;
      ent.apply(state, r.data);
      changed += 1;
    });
    return { changed, removed };
  }

  // ---------- الدخول ----------
  async function signIn(familyCode, pin) {
    const res = await call("/auth/setup", { method: "POST", body: { familyCode, pin, deviceId: deviceId() } });
    ls.set(K.token, res.token);
    ls.set(K.family, res.familyId);
    status.family = res.familyId;
    status.on = true;
    return res;
  }

  function signOut() {
    ls.del(K.token);
    ls.del(K.family);
    ls.del(K.cursor);
    status.on = false;
    status.family = null;
  }

  function signedIn() {
    return !!ls.get(K.token);
  }

  // ---------- الدفع ----------
  async function push(Store, Sync, changes) {
    const list = changes && changes.length ? changes : outbox();
    if (!list.length) return { accepted: [], rejected: [] };
    const res = await call("/sync/push", { method: "POST", body: { changes: list, deviceId: deviceId() } });
    const rejectedIds = new Set((res.rejected || []).map((x) => x.table + "|" + x.id));
    const doneIds = new Set((res.accepted || []).map((a) => a.table + "|" + a.id));
    rejectedIds.forEach((k) => doneIds.add(k));
    // بنشيل من الطابور الحالي اللي اتقبل أو اترفض بس. ما ينفعش نستبدله بنسخة
    // قديمة: أي حفظ اتعمل والطلب شغال كان بيتمسح من الطابور وبيضيع للأبد.
    setOutbox(outbox().filter((c) => !doneIds.has(c.table + "|" + c.id)));
    if ((res.rejected || []).length) {
      const serverRows = res.rejected.map((x) => x.server).filter(Boolean);
      const applied = applyRows(Store.state, serverRows, Sync);
      status.conflicts += serverRows.length;
      if (applied.changed || applied.removed) Store.save();
    }
    return res;
  }

  // ---------- السحب ----------
  // السيرفر بيحافظ على نفس رقم التسلسل لما صف موجود يتعدّل أو يتمسح، فأي
  // جهاز سحب قبل كده مش هيشوف التعديل ولا الحذف في السحب الجزئي. عشان كده
  // بنعمل سحب كامل (since=0) كل دقيقتين على الأقل — البيانات صغيرة، ودي اللي
  // بتخلي تعديل أو حذف مصروف من جهاز يبان على الجهاز التاني فعلاً.
  const FULL_PULL_EVERY_MS = 60 * 1000;
  // تاب مفتوح وساكن مكانش بيعمل مزامنة خالص (مفيش أي مؤقت)، فمكانش بيشوف
  // تعديل ولا حذف من جهاز تاني غير لما يحفظ أو يعمل reload.
  const SYNC_EVERY_MS = 45 * 1000;

  async function fullPull(Store, Sync) {
    const res = await call("/sync/pull?since=0");
    applyingRemote = true;
    let applied;
    try {
      applied = applyRows(Store.state, res.rows || [], Sync);
      const cur = Number(ls.get(K.cursor) || 0) || 0;
      if (res.seq && res.seq > cur) ls.set(K.cursor, String(res.seq));
      if (applied.changed || applied.removed) Store.save();
    } finally {
      applyingRemote = false;
      prev = snapshot(Store);
    }
    ls.set(K.fullPull, String(Date.now()));
    return applied.changed + applied.removed;
  }

  async function pull(Store, Sync) {
    let since = Number(ls.get(K.cursor) || 0) || 0;
    let rounds = 0;
    let total = 0;
    while (rounds++ < 20) {
      const res = await call("/sync/pull?since=" + since);
      applyingRemote = true;
      let applied;
      try {
        applied = applyRows(Store.state, res.rows || [], Sync);
        total += applied.changed + applied.removed;
        since = res.seq || since;
        ls.set(K.cursor, String(since));
        if (applied.changed || applied.removed) Store.save();
      } finally {
        applyingRemote = false;
        prev = snapshot(Store);
      }
      if (!res.more) break;
    }
    const lastFull = Number(ls.get(K.fullPull) || 0) || 0;
    if (Date.now() - lastFull > FULL_PULL_EVERY_MS) {
      try {
        total += await fullPull(Store, Sync);
      } catch (e) {
        // السحب الكامل مش حرج: السحب الجزئي خلص، والمرة الجاية نحاول تاني
      }
    }
    return total;
  }

  // ---------- مزامنة كاملة ----------
  async function syncNow(Store, Sync) {
    if (!signedIn()) return { skipped: true };
    if (status.busy) return { skipped: true };
    status.busy = true;
    try {
      if (typeof root.navigator !== "undefined" && root.navigator.onLine === false) {
        status.pending = outbox().length;
        return { offline: true };
      }
      status.phase = "push";
      status.done = 0;
      status.total = outbox().length;
      emit();
      await push(Store, Sync);
      status.phase = "pull";
      emit();
      await pull(Store, Sync);
      status.lastSync = new Date().toISOString();
      status.lastError = null;
      emit();
      return { ok: true };
    } catch (e) {
      status.lastError = String(e && e.message ? e.message : e);
      status.pending = outbox().length;
      return { error: status.lastError };
    } finally {
      status.busy = false;
      status.phase = null;
      emit();
    }
  }

  // أول دخول على جهاز: ارفع كل الصفوف المحلية (بما فيها اللي في localStorage)
  // الرفع على دفعات صغيرة بالتوازي: السيرفر بياخد ~١٥٠ مللي في الصف، فدفعة
  // واحدة كبيرة بتاخد عشرات الثواني. ٨ صفوف × ٤ طلبات متوازية بتخلي أول
  // توصيل ثواني معدودة، والتقدم بيتعرض للمستخدم أول بأول.
  const PUSH_CHUNK = 8;
  const PUSH_CONCURRENCY = 4;

  async function fullPush(Store, Sync, list) {
    const stamp = new Date().toISOString();
    const all = list && list.length ? list : Sync.changesFrom(Store.state, stamp);
    const chunks = [];
    for (let i = 0; i < all.length; i += PUSH_CHUNK) chunks.push(all.slice(i, i + PUSH_CHUNK));
    status.phase = "push";
    status.total = all.length;
    status.done = 0;
    emit();
    let accepted = 0;
    let rejected = 0;
    let failed = 0;
    let next = 0;
    const runChunk = async (chunk) => {
      try {
        const res = await push(Store, Sync, chunk);
        accepted += (res.accepted || []).length;
        rejected += (res.rejected || []).length;
      } catch (e) {
        // محاولة تانية للدفعة؛ ولو فشلت برضه بنكمل بالباقي ونسجّل الخطأ
        try {
          const res = await push(Store, Sync, chunk);
          accepted += (res.accepted || []).length;
          rejected += (res.rejected || []).length;
        } catch (e2) {
          failed += chunk.length;
          status.lastError = String(e2 && e2.message ? e2.message : e2);
        }
      }
      status.done = Math.min(all.length, status.done + chunk.length);
      emit();
    };
    const lane = async () => {
      while (next < chunks.length) {
        const chunk = chunks[next++];
        await runChunk(chunk);
      }
    };
    await Promise.all(Array.from({ length: Math.min(PUSH_CONCURRENCY, chunks.length) }, lane));
    status.phase = null;
    emit();
    return { accepted, rejected, failed };
  }

  async function connect(Store, Sync) {
    let res = { accepted: 0, rejected: 0, failed: 0 };
    try {
      // الأول نسحب اللي على السيرفر، وبعدين نرفع بس الصفوف اللي السيرفر
      // مش عارفها. قبل كده كنا بنرفع كل صفوف الجهاز بختم now، فجهاز لسه
      // متوصل كان بيغطي على تعديلات أقدم منه من أجهزة تانية.
      let serverIds = null;
      status.phase = "pull";
      emit();
      try {
        const first = await call("/sync/pull?since=0");
        serverIds = new Set((first.rows || []).map((r) => r.table + "|" + r.id));
        applyingRemote = true;
        try {
          applyRows(Store.state, first.rows || [], Sync);
          Store.save();
        } finally {
          applyingRemote = false;
          prev = snapshot(Store);
        }
        const cur = Number(ls.get(K.cursor) || 0) || 0;
        if (first.seq && first.seq > cur) ls.set(K.cursor, String(first.seq));
        ls.set(K.fullPull, String(Date.now()));
      } catch (e) {
        serverIds = null; // لو السحب فشل، نرجع للرفع الكامل القديم
      }
      const all = Sync.changesFrom(Store.state, new Date().toISOString());
      const toPush = serverIds ? all.filter((c) => !serverIds.has(c.table + "|" + c.id)) : all;
      res = await fullPush(Store, Sync, toPush);
      status.phase = "pull";
      emit();
      await pull(Store, Sync);
      status.on = true;
      status.lastSync = new Date().toISOString();
    } finally {
      status.phase = null;
      emit();
    }
    return res;
  }

  // ---------- الطابور والربط بـStore ----------
  let prev = null;
  let timer = null;
  // لما بنطبّق صفوف جاية من السيرفر بنوقف تسجيلها كتغييرات محلية،
  // وإلا كل سحب كان بيرجّعها للطابور من تاني ومش بيتفرّغ أبدًا.
  let applyingRemote = false;

  function snapshot(Store) {
    return JSON.stringify(Store.state);
  }

  function queueChanges(Store, Sync, persist) {
    if (applyingRemote) return;
    if (!signedIn()) return;
    if (!prev) {
      prev = snapshot(Store);
      return;
    }
    const next = snapshot(Store);
    if (next === prev) return;
    const before = JSON.parse(prev);
    // الحذف مش تغيير في الصفوف الموجودة، فلازم يتسجل كبصمة عشان يتزامن
    if (typeof Sync.removalsBetween === "function") {
      const gone = Sync.removalsBetween(before, JSON.parse(next));
      if (gone.length) {
        const stampGone = new Date().toISOString();
        if (!Array.isArray(Store.state.syncDeleted)) Store.state.syncDeleted = [];
        gone.forEach((g) => {
          const at = Store.state.syncDeleted.findIndex((t) => t.table === g.table && t.id === g.id);
          if (at >= 0) Store.state.syncDeleted[at].updatedAt = stampGone;
          else Store.state.syncDeleted.push({ table: g.table, id: g.id, updatedAt: stampGone });
        });
        if (typeof persist === "function") persist(); // تتحفظ على الجهاز قبل الرفع
      }
    }
    const changes = Sync.changesFrom(Store.state, new Date().toISOString());
    // بنبعت بس اللي اتغيّر فعلاً. المقارنة بتتبني بنفس المولّد (changesFrom)
    // على اللقطة القديمة، لأن بعض الجداول مشتقة وصفوفها في الحالة بشكل مختلف.
    const eq = (a, b) => (typeof Sync.canon === "function" ? Sync.canon(a) === Sync.canon(b) : JSON.stringify(a) === JSON.stringify(b));
    const oldRows = new Map(
      Sync.changesFrom(before, new Date(0).toISOString()).map((c) => [c.table + "|" + c.id, c.data || null])
    );
    const filtered = changes.filter((c) => !eq(oldRows.get(c.table + "|" + c.id) || null, c.data || null));
    prev = next;
    if (!filtered.length) return;
    setOutbox(outbox().concat(filtered.map((c) => Object.assign({ deviceId: deviceId() }, c))));
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      syncNow(Store, Sync);
    }, 1200);
  }

  function start(Store, Sync) {
    if (!Store || !Sync) return;
    prev = snapshot(Store);
    const origSave = Store.save ? Store.save.bind(Store) : null;
    if (origSave && !Store.__cloudSyncWrapped) {
      Store.save = function () {
        const out = origSave.apply(null, arguments);
        try {
          queueChanges(Store, Sync, origSave);
        } catch (e) {}
        return out;
      };
      Store.__cloudSyncWrapped = true;
    }
    if (typeof root.addEventListener === "function") {
      root.addEventListener("online", () => syncNow(Store, Sync));
    }
    status.on = signedIn();
    if (status.on) syncNow(Store, Sync);
    // مؤقت دوري مرة واحدة لكل تحميل + مزامنة لما التاب يرجع ظاهر
    if (!start.__timer && typeof root.setInterval === "function") {
      start.__timer = root.setInterval(() => syncNow(Store, Sync), SYNC_EVERY_MS);
      if (start.__timer && typeof start.__timer.unref === "function") start.__timer.unref();
    }
    if (!start.__vis && root.document && typeof root.document.addEventListener === "function") {
      start.__vis = true;
      root.document.addEventListener("visibilitychange", () => {
        if (root.document.visibilityState === "visible") syncNow(Store, Sync);
      });
      root.addEventListener("focus", () => syncNow(Store, Sync));
    }
  }

  return { K, status, baseUrl, deviceId, signIn, signOut, signedIn, connect, syncNow, pull, fullPull, push, fullPush, applyRows, removeById, outbox, setOutbox, queueChanges, start };
});
