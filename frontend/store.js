// ============================================================
// store.js — حالة التطبيق + الحسابات المشتقة + الحفظ المحلي
// منطق خالص بلا DOM (قابل للاختبار في node).
// - الحالة تُحمَّل من localStorage (مفتاح idea07-v1)، وإلا من SEED.
// - كل الأرقام المعروضة محسوبة من الحالة، لا مكتوبة في الكود.
// - القاعدة الموحدة: «المتبقي» = بعد القسط الحالي.
// ============================================================

const STORE_KEY = "idea07-v1";
// مفتاح منفصل لنسخة الدخول التجريبي — بيانات المستخدم (idea07-v1) لا تُمس أبداً أثناء التجريبي.
const DEMO_KEY = "idea07-v1-demo";

// ---------- مصفوفة الصلاحيات (0035): مين يعدّل إيه ----------
// أربع مناطق بس: فواتير / ميزانيات / أهداف / إعدادات.
// الرؤية (مين يشوف إيه) حاجة تانية — مكانها «أدوار العائلة».
const PERM_AREAS = [
  { id: "bills", label: "فواتير" },
  { id: "budgets", label: "ميزانيات" },
  { id: "goals", label: "أهداف" },
  { id: "settings", label: "إعدادات" },
];
const PERM_ROLES = ["father", "mother", "kids"];
const PERM_DEFAULTS = {
  father: { bills: true, budgets: true, goals: true, settings: true },
  mother: { bills: true, budgets: false, goals: true, settings: false },
  kids: { bills: false, budgets: false, goals: false, settings: false },
};
function defaultPermissions() {
  const out = {};
  PERM_ROLES.forEach((r) => { out[r] = Object.assign({}, PERM_DEFAULTS[r]); });
  return out;
}

const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const AR_MONTH_IDX = { "يناير": 0, "فبراير": 1, "مارس": 2, "أبريل": 3, "مايو": 4, "يونيو": 5, "يوليو": 6, "أغسطس": 7, "سبتمبر": 8, "أكتوبر": 9, "نوفمبر": 10, "ديسمبر": 11 };

const KIND_LABELS = {
  installment: "قسط",
  school: "مدرسة",
  bill: "فاتورة",
  subscription: "اشتراك",
  gamaya: "جمعية",
  debt: "دين / سلفة",
  rent: "إيجار"
};
// قوالب المصاريف الموسمية/السنوية (P2-15، قرار 4).
const SEASONAL_TEMPLATE_LABELS = {
  school: "دخول مدارس",
  ramadan: "رمضان",
  "eid-fitr": "عيد الفطر",
  "eid-adha": "عيد الأضحى",
  license: "رخصة السيارة",
  custom: "مخصص"
};
// الأنواع التي تتجدد تلقائياً كل شهر (P2-14): فواتير واشتراكات
// شهرية بلا نهاية + إيجار. الأقساط بعدد محدود والمدرسة
// والجمعية والدين لا تتجدد.
const RENEWABLE_KINDS = ["bill", "subscription", "rent"];

// يستخرج تاريخاً من نص عربي مثل "28 نوفمبر" أو "يتجدد 5 ديسمبر".
// year افتراضياً سنة اليوم. يعيد null إن لم يجد تاريخاً.
// تنسيق التاريخ الموحّد: yyyy-mm-dd. بنقبل الشكل القديم "5 ديسمبر" للبيانات المحفوظة قبل التوحيد.
function parseDue(str, year) {
  if (!str) return null;
  const s = String(str).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  const m = s.match(/(\d{1,2})\s+(يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)/);
  if (!m) return null;
  const y = year || new Date().getFullYear();
  return new Date(y, AR_MONTH_IDX[m[2]], parseInt(m[1], 10));
}

// إضافة شهور مع تثبيت اليوم على آخر يوم في الشهر لو الشهر أقصر.
function addMonthsClamped(d, n) {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last));
}

function fmtDay(d) {
  return d.getDate() + " " + AR_MONTHS[d.getMonth()];
}

function isoDay(d) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

function daysBetween(a, b) {
  const ms = 86400000;
  const da = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const db = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((db - da) / ms);
}

// حدود الأسبوع المصري (السبت..الجمعة) الذي فيه اليوم.
function weekBounds(today) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const back = (d.getDay() + 1) % 7; // أيام منذ السبت
  const start = new Date(d);
  start.setDate(d.getDate() - back);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start, end };
}

const Store = {
  state: null,
  demo: false, // وضع الدخول التجريبي — في الذاكرة فقط، لا يُحفظ في الحالة.

  // ---------- الدخول التجريبي (بلا تسجيل وبلا PIN) ----------
  // القاعدة الصارمة: التجريبي يعمل على مفتاح منفصل (DEMO_KEY)؛ save()
  // في وضع التجريبي تكتب هناك فقط — بيانات المستخدم (STORE_KEY) لا تُمس أبداً.
  isDemo() {
    return this.demo === true;
  },

  enterDemo() {
    this.demo = true;
    this.state = JSON.parse(JSON.stringify(SEED));
    this.state.settings.onboarded = true; // التجريبي يتخطى التأهيل — بلا إعداد.
    this.save(); // تكتب في DEMO_KEY لأن demo = true.
    return this.state;
  },

  exitDemo() {
    this.demo = false;
    try {
      if (typeof localStorage !== "undefined") localStorage.removeItem(DEMO_KEY);
    } catch (e) {}
    this.load(); // يرجّع بيانات المستخدم المحفوظة سليمة (أو SEED إن لم توجد).
    return this.state;
  },

  load() {
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) {
          const s = JSON.parse(raw);
          if (s && s.version === SEED.version && Array.isArray(s.obligations)) {
            this.state = s;
            // دمج افتراضيات الحقول الجديدة (حالات v1 بلا أعضاء).
            if (!Array.isArray(this.state.members) || !this.state.members.length) {
              this.state.members = JSON.parse(JSON.stringify(SEED.members));
            }
            if (!this.state.currentMember || !this.memberById(this.state.currentMember)) {
              this.state.currentMember = "father";
            }
            // مصفوفة الصلاحيات (0035): حالة قديمة بلا مصفوفة تاخد الافتراضي.
            if (!this.state.permissions || typeof this.state.permissions !== "object") {
              this.state.permissions = defaultPermissions();
            }
            // سجل التغييرات (0036): مين عدّل إيه وامتى — آخر 50 تغيير.
            if (!Array.isArray(this.state.changeLog)) this.state.changeLog = [];
            if (!this.state.budgets || typeof this.state.budgets !== "object") {
              this.state.budgets = JSON.parse(JSON.stringify(SEED.budgets));
            }
            if (!this.state.sharedBudget || typeof this.state.sharedBudget !== "object") {
              this.state.sharedBudget = JSON.parse(JSON.stringify(SEED.sharedBudget));
            }
            if (!this.state.sharedBudget.allocations || typeof this.state.sharedBudget.allocations !== "object") {
              this.state.sharedBudget.allocations = {};
            }
            if (!Array.isArray(this.state.goals)) {
              this.state.goals = JSON.parse(JSON.stringify(SEED.goals));
            }
            if (!Array.isArray(this.state.expenses)) this.state.expenses = [];
            // سجل آخر الحذف: إجراء «رجّع» بياخد منه المصروف المحذوف كامل
            // (البصمة في syncDeleted بتحمل الـid بس، مش المبلغ والتصنيف).
            if (!Array.isArray(this.state.deletedExpenses)) this.state.deletedExpenses = [];
            // بصمات الحذف: من غيرها الصف المحذوف بيرجع في أول سحب من السيرفر
            if (!Array.isArray(this.state.syncDeleted)) this.state.syncDeleted = [];
            if (!Array.isArray(this.state.smsLog)) this.state.smsLog = [];
            if (!Array.isArray(this.state.receivables)) this.state.receivables = [];
            for (const r of this.state.receivables) {
              if (typeof r.received !== "number") r.received = 0;
              if (!Array.isArray(r.receipts)) r.receipts = [];
              if (!r.status) r.status = r.received >= (r.amount || 0) ? "received" : "open";
            }
            if (!Array.isArray(this.state.seasonal)) this.state.seasonal = [];
            for (const p of this.state.seasonal) {
              if (typeof p.saved !== "number") p.saved = 0;
              if (p.monthlyOverride !== undefined && p.monthlyOverride !== null && typeof p.monthlyOverride !== "number") p.monthlyOverride = null;
              if (!p.status) p.status = "active";
              if (!p.createdMonth) p.createdMonth = isoDay(new Date()).slice(0, 7);
              if (typeof p.monthlyAtStart !== "number") p.monthlyAtStart = this.seasonalMonthlyAtStart(p);
            }
            if (!Array.isArray(this.state.deliveryLog)) this.state.deliveryLog = [];
            if (!Array.isArray(this.state.requests)) this.state.requests = [];
            for (const r of this.state.requests) {
              if (!r.status) r.status = "pending";
              if (typeof r.rejectReason !== "string") r.rejectReason = "";
              if (!r.createdAt) r.createdAt = isoDay(new Date());
              if (!("decidedAt" in r)) r.decidedAt = null;
            }
            if (!Array.isArray(this.state.freed)) this.state.freed = [];
            for (const f of this.state.freed) {
              if (f.status !== "unallocated" && f.status !== "weekly" && f.status !== "goal" && f.status !== "debt") f.status = "unallocated";
              if (!("goalId" in f)) f.goalId = null;
              if (!("goalName" in f)) f.goalName = null;
              if (!("debtId" in f)) f.debtId = null;
              if (!("debtName" in f)) f.debtName = null;
              if (!("once" in f)) f.once = false;
              if (!("note" in f)) f.note = null;
            }
            // دمج افتراضيات خطة سداد الديون (P2-24).
            if (!this.state.debtPlan || typeof this.state.debtPlan !== "object") this.state.debtPlan = JSON.parse(JSON.stringify(SEED.debtPlan));
            if (this.state.debtPlan.method !== "snowball" && this.state.debtPlan.method !== "avalanche") this.state.debtPlan.method = "snowball";
            if (!Array.isArray(this.state.debtPlan.excludedIds)) this.state.debtPlan.excludedIds = [];
            if (!Array.isArray(this.state.debtPlan.includedIds)) this.state.debtPlan.includedIds = [];
            if (!this.state.debtPlan.monthlyPayments || typeof this.state.debtPlan.monthlyPayments !== "object") this.state.debtPlan.monthlyPayments = {};
            if (!this.state.debtPlan.oneTimeExtras || typeof this.state.debtPlan.oneTimeExtras !== "object") this.state.debtPlan.oneTimeExtras = {};
            if (!Array.isArray(this.state.wallets) || this.state.wallets.length === 0) this.state.wallets = JSON.parse(JSON.stringify(SEED.wallets));
            for (const w of this.state.wallets) {
              if (typeof w.balance !== "number" || isNaN(w.balance)) w.balance = 0;
              if (!w.name) w.name = "محفظة";
            }
            if (!Array.isArray(this.state.transfers)) this.state.transfers = [];
            if (!this.state.lastWalletId || !this.state.wallets.some((w) => w.id === this.state.lastWalletId)) this.state.lastWalletId = "wallet-cash";
            // دمج افتراضيات حاسبة الزكاة (P2-26).
            if (!this.state.zakat || typeof this.state.zakat !== "object") this.state.zakat = JSON.parse(JSON.stringify(SEED.zakat));
            if (typeof this.state.zakat.savedMoney !== "number" || isNaN(this.state.zakat.savedMoney)) this.state.zakat.savedMoney = 0;
            if (this.state.zakat.nisab != null && (typeof this.state.zakat.nisab !== "number" || isNaN(this.state.zakat.nisab))) this.state.zakat.nisab = null;
            if (!this.state.zakat.haulDate) this.state.zakat.haulDate = null;
            if (!this.state.zakat.firstNisabDate) this.state.zakat.firstNisabDate = null;
            if (!Array.isArray(this.state.zakat.payments)) this.state.zakat.payments = [];
            if (!Array.isArray(this.state.zakat.excludedGoldIds)) this.state.zakat.excludedGoldIds = [];
            // دمج افتراضيات التجديد التلقائي (P2-14) لكل التزام.
            for (const o of this.state.obligations) {
              if (!Array.isArray(o.renewals)) o.renewals = [];
              if (typeof o.rolledOver !== "number") o.rolledOver = 0;
              // تفضيل التوصيل الافتراضي (P2-19، قرار 3): داخل التطبيق + واتساب.
              if (o.delivery !== "both" && o.delivery !== "in_app") o.delivery = "both";
              // دمج افتراضيات دور الجمعية (P2-17).
              if (o.kind === "gamaya") {
                if (!Array.isArray(o.members)) o.members = [];
                if (!Array.isArray(o.payouts)) o.payouts = [];
                if (!Array.isArray(o.turnLog)) o.turnLog = [];
              }
              if (RENEWABLE_KINDS.includes(o.kind)) {
                if (o.autoRenew === undefined) o.autoRenew = true;
                if (o.cycleMonth === undefined) {
                  const d = parseDue(o.due);
                  if (d) o.cycleMonth = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
                }
              }
            }
            if (!this.state.security || typeof this.state.security !== "object") {
              this.state.security = JSON.parse(JSON.stringify(SEED.security));
            } else {
              if (this.state.security.pinHash === undefined) this.state.security.pinHash = null;
              if (typeof this.state.security.pinFailures !== "number") this.state.security.pinFailures = 0;
              if (typeof this.state.security.pinLockedUntil !== "number") this.state.security.pinLockedUntil = 0;
              if (this.state.security.lastBackupAt === undefined) this.state.security.lastBackupAt = null;
            }
            if (!this.state.settings || typeof this.state.settings !== "object") {
              this.state.settings = JSON.parse(JSON.stringify(SEED.settings));
            } else {
              const d = SEED.settings;
              if (!["جنيه", "ر.س", "د.إ", "$"].includes(this.state.settings.currency)) this.state.settings.currency = d.currency;
              if (this.state.settings.language !== "ar") this.state.settings.language = "ar";
              if (typeof this.state.settings.budgetWarnPct !== "number" || this.state.settings.budgetWarnPct < 1 || this.state.settings.budgetWarnPct > 100) this.state.settings.budgetWarnPct = d.budgetWarnPct;
              if (!Array.isArray(this.state.settings.reminderDays) || !this.state.settings.reminderDays.length) this.state.settings.reminderDays = d.reminderDays.slice();
              if (typeof this.state.settings.payday !== "number" || this.state.settings.payday < 1 || this.state.settings.payday > 31) this.state.settings.payday = d.payday;
              if (typeof this.state.settings.onboarded !== "boolean") this.state.settings.onboarded = false;
              if (typeof this.state.settings.whatsappNumber !== "string") this.state.settings.whatsappNumber = "";
              if (typeof this.state.settings.whatsappGroup !== "string") this.state.settings.whatsappGroup = "";
            }
            if (!this.state.gold || typeof this.state.gold !== "object") {
              this.state.gold = JSON.parse(JSON.stringify(SEED.gold));
            } else {
              if (!this.state.gold.prices || typeof this.state.gold.prices !== "object") this.state.gold.prices = JSON.parse(JSON.stringify(SEED.gold.prices));
              if (!Array.isArray(this.state.gold.items)) this.state.gold.items = JSON.parse(JSON.stringify(SEED.gold.items));
              if (!Array.isArray(this.state.gold.transactions)) this.state.gold.transactions = JSON.parse(JSON.stringify(SEED.gold.transactions));
            }
            return s;
          }
        }
      }
    } catch (e) { /* تجاهل — نبدأ من SEED */ }
    this.state = JSON.parse(JSON.stringify(SEED));
    return this.state;
  },

  save() {
    try {
      if (typeof localStorage !== "undefined") {
        // في وضع التجريبي تُكتب نسخة التجريبي فقط — المحفوظ لا يُمس أبداً.
        localStorage.setItem(this.demo ? DEMO_KEY : STORE_KEY, JSON.stringify(this.state));
      }
    } catch (e) { /* التخزين غير متاح — تبقى الحالة في الذاكرة */ }
  },

  reset() {
    if (this.demo) {
      // في وضع التجريبي: إعادة نسخة التجريبي للبذرة فقط — بيانات المستخدم لا تُمس.
      this.state = JSON.parse(JSON.stringify(SEED));
      this.state.settings.onboarded = true;
      this.save();
      return this.state;
    }
    try {
      if (typeof localStorage !== "undefined") localStorage.removeItem(STORE_KEY);
    } catch (e) {}
    this.state = JSON.parse(JSON.stringify(SEED));
    this.save();
    this.load(); // تشغيل دمج الافتراضيات (P2-19: توصيل «both» لكل التزام).
    return this.state;
  },

  // ---------- قراءات مشتقة ----------
  remaining(today) {
    const t = today || new Date();
    // الحجز الموسمي يُضاف للمحجوز الشهري (P2-15، قرار 2).
    // التخصيص الشهري من الفلوس المحررة لهدف يُخصم من المتبقي
    // مثل الحجز (P2-21، قرار 2) — والتخصيص الشهري لدين (P2-24،
    // قرار 4) يُخصم مثله (مال ملتزم به للدين شهرياً).
    return this.state.salary - this.state.reserved - this.seasonalMonthlyTotal(t) + this.gamayaIncomeThisMonth(t) - this.freedGoalAllocationsTotal() - this.freedDebtAllocationsTotal();
  },

  // ---------- دور قبض الجمعية (P2-17) ----------
  // مبلغ القبض محسوب (مساهمة الدور × عدد الأعضاء) — قرار 1.
  gamayaPayoutAmount(o) {
    return (o.round || 0) * ((o.members || []).length);
  },

  // ترتيب الأدوار مرتب حسب رقم الدور.
  gamayaMembersSorted(o) {
    return (o.members || []).slice().sort((a, b) => (a.turn || 0) - (b.turn || 0));
  },

  // الأعضاء اللي قبضوا (في أي دورة) — الدورة تكتمل لما الكل يقبض.
  gamayaPaidNames(o) {
    return new Set((o.payouts || []).map((p) => p.member));
  },

  // دور القبض الجاي: أول عضو بترتيب الدور لسه ما قبضش؛ ولو الكل قبض
  // تبدأ دورة جديدة من أول عضو.
  gamayaNextPayout(o) {
    const sorted = this.gamayaMembersSorted(o);
    if (!sorted.length) return null;
    const paid = this.gamayaPaidNames(o);
    return sorted.find((m) => !paid.has(m.name)) || sorted[0];
  },

  // دخل قبض الجمعية في شهر معين (مجموع المستلم فعلاً في ذلك الشهر).
  gamayaPayoutsInMonth(year, month) {
    const out = [];
    for (const o of this.state.obligations) {
      if (o.kind !== "gamaya") continue;
      for (const p of (o.payouts || [])) {
        const d = new Date((p.date || "") + "T00:00:00");
        if (!isNaN(d) && d.getFullYear() === year && d.getMonth() === month) out.push({ ob: o, payout: p });
      }
    }
    return out;
  },

  gamayaIncomeInMonth(year, month) {
    return this.gamayaPayoutsInMonth(year, month).reduce((a, x) => a + (x.payout.received || 0), 0);
  },

  gamayaIncomeThisMonth(today) {
    const t = today || new Date();
    return this.gamayaIncomeInMonth(t.getFullYear(), t.getMonth());
  },

  // تسجيل قبض: المبلغ المتوقع (محسوب، قابل للتعديل عند التسجيل) والمبلغ
  // المستلم فعلاً؛ والفرق يظهر «ناقص X» (قرار 2).
  recordGamayaPayout(id, data) {
    const o = this.byId(id);
    if (!o || o.kind !== "gamaya") return null;
    const members = this.gamayaMembersSorted(o);
    if (!members.length) return null;
    const member = (data.member || "").trim();
    if (!members.some((m) => m.name === member)) return null;
    const expected = Math.max(0, Math.floor(data.expected !== undefined ? data.expected : this.gamayaPayoutAmount(o)));
    if (expected <= 0) return null;
    const received = Math.max(0, Math.floor(data.received || 0));
    const date = data.date || isoDay(new Date());
    const p = {
      member, expected, received,
      shortfall: Math.max(0, expected - received),
      date, cycle: date.slice(0, 7),
      receivableId: null
    };
    o.payouts.push(p);
    // قبض الأب يرفع علم «قبضت» القديم (قرار 6 — نفس السجل).
    const father = this.state.members.find((m) => m.role === "father");
    if (father && member === father.name) o.received = true;
    this.save();
    return p;
  },

  // تسجيل فرق القبض الناقص كمستحق على العضو (P2-16) — مرة واحدة فقط.
  gamayaShortfallReceivable(id, payoutIndex) {
    const o = this.byId(id);
    if (!o || o.kind !== "gamaya") return null;
    const p = (o.payouts || [])[payoutIndex];
    if (!p || p.shortfall <= 0 || p.receivableId) return null;
    const d = new Date(p.date + "T00:00:00");
    const r = this.addReceivable({
      debtor: p.member,
      amount: p.shortfall,
      due: isNaN(d) ? o.turn : fmtDay(d)
    });
    if (!r) return null;
    p.receivableId = r.id;
    this.save();
    return r;
  },

  // تبديل دورين (الأب فقط في الواجهة) — بخطوتين في الواجهة، ويُسجَّل (قرار 3).
  swapGamayaTurns(id, nameA, nameB) {
    const o = this.byId(id);
    if (!o || o.kind !== "gamaya") return false;
    const a = (o.members || []).find((m) => m.name === nameA);
    const b = (o.members || []).find((m) => m.name === nameB);
    if (!a || !b || a === b) return false;
    const tmp = a.turn;
    a.turn = b.turn;
    b.turn = tmp;
    o.turnLog.push({ date: isoDay(new Date()), a: nameA, b: nameB, action: "swap" });
    this.save();
    return true;
  },

  // تذكيرات دور القبض: نفس أيام التذكير من الإعدادات (قرار 3 — التذكير
  // يتبع الترتيب الحالي).
  gamayaReminders(today) {
    const t = today || new Date();
    const days = (this.settings().reminderDays || [7, 3, 1]).slice().sort((a, b) => b - a);
    const out = [];
    for (const o of this.state.obligations) {
      if (o.kind !== "gamaya" || !(o.members || []).length) continue;
      const due = parseDue(o.turn);
      if (!due) continue;
      const next = this.gamayaNextPayout(o);
      if (!next) continue;
      const ds = days.map((n) => {
        const d = new Date(due);
        d.setDate(due.getDate() - n);
        return { n, date: d };
      });
      const overdue = due < new Date(t.getFullYear(), t.getMonth(), t.getDate());
      out.push({
        ob: o, member: next.name, due,
        days: ds,
        r7: (ds.find((x) => x.n === 7) || {}).date || null,
        r3: (ds.find((x) => x.n === 3) || {}).date || null,
        r1: (ds.find((x) => x.n === 1) || {}).date || null,
        overdue, overdueDays: overdue ? daysBetween(due, t) : 0
      });
    }
    return out;
  },

  weekExpenses(today) {
    const { start, end } = weekBounds(today || new Date());
    return this.state.expenses.filter((e) => {
      const d = new Date(e.date + "T00:00:00");
      return d >= start && d <= end;
    });
  },

  weeklyAvailable(today) {
    const spent = this.weekExpenses(today).reduce((a, e) => a + e.amount, 0);
    // المستحقات المفتوحة: الفلوس خرجت من البيت — تخصم من المتاح
    // الأسبوعي حتى الاستلام (P2-16، قرار 1).
    // قبض الجمعية المستلم هذا الشهر يزيد المتاح الأسبوعي (P2-17، قرار 5
    // — «(→ المتاح الأسبوعي)» بقرار منسق 09:44: يزيد بمبلغ القبض المستلم).
    // الحجز الموسمي يخصم من المتاح الأسبوعي بحصته الأسبوعية (الحجز الشهري ÷ 4
    // — قاعدة v1: الحجز شهري والمتاح أسبوعي، فيُوزَّع على 4 أسابيع) (P2-15، قرار 2).
    // الفلوس المحررة المخصصة للمتاح الأسبوعي تُضاف بحصتها الأسبوعية
    // (المبلغ الشهري ÷ 4 — نفس قاعدة P2-15) (P2-21، قرار 2).
    return this.state.weeklyBase - spent - this.outstandingReceivables() + this.gamayaIncomeThisMonth(today || new Date()) - Math.floor(this.seasonalMonthlyTotal(today || new Date()) / 4) + Math.floor(this.freedWeeklyTotal() / 4);
  },

  obligations() {
    return this.state.obligations;
  },

  byId(id) {
    return this.state.obligations.find((o) => o.id === id) || null;
  },

  plans() {
    return this.state.obligations.filter((o) => o.kind === "installment" || o.kind === "school");
  },

  planRemaining(o) {
    return (o.total - o.paid) * o.monthly;
  },

  planProgress(o) {
    return o.total > 0 ? Math.round((o.paid / o.total) * 100) : 0;
  },

  installmentsTotals() {
    const ps = this.plans();
    return {
      monthly: ps.reduce((a, o) => a + o.monthly, 0),
      remaining: ps.reduce((a, o) => a + this.planRemaining(o), 0)
    };
  },

  bills() {
    return this.state.obligations.filter((o) => o.kind === "bill");
  },

  billsTotals() {
    const bs = this.bills();
    const total = bs.reduce((a, o) => a + o.amount, 0);
    const paid = bs.filter((o) => o.status === "paid").reduce((a, o) => a + o.amount, 0);
    return { total, paid, remaining: total - paid };
  },

  // ---------- الفواتير المتكررة: فاتورة بتتكرر وبتتسجل لوحدها في تاريخها ----------
  recurringBills() {
    return this.bills().filter((b) => b.cycle === "monthly" || b.cycle === "quarterly" || b.cycle === "yearly");
  },

  recurringStepMonths(bill) {
    return bill.cycle === "yearly" ? 12 : bill.cycle === "quarterly" ? 3 : 1;
  },

  // الحدوث رقم k (k=0 أول استحقاق): نفس يوم الشهر، ومقصوص على آخر يوم لو الشهر أقصر.
  recurringOccurrence(bill, k) {
    const start = String(bill.startDate || "").slice(0, 10);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start);
    const base = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
    const day = Math.min(31, Math.max(1, Number(bill.day) || base.getDate()));
    const step = this.recurringStepMonths(bill);
    const first = new Date(base.getFullYear(), base.getMonth(), 1);
    const target = new Date(first.getFullYear(), first.getMonth() + k * step, 1);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    return new Date(target.getFullYear(), target.getMonth(), Math.min(day, lastDay));
  },

  // أول استحقاق في/بعد تاريخ معين.
  recurringDueOnOrAfter(bill, from) {
    const f = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    for (let k = 0; k < 600; k++) {
      const d = this.recurringOccurrence(bill, k);
      if (d >= f && !this._billSkipped(bill, d)) return d;
    }
    return null;
  },

  recurringNextDue(bill, today) {
    return this.recurringDueOnOrAfter(bill, today || new Date());
  },

  recurringDaysLeft(bill, today) {
    const t = today || new Date();
    const d = this.recurringNextDue(bill, t);
    if (!d) return null;
    const a = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    return Math.round((d - a) / 86400000);
  },

  // الفواتير اللي هتستحق خلال عدد أيام — مرتبة بالأقرب (للتنبيه قبل الاستحقاق).
  recurringUpcoming(days, today) {
    const n = days == null ? 3 : days;
    return this.recurringBills()
      .filter((b) => b.active !== false)
      .map((b) => ({ bill: b, due: this.recurringNextDue(b, today), daysLeft: this.recurringDaysLeft(b, today) }))
      .filter((x) => x.due && x.daysLeft != null && x.daysLeft <= n)
      .sort((a, b2) => a.daysLeft - b2.daysLeft);
  },

  // الفواتير المتكررة المستحقة في شهر معين (year, month 0-based) — مرتبة باليوم.
  recurringInMonth(year, month) {
    const out = [];
    this.recurringBills().forEach((b) => {
      if (b.active === false) return;
      for (let k = 0; k < 240; k++) {
        const d = this.recurringOccurrence(b, k);
        if (d.getFullYear() > year || (d.getFullYear() === year && d.getMonth() > month)) break;
        if (d.getFullYear() === year && d.getMonth() === month) out.push({ bill: b, due: d, amount: Number(b.amount) || 0 });
      }
    });
    return out.sort((a, b2) => a.due - b2.due);
  },

  recurringMonthTotal(year, month) {
    return this.recurringInMonth(year, month).reduce((a, x) => a + x.amount, 0);
  },

  // بيسجل الفواتير اللي فاتت لوحده — مرة واحدة لكل فترة (lastPosted بيمنع التكرار).
  postDueRecurring(today) {
    const t = today || new Date();
    const endOfToday = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    let posted = 0;
    this.recurringBills().forEach((b) => {
      if (b.active === false || b.autoPost === false) return;
      let guard = 0;
      while (guard++ < 60) {
        const last = String(b.lastPosted || "").slice(0, 10);
        let from = new Date(0);
        if (/^\d{4}-\d{2}-\d{2}$/.test(last)) {
          from = new Date(Number(last.slice(0, 4)), Number(last.slice(5, 7)) - 1, Number(last.slice(8, 10)) + 1);
        }
        const due = this.recurringDueOnOrAfter(b, from);
        if (!due || due > endOfToday) break;
        this.addExpense(Number(b.amount) || 0, b.category || "فواتير", isoDay(due), { walletId: b.walletId, owner: b.owner });
        this._logBillPayment(b, isoDay(due), Number(b.amount) || 0);
        b.lastPosted = isoDay(due);
        posted++;
      }
    });
    if (posted) this.save();
    return posted;
  },

  // ---------- تذكيرات الفاتورة المتكررة (0034): ملاحظة + سجل دفع + تخطي شهر ----------
  _billMonthKey(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); },
  _billSkipped(bill, d) {
    if (!Array.isArray(bill.skipMonths) || !bill.skipMonths.length) return false;
    return bill.skipMonths.indexOf(this._billMonthKey(d)) !== -1;
  },
  _logBillPayment(b, date, amount) {
    if (!Array.isArray(b.payments)) b.payments = [];
    b.payments.push({ date: String(date).slice(0, 10), amount: Number(amount) || 0 });
    if (b.payments.length > 24) b.payments = b.payments.slice(-24);
  },
  billPayments(id) {
    const b = this.bills().find((x) => x.id === id);
    if (!b || !Array.isArray(b.payments)) return [];
    return b.payments.slice().sort((a, b2) => (a.date < b2.date ? 1 : a.date > b2.date ? -1 : 0));
  },
  skipBillNext(id, today) {
    if (!this.canEdit("bills")) return null; // صلاحيات (0035)
    const b = this.bills().find((x) => x.id === id);
    if (!b) return null;
    const due = this.recurringNextDue(b, today || new Date());
    if (!due) return null;
    const key = this._billMonthKey(due);
    if (!Array.isArray(b.skipMonths)) b.skipMonths = [];
    if (b.skipMonths.indexOf(key) === -1) b.skipMonths.push(key);
    this.save();
    return key;
  },
  setBillNote(id, note) {
    return this.updateObligation(id, { note: String(note || "").trim() });
  },

  // تسجيل الاستحقاق القادم يدوياً بضغطة (من غير انتظار التاريخ).
  postRecurringNow(id, today) {
    if (!this.canEdit("bills")) return null; // صلاحيات (0035)
    const b = this.bills().find((x) => x.id === id);
    if (!b) return null;
    const due = this.recurringNextDue(b, today || new Date());
    if (!due) return null;
    const e = this.addExpense(Number(b.amount) || 0, b.category || "فواتير", isoDay(due), { walletId: b.walletId, owner: b.owner });
    this._logBillPayment(b, isoDay(due), Number(b.amount) || 0);
    b.lastPosted = isoDay(due);
    this.save();
    return e;
  },

  dashboardUpcoming() {
    return this.state.dashboardUpcoming
      .map((id) => this.byId(id))
      .filter(Boolean);
  },

  // مبلغ الالتزام الشهري (حسب النوع)
  // مبلغ الالتزام المستحق (الأساسي + المرحَّل من الشهر الماضي إن وُجد).
  obligationAmount(o) {
    if (o.kind === "installment" || o.kind === "school") return o.monthly;
    if (o.kind === "gamaya") return o.round;
    return (o.amount || 0) + (o.rolledOver || 0);
  },

  // المبلغ المرحَّل من الشهر الماضي فقط (سطر منفصل في الواجهة).
  rolledOverAmount(o) { return o.rolledOver || 0; },

  isOverdue(o, today) {
    if (o.status === "paid" || o.status === "skipped") return false;
    const due = parseDue(o.due);
    if (!due) return false;
    return daysBetween(today || new Date(), due) < 0;
  },

  overdueDays(o, today) {
    const due = parseDue(o.due);
    if (!due) return 0;
    return Math.max(0, daysBetween(due, today || new Date()));
  },

  // ---------- تنبيهات الاستحقاق (0028) ----------
  // كل الالتزامات اللي فات ميعادها ولسه ما اتدفعتش — الأقدم تأخيراً الأول.
  overdueItems(today) {
    const t = today || new Date();
    return this.obligations()
      .filter((o) => this.isOverdue(o, t))
      .sort((a, b) => this.overdueDays(b, t) - this.overdueDays(a, t));
  },

  // المستحق خلال عدد أيام (من غير المتأخر ومن غير المدفوع) — الأقرب الأول.
  dueSoonItems(days, today) {
    const n = days == null ? 7 : days;
    const t = today || new Date();
    return this.obligations()
      .filter((o) => o.status !== "paid" && o.status !== "skipped")
      .map((o) => ({ item: o, due: parseDue(o.due) }))
      .filter((x) => x.due)
      .map((x) => ({ item: x.item, due: x.due, daysLeft: daysBetween(t, x.due) }))
      .filter((x) => x.daysLeft >= 0 && x.daysLeft <= n)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  },

  // الفواتير المتكررة المستحقة خلال نفس المدة.
  recurringDueSoon(days, today) {
    return this.recurringUpcoming(days == null ? 7 : days, today);
  },

  // رقم الشارة: المتأخر + المستحق خلال ٣ أيام.
  alertsBadgeCount(today) {
    const t = today || new Date();
    return this.overdueItems(t).length + this.dueSoonItems(3, t).length + this.recurringDueSoon(3, t).length;
  },

  // ---------- التذكيرات ----------
  // لكل التزام غير مدفوع وله تاريخ: مواعيد التذكير من الإعدادات
  // (افتراضي 7/3/1) + يوم الاستحقاق. days = [{n, date}] مرتبة تنازلياً؛
  // وr7/r3/r1 أسماء مختصرة للتوافق (null إن لم تكن الأيام مضبوطة).
  reminders(today) {
    const t = today || new Date();
    const days = (this.settings().reminderDays || [7, 3, 1]).slice().sort((a, b) => b - a);
    const out = [];
    for (const o of this.state.obligations) {
      if (o.status === "paid" || o.status === "skipped") continue;
      const due = parseDue(o.due);
      if (!due) continue;
      const at = (n) => {
        const d = new Date(due);
        d.setDate(due.getDate() - n);
        return d;
      };
      const entry = {
        ob: o,
        due,
        days: days.map((n) => ({ n, date: at(n) })),
        overdue: this.isOverdue(o, t),
        overdueDays: this.overdueDays(o, t)
      };
      entry.r7 = days.includes(7) ? at(7) : null;
      entry.r3 = days.includes(3) ? at(3) : null;
      entry.r1 = days.includes(1) ? at(1) : null;
      out.push(entry);
    }
    out.sort((a, b) => a.due - b.due);
    return out;
  },

  // «اللي عليه الدور هذا الأسبوع»: مستحق خلال 7 أيام من اليوم أو متأخر، غير مدفوع (minor 2 — حكم المراجعة).
  weekList(today) {
    const t = today || new Date();
    const end = new Date(t);
    end.setDate(t.getDate() + 6);
    return this.reminders(t).filter((r) => r.due <= end);
  },

  // ---------- التقرير الشهري ----------
  // التزامات الشهر = كل الالتزامات المسجلة (بمبالغها الشهرية)،
  // مرتبة حسب المبلغ — أكبر 3 بنود — مقارنة بالشهر الماضي.
  report(today) {
    const items = this.state.obligations
      .map((o) => ({ ob: o, amount: this.obligationAmount(o) }))
      .sort((a, b) => b.amount - a.amount);
    const total = items.reduce((a, i) => a + i.amount, 0);
    const t = today || new Date();
    const monthExpenses = this.state.expenses.filter((e) => {
      const d = new Date(e.date + "T00:00:00");
      return d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear();
    });
    const expensesTotal = monthExpenses.reduce((a, e) => a + e.amount, 0);
    const last = this.state.lastMonth.total;
    return {
      month: this.state.month,
      total,
      top3: items.slice(0, 3),
      lastMonth: this.state.lastMonth,
      diff: total - last,
      expensesTotal,
      expensesCount: monthExpenses.length,
      // المستحقات سطر منفصل — ليست مصروفاً (P2-16، قرار 1).
      receivablesOpen: this.outstandingReceivables(),
      receivablesCount: this.state.receivables.filter((r) => r.status === "open").length,
      // قبض الجمعية دخل منفصل — المساهمة تستمر في شهر القبض (P2-17، قرار 5).
      gamayaIncome: this.gamayaIncomeThisMonth(t),
      gamayaIncomeCount: this.gamayaPayoutsInMonth(t.getFullYear(), t.getMonth()).length
    };
  },

  // ---------- المستحقات (P2-16) ----------
  // الفلوس خرجت من البيت — المبلغ المفتوح يخصم من المتاح الأسبوعي
  // حتى الاستلام (قرار 1)؛ ولا يُحسب كمصروف في التقرير (سطر منفصل).
  receivables() { return this.state.receivables; },

  receivableById(id) {
    return this.state.receivables.find((r) => r.id === id) || null;
  },

  outstandingReceivables() {
    return this.state.receivables
      .filter((r) => r.status === "open")
      .reduce((a, r) => a + Math.max(0, (r.amount || 0) - (r.received || 0)), 0);
  },

  addReceivable(data) {
    const amount = Math.max(0, Math.floor(data.amount || 0));
    if (!data.debtor || !data.debtor.trim() || amount <= 0 || !data.due || !data.due.trim()) return null;
    const r = {
      id: "rec-" + Date.now() + "-" + Math.floor(Math.random() * 100000),
      debtor: data.debtor.trim(),
      amount,
      received: 0,
      receipts: [],
      due: data.due.trim(),
      date: data.date || isoDay(new Date()),
      status: "open"
    };
    this.state.receivables.push(r);
    this.save();
    return r;
  },

  // تسجيل استلام (جزئي أو كامل) — المبلغ + التاريخ؛ ويُغلق المستحق
  // فقط عند استلام كامل المبلغ (قرار 2).
  recordReceipt(id, amount, date) {
    const r = this.receivableById(id);
    if (!r || r.status !== "open") return null;
    const a = Math.max(0, Math.floor(amount || 0));
    if (a <= 0) return null;
    const remaining = Math.max(0, (r.amount || 0) - (r.received || 0));
    const taken = Math.min(a, remaining);
    r.received = (r.received || 0) + taken;
    r.receipts.push({ amount: taken, date: date || isoDay(new Date()) });
    if (r.received >= (r.amount || 0)) r.status = "received";
    this.save();
    return r;
  },

  // الشطب/التنازل (قرار 4): بخطوتين في الواجهة؛ والمبلغ يظهر
  // كمفقود — لا يضاف للمتاح؛ والسجل يبقى كمشطوب لا محذوف.
  writeOffReceivable(id) {
    const r = this.receivableById(id);
    if (!r || r.status !== "open") return false;
    r.status = "written-off";
    this.save();
    return true;
  },

  deleteReceivable(id) {
    const r = this.receivableById(id);
    if (!r) return false;
    this.state.receivables = this.state.receivables.filter((x) => x.id !== id);
    this.save();
    return true;
  },

  // تعديل مستحق — أخطاء واضحة بدل null (زي addSeasonalPlan).
  updateReceivable(id, patch) {
    const r = this.receivableById(id);
    if (!r) throw new Error("المستحق مش موجود");
    if (patch.debtor !== undefined) {
      const d = String(patch.debtor).trim();
      if (!d) throw new Error("اسم المدين مطلوب");
      r.debtor = d;
    }
    if (patch.amount !== undefined) {
      const a = Math.max(0, Math.floor(Number(patch.amount) || 0));
      if (a <= 0) throw new Error("المبلغ لازم يكون أكبر من صفر");
      if (a < (r.received || 0)) throw new Error("المبلغ أقل من اللي اتسجل استلامه");
      r.amount = a;
    }
    if (patch.due !== undefined) {
      const d = String(patch.due).trim();
      if (!d || !parseDue(d)) throw new Error("ميعاد الاستحقاق مش تاريخ صحيح — الصيغة yyyy-mm-dd");
      r.due = d;
    }
    this.save();
    return r;
  },

  isReceivableOverdue(rec, today) {
    if (!rec || rec.status !== "open") return false;
    const due = parseDue(rec.due);
    if (!due) return false;
    return daysBetween(today || new Date(), due) < 0;
  },

  receivableOverdueDays(rec, today) {
    const due = parseDue(rec.due);
    if (!due) return 0;
    return Math.max(0, daysBetween(due, today || new Date()));
  },

  // تذكيرات المستحقات المفتوحة (قرار 3): نفس أيام التذكير من
  // الإعدادات (افتراضي 7/3/1) + يوم الاستحقاق + المتأخر.
  receivableReminders(today) {
    const t = today || new Date();
    const days = (this.settings().reminderDays || [7, 3, 1]).slice().sort((a, b) => b - a);
    const out = [];
    for (const rec of this.state.receivables) {
      if (rec.status !== "open") continue;
      const due = parseDue(rec.due);
      if (!due) continue;
      const ds = days.map((n) => ({ n, date: new Date(due.getFullYear(), due.getMonth(), due.getDate() - n) }));
      out.push({
        rec, due,
        days: ds,
        r7: (ds.find((d) => d.n === 7) || {}).date || null,
        r3: (ds.find((d) => d.n === 3) || {}).date || null,
        r1: (ds.find((d) => d.n === 1) || {}).date || null,
        overdue: this.isReceivableOverdue(rec, t),
        overdueDays: this.receivableOverdueDays(rec, t)
      });
    }
    return out;
  },

  // ---------- المصاريف الموسمية/السنوية (P2-15) ----------
  seasonalPlans() { return this.state.seasonal; },

  seasonalById(id) {
    return this.state.seasonal.find((p) => p.id === id) || null;
  },

  // أشهر من شهر YYYY-MM حتى أول وقوع لتاريخ الاستحقاق (شاملاً شهر الاستحقاق).
  seasonalMonthsFrom(fromYYYYMM, dueStr) {
    const d = parseDue(dueStr);
    if (!d) return 1;
    const [y, m] = fromYYYYMM.split("-").map(Number);
    if (!y || !m) return 1;
    let dueY = y;
    if (d.getMonth() + 1 < m) dueY = y + 1;
    return Math.max(1, (dueY - y) * 12 + (d.getMonth() + 1 - m) + 1);
  },

  // تاريخ الاستحقاق القادم (هذه السنة إن لم يمر، وإلا السنة الجاية — قرار 5:
  // التاريخ الميلادي لذلك العام، وتتكرر الخطة سنوياً على نفس التاريخ الميلادي).
  seasonalDueDate(plan, today) {
    const d = parseDue(plan.due);
    if (!d) return null;
    const t = today || new Date();
    const cur = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    let due = new Date(t.getFullYear(), d.getMonth(), d.getDate());
    if (due < cur) due = new Date(t.getFullYear() + 1, d.getMonth(), d.getDate());
    return due;
  },

  seasonalMonthsRemaining(plan, today) {
    const t = today || new Date();
    return this.seasonalMonthsFrom(t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0"), plan.due);
  },

  seasonalMonthlyAtStart(plan) {
    const from = plan.createdMonth || isoDay(new Date()).slice(0, 7);
    const months = this.seasonalMonthsFrom(from, plan.due);
    return Math.max(0, Math.round((plan.target || 0) / months));
  },

  // الحجز الشهري: محسوب (الهدف − المدخر) ÷ الشهور المتبقية، ويُعاد حسابه
  // تلقائياً عند تغير الهدف/التاريخ أو عند شهر فائت (قرار 1 + قرار 6)؛
  // أو تجاوز يدخله المستخدم (قرار 1).
  seasonalMonthly(plan, today) {
    if (!plan || plan.status !== "active") return 0;
    if (typeof plan.monthlyOverride === "number" && plan.monthlyOverride > 0) return Math.floor(plan.monthlyOverride);
    const months = this.seasonalMonthsRemaining(plan, today);
    return Math.max(0, Math.round(((plan.target || 0) - (plan.saved || 0)) / months));
  },

  seasonalMonthlyTotal(today) {
    return this.state.seasonal.reduce((a, p) => a + this.seasonalMonthly(p, today), 0);
  },

  // المتأخر: ما كان يجب ادخاره حتى الآن − ما ادُّخر فعلاً (قرار 6).
  seasonalShortfall(plan, today) {
    if (!plan || plan.status !== "active") return 0;
    const t = today || new Date();
    const [y, m] = (plan.createdMonth || "").split("-").map(Number);
    if (!y || !m) return 0;
    const elapsed = Math.max(0, (t.getFullYear() - y) * 12 + (t.getMonth() + 1 - m));
    const expected = (plan.monthlyAtStart || 0) * elapsed;
    return Math.max(0, Math.round(expected) - (plan.saved || 0));
  },

  addSeasonalPlan(data) {
    // أخطاء واضحة بدل null — الشاشة بتعرض نص الخطأ نفسه للمستخدم.
    const name = (data.name || "").trim();
    if (!name) throw new Error("اسم الخطة مطلوب");
    const target = Math.max(0, Math.floor(data.target || 0));
    if (target <= 0) throw new Error("هدف الخطة لازم يكون أكبر من صفر");
    const dueStr = (data.due || "").trim();
    if (!dueStr) throw new Error("ميعاد الاستحقاق مطلوب بصيغة yyyy-mm-dd");
    if (!parseDue(dueStr)) throw new Error("ميعاد الاستحقاق مش تاريخ صحيح — الصيغة المطلوبة yyyy-mm-dd");
    const template = SEASONAL_TEMPLATE_LABELS[data.template] ? data.template : "custom";
    const createdMonth = data.createdMonth || isoDay(new Date()).slice(0, 7);
    const plan = {
      id: "sea-" + Date.now() + "-" + Math.floor(Math.random() * 100000),
      name: data.name.trim(), target, saved: 0,
      monthlyOverride: (typeof data.monthlyOverride === "number" && data.monthlyOverride > 0) ? Math.floor(data.monthlyOverride) : null,
      due: data.due.trim(), template, status: "active",
      createdMonth, monthlyAtStart: 0, completedAt: null
    };
    plan.monthlyAtStart = this.seasonalMonthlyAtStart(plan);
    this.state.seasonal.push(plan);
    this.save();
    return plan;
  },

  recordSeasonalSaving(id, amount) {
    const p = this.seasonalById(id);
    if (!p || p.status !== "active") return null;
    const a = Math.max(0, Math.floor(amount || 0));
    if (a <= 0) return null;
    p.saved = (p.saved || 0) + a;
    this.save();
    return p;
  },

  // تسجيل المصروف الموسمي: يحرّر الحجز (بلا ازدواج) والخطة تظهر «مكتملة» (قرار 3).
  completeSeasonalPlan(id, amount, date) {
    const p = this.seasonalById(id);
    if (!p || p.status !== "active") return null;
    const a = Math.max(0, Math.floor(amount || 0));
    if (a <= 0) return null;
    const category = { school: "مدارس", license: "مواصلات", ramadan: "أكل وشرب", "eid-fitr": "أكل وشرب", "eid-adha": "أكل وشرب", custom: "بيت" }[p.template] || "بيت";
    const e = this.addExpense(a, category, date || isoDay(new Date()));
    p.status = "done";
    p.completedAt = date || isoDay(new Date());
    this.save();
    return e;
  },

  deleteSeasonalPlan(id) {
    const i = this.state.seasonal.findIndex((p) => p.id === id);
    if (i < 0) return false;
    this.state.seasonal.splice(i, 1);
    this.save();
    return true;
  },

  // تعديل خطة موسمية — نفس أخطاء الإضافة الواضحة.
  updateSeasonalPlan(id, patch) {
    const p = this.seasonalPlans().find((x) => x.id === id);
    if (!p) throw new Error("الخطة مش موجودة");
    if (patch.name !== undefined) {
      const n = String(patch.name).trim();
      if (!n) throw new Error("اسم الخطة مطلوب");
      p.name = n;
    }
    if (patch.target !== undefined) {
      const t = Math.max(0, Math.floor(Number(patch.target) || 0));
      if (t <= 0) throw new Error("هدف الخطة لازم يكون أكبر من صفر");
      if (t < (p.saved || 0)) throw new Error("الهدف أقل من المدخر — عدّل بعد ما تسجل المدخر");
      p.target = t;
    }
    if (patch.due !== undefined) {
      const d = String(patch.due).trim();
      if (!d || !parseDue(d)) throw new Error("ميعاد الاستحقاق مش تاريخ صحيح — الصيغة yyyy-mm-dd");
      p.due = d;
    }
    if (patch.monthlyOverride !== undefined) {
      const m = Math.floor(Number(patch.monthlyOverride) || 0);
      p.monthlyOverride = m > 0 ? m : null;
    }
    this.save();
    return p;
  },

  // تذكيرات موسمية: 30 و7 أيام قبل الاستحقاق (القبول) — ليست 7/3/1.
  seasonalReminders(today) {
    const t = today || new Date();
    const out = [];
    for (const p of this.state.seasonal) {
      if (p.status !== "active") continue;
      const due = this.seasonalDueDate(p, t);
      if (!due) continue;
      const ds = [30, 7].map((n) => {
        const d = new Date(due);
        d.setDate(due.getDate() - n);
        return { n, date: d };
      });
      const overdue = due < new Date(t.getFullYear(), t.getMonth(), t.getDate());
      out.push({
        plan: p, due, days: ds,
        r30: (ds.find((x) => x.n === 30) || {}).date || null,
        r7: (ds.find((x) => x.n === 7) || {}).date || null,
        overdue, overdueDays: overdue ? daysBetween(due, t) : 0
      });
    }
    return out;
  },

  // ---------- توصيل التذكيرات عبر واتساب/إشعارات (P2-19) ----------
  // تفضيل التوصيل لكل التزام (قرار 3): "both" = داخل التطبيق + واتساب (الافتراضي)،
  // "in_app" = داخل التطبيق فقط.
  setObligationDelivery(id, delivery) {
    const o = this.byId(id);
    if (!o) return false;
    if (delivery !== "both" && delivery !== "in_app") return false;
    o.delivery = delivery;
    this.save();
    return true;
  },

  // رابط واتساب للنص الجاهز (قرار 1 + قرار 6): wa.me هو مسار واتساب الوحيد في v1 —
  // بلا WhatsApp Business API وبلا إرسال تلقائي.
  // - رقم مجموعة مضبوط → رابط دعوة المجموعة (النص يُنسخ والصقه هناك).
  // - رقم الأب مضبوط → wa.me/الرقم?text=النص.
  // - بلا رقم وبلا مجموعة → null (الزر يطلب إضافة الرقم في الإعدادات).
  waLink(text) {
    const s = this.settings();
    const group = (s.whatsappGroup || "").trim();
    if (group) return { url: group, copyText: true };
    const digits = (s.whatsappNumber || "").replace(/\D/g, "");
    if (!digits) return null;
    const phone = digits.startsWith("0") ? "20" + digits.slice(1) : digits;
    return { url: "https://wa.me/" + phone + "?text=" + encodeURIComponent(text), copyText: false };
  },

  deliveryLog() {
    return (this.state.deliveryLog || []).slice().reverse();
  },

  // سجل التوصيل (قرار 4): لـ wa.me يُسجَّل الضغط لا الإرسال المؤكد.
  logDelivery(entry) {
    if (!entry || !entry.obligationName || !entry.channel) return null;
    const rec = {
      id: "dlv-" + Date.now() + "-" + Math.floor(Math.random() * 100000),
      kind: entry.kind || "reminder",
      obligationId: entry.obligationId || null,
      obligationName: entry.obligationName,
      channel: entry.channel,
      text: entry.text || "",
      at: new Date().toISOString()
    };
    if (!Array.isArray(this.state.deliveryLog)) this.state.deliveryLog = [];
    this.state.deliveryLog.push(rec);
    this.save();
    return rec;
  },

  // ---------- طلبات مصروف الأولاد (P2-20) ----------
  requests() { return this.state.requests; },

  requestById(id) {
    return this.state.requests.find((r) => r.id === id) || null;
  },

  pendingRequests() {
    return this.state.requests.filter((r) => r.status === "pending");
  },

  // المتبقي في ظرف العضو هذا الأسبوع (قرار 2): الظرف سقف تخصيص لا وعاء منفصل —
  // الموافقة تخصم من الظرف فقط، ولا تغيّر المتاح الأسبوعي للعائلة.
  envelopeRemaining(memberId, today) {
    const m = this.memberById(memberId);
    if (!m || m.permission !== "envelope") return null;
    const t = today || new Date();
    const { start, end } = weekBounds(t);
    const approved = this.state.requests
      .filter((r) => r.memberId === memberId && r.status === "approved")
      .filter((r) => { const d = new Date(r.createdAt + "T00:00:00"); return d >= start && d <= end; })
      .reduce((a, r) => a + (r.amount || 0), 0);
    return (this.state.kidsEnvelope.weekly || 0) - approved;
  },

  // الطلب للأعضاء ذوي الظرف (الأولاد) فقط (قرار 1).
  addRequest(data) {
    const m = this.memberById(data.memberId);
    if (!m || m.permission !== "envelope") return null;
    const amount = Math.max(0, Math.floor(data.amount || 0));
    if (amount <= 0 || !data.reason || !data.reason.trim()) return null;
    const r = {
      id: "req-" + Date.now() + "-" + Math.floor(Math.random() * 100000),
      memberId: m.id, memberName: m.name, amount, reason: data.reason.trim(),
      status: "pending", rejectReason: "", createdAt: isoDay(new Date()), decidedAt: null
    };
    this.state.requests.push(r);
    this.save();
    return r;
  },

  // الموافقة للأب فقط (يُفرض في الواجهة)؛ تخصم من الظرف (قرار 2).
  approveRequest(id) {
    const r = this.requestById(id);
    if (!r || r.status !== "pending") return null;
    r.status = "approved";
    r.decidedAt = isoDay(new Date());
    this.save();
    return r;
  },

  // الرفض بسبب إلزامي يظهر للولد (قرار 4).
  rejectRequest(id, reason) {
    const r = this.requestById(id);
    if (!r || r.status !== "pending") return null;
    if (!reason || !reason.trim()) return null;
    r.status = "rejected";
    r.rejectReason = reason.trim();
    r.decidedAt = isoDay(new Date());
    this.save();
    return r;
  },

  // الولد يلغي طلبه المعلَّق بضغطة واحدة (قرار 6) — بلا تعديل.
  cancelRequest(id) {
    const r = this.requestById(id);
    if (!r || r.status !== "pending") return false;
    r.status = "cancelled";
    r.decidedAt = isoDay(new Date());
    this.save();
    return true;
  },

  // ---------- الفلوس المحررة عند انتهاء قسط (P2-21) ----------
  freedEntries() { return this.state.freed; },

  freedEntryById(id) {
    return this.state.freed.find((f) => f.id === id) || null;
  },

  // المجموع المحرر بلا تخصيص (قرار 5): ما يظهر في الداشبورد «تحرر X شهرياً».
  freedTotal() {
    return this.state.freed.filter((f) => f.status === "unallocated").reduce((a, f) => a + (f.amount || 0), 0);
  },

  freedGoalAllocationsTotal() {
    return this.state.freed.filter((f) => f.status === "goal").reduce((a, f) => a + (f.amount || 0), 0);
  },

  freedWeeklyTotal() {
    return this.state.freed.filter((f) => f.status === "weekly").reduce((a, f) => a + (f.amount || 0), 0);
  },

  // التخصيص الشهري من الفلوس المحررة لهدف معين (قرار 2).
  goalMonthlyAllocation(goalId) {
    return this.state.freed.filter((f) => f.status === "goal" && f.goalId === goalId).reduce((a, f) => a + (f.amount || 0), 0);
  },

  // التخصيص الشهري من الفلوس المحررة لدين معين (P2-24، قرار 4).
  debtMonthlyAllocation(obligationId) {
    return this.state.freed.filter((f) => f.status === "debt" && f.debtId === obligationId && !f.once).reduce((a, f) => a + (f.amount || 0), 0);
  },

  // مجموع التخصيصات الشهرية للديون — يُخصم من المتبقي (P2-24، قرار 4).
  freedDebtAllocationsTotal() {
    return this.state.freed.filter((f) => f.status === "debt" && !f.once).reduce((a, f) => a + (f.amount || 0), 0);
  },

  // سجل المبلغ المحرر مرة واحدة لكل قسط (قرار 3).
  createFreedEntry(o, note) {
    if (!o || (o.kind !== "installment" && o.kind !== "school")) return null;
    if (this.state.freed.some((f) => f.obligationId === o.id)) return null;
    const f = {
      id: "freed-" + Date.now() + "-" + Math.floor(Math.random() * 100000),
      obligationId: o.id, obligationName: o.name, amount: this.obligationAmount(o),
      status: "unallocated", goalId: null, goalName: null,
      debtId: null, debtName: null, once: false,
      freedAt: isoDay(new Date()), note: note || null
    };
    this.state.freed.push(f);
    this.save();
    return f;
  },

  // التخصيص لهدف أو للمتاح الأسبوعي (قرار 2) — شهري حتى يتغير (قرار 3).
  allocateFreed(id, target) {
    const f = this.freedEntryById(id);
    if (!f) return null;
    if (target.type === "weekly") {
      f.status = "weekly"; f.goalId = null; f.goalName = null;
    } else if (target.type === "goal") {
      const g = this.goalById(target.goalId);
      if (!g) return null;
      f.status = "goal"; f.goalId = g.id; f.goalName = g.name;
    } else if (target.type === "debt") {
      const o = this.byId(target.obligationId);
      if (!o) return null;
      f.status = "debt"; f.debtId = o.id; f.debtName = o.name; f.once = false;
      f.goalId = null; f.goalName = null;
    } else {
      return null;
    }
    this.save();
    return f;
  },

  unallocateFreed(id) {
    const f = this.freedEntryById(id);
    if (!f) return false;
    // إلغاء تخصيص دين يلغي أيضاً الدفعة الإضافية لمرة واحدة منه (P2-24، قرار 4).
    if (f.status === "debt" && f.once && f.debtId && this.state.debtPlan && this.state.debtPlan.oneTimeExtras) {
      delete this.state.debtPlan.oneTimeExtras[f.debtId];
    }
    f.status = "unallocated"; f.goalId = null; f.goalName = null;
    f.debtId = null; f.debtName = null; f.once = false;
    this.save();
    return true;
  },

  // الاقتراحات مرتبة حسب فجوات العائلة الحالية (قرار 4):
  // (1) هدف الادخار الأقل تقدماً، (2) الالتزام الأعلى متبقياً،
  // (3) الحجز الموسمي الأكبر عجزاً، (4) المتاح الأسبوعي.
  // تُرجع الاقتراحات بلا نصوص (النص يُبنى في الواجهة).
  freedSuggestions(today, amount) {
    const amt = amount !== undefined ? amount : this.freedTotal();
    if (amt <= 0) return [];
    const t = today || new Date();
    const out = [];
    const gs = this.goals().map((g) => ({ g, p: this.goalProgress(g) })).sort((a, b) => a.p.pct - b.p.pct);
    if (gs.length) out.push({ type: "goal", goalId: gs[0].g.id, goalName: gs[0].g.name, targetDate: gs[0].g.targetDate || "", amount: amt });
    const plans = this.plans().map((o) => ({ o, rem: this.planRemaining(o) })).sort((a, b) => b.rem - a.rem);
    if (plans.length && plans[0].rem > 0) out.push({ type: "obligation", obligationId: plans[0].o.id, obligationName: plans[0].o.name, amount: amt });
    const seas = this.seasonalPlans().filter((p) => p.status === "active").map((p) => ({ p, s: this.seasonalShortfall(p, t) })).sort((a, b) => b.s - a.s);
    if (seas.length && seas[0].s > 0) out.push({ type: "seasonal", planId: seas[0].p.id, planName: seas[0].p.name, shortfall: seas[0].s, amount: amt });
    out.push({ type: "weekly", amount: amt });
    return out;
  },

  // ---------- محافظ متعددة (P2-22) ----------
  // بحث شامل محلي: بيدوّر في الالتزامات والمصاريف والمستحقات والأهداف والمحافظ
  // وبيرجّع صفوف موحّدة (مجموعة، عنوان، تفصيل، مبلغ، رابط) لشاشة البحث.
  globalSearch(term) {
    const q = String(term || "").trim().toLowerCase();
    if (!q) return [];
    const has = (v) => String(v == null ? "" : v).toLowerCase().includes(q);
    const out = [];
    this.obligations().forEach((o) => {
      const label = (typeof KIND_LABELS !== "undefined" && KIND_LABELS[o.kind]) || o.kind || "";
      if (has(o.name) || has(label) || has(o.note) || has(o.notes)) {
        out.push({ group: "التزامات", title: o.name, sub: label, amount: this.obligationAmount(o), href: "#/obligation/" + o.id });
      }
    });
    (this.state.expenses || []).forEach((e) => {
      if (has(e.category) || has(e.note) || String(e.amount).includes(q)) {
        out.push({ group: "مصاريف", title: e.category, sub: e.date + (e.note ? " — " + e.note : ""), amount: e.amount, href: "#/expenses" });
      }
    });
    this.receivables().forEach((r) => {
      if (has(r.debtor) || has(r.due)) {
        out.push({ group: "مستحقات", title: r.debtor, sub: "مستحق " + (r.due || ""), amount: r.amount, href: "#/receivables" });
      }
    });
    this.goals().forEach((g) => {
      if (has(g.name)) {
        out.push({ group: "أهداف", title: g.name, sub: "المتجمّع " + g.saved + " من " + g.target, amount: g.target, href: "#/goals" });
      }
    });
    this.wallets().forEach((wn) => {
      if (has(wn.name)) {
        out.push({ group: "محافظ", title: wn.name, sub: "رصيد المحفظة", amount: wn.balance, href: "#/wallets" });
      }
    });
    return out.slice(0, 60);
  },

  // بحث شامل محلي: بيدوّر في الالتزامات والمصاريف والمستحقات والأهداف والمحافظ
  // وبيرجّع صفوف موحّدة (مجموعة، عنوان، تفصيل، مبلغ، رابط) لشاشة البحث.
  globalSearch(term) {
    const q = String(term || "").trim().toLowerCase();
    if (!q) return [];
    const has = (v) => String(v == null ? "" : v).toLowerCase().includes(q);
    const out = [];
    this.obligations().forEach((o) => {
      const label = (typeof KIND_LABELS !== "undefined" && KIND_LABELS[o.kind]) || o.kind || "";
      if (has(o.name) || has(label) || has(o.note) || has(o.notes)) {
        out.push({ group: "التزامات", title: o.name, sub: label, amount: this.obligationAmount(o), href: "#/obligation/" + o.id });
      }
    });
    (this.state.expenses || []).forEach((e) => {
      if (has(e.category) || has(e.note) || String(e.amount).includes(q)) {
        out.push({ group: "مصاريف", title: e.category, sub: e.date + (e.note ? " — " + e.note : ""), amount: e.amount, href: "#/expenses" });
      }
    });
    this.receivables().forEach((r) => {
      if (has(r.debtor) || has(r.due)) {
        out.push({ group: "مستحقات", title: r.debtor, sub: "مستحق " + (r.due || ""), amount: r.amount, href: "#/receivables" });
      }
    });
    this.goals().forEach((g) => {
      if (has(g.name)) {
        out.push({ group: "أهداف", title: g.name, sub: "المتجمّع " + g.saved + " من " + g.target, amount: g.target, href: "#/goals" });
      }
    });
    this.wallets().forEach((wn) => {
      if (has(wn.name)) {
        out.push({ group: "محافظ", title: wn.name, sub: "رصيد المحفظة", amount: wn.balance, href: "#/wallets" });
      }
    });
    return out.slice(0, 60);
  },

  wallets() { return this.state.wallets; },

  walletById(id) {
    return this.state.wallets.find((w) => w.id === id) || null;
  },

  walletsTotal() {
    return this.state.wallets.reduce((a, w) => a + (w.balance || 0), 0);
  },

  walletExpenses(walletId) {
    return this.state.expenses.filter((e) => e.walletId === walletId);
  },

  addWallet(data) {
    const name = (data.name || "").trim();
    if (!name) return null;
    const w = {
      id: "wallet-" + Date.now() + "-" + Math.floor(Math.random() * 100000),
      name, balance: Math.floor(Number(data.balance) || 0)
    };
    this.state.wallets.push(w);
    this.save();
    return w;
  },

  renameWallet(id, name) {
    const w = this.walletById(id);
    const n = (name || "").trim();
    if (!w || !n) return false;
    w.name = n;
    this.save();
    return true;
  },

  // الحذف ممنوع إن كان للمحفظة رصيد أو مصاريف (قرار 1) —
  // انقل رصيدها أولاً.
  deleteWallet(id) {
    const w = this.walletById(id);
    if (!w) return false;
    if (w.balance !== 0) return false;
    if (this.walletExpenses(id).length > 0) return false;
    this.state.wallets = this.state.wallets.filter((x) => x.id !== id);
    if (this.state.lastWalletId === id) this.state.lastWalletId = "wallet-cash";
    this.save();
    return true;
  },

  setLastWallet(id) {
    if (!this.walletById(id)) return false;
    this.state.lastWalletId = id;
    this.save();
    return true;
  },

  // التحويل سجل واحد (من/إلى/مبلغ/تاريخ) — لا مصروف ولا دخل؛
  // يحدّث الرصيدين ولا يغيّر المتاح الأسبوعي ولا إجماليات التقرير (قرار 4).
  recordTransfer(fromId, toId, amount, date) {
    const from = this.walletById(fromId);
    const to = this.walletById(toId);
    const amt = Math.floor(Number(amount) || 0);
    if (!from || !to || fromId === toId || amt <= 0) return null;
    from.balance -= amt;
    to.balance += amt;
    const tr = {
      id: "tr-" + Date.now() + "-" + Math.floor(Math.random() * 100000),
      fromId, toId, fromName: from.name, toName: to.name, amount: amt,
      date: date || isoDay(new Date())
    };
    this.state.transfers.push(tr);
    this.save();
    return tr;
  },

  transfers() {
    return this.state.transfers.slice().reverse();
  },

  // ---------- خطة سداد الديون (P2-24) ----------
  // القرارات الست نهائية من 10:36 — انظر §12.
  // (1) الافتراضي: الديون الخاصة + الأقساط/المدرسة ذات المتبقي > 0؛
  // والمتكررة (فاتورة/اشتراك/إيجار/جمعية) مستبعدة — بلا موعد تحرر
  // لأنها تتجدد؛ والأب يبدّل أي التزام داخل الخطة أو خارجها.
  debtRemaining(o) {
    if (!o) return 0;
    let rem = 0;
    if (o.kind === "installment" || o.kind === "school") rem = this.planRemaining(o);
    else if (o.kind === "debt") rem = o.amount || 0;
    else return 0;
    const extra = (this.state.debtPlan && this.state.debtPlan.oneTimeExtras[o.id]) || 0;
    return Math.max(0, rem - extra);
  },

  debtPlanDefault(o) {
    if (!o || o.status === "paid") return false;
    if (o.kind !== "debt" && o.kind !== "installment" && o.kind !== "school") return false;
    return this.debtRemaining(o) > 0;
  },

  debtPlanDebts() {
    const dp = this.state.debtPlan;
    return this.state.obligations.filter((o) => {
      if (dp.excludedIds.includes(o.id)) return false;
      if (dp.includedIds.includes(o.id)) return true;
      return this.debtPlanDefault(o);
    });
  },

  debtPlanCompleted() {
    return this.state.obligations.filter((o) =>
      (o.kind === "debt" || o.kind === "installment" || o.kind === "school") &&
      o.status === "paid");
  },

  // الدفعة الشهرية الأساسية: مبلغ القسط، أو دفعة يدخلها الأب للديون الخاصة.
  debtBaseMonthly(o) {
    if (!o) return 0;
    if (o.kind === "installment" || o.kind === "school") return o.monthly || 0;
    if (o.kind === "debt") return (this.state.debtPlan.monthlyPayments[o.id] || 0);
    return 0;
  },

  // الدفعة الشهرية الفعلية = الأساسية + التخصيص الشهري من الفلوس المحررة.
  debtMonthlyPayment(o) {
    return this.debtBaseMonthly(o) + this.debtMonthlyAllocation(o.id);
  },

  // موعد التحرر = اليوم + ceil(المتبقي ÷ الدفعة الشهرية) شهراً (قرار 3)؛
  // وبلا دفعة شهرية فالدين بلا موعد.
  debtPayoffDate(o, today) {
    const mp = this.debtMonthlyPayment(o);
    if (mp <= 0) return null;
    const months = Math.ceil(this.debtRemaining(o) / mp);
    const t = today || new Date();
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    d.setMonth(d.getMonth() + months);
    return d;
  },

  debtPlanProgress(o) {
    if (!o) return { paid: 0, total: 0, pct: 0 };
    if (o.kind === "installment" || o.kind === "school") {
      const paid = (o.paid || 0) * (o.monthly || 0);
      const total = (o.total || 0) * (o.monthly || 0);
      // النسبة المخزنة المعتمدة (التلاجة 66 — لا إعادة حساب بـ Math.round
      // فتعطي 67؛ انظر ملاحظة التلميع (ب)).
      const pct = typeof o.progress === "number" ? o.progress : (total > 0 ? Math.round((paid / total) * 100) : 0);
      return { paid, total, pct };
    }
    return { paid: 0, total: o.amount || 0, pct: 0 };
  },

  debtPlanOrdered(today) {
    const t = today || new Date();
    const method = this.state.debtPlan.method;
    const list = this.debtPlanDebts().map((o) => ({
      obligation: o,
      remaining: this.debtRemaining(o),
      monthlyPayment: this.debtMonthlyPayment(o),
      payoffDate: this.debtPayoffDate(o, t),
      progress: this.debtPlanProgress(o)
    }));
    if (method === "avalanche") {
      list.sort((a, b) => {
        const ra = a.obligation.interestRate || 0, rb = b.obligation.interestRate || 0;
        if (rb !== ra) return rb - ra;
        return a.remaining - b.remaining;
      });
    } else {
      list.sort((a, b) => a.remaining - b.remaining);
    }
    return list;
  },

  debtPlanTotals(today) {
    const list = this.debtPlanOrdered(today);
    const totalRemaining = list.reduce((a, d) => a + d.remaining, 0);
    const totalMonthly = list.reduce((a, d) => a + d.monthlyPayment, 0);
    const dates = list.map((d) => d.payoffDate).filter(Boolean);
    const earliestPayoff = dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null;
    const allClear = dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null;
    return { totalRemaining, totalMonthly, earliestPayoff, allClear, count: list.length };
  },

  setDebtPlanMethod(method) {
    if (method !== "snowball" && method !== "avalanche") return false;
    this.state.debtPlan.method = method;
    this.save();
    return true;
  },

  toggleDebtPlan(id) {
    const o = this.byId(id);
    if (!o) return null;
    const dp = this.state.debtPlan;
    const inPlan = this.debtPlanDebts().some((x) => x.id === id);
    if (inPlan) {
      if (this.debtPlanDefault(o)) {
        if (!dp.excludedIds.includes(id)) dp.excludedIds.push(id);
      } else {
        dp.includedIds = dp.includedIds.filter((x) => x !== id);
      }
    } else {
      if (this.debtPlanDefault(o)) {
        dp.excludedIds = dp.excludedIds.filter((x) => x !== id);
      } else {
        if (!dp.includedIds.includes(id)) dp.includedIds.push(id);
      }
    }
    this.save();
    return !inPlan;
  },

  setDebtMonthlyPayment(id, amount) {
    const o = this.byId(id);
    if (!o || o.kind !== "debt") return false;
    this.state.debtPlan.monthlyPayments[id] = Math.max(0, Math.floor(amount || 0));
    this.save();
    return true;
  },

  setDebtInterestRate(id, rate) {
    const o = this.byId(id);
    if (!o) return false;
    const r = rate === null || rate === "" ? null : Math.max(0, Number(rate) || 0);
    o.interestRate = r;
    this.save();
    return true;
  },

  // تخصيص شهري من بند محرر لدين (قرار 4) — يقدّم موعد التحرر؛
  // وإلغاء التخصيص يعيد الموعد الأصلي.
  allocateFreedToDebt(freedId, obligationId) {
    const f = this.freedEntryById(freedId);
    const o = this.byId(obligationId);
    if (!f || !o || f.status !== "unallocated") return null;
    return this.allocateFreed(freedId, { type: "debt", obligationId });
  },

  // دفعة إضافية لمرة واحدة من بند محرر (قرار 4) — تُنقص المتبقي مرة
  // واحدة؛ والبند المحرر يُستهلك (لا يُعاد استخدامه).
  applyFreedOnceToDebt(freedId, obligationId) {
    const f = this.freedEntryById(freedId);
    const o = this.byId(obligationId);
    if (!f || !o || f.status !== "unallocated") return null;
    this.state.debtPlan.oneTimeExtras[obligationId] = (this.state.debtPlan.oneTimeExtras[obligationId] || 0) + (f.amount || 0);
    f.status = "debt"; f.debtId = o.id; f.debtName = o.name; f.once = true;
    f.goalId = null; f.goalName = null;
    this.save();
    return f;
  },

  // إلغاء كل تخصيصات الفلوس المحررة لدين — يعيد موعد التحرر الأصلي (قرار 4).
  unallocateFreedForDebt(obligationId) {
    const entries = this.state.freed.filter((f) => f.status === "debt" && f.debtId === obligationId);
    if (entries.length === 0) return false;
    for (const f of entries) this.unallocateFreed(f.id);
    return true;
  },

  // ---------- حاسبة الزكاة (P2-26) ----------
  // النصاب الفعلي: ما أدخله الأب، وإلا الافتراضي (85 جرام عيار 21 ×
  // سعر الجرام من P2-7 — 340,000 بأسعار البذرة)؛ وبلا سعر ذهب لحظي أبداً (قرار 2).
  zakatNisab() {
    const z = this.state.zakat;
    if (z && z.nisab != null && z.nisab > 0) return z.nisab;
    return 85 * this.goldPrice(21);
  },

  // قيمة الذهب الداخلة في الزكاة: goldTotal من P2-7 ناقص القطع المستبعدة (قرار 5).
  zakatGoldValue() {
    const excl = new Set((this.state.zakat && this.state.zakat.excludedGoldIds) || []);
    return this.goldItems().filter((g) => !excl.has(g.id)).reduce((a, g) => a + this.goldItemValue(g), 0);
  },

  // الديون المستحقة على الأب: الديون الخاصة + متبقي الأقساط/المدرسة (قرار 1).
  zakatDebts() {
    return this.state.obligations.reduce((s, o) => {
      if (o.status === "paid") return s;
      if (o.kind === "debt") return s + (o.amount || 0);
      if (o.kind === "installment" || o.kind === "school") return s + this.planRemaining(o);
      return s;
    }, 0);
  },

  // الحساب: الزكاة = 2.5% × (المال + الذهب − الديون) عندما يكون الصافي ≥ النصاب (قرار 1).
  zakatCalc(today) {
    const t = today || new Date();
    const z = this.state.zakat || {};
    const saved = Math.max(0, Number(z.savedMoney) || 0);
    const gold = this.zakatGoldValue();
    const debts = this.zakatDebts();
    const net = saved + gold - debts;
    const nisab = this.zakatNisab();
    const due = nisab > 0 && net >= nisab;
    const zakat = due ? Math.round(net * 0.025) : 0;
    const year = t.getFullYear();
    const paid = (z.payments || []).some((p) => p.year === year);
    // متابعة معتمدة (بديل زكاة الحول — قرار P2-26 (3)): تسجيل تاريخ أول
    // حساب يبلغ فيه الصافي النصاب — مرة واحدة؛ والتذكير بعد سنة ميلادية
    // كاملة منه إن لم يُدخل تاريخ حول.
    if (due && !z.firstNisabDate) {
      this.state.zakat.firstNisabDate = isoDay(t);
      this.save();
    }
    const effectiveHaul = z.haulDate || z.firstNisabDate || null;
    let dueDate = null;
    if (effectiveHaul) {
      const h = new Date(effectiveHaul + "T00:00:00");
      if (!isNaN(h)) dueDate = new Date(h.getFullYear() + 1, h.getMonth(), h.getDate());
    }
    return { saved, gold, debts, net, nisab, due, zakat, year, paid, haulDate: z.haulDate || null, firstNisabDate: z.firstNisabDate || null, dueDate };
  },

  setZakatSavedMoney(amount) {
    this.state.zakat.savedMoney = Math.max(0, Math.floor(Number(amount) || 0));
    this.save();
    return this.state.zakat.savedMoney;
  },

  setZakatNisab(amount) {
    this.state.zakat.nisab = amount == null || amount === "" ? null : Math.max(0, Math.floor(Number(amount) || 0));
    this.save();
    return this.state.zakat.nisab;
  },

  setZakatHaulDate(iso) {
    this.state.zakat.haulDate = iso && !isNaN(new Date(iso + "T00:00:00")) ? iso : null;
    this.save();
    return this.state.zakat.haulDate;
  },

  // تبديل قطعة ذهب داخل/خارج حساب الزكاة (قرار 5 — دليل لا فتوى).
  toggleZakatGold(id) {
    const excl = this.state.zakat.excludedGoldIds;
    const i = excl.indexOf(id);
    if (i >= 0) excl.splice(i, 1);
    else excl.push(id);
    this.save();
    return !excl.includes(id);
  },

  // تسجيل دفعة زكاة (المبلغ + التاريخ) يعلّم زكاة السنة «مدفوعة ✓»؛
  // والدفعة لا تغيّر المتبقي ولا المتاح الأسبوعي تلقائياً (قرار 4).
  recordZakatPayment(amount, date) {
    const amt = Math.max(0, Math.floor(Number(amount) || 0));
    if (amt <= 0) return null;
    const d = date || isoDay(new Date());
    const year = new Date(d + "T00:00:00").getFullYear();
    const p = { id: "zp-" + Date.now() + "-" + Math.floor(Math.random() * 100000), amount: amt, date: d, year };
    this.state.zakat.payments.push(p);
    this.save();
    return p;
  },

  deleteZakatPayment(id) {
    const before = this.state.zakat.payments.length;
    this.state.zakat.payments = this.state.zakat.payments.filter((p) => p.id !== id);
    if (this.state.zakat.payments.length !== before) { this.save(); return true; }
    return false;
  },

  zakatPayments() {
    return (this.state.zakat.payments || []).slice().reverse();
  },

  // ---------- إدارة الاشتراكات (P2-23) ----------
  // الاشتراكات التزامات نوع «subscription» — سجل واحد، عرضان (قرار 6).
  subscriptions() {
    return this.state.obligations.filter((o) => o.kind === "subscription");
  },

  // المكافئ الشهري: السنوي ÷ 12 (قرار 1)؛ والشهري كما هو.
  subscriptionMonthlyAmount(o) {
    if (!o) return 0;
    return o.billing === "yearly" ? Math.round((o.amount || 0) / 12) : o.amount || 0;
  },

  // الإجمالي الشهري = مجموع مبالغ الاشتراكات النشطة (قرار 2) —
  // والملغى يخرج فوراً؛ والمتأخر/المرحَّل لا يُضاف للإجمالي.
  subscriptionsMonthlyTotal() {
    return this.subscriptions().filter((o) => o.status !== "cancelled").reduce((s, o) => s + this.subscriptionMonthlyAmount(o), 0);
  },

  // المتأخر/المرحَّل منفصلاً عن الإجمالي (قرار 2).
  subscriptionsOverdueTotal() {
    return this.subscriptions().filter((o) => o.status !== "cancelled").reduce((s, o) => s + (o.rolledOver || 0), 0);
  },

  // تاريخ التجديد الجاي: لو التاريخ المكتوب عدّى، بيتقدّم بالدورية (شهر/سنة).
  subscriptionNextRenewal(o, today) {
    if (!o || o.status === "cancelled") return null;
    const t = today || new Date();
    const cur = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    let d = parseDue(o.due, cur.getFullYear());
    if (!d) return null;
    const step = o.billing === "yearly" ? 12 : 1;
    let guard = 0;
    while (d < cur && guard++ < 36) d = addMonthsClamped(d, step);
    return d;
  },

  // التجديدات الجاية خلال عدد أيام، مرتبة بالأقرب — المبلغ = قيمة الخصم الفعلية.
  subscriptionsUpcoming(days, today) {
    const t = today || new Date();
    const cur = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const limit = days || 30;
    return this.subscriptions()
      .filter((o) => o.status !== "cancelled")
      .map((o) => {
        const d = this.subscriptionNextRenewal(o, cur);
        if (!d) return null;
        return { obligation: o, date: d, days: Math.round((d - cur) / 86400000), charge: Math.max(0, Math.floor(o.amount || 0)) };
      })
      .filter((x) => x && x.days >= 0 && x.days <= limit)
      .sort((a, b) => a.days - b.days);
  },

  subscriptionsUpcomingTotal(days, today) {
    return this.subscriptionsUpcoming(days, today).reduce((s, x) => s + x.charge, 0);
  },

  // تكلفة السنة للاشتراكات النشطة: السنوي بقيمته، والشهري × 12.
  subscriptionsAnnualTotal() {
    return this.subscriptions()
      .filter((o) => o.status !== "cancelled")
      .reduce((s, o) => s + (o.billing === "yearly" ? Math.max(0, Math.floor(o.amount || 0)) : this.subscriptionMonthlyAmount(o) * 12), 0);
  },

  // تذكير الإلغاء: قبل 3 أيام من تاريخ التجديد + في يوم التجديد نفسه (قرار 3).
  subscriptionCancelReminders(today) {
    const t = today || new Date();
    const cur = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const out = [];
    for (const o of this.subscriptions()) {
      if (o.status === "cancelled") continue;
      const d = parseDue(o.due, cur.getFullYear());
      if (!d) continue;
      const days = Math.round((d - cur) / 86400000);
      if (days === 3) out.push({ obligation: o, days, kind: "cancel-3d" });
      else if (days === 0) out.push({ obligation: o, days, kind: "cancel-today" });
    }
    return out;
  },

  // تسجيل «أُلغي» يوقف التجديد + التذكيرات فوراً ويخرج الاشتراك من
  // الإجمالي؛ والسجل يبقى «ملغاة» مع تاريخ إلغائه (قراران 3 و4).
  cancelSubscription(id, date) {
    const o = this.byId(id);
    if (!o || o.kind !== "subscription") return null;
    o.status = "cancelled";
    o.cancelledAt = isoDay(date || new Date());
    o.autoRenew = false;
    this.save();
    return o;
  },

  // إعادة التفعيل: الحالة تعود نشطة، وتاريخ التجديد يُعاد ضبطه (قرار 4).
  reactivateSubscription(id) {
    const o = this.byId(id);
    if (!o || o.kind !== "subscription") return null;
    o.status = "due";
    o.cancelledAt = null;
    o.autoRenew = true;
    const t = new Date();
    o.cycleMonth = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0");
    this.save();
    return o;
  },

  // ---------- تقويم مواعيد الدفع (P2-25) ----------
  // عناصر التقويم لشهر معين (year كامل، month صفرية):
  // كل موعد استحقاق للالتزام في الشهر + مواعيد المستحقات (مال داخل)
  // + دور قبض الجمعية (مال داخل) + خطط موسمية (استحقاق + تذكيرات 30/7).
  // أهداف الادخار لا تظهر (بلا موعد استحقاق) — قرار 1.
  calendarItems(year, month, today) {
    const t = today || new Date();
    const cur = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const out = [];
    const inMonth = (d) => d && d.getFullYear() === year && d.getMonth() === month;
    for (const o of this.state.obligations) {
      const due = parseDue(o.due, year);
      if (!inMonth(due)) continue;
      const overdue = o.status !== "paid" && o.status !== "skipped" && due < cur;
      out.push({
        day: due.getDate(), kind: "obligation", type: "due",
        obligationId: o.id, name: o.name, amount: this.obligationAmount(o),
        status: o.status === "paid" ? "paid" : o.status === "skipped" ? "skipped" : overdue ? "overdue" : "due",
        overdue, due: isoDay(due)
      });
      // دور قبض الجمعية: يوم مال داخل بجانب يوم المساهمة (قرار 6).
      if (o.kind === "gamaya" && (o.members || []).length > 0) {
        const next = this.gamayaNextPayout(o);
        const turnDate = parseDue(o.turn, year) || due;
        if (next && inMonth(turnDate)) out.push({
          day: turnDate.getDate(), kind: "gamaya-payout", type: "payout",
          obligationId: o.id, name: "قبض الجمعية — " + next, amount: this.gamayaPayoutAmount(o),
          status: "due", overdue: false, due: isoDay(turnDate)
        });
      }
    }
    // الفواتير المتكررة: كل حدوث جوه الشهر بيتحسب كالتزام مستحق في يومه.
    for (const b of this.recurringBills()) {
      if (b.active === false) continue;
      for (let k = 0; k < 240; k++) {
        const d = this.recurringOccurrence(b, k);
        if (d.getFullYear() > year || (d.getFullYear() === year && d.getMonth() > month)) break;
        if (!inMonth(d)) continue;
        const posted = String(b.lastPosted || "").slice(0, 10) >= isoDay(d);
        const overdue = !posted && d < cur;
        out.push({
          day: d.getDate(), kind: "obligation", type: "due", recurring: true,
          obligationId: b.id, name: b.name, amount: Number(b.amount) || 0,
          status: posted ? "paid" : overdue ? "overdue" : "due", overdue, due: isoDay(d)
        });
      }
    }
    for (const r of this.state.receivables) {
      if (r.status !== "open") continue;
      const due = parseDue(r.due, year);
      if (!inMonth(due)) continue;
      const remaining = Math.max(0, r.amount - (r.received || 0));
      const overdue = due < cur;
      out.push({
        day: due.getDate(), kind: "receivable", type: "due",
        obligationId: null, receivableId: r.id, name: r.debtor, amount: remaining,
        status: overdue ? "overdue" : "due", overdue, due: isoDay(due)
      });
    }
    for (const p of this.state.seasonal) {
      if (p.status !== "active") continue;
      const due = parseDue(p.due, year);
      if (inMonth(due)) out.push({
        day: due.getDate(), kind: "seasonal", type: "due",
        obligationId: null, planId: p.id, name: p.name, amount: p.target,
        status: "due", overdue: due < cur, due: isoDay(due)
      });
      for (const n of [30, 7]) {
        if (!due) continue;
        const rd = new Date(due);
        rd.setDate(due.getDate() - n);
        if (inMonth(rd)) out.push({
          day: rd.getDate(), kind: "seasonal-reminder", type: "reminder",
          obligationId: null, planId: p.id, name: p.name, amount: p.target,
          status: "due", overdue: false, due: isoDay(rd), reminderDays: n
        });
      }
    }
    return out.sort((a, b) => a.day - b.day || (a.type === "due" ? -1 : 1));
  },

  // شبكة الشهر: عدد الأيام + إزاحة أول يوم (السبت أول أيام الأسبوع).
  calendarMonth(year, month) {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstOffset = (new Date(year, month, 1).getDay() + 1) % 7;
    return { year, month, daysInMonth, firstOffset };
  },

  // ---------- تعديلات (كلها تحفظ فوراً) ----------
  addExpense(amount, category, date, opts) {
    // المصروف يخصم من رصيد المحفظة المختارة (قرار 2) — ومن المتاح
    // الأسبوعي عبر قائمة المصاريف نفسها؛ والمحفظة الأخيرة تُتذكَّر (قرار 5).
    const walletId = (opts && opts.walletId) || this.state.lastWalletId || "wallet-cash";
    const e = {
      id: "exp-" + Date.now() + "-" + Math.floor(Math.random() * 100000),
      amount: Math.max(0, Math.floor(amount)),
      category: category || this.state.quickAdd.defaultCategory,
      date: date || isoDay(new Date()),
      // opts.owner: يستخدمه التراجع في سجل المصاريف ليرجّع المصروف لصاحبه الأصلي.
      owner: (opts && opts.owner) || this.state.currentMember || "father",
      walletId
    };
    // عملة أجنبية (0033): المبلغ الأساسي بيتخزن في amount، والأصلي في amountOriginal.
    if (opts && opts.currency) {
      e.currency = String(opts.currency);
      e.amountOriginal = Number(opts.amountOriginal != null ? opts.amountOriginal : amount) || 0;
    }
    const w = this.walletById(walletId);
    if (w) w.balance -= e.amount;
    if (w) this.state.lastWalletId = walletId;
    this.state.expenses.push(e);
    this.logChange("expenses", `مصروف ${e.category} بمبلغ ${e.amount}`);
    this.save();
    return e;
  },

  // تعديل مصروف موجود: الرصيد بيتظبط بالفرق (نرجّع القديم ونسحب الجديد)
  updateExpense(id, patch) {
    const e = this.state.expenses.find((x) => x.id === id);
    if (!e) return null;
    const p = patch || {};
    const amount = Math.max(0, Math.floor(Number(p.amount != null ? p.amount : e.amount) || 0));
    const nextWallet = p.walletId || e.walletId || "wallet-cash";
    const oldW = this.walletById(e.walletId);
    if (oldW) oldW.balance += e.amount;
    const newW = this.walletById(nextWallet);
    if (newW) newW.balance -= amount;
    e.amount = amount;
    if (p.category) e.category = p.category;
    if (p.date) e.date = p.date;
    e.walletId = nextWallet;
    this.save();
    return e;
  },

  // حذف مصروف: بيرجّع المبلغ للمحفظة، وبيسيب بصمة حذف تتزامن مع السيرفر
  removeExpense(id) {
    const i = this.state.expenses.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const e = this.state.expenses[i];
    const w = this.walletById(e.walletId);
    if (w) w.balance += e.amount;
    this.state.expenses.splice(i, 1);
    if (!Array.isArray(this.state.syncDeleted)) this.state.syncDeleted = [];
    this.state.syncDeleted.push({ table: "expenses", id: e.id, updatedAt: new Date().toISOString() });
    // بنحتفظ بنسخة من المصروف نفسه عشان «رجّع» يقدر يرجّعه بنفس الـid،
    // وبنسيب آخر ٢٠ حذف بس — الحالة مش سلة مهملات.
    if (!Array.isArray(this.state.deletedExpenses)) this.state.deletedExpenses = [];
    this.state.deletedExpenses = this.state.deletedExpenses.filter((d) => d && d.expense && String(d.expense.id) !== String(e.id));
    this.state.deletedExpenses.push({ expense: Object.assign({}, e), deletedAt: new Date().toISOString() });
    if (this.state.deletedExpenses.length > 20) this.state.deletedExpenses = this.state.deletedExpenses.slice(-20);
    this.save();
    return e;
  },

  // بحث وفلترة في الالتزامات (شاشة #/manage): نص حر + نوع + متأخر بس.
  searchObligations(opts) {
    const o = opts || {};
    const q = String(o.q || "").trim().toLowerCase();
    const today = o.today || new Date();
    return this.obligations().filter((x) => {
      if (o.kind && x.kind !== o.kind) return false;
      if (o.overdueOnly && !this.isOverdue(x, today)) return false;
      if (q) {
        const hay = [x.name, x.entity, x.child, x.term, x.toWhom, x.repay, x.due, x.kind].join(" ").toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  },

  // ---------- سجل المصاريف: شهور وفلترة وإجماليات (شاشة #/expenses) ----------
  // الشهور اللي فيها مصاريف، الأحدث الأول — "YYYY-MM".
  expenseMonths() {
    const seen = {};
    (this.state.expenses || []).forEach((e) => {
      const m = String(e.date || "").slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) seen[m] = true;
    });
    return Object.keys(seen).sort().reverse();
  },

  // فلترة المصاريف: شهر ("" = الكل)، نص بحث، تصنيف، محفظة، وفرد.
  // الصلاحية: غير الأب يرى مصاريفه هو بس — نفس قاعدة قائمة الأسبوع في #/add.
  filterExpenses(opts) {
    const o = opts || {};
    const me = this.currentMemberObj();
    const q = String(o.q || "").trim().toLowerCase();
    const rows = (this.state.expenses || []).filter((e) => {
      if (o.month && String(e.date || "").slice(0, 7) !== o.month) return false;
      if (o.category && e.category !== o.category) return false;
      if (o.walletId && (e.walletId || "") !== o.walletId) return false;
      if (o.owner && (e.owner || "father") !== o.owner) return false;
      if (!o.owner && me && me.permission !== "all" && (e.owner || "father") !== me.id) return false;
      if (q) {
        const w = this.walletById(e.walletId);
        const hay = [e.category, e.date, e.amount, w ? w.name : ""].join(" ").toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    return rows.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  },

  expenseTotals(list) {
    const rows = Array.isArray(list) ? list : [];
    return { count: rows.length, total: rows.reduce((a, e) => a + (Number(e.amount) || 0), 0) };
  },

  // اتجاه المصاريف لآخر N شهر (الأقدم أولاً) — رسم بسيط في التقرير.
  expenseMonthlyTrend(count, today) {
    const n = Math.max(1, Math.floor(count || 6));
    const t = today || new Date();
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(t.getFullYear(), t.getMonth() - i, 1);
      const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
      const rows = this.filterExpenses({ month: key });
      out.push({ month: key, total: rows.reduce((a, e) => a + (Number(e.amount) || 0), 0), count: rows.length });
    }
    return out;
  },

  // مفتاح الشهر اللي قبل شهر معيّن ("YYYY-MM") — للمقارنة في سجل المصاريف.
  previousMonthKey(m) {
    const parts = String(m || "").split("-");
    const y = Number(parts[0]);
    const mo = Number(parts[1]);
    if (!y || !mo) return "";
    const d = new Date(y, mo - 2, 1);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  },

  // إجمالي كل تصنيف — الأكبر أولاً.
  expenseCategoryTotals(list) {
    const rows = Array.isArray(list) ? list : [];
    const map = {};
    rows.forEach((e) => {
      const c = e.category || "غير مصنف";
      if (!map[c]) map[c] = { category: c, total: 0, count: 0 };
      map[c].total += Number(e.amount) || 0;
      map[c].count += 1;
    });
    return Object.keys(map).map((k) => map[k]).sort((a, b) => b.total - a.total);
  },

  // إجمالي كل فرد — الأكبر أولاً (شاشة السجل: «مين صرف أكتر»).
  expenseOwnerTotals(list) {
    const rows = Array.isArray(list) ? list : [];
    const map = {};
    rows.forEach((e) => {
      const id = e.owner || "father";
      if (!map[id]) {
        const m = this.memberById(id);
        map[id] = { id, name: m ? m.name : id, total: 0, count: 0 };
      }
      map[id].total += Number(e.amount) || 0;
      map[id].count += 1;
    });
    return Object.keys(map).map((k) => map[k]).sort((a, b) => b.total - a.total);
  },

  // استرجاع مصروف واحد محذوف بإجراء «رجّع»:
  // - بيرجّع نفس الصف بنفس الـid (مش مصروف جديد).
  // - بيخصم المبلغ من المحفظة تاني (الحذف كان رجّعه).
  // - بيشيل بصمة الحذف من syncDeleted — من غير كده السيرفر هيمسح الصف
  //   تاني في أول مزامنة، والاسترجاع يضيع.
  // - الاسترجاع المكرر أو الـid الغلط بيرجع null من غير ما يغيّر حاجة.
  // المقارنة دايمًا بنص: الـid ممكن يكون رقم في صف جاي من السيرفر،
  // وdataset في الواجهة بيرجّع نص — فـ=== بين رقم ونص بترجع false في صمت.
  restoreExpense(id) {
    const key = id == null ? "" : String(id);
    if (!key) return null;
    if (!Array.isArray(this.state.deletedExpenses)) return null;
    if (this.state.expenses.some((x) => String(x.id) === key)) return null; // موجود أصلاً — مفيش استرجاع مكرر
    const i = this.state.deletedExpenses.findIndex((d) => d && d.expense && String(d.expense.id) === key);
    if (i < 0) return null;
    const e = Object.assign({}, this.state.deletedExpenses[i].expense);
    e.amount = Math.max(0, Math.floor(Number(e.amount) || 0));
    if (!e.walletId) e.walletId = this.state.lastWalletId || "wallet-cash";
    const w = this.walletById(e.walletId);
    if (w) w.balance -= e.amount;
    this.state.expenses.push(e);
    if (Array.isArray(this.state.syncDeleted)) {
      this.state.syncDeleted = this.state.syncDeleted.filter((t) => !(t && t.table === "expenses" && String(t.id) === key));
    }
    this.state.deletedExpenses.splice(i, 1);
    this.save();
    return e;
  },

  // قائمة المصاريف المحذوفة القابلة للاسترجاع — الأحدث حذفاً الأول.
  // نفس شكل السجل: { expense, deletedAt }. الواجهة بتعرضها في قسم
  // «مصاريف محذوفة» عشان «رجّع» يبقى متاح في أي وقت، مش في شريط
  // الحذف اللي بيختفي بعد ثواني.
  deletedExpensesList() {
    if (!Array.isArray(this.state.deletedExpenses)) return [];
    return this.state.deletedExpenses
      .filter((d) => d && d.expense && d.expense.id)
      .slice()
      .sort((a, b) => String(b.deletedAt || "").localeCompare(String(a.deletedAt || "")))
      .map((d) => ({ expense: Object.assign({}, d.expense), deletedAt: d.deletedAt || null }));
  },

  addObligation(data) {
    if (!this.canEdit("bills")) return null; // صلاحيات (0035)
    // المعرف فريد دائماً (وقت + عشوائي) — بدونه تتصادم معرفات الالتزامات
    // المضافة في نفس الميلي ثانية، فيلغي/يعدّل byId الالتزام الخطأ.
    const o = Object.assign({ id: "ob-" + Date.now() + "-" + Math.floor(Math.random() * 100000), status: "due" }, data);
    this.state.obligations.push(o);
    this.logChange("bills", `التزام جديد: ${o.name || "بلا اسم"} بمبلغ ${o.amount || 0}`);
    this.save();
    return o;
  },

  updateObligation(id, patch) {
    if (!this.canEdit("bills")) return null; // صلاحيات (0035)
    const o = this.byId(id);
    if (!o) return null;
    const paidChanged = (o.kind === "installment" || o.kind === "school") && typeof patch.paid === "number" && patch.paid !== o.paid;
    Object.assign(o, patch);
    if (paidChanged) {
      o.progress = this.planProgress(o);
      if (o.paid >= o.total) o.status = "paid";
      else if (o.status === "paid") o.status = "due";
    }
    this.save();
    return o;
  },

  deleteObligation(id) {
    if (!this.canEdit("bills")) return false; // صلاحيات (0035)
    const o = this.byId(id);
    // حذف/إغلاق قسط مبكراً يحرّر مبلغه الشهري (قرار 6)؛
    // والمتخطَّى/المتأخر لا يحرّر شيئاً — والقسط المكتمل
    // له سجل محرر أصلاً (بلا سجل ثانٍ).
    if (o && (o.kind === "installment" || o.kind === "school") && o.status === "due") this.createFreedEntry(o, "deleted");
    this.state.obligations = this.state.obligations.filter((x) => x.id !== id);
    this.state.dashboardUpcoming = this.state.dashboardUpcoming.filter((x) => x !== id);
    this.save();
  },

  togglePaid(id) {
    if (!this.canEdit("bills")) return null; // صلاحيات (0035)
    const o = this.byId(id);
    if (!o) return null;
    if (o.status === "paid") {
      o.status = "due";
      if (o.kind === "installment" || o.kind === "school") {
        o.paid = Math.max(0, o.paid - 1);
        o.progress = this.planProgress(o);
        // إلغاء تسجيل آخر دفعة يلغي المبلغ المحرر إن كان بلا تخصيص بعد
        // (القسط لم يعد مكتملاً).
        if (o.paid < o.total) {
          const f = this.state.freed.find((x) => x.obligationId === o.id && x.status === "unallocated");
          if (f) this.state.freed = this.state.freed.filter((x) => x.id !== f.id);
        }
      }
    } else {
      if (o.kind === "installment" || o.kind === "school") {
        o.paid = Math.min(o.total, o.paid + 1);
        o.progress = this.planProgress(o);
        if (o.paid >= o.total) {
          o.status = "paid";
          // تسجيل آخر دفعة يحرّر المبلغ الشهري (قرار 1).
          this.createFreedEntry(o, null);
        }
      } else {
        o.status = "paid";
      }
    }
    this.save();
    return o;
  },

  // ---------- التجديد التلقائي + الترحيل (P2-14) ----------
  // التخطي: مرة واحدة فقط (هذا الشهر) — الحالة «متخطَّى» تُستثنى من
  // التذكيرات والتأخير، والدورة التالية تستأنف تلقائياً.
  // المبلغ المتخطَّى لا يُرحَّل (التخطي إيقاف صريح لهذا الشهر فقط).
  skipObligation(id) {
    const o = this.byId(id);
    if (!o || !RENEWABLE_KINDS.includes(o.kind) || o.status === "paid" || o.status === "skipped") return false;
    o.status = "skipped";
    this.save();
    return true;
  },

  // إيقاف/تفعيل التجديد التلقائي (الإيقاف الدائم — منفصل عن التخطي).
  setAutoRenew(id, on) {
    const o = this.byId(id);
    if (!o || !RENEWABLE_KINDS.includes(o.kind)) return false;
    o.autoRenew = !!on;
    this.save();
    return true;
  },

  // سجل دورات الالتزام (الأحدث أولاً).
  renewalsFor(id) {
    const o = this.byId(id);
    if (!o || !Array.isArray(o.renewals)) return [];
    return o.renewals.slice().reverse();
  },

  // التجديد التلقائي: عند أول فتح في/بعد اليوم الأول من شهر جديد،
  // كل التزام متجدد انتهت دورته (شهر دورته قبل الشهر الحالي) تُغلق
  // دورته في السجل (مدفوع/متخطَّى/مرحَّل) وتُنشأ دورة جديدة في
  // الشهر الحالي (نفس اليوم، بتاريخ الشهر الحالي)؛ والمبلغ غير
  // المسدد يُرحَّل كمستحق إضافي. بلا مهمة خلفية.
  maybeRenew(today) {
    const t = today || new Date();
    const cur = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0");
    let renewed = 0;
    for (const o of this.state.obligations) {
      if (!RENEWABLE_KINDS.includes(o.kind)) continue;
      if (o.autoRenew === false) continue;
      const due = parseDue(o.due);
      if (!due) continue;
      let cyc = o.cycleMonth || (due.getFullYear() + "-" + String(due.getMonth() + 1).padStart(2, "0"));
      if (cyc >= cur) continue;
      if (!Array.isArray(o.renewals)) o.renewals = [];
      // لحاق بالأشهر الفائتة (P2-14 إصلاح): دورة لكل شهر فائت،
      // والترحيل يتراكم — ففتح متأخر شهرين لا يسقط الشهر الوسط.
      while (cyc < cur) {
        const status = o.status === "paid" ? "paid" : o.status === "skipped" ? "skipped" : "rolled";
        o.renewals.push({ month: cyc, amount: this.obligationAmount(o), status });
        const carry = (o.status === "paid" || o.status === "skipped") ? 0 : this.obligationAmount(o);
        const [y, m] = cyc.split("-").map(Number);
        const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
        const lastDay = new Date(ny, nm, 0).getDate();
        const nd = new Date(ny, nm - 1, Math.min(due.getDate(), lastDay));
        o.due = fmtDay(nd);
        o.cycleMonth = ny + "-" + String(nm).padStart(2, "0");
        o.status = "due";
        o.rolledOver = carry;
        cyc = o.cycleMonth;
      }
      renewed++;
    }
    if (renewed) this.save();
    return renewed;
  },

  setRole(role) {
    this.state.role = role;
    this.save();
  },

  // ---------- مصفوفة الصلاحيات (0035) ----------
  permAreas() { return PERM_AREAS.map((a) => Object.assign({}, a)); },

  // المصفوفة المحفوظة مدموجة على الافتراضي — أي دور أو منطقة ناقصة تاخد الافتراضي.
  permissions() {
    const saved = this.state.permissions && typeof this.state.permissions === "object" ? this.state.permissions : {};
    const out = defaultPermissions();
    PERM_ROLES.forEach((role) => {
      const row = saved[role];
      if (!row || typeof row !== "object") return;
      PERM_AREAS.forEach((a) => { if (typeof row[a.id] === "boolean") out[role][a.id] = row[a.id]; });
    });
    // الأب دايمًا بيعدّل كل حاجة — مايقفلش الحساب الأساسي على نفسه.
    PERM_AREAS.forEach((a) => { out.father[a.id] = true; });
    return out;
  },

  // الدور اللي بيستخدم التطبيق دلوقتي: الحساب النشط، وإلا الدور المختار.
  currentRole() {
    const m = this.currentMemberObj();
    return (m && m.role) || this.state.role || "father";
  },

  // هل الدور الحالي مسموح له يعدّل المنطقة دي؟
  canEdit(area) {
    const row = this.permissions()[this.currentRole()];
    return !!(row && row[area]);
  },

  // تعديل المصفوفة من حساب الأب فقط؛ أي دور تاني للعرض فقط.
  setPermission(role, area, can) {
    if (this.currentRole() !== "father") return this.permissions();
    if (PERM_ROLES.indexOf(role) === -1 || role === "father") return this.permissions();
    if (!PERM_AREAS.some((a) => a.id === area)) return this.permissions();
    const p = this.permissions();
    p[role][area] = !!can;
    this.state.permissions = p;
    const roleLabels = { father: "الأب", mother: "الأم", kids: "الأولاد" };
    const areaLabel = (PERM_AREAS.find((a) => a.id === area) || {}).label || area;
    this.logChange("settings", `الصلاحيات: ${roleLabels[role] || role} — ${areaLabel}: ${can ? "تعديل" : "عرض فقط"}`);
    this.save();
    return p;
  },

  // أسماء الأقسام اللي الدور بيعدّلها — للنص المختصر في الشاشة.
  editAreasFor(role) {
    const row = this.permissions()[role] || {};
    return PERM_AREAS.filter((a) => row[a.id]).map((a) => a.label);
  },

  // ---------- سجل التغييرات (0036): مين عدّل إيه وامتى ----------
  changeLog() { return Array.isArray(this.state.changeLog) ? this.state.changeLog : []; },

  // بيسجل تغيير باسم الحساب النشط — من غير save (كل عملية بتعمل save بعدها).
  logChange(area, text) {
    if (!Array.isArray(this.state.changeLog)) this.state.changeLog = [];
    const m = this.currentMemberObj();
    const entry = {
      id: "chg-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
      at: new Date().toISOString(),
      memberId: m ? m.id : null,
      memberName: m ? m.name : "",
      role: this.currentRole(),
      area,
      text: String(text || "").trim()
    };
    this.state.changeLog.unshift(entry);
    if (this.state.changeLog.length > 50) this.state.changeLog = this.state.changeLog.slice(0, 50);
    return entry;
  },

  recentChanges(n) { return this.changeLog().slice(0, Math.max(0, Math.floor(n) || 5)); },

  // تصدير السجل CSV (0038) — بنفس أسلوب تصدير البيانات (BOM عشان Excel عربي).
  changeLogCsv() {
    const roleLabels = { father: "الأب", mother: "الأم", kids: "الأولاد" };
    const areaLabels = { expenses: "مصروفات", bills: "فواتير", budgets: "ميزانيات", goals: "أهداف", settings: "صلاحيات" };
    const cell = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const rows = [["التاريخ", "الفرد", "الدور", "القسم", "التغيير"]];
    this.changeLog().forEach((c) => {
      rows.push([
        c.at ? String(c.at).slice(0, 16).replace("T", " ") : "",
        c.memberName || "",
        roleLabels[c.role] || c.role || "",
        areaLabels[c.area] || c.area || "",
        c.text || ""
      ]);
    });
    return "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  },

  // مسح السجل: بيفضل سطر واحد بيقول إن السجل اتمسح (أثر واضح).
  // كل صف بيتشال بياخد بصمة حذف في syncDeleted — من غيرها السحب بيرجّعه
  // تاني في أول مزامنة، والسجل يفضل موجود على الأجهزة التانية للأبد.
  clearChangeLog() {
    const removed = Array.isArray(this.state.changeLog) ? this.state.changeLog.slice() : [];
    if (!Array.isArray(this.state.syncDeleted)) this.state.syncDeleted = [];
    const stamp = new Date().toISOString();
    removed.forEach((c) => {
      if (!c || !c.id) return;
      this.state.syncDeleted.push({ table: "change_log", id: c.id, updatedAt: stamp });
    });
    this.state.changeLog = [];
    this.logChange("settings", "تم مسح سجل التغييرات");
    this.save();
    return this.changeLog();
  },

  // رؤية الدور: ما الذي يراه كل دور؟ (تُحسب من الصلاحية — الدور يحددها افتراضياً)
  roleView(role) {
    const r = role || this.state.role;
    const perm = r === "kids" ? "envelope" : r === "mother" ? "shared" : "all";
    return this.viewForPermission(perm, r);
  },

  // الرؤية حسب الصلاحية: all (الكل) / shared (المشترك فقط) / envelope (الظرف فقط).
  viewForPermission(permission, role) {
    if (permission === "envelope") {
      return { role: role || "kids", label: "الأولاد", note: "ترى ظرف مصروفك فقط — لا التزامات البيت ولا ديونه", envelope: this.state.kidsEnvelope };
    }
    if (permission === "shared") {
      const shared = this.state.obligations.filter((o) => !o.private);
      const hidden = this.state.obligations.filter((o) => o.private);
      return { role: role || "mother", label: "الأم", note: "ترى المشترك فقط — الديون الخاصة بالأب مخفية", obligations: shared, hiddenCount: hidden.length };
    }
    return { role: role || "father", label: "الأب", note: "ترى كل شيء — كل الالتزامات والديون", obligations: this.state.obligations, hiddenCount: 0 };
  },

  // ---------- حسابات أفراد الأسرة (P2-13 — ملفات محلية) ----------
  members() { return this.state.members; },
  memberById(id) { return this.state.members.find((m) => m.id === id) || null; },
  currentMemberObj() { return this.memberById(this.state.currentMember) || this.state.members[0]; },

  // تبديل الحساب النشط (يضبط الدور معه).
  setMember(id) {
    const m = this.memberById(id);
    if (!m) return null;
    this.state.currentMember = m.id;
    this.state.role = m.role;
    this.save();
    return m;
  },

  addMember(data) {
    const role = data.role || "kids";
    const m = Object.assign({
      id: "mem-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      name: "",
      role,
      permission: role === "father" ? "all" : role === "mother" ? "shared" : "envelope",
      income: 0,
      allowanceWeekly: 0,
      note: ""
    }, data);
    if (m.role === "father") m.permission = "all";
    this.state.members.push(m);
    this.save();
    return m;
  },

  updateMember(id, patch) {
    const m = this.memberById(id);
    if (!m) return null;
    Object.assign(m, patch);
    if (m.role === "father") m.permission = "all";
    this.save();
    return m;
  },

  // لا حذف لحساب الأب ولا للحساب النشط حالياً.
  deleteMember(id) {
    if (id === "father" || id === this.state.currentMember) return false;
    const before = this.state.members.length;
    this.state.members = this.state.members.filter((m) => m.id !== id);
    if (this.state.members.length === before) return false;
    this.save();
    return true;
  },

  // مصروفات فرد في الشهر الحالي (المشتريات = المصاريف المسجلة).
  memberExpenses(memberId, today) {
    const t = today || new Date();
    return this.state.expenses.filter((e) => {
      if ((e.owner || "father") !== memberId) return false;
      const d = new Date(e.date + "T00:00:00");
      return d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear();
    });
  },

  // إجماليات كل فرد + إجمالي العائلة (دخل/مصروف/متبقي).
  memberTotals(today) {
    const per = this.state.members.map((m) => {
      const spent = this.memberExpenses(m.id, today).reduce((a, e) => a + e.amount, 0);
      const income = m.income || 0;
      return { member: m, income, spent, remaining: income - spent };
    });
    const family = {
      income: per.reduce((a, p) => a + p.income, 0),
      spent: per.reduce((a, p) => a + p.spent, 0),
      remaining: 0
    };
    family.remaining = family.income - family.spent;
    return { per, family };
  },

  // رؤية حساب بعينه حسب صلاحيته.
  memberView(memberId) {
    const m = this.memberById(memberId);
    if (!m) return null;
    return this.viewForPermission(m.permission, m.role);
  },

  // ---------- ميزانيات بحدود (P2-9 — حدود شهرية لكل تصنيف) ----------
  budgetFor(category) { return (this.state.budgets || {})[category] || 0; },

  // مصروف التصنيف في الشهر الحالي (كل الأفراد — الميزانية عائلية).
  spentInCategory(category, today) {
    const t = today || new Date();
    return this.state.expenses.filter((e) => {
      if (e.category !== category) return false;
      const d = new Date(e.date + "T00:00:00");
      return d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear();
    }).reduce((a, e) => a + e.amount, 0);
  },

  // حالة الحد: none (بلا حد) / ok / near (≥ عتبة التحذير من الإعدادات) / over (≥100%).
  budgetStatus(category, today) {
    const limit = this.budgetFor(category);
    const spent = this.spentInCategory(category, today);
    if (!limit) return { category, limit: 0, spent, pct: 0, state: "none" };
    const pct = Math.round((spent / limit) * 100);
    const warn = this.settings().budgetWarnPct || 80;
    const state = pct >= 100 ? "over" : pct >= warn ? "near" : "ok";
    return { category, limit, spent, pct, state };
  },

  budgets(today) {
    return this.state.quickAdd.categories.map((c) => this.budgetStatus(c, today));
  },

  budgetAlerts(today) {
    return this.budgets(today).filter((b) => b.state === "near" || b.state === "over");
  },

  setBudget(category, limit) {
    if (!this.canEdit("budgets")) return null; // صلاحيات (0035)
    if (!this.state.budgets) this.state.budgets = {};
    this.state.budgets[category] = Math.max(0, Math.floor(limit) || 0);
    this.logChange("budgets", `حد ميزانية ${category}: ${this.state.budgets[category]}`);
    this.save();
    return this.state.budgets[category];
  },

  // ---------- الميزانية المشتركة (P3-1 — وعاء واحد + نصيب كل فرد) ----------
  sharedBudget() { return this.state.sharedBudget || { total: 0, allocations: {} }; },

  sharedTotal() { return Math.max(0, Math.floor(this.sharedBudget().total) || 0); },

  allocationFor(memberId) {
    const a = this.sharedBudget().allocations || {};
    return Math.max(0, Math.floor(a[memberId]) || 0);
  },

  sharedAllocated() {
    const a = this.sharedBudget().allocations || {};
    return Object.keys(a).reduce((s, k) => s + Math.max(0, Math.floor(a[k]) || 0), 0);
  },

  sharedUnallocated() { return Math.max(0, this.sharedTotal() - this.sharedAllocated()); },

  setSharedTotal(n) {
    if (!this.state.sharedBudget) this.state.sharedBudget = { total: 0, allocations: {} };
    this.state.sharedBudget.total = Math.max(0, Math.floor(n) || 0);
    this.save();
    return this.state.sharedBudget.total;
  },

  // النصيب لا يتعدى المتاح: الإجمالي ناقص أنصبة الآخرين.
  setAllocation(memberId, n) {
    if (!this.canEdit("budgets")) return null; // صلاحيات (0035)
    if (!this.state.sharedBudget) this.state.sharedBudget = { total: 0, allocations: {} };
    if (!this.state.sharedBudget.allocations) this.state.sharedBudget.allocations = {};
    const a = this.state.sharedBudget.allocations;
    const others = Object.keys(a)
      .filter((k) => k !== memberId)
      .reduce((s, k) => s + Math.max(0, Math.floor(a[k]) || 0), 0);
    const cap = Math.max(0, this.sharedTotal() - others);
    const v = Math.min(cap, Math.max(0, Math.floor(n) || 0));
    a[memberId] = v;
    this.save();
    return v;
  },

  // صف لكل فرد: نصيبه، مصروفه الشهر، المتبقي، الحالة (ok/near/over/none).
  sharedRows(today) {
    const warn = this.settings().budgetWarnPct || 80;
    return this.state.members.map((m) => {
      const share = this.allocationFor(m.id);
      const spent = this.memberExpenses(m.id, today).reduce((x, e) => x + e.amount, 0);
      const pct = share ? Math.round((spent / share) * 100) : 0;
      const state = !share ? "none" : pct >= 100 ? "over" : pct >= warn ? "near" : "ok";
      return { member: m, share, spent, remaining: share - spent, pct, state };
    });
  },

  sharedSummary(today) {
    const rows = this.sharedRows(today);
    const spent = rows.reduce((x, r) => x + r.spent, 0);
    const allocated = this.sharedAllocated();
    return { total: this.sharedTotal(), allocated, unallocated: this.sharedUnallocated(), spent, remaining: allocated - spent, rows };
  },

  // ---------- أهداف ادخار (P2-10 — تخصيص محلي فقط) ----------
  goals() { return this.state.goals || []; },

  goalById(id) { return this.goals().find((g) => g.id === id) || null; },

  goalProgress(g) {
    if (!g) return { pct: 0, complete: false };
    const target = g.target || 0;
    if (!target) return { pct: 0, complete: false };
    const pct = Math.round((g.saved / target) * 100);
    return { pct, complete: g.saved >= target };
  },

  addGoal(data) {
    if (!this.canEdit("goals")) return null; // صلاحيات (0035)
    const g = {
      id: "goal-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      name: (data.name || "هدف جديد").trim(),
      target: Math.max(0, Math.floor(data.target) || 0),
      saved: Math.max(0, Math.floor(data.saved) || 0),
      targetDate: (data.targetDate || "").trim(),
      note: (data.note || "").trim()
    };
    this.state.goals.push(g);
    this.logChange("goals", `هدف جديد: ${g.name} بمبلغ ${g.target}`);
    this.save();
    return g;
  },

  updateGoal(id, patch) {
    if (!this.canEdit("goals")) return null; // صلاحيات (0035)
    const g = this.goalById(id);
    if (!g) return null;
    if (patch.name !== undefined) g.name = String(patch.name).trim() || g.name;
    if (patch.target !== undefined) g.target = Math.max(0, Math.floor(patch.target) || 0);
    if (patch.saved !== undefined) g.saved = Math.max(0, Math.floor(patch.saved) || 0);
    if (patch.targetDate !== undefined) g.targetDate = String(patch.targetDate).trim();
    if (patch.note !== undefined) g.note = String(patch.note).trim();
    this.save();
    return g;
  },

  deleteGoal(id) {
    if (!this.canEdit("goals")) return false; // صلاحيات (0035)
    const before = this.goals().length;
    this.state.goals = this.goals().filter((g) => g.id !== id);
    this.save();
    return this.goals().length < before;
  },

  // إضافة مبلغ للهدف (تخصيص فقط — لا تخصم من المتاح ولا تحوّل فلوس فعلياً).
  addToGoal(id, amount) {
    if (!this.canEdit("goals")) return null; // صلاحيات (0035)
    const g = this.goalById(id);
    if (!g) return null;
    const v = Math.max(0, Math.floor(amount) || 0);
    g.saved += v;
    this.save();
    return g;
  },

  // ---------- تتبع الذهب (P2-7 — أصل منفصل، سعر يدوي) ----------
  goldPrices() { return (this.state.gold && this.state.gold.prices) || {}; },

  goldPrice(karat) { return this.goldPrices()[String(karat)] || 0; },

  setGoldPrice(karat, price) {
    if (!this.state.gold) this.state.gold = { prices: {}, items: [], transactions: [] };
    if (!this.state.gold.prices) this.state.gold.prices = {};
    this.state.gold.prices[String(karat)] = Math.max(0, Math.floor(price) || 0);
    this.save();
    return this.state.gold.prices[String(karat)];
  },

  goldItems() { return (this.state.gold && this.state.gold.items) || []; },

  goldItemById(id) { return this.goldItems().find((g) => g.id === id) || null; },

  goldItemValue(item) {
    if (!item) return 0;
    return (item.grams || 0) * this.goldPrice(item.karat);
  },

  goldTotal() { return this.goldItems().reduce((a, g) => a + this.goldItemValue(g), 0); },

  // ---------- ملخص المدخرات (P3-3): ذهب + محافظ + أهداف ادخار ----------
  savingsSummary() {
    const gold = this.goldTotal();
    const wallets = (this.state.wallets || []).reduce((a, w) => a + Math.max(0, Math.floor(w.balance || 0)), 0);
    const goals = this.goals().reduce((a, g) => a + Math.max(0, Math.floor(g.saved || 0)), 0);
    const total = gold + wallets + goals;
    const target = Math.max(0, Math.floor((this.state.savingsTarget || 0)) || 0);
    return { gold, wallets, goals, total, target, pct: target ? Math.round((total / target) * 100) : 0, remaining: Math.max(0, target - total) };
  },

  setSavingsTarget(n) {
    this.state.savingsTarget = Math.max(0, Math.floor(n) || 0);
    this.save();
    return this.state.savingsTarget;
  },

  addGoldItem(data) {
    const g = {
      id: "gold-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      name: (data.name || "ذهب").trim(),
      karat: [18, 21, 24].includes(Number(data.karat)) ? Number(data.karat) : 21,
      grams: Math.max(0, Number(data.grams) || 0),
      note: (data.note || "").trim()
    };
    this.goldItems().push(g);
    this.save();
    return g;
  },

  updateGoldItem(id, patch) {
    const g = this.goldItemById(id);
    if (!g) return null;
    if (patch.name !== undefined) g.name = String(patch.name).trim() || g.name;
    if (patch.karat !== undefined && [18, 21, 24].includes(Number(patch.karat))) g.karat = Number(patch.karat);
    if (patch.grams !== undefined) g.grams = Math.max(0, Number(patch.grams) || 0);
    if (patch.note !== undefined) g.note = String(patch.note).trim();
    this.save();
    return g;
  },

  deleteGoldItem(id) {
    const before = this.goldItems().length;
    this.state.gold.items = this.goldItems().filter((g) => g.id !== id);
    this.save();
    return this.goldItems().length < before;
  },

  goldTransactions() { return (this.state.gold && this.state.gold.transactions) || []; },

  // شراء: يسجّل عملية شراء ويضيف الجرامات للمخزون (قطعة بنفس الاسم والعيار تكبر).
  buyGold(data) {
    const karat = [18, 21, 24].includes(Number(data.karat)) ? Number(data.karat) : 21;
    const grams = Math.max(0, Number(data.grams) || 0);
    if (grams <= 0) return null;
    const name = (data.name || "ذهب").trim();
    const price = Math.max(0, Math.floor(data.price) || 0);
    const tx = {
      id: "gold-tx-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      type: "buy", name, karat, grams, price,
      date: (data.date || "").trim() || new Date().toISOString().slice(0, 10)
    };
    this.goldTransactions().push(tx);
    const existing = this.goldItems().find((g) => g.name === name && g.karat === karat);
    if (existing) existing.grams += grams;
    else this.goldItems().push({ id: "gold-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8), name, karat, grams, note: "" });
    this.save();
    return tx;
  },

  // بيع: يسجّل عملية بيع ويخصم الجرامات من القطعة (ترفض لو الجرامات أكبر من المملوك).
  sellGold(itemId, grams, price, date) {
    const item = this.goldItemById(itemId);
    if (!item) return null;
    const g = Math.max(0, Number(grams) || 0);
    if (g <= 0 || g > item.grams) return false;
    const tx = {
      id: "gold-tx-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      type: "sell", name: item.name, karat: item.karat, grams: g,
      price: Math.max(0, Math.floor(price) || 0),
      date: (date || "").trim() || new Date().toISOString().slice(0, 10)
    };
    this.goldTransactions().push(tx);
    item.grams -= g;
    if (item.grams <= 0) this.state.gold.items = this.goldItems().filter((x) => x.id !== itemId);
    this.save();
    return tx;
  },

  // ---------- التقاط رسائل SMS البنكية (P2-6) ----------
  smsLog() { return this.state.smsLog || []; },

  // تسجيل رسالة محللة (محفوظ = false حتى يحفظ المستخدم المصروف منها).
  logSms(entry) {
    const e = {
      id: "sms-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      text: String(entry.text || "").trim(),
      amount: Math.max(0, Math.floor(entry.amount) || 0),
      merchant: String(entry.merchant || "").trim(),
      category: entry.category || null,
      bank: entry.bank || null,
      date: entry.dateISO || isoDay(new Date()),
      createdAt: isoDay(new Date()),
      saved: false,
      expenseId: null
    };
    this.smsLog().push(e);
    this.save();
    return e;
  },

  // نفس النص لُصق اليوم؟ (تحذير فقط — لا يمنع الحفظ.)
  smsDuplicateToday(text) {
    const norm = String(text || "").trim().replace(/\s+/g, " ");
    if (!norm) return false;
    const today = isoDay(new Date());
    return this.smsLog().some((e) => e.createdAt === today && String(e.text || "").trim().replace(/\s+/g, " ") === norm);
  },

  markSmsSaved(id, expenseId) {
    const e = this.smsLog().find((x) => x.id === id);
    if (!e) return null;
    e.saved = true;
    e.expenseId = expenseId || null;
    this.save();
    return e;
  },

  // حذف قيد من السجل فقط — المصروف نفسه باقٍ (قرار نهائي).
  deleteSmsLog(id) {
    const before = this.smsLog().length;
    this.state.smsLog = this.smsLog().filter((e) => e.id !== id);
    this.save();
    return this.smsLog().length < before;
  },

  // ---------- قفل PIN + نسخ احتياطي (P2-18 — محلي فقط) ----------
  // تجزئة بسيطة متزامنة للـ PIN (ليست تشفيراً — القفل بوابة واجهة محلية
  // فقط، والبيانات في localStorage تبقى مقروءة؛ يُذكر صراحة في الواجهة).
  pinHash(pin) {
    const s = String(pin || "");
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return "pin-" + h.toString(36);
  },

  pinSet() { return !!(this.state.security && this.state.security.pinHash); },

  setPin(pin) {
    if (!/^\d{4}$/.test(String(pin || ""))) return false;
    if (!this.state.security) this.state.security = { pinHash: null, pinFailures: 0, pinLockedUntil: 0, lastBackupAt: null };
    this.state.security.pinHash = this.pinHash(pin);
    this.state.security.pinFailures = 0;
    this.state.security.pinLockedUntil = 0;
    this.save();
    return true;
  },

  verifyPin(pin) {
    if (!this.pinSet()) return true;
    if (this.pinWaitSeconds() > 0) return false;
    if (this.pinHash(pin) === this.state.security.pinHash) {
      this.state.security.pinFailures = 0;
      this.save();
      return true;
    }
    this.state.security.pinFailures = (this.state.security.pinFailures || 0) + 1;
    if (this.state.security.pinFailures >= 3) {
      this.state.security.pinLockedUntil = Date.now() + 30000;
      this.state.security.pinFailures = 0;
    }
    this.save();
    return false;
  },

  // ثواني الانتظار المتبقية بعد 3 محاولات خاطئة (0 = بلا انتظار).
  pinWaitSeconds() {
    const until = (this.state.security && this.state.security.pinLockedUntil) || 0;
    return Math.max(0, Math.ceil((until - Date.now()) / 1000));
  },

  clearPin() {
    if (!this.state.security) return;
    this.state.security.pinHash = null;
    this.state.security.pinFailures = 0;
    this.state.security.pinLockedUntil = 0;
    this.save();
  },

  // تصدير كل البيانات كـ JSON (نص — التنزيل ملفاً يتم في الواجهة).
  exportData() {
    return JSON.stringify({ app: "مصاريف العيلة والفواتير", version: this.state.version || 1, exportedAt: new Date().toISOString(), data: this.state }, null, 2);
  },

  // استعادة من ملف: تستبدل كل البيانات الحالية (تأكيد بخطوتين في الواجهة).
  importData(json) {
    let parsed;
    try { parsed = JSON.parse(json); } catch (e) { return false; }
    const d = parsed && parsed.data ? parsed.data : parsed;
    if (!d || typeof d !== "object" || !Array.isArray(d.expenses) || !Array.isArray(d.obligations)) return false;
    this.state = d;
    this.save();
    // في وضع التجريبي: load() تسحب بيانات المستخدم وتستبدل نسخة التجريبي — ممنوع.
    if (!this.demo) this.load();
    return true;
  },

  // ---------- مقارنة شهر بشهر + متوسط يومي (0030) ----------
  monthCompare(mKey) {
    const cur = this.expenseTotals(this.filterExpenses({ month: mKey }));
    const parts = String(mKey).split("-");
    const d = new Date(Number(parts[0]), Number(parts[1]) - 2, 1);
    const prevKey = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    const prev = this.expenseTotals(this.filterExpenses({ month: prevKey }));
    const diff = cur.total - prev.total;
    const pct = prev.total > 0 ? Math.round((diff / prev.total) * 100) : null;
    return { key: mKey, total: cur.total, count: cur.count, prevKey, prevTotal: prev.total, prevCount: prev.count, diff, pct };
  },

  // متوسط الصرف اليومي وأعلى يوم صرف في الشهر (الشهر الحالي بيتحسب لحد النهارده).
  monthDailyStats(mKey, today) {
    const t = today || new Date();
    const list = this.filterExpenses({ month: mKey });
    const parts = String(mKey).split("-");
    const y = Number(parts[0]), m = Number(parts[1]) - 1;
    const lastDay = new Date(y, m + 1, 0).getDate();
    const curKey = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0");
    const days = mKey === curKey ? Math.max(1, t.getDate()) : lastDay;
    const byDay = {};
    list.forEach((e) => { byDay[e.date] = (byDay[e.date] || 0) + (Number(e.amount) || 0); });
    let topDay = null, topTotal = 0;
    Object.keys(byDay).forEach((k) => { if (byDay[k] > topTotal) { topTotal = byDay[k]; topDay = k; } });
    const total = list.reduce((a, e) => a + (Number(e.amount) || 0), 0);
    return { days, total, avg: total / days, topDay, topTotal };
  },

  // ---------- دمج نسخة احتياطية بدون تكرار (0029) ----------
  _sigExpense(e) { return [e.date || "", e.amount || 0, e.category || "", e.owner || "", e.walletId || ""].join("|"); },
  _sigObligation(o) { return [o.name || "", o.amount || 0, o.due || "", o.kind || "", o.cycle || ""].join("|"); },
  _sigGoal(g) { return [g.name || "", g.target || 0, g.due || ""].join("|"); },
  _sigWallet(w) { return [w.name || "", w.kind || ""].join("|"); },

  // معاينة الدمج: كام صف جديد وكام مكرر — من غير أي تعديل على البيانات.
  previewMerge(json) {
    let parsed;
    try { parsed = JSON.parse(json); } catch (e) { return null; }
    const d = parsed && parsed.data ? parsed.data : parsed;
    if (!d || typeof d !== "object" || !Array.isArray(d.expenses) || !Array.isArray(d.obligations)) return null;
    const out = {};
    const plan = (key, sig) => {
      const mine = Array.isArray(this.state[key]) ? this.state[key] : [];
      const ids = new Set(mine.map((x) => x && x.id).filter(Boolean));
      const sigs = new Set(mine.map((x) => sig(x || {})));
      const incoming = Array.isArray(d[key]) ? d[key] : [];
      const items = [];
      let dup = 0;
      incoming.forEach((x) => {
        if (!x || typeof x !== "object") return;
        const isDup = (x.id && ids.has(x.id)) || sigs.has(sig(x));
        if (isDup) { dup++; return; }
        items.push(x);
        if (x.id) ids.add(x.id);
        sigs.add(sig(x));
      });
      out[key] = { add: items.length, dup, items };
    };
    plan("expenses", (e) => this._sigExpense(e));
    plan("obligations", (o) => this._sigObligation(o));
    plan("goals", (g) => this._sigGoal(g));
    plan("wallets", (w) => this._sigWallet(w));
    return out;
  },

  // الدمج الفعلي: بيضيف الجديد بس، والموجود مش بيتلمس.
  mergeImport(json) {
    const p = this.previewMerge(json);
    if (!p) return null;
    Object.keys(p).forEach((key) => {
      if (!Array.isArray(this.state[key])) this.state[key] = [];
      p[key].items.forEach((x) => this.state[key].push(x));
    });
    this.save();
    const added = Object.keys(p).reduce((a, k) => a + p[k].add, 0);
    const dup = Object.keys(p).reduce((a, k) => a + p[k].dup, 0);
    return { added, dup, detail: p };
  },

  // كل البيانات في ملف CSV واحد (يفتح في Excel) — مصاريف + التزامات + أهداف + محافظ.
  exportAllCsv() {
    const cell = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const rows = [["النوع", "الاسم/التصنيف", "المبلغ", "التاريخ", "الحالة", "تفاصيل"]];
    (this.state.expenses || []).forEach((e) => {
      const w = this.walletById(e.walletId);
      rows.push(["مصروف", e.category || "", e.amount || 0, e.date || "", "", w ? w.name : ""]);
    });
    (this.state.obligations || []).forEach((o) => {
      rows.push(["التزام", o.name || "", this.obligationAmount(o), o.due || "", o.status === "paid" ? "مدفوع" : o.status === "skipped" ? "متخطى" : "متبقي", o.cycle ? "متكررة " + o.cycle : ""]);
    });
    this.goals().forEach((g) => rows.push(["هدف", g.name || "", g.target || 0, g.due || "", "", "مدخر " + (g.saved || 0)]));
    this.wallets().forEach((w) => rows.push(["محفظة", w.name || "", w.balance || 0, "", "", w.kind || ""]));
    return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\n");
  },

  markBackup() {
    if (!this.state.security) this.state.security = { pinHash: null, pinFailures: 0, pinLockedUntil: 0, lastBackupAt: null };
    this.state.security.lastBackupAt = new Date().toISOString();
    this.save();
    return this.state.security.lastBackupAt;
  },

  // تذكير النسخ الشهري: لا نسخة خلال آخر 30 يوماً.
  backupOverdue(now) {
    const last = this.state.security && this.state.security.lastBackupAt;
    if (!last) return true;
    const days = ((now || new Date()) - new Date(last)) / 86400000;
    return days >= 30;
  },

  // ---------- الإعدادات + التأهيل (P2-12) ----------
  settings() { return this.state.settings || JSON.parse(JSON.stringify(SEED.settings)); },

  // أسعار صرف ثابتة يدوية (0033) — بلا API وبلا إنترنت.
  rates() { const s = this.settings(); return Object.assign({}, s.rates || {}); },
  setRate(code, value) {
    const v = Math.round((Number(value) || 0) * 1000) / 1000;
    const rates = Object.assign({}, this.rates());
    if (v > 0) rates[code] = v; else delete rates[code];
    this.updateSettings({ rates });
    return this.rates();
  },
  // بيحوّل مبلغ بعملة أجنبية للعملة الأساسية بسعر يدوي — لو السعر مش متسجل بيرجع null.
  convertToBase(amount, code) {
    const r = this.rates()[code];
    if (!r) return null;
    return Math.round((Number(amount) || 0) * r * 100) / 100;
  },

  // كثافة العرض: مريح / مضغوط (0032)
  setDensity(d) {
    const v = d === "compact" ? "compact" : "cozy";
    this.updateSettings({ density: v });
    return v;
  },

  // الشكل: فاتح / غامق / حسب الجهاز (0031)
  setTheme(t) {
    const v = t === "dark" || t === "auto" ? t : "light";
    this.updateSettings({ theme: v });
    return v;
  },

  updateSettings(patch) {
    if (!this.state.settings) this.state.settings = JSON.parse(JSON.stringify(SEED.settings));
    const s = this.state.settings;
    if (patch.currency !== undefined && ["جنيه", "ر.س", "د.إ", "$"].includes(patch.currency)) s.currency = patch.currency;
    if (patch.language !== undefined && patch.language === "ar") s.language = "ar";
    if (patch.budgetWarnPct !== undefined) {
      const v = Math.round(Number(patch.budgetWarnPct));
      if (v >= 1 && v <= 100) s.budgetWarnPct = v;
    }
    if (patch.reminderDays !== undefined && Array.isArray(patch.reminderDays)) {
      const ds = patch.reminderDays.map((n) => Math.round(Number(n))).filter((n) => n >= 1 && n <= 30);
      if (ds.length) s.reminderDays = [...new Set(ds)].sort((a, b) => b - a);
    }
    if (patch.payday !== undefined) {
      const v = Math.round(Number(patch.payday));
      if (v >= 1 && v <= 31) s.payday = v;
    }
    if (patch.onboarded !== undefined) s.onboarded = !!patch.onboarded;
    if (patch.theme !== undefined && ["light", "dark", "auto"].includes(patch.theme)) s.theme = patch.theme;
    if (patch.density !== undefined && ["cozy", "compact"].includes(patch.density)) s.density = patch.density;
    if (patch.rates !== undefined && patch.rates && typeof patch.rates === "object") {
      const clean = {};
      ["USD", "SAR", "AED"].forEach((c) => {
        const v = Number(patch.rates[c]);
        if (isFinite(v) && v > 0 && v < 100000) clean[c] = Math.round(v * 1000) / 1000;
      });
      s.rates = clean;
    }
    if (patch.whatsappNumber !== undefined) s.whatsappNumber = String(patch.whatsappNumber).trim();
    if (patch.whatsappGroup !== undefined) s.whatsappGroup = String(patch.whatsappGroup).trim();
    this.save();
    return s;
  },

  setSalary(v) {
    const n = Math.max(0, Math.round(Number(v) || 0));
    this.state.salary = n;
    this.save();
    return n;
  },

  setReserved(v) {
    const n = Math.max(0, Math.round(Number(v) || 0));
    this.state.reserved = n;
    this.save();
    return n;
  },

  // إكمال التأهيل: يستبدل البيانات التجريبية كاملة ببيانات المستخدم
  // (راتب، التزامات، مصاريف، أعضاء، ميزانيات، أهداف، ذهب)؛
  // ويحتفظ بالقفل (PIN) وسجل الرسائل (ليست بيانات تجريبية).
  completeOnboarding(data) {
    const salary = Math.max(0, Math.round(Number(data.salary) || 0));
    if (salary <= 0) return false;
    const members = [
      { id: "father", name: (data.father || "أبو كريم").trim() || "أبو كريم", role: "father", permission: "all", income: salary, allowanceWeekly: 0 },
      { id: "mother", name: (data.mother || "أم كريم").trim() || "أم كريم", role: "mother", permission: "shared", income: 0, allowanceWeekly: 0 },
      { id: "kids", name: (data.kids || "سارة وكريم").trim() || "سارة وكريم", role: "kids", permission: "envelope", income: 0, allowanceWeekly: data.kidsAllowance || 300 }
    ];
    this.state.salary = salary;
    this.state.reserved = Math.max(0, Math.round(Number(data.reserved) || 0));
    this.state.obligations = [];
    this.state.expenses = [];
    this.state.members = members;
    this.state.currentMember = "father";
    this.state.budgets = {};
    this.state.goals = [];
    this.state.gold = { prices: { "21": 4000, "18": 3428, "24": 4571 }, items: [], transactions: [] };
    this.state.kidsEnvelope = { weekly: data.kidsAllowance || 300, note: "مصروف الأولاد الأسبوعي" };
    // المحافظ في التأهيل: 3 أرصدة اختيارية (قرار 6) — تُتخطى
    // فيرجع للتجريبي (2,000 / 6,000 / 2,650).
    const demoWallets = JSON.parse(JSON.stringify(SEED.wallets));
    const wb = Array.isArray(data.wallets) ? data.wallets : [];
    this.state.wallets = demoWallets.map((w, i) => ({ id: w.id, name: w.name, balance: Math.max(0, Math.floor(Number(wb[i]) || w.balance)) }));
    this.state.transfers = [];
    this.state.lastWalletId = "wallet-cash";
    this.state.lastMonth = { month: "—", total: 0 };
    this.updateSettings({ payday: data.payday || 25, onboarded: true });
    if (data.obligation) {
      const o = this.addObligation(data.obligation);
      if (o && o.kind === "installment") o.progress = this.planProgress(o);
    }
    this.save();
    return true;
  },

  // إعادة الضبط: تعيد البيانات التجريبية كاملة (بما فيها إلغاء PIN إن وُجد)؛
  // وتبقي التأهيل مكتملاً حتى لا يظهر المعالج من جديد بعد الضبط.
  resetToDemo() {
    this.state = JSON.parse(JSON.stringify(SEED));
    this.state.settings.onboarded = true;
    this.save();
    // في وضع التجريبي: load() تسحب بيانات المستخدم وتستبدل نسخة التجريبي — ممنوع.
    if (!this.demo) this.load();
    return true;
  }
};

// تحميل الحالة فوراً عند إدراج الملف (في المتصفح). في node تُحمَّل يدوياً.
if (typeof window !== "undefined") Store.load();


