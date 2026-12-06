// ============================================================
// sync.js — ربط Store المحلي (localStorage) بسيرفر idea07-backend
// المبدأ: محلي أولًا. الكتابة بتحصل في Store فورًا، وبعدها بتتحول
// لتغيير مزامنة (sync/push) — لو مفيش اتصال بيتحفظ في outbox ويروح
// لوحده أول ما الاتصال يرجع. القراءة من السيرفر بتحدّث Store.
//
// التغطية الحالية (خرائط صريحة تحت): family_settings, users,
// obligations, expenses, wallets, allowance_requests.
// الباقي (budgets, goals, receivables, gameya, seasonal, zakat, debt,
// freed, notifications) لسه على localStorage — يتضاف بنفس النمط.
// ============================================================
(function (root, factory) {
  const mod = factory(root);
  if (typeof module === "object" && module.exports) module.exports = mod;
  root.Sync = mod;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const FAMILY_ID = "fam-1";

  // حالة الالتزام في الفرونت → حالة السيرفر
  const OBLIGATION_STATUS = { due: "active", paid: "paid", skipped: "skipped", paused: "paused" };
  const OBLIGATION_STATUS_BACK = { active: "due", paid: "paid", skipped: "skipped", paused: "paused" };

  function pick(obj, keys) {
    const out = {};
    keys.forEach((k) => {
      if (obj[k] !== undefined) out[k] = obj[k];
    });
    return out;
  }

  /**
   * خرائط الحقول: كل جدول له toServer(obj, state) و fromServer(row).
   * أي حقل مش في الخريطة مش بيتزامن (مقصود — الحقول المشتقة تُحسب).
   */
  const MAPS = {
    family_settings: {
      id: () => FAMILY_ID,
      toServer: (st) => ({
        family_id: FAMILY_ID,
        salary: st.salary,
        reserved: st.reserved,
        weekly_base: st.weeklyBase,
        currency: st.currency,
        language: st.language,
        kids_envelope_weekly: st.kidsEnvelope ? st.kidsEnvelope.weekly : undefined,
        last_wallet_id: st.lastWalletId,
      }),
      fromServer: (row) => ({
        salary: row.salary,
        reserved: row.reserved,
        weeklyBase: row.weekly_base,
        currency: row.currency,
        language: row.language,
        kidsEnvelope: { weekly: row.kids_envelope_weekly },
        lastWalletId: row.last_wallet_id,
      }),
    },

    users: {
      toServer: (m) => ({
        id: m.id,
        family_id: FAMILY_ID,
        name: m.name,
        role: m.role,
        permissions: m.permission,
        income: m.income,
        allowance_weekly: m.allowanceWeekly,
        note: m.note,
      }),
      fromServer: (row) => ({
        id: row.id,
        name: row.name,
        role: row.role,
        permission: row.permissions,
        income: row.income,
        allowanceWeekly: row.allowance_weekly,
        note: row.note,
      }),
    },

    obligations: {
      toServer: (o) => ({
        id: o.id,
        family_id: FAMILY_ID,
        type: o.kind,
        title: o.name,
        entity: o.entity,
        amount: o.monthly,
        paid_count: o.paid,
        total_count: o.total,
        progress: o.progress,
        status: OBLIGATION_STATUS[o.status] || "active",
        icon: o.icon,
        details: o.details,
      }),
      fromServer: (row) => ({
        id: row.id,
        kind: row.type,
        name: row.title,
        entity: row.entity,
        monthly: row.amount,
        paid: row.paid_count,
        total: row.total_count,
        progress: row.progress,
        status: OBLIGATION_STATUS_BACK[row.status] || row.status,
        icon: row.icon,
        due: row.due_date,
      }),
    },

    expenses: {
      toServer: (e) => ({
        id: e.id,
        family_id: FAMILY_ID,
        user_id: e.owner,
        wallet_id: e.walletId,
        category: e.category,
        amount: e.amount,
        date: e.date,
      }),
      fromServer: (row) => ({
        id: row.id,
        amount: row.amount,
        category: row.category,
        date: row.date,
        owner: row.user_id,
        walletId: row.wallet_id,
      }),
    },

    wallets: {
      toServer: (w) => ({
        id: w.id,
        family_id: FAMILY_ID,
        name: w.name,
        balance: w.balance,
      }),
      fromServer: (row) => ({ id: row.id, name: row.name, balance: row.balance }),
    },

    allowance_requests: {
      toServer: (r) => ({
        id: r.id,
        family_id: FAMILY_ID,
        kid_user_id: r.memberId,
        member_name: r.memberName,
        amount: r.amount,
        reason: r.reason,
        status: r.status,
        reject_reason: r.rejectReason,
        decided_at: r.decidedAt,
        created_at: r.createdAt,
      }),
      fromServer: (row) => ({
        id: row.id,
        memberId: row.kid_user_id,
        memberName: row.member_name,
        amount: row.amount,
        reason: row.reason,
        status: row.status,
        rejectReason: row.reject_reason || "",
        decidedAt: row.decided_at,
        createdAt: row.created_at,
      }),
    },
  };

  // مفاتيح Store المقابلة لكل جدول (لتوليد التغييرات من الحالة)
  const STATE_KEYS = {
    family_settings: null, // من الحالة نفسها
    users: "members",
    obligations: "obligations",
    expenses: "expenses",
    wallets: "wallets",
    allowance_requests: "requests",
  };

  function rowsOf(state, table) {
    const key = STATE_KEYS[table];
    if (key === null) return [MAPS.family_settings.toServer(state)];
    return (state[key] || []).map((item) => MAPS[table].toServer(item));
  }

  function idOf(table, row) {
    if (table === "family_settings") return FAMILY_ID;
    return row.id;
  }

  /** يحوّل حالة Store إلى دفعة تغييرات جاهزة لـsync/push. */
  function changesFrom(state, updatedAt) {
    const stamp = updatedAt || new Date().toISOString();
    const changes = [];
    Object.keys(MAPS).forEach((table) => {
      rowsOf(state, table).forEach((row) => {
        const data = pick(row, Object.keys(row).filter((k) => row[k] !== undefined));
        changes.push({ table, id: idOf(table, row), updatedAt: stamp, deleted: false, data });
      });
    });
    return changes;
  }

  /** يطبّق صفوف السيرفر (من sync/pull) على حالة Store — بلا حفظ. */
  function applyRows(state, rows) {
    const applied = { updated: 0, skipped: [] };
    (rows || []).forEach((ch) => {
      const map = MAPS[ch.table];
      if (!map || !ch.data) {
        applied.skipped.push(ch.table);
        return;
      }
      if (ch.table === "family_settings") {
        Object.assign(state, map.fromServer(ch.data));
        applied.updated += 1;
        return;
      }
      const key = STATE_KEYS[ch.table];
      if (!key) return;
      const list = state[key] || (state[key] = []);
      const mapped = map.fromServer(ch.data);
      const idx = list.findIndex((x) => x.id === mapped.id);
      if (idx >= 0) list[idx] = Object.assign({}, list[idx], mapped);
      else list.push(mapped);
      applied.updated += 1;
    });
    return applied;
  }

  /** محرّك بسيط: login → drain الطابور → pull → تطبيق → حفظ. */
  async function connect(Api, Store, memberId, pin) {
    await Api.login(memberId, pin);
    const drained = await Api.drain();
    const pull = await Api.pull();
    const applied = applyRows(Store.state, pull.changes || []);
    Store.save();
    return { drained, applied, cursor: pull.cursor || pull.asOf || null };
  }

  /** بعد أي كتابة محلية: يبعت التغييرات (أو يحفظها في الطابور لو أوفلاين). */
  async function flush(Api, Store, tables) {
    const state = Store.state;
    const list = tables && tables.length ? tables : Object.keys(MAPS);
    const changes = [];
    list.forEach((table) => {
      rowsOf(state, table).forEach((row) => {
        changes.push({
          table,
          id: idOf(table, row),
          updatedAt: new Date().toISOString(),
          deleted: false,
          data: row,
        });
      });
    });
    return Api.pushChanges(changes);
  }

  return {
    FAMILY_ID,
    MAPS,
    STATE_KEYS,
    changesFrom,
    applyRows,
    connect,
    flush,
  };
});
