// ============================================================
// api.js — عميل الـAPI للسيرفر المحلي (idea07-backend)
// بلا أي مكتبات: fetch فقط. بيحافظ على العمل أوفلاين:
//   - التوكن في localStorage (idea07.token).
//   - كل كتابة بتروح outbox (idea07.outbox) لو مفيش اتصال أو لو
//     الـoutbox مش فاضي، وبتتفرّغ بالترتيب أول ما الاتصال يرجع.
//   - 401 session_expired بيمسح التوكن وبيبلّغ اللي سامع (onAuthLost).
// ============================================================
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  root.Api = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const TOKEN_KEY = "idea07.token";
  const OUTBOX_KEY = "idea07.outbox";
  const BASE_KEY = "idea07.apiBase";
  const DEFAULT_FAMILY = "fam-1";

  const mem = {};
  function storageGet(k) {
    try {
      return root.localStorage ? root.localStorage.getItem(k) : mem[k] || null;
    } catch (e) {
      return mem[k] || null;
    }
  }
  function storageSet(k, v) {
    mem[k] = v;
    try {
      if (root.localStorage) root.localStorage.setItem(k, v);
    } catch (e) {}
  }
  function storageDel(k) {
    delete mem[k];
    try {
      if (root.localStorage) root.localStorage.removeItem(k);
    } catch (e) {}
  }

  class ApiError extends Error {
    constructor(status, code, message, payload) {
      super(message || code);
      this.status = status;
      this.code = code;
      this.payload = payload;
    }
  }

  const listeners = { authLost: [], change: [] };
  function emit(name, data) {
    (listeners[name] || []).forEach((cb) => {
      try {
        cb(data);
      } catch (e) {}
    });
  }

  const Api = {
    TOKEN_KEY,
    OUTBOX_KEY,
    DEFAULT_FAMILY,

    get baseUrl() {
      // إعدادات النشر (frontend/config.js) بتيجي قبل أي حاجة.
      const cfg = root.IDEA07_CONFIG && root.IDEA07_CONFIG.apiBase;
      if (cfg) return String(cfg).replace(/\/+$/, "");
      const saved = storageGet(BASE_KEY);
      if (saved) return saved;
      const loc = root.location;
      if (loc && /^https?:$/.test(loc.protocol)) {
        // نفس الأصل بس على منفذ السيرفر الافتراضي 8124
        return loc.protocol + "//" + loc.hostname + ":8124";
      }
      return "http://127.0.0.1:8124";
    },
    setBaseUrl(url) {
      storageSet(BASE_KEY, url);
    },

    get token() {
      return storageGet(TOKEN_KEY);
    },
    set token(v) {
      if (v) storageSet(TOKEN_KEY, v);
      else storageDel(TOKEN_KEY);
    },

    online() {
      if (root.navigator && root.navigator.onLine === false) return false;
      return true;
    },

    on(name, cb) {
      if (!listeners[name]) listeners[name] = [];
      listeners[name].push(cb);
      return () => {
        listeners[name] = listeners[name].filter((f) => f !== cb);
      };
    },

    async request(method, path, body, opts) {
      opts = opts || {};
      const headers = { "Content-Type": "application/json" };
      if (this.token) headers.Authorization = "Bearer " + this.token;
      let res;
      try {
        res = await root.fetch(this.baseUrl + path, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch (e) {
        throw new ApiError(0, "offline", "مفيش اتصال بالسيرفر");
      }
      const text = await res.text();
      let data = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch (e) {
          data = null;
        }
      }
      if (!res.ok) {
        const err = (data && data.error) || {};
        if (res.status === 401 && (err.code === "session_expired" || err.code === "unauthorized")) {
          if (!opts.keepToken) {
            this.token = null;
            emit("authLost", err.code);
          }
        }
        throw new ApiError(res.status, err.code || "http_" + res.status, err.message, data);
      }
      return data;
    },

    // ---------- المصادقة ----------
    async login(memberId, pin) {
      const body = { memberId: memberId || "father" };
      if (pin) body.pin = pin;
      const data = await this.request("POST", "/auth/login", body, { keepToken: true });
      this.token = data.token;
      emit("change", { type: "login", user: data.user });
      return data;
    },
    async logout() {
      try {
        await this.request("POST", "/auth/logout", {});
      } catch (e) {}
      this.token = null;
      emit("change", { type: "logout" });
    },
    async me() {
      return this.request("GET", "/auth/me");
    },
    get familyId() {
      return storageGet("idea07.familyId") || DEFAULT_FAMILY;
    },

    // ---------- أوفلاين: طابور الكتابات ----------
    outbox() {
      try {
        return JSON.parse(storageGet(OUTBOX_KEY) || "[]");
      } catch (e) {
        return [];
      }
    },
    _saveOutbox(list) {
      storageSet(OUTBOX_KEY, JSON.stringify(list));
      emit("change", { type: "outbox", count: list.length });
      return list;
    },

    /**
     * يرسل دفعة تغييرات مزامنة. لو مفيش اتصال أو فيه طابور معلّق،
     * التغييرات بتتحفظ في الطابور وترجع {queued:true}.
     */
    async pushChanges(changes, deviceId) {
      const payload = { deviceId: deviceId || "web", changes: changes || [] };
      const queued = this.outbox();
      if (!this.online() || queued.length) {
        queued.push(payload);
        this._saveOutbox(queued);
        return { queued: true, pending: queued.length };
      }
      try {
        const res = await this.request(
          "POST",
          "/families/" + this.familyId + "/sync/push",
          payload
        );
        return { queued: false, result: res };
      } catch (e) {
        if (e.code === "offline") {
          queued.push(payload);
          this._saveOutbox(queued);
          return { queued: true, pending: queued.length };
        }
        throw e;
      }
    },

    /** يفرّغ الطابور بالترتيب. بيرجع عدد الدفعات اللي اترفعت. */
    async drain() {
      if (!this.online() || !this.token) return 0;
      let sent = 0;
      let list = this.outbox();
      while (list.length) {
        const next = list[0];
        try {
          await this.request("POST", "/families/" + this.familyId + "/sync/push", next);
        } catch (e) {
          if (e.code === "offline") break;
          // خطأ دائم (400/409): الدفعة تتشال لتجنب حلقة لا نهائية، وتُبلَّغ
          emit("change", { type: "pushRejected", batch: next, error: e.code });
        }
        list = list.slice(1);
        this._saveOutbox(list);
        sent += 1;
      }
      return sent;
    },

    /** تنزيل ملف من السيرفر (Excel/PDF) — بيرجع {blob, filename, type}. */
    async requestBlob(path, fallbackName) {
      const headers = {};
      if (this.token) headers.Authorization = "Bearer " + this.token;
      let res;
      try {
        res = await root.fetch(this.baseUrl + path, { method: "GET", headers });
      } catch (e) {
        throw new ApiError(0, "offline", "مفيش اتصال بالسيرفر");
      }
      if (!res.ok) {
        let data = null;
        try {
          data = JSON.parse(await res.text());
        } catch (e) {
          data = null;
        }
        const err = (data && data.error) || {};
        if (res.status === 401) {
          this.token = null;
          emit("authLost", err.code || "unauthorized");
        }
        throw new ApiError(res.status, err.code || "http_" + res.status, err.message, data);
      }
      const h = res.headers;
      const disp = (h && h.get && h.get("content-disposition")) || "";
      const m = /filename="?([^";]+)"?/.exec(disp);
      return {
        blob: await res.blob(),
        filename: m ? decodeURIComponent(m[1]) : fallbackName || "export",
        type: (h && h.get && h.get("content-type")) || "",
      };
    },

    // ---------- التقارير والداشبورد ----------
    async dashboard() {
      return this.request("GET", "/families/" + this.familyId + "/dashboard");
    },
    async reportMonthly(month) {
      const q = month ? "?month=" + encodeURIComponent(month) : "";
      return this.request("GET", "/families/" + this.familyId + "/reports/monthly" + q);
    },
    async exportXlsx(month) {
      const q = month ? "?month=" + encodeURIComponent(month) : "";
      return this.requestBlob("/families/" + this.familyId + "/reports/export.xlsx" + q, "report-" + (month || "current") + ".xlsx");
    },
    async exportPdf(month) {
      const q = month ? "?month=" + encodeURIComponent(month) : "";
      // السيرفر بيرجّع صفحة طباعة HTML (حفظ PDF من نافذة الطباعة).
      return this.requestBlob("/families/" + this.familyId + "/reports/export.pdf" + q, "report-" + (month || "current") + ".html");
    },

    async pull(since) {
      return this.request("POST", "/families/" + this.familyId + "/sync/pull", since ? { since } : {});
    },
  };

  return Api;
});
