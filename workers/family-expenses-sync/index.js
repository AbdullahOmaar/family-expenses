var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// sync-core.js
var require_sync_core = __commonJS({
  "sync-core.js"(exports, module) {
    (function(root, factory) {
      const mod = factory();
      if (typeof module === "object" && module.exports) module.exports = mod;
      root.SyncCore = mod;
    })(typeof globalThis !== "undefined" ? globalThis : exports, function() {
      "use strict";
      const MAX_BATCH = 500;
      // أي updatedAt متقدّم على وقت السيرفر أكتر من كده بيترفض: جهاز ساعته
      // مقدّمة سنة كان بيكسب كل الأجهزة للأبد من غير ما حد يقدر يكتب فوقه.
      // الطوابع القديمة مقبولة (أوفلاين) — الرفض للمستقبل بس.
      const MAX_CLOCK_SKEW_MS = 24 * 60 * 60 * 1000;
      function cmpVersion(a, b) {
        const ta = Date.parse(a.updatedAt || 0) || 0;
        const tb = Date.parse(b.updatedAt || 0) || 0;
        if (ta !== tb) return ta - tb;
        const da = String(a.deviceId || "");
        const db = String(b.deviceId || "");
        if (da === db) return 0;
        return da > db ? 1 : -1;
      }
      __name(cmpVersion, "cmpVersion");
      function incomingWins(incoming, existing) {
        if (!existing) return true;
        const c = cmpVersion(incoming, existing);
        if (c > 0) return true;
        if (c < 0) return false;
        if (incoming.deleted && !existing.deleted) return true;
        return false;
      }
      __name(incomingWins, "incomingWins");
      function normalize(change, deviceId) {
        const c = change || {};
        if (!c.table || !c.id) throw new Error("\u0635\u0641 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D: table/id \u0645\u0637\u0644\u0648\u0628\u064A\u0646");
        return {
          table: String(c.table),
          id: String(c.id),
          updatedAt: String(c.updatedAt || (/* @__PURE__ */ new Date()).toISOString()),
          deviceId: String(c.deviceId || deviceId || "unknown"),
          deleted: !!c.deleted,
          data: c.deleted ? null : c.data || null
        };
      }
      __name(normalize, "normalize");
      async function push(storage, familyId, changes, deviceId) {
        const list = (changes || []).slice(0, MAX_BATCH);
        const accepted = [];
        const rejected = [];
        const nowMs = Date.now();
        for (const raw of list) {
          const change = normalize(raw, deviceId);
          const stamp = Date.parse(change.updatedAt);
          // المستقبل بس: جهاز فضل أوفلاين أسبوع لازم تغييراته تتقبل،
          // واللي بنحمي منه هو ساعة مقدّمة.
          if (!isFinite(stamp) || stamp - nowMs > MAX_CLOCK_SKEW_MS) {
            rejected.push({
              table: change.table,
              id: change.id,
              reason: "clock_skew",
              updatedAt: change.updatedAt,
              serverTime: new Date(nowMs).toISOString()
            });
            continue;
          }
          const existing = await storage.getRow(familyId, change.table, change.id);
          if (existing && !incomingWins(change, existing)) {
            rejected.push({
              table: change.table,
              id: change.id,
              server: { table: existing.table, id: existing.id, updatedAt: existing.updatedAt, deviceId: existing.deviceId, deleted: !!existing.deleted, data: existing.data }
            });
            continue;
          }
          const saved = await storage.putRow(familyId, change);
          accepted.push({ table: change.table, id: change.id, seq: saved.seq });
        }
        return { accepted, rejected, seq: await storage.lastSeq(familyId) };
      }
      __name(push, "push");
      async function pull(storage, familyId, since, limit) {
        const rows = await storage.rowsSince(familyId, Number(since) || 0, limit || MAX_BATCH);
        const seq = rows.length ? rows[rows.length - 1].seq : Number(since) || 0;
        return {
          rows: rows.map((r) => ({ table: r.table, id: r.id, updatedAt: r.updatedAt, deviceId: r.deviceId, deleted: !!r.deleted, data: r.data, seq: r.seq })),
          seq,
          more: rows.length >= (limit || MAX_BATCH)
        };
      }
      __name(pull, "pull");
      return { MAX_BATCH, cmpVersion, incomingWins, normalize, push, pull };
    });
  }
});

// auth.js
var require_auth = __commonJS({
  "auth.js"(exports, module) {
    var ITER = 1e5;
    function toHex(buf) {
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    __name(toHex, "toHex");
    function randomHex(bytes) {
      const b = new Uint8Array(bytes || 32);
      crypto.getRandomValues(b);
      return toHex(b);
    }
    __name(randomHex, "randomHex");
    async function pbkdf2(secret, saltHex, iterations) {
      const enc = new TextEncoder();
      const key = await crypto.subtle.importKey("raw", enc.encode(String(secret)), "PBKDF2", false, ["deriveBits"]);
      const salt = new Uint8Array((saltHex.match(/.{2}/g) || []).map((h) => parseInt(h, 16)));
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: iterations || ITER, hash: "SHA-256" }, key, 256);
      return toHex(bits);
    }
    __name(pbkdf2, "pbkdf2");
    async function sha256hex(text) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
      return toHex(buf);
    }
    __name(sha256hex, "sha256hex");
    async function hashPin(pin, saltHex) {
      return pbkdf2(pin, saltHex, ITER);
    }
    __name(hashPin, "hashPin");
    async function hashToken(token) {
      return sha256hex(token);
    }
    __name(hashToken, "hashToken");
    module.exports = { ITER, toHex, randomHex, pbkdf2, sha256hex, hashPin, hashToken };
  }
});

// app.js
var require_app = __commonJS({
  "app.js"(exports, module) {
    var core = require_sync_core();
    var auth = require_auth();
    var CORS = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400"
    };
    function json(status, body) {
      return new Response(JSON.stringify(body), { status, headers: Object.assign({ "Content-Type": "application/json; charset=utf-8" }, CORS) });
    }
    __name(json, "json");
    function bearer(req) {
      const h = req.headers.get("Authorization") || "";
      const m = h.match(/^Bearer\s+(.+)$/i);
      return m ? m[1] : null;
    }
    __name(bearer, "bearer");
    function createApp2(deps) {
      const storage = deps.storage;
      async function requireFamily(req) {
        const token = bearer(req);
        if (!token) return { error: json(401, { error: "unauthorized", message: "\u0645\u062D\u062A\u0627\u062C \u062A\u0648\u0643\u0646" }) };
        const tokenHash = await auth.hashToken(token);
        const family = await storage.familyByTokenHash(tokenHash);
        if (!family) return { error: json(401, { error: "unauthorized", message: "\u0627\u0644\u062A\u0648\u0643\u0646 \u0645\u0634 \u0645\u0639\u0631\u0648\u0641 \u2014 \u0627\u0639\u0645\u0644 \u062F\u062E\u0648\u0644 \u062A\u0627\u0646\u064A" }) };
        return { family };
      }
      __name(requireFamily, "requireFamily");
      async function handle(request) {
        const url = new URL(request.url);
        const path = url.pathname.replace(/\/+$/, "") || "/";
        if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
        if (path === "/health") return json(200, { ok: true, service: "family-expenses-sync" });
        if (path === "/auth/setup" && request.method === "POST") {
          let body;
          try {
            body = await request.json();
          } catch (e) {
            return json(400, { error: "invalid_json" });
          }
          const familyCode = String(body.familyCode || "").trim();
          const pin = String(body.pin || "").trim();
          if (familyCode.length < 4) return json(400, { error: "weak_code", message: "\u0643\u0648\u062F \u0627\u0644\u0639\u064A\u0644\u0629 \u0644\u0627\u0632\u0645 \u0664 \u062D\u0631\u0648\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644" });
          if (pin.length < 4) return json(400, { error: "weak_pin", message: "\u0627\u0644\u0640PIN \u0644\u0627\u0632\u0645 \u0664 \u0623\u0631\u0642\u0627\u0645 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644" });
          const codeHash = await auth.sha256hex(familyCode.toLowerCase());
          const existing = await storage.getFamilyByCode(codeHash);
          // الدخول ماينشئش عيلة. كود غلط = رفض واضح، مش عيلة فاضية وتوكن
          // والمستخدم يفتكر إنه دخل. الإنشاء له مسار صريح تحت (/auth/create).
          if (!existing) {
            return json(404, { error: "family_not_found", message: "\u0643\u0648\u062F \u0627\u0644\u0639\u064A\u0644\u0629 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F \u2014 \u0631\u0627\u062C\u0639 \u0627\u0644\u0643\u0648\u062F \u0623\u0648 \u0627\u0639\u0645\u0644 \u0639\u064A\u0644\u0629 \u062C\u062F\u064A\u062F\u0629" });
          }
          const token = auth.randomHex(32);
          const tokenHash = await auth.hashToken(token);
          const pinHash = await auth.hashPin(pin, existing.salt);
          if (pinHash !== existing.pin_hash) return json(403, { error: "bad_pin", message: "\u0643\u0648\u062F \u0627\u0644\u0639\u064A\u0644\u0629 \u0623\u0648 \u0627\u0644\u0640PIN \u063A\u0644\u0637" });
          await storage.addToken(existing.id, tokenHash, body.deviceId);
          return json(200, { familyId: existing.id, token });
        }
        // إنشاء عيلة جديدة — مسار صريح منفصل عن الدخول.
        if (path === "/auth/create" && request.method === "POST") {
          let body;
          try {
            body = await request.json();
          } catch (e) {
            return json(400, { error: "invalid_json" });
          }
          const familyCode = String(body.familyCode || "").trim();
          const pin = String(body.pin || "").trim();
          if (familyCode.length < 4) return json(400, { error: "weak_code", message: "\u0643\u0648\u062F \u0627\u0644\u0639\u064A\u0644\u0629 \u0644\u0627\u0632\u0645 \u0664 \u062D\u0631\u0648\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644" });
          if (pin.length < 4) return json(400, { error: "weak_pin", message: "\u0627\u0644\u0640PIN \u0644\u0627\u0632\u0645 \u0664 \u0623\u0631\u0642\u0627\u0645 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644" });
          const codeHash = await auth.sha256hex(familyCode.toLowerCase());
          if (await storage.getFamilyByCode(codeHash)) {
            return json(409, { error: "family_exists", message: "\u0627\u0644\u0643\u0648\u062F \u062F\u0647 \u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u0627\u0644\u0641\u0639\u0644 \u2014 \u0627\u062F\u062E\u0644 \u0628\u064A\u0647 \u0628\u062F\u0644 \u0645\u0627 \u062A\u0639\u0645\u0644 \u0639\u064A\u0644\u0629 \u062C\u062F\u064A\u062F\u0629" });
          }
          const token = auth.randomHex(32);
          const tokenHash = await auth.hashToken(token);
          const salt = auth.randomHex(16);
          const rec = {
            id: "fam-" + auth.randomHex(8),
            code_hash: codeHash,
            pin_hash: await auth.hashPin(pin, salt),
            salt,
            token_hash: tokenHash,
            created_at: (/* @__PURE__ */ new Date()).toISOString()
          };
          await storage.createFamily(rec);
          await storage.addToken(rec.id, tokenHash, body.deviceId);
          return json(201, { familyId: rec.id, token });
        }
        if (path === "/sync/push" && request.method === "POST") {
          const who = await requireFamily(request);
          if (who.error) return who.error;
          let body;
          try {
            body = await request.json();
          } catch (e) {
            return json(400, { error: "invalid_json" });
          }
          const changes = Array.isArray(body.changes) ? body.changes : [];
          if (!changes.length) return json(200, { accepted: [], rejected: [], seq: await storage.lastSeq(who.family.id) });
          try {
            const res = await core.push(storage, who.family.id, changes, body.deviceId);
            return json(200, res);
          } catch (e) {
            return json(400, { error: "bad_change", message: String(e && e.message ? e.message : e) });
          }
        }
        if (path === "/sync/pull" && request.method === "GET") {
          const who = await requireFamily(request);
          if (who.error) return who.error;
          const since = Number(url.searchParams.get("since") || 0) || 0;
          const limit = Math.min(1e3, Number(url.searchParams.get("limit") || 500) || 500);
          const res = await core.pull(storage, who.family.id, since, limit);
          return json(200, res);
        }
        return json(404, { error: "not_found", path });
      }
      __name(handle, "handle");
      return { handle };
    }
    __name(createApp2, "createApp");
    module.exports = { createApp: createApp2, CORS, json };
  }
});

// d1-store.js
var require_d1_store = __commonJS({
  "d1-store.js"(exports, module) {
    function makeD1Store(db) {
      return {
        async getFamily(id) {
          return db.prepare("SELECT * FROM families WHERE id = ?").bind(id).first();
        },
        async getFamilyByCode(codeHash) {
          return db.prepare("SELECT * FROM families WHERE code_hash = ?").bind(codeHash).first();
        },
        async createFamily(rec) {
          await db.prepare("INSERT INTO families (id, code_hash, pin_hash, salt, token_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(rec.id, rec.code_hash, rec.pin_hash, rec.salt, rec.token_hash, rec.created_at).run();
          return rec;
        },
        async addToken(familyId, tokenHash, deviceId) {
          await db.prepare("INSERT INTO tokens (token_hash, family_id, device_id, created_at) VALUES (?, ?, ?, ?)").bind(tokenHash, familyId, deviceId || null, (/* @__PURE__ */ new Date()).toISOString()).run();
        },
        async familyByTokenHash(tokenHash) {
          const r = await db.prepare("SELECT * FROM tokens WHERE token_hash = ?").bind(tokenHash).first();
          if (!r) return null;
          return this.getFamily(r.family_id);
        },
        async updateFamily(id, patch) {
          const cur = await this.getFamily(id);
          const next = Object.assign({}, cur, patch);
          await db.prepare("UPDATE families SET token_hash = ?, pin_hash = ? WHERE id = ?").bind(next.token_hash, next.pin_hash, id).run();
          return next;
        },
        async getRow(familyId, table, rowId) {
          const r = await db.prepare("SELECT * FROM rows WHERE family_id = ? AND tbl = ? AND row_id = ?").bind(familyId, table, rowId).first();
          return r ? rowOut(r) : null;
        },
        async putRow(familyId, change) {
          await db.prepare(
            "INSERT INTO rows (family_id, tbl, row_id, data, updated_at, device_id, deleted) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(family_id, tbl, row_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, device_id = excluded.device_id, deleted = excluded.deleted, seq = (SELECT COALESCE(MAX(seq), 0) + 1 FROM rows)"
          ).bind(familyId, change.table, change.id, change.data ? JSON.stringify(change.data) : null, change.updatedAt, change.deviceId, change.deleted ? 1 : 0).run();
          return await this.getRow(familyId, change.table, change.id);
        },
        async rowsSince(familyId, seq, limit) {
          const res = await db.prepare("SELECT * FROM rows WHERE family_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?").bind(familyId, Number(seq) || 0, Number(limit) || 500).all();
          return (res.results || []).map(rowOut);
        },
        async lastSeq(familyId) {
          const r = await db.prepare("SELECT MAX(seq) AS s FROM rows WHERE family_id = ?").bind(familyId).first();
          return r && r.s || 0;
        }
      };
    }
    __name(makeD1Store, "makeD1Store");
    function rowOut(r) {
      return {
        seq: r.seq,
        table: r.tbl,
        id: r.row_id,
        data: r.data ? JSON.parse(r.data) : null,
        updatedAt: r.updated_at,
        deviceId: r.device_id,
        deleted: !!r.deleted
      };
    }
    __name(rowOut, "rowOut");
    module.exports = { makeD1Store, rowOut };
  }
});

// index.js
var import_app = __toESM(require_app());
var import_d1_store = __toESM(require_d1_store());
var { createApp } = import_app.default;
var index_default = {
  async fetch(request, env) {
    const app = createApp({ storage: import_d1_store.default.makeD1Store(env.DB) });
    return app.handle(request);
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map