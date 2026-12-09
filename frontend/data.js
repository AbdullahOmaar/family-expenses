// ============================================================
// مصاريف العيلة والفواتير — فيرجن 1 (فرونت شغال، بيانات لوكال)
// SEED: بيانات العرض الأولية. الأرقام المعتمدة (Decision A):
// - الراتب 25,000 / المحجوز 14,350 / المتاح الأسبوعي 2,400
// - الأقساط شهري 6,350 / متبقي 18,850؛ مدرسة 2/4 — 50% — متبقي 7,000
// - قاعدة «المتبقي» موحدة: بعد القسط الحالي.
// - الفواتير إجمالي 1,895 = مدفوع 275 + متبقي 1,620.
// أي رقم يتغير من هنا فقط (أو من إدارة الالتزامات داخل التطبيق،
// وهي تكتب في localStorage). لا أرقام مكتوبة في app.js.
// الالتزامات الإضافية (جمعية/دين/إيجار/ظرف الأولاد/الشهر الماضي)
// بيانات عرض تجريبية لاستكمال الأنواع السبعة — قابلة للتعديل والحذف.
// ============================================================

const SEED = {
  version: 1,
  title: "مصاريف العيلة والفواتير",
  month: "نوفمبر 2026",
  greeting: "أهلًا، أبو كريم",
  salary: 25000,
  reserved: 14350,
  weeklyBase: 2400,
  versionNote: "فيرجن 1 — فرونت شغال، بيانات لوكال",
  kidsEnvelope: { weekly: 300, note: "مصروف الأولاد الأسبوعي" },
  lastMonth: { month: "أكتوبر 2026", total: 13900 },
  role: "father",
  // حسابات أفراد الأسرة (P2-13 — ملفات محلية؛ بلا تسجيل دخول حقيقي حتى المزامنة).
  // الصلاحية: all (يرى الكل) / shared (المشترك فقط) / envelope (الظرف فقط).
  currentMember: "father",
  // الميزانية المشتركة (P3-1): وعاء شهري للعائلة + نصيب كل فرد من الوعاء.
  sharedBudget: { total: 20000, allocations: { father: 9000, mother: 6000, kids: 3000 } },
  // هدف المدخرات الكلي (P3-3): مبلغ مستهدف للمدخرات كلها (ذهب + محافظ + أهداف).
  savingsTarget: 80000,
  members: [
    { id: "father", name: "أبو كريم", role: "father", permission: "all", income: 25000, allowanceWeekly: 0, note: "الأب — يرى كل شيء ويدير الحسابات" },
    { id: "mother", name: "أم كريم", role: "mother", permission: "shared", income: 0, allowanceWeekly: 0, note: "الأم — ترى المشترك فقط" },
    { id: "kids", name: "سارة وكريم", role: "kids", permission: "envelope", income: 0, allowanceWeekly: 300, note: "الأولاد — ظرف المصروف فقط" },
  ],

  // الالتزامات السبعة ككائنات بحقولها الخاصة
  obligations: [
    // قسط (الإجمالي، الأقساط المتبقية، الجهة)
    { id: "fridge", kind: "installment", name: "قسط التلاجة", entity: "ValU", monthly: 1200, paid: 8, total: 12, progress: 66, due: "1 ديسمبر", status: "due", icon: "fridge", renewals: [] },
    { id: "mobile", kind: "installment", name: "قسط الموبايل", entity: "Contact", monthly: 900, paid: 3, total: 10, progress: 30, due: "10 ديسمبر", status: "due", icon: "phone", renewals: [] },
    { id: "washer", kind: "installment", name: "قسط الغسالة", entity: "محل", monthly: 750, paid: 11, total: 12, progress: 92, due: "3 ديسمبر", status: "due", icon: "washer", last: true, renewals: [] },
    // مدرسة (لكل طفل: قسط أول/ثانٍ، باص، يونيفورم)
    { id: "school", kind: "school", name: "قسط المدرسة", child: "سارة", term: "القسط الثاني", monthly: 3500, paid: 2, total: 4, progress: 50, due: "5 ديسمبر", status: "due", icon: "school", bus: "—", uniform: "—", renewals: [] },
    // فاتورة (دورية، الجهة)
    { id: "water", kind: "bill", name: "المياه", entity: "شركة المياه", amount: 120, due: "30 نوفمبر", status: "due", icon: "drop", autoRenew: true, cycleMonth: "2026-11", renewals: [], rolledOver: 0 },
    { id: "elec", kind: "bill", name: "الكهرباء", entity: "شركة الكهرباء", amount: 850, due: "28 نوفمبر", status: "due", icon: "bolt", autoRenew: true, cycleMonth: "2026-11", renewals: [], rolledOver: 0 },
    { id: "internet", kind: "bill", name: "الإنترنت", entity: "شركة الإنترنت", amount: 400, due: "2 ديسمبر", status: "due", icon: "wifi", autoRenew: true, cycleMonth: "2026-12", renewals: [], rolledOver: 0 },
    { id: "gas", kind: "bill", name: "الغاز", entity: "شركة الغاز", amount: 95, due: "مدفوعة", status: "paid", icon: "flame", renewals: [] },
    { id: "landline", kind: "bill", name: "التليفون الأرضي", entity: "شركة التليفون", amount: 180, due: "مدفوع", status: "paid", icon: "phone", renewals: [] },
    { id: "streaming", kind: "bill", name: "اشتراك منصة مشاهدة", entity: "المنصة", amount: 250, due: "يتجدد 5 ديسمبر", status: "due", icon: "play", autoRenew: true, cycleMonth: "2026-12", renewals: [], rolledOver: 0 },
    // اشتراك (تجديد، تنبيه قبل الخصم)
    { id: "club", kind: "subscription", name: "اشتراك النادي", entity: "النادي", amount: 600, due: "مدفوع", status: "paid", renewal: "شهري", alertBefore: true, icon: "flag", renewals: [] },
    // جمعية (دورك إمتى، قبضت ولا لسه، مبلغ الدور)
    // P2-17: الأعضاء بترتيب الأدوار + سجل القبض + سجل تبديل الأدوار.
    { id: "gamaya", kind: "gamaya", name: "جمعية العيلة", round: 2000, turn: "15 ديسمبر", received: false, due: "15 ديسمبر", status: "due", icon: "users", renewals: [],
      members: [
        { name: "أبو كريم", turn: 1 },
        { name: "عم محمد", turn: 2 },
        { name: "خال أحمد", turn: 3 },
        { name: "جارنا سعيد", turn: 4 },
        { name: "صاحبي محمود", turn: 5 }
      ],
      payouts: [], turnLog: [] },
    // دين/سلفة (لمين، إمتى السداد) — خاص بالأب، مخفي عن الأم
    { id: "debt1", kind: "debt", name: "سلفة", toWhom: "أخي", amount: 1500, repay: "10 ديسمبر", due: "10 ديسمبر", status: "due", private: true, icon: "wallet", renewals: [] },
    // إيجار
    { id: "rent", kind: "rent", name: "إيجار الشقة", amount: 3000, due: "1 ديسمبر", status: "due", icon: "home", autoRenew: true, cycleMonth: "2026-12", renewals: [], rolledOver: 0 }
  ],

  // مصاريف مسجلة من الإضافة السريعة: {id, amount, category, date: "YYYY-MM-DD"}
  expenses: [],

  // لوحة الشهر تعرض هؤلاء الأربعة (من الالتزامات، بحالتهم الحية)
  dashboardUpcoming: ["elec", "fridge", "school", "club"],

  quickAdd: {
    amount: 120,
    example: "صرفت 120 جنيه على القهوة",
    categories: ["أكل وشرب", "مواصلات", "بيت", "مدارس", "صحة", "ترفيه"],
    defaultCategory: "أكل وشرب"
  },
  // ميزانيات شهرية لكل تصنيف مصروف (P2-9 — حدود يدوية قابلة للتعديل؛ 0 = بلا حد).
  budgets: { "أكل وشرب": 2000, "مواصلات": 800, "بيت": 1500, "مدارس": 1000, "صحة": 500, "ترفيه": 600 },
  // أهداف ادخار (P2-10 — تخصيص محلي فقط؛ بيانات عرض قابلة للتعديل والحذف).
  goals: [
    { id: "goal-umrah", name: "عمرة", target: 50000, saved: 5000, targetDate: "يونيو 2027", note: "هدف تجريبي — قابل للتعديل والحذف" }
  ],
  // ذهب مملوك (P2-7 — سعر الجرام يدوي لكل عيار؛ بيانات عرض قابلة للتعديل والحذف).
  gold: {
    prices: { "21": 4000, "18": 3428, "24": 4571 },
    items: [
      { id: "gold-1", name: "غوايش", karat: 21, grams: 10, note: "ذهب تجريبي — قابل للتعديل والحذف" }
    ],
    transactions: [
      { id: "gold-tx-1", type: "buy", name: "غوايش", karat: 21, grams: 10, price: 4000, date: "2026-11-01" }
    ]
  },
  // سجل رسائل بنكية محللة (P2-6 — يبدأ فارغاً؛ القيد يُحفظ مع «محفوظ/لم يُحفظ»).
  smsLog: [],

  // مستحقات — فلوس مستحقة للعيلة (P2-16): {id, debtor, amount, received, receipts: [{amount, date}], due: "15 ديسمبر", date: "YYYY-MM-DD", status: "open"|"received"|"written-off"}
  receivables: [],

  // المصاريف الموسمية/السنوية (P2-15 — تبدأ فارغة؛ خطة تجريبية كانت
  // ستغيّر المتبقي والمتاح الأسبوعي في كل فحص قائم).
  // شكل الخطة: {id, name, target, saved, monthlyOverride, due: "1 سبتمبر",
  // template: "school"|"ramadan"|"eid-fitr"|"eid-adha"|"license"|"custom",
  // status: "active"|"done", createdMonth: "YYYY-MM", monthlyAtStart, completedAt}.
  seasonal: [],

  // سجل توصيل التذكيرات (P2-19 — بسيط داخل التطبيق).
  // شكل السجل: {id, kind: "reminder"|"weekly-summary", obligationId, obligationName,
  // channel: "whatsapp"|"notification"|"in_app", text, at: "ISO"}.
  // لـ wa.me يُسجَّل الضغط لا الإرسال المؤكد.
  deliveryLog: [],

  // طلبات مصروف الأولاد (P2-20 — تبدأ فارغة؛ طلب تجريبي كان
  // سيغيّر ظرف الأولاد في كل فحص قائم).
  // شكل الطلب: {id, memberId, memberName, amount, reason,
  // status: "pending"|"approved"|"rejected"|"cancelled",
  // rejectReason, createdAt: "YYYY-MM-DD", decidedAt}.
  requests: [],

  // الفلوس المحررة عند انتهاء قسط (P2-21 — تبدأ فارغة؛
  // سجل تجريبي كان سيظهر «تحرر» في كل فحص قائم).
  // شكل السجل: {id, obligationId, obligationName, amount,
  // status: "unallocated"|"weekly"|"goal", goalId, goalName,
  // freedAt: "YYYY-MM-DD", note: "deleted"|null}.
  // السجل مرة واحدة لكل قسط (قرار 3).
  zakat: {
    savedMoney: 0,
    nisab: null,
    haulDate: null,
    firstNisabDate: null,
    payments: [],
    excludedGoldIds: []
  },
  // خطة سداد الديون (P2-24): method: "snowball"|"avalanche"؛ والتبديلات
  // (excludedIds/includedIds)؛ والدفعات الشهرية المدخلة للديون الخاصة
  // (monthlyPayments)؛ والدفعات الإضافية لمرة واحدة (oneTimeExtras).
  debtPlan: {
    method: "snowball",
    excludedIds: [],
    includedIds: [],
    monthlyPayments: {},
    oneTimeExtras: {}
  },
  freed: [],

  // محافظ متعددة (P2-22 — 3 محافظ افتراضية؛ مجموعها 10,650 =
  // المتبقي الشهري — المحافظ تتبع الفلوس المتاحة، لا المحجوز).
  wallets: [
    { id: "wallet-cash", name: "كاش", balance: 2000 },
    { id: "wallet-bank", name: "بنك", balance: 6000 },
    { id: "wallet-ewallet", name: "محفظة إلكترونية", balance: 2650 }
  ],
  // سجل التحويلات بين المحافظ (P2-22 — التحويل سجل واحد، لا مصروف ولا دخل).
  // شكل السجل: {id, fromId, toId, fromName, toName, amount, date: "YYYY-MM-DD"}.
  transfers: [],
  // آخر محفظة استُخدمت في مصروف (P2-22 — تُختار افتراضياً للمصروف الجديد؛
  // وأول مرة «كاش»).
  lastWalletId: "wallet-cash",
  // إعدادات التطبيق (P2-12 — العملة تسمية فقط؛ اللغة عربي فقط؛
  // عتبة تحذير الميزانية وأيام التذكير قابلة للتعديل؛ يوم القبض
  // يُخزَّن ويُعرض فقط؛ onboarded = أكمل/تخطى التأهيل).
  settings: { currency: "جنيه", language: "ar", budgetWarnPct: 80, reminderDays: [7, 3, 1], payday: 25, onboarded: false, whatsappNumber: "", whatsappGroup: "" },
  // أمان محلي (P2-18 — PIN من 4 أرقام + آخر نسخة احتياطية).
  security: { pinHash: null, pinFailures: 0, pinLockedUntil: 0, lastBackupAt: null },
};

