// ============================================================
// sync.js — ربط Store المحلي (localStorage) بسيرفر idea07-backend
// المبدأ: محلي أولًا. الكتابة بتحصل في Store فورًا، وبعدها بتتحول
// لتغيير مزامنة (sync/push) — لو مفيش اتصال بيتحفظ في outbox ويروح
// لوحده أول ما الاتصال يرجع. القراءة من السيرفر بتحدّث Store.
//
// التغطية: ٢٥ جدول مزامنة (كل SYNC_TABLES) — ٧ مباشرة + ١٨ مشتقة:
//   family_settings, users, obligations, expenses, wallets, allowance_requests,
//   budgets, goals, gold_prices, gold_holdings, gold_transactions,
//   receivables, receivable_receipts, seasonal_plans, zakat, zakat_payments,
//   debt_plans, debt_plan_overrides, freed_money,
//   gameya_rounds, gameya_members, gameya_payouts, gameya_turn_log, notifications
// بعضها مشتق: جمعيات = التزامات نوع gamaya، أكوام الدين = debtPlan،
// وذهب/زكاة = كائنات متداخلة في الحالة.
// ============================================================
(function (root, factory) {
  const mod = factory(root);
  if (typeof module === "object" && module.exports) module.exports = mod;
  root.Sync = mod;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const FAMILY_ID = "fam-1";

  const OBLIGATION_STATUS = { due: "active", paid: "paid", skipped: "skipped", paused: "paused" };
  const OBLIGATION_STATUS_BACK = { active: "due", paid: "paid", skipped: "skipped", paused: "paused" };

  function isIsoDay(v) {
    return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  }
  function arr(v) {
    return Array.isArray(v) ? v : [];
  }

  /**
   * كل كيان: rows(state) بيرجّع صفوف السيرفر، وapply(state, row) بيرجّع
   * الحالة المحدّثة. مفاتيح id ثابتة عشان المزامنة تبقى idempotent.
   */
  const ENTITIES = {
    // ---------- مباشر ----------
    family_settings: {
      rows: (st) => [
        {
          family_id: FAMILY_ID,
          salary: st.salary,
          reserved: st.reserved,
          weekly_base: st.weeklyBase,
          currency: st.currency || (st.settings && st.settings.currency),
          language: st.language || (st.settings && st.settings.language),
          kids_envelope_weekly: st.kidsEnvelope ? st.kidsEnvelope.weekly : undefined,
          last_wallet_id: st.lastWalletId,
          // مصفوفة الصلاحيات (0039): بتتزامن مع صف العيلة — السيرفر بيخزن
          // الحقول الإضافية كما هي، فمفيش حاجة لعمود جديد في قاعدة البيانات.
          permissions: st.permissions && typeof st.permissions === "object" ? st.permissions : undefined,
        },
      ],
      id: () => FAMILY_ID,
      apply: (st, row) => {
        st.salary = row.salary;
        st.reserved = row.reserved;
        st.weeklyBase = row.weekly_base;
        if (row.kids_envelope_weekly !== undefined)
          st.kidsEnvelope = Object.assign({}, st.kidsEnvelope, { weekly: row.kids_envelope_weekly });
        st.lastWalletId = row.last_wallet_id;
        // صف قديم من جهاز لسه ما حدّثش مش بيرجّع المصفوفة للافتراضي.
        if (row.permissions && typeof row.permissions === "object") st.permissions = row.permissions;
      },
    },

    // سجل التغييرات (0039): جدول مستقل — السيرفر بيقبل أي جدول ويخزنه JSON.
    change_log: {
      rows: (st) =>
        arr(st.changeLog).slice(0, 50).map((c) => ({
          id: c.id,
          family_id: FAMILY_ID,
          at: c.at,
          member_id: c.memberId,
          member_name: c.memberName,
          role: c.role,
          area: c.area,
          text: c.text,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        if (!Array.isArray(st.changeLog)) st.changeLog = [];
        const entry = {
          id: row.id,
          at: row.at,
          memberId: row.member_id,
          memberName: row.member_name,
          role: row.role,
          area: row.area,
          text: row.text
        };
        const i = st.changeLog.findIndex((x) => x.id === row.id);
        if (i >= 0) st.changeLog[i] = Object.assign({}, st.changeLog[i], entry);
        else st.changeLog.push(entry);
        st.changeLog.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
        if (st.changeLog.length > 50) st.changeLog = st.changeLog.slice(0, 50);
      },
    },

    users: {
      rows: (st) =>
        arr(st.members).map((m) => ({
          id: m.id,
          family_id: FAMILY_ID,
          name: m.name,
          role: m.role,
          permissions: m.permission,
          income: m.income,
          allowance_weekly: m.allowanceWeekly,
          note: m.note,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        upsert(st, "members", {
          id: row.id,
          name: row.name,
          role: row.role,
          permission: row.permissions,
          income: row.income,
          allowanceWeekly: row.allowance_weekly,
          note: row.note,
        });
      },
    },

    obligations: {
      rows: (st) =>
        arr(st.obligations).map((o) => ({
          id: o.id,
          family_id: FAMILY_ID,
          type: o.kind,
          title: o.name,
          entity: o.entity,
          // المبلغ بيختلف حسب النوع: قسط monthly، جمعية round، دين/فاتورة amount
          amount: o.monthly !== undefined ? o.monthly : (o.round !== undefined ? o.round : o.amount),
          paid_count: o.paid,
          total_count: o.total,
          progress: o.progress,
          status: OBLIGATION_STATUS[o.status] || "active",
          icon: o.icon,
          details: o.details,
          due_date: o.due,
          rolled_over: o.rolledOver,
          renewals: o.renewals,
          // الدائن وعلامة «خاص» والملاحظات — حقول لازم تعدّي زي ما هي،
          // وإلا دين خاص بيوصل جهاز تاني من غير علامة خصوصية.
          to_whom: o.toWhom,
          private: o.private === true,
          repay: o.repay,
          notes: o.notes,
          // نسخة كاملة من الصف كضمان: أي حقل جديد بيعدّي من غير ما نعدّل الماب
          payload: o,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        const mapped = {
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
          details: row.details,
          due: row.due_date,
          rolledOver: row.rolled_over,
          renewals: row.renewals || [],
          toWhom: row.to_whom,
          private: row.private === true,
          repay: row.repay,
        };
        const base = row.payload && typeof row.payload === "object" ? row.payload : null;
        const merged = base ? Object.assign(mapped, base) : mapped;
        // monthly مش حقل صحيح لغير الأقساط/المدرسة — ما نضيفهوش من عمود المبلغ
        if (base && !("monthly" in base) && row.type !== "installment" && row.type !== "school") delete merged.monthly;
        upsert(st, "obligations", merged);
      },
    },

    expenses: {
      rows: (st) =>
        arr(st.expenses).map((e) => ({
          id: e.id,
          family_id: FAMILY_ID,
          user_id: e.owner,
          wallet_id: e.walletId,
          category: e.category,
          amount: e.amount,
          date: e.date,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        upsert(st, "expenses", {
          id: row.id,
          amount: row.amount,
          category: row.category,
          date: row.date,
          owner: row.user_id,
          walletId: row.wallet_id,
        });
      },
    },

    wallets: {
      rows: (st) =>
        arr(st.wallets).map((w) => ({
          id: w.id,
          family_id: FAMILY_ID,
          name: w.name,
          balance: w.balance,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        upsert(st, "wallets", { id: row.id, name: row.name, balance: row.balance });
      },
    },

    allowance_requests: {
      rows: (st) =>
        arr(st.requests).map((r) => ({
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
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        upsert(st, "requests", {
          id: row.id,
          memberId: row.kid_user_id,
          memberName: row.member_name,
          amount: row.amount,
          reason: row.reason,
          status: row.status,
          rejectReason: row.reject_reason || "",
          decidedAt: row.decided_at,
          createdAt: row.created_at,
        });
      },
    },

    // ---------- ميزانيات: كائن {تصنيف: حد} ----------
    budgets: {
      rows: (st) =>
        Object.keys(st.budgets || {}).map((category) => ({
          id: "budget-" + category,
          family_id: FAMILY_ID,
          category,
          monthly_limit: st.budgets[category],
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        if (!st.budgets) st.budgets = {};
        st.budgets[row.category] = row.monthly_limit;
      },
    },

    // ---------- أهداف الادخار ----------
    goals: {
      rows: (st) =>
        arr(st.goals).map((g) => ({
          id: g.id,
          family_id: FAMILY_ID,
          user_id: g.owner,
          name: g.name,
          target: g.target,
          current: g.saved,
          target_date: isIsoDay(g.targetDate) ? g.targetDate : undefined,
          status: g.status || "active",
          note: g.note,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        upsert(st, "goals", {
          id: row.id,
          name: row.name,
          target: row.target,
          saved: row.current,
          targetDate: row.target_date,
          status: row.status,
          note: row.note,
        });
      },
    },

    // ---------- الذهب: أسعار / مقتنيات / حركات ----------
    gold_prices: {
      rows: (st) =>
        Object.keys((st.gold && st.gold.prices) || {}).map((karat) => ({
          family_id: FAMILY_ID,
          karat: parseInt(karat, 10),
          price_per_gram: st.gold.prices[karat],
        })),
      id: (row) => String(row.karat),
      apply: (st, row) => {
        if (!st.gold) st.gold = {};
        if (!st.gold.prices) st.gold.prices = {};
        st.gold.prices[String(row.karat)] = row.price_per_gram;
      },
    },
    gold_holdings: {
      rows: (st) =>
        arr(st.gold && st.gold.items).map((h) => ({
          id: h.id,
          family_id: FAMILY_ID,
          name: h.name,
          karat: h.karat,
          grams: h.grams,
          price_per_gram: h.pricePerGram,
          excluded_from_zakat: h.excluded ? 1 : 0,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        if (!st.gold) st.gold = {};
        if (!st.gold.items) st.gold.items = [];
        upsert(st.gold, "items", {
          id: row.id,
          name: row.name,
          karat: row.karat,
          grams: row.grams,
          pricePerGram: row.price_per_gram,
          excluded: !!row.excluded_from_zakat,
        });
      },
    },
    gold_transactions: {
      rows: (st) =>
        arr(st.gold && st.gold.transactions).map((t) => ({
          id: t.id,
          family_id: FAMILY_ID,
          holding_id: t.holdingId,
          type: t.type,
          name: t.name,
          karat: t.karat,
          grams: t.grams,
          price_per_gram: t.price,
          date: t.date,
          note: t.note,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        if (!st.gold) st.gold = {};
        if (!st.gold.transactions) st.gold.transactions = [];
        upsert(st.gold, "transactions", {
          id: row.id,
          holdingId: row.holding_id,
          type: row.type,
          name: row.name,
          karat: row.karat,
          grams: row.grams,
          price: row.price_per_gram,
          date: row.date,
          note: row.note,
        });
      },
    },

    // ---------- المستحقات (فلوس لينا عند الناس) ----------
    receivables: {
      rows: (st) =>
        arr(st.receivables).map((r) => ({
          id: r.id,
          family_id: FAMILY_ID,
          debtor_name: r.debtor,
          amount: r.amount,
          due_date: isIsoDay(r.date) ? r.date : undefined,
          status: r.status,
          received_at: r.receivedAt,
          created_at: r.date,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        upsert(st, "receivables", {
          id: row.id,
          debtor: row.debtor_name,
          amount: row.amount,
          date: row.due_date || row.created_at,
          status: row.status,
          receivedAt: row.received_at,
        });
      },
    },
    receivable_receipts: {
      rows: (st) => {
        const out = [];
        arr(st.receivables).forEach((r) => {
          arr(r.receipts).forEach((rc, i) => {
            out.push({
              id: rc.id || "rcpt-" + r.id + "-" + i,
              receivable_id: r.id,
              amount: rc.amount,
              date: rc.date,
            });
          });
        });
        return out;
      },
      id: (row) => row.id,
      apply: (st, row) => {
        const parent = arr(st.receivables).find((r) => r.id === row.receivable_id);
        if (!parent) return;
        if (!parent.receipts) parent.receipts = [];
        const idx = parent.receipts.findIndex((x, i) => (x.id || "rcpt-" + row.receivable_id + "-" + i) === row.id);
        const item = { id: row.id, amount: row.amount, date: row.date };
        if (idx >= 0) parent.receipts[idx] = Object.assign({}, parent.receipts[idx], item);
        else parent.receipts.push(item);
      },
    },

    // ---------- المصاريف الموسمية ----------
    seasonal_plans: {
      rows: (st) =>
        arr(st.seasonal).map((p) => ({
          id: p.id,
          family_id: FAMILY_ID,
          name: p.name,
          target_amount: p.target,
          target_date: isIsoDay(p.due) ? p.due : undefined,
          monthly_set_aside: p.monthly,
          monthly_override: p.monthlyOverride,
          saved_so_far: p.saved,
          template: p.template,
          status: p.status,
          created_month: p.createdMonth,
          monthly_at_start: p.monthlyAtStart,
          completed_at: p.completedAt,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        upsert(st, "seasonal", {
          id: row.id,
          name: row.name,
          target: row.target_amount,
          due: row.target_date,
          monthly: row.monthly_set_aside,
          monthlyOverride: row.monthly_override,
          saved: row.saved_so_far,
          template: row.template,
          status: row.status,
          createdMonth: row.created_month,
          monthlyAtStart: row.monthly_at_start,
          completedAt: row.completed_at,
        });
      },
    },

    // ---------- الزكاة ----------
    zakat: {
      rows: (st) => [
        {
          family_id: FAMILY_ID,
          saved_money: (st.zakat && st.zakat.savedMoney) || 0,
          nisab: st.zakat && st.zakat.nisab,
          haul_date: st.zakat && st.zakat.haulDate,
          first_nisab_date: st.zakat && st.zakat.firstNisabDate,
        },
      ],
      id: () => FAMILY_ID,
      apply: (st, row) => {
        if (!st.zakat) st.zakat = {};
        st.zakat.savedMoney = row.saved_money;
        st.zakat.nisab = row.nisab;
        st.zakat.haulDate = row.haul_date;
        st.zakat.firstNisabDate = row.first_nisab_date;
      },
    },
    zakat_payments: {
      rows: (st) =>
        arr(st.zakat && st.zakat.payments).map((p) => ({
          id: p.id,
          family_id: FAMILY_ID,
          amount: p.amount,
          date: p.date,
          year: p.year,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        if (!st.zakat) st.zakat = {};
        if (!st.zakat.payments) st.zakat.payments = [];
        upsert(st.zakat, "payments", { id: row.id, amount: row.amount, date: row.date, year: row.year });
      },
    },

    // ---------- خطة الديون ----------
    debt_plans: {
      rows: (st) => [
        { family_id: FAMILY_ID, method: (st.debtPlan && st.debtPlan.method) || "snowball" },
      ],
      id: () => FAMILY_ID,
      apply: (st, row) => {
        if (!st.debtPlan) st.debtPlan = {};
        st.debtPlan.method = row.method;
      },
    },
    debt_plan_overrides: {
      rows: (st) => {
        const dp = st.debtPlan || {};
        const ids = new Set([].concat(arr(dp.excludedIds), arr(dp.includedIds), Object.keys(dp.monthlyPayments || {}), Object.keys(dp.oneTimeExtras || {})));
        return Array.from(ids).map((obId) => ({
          id: "dpo-" + obId,
          family_id: FAMILY_ID,
          obligation_id: obId,
          in_plan: arr(dp.excludedIds).includes(obId) ? 0 : 1,
          monthly_payment: (dp.monthlyPayments || {})[obId],
          one_time_extra: (dp.oneTimeExtras || {})[obId],
        }));
      },
      id: (row) => row.id,
      apply: (st, row) => {
        if (!st.debtPlan) st.debtPlan = {};
        const dp = st.debtPlan;
        dp.excludedIds = arr(dp.excludedIds).filter((x) => x !== row.obligation_id);
        dp.includedIds = arr(dp.includedIds).filter((x) => x !== row.obligation_id);
        if (row.in_plan) dp.includedIds.push(row.obligation_id);
        else dp.excludedIds.push(row.obligation_id);
        if (!dp.monthlyPayments) dp.monthlyPayments = {};
        if (!dp.oneTimeExtras) dp.oneTimeExtras = {};
        if (row.monthly_payment !== null && row.monthly_payment !== undefined)
          dp.monthlyPayments[row.obligation_id] = row.monthly_payment;
        if (row.one_time_extra !== null && row.one_time_extra !== undefined)
          dp.oneTimeExtras[row.obligation_id] = row.one_time_extra;
      },
    },

    // ---------- الفلوس المحررة ----------
    freed_money: {
      rows: (st) =>
        arr(st.freed).map((f) => ({
          id: f.id,
          family_id: FAMILY_ID,
          obligation_id: f.obligationId,
          obligation_name: f.obligationName,
          amount: f.amount,
          status: f.status,
          goal_id: f.goalId,
          debt_id: f.debtId,
          once: f.once ? 1 : 0,
          freed_at: f.freedAt,
          note: f.note,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        upsert(st, "freed", {
          id: row.id,
          obligationId: row.obligation_id,
          obligationName: row.obligation_name,
          amount: row.amount,
          status: row.status,
          goalId: row.goal_id,
          debtId: row.debt_id,
          once: !!row.once,
          freedAt: row.freed_at,
          note: row.note,
        });
      },
    },

    // ---------- الجمعيات: مشتقة من التزامات نوع gamaya ----------
    gameya_rounds: {
      rows: (st) =>
        arr(st.obligations)
          .filter((o) => o.kind === "gamaya")
          .map((o) => ({
            id: "gr-" + o.id,
            family_id: FAMILY_ID,
            obligation_id: o.id,
            name: o.name,
            monthly_amount: o.round,
            turn_month: isIsoDay(o.cycleMonth) ? o.cycleMonth : o.cycleMonth,
            status: OBLIGATION_STATUS[o.status] || "active",
          })),
      id: (row) => row.id,
      apply: (st, row) => {
        const o = arr(st.obligations).find((x) => x.id === row.obligation_id);
        if (!o) return;
        o.name = row.name;
        o.round = row.monthly_amount;
        o.cycleMonth = row.turn_month;
        o.status = OBLIGATION_STATUS_BACK[row.status] || row.status;
      },
    },
    gameya_members: {
      rows: (st) => {
        const out = [];
        arr(st.obligations)
          .filter((o) => o.kind === "gamaya")
          .forEach((o) => {
            arr(o.members).forEach((m) => {
              out.push({
                id: "gm-" + o.id + "-" + m.turn,
                round_id: "gr-" + o.id,
                user_id: m.userId,
                member_name: m.name,
                turn_order: m.turn,
                paid_this_month: m.paidThisMonth ? 1 : 0,
              });
            });
          });
        return out;
      },
      id: (row) => row.id,
      apply: (st, row) => {
        const o = arr(st.obligations).find((x) => "gr-" + x.id === row.round_id);
        if (!o) return;
        if (!o.members) o.members = [];
        const idx = o.members.findIndex((m) => m.turn === row.turn_order);
        const item = {
          name: row.member_name,
          turn: row.turn_order,
          userId: row.user_id,
          paidThisMonth: !!row.paid_this_month,
        };
        if (idx >= 0) o.members[idx] = Object.assign({}, o.members[idx], item);
        else o.members.push(item);
      },
    },
    gameya_payouts: {
      rows: (st) => {
        const out = [];
        arr(st.obligations)
          .filter((o) => o.kind === "gamaya")
          .forEach((o) => {
            arr(o.payouts).forEach((p, i) => {
              out.push({
                id: p.id || "gp-" + o.id + "-" + i,
                round_id: "gr-" + o.id,
                member_id: p.memberId,
                amount: p.amount,
                shortfall: p.shortfall,
                date: p.date,
              });
            });
          });
        return out;
      },
      id: (row) => row.id,
      apply: (st, row) => {
        const o = arr(st.obligations).find((x) => "gr-" + x.id === row.round_id);
        if (!o) return;
        if (!o.payouts) o.payouts = [];
        const item = { id: row.id, member: row.member, memberId: row.member_id, amount: row.amount, shortfall: row.shortfall, date: row.date };
        const idx = o.payouts.findIndex((p, i) => (p.id || "gp-" + o.id + "-" + i) === row.id);
        if (idx >= 0) o.payouts[idx] = Object.assign({}, o.payouts[idx], item);
        else o.payouts.push(item);
      },
    },
    gameya_turn_log: {
      rows: (st) => {
        const out = [];
        arr(st.obligations)
          .filter((o) => o.kind === "gamaya")
          .forEach((o) => {
            arr(o.turnLog).forEach((t, i) => {
              out.push({
                id: t.id || "gt-" + o.id + "-" + i,
                round_id: "gr-" + o.id,
                member_a_id: t.a,
                member_b_id: t.b,
                date: t.date,
              });
            });
          });
        return out;
      },
      id: (row) => row.id,
      apply: (st, row) => {
        const o = arr(st.obligations).find((x) => "gr-" + x.id === row.round_id);
        if (!o) return;
        if (!o.turnLog) o.turnLog = [];
        const idx = o.turnLog.findIndex((t, i) => (t.id || "gt-" + o.id + "-" + i) === row.id);
        const item = { id: row.id, a: row.member_a_id, b: row.member_b_id, date: row.date };
        if (idx >= 0) o.turnLog[idx] = Object.assign({}, o.turnLog[idx], item);
        else o.turnLog.push(item);
      },
    },

    // ---------- الإشعارات (سجل السيرفر — الفرونت مش بيعرضها كقائمة بعد) ----------
    notifications: {
      rows: (st) =>
        arr(st.notifications).map((n) => ({
          id: n.id,
          family_id: FAMILY_ID,
          user_id: n.userId,
          obligation_id: n.obligationId,
          type: n.type,
          title: n.title,
          body: n.body,
          channel: n.channel,
          sent_at: n.sentAt,
          confirmed: n.confirmed ? 1 : 0,
          read: n.read ? 1 : 0,
        })),
      id: (row) => row.id,
      apply: (st, row) => {
        upsert(st, "notifications", {
          id: row.id,
          userId: row.user_id,
          obligationId: row.obligation_id,
          type: row.type,
          title: row.title,
          body: row.body,
          channel: row.channel,
          sentAt: row.sent_at,
          confirmed: !!row.confirmed,
          read: !!row.read,
        });
      },
    },
  };

  // ---------- أدوات ----------
  function upsert(state, key, item) {
    const list = state[key] || (state[key] = []);
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx >= 0) list[idx] = Object.assign({}, list[idx], item);
    else list.push(item);
    return list;
  }

  /** يحوّل حالة Store إلى دفعة تغييرات جاهزة لـsync/push. */
  // مقارنة ثابتة: نفس المحتوى بمفاتيح مرتبة = نفس الصف. المقارنة بـ
  // JSON.stringify العادية كانت بتفشل لصفوف جاية من السيرفر (ترتيب مفاتيح
  // مختلف) فكل حفظ كان بيتبعت الجدول كله بختم جديد وبيغطي على تعديلات غيره.
  function canon(v) {
    if (v === null || v === undefined) return "null";
    if (typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
    return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
  }

  // جداول `rows()` بترجّع منها معروض مقلّم مش كل الحالة: سجل التغييرات
  // بيظهر آخر ٥٠ صف. مقارنة لقطة بلقطة على جدول زي ده بتفهم الصف اللي خرج
  // من النافذة على إنه اتحذف، فتبعت tombstone لصف السيرفر لسه محتفظ بيه.
  // التقليم في الجداول دي مسؤولية السيرفر.
  const DISPLAY_CAPPED = { change_log: true };

  // أي صف كان موجود في لقطة وبقى مش موجود = حذف لازم يتبعت deleted،
  // وإلا السحب بيرجّعه تاني (الحذف كان مكتوب للمصاريف بس).
  function removalsBetween(beforeState, afterState) {
    const out = [];
    Object.keys(ENTITIES).forEach((table) => {
      if (DISPLAY_CAPPED[table]) return;
      const ent = ENTITIES[table];
      let before = [];
      let after = [];
      try { before = ent.rows(beforeState) || []; } catch (e) { before = []; }
      try { after = ent.rows(afterState) || []; } catch (e) { after = []; }
      const afterIds = new Set(after.map((r) => ent.id(r)));
      before.forEach((r) => {
        const id = ent.id(r);
        if (id && !afterIds.has(id)) out.push({ table, id });
      });
    });
    return out;
  }

  function changesFrom(state, updatedAt, tables) {
    const stamp = updatedAt || new Date().toISOString();
    const list = tables && tables.length ? tables : Object.keys(ENTITIES);
    const changes = [];
    list.forEach((table) => {
      const ent = ENTITIES[table];
      if (!ent) return;
      ent.rows(state).forEach((row) => {
        const data = {};
        Object.keys(row).forEach((k) => {
          if (row[k] !== undefined) data[k] = row[k];
        });
        changes.push({ table, id: ent.id(row), updatedAt: stamp, deleted: false, data });
      });
    });
    // بصمات الحذف بتتبعت كصفوف deleted، وبنسيبها ٧ أيام بس (الإرسال متكرر
    // ومأمون على السيرفر) عشان الحالة ما تتضخمش.
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const tombs = (state.syncDeleted || []).filter((t) => {
      const at = new Date(t.updatedAt || 0).getTime();
      return at > cutoff;
    });
    if (tombs.length !== (state.syncDeleted || []).length) state.syncDeleted = tombs;
    tombs.forEach((t) => {
      if (tables && tables.length && tables.indexOf(t.table) < 0) return;
      changes.push({ table: t.table, id: t.id, updatedAt: t.updatedAt || stamp, deleted: true, data: null });
    });
    return changes;
  }

  /** يطبّق صفوف السيرفر (من sync/pull) على حالة Store — بلا حفظ. */
  function applyRows(state, rows) {
    const applied = { updated: 0, skipped: [] };
    (rows || []).forEach((ch) => {
      const ent = ENTITIES[ch.table];
      if (!ent || !ch.data) {
        applied.skipped.push(ch.table);
        return;
      }
      if (ch.deleted) {
        applied.skipped.push(ch.table + ":deleted");
        return;
      }
      ent.apply(state, ch.data);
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
    return Api.pushChanges(changesFrom(Store.state, new Date().toISOString(), tables));
  }

  return {
    FAMILY_ID,
    ENTITIES,
    changesFrom,
    canon,
    removalsBetween,
    DISPLAY_CAPPED,
    applyRows,
    connect,
    flush,
  };
});
