// ============================================================
// مصاريف العيلة والفواتير — فيرجن 1 (فرونت شغال، بيانات لوكال)
// العرض يتبني من Store (data.js بذرة + localStorage).
// كل الأرقام المعروضة محسوبة من الحالة، لا مكتوبة في الكود.
// الصوت وقراءة الإيصالات والدفع: في v1 (قرار نهائي 06:28 — بلا تأجيل).
// الحدود الصادقة: الصوت Web Speech API (Chrome/Edge، يحتاج اتصال،
// دقة اللهجة متفاوتة)؛ الإيصالات Tesseract.js داخل المتصفح؛
// الدفع رابط عميق لسهل فقط (بلا تأكيد تلقائي، بلا شراكة).
// ============================================================

const state = {
  amount: 0,
  category: Store.state.quickAdd.defaultCategory,
};
// بيانات السيرفر (لو متصل) — الداشبورد والتقرير الشهري.
let serverDash = null;
let serverReport = null;
let serverReportMonth = "";
const cloudOn = () => typeof Cloud !== "undefined" && Cloud.status().signedIn;
// تاريخ إيصال مقروء (ISO) — يُستخدم عند الحفظ بدلاً من تاريخ اليوم.
let receiptDate = null;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const fmt = (n) => Number(n).toLocaleString("en-US");
// تسمية العملة من الإعدادات (P2-12 — تسمية فقط، الأرقام لا تتغير).
const curLabel = () => (Store.settings() && Store.settings().currency) || "جنيه";
const money = (n) => `<span class="num">${fmt(n)}</span> ${curLabel()}`;

/* ---------- أيقونات خطية مدورة (أزرق هادي) ---------- */
const ICONS = {
  fridge: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M6 10h12"/><path d="M9.5 6.5h.01"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18.5h2"/>',
  washer: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M7.5 6.5h.01"/><path d="M11 6.5h4"/>',
  school: '<path d="M6 8a6 6 0 0 1 12 0v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="M9.5 13.5a2.5 2.5 0 0 1 5 0"/><path d="M12 13.5V17"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
  wifi: '<path d="M2.5 9a15 15 0 0 1 19 0"/><path d="M5.5 12.5a10 10 0 0 1 13 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><path d="M12 19.5h.01"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z" fill="currentColor" stroke="none"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  back: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><path d="M16.5 15h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h13l-2.5 4L18 12H5"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h6"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15v-4"/><path d="M12 17V7"/><path d="M17 13V9"/>',
  family: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M17.5 14.5a6.5 6.5 0 0 1 4 5.5"/>',
};
const icon = (name, cls = "") =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;

/* ---------- تنبيه صغير (Toast) ---------- */
let toastTimer = null;
// toast(msg) زي ما هو، وtoast(msg, action) بيضيف زر إجراء واحد جوه الشريط
// (مستخدم في «رجّع» بعد حذف مصروف). زر الإجراء بيمسك اللمس لوحده لأن
// #toast عليه pointer-events: none.
function toast(msg, action) {
  const el = $("#toast");
  const hasAction = !!(action && action.label && typeof action.onClick === "function");
  el.innerHTML = "";
  const txt = document.createElement("span");
  txt.textContent = msg;
  el.appendChild(txt);
  if (hasAction) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("data-toast-action", "1");
    btn.textContent = action.label;
    btn.style.cssText =
      "margin-inline-start:12px;background:transparent;color:inherit;font:inherit;font-weight:800;" +
      "border:1px solid currentColor;border-radius:999px;padding:4px 14px;cursor:pointer;";
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      el.classList.remove("show");
      el.style.pointerEvents = "";
      clearTimeout(toastTimer);
      action.onClick();
    });
    el.appendChild(btn);
    el.style.pointerEvents = "auto";
  } else {
    el.style.pointerEvents = "";
  }
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove("show");
    el.style.pointerEvents = "";
  }, hasAction ? 6000 : 3200);
}

/* ---------- شارة حالة + سطر موعد (نص صريح، لا لون وحده) ---------- */
function statusChip(o, today) {
  if (o.status === "paid") return "";
  if (o.status === "skipped") return `<span class="chip">متخطَّى</span>`;
  if (Store.isOverdue(o, today)) return `<span class="chip coral">متأخر</span>`;
  const trend = Store.expenseMonthlyTrend(6);
  const trendMax = Math.max.apply(null, trend.map((t) => t.total).concat([1]));
  const trendHtml = `<div class="section-title"><h2>اتجاه آخر ٦ شهور</h2><span class="chip">مصاريف مسجلة</span></div>
  <div class="card">
    <div style="display:flex;align-items:flex-end;gap:6px;height:140px;padding:8px 2px 0">
      ${trend.map((t) => {
        const h = t.total ? Math.max(6, Math.round((t.total / trendMax) * 100)) : 3;
        const isCur = t.month === monthKey(new Date());
        const nm = AR_MONTH_NAMES[Number(String(t.month).split("-")[1]) - 1] || t.month;
        return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px">
          <div class="num" style="font-size:11px">${t.total ? fmt(t.total) : "—"}</div>
          <div style="width:100%;max-width:30px;height:${h}px;border-radius:8px 8px 0 0;background:${isCur ? "var(--brand, #4B7BAF)" : "var(--card-border, #d9e2ef)"}"></div>
          <div class="due" style="font-size:11px;text-align:center">${esc(nm)}</div>
        </div>`;
      }).join("")}
    </div>
    <p class="due" style="margin-top:8px">آخر ٦ شهور من المصاريف المسجلة على الجهاز — والشهر الحالي باللون الغامق.</p>
  </div>`;

  return `<span class="chip">متبقي</span>`;
}
function dueLine(o, today) {
  if (o.status === "paid") return o.due === "مدفوع" || o.due === "مدفوعة" ? o.due : "اتدفع";
  if (o.status === "skipped") return "متخطَّى هذا الشهر — يستأنف الشهر التالي";
  if (Store.isOverdue(o, today)) return `اتأخر ${Store.overdueDays(o, today)} يوم`;
  const due = o.due ? String(o.due) : "";
  if (!due) return "من غير تاريخ استحقاق";
  if (due.startsWith("يتجدد")) return due;
  return "ميعاده " + due;
}
// سطر الترحيل (P2-14): المبلغ المرحَّل من الشهر الماضي كمستحق إضافي.
function rolloverLine(o) {
  const r = Store.rolledOverAmount(o);
  return r > 0 ? `<div class="due">متبقٍ من الشهر الماضي: <span class="num">${fmt(r)}</span> ${curLabel()}</div>` : "";
}

/* ---------- 1) لوحة الشهر ---------- */
/* مفتاح الشهر YYYY-MM (للتقرير من السيرفر). */
function monthKey(d) {
  const x = d || new Date();
  return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0");
}

/* ---------- أرقام السيرفر (اختيارية — بتظهر بس لو متصل) ---------- */
function renderServerDash() {
  if (!cloudOn()) return "";
  if (!serverDash) {
    return `
  <div class="section-title"><h2>ملخص السيرفر</h2></div>
  <div class="card form-card">
    <p class="due">بنجيب أرقام العيلة من السيرفر…</p>
    <div class="btn-row"><button class="btn secondary" id="serverDashBtn" type="button">جيب أرقام السيرفر</button></div>
  </div>`;
  }
  const d = serverDash;
  const money2 = (n) => `<span class="num">${fmt(Math.round(n || 0))}</span> ${curLabel()}`;
  return `
  <div class="section-title"><h2>ملخص السيرفر — ${d.monthLabel || ""}</h2></div>
  <div class="card form-card">
    <div class="list-row">
      <span class="icon-tile">${icon("wallet")}</span>
      <div class="grow"><div class="name">إجمالي المحافظ</div><div class="due">على السيرفر</div></div>
      <div class="end"><div class="amount num">${fmt(Math.round(d.walletsTotal || 0))}</div></div>
    </div>
    <div class="list-row">
      <span class="icon-tile">${icon("chart")}</span>
      <div class="grow"><div class="name">قيمة الذهب</div><div class="due">بأسعار السيرفر</div></div>
      <div class="end"><div class="amount num">${fmt(Math.round(d.goldTotal || 0))}</div></div>
    </div>
    <div class="list-row">
      <span class="icon-tile">${icon("flag")}</span>
      <div class="grow"><div class="name">ديون متبقية</div><div class="due">خطة السداد</div></div>
      <div class="end"><div class="amount num">${fmt(Math.round(d.debtsTotalRemaining || 0))}</div></div>
    </div>
    <div class="list-row">
      <span class="icon-tile">${icon("calendar")}</span>
      <div class="grow"><div class="name">اشتراكات شهرية</div><div class="due">الاشتراكات النشطة</div></div>
      <div class="end"><div class="amount num">${fmt(Math.round(d.subscriptionsMonthlyTotal || 0))}</div></div>
    </div>
    ${d.receivablesCount ? `<div class="list-row">
      <span class="icon-tile">${icon("users")}</span>
      <div class="grow"><div class="name">مستحقات مفتوحة</div><div class="due">${d.receivablesCount} مستحق</div></div>
      <div class="end"><div class="amount num">${fmt(Math.round(d.receivablesOpen || 0))}</div></div>
    </div>` : ""}
    <p class="due">المتاح هذا الأسبوع على السيرفر: ${money2(d.weeklyAvailable)} — المتبقي بعد الالتزامات: ${money2(d.remaining)}.</p>
    <div class="btn-row"><button class="btn secondary" id="serverDashBtn" type="button">تحديث الأرقام</button></div>
  </div>`;
}

async function loadServerDash() {
  if (!cloudOn()) return;
  const res = await Cloud.dashboard();
  if (res.ok) {
    serverDash = res.data;
    if (currentRoute() === "home") showScreen("home");
  }
}

function renderServerReport() {
  if (!cloudOn()) return "";
  const month = serverReportMonth || monthKey(new Date());
  const head = `
  <div class="section-title"><h2>التقرير من السيرفر</h2></div>
  <div class="card form-card">
    <div class="form-row">
      <label>الشهر
        <input class="field-input" type="month" id="serverReportMonth" value="${month}">
      </label>
    </div>
    <div class="btn-row"><button class="btn secondary" id="serverReportBtn" type="button">جيب تقرير السيرفر</button></div>`;
  if (!serverReport || serverReportMonth !== month) {
    return head + `<p class="due">أرقام التقرير فوق محسوبة هنا في الجهاز. «جيب تقرير السيرفر» بيقرأ نفس الشهر من قاعدة السيرفر.</p></div>`;
  }
  const r = serverReport;
  const top = (r.top3 || []).map((i, idx) => `<div class="list-row">
      <span class="icon-tile">${icon("chart")}</span>
      <div class="grow"><div class="name">${idx + 1}. ${esc(i.obligation.title)}</div><div class="due">${KIND_LABELS[i.obligation.type] || ""}</div></div>
      <div class="end"><div class="amount num">${fmt(i.amount)}</div></div>
    </div>`).join("");
  const diff = r.diff === null || r.diff === undefined ? "لا مقارنة بالشهر الماضي"
    : r.diff > 0 ? `أكثر من الشهر الماضي بـ ${fmt(r.diff)}` : r.diff < 0 ? `أقل من الشهر الماضي بـ ${fmt(-r.diff)}` : "نفس الشهر الماضي";
  return head + `
    <p class="due">${r.monthLabel} — من قاعدة السيرفر: التزامات <span class="num">${fmt(r.total)}</span> ${curLabel()}، مصاريف <span class="num">${fmt(r.expensesTotal)}</span> ${curLabel()} (${r.expensesCount}) — ${diff}.</p>
    ${top}
    <p class="due">التصدير من السيرفر بينزل ملف جاهز بلا مكتبات خارجية.</p>
  </div>`;
}

async function loadServerReport() {
  const el = $("#serverReportMonth");
  const month = (el && el.value) || monthKey(new Date());
  serverReportMonth = month;
  const res = await Cloud.report(month);
  if (res.ok) {
    serverReport = res.data;
    showScreen("report");
  } else {
    toast("مقدرناش نجيب تقرير السيرفر: " + (res.error || "خطأ"));
  }
}

// عرض التاريخ للقارئ: بنقبل yyyy-mm-dd والشكل القديم "5 ديسمبر".
function dueText(due) {
  if (!due) return "—";
  const d = parseDue(due);
  return d ? fmtDay(d) : String(due);
}
// تحويل أي تاريخ محفوظ لصيغة الإدخال الموحّدة yyyy-mm-dd.
function isoDue(due) {
  if (!due) return "";
  const d = parseDue(due);
  return d ? isoDay(d) : String(due);
}

function renderHome() {
  const s = Store.state;
  const today = new Date();
  const upcoming = Store.dashboardUpcoming();
  const rows = upcoming.map((u) => {
    const tile = u.status === "paid" ? "mint" : "";
    return `<div class="list-row">
      <span class="icon-tile ${tile}">${icon(u.icon)}</span>
      <div class="grow"><div class="name">${u.name}</div><div class="due">${dueLine(u, today)}</div>${rolloverLine(u)}</div>
      <div class="end"><div class="amount num">${fmt(Store.obligationAmount(u))}</div>${statusChip(u, today)}</div>
    </div>`;
  }).join("");

  const me = Store.currentMemberObj();
  const totals = Store.memberTotals(today);
  let membersSection = "";
  if (me.permission === "envelope") {
    membersSection = `<div class="section-title"><h2>ظرفك</h2></div>
    <div class="card soft hero-remaining">
      <div class="label">ظرف مصروفك هذا الأسبوع</div>
      <div class="big num">${fmt(me.allowanceWeekly || Store.state.kidsEnvelope.weekly)} <span class="unit">${curLabel()}</span></div>
      <div class="weekly">${esc(me.note || Store.state.kidsEnvelope.note)}</div>
    </div>`;
  } else {
    const visible = totals.per.filter((p) => me.permission === "all" || p.member.role !== "father");
    const rows = visible.map((p) => `<div class="list-row">
      <span class="icon-tile">${icon("family")}</span>
      <div class="grow"><div class="name">${esc(p.member.name)} — ${p.member.role === "father" ? "الأب" : p.member.role === "mother" ? "الأم" : "الأولاد"}</div><div class="due">${p.member.role === "kids" ? `ظرف <span class="num">${fmt(p.member.allowanceWeekly)}</span> ${curLabel()}/أسبوع` : `دخل <span class="num">${fmt(p.income)}</span> ${curLabel()}`} • مصروف هذا الشهر: <span class="num">${fmt(p.spent)}</span> ${curLabel()}</div></div>
      <div class="end"><div class="amount num">${fmt(p.member.role === "kids" ? p.member.allowanceWeekly : p.remaining)}</div><div class="due">${p.member.role === "kids" ? "ظرف/أسبوع" : "متبقي"}</div></div>
    </div>`).join("");
    const familyRow = me.permission === "all"
      ? `<div class="card soft" style="margin-top:10px"><div class="label">إجمالي العائلة هذا الشهر</div><div class="weekly">دخل: <span class="num">${fmt(totals.family.income)}</span> ${curLabel()} — مصروف: <span class="num">${fmt(totals.family.spent)}</span> ${curLabel()} — متبقي: <span class="num">${fmt(totals.family.remaining)}</span> ${curLabel()}</div></div>`
      : `<p class="due" style="margin-top:8px">إجمالي العائلة الكامل عند الأب.</p>`;
    membersSection = `<div class="section-title"><h2>أفراد الأسرة</h2><a class="chip" href="#/members">إدارة الأفراد</a></div>
    <div class="card tight">${rows}</div>
    ${familyRow}`;
  }

  const goalsSection = `<div class="section-title"><h2>أهداف الادخار</h2><a class="chip" href="#/goals">أهداف الادخار</a></div>
  <div class="card tight">${Store.goals().map((g) => {
    const p = Store.goalProgress(g);
    return `<div class="list-row">
      <span class="icon-tile ${p.complete ? "mint" : ""}">${icon("flag")}</span>
      <div class="grow"><div class="name">${esc(g.name)}${p.complete ? ` <span class="chip" style="background:var(--mint);color:var(--mint-ink)">اكتمل</span>` : ""}</div><div class="due">مدخر <span class="num">${fmt(g.saved)}</span> من <span class="num">${fmt(g.target)}</span> ${curLabel()}</div></div>
      <div class="end"><div class="amount num">${p.pct}%</div><div class="due">من الهدف</div></div>
    </div>`;
  }).join("") || `<p class="due empty-note">لسه مفيش أهداف ادخار.</p>`}</div>`;

  return `
  <header class="app-header">
    <div>
      <h1>${s.greeting}</h1>
      <div class="sub">${currentMonthLabel()} — ${s.title}</div>
    </div>
    <button class="icon-btn" id="bellBtn" type="button" aria-label="التنبيهات">${icon("bell")}${Store.alertsBadgeCount(today) ? `<span class="dot" aria-hidden="true"></span>` : ""}</button>
  </header>

  <div class="card soft hero-remaining">
    <div class="label">المتبقي بعد حجز الالتزامات</div>
    <div class="big num">${fmt(Store.remaining())} <span class="unit">${curLabel()}</span></div>
    <div class="money-row">
      <div class="money-box"><div class="label">الراتب</div><div class="value num">${fmt(s.salary)}</div></div>
      <div class="money-box"><div class="label">محجوز للالتزامات</div><div class="value num">${fmt(s.reserved + Store.seasonalMonthlyTotal(today))}</div>${Store.seasonalMonthlyTotal(today) > 0 ? `<div class="due">منها حجز موسمي: ${fmt(Store.seasonalMonthlyTotal(today))}</div>` : ""}</div>
    </div>
    <div class="weekly">المتاح هذا الأسبوع: <span class="num">${fmt(Store.weeklyAvailable(today))}</span> ${curLabel()}</div>
  </div>

  ${(() => {
    const over = Store.overdueItems(today);
    const soonO = Store.dueSoonItems(7, today);
    const soonR = Store.recurringDueSoon(7, today);
    const soonAll = soonO.length + soonR.length;
    if (!over.length && !soonAll) return "";
    const overRows = over.map((o) => `<div class="list-row">
      <span class="icon-tile coral">${icon(o.icon || "bolt")}</span>
      <div class="grow"><div class="name">${esc(o.name)}</div><div class="due">متأخر ${Store.overdueDays(o, today)} يوم • كان ميعاده ${arDateShort(parseDue(o.due))}</div></div>
      <div class="end"><div class="amount num">${fmt(Store.obligationAmount(o))}</div><span class="chip coral">متأخر</span></div>
    </div>`).join("");
    const soonRows = soonO.map((x) => `<div class="list-row">
      <span class="icon-tile">${icon(x.item.icon || "bolt")}</span>
      <div class="grow"><div class="name">${esc(x.item.name)}</div><div class="due">${x.daysLeft === 0 ? "مستحق النهارده" : "بعد " + x.daysLeft + " يوم"} • ${arDateShort(x.due)}</div></div>
      <div class="end"><div class="amount num">${fmt(Store.obligationAmount(x.item))}</div></div>
    </div>`).join("") + soonR.map((x) => `<div class="list-row">
      <span class="icon-tile">${icon(x.bill.icon || "bolt")}</span>
      <div class="grow"><div class="name">${esc(x.bill.name)} <span class="chip">متكررة</span></div><div class="due">${x.daysLeft === 0 ? "مستحقة النهارده" : "بعد " + x.daysLeft + " يوم"} • ${arDateShort(x.due)}</div></div>
      <div class="end"><div class="amount num">${fmt(x.bill.amount)}</div></div>
    </div>`).join("");
    const sum = [over.length ? `متأخر: ${over.length}` : "", soonAll ? `مستحق خلال ٧ أيام: ${soonAll}` : ""].filter(Boolean).join(" • ");
    return `<div class="card alert" id="dueAlerts">
    <div class="section-title" style="margin:0 0 8px"><h2>تنبيهات الاستحقاق</h2><a class="link" href="#/bills">كل الفواتير</a></div>
    <div class="due" style="margin-bottom:6px">${sum}</div>
    ${overRows}
    ${soonAll ? `<div class="due" style="margin:10px 0 2px;font-weight:700">مستحق خلال ٧ أيام</div>${soonRows}` : ""}
  </div>`;
  })()}

  ${(() => {
    const alerts = Store.budgetAlerts(today);
    if (!alerts.length) return "";
    const over = alerts.filter((a) => a.state === "over");
    const head = over.length ? `${over.length} تصنيف تعدّى الحد` : `${alerts.length} تصنيف قرب من الحد`;
    const detail = alerts.map((a) => `${esc(a.category)} ${a.pct}%`).join(" · ");
    return `<a class="card alert" href="#/budgets" style="text-decoration:none"><div class="list-row" style="border-bottom:none"><span class="icon-tile">${icon("bell")}</span><div class="grow"><div class="name">${head}</div><div class="due">${detail}</div></div></div></a>`;
  })()}
  ${(() => { const m = Store.currentMemberObj(); const n = Store.pendingRequests().length; return (m && m.role === "father" && n > 0) ? `<a class="card" href="#/requests" style="text-decoration:none"><div class="list-row"><span class="icon-tile">${icon("users")}</span><div class="grow"><div class="name">طلبات معلقة: ${n}</div><div class="due">الأولاد طلبوا مصروفاً من ظرفهم — راجع ووافق أو ارفض</div></div></div></a>` : ""; })()}
  ${(() => { const t = Store.freedTotal(); return t > 0 ? `<a class="card" href="#/freed" style="text-decoration:none"><div class="list-row"><span class="icon-tile">${icon("wallet")}</span><div class="grow"><div class="name">تحرر ${fmt(t)} شهرياً — بلا تخصيص</div><div class="due">قسط انتهى — أعد توزيع مبلغه الشهري</div></div></div></a>` : ""; })()}

  ${membersSection}

  <div class="section-title"><h2>ميزانيات الشهر</h2><a class="chip" href="#/budgets">إدارة الميزانيات</a></div>
  <div class="card tight">${Store.budgets(today).map((b) => `<div class="list-row">
      <span class="icon-tile">${icon("wallet")}</span>
      <div class="grow"><div class="name">${esc(b.category)}</div><div class="due">${budgetStateHtml(b)}</div></div>
      <div class="end"><div class="amount num">${fmt(b.spent)}</div><div class="due">من ${b.limit ? fmt(b.limit) : "—"}</div></div>
    </div>`).join("")}</div>

  ${(() => { const s = Store.sharedSummary(today); return `<a class="card" href="#/sharedbudget" style="text-decoration:none"><div class="list-row"><span class="icon-tile">${icon("users")}</span><div class="grow"><div class="name">ميزانية العائلة المشتركة</div><div class="due">مصروف <span class="num">${fmt(s.spent)}</span> من موزّع <span class="num">${fmt(s.allocated)}</span>${s.unallocated > 0 ? ` • غير موزّع <span class="num">${fmt(s.unallocated)}</span>` : " • الكل موزّع"}</div></div></div></a>`; })()}

  ${goalsSection}

  ${Store.backupOverdue() ? `<div class="card" style="border:2px solid var(--blue-dark)">
    <div class="list-row" style="border-bottom:none">
      <span class="icon-tile">${icon("bell")}</span>
      <div class="grow"><div class="name">لم تنسخ بياناتك منذ شهر — صدّر نسخة احتياطية</div><div class="due">فقدان الهاتف يعني فقدان كل شيء.</div></div>
    </div>
    <div class="btn-row"><button class="btn" data-export-backup type="button">تصدير نسخة</button></div>
  </div>` : ""}

  <div class="section-title"><h2>الذهب</h2><a class="chip" href="#/gold">الذهب</a></div>
  <div class="card soft">
    <div class="label">إجمالي قيمة الذهب المملوك — أصل منفصل، لا يدخل في المتبقي بعد الحجز</div>
    <div class="big num num-md">${fmt(Store.goldTotal())} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">${Store.goldItems().map((g) => `${esc(g.name)} عيار ${g.karat}: <span class="num">${fmt(g.grams)}</span> جرام = <span class="num">${fmt(Store.goldItemValue(g))}</span> ${curLabel()}`).join(" • ") || "لسه مفيش ذهب مسجل."}</div>
  </div>

  <div class="section-title"><h2>محافظي</h2><a class="chip" href="#/wallets">محافظي</a></div>
  <div class="card soft">
    <div class="label">إجمالي المحافظ — فين الفلوس؟ (عرض منفصل، والمتاح الأسبوعي يُحسَب كما هو)</div>
    <div class="big num num-md">${fmt(Store.walletsTotal())} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">${Store.wallets().map((w) => `${esc(w.name)}: <span class="num">${fmt(w.balance)}</span>${w.balance < 0 ? ` <span style="color:var(--coral-ink);font-weight:700">(سالب ${fmt(-w.balance)})</span>` : ""}`).join(" • ")}</div>
  </div>

  ${(() => { const z = Store.zakatCalc(); return z.due && !z.paid ? `<div class="card" style="border:2px solid var(--blue-dark)">
    <div class="list-row">
      <span class="icon-tile">${icon("check")}</span>
      <div class="grow"><div class="name">زكاة مستحقة: ${fmt(z.zakat)} ${curLabel()}</div><div class="due">${z.dueDate ? `مستحقة في: ${fmtDay(z.dueDate)} ${z.dueDate.getFullYear()}` : "تاريخ الاستحقاق غير مُدخل"}</div></div>
      <a class="btn" href="#/zakat">الحاسبة</a>
    </div>
  </div>` : ""; })()}

  <div class="section-title"><h2>الالتزامات الجاية</h2><span class="chip">${upcoming.length} التزامات</span></div>
  <div class="card tight">${rows}</div>

  <div class="btn-row">
    <button class="btn secondary" data-go="installments" type="button">شوف الأقساط</button>
    <button class="btn secondary" data-go="bills" type="button">شوف الفواتير</button>
  </div>
  <div class="btn-row">
    <button class="btn" data-go="add" type="button">+ إضافة مصروف</button>
  </div>

  <div class="section-title"><h2>أدوات</h2></div>
  <div class="hub-grid">
    <a class="card hub-card" href="#/search"><span class="icon-tile">${icon("clipboard")}</span><div><div class="name">بحث شامل</div><div class="due">التزام أو مصروف أو محفظة — من مكان واحد</div></div></a>
    <a class="card hub-card" href="#/manage"><span class="icon-tile">${icon("clipboard")}</span><div><div class="name">إدارة الالتزامات</div><div class="due">الأنواع السبعة — إضافة وتعديل وحذف</div></div></a>
    <a class="card hub-card" href="#/reminders"><span class="icon-tile">${icon("calendar")}</span><div><div class="name">التذكيرات</div><div class="due">7 / 3 / 1 يوم — واللي عليه الدور هذا الأسبوع</div></div></a>
    <a class="card hub-card" href="#/report"><span class="icon-tile">${icon("chart")}</span><div><div class="name">التقرير الشهري</div><div class="due">أكبر 3 بنود — من البيانات المحلية</div></div></a>
    <a class="card hub-card" href="#/roles"><span class="icon-tile">${icon("family")}</span><div><div class="name">أدوار العائلة</div><div class="due">أب / أم / أولاد — بحدود الخصوصية</div></div></a>
    <a class="card hub-card" href="#/members"><span class="icon-tile">${icon("users")}</span><div><div class="name">أفراد الأسرة</div><div class="due">حساب ودخل ومصروف كل فرد — بصلاحيات يحددها الأب</div></div></a>
    <a class="card hub-card" href="#/budgets"><span class="icon-tile">${icon("chart")}</span><div><div class="name">ميزانيات الشهر</div><div class="due">حد لكل تصنيف — وتنبيه عند ${Store.settings().budgetWarnPct}% و100%</div></div></a>
    <a class="card hub-card" href="#/goals"><span class="icon-tile">${icon("flag")}</span><div><div class="name">أهداف الادخار</div><div class="due">هدف لكل حاجة كبيرة — وتقدم واضح</div></div></a>
    <a class="card hub-card" href="#/gold"><span class="icon-tile">${icon("wallet")}</span><div><div class="name">الذهب</div><div class="due">ذهب العيلة — أصل منفصل بسعر يدوي</div></div></a>
    <a class="card hub-card" href="#/sms"><span class="icon-tile">${icon("clipboard")}</span><div><div class="name">رسائل البنك</div><div class="due">الصق رسالة البنك — المبلغ والتاجر يتملوا تلقائياً</div></div></a>
    <a class="card hub-card" href="#/security"><span class="icon-tile">${icon("check")}</span><div><div class="name">الأمان والنسخ</div><div class="due">PIN + نسخة احتياطية لبياناتك</div></div></a>
    <a class="card hub-card" href="#/settings"><span class="icon-tile">${icon("info")}</span><div><div class="name">الإعدادات</div><div class="due">راتبك، عملتك، حدود التنبيه</div></div></a>
    <a class="card hub-card" href="#/receivables"><span class="icon-tile">${icon("wallet")}</span><div><div class="name">المستحقات</div><div class="due">مستحقات مفتوحة: ${fmt(Store.outstandingReceivables())} ${curLabel()}${Store.receivables().filter((r) => r.status === "open").length ? ` (${Store.receivables().filter((r) => r.status === "open").length})` : ""}</div></div></a>
    <a class="card hub-card" href="#/seasonal"><span class="icon-tile">${icon("calendar")}</span><div><div class="name">مصاريف موسمية</div><div class="due">حجز شهري: ${fmt(Store.seasonalMonthlyTotal(today))} ${curLabel()}${Store.seasonalPlans().filter((p) => p.status === "active").length ? ` (${Store.seasonalPlans().filter((p) => p.status === "active").length} خطة)` : ""}</div></div></a>
    <a class="card hub-card" href="#/requests"><span class="icon-tile">${icon("users")}</span><div><div class="name">طلبات المصروف</div><div class="due">طلبات معلقة: ${Store.pendingRequests().length}</div></div></a>
    <a class="card hub-card" href="#/freed"><span class="icon-tile">${icon("wallet")}</span><div><div class="name">فلوس محررة</div><div class="due">تحرر شهرياً: ${fmt(Store.freedTotal())} ${curLabel()}</div></div></a>
    <a class="card hub-card" href="#/wallets"><span class="icon-tile">${icon("wallet")}</span><div><div class="name">محافظي</div><div class="due">إجمالي المحافظ: ${fmt(Store.walletsTotal())} ${curLabel()}</div></div></a>
    <a class="card hub-card" href="#/expenses"><span class="icon-tile">${icon("chart")}</span><div><div class="name">سجل المصاريف</div><div class="due">${(() => { const t = Store.expenseTotals(Store.filterExpenses({ month: monthKey(new Date()) })); return `${t.count} مصروف هذا الشهر — ${fmt(t.total)} ${curLabel()}`; })()}</div></div></a>
    <a class="card hub-card" href="#/calendar"><span class="icon-tile">${icon("calendar")}</span><div><div class="name">تقويم الدفع</div><div class="due">الشهر كاملاً بنظرة واحدة</div></div></a>
    <a class="card hub-card" href="#/subscriptions"><span class="icon-tile">${icon("bell")}</span><div><div class="name">الاشتراكات</div><div class="due">الإجمالي الشهري: ${fmt(Store.subscriptionsMonthlyTotal())} ${curLabel()}</div></div></a>
    <a class="card hub-card" href="#/zakat"><span class="icon-tile">${icon("check")}</span><div><div class="name">حاسبة الزكاة</div><div class="due">${(() => { const z = Store.zakatCalc(); return z.due ? `زكاة مستحقة: ${fmt(z.zakat)} ${curLabel()}` : "لا زكاة مستحقة"; })()}</div></div></a>
    <a class="card hub-card" href="#/debtplan"><span class="icon-tile">${icon("flag")}</span><div><div class="name">خطة سداد الديون</div><div class="due">المتبقي الكلي للديون: ${fmt(Store.debtPlanTotals().totalRemaining)} ${curLabel()}</div></div></a>
  </div>
  ${renderServerDash()}
  <p class="version-note">${s.versionNote}</p>`;
}

/* ---------- 2) الأقساط ---------- */
function renderInstallments() {
  const totals = Store.installmentsTotals();
  const plans = Store.plans().map((p) => `
    <article class="card plan">
      <div class="plan-top">
        <span class="icon-tile">${icon(p.icon)}</span>
        <div class="grow">
          <div class="name">${p.name} ${p.last ? '<span class="chip">آخر قسط!</span>' : ""}</div>
          <div class="meta"><span class="num">${fmt(p.monthly)}</span> ${curLabel()}/شهر • القسط <span class="num">${p.paid}</span> من <span class="num">${p.total}</span></div>
        </div>
        <span class="plan-pct num" aria-hidden="true">${p.progress}%</span>
      </div>
      <div class="plan-progress"><div class="bar" role="progressbar" aria-valuenow="${p.progress}" aria-valuemin="0" aria-valuemax="100" aria-label="نسبة سداد ${p.name}"><span style="width:${p.progress}%"></span></div></div>
      <div class="remaining-line">المتبقي <span class="num">${fmt(Store.planRemaining(p))}</span> ${curLabel()}</div>
    </article>`).join("");

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>الأقساط</h1><div class="sub">خطط التقسيط النشطة</div></div>
  </header>

  <div class="summary-2">
    <div class="summary-box">
      <div class="label">إجمالي الأقساط الشهرية</div>
      <div class="value num">${fmt(totals.monthly)}</div>
      <div class="unit">${curLabel()}</div>
    </div>
    <div class="summary-box">
      <div class="label">إجمالي المتبقي</div>
      <div class="value num">${fmt(totals.remaining)}</div>
      <div class="unit">${curLabel()}</div>
    </div>
  </div>

  <div class="section-title"><h2>خطط الأقساط النشطة</h2><span class="chip">${Store.plans().length} خطط</span></div>
  ${plans}
  <button class="btn" id="addPlanBtn" type="button">+ إضافة قسط جديد</button>`;
}

/* ---------- 3) الفواتير ---------- */
/* ---------- الفواتير المتكررة ---------- */
let recurForm = false; // فورم إضافة/تعديل فاتورة متكررة مفتوح؟
let recurEditId = null; // فاتورة متكررة في وضع التعديل
let recurConfirmId = null; // فاتورة مستنية تأكيد الحذف
let recHistoryId = null; // فاتورة مفتوح لها سجل الدفع (0034)

function arDateShort(d) {
  if (!d) return "";
  return d.getDate() + " " + (AR_MONTH_NAMES[d.getMonth()] || "") + " " + d.getFullYear();
}

function recurringCycleLabel(b) {
  return b.cycle === "yearly" ? "كل سنة" : b.cycle === "quarterly" ? "كل ٣ شهور" : "كل شهر";
}

function renderRecurringSection(today) {
  const list = Store.recurringBills();
  const row = (b) => {
    const due = Store.recurringNextDue(b, today);
    const left = Store.recurringDaysLeft(b, today);
    const chip = left === 0 ? `<span class="chip coral">النهارده</span>` : left <= 3 ? `<span class="chip coral">بعد ${left} يوم</span>` : `<span class="chip">بعد ${left} يوم</span>`;
    const mode = b.active === false ? "متوقفة" : b.autoPost === false ? "بتتسجلش لوحدها" : "بتتسجل لوحدها";
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon(b.icon || "bolt")}</span>
        <div class="grow"><div class="name">${esc(b.name)}</div>
          <div class="due">${recurringCycleLabel(b)} • القادم ${arDateShort(due)} • ${mode}</div>
          <div class="due">${b.lastPosted ? "آخر تسجيل: " + b.lastPosted : "لسه ما اتسجلتش ولا مرة"}</div>
          ${b.note ? `<div class="due">ملاحظة: ${esc(b.note)}</div>` : ""}
          ${Array.isArray(b.skipMonths) && b.skipMonths.length ? `<div class="due">متخطي: ${b.skipMonths.map((m) => esc(arMonthLabel(m))).join(" • ")}</div>` : ""}</div>
        <div class="end"><div class="amount num">${fmt(b.amount)}</div>${chip}</div>
      </div>
      <div class="rec-actions">
        <button class="btn small" data-rec-post="${b.id}" type="button" style="flex:1.6 1 0">سجّل القادم</button>
        <button class="btn small secondary" data-rec-auto="${b.id}" type="button" style="flex:1 1 0">${b.autoPost === false ? "تسجيل تلقائي" : "تسجيل يدوي"}</button>
      </div>
      <div class="rec-actions">
        <button class="btn small secondary" data-rec-edit="${b.id}" type="button" style="flex:1 1 0">تعديل</button>
        <button class="btn small secondary" data-rec-toggle="${b.id}" type="button" style="flex:1 1 0">${b.active === false ? "تشغيل" : "إيقاف"}</button>
      </div>
      ${recHistoryId === b.id ? `<div class="rec-history">
        <div class="due" style="font-weight:700;margin-bottom:4px">سجل الدفع</div>
        ${(() => { const ps = Store.billPayments(b.id); return ps.length ? ps.slice(0, 6).map((pp) => `<div class="list-row" style="padding:4px 0"><div class="grow"><div class="due">${esc(arDateShort(parseDue(pp.date)))}</div></div><div class="end"><div class="amount num">${fmt(pp.amount)}</div></div></div>`).join("") : `<div class="due">لسه مفيش دفعات مسجلة.</div>`; })()}
      </div>` : ""}
      ${recurConfirmId === b.id ? `<div class="rec-confirm">
        <div class="due">حذف «${esc(b.name)}» نهائي؟ الحذف مش رجعة فيه.</div>
        <div class="btn-row">
          <button class="btn small danger" data-rec-del-ok="${b.id}" type="button">أيوه احذف</button>
          <button class="btn small secondary" data-rec-del-cancel="1" type="button">إلغاء</button>
        </div>
      </div>` : `<div class="rec-foot">
        <button class="rec-del-link" data-rec-history="${b.id}" type="button">سجل الدفع (${(Array.isArray(b.payments) ? b.payments.length : 0)})</button>
        <button class="rec-del-link" data-rec-skip="${b.id}" type="button">تخطي الشهر</button>
        <button class="rec-del-link" data-rec-del="${b.id}" type="button">حذف الفاتورة</button>
      </div>`}
    </div>`;
  };
  const editing = recurEditId ? Store.bills().find((x) => x.id === recurEditId) : null;
  const fv = (k, dflt) => (editing && editing[k] != null ? editing[k] : dflt);
  const form = recurForm ? `<div class="card form-card">
    <div class="section-title" style="margin:0 0 8px"><h2>${editing ? "تعديل فاتورة متكررة" : "فاتورة متكررة جديدة"}</h2></div>
    <div class="form-row">
      <label>اسم الفاتورة <input class="field-input" id="recName" type="text" placeholder="مثال: النت" value="${esc(fv("name", ""))}"></label>
      <label>المبلغ (${curLabel()}) <input class="field-input" id="recAmount" type="number" min="1" inputmode="numeric" placeholder="350" value="${fv("amount", "")}"></label>
    </div>
    <div class="form-row">
      <label>الدورة <select class="input" id="recCycle">
        <option value="monthly"${fv("cycle", "monthly") === "monthly" ? " selected" : ""}>كل شهر</option>
        <option value="quarterly"${fv("cycle", "monthly") === "quarterly" ? " selected" : ""}>كل ٣ شهور</option>
        <option value="yearly"${fv("cycle", "monthly") === "yearly" ? " selected" : ""}>كل سنة</option>
      </select></label>
      <label>يوم الاستحقاق <input class="field-input" id="recDay" type="number" min="1" max="31" value="${fv("day", 1)}" inputmode="numeric"></label>
    </div>
    <div class="form-row">${arabicDateField("recStart", editing && editing.startDate ? editing.startDate : isoDay(today), "أول استحقاق")}</div>
    <div class="form-row"><label>ملاحظة على الفاتورة (اختياري) <input class="field-input" id="recNote" type="text" placeholder="مثال: بتتخصم من حساب الأب" value="${esc(fv("note", ""))}"></label></div>
    <div class="btn-row">
      <button class="btn" id="recSave" type="button">${editing ? "حفظ التعديل" : "حفظ الفاتورة المتكررة"}</button>
      <button class="btn secondary" id="recCancel" type="button">إلغاء</button>
    </div>
  </div>` : "";
  return `<div class="section-title"><h2>الفواتير المتكررة</h2><span class="chip">${list.length}</span></div>
  <div class="card tight">${list.length ? list.map(row).join("") : `<p class="due empty-note">مفيش فواتير متكررة بعد — ضيف فاتورة مرة واحدة وهي هتتسجل لوحدها كل دورة.</p>`}</div>
  ${form}
  <button class="btn secondary" id="addRecurringBtn" type="button">+ فاتورة متكررة</button>`;
}

function renderBills() {
  const today = new Date();
  // الفواتير المتكررة ليها قسم لوحده تحت — ما تتكررش في قائمة الشهر.
  const plain = Store.bills().filter((it) => !it.cycle);
  const t = {
    total: plain.reduce((a, o) => a + o.amount, 0),
    paid: plain.filter((o) => o.status === "paid").reduce((a, o) => a + o.amount, 0),
    remaining: 0,
  };
  t.remaining = t.total - t.paid;
  const rows = plain.map((it) => {
    const tile = it.status === "paid" ? "mint" : "";
    const actions = it.status === "due" ? `
      <div class="row-actions">
        <a class="btn small" href="https://sahlpay.app/ar/Services" target="_blank" rel="noopener">ادفع عبر سهل</a>
        <button class="btn small secondary" data-mark-paid="${it.id}" type="button">تم الدفع</button>
      </div>` : "";
    return `<div class="manage-row">
    <div class="list-row">
      <span class="icon-tile ${tile}">${icon(it.icon)}</span>
      <div class="grow"><div class="name">${it.name}</div><div class="due">${dueLine(it, today)}</div></div>
      <div class="end"><div class="amount num">${fmt(it.amount)}</div>${statusChip(it, today)}</div>
    </div>${actions}
    </div>`;
  }).join("");

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>الفواتير</h1><div class="sub">فواتير هذا الشهر</div></div>
    <button class="icon-btn" type="button" aria-label="التنبيهات" data-bell>${icon("bell")}<span class="dot" aria-hidden="true"></span></button>
  </header>

  ${permLockNotice("bills")}
  <div class="card blue-light bills-summary">
    <div class="total-label">فواتير هذا الشهر</div>
    <div class="total-value num">${fmt(t.total)} <span class="unit">${curLabel()}</span></div>
    <div class="pills">
      <div class="pill mint">مدفوع<br><span class="num">${fmt(t.paid)}</span> ${curLabel()}</div>
      <div class="pill blue">متبقي<br><span class="num">${fmt(t.remaining)}</span> ${curLabel()}</div>
    </div>
  </div>

  <div class="card tight">${rows}</div>
  <button class="btn" id="addBillBtn" type="button">+ إضافة فاتورة جديدة</button>

  ${renderRecurringSection(today)}`;
}

/* ---------- فهم جملة صوتية (مبلغ + تصنيف) — دالة نقية قابلة للاختبار ---------- */
function normalizeDigits(s) {
  return String(s).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
}
const CATEGORY_KEYWORDS = [
  { cat: "أكل وشرب", words: ["قهوة", "أكل", "شرب", "مطعم", "فطار", "غدا", "عشا", "سوبر ماركت", "خضار", "فاكهة", "عيش", "لبن", "بيتزا"] },
  { cat: "مواصلات", words: ["مواصلات", "أوبر", "تاكسي", "مترو", "بنزين", "عربية", "ميكروباص", "أوتوبيس"] },
  { cat: "بيت", words: ["بيت", "كهربا", "مياه", "غاز", "نت", "إنترنت", "تليفون", "صيانة", "سباكة"] },
  { cat: "مدارس", words: ["مدرسة", "مصاريف مدرسة", "كتب", "دروس", "مدرس"] },
  { cat: "صحة", words: ["دكتور", "صيدلية", "دواء", "علاج", "مستشفى", "تحاليل"] },
  { cat: "ترفيه", words: ["سينما", "فسحة", "لعبة", "نادي", "خروجة"] },
];
/* ---------- مطابقة التصنيف بكلمة كاملة (minor 6 — حكم المراجعة) ----------
   تنظيف الكلمة: حذف «ال» البادئة تكراراً، وحذف «ل» البادئة تكراراً،
   وحذف «ب/ف/و/ك» فقط حين تليها «ال» (بالـ/فالـ/والـ/كالـ).
   ولا تُحذف «ب» عمياءً: «بنت» ليست «بـ» + «نت» — وحذفها يعيد
   الخطأ نفسه («بنت» ← «بيت»). والكلمة المفتاحية تُنظَّف بنفس
   القاعدة — فالمطابقة متماثلة على الطرفين. */
function cleanWord(w) {
  let x = String(w || "");
  for (;;) {
    if (x.startsWith("ال")) { x = x.slice(2); continue; }
    if (x.startsWith("ل") && x.length > 1) { x = x.slice(1); continue; }
    if (/^[بفوك]ال/.test(x)) { x = x.slice(1); continue; }
    break;
  }
  return x;
}
function wordsOf(text) {
  return String(text || "").split(/[\s،,؛.!?]+/).filter(Boolean).map(cleanWord).filter(Boolean);
}
function matchCategoryWords(words, entries) {
  for (const entry of entries) {
    for (const w of entry.words) {
      const kw = w.split(/\s+/).map(cleanWord).filter(Boolean);
      if (!kw.length) continue;
      if (kw.length === 1) { if (words.includes(kw[0])) return entry.cat; }
      else {
        for (let i = 0; i + kw.length <= words.length; i++) {
          if (kw.every((k, j) => words[i + j] === k)) return entry.cat;
        }
      }
    }
  }
  return null;
}
function parseVoiceTranscript(text) {
  const t = normalizeDigits(String(text || ""));
  const m = t.match(/(\d+(?:[.,]\d+)?)/);
  const amount = m ? Math.floor(parseFloat(m[1].replace(",", "."))) : 0;
  const category = matchCategoryWords(wordsOf(t), CATEGORY_KEYWORDS);
  return { amount, category, text: String(text || "").trim() };
}

/* ---------- فهم نص إيصال (مبلغ + تاريخ) — دالة نقية قابلة للاختبار ----------
   القاعدة: الرقم بعد «الإجمالي/المجموع/المبلغ» أولاً، وإلا أكبر رقم
   (بعد استبعاد التواريخ). المستخدم يراجع قبل الحفظ دائماً. */
function parseReceiptText(text) {
  const t = normalizeDigits(String(text || ""));
  // تواريخ ISO تُعرَف أولاً وتُحذف كاملة من مرشحي المبلغ (قاعدة 7ب — minor 7).
  const iso = t.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  const noIso = t.replace(/\d{4}[-\/]\d{1,2}[-\/]\d{1,2}/g, " ");
  // أرقام التليفون (01 + 9 أرقام) وأي سلسلة أرقام متواصلة من 10+ أرقام ليست مبلغاً (قاعدة 7أ).
  // التصفية على طول سلسلة الأرقام الخام قبل التحليل — فـparseFloat يسقط الصفر البادئ
  // («0223456789» تصبح 223,456,789 — 9 أرقام — فتمرّ لو صُفّيت على القيمة).
  const amountNums = (s) => (s.match(/\d[\d,]*\.?\d*/g) || []).filter((x) => x.replace(/[^0-9]/g, "").length < 10).map((x) => parseFloat(x.replace(/,/g, ""))).filter((n) => n > 0);
  let amount = 0;
  const lines = noIso.split(/\n/);
  for (const line of lines) {
    if (/الإجمالي|المجموع|المبلغ|Total|TOTAL/i.test(line)) {
      const nums = amountNums(line);
      if (nums.length) { amount = Math.max(...nums); break; }
    }
  }
  if (!amount) {
    const noDates = noIso.replace(/\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}/g, " ");
    const nums = amountNums(noDates);
    amount = nums.length ? Math.max(...nums) : 0;
  }
  let date = null, dateISO = null;
  if (iso) {
    date = `${iso[3]}/${iso[2]}/${iso[1]}`;
    dateISO = `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  } else {
    const dm = t.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (dm) {
      const y = dm[3].length === 2 ? "20" + dm[3] : dm[3];
      date = `${dm[1]}/${dm[2]}/${y}`;
      dateISO = `${y}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}`;
    }
  }
  return { amount, date, dateISO, raw: String(text || "").trim() };
}

/* ---------- فهم نص رسالة بنكية (مبلغ + تاجر + تصنيف + بنك + تاريخ) — دالة نقية ----------
   القاعدة: الرقم يليه «جنيه/ج.م/EGP» أولاً، وإلا أكبر رقم (بعد استبعاد
   التواريخ). التاجر بعد «في/لدى/عند» (آخر موضع — التاجر عادة في آخر
   الرسالة). التصنيف من جدول كلمات التجار ثم كلمات الصوت؛ لو التاجر
   غير معروف التصنيف يبقى null (يتركه المستخدم). المستخدم يراجع قبل
   الحفظ دائماً. */
const MERCHANT_CATEGORIES = [
  { cat: "أكل وشرب", words: ["كارفور", "سبينس", "أوسكار", "هايبر", "سوبر ماركت", "مطعم", "كشك"] },
  { cat: "مواصلات", words: ["أوبر", "كريم", "تاكسي", "مترو", "بنزين"] },
  { cat: "بيت", words: ["كهربا", "مياه", "غاز", "نت", "تليفون"] },
  { cat: "مدارس", words: ["مدرسة", "كتب", "دروس"] },
  { cat: "صحة", words: ["صيدلية", "دكتور", "مستشفى", "دواء"] },
  { cat: "ترفيه", words: ["سينما", "نادي", "نتفليكس"] },
];
const SMS_TEMPLATES = [
  { bank: "البنك الأهلي المصري", key: "nbe", test: "تم خصم 120 جنيه من بطاقتك البنك الأهلي في كارفور" },
  { bank: "بنك مصر", key: "misr", test: "تم خصم 300 جنيه من بطاقة بنك مصر في سبينس" },
  { bank: "CIB", key: "cib", test: "تم خصم 180 جنيه من بطاقة CIB في أوسكار" },
];
function parseSmsText(text) {
  const raw = String(text || "").trim();
  const t = normalizeDigits(raw);
  let amount = 0;
  const amtM = t.match(/(\d[\d,]*\.?\d*)\s*(?:جنيه|ج\.م|EGP|LE|ج)/i);
  if (amtM) amount = Math.floor(parseFloat(amtM[1].replace(/,/g, "")));
  if (!amount) {
    const noDates = t.replace(/\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}/g, " ");
    const nums = (noDates.match(/\d[\d,]*\.?\d*/g) || []).map((s) => parseFloat(s.replace(/,/g, ""))).filter((n) => n > 0);
    amount = nums.length ? Math.floor(Math.max(...nums)) : 0;
  }
  let merchant = "";
  const merchMatches = [...t.matchAll(/(?:في|لدى|عند)\s+([^\n،,؛.!?]+)/g)];
  if (merchMatches.length) {
    const seg = merchMatches[merchMatches.length - 1][1].trim();
    merchant = seg.split(/\s+/).filter((w) => !/^\d/.test(w) && !["بتاريخ", "يوم", "الساعة"].includes(w)).slice(0, 2).join(" ");
  }
  let bank = null;
  if (/الأهلي/.test(t)) bank = "البنك الأهلي المصري";
  else if (/بنك مصر/.test(t)) bank = "بنك مصر";
  else if (/CIB|التجاري الدولي/i.test(t)) bank = "CIB";
  const hay = merchant + " " + t;
  let category = matchCategoryWords(wordsOf(hay), MERCHANT_CATEGORIES);
  if (!category) category = matchCategoryWords(wordsOf(hay), CATEGORY_KEYWORDS);
  let dateISO = null;
  const iso = t.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (iso) {
    dateISO = `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  } else {
    const dm = t.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (dm) {
      const y = dm[3].length === 2 ? "20" + dm[3] : dm[3];
      dateISO = `${y}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}`;
    }
  }
  return { amount, merchant, category, bank, dateISO, raw };
}

/* ---------- 4) الإضافة السريعة ---------- */
function renderAdd() {
  receiptDate = null; // مسح تاريخ إيصال قديم — لو خرج المستخدم بلا حفظ لا يلتصق بحفظ يدوي لاحق (minor 4).
  const q = Store.state.quickAdd;
  const weekly = Store.weeklyAvailable();
  const srSupported = typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  const voiceCard = srSupported
    ? `<button class="card voice-card" id="micBtn" type="button">
    <span class="mic">${icon("mic")}</span>
    <h3>سجّل بصوتك</h3>
    <p>قول: ${q.example}</p>
    <p class="due">يحتاج اتصال بالإنترنت؛ دقة اللهجة المصرية متفاوتة — راجع قبل الحفظ</p>
    <span class="wave" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => `<span style="height:${10 + ((i * 37) % 26)}px;animation-delay:${(i % 7) * 0.12}s"></span>`).join("")}</span>
  </button>`
    : `<div class="card voice-card disabled" aria-disabled="true">
    <span class="mic">${icon("mic")}</span>
    <h3>سجّل بصوتك</h3>
    <p>التسجيل الصوتي غير مدعوم في هذا المتصفح (يشتغل في Chrome وEdge) — الإدخال اليدوي شغال</p>
    <p class="due">حيث يعمل: يحتاج اتصال بالإنترنت؛ دقة اللهجة المصرية متفاوتة — راجع قبل الحفظ</p>
    <span class="chip">غير مدعوم هنا</span>
  </div>`;
  const weekExpsAll = Store.weekExpenses();
  const meAdd = Store.currentMemberObj();
  // قائمة الأسبوع تعرض مصروفات الحساب النشط فقط (الأب يرى الكل).
  const weekExps = weekExpsAll.filter((e) => meAdd.permission === "all" || (e.owner || "father") === meAdd.id);
  const spent = weekExps.reduce((a, e) => a + e.amount, 0);
  const expCats = (Store.state.quickAdd && Store.state.quickAdd.categories) || [];
  const expRows = weekExps.length ? weekExps.map((e) => {
    // وضع التعديل: نفس الصف بيتحول لخانات — المبلغ والتصنيف والتاريخ
    if (editExpId === e.id) {
      return `<div class="card editing">
      <div class="field-label" style="margin:0 2px 8px">تعديل المصروف</div>
      <div style="display:flex;gap:8px;margin-bottom:8px">
        <input class="input num" id="expAmt-${e.id}" type="number" inputmode="numeric" min="1" value="${e.amount}" aria-label="مبلغ المصروف" style="flex:1">
        <input class="input" id="expDate-${e.id}" type="date" value="${e.date}" aria-label="تاريخ المصروف" style="flex:1">
      </div>
      <select class="input" id="expCat-${e.id}" aria-label="تصنيف المصروف" style="width:100%;margin-bottom:10px">${expCats.map((c) => `<option${c === e.category ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <div style="display:flex;gap:8px">
        <button class="btn" type="button" data-exp-save="${e.id}" style="flex:1">حفظ التعديل</button>
        <button class="btn secondary" type="button" data-exp-cancel="1" style="flex:1">إلغاء</button>
      </div>
    </div>`;
    }
    const asking = deleteExpId === e.id;
    return `<div class="list-row">
      <span class="icon-tile">${icon("wallet")}</span>
      <div class="grow"><div class="name">${esc(e.category)}</div><div class="due">${e.date}${e.currency ? ` • ${fmt(e.amountOriginal)} ${esc(e.currency)}` : ""}</div></div>
      <div class="end"><div class="amount num">${fmt(e.amount)}</div>
        <button class="chip" type="button" data-exp-edit="${e.id}">تعديل</button>
        <button class="chip${asking ? " coral" : ""}" type="button" data-exp-del="${asking ? "confirm:" : ""}${e.id}"${asking ? ' style="font-weight:800"' : ""}>${asking ? "متأكد؟ احذف" : "حذف"}</button>
      </div>
    </div>`;
  }).join("") : `<p class="due empty-note">لسه مفيش مصاريف مسجلة هذا الأسبوع.</p>`;
  // قسم «مصاريف محذوفة»: كل محذوف ليه «رجّع» في أي وقت — مش بس شريط
  // الحذف اللي بيختفي بعد ٦ ثواني. نفس فلتر صلاحية قائمة الأسبوع.
  const delRows = Store.deletedExpensesList().filter((d) => meAdd.permission === "all" || (d.expense.owner || "father") === meAdd.id);
  const delSection = delRows.length
    ? `<div class="card" style="margin-top:12px">
    <div class="field-label" style="margin:0 2px 8px">مصاريف محذوفة</div>
    ${delRows.map((d) => `<div class="list-row">
      <span class="icon-tile">${icon("wallet")}</span>
      <div class="grow"><div class="name">${esc(d.expense.category)}</div><div class="due">${d.expense.date}</div></div>
      <div class="end"><div class="amount num">${fmt(d.expense.amount)}</div>
        <button class="chip" type="button" data-exp-restore="${d.expense.id}">رجّع</button>
      </div>
    </div>`).join("")}
  </div>`
    : "";
  const chips = q.categories.map((c) =>
    `<button class="chip ${c === state.category ? "" : "ghost"}" data-cat="${c}" type="button" aria-pressed="${c === state.category}">${c}</button>`).join("");

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>إضافة مصروف</h1></div>
  </header>

  <div class="info-bar">
    <span class="icon-tile">${icon("info")}</span>
    <div>المتاح هذا الأسبوع: <span class="num">${fmt(weekly)}</span> ${curLabel()}<br>
    ${weeklyAfterText(state.amount)}</div>
  </div>

  ${voiceCard}

  <div class="card receipt-card">
    <div class="receipt-top">
      <span class="icon-tile">${icon("clipboard")}</span>
      <div class="grow"><h3>اقرأ إيصال من صورة</h3><p>المبلغ والتاريخ يتملوا تلقائياً — وتراجع قبل الحفظ. تُقرأ داخل المتصفح (Tesseract.js) وتحتاج اتصال أول مرة؛ والدقة محدودة على الصور الضعيفة أو المكتوبة بخط اليد.</p></div>
    </div>
    <label class="btn secondary" for="receiptInput">اختر صورة الإيصال</label>
    <input id="receiptInput" type="file" accept="image/*" hidden>
    <div id="receiptStatus" class="due" role="status" aria-live="polite"></div>
    <div id="receiptPreview" class="receipt-preview" hidden></div>
  </div>

  <a class="card receipt-card" href="#/sms" style="text-decoration:none">
    <div class="receipt-top">
      <span class="icon-tile">${icon("clipboard")}</span>
      <div class="grow"><h3>رسائل البنك</h3><p>الصق رسالة بنكية — المبلغ والتاجر والتصنيف يتملوا تلقائياً، وتراجع قبل الحفظ. على الويب لا قراءة تلقائية — الصق النص بنفسك.</p></div>
    </div>
  </a>

  <div class="field-label"><label for="amountInput">المبلغ</label></div>
  <div class="amount-wrap">
    <input class="amount-input num" id="amountInput" type="number" inputmode="numeric" min="1" max="99999"
      value="${state.amount || ""}" placeholder="120" aria-describedby="amountHint">
    <span class="unit">${curLabel()}</span>
  </div>
  ${(() => {
    const rs = Store.rates();
    const codes = Object.keys(rs).filter((c) => rs[c] > 0);
    if (!codes.length) return "";
    return `<select class="input" id="expCurrency" aria-label="عملة المصروف" style="margin-top:8px">
      <option value="">${curLabel()} (الأساسية)</option>
      ${codes.map((c) => `<option value="${c}">${c} — ١ = ${fmt(rs[c])} ${curLabel()}</option>`).join("")}
    </select>`;
  })()}
  <div id="amountHint" class="due" style="font-size:13.5px;color:var(--ink-soft);margin-top:6px">المثال: ${q.example}</div>

  <div class="field-label">التصنيف</div>
  <div class="chips-row" role="group" aria-label="تصنيف المصروف">${chips}</div>
  <div id="budgetHint" class="due" style="margin-top:6px">${budgetHintText(state.category)}</div>

  <div class="field-label">من محفظة</div>
  <select class="input" id="walletSelect">${Store.wallets().map((w) => `<option value="${w.id}"${w.id === (Store.state.lastWalletId || "wallet-cash") ? " selected" : ""}>${esc(w.name)} — رصيد ${fmt(w.balance)} ${curLabel()}</option>`).join("")}</select>
  <div id="walletWarn" class="due" style="margin-top:6px;color:var(--coral-ink);font-weight:700"></div>

  <button class="btn" id="saveExpenseBtn" type="button" style="margin-top:16px">حفظ المصروف</button>

  <div class="section-title"><h2>مصاريف هذا الأسبوع</h2><span class="chip">صرفت <span class="num">${fmt(spent)}</span> ${curLabel()}</span></div>
  <div class="card tight">${expRows}</div>
  ${delSection}`;
}

/* ---------- 5) إدارة الالتزامات ---------- */
let manageForm = { open: false, editingId: null, kind: "installment" };
let confirmDeleteId = null;
let editRecId = null;   // مستحق في وضع التعديل
let editExpId = null;   // مصروف في وضع التعديل
let deleteExpId = null; // مصروف مستني تأكيد الحذف

/* ---------- سجل المصاريف (#/expenses) — فلاتر محلية بلا كتابة في الحالة ---------- */
let expMonth = null;        // null = أول فتح: آخر شهر فيه مصاريف؛ "" = كل الشهور
let expQuery = "";
let expCatFilter = "";
let expWalletFilter = "";
let expOwnerFilter = "";
let expEditRow = null;      // صف في وضع التعديل داخل السجل
let expUndo = null;         // آخر مصروف اتحذف — للتراجع

/* ---------- إدارة الالتزامات (#/manage) — بحث وفلترة ---------- */
let manageQuery = "";
let manageKind = "";
let manageOnlyOverdue = false;
let manageSort = "keep"; // ترتيب صفوف الالتزامات: زي ما هي / الأكبر مبلغاً / الاسم
let remOverdueOnly = false; // في التذكيرات: اعرض المتأخر بس
let editSeaId = null;   // خطة موسمية في وضع التعديل
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function kindFields(o) {
  switch (o.kind) {
    case "installment": return `${fmt(o.monthly)} ${curLabel()}/شهر • القسط ${o.paid} من ${o.total} • ${o.entity || ""}`;
    case "school": return `${o.child || ""} • ${o.term || ""} • ${fmt(o.monthly)} ${curLabel()}/شهر • القسط ${o.paid} من ${o.total}`;
    case "bill": return `${o.entity || ""} • ${fmt(o.amount)} ${curLabel()}`;
    case "subscription": return `${o.entity || ""} • ${fmt(o.amount)} ${curLabel()} • ${o.renewal || "شهري"}${o.alertBefore ? " • تنبيه قبل الخصم" : ""}`;
    case "gamaya": return `دور ${fmt(o.round)} ${curLabel()} • ${o.turn || ""} • ${o.received ? "قبضت" : "لم تقبض بعد"}`;
    case "debt": return `لـ${o.toWhom || ""} • السداد ${o.repay || ""}${o.private ? " • خاص بالأب" : ""}`;
    case "rent": return `${fmt(o.amount)} ${curLabel()}/شهر`;
    default: return "";
  }
}

function renderManage() {
  const today = new Date();
  const kinds = ["installment", "school", "bill", "subscription", "gamaya", "debt", "rent"];
  const all = Store.obligations();
  const filtered = Store.searchObligations({ q: manageQuery, kind: manageKind, overdueOnly: manageOnlyOverdue, today });
  // الترتيب بيتم جوه كل نوع على حدة (الصفحة مقسّمة أنواع أصلاً)
  const sortList = (list) => {
    const arr = list.slice();
    if (manageSort === "amount") arr.sort((a, b) => Store.obligationAmount(b) - Store.obligationAmount(a));
    else if (manageSort === "name") arr.sort((a, b) => String(a.name).localeCompare(String(b.name), "ar"));
    return arr;
  };
  const sections = kinds.map((k) => {
    const list = sortList(filtered.filter((o) => o.kind === k));
    if (!list.length) return "";
    const rows = list.map((o) => {
      const del = confirmDeleteId === o.id;
      return `<div class="manage-row">
        <div class="list-row">
          <span class="icon-tile ${o.status === "paid" ? "mint" : ""}">${icon(o.icon)}</span>
          <div class="grow"><div class="name">${esc(o.name)}</div><div class="due">${kindFields(o)}</div><div class="due">${dueLine(o, today)}</div>${rolloverLine(o)}</div>
          <div class="end"><div class="amount num">${fmt(Store.obligationAmount(o))}</div>${statusChip(o, today)}</div>
        </div>
        <div class="row-actions">
          ${del
            ? `<button class="btn small danger" data-confirm-del="${o.id}" type="button">تأكيد الحذف</button>
               <button class="btn small secondary" data-cancel-del type="button">إلغاء</button>`
            : `<button class="btn small secondary" data-toggle-paid="${o.id}" type="button">${o.status === "paid" ? "إلغاء الدفع" : (o.kind === "installment" || o.kind === "school" ? "دفع قسط" : "تعليم مدفوع")}</button>
               <button class="btn small secondary" data-edit="${o.id}" type="button">تعديل</button>
               <a class="btn small secondary" href="#/obligation/${o.id}">التفاصيل</a>
               ${["bill", "subscription", "rent"].includes(o.kind) && o.status === "due" ? `<button class="btn small secondary" data-skip="${o.id}" type="button">تخطي هذا الشهر</button>` : ""}
               <button class="btn small secondary" data-del="${o.id}" type="button">حذف</button>`}
        </div>
      </div>`;
    }).join("");
    return `<div class="section-title"><h2>${KIND_LABELS[k]}</h2><span class="chip">${list.length}</span></div>
    <div class="card tight">${rows}</div>`;
  }).join("");

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>إدارة الالتزامات</h1><div class="sub">الأنواع السبعة — إضافة وتعديل وحذف</div></div>
  </header>
  <div class="card">
    <div class="filter-bar">
      <label>بحث
        <input class="field-input" type="text" id="manageSearch" value="${esc(manageQuery)}" placeholder="اسم الالتزام أو الجهة">
      </label>
      <div class="filter-grid">
        <label>النوع
          <select class="input" id="manageKindSel"><option value="">كل الأنواع</option>${kinds.map((k) => `<option value="${k}"${k === manageKind ? " selected" : ""}>${KIND_LABELS[k]}</option>`).join("")}</select>
        </label>
        <label>الترتيب
          <select class="input" id="manageSortSel">
            <option value="keep"${manageSort === "keep" ? " selected" : ""}>زي ما هي</option>
            <option value="amount"${manageSort === "amount" ? " selected" : ""}>الأكبر مبلغاً</option>
            <option value="name"${manageSort === "name" ? " selected" : ""}>الاسم (أ – ي)</option>
          </select>
        </label>
      </div>
    </div>
    <div class="btn-row"><button class="btn ${manageOnlyOverdue ? "" : "secondary"}" id="manageOverdueBtn" type="button">${manageOnlyOverdue ? "متأخر بس ✓" : "متأخر بس"}</button></div>
    <div class="btn-row"><button class="btn secondary" id="manageCsvBtn" type="button">تصدير المعروض CSV</button></div>
    <p class="filter-note">المعروض: ${filtered.length} من ${all.length}</p>
  </div>
  ${filtered.length
    ? sections
    : `<div class="card"><p class="due empty-note">مفيش نتائج مطابقة للفلتر — امسح الفلتر أو ضيف التزام جديد.</p><div class="btn-row"><button class="btn secondary" data-clear-manage type="button">امسح الفلتر</button></div></div>`}
  ${manageForm.open ? renderManageForm() : `<button class="btn" id="openFormBtn" type="button">+ إضافة التزام</button>`}`;
}

const RENEWAL_STATUS_LABELS = { paid: "مدفوع", skipped: "متخطَّى", rolled: "مرحَّل" };
function cycleMonthLabel(m) {
  const parts = (m || "").split("-");
  const y = parseInt(parts[0], 10), idx = parseInt(parts[1], 10);
  if (!y || !idx || idx < 1 || idx > 12) return m;
  return fmtDay(new Date(y, idx - 1, 1)).split(" ")[1] + " " + y;
}

/* ---------- 16) تفاصيل الالتزام + سجل التجديدات (P2-14) ---------- */
let currentObligationId = null;
function renderObligation(id) {
  const o = Store.byId(id || currentObligationId);
  if (!o) return `
  <header class="app-header">
    <button class="icon-btn" data-go="manage" type="button" aria-label="رجوع لإدارة الالتزامات">${icon("back")}</button>
    <div class="title-block"><h1>تفاصيل الالتزام</h1><div class="sub">الالتزام مش موجود</div></div>
  </header>
  <div class="card"><p class="due">الالتزام ده اتحذف أو الرابط غلط.</p></div>`;
  const today = new Date();
  const renewable = ["bill", "subscription", "rent"].includes(o.kind);
  const base = o.kind === "installment" || o.kind === "school" ? o.monthly : o.kind === "gamaya" ? o.round : o.amount || 0;
  const log = Store.renewalsFor(o.id);
  const logRows = log.length ? log.map((c) => `
    <div class="list-row">
      <div class="grow"><div class="name">${cycleMonthLabel(c.month)}</div><div class="due">المبلغ: <span class="num">${fmt(c.amount)}</span> ${curLabel()}</div></div>
      <div class="end"><span class="chip">${RENEWAL_STATUS_LABELS[c.status] || c.status}</span></div>
    </div>`).join("") : `<div class="card"><p class="due empty-note">لسه مفيش دورات مغلقة — أول دورة تتقفل هتظهر هنا.</p></div>`;
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="manage" type="button" aria-label="رجوع لإدارة الالتزامات">${icon("back")}</button>
    <div class="title-block"><h1>${esc(o.name)}</h1><div class="sub">${KIND_LABELS[o.kind]} • ${dueLine(o, today)}</div></div>
  </header>

  <div class="card">
    <div class="list-row">
      <span class="icon-tile ${o.status === "paid" ? "mint" : ""}">${icon(o.icon)}</span>
      <div class="grow"><div class="name">${esc(o.name)}</div><div class="due">${kindFields(o)}</div>${rolloverLine(o)}</div>
      <div class="end"><div class="amount num">${fmt(Store.obligationAmount(o))}</div>${statusChip(o, today)}</div>
    </div>
    <p class="due">المستحق هذا الشهر: <span class="num">${fmt(base)}</span> ${curLabel()}${Store.rolledOverAmount(o) > 0 ? ` + <span class="num">${fmt(Store.rolledOverAmount(o))}</span> ${curLabel()} متبقٍ من الشهر الماضي` : ""}</p>
    ${renewable ? `<p class="due">التجديد التلقائي: ${o.autoRenew === false ? "متوقف" : "مفعّل"} — يتجدد أول كل شهر تلقائياً.</p>` : `<p class="due">الالتزام ده لا يتجدد تلقائياً (${o.kind === "installment" || o.kind === "school" ? "قسط بعدد محدود — ينتهي بسداد آخر قسط" : "ليس فاتورة أو اشتراكاً شهرياً"}).</p>`}
  </div>

  <div class="section-title"><h2>إجراءات</h2></div>
  <div class="card form-card">
    <div class="btn-row wrap">
      <button class="btn secondary" data-ob-toggle-paid="${o.id}" type="button">${o.status === "paid" ? "إلغاء الدفع" : "تعليم مدفوع"}</button>
      ${renewable && o.status === "due" ? `<button class="btn secondary" data-ob-skip="${o.id}" type="button">تخطي هذا الشهر</button>` : ""}
      ${renewable ? `<button class="btn secondary" data-ob-autorenew="${o.id}" type="button">${o.autoRenew === false ? "تفعيل التجديد التلقائي" : "إيقاف التجديد التلقائي"}</button>` : ""}
      <button class="btn secondary" data-ob-edit="${o.id}" type="button">تعديل</button>
      <button class="btn secondary" data-ob-del="${o.id}" type="button">حذف</button>
    </div>
    <p class="due">التخطي مرة واحدة فقط (هذا الشهر) — الالتزام يستأنف الشهر التالي تلقائياً؛ والمبلغ المتخطَّى لا يُرحَّل. الإيقاف الدائم عبر «إيقاف التجديد التلقائي» أو الحذف.</p>
  </div>

  <div class="section-title"><h2>سجل التجديدات</h2><span class="chip">${log.length}</span></div>
  ${log.length ? `<div class="card tight">${logRows}</div>` : logRows}
  <div class="section-title"><h2>توصيل التذكير</h2></div>
  <div class="card form-card">
    <p class="due">الافتراضي: داخل التطبيق + واتساب (بضغطة واحدة). بدّلها لهذا الالتزام بس.</p>
    <div class="row-actions">
      <button class="btn small ${o.delivery === "both" ? "" : "secondary"}" data-ob-delivery="both" type="button">داخل التطبيق + واتساب</button>
      <button class="btn small ${o.delivery === "in_app" ? "" : "secondary"}" data-ob-delivery="in_app" type="button">داخل التطبيق فقط</button>
    </div>
  </div>
  ${o.kind === "gamaya" ? gamayaSection(o, today) : ""}`;
}

/* ---------- 17-ب) دور قبض الجمعية (P2-17) ---------- */
function gamayaSection(o, today) {
  const member = Store.currentMemberObj();
  const isFather = member && member.role === "father";
  const sorted = Store.gamayaMembersSorted(o);
  const next = Store.gamayaNextPayout(o);
  const expected = Store.gamayaPayoutAmount(o);
  const payouts = (o.payouts || []).slice().reverse();
  const orderRows = sorted.map((m) => `<div class="list-row">
      <div class="grow"><div class="name">${esc(m.name)}</div><div class="due">الدور ${m.turn}${next && m.name === next.name ? " — التالي" : ""}</div></div>
      <div class="end">${next && m.name === next.name ? `<span class="chip">التالي</span>` : ""}</div>
    </div>`).join("");
  const payoutRows = payouts.length ? payouts.map((p, idx) => {
    const realIdx = (o.payouts || []).length - 1 - idx;
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("users")}</span>
        <div class="grow"><div class="name">${esc(p.member)} — قبض</div><div class="due">المتوقع: <span class="num">${fmt(p.expected)}</span> ${curLabel()} • المستلم: <span class="num">${fmt(p.received)}</span> ${curLabel()}${p.shortfall > 0 ? ` • <span class="chip coral">ناقص ${fmt(p.shortfall)}</span>` : ""} • ${fmtDay(new Date(p.date + "T00:00:00"))}</div></div>
        <div class="end"><div class="amount num">${fmt(p.received)}</div></div>
      </div>
      ${isFather && p.shortfall > 0 && !p.receivableId ? `<div class="row-actions"><button class="btn small secondary" data-gam-shortfall="${realIdx}" type="button">سجّل الفرق كمستحق على ${esc(p.member)}</button></div>` : ""}
      ${isFather && p.shortfall > 0 && p.receivableId ? `<div class="due">الفرق متسجَّل كمستحق.</div>` : ""}
    </div>`;
  }).join("") : `<div class="card"><p class="due empty-note">لسه مفيش قبض متسجَّل — أول قبض يتسجَّل هيظهر هنا.</p></div>`;
  const logRows = (o.turnLog || []).length ? (o.turnLog || []).slice().reverse().map((l) => `<div class="list-row">
      <div class="grow"><div class="name">تبديل دورين</div><div class="due">${esc(l.a)} ↔ ${esc(l.b)} • ${fmtDay(new Date(l.date + "T00:00:00"))}</div></div>
    </div>`).join("") : "";
  const opts = sorted.map((m) => `<option value="${esc(m.name)}" ${next && m.name === next.name ? "selected" : ""}>${esc(m.name)} (الدور ${m.turn})</option>`).join("");
  return `
  <div class="section-title"><h2>دور القبض</h2><span class="chip">${sorted.length} عضو</span></div>
  <div class="card">
    <div class="list-row">
      <span class="icon-tile">${icon("users")}</span>
      <div class="grow"><div class="name">المساهمة الشهرية (خارج): <span class="num">${fmt(o.round || 0)}</span> ${curLabel()}</div><div class="due">دور القبض الجاي (داخل): ${next ? `${esc(next.name)} — ${o.turn || ""}` : "—"} • مبلغ القبض المحسوب: <span class="num">${fmt(expected)}</span> ${curLabel()} (${o.round || 0} × ${sorted.length})</div></div>
    </div>
    <p class="due">القبض يضاف للمتبقي الشهري كدخل وللمتاح الأسبوعي بمبلغ القبض المستلم؛ والمساهمة الشهرية تستمر في شهر القبض أيضاً (تدفع ${fmt(o.round || 0)} وتقبض ${fmt(expected)} — صافي +${fmt(expected - (o.round || 0))}). القبض تتبع فقط — لا حركة فلوس حقيقية؛ محلي فقط.</p>
  </div>
  <div class="section-title"><h2>ترتيب الأدوار</h2><span class="chip">${sorted.length}</span></div>
  ${sorted.length ? `<div class="card tight">${orderRows}</div>` : `<div class="card"><p class="due empty-note">لسه مفيش أعضاء — عدّل الجمعية وأضف الأعضاء.</p></div>`}
  ${isFather && sorted.length ? `<div class="card form-card">
    <div class="field"><label for="gamSwapA">بدّل دورين</label>
      <select id="gamSwapA" class="field-input">${opts}</select>
      <select id="gamSwapB" class="field-input">${opts}</select>
    </div>
    <button class="btn secondary" id="gamSwapBtn" type="button">تبديل الدورين</button>
    <p class="due">التبديل بخطوتين ويُسجَّل في سجل تبديل الأدوار؛ والتذكير يتبع الترتيب الجديد.</p>
  </div>` : ""}
  ${isFather && sorted.length ? `<div class="card form-card">
    <h2>تسجيل قبض</h2>
    <div class="field"><label for="gamMember">مين قبض؟</label><select id="gamMember" class="field-input">${opts}</select></div>
    <div class="field"><label for="gamExpected">المبلغ المتوقع (${curLabel()})</label><input class="input" id="gamExpected" type="number" min="1" inputmode="numeric" value="${expected}"></div>
    <div class="field"><label for="gamReceived">المبلغ المستلم فعلاً (${curLabel()})</label><input class="input" id="gamReceived" type="number" min="0" inputmode="numeric" placeholder="${expected}"></div>
    <div class="field"><label for="gamDate">تاريخ القبض</label><input class="input" id="gamDate" type="date" value="${isoDay(today)}"></div>
    <button class="btn" id="gamPayoutBtn" type="button">تسجيل القبض</button>
    <p class="due">لو المستلم أقل من المتوقع، الفرق يظهر «ناقص المبلغ» وتقدر تسجّله كمستحق على العضو.</p>
  </div>` : `<div class="card"><p class="due">تسجيل القبض وتبديل الأدوار للأب فقط — أنت تشوف الترتيب والسجل بس.</p></div>`}
  <div class="section-title"><h2>سجل القبض</h2><span class="chip">${payouts.length}</span></div>
  ${payouts.length ? `<div class="card tight">${payoutRows}</div>` : payoutRows}
  ${logRows ? `<div class="section-title"><h2>سجل تبديل الأدوار</h2><span class="chip">${(o.turnLog || []).length}</span></div>
  <div class="card tight">${logRows}</div>` : ""}`;
}

/* ---------- 17) المستحقات — فلوس مستحقة للعيلة (P2-16) ---------- */
const RECEIVABLE_STATUS_LABELS = { open: "مفتوح", received: "مستلم", "written-off": "مشطوب" };
function renderReceivables() {
  const today = new Date();
  const member = Store.currentMemberObj();
  const isFather = member && member.role === "father";
  const list = Store.receivables();
  const open = list.filter((r) => r.status === "open");
  const done = list.filter((r) => r.status !== "open");
  const openTotal = Store.outstandingReceivables();
  const row = (r) => {
    const remaining = Math.max(0, (r.amount || 0) - (r.received || 0));
    const overdue = Store.isReceivableOverdue(r, today);
    const recs = (r.receipts || []).map((x) => `<div class="due">استلم <span class="num">${fmt(x.amount)}</span> ${curLabel()} — ${fmtDay(new Date(x.date + "T00:00:00"))}</div>`).join("");
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("wallet")}</span>
        <div class="grow"><div class="name">${esc(r.debtor)}</div><div class="due">المبلغ: <span class="num">${fmt(r.amount)}</span> ${curLabel()} • ميعاده ${dueText(r.due)}</div><div class="due">${r.status === "open" ? (overdue ? `اتأخر ${Store.receivableOverdueDays(r, today)} يوم` : (r.received > 0 ? `مستلم <span class="num">${fmt(r.received)}</span> ${curLabel()} — متبقٍ <span class="num">${fmt(remaining)}</span>` : "لم يُستلم بعد")) : RECEIVABLE_STATUS_LABELS[r.status]}</div>${recs}</div>
        <div class="end"><div class="amount num">${fmt(remaining)}</div><span class="chip${overdue ? " coral" : ""}">${r.status === "open" ? (overdue ? "متأخر" : "مفتوح") : RECEIVABLE_STATUS_LABELS[r.status]}</span></div>
      </div>
      ${isFather && r.status === "open" ? `<div class="row-actions">
        <input class="input" id="rec-amt-${r.id}" type="number" min="1" inputmode="numeric" placeholder="المبلغ المستلم" style="max-width:140px">
        <button class="btn small secondary" data-rec-receipt="${r.id}" type="button">تسجيل استلام</button>
        <button class="btn small secondary" data-rec-writeoff="${r.id}" type="button">شطب</button>
        <button class="btn small secondary" data-rec-edit="${r.id}" type="button">تعديل</button>
        <button class="btn small secondary" data-rec-del="${r.id}" type="button">حذف</button>
      </div>` : ""}
      ${isFather && editRecId === r.id ? `<div class="card soft" style="margin-top:10px">
        <div class="form-row">
          <label>المدين <input class="field-input" id="rec-edit-debtor-${r.id}" type="text" value="${esc(r.debtor)}"></label>
          <label>المبلغ (${curLabel()}) <input class="field-input" id="rec-edit-amount-${r.id}" type="number" min="1" inputmode="numeric" value="${r.amount}"></label>
          <label>الاستحقاق <input class="field-input" id="rec-edit-due-${r.id}" type="date" value="${esc(isoDue(r.due))}"></label>
        </div>
        <div class="btn-row wrap">
          <button class="btn" data-rec-save="${r.id}" type="button">حفظ التعديل</button>
          <button class="btn secondary" data-rec-edit-cancel="1" type="button">إلغاء</button>
        </div>
      </div>` : ""}
    </div>`;
  };
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>المستحقات</h1><div class="sub">فلوس مستحقة للعيلة — سلف ومستحقات ومرتجعات</div></div>
  </header>
  <p class="due" style="margin-bottom:12px">تسجيل المستحق يخصم مبلغه من المتاح الأسبوعي (الفلوس خرجت)؛ والاستلام يعيده؛ وصافي الدورة الكاملة صفر؛ والمستحق لا يُحسب كمصروف في التقرير. بلا ميزات تحصيل قانوني؛ محلي فقط. قبض الجمعية موديول مستقل ولا يظهر كمستحق.</p>
  <div class="card soft hero-remaining">
    <div class="label">مستحقات مفتوحة</div>
    <div class="big num">${fmt(openTotal)} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">${open.length} مستحق مفتوح — ${done.length} مستلم/مشطوب</div>
  </div>
  ${isFather ? `<div class="card form-card">
    <div class="field"><label for="recDebtor">مين المدين؟</label><input class="input" id="recDebtor" type="text" placeholder="مثال: أحمد"></div>
    <div class="field"><label for="recAmount">المبلغ (${curLabel()})</label><input class="input" id="recAmount" type="number" min="1" inputmode="numeric" placeholder="2000"></div>
    <div class="field"><label for="recDue">ميعاد الاستحقاق</label><input class="input" id="recDue" type="date"></div>
    <button class="btn" id="addRecBtn" type="button">+ تسجيل مستحق</button>
  </div>` : `<div class="card"><p class="due">التسجيل والتعديل للأب فقط — أنت تشوف القائمة بس.</p></div>`}
  <div class="section-title"><h2>مفتوحة</h2><span class="chip">${open.length}</span></div>
  ${open.length ? `<div class="card tight">${open.map(row).join("")}</div>` : `<div class="card"><p class="due empty-note">لسه مفيش مستحقات مفتوحة — سجّل أول مستحق.</p></div>`}
  ${done.length ? `<div class="section-title"><h2>مستلمة / مشطوبة</h2><span class="chip">${done.length}</span></div>
  <div class="card tight">${done.map(row).join("")}</div>` : ""}`;
}

/* ---------- 18) المصاريف الموسمية/السنوية (P2-15) ---------- */
function renderSeasonal() {
  const today = new Date();
  const member = Store.currentMemberObj();
  const isFather = member && member.role === "father";
  const plans = Store.seasonalPlans();
  const active = plans.filter((p) => p.status === "active");
  const done = plans.filter((p) => p.status !== "active");
  const monthlyTotal = Store.seasonalMonthlyTotal(today);
  const savedTotal = plans.reduce((a, p) => a + (p.saved || 0), 0);
  const row = (p) => {
    const monthly = Store.seasonalMonthly(p, today);
    const shortfall = Store.seasonalShortfall(p, today);
    const pct = p.target > 0 ? Math.min(100, Math.round((p.saved || 0) / p.target * 100)) : 0;
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("calendar")}</span>
        <div class="grow"><div class="name">${esc(p.name)}${p.status === "done" ? ` <span class="chip" style="background:var(--mint);color:var(--mint-ink)">مكتملة</span>` : ""}</div><div class="due">${SEASONAL_TEMPLATE_LABELS[p.template] || "مخصص"} • الهدف: <span class="num">${fmt(p.target)}</span> ${curLabel()} • ميعاده ${dueText(p.due)}</div><div class="due">مدخر <span class="num">${fmt(p.saved || 0)}</span> ${curLabel()} (${pct}%)${p.status === "active" ? ` • الحجز الشهري: <span class="num">${fmt(monthly)}</span> ${curLabel()}${p.monthlyOverride ? " (تجاوز يدوي)" : ""}` : ""}${shortfall > 0 ? ` • <span class="chip coral">متأخر ${fmt(shortfall)}</span>` : ""}</div></div>
        <div class="end"><div class="amount num">${fmt(p.target)}</div><span class="chip">${p.status === "done" ? "مكتملة" : "نشطة"}</span></div>
      </div>
      ${isFather && p.status === "active" ? `<div class="row-actions">
        <input class="input" id="sea-save-${p.id}" type="number" min="1" inputmode="numeric" placeholder="ادخرت كام؟" style="max-width:140px">
        <button class="btn small secondary" data-sea-save="${p.id}" type="button">تسجيل ادخار</button>
        <input class="input" id="sea-amt-${p.id}" type="number" min="1" inputmode="numeric" placeholder="المبلغ الفعلي" style="max-width:140px">
        <button class="btn small secondary" data-sea-done="${p.id}" type="button">تسجيل المصروف وإتمام الخطة</button>
        <button class="btn small secondary" data-sea-edit="${p.id}" type="button">تعديل</button>
        <button class="btn small secondary" data-sea-del="${p.id}" type="button">حذف</button>
      </div>` : ""}
      ${isFather && editSeaId === p.id ? `<div class="card soft" style="margin-top:10px">
        <div class="form-row">
          <label>اسم الخطة <input class="field-input" id="sea-edit-name-${p.id}" type="text" value="${esc(p.name)}"></label>
          <label>الهدف (${curLabel()}) <input class="field-input" id="sea-edit-target-${p.id}" type="number" min="1" inputmode="numeric" value="${p.target}"></label>
        </div>
        <div class="form-row">
          ${arabicDateField("sea-edit-due-" + p.id, isoDue(p.due), "ميعاد الاستحقاق")}
          <label>حجز شهري يدوي (اختياري) <input class="field-input" id="sea-edit-monthly-${p.id}" type="number" min="1" inputmode="numeric" value="${p.monthlyOverride || ""}"></label>
        </div>
        <div class="btn-row wrap">
          <button class="btn" data-sea-edit-save="${p.id}" type="button">حفظ التعديل</button>
          <button class="btn secondary" data-sea-edit-cancel="1" type="button">إلغاء</button>
        </div>
      </div>` : ""}
    </div>`;
  };
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>مصاريف موسمية</h1><div class="sub">ادخر شهرياً لمصروف كبير جاي — دخول مدارس، رمضان، عيد، رخصة</div></div>
  </header>
  <p class="due" style="margin-bottom:12px">الحجز تخصيص محلي فقط — بلا حجز بنكي حقيقي؛ والتواريخ يدخلها المستخدم. التاريخ الهجري: تدخل التاريخ الميلادي لذلك العام، وتتكرر الخطة سنوياً على نفس التاريخ الميلادي؛ والتقويم الهجري بند لاحق. الحجز الشهري محسوب (الهدف ÷ الشهور المتبقية) ويُعاد حسابه تلقائياً — وحصته الأسبوعية (÷ 4) تخصم من المتاح الأسبوعي.</p>
  <div class="card soft hero-remaining">
    <div class="label">حجز شهري إجمالي (موسمي)</div>
    <div class="big num">${fmt(monthlyTotal)} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">${active.length} خطة نشطة — مدخر حتى الآن: <span class="num">${fmt(savedTotal)}</span> ${curLabel()}</div>
  </div>
  ${isFather ? `<div class="card form-card">
    <div class="field"><label for="seaTemplate">القالب</label><select id="seaTemplate" class="field-input">${Object.entries(SEASONAL_TEMPLATE_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
    <div class="field"><label for="seaName">اسم المصروف الموسمي</label><input class="input" id="seaName" type="text" placeholder="مثال: دخول مدارس سبتمبر"></div>
    <div class="field"><label for="seaTarget">الهدف (${curLabel()})</label><input class="input" id="seaTarget" type="number" min="1" inputmode="numeric" placeholder="8000"></div>
    <div class="field">${arabicDateField("seaDue", "", "ميعاد الاستحقاق")}</div>
    <div class="field"><label for="seaOverride">حجز شهري يدوي (اختياري — اتركه فاضياً للحساب التلقائي)</label><input class="input" id="seaOverride" type="number" min="1" inputmode="numeric" placeholder=""></div>
    <button class="btn" id="addSeaBtn" type="button">+ إضافة خطة موسمية</button>
  </div>` : `<div class="card"><p class="due">إضافة الخطط والتسجيل للأب فقط — أنت تشوف الخطط بس.</p></div>`}
  <div class="section-title"><h2>خطط نشطة</h2><span class="chip">${active.length}</span></div>
  ${active.length ? `<div class="card tight">${active.map(row).join("")}</div>` : `<div class="card"><p class="due empty-note">لسه مفيش خطط موسمية — أضف أول خطة (دخول مدارس، رمضان، عيد، رخصة).</p></div>`}
  ${done.length ? `<div class="section-title"><h2>مكتملة</h2><span class="chip">${done.length}</span></div>
  <div class="card tight">${done.map(row).join("")}</div>` : ""}`;
}

/* ---------- 19) طلبات مصروف الأولاد (P2-20) ---------- */
function renderRequests() {
  const today = new Date();
  const member = Store.currentMemberObj();
  const isFather = member && member.role === "father";
  const isKid = member && member.permission === "envelope";
  const pending = Store.pendingRequests();
  const done = Store.requests().filter((r) => r.status !== "pending");
  const envLeft = Store.envelopeRemaining("kids", today);
  const STATUS_LABELS = { pending: "معلَّق", approved: "موافَق", rejected: "مرفوض", cancelled: "ملغى" };
  const row = (r) => `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("users")}</span>
        <div class="grow"><div class="name">${esc(r.memberName)} — <span class="num">${fmt(r.amount)}</span> ${curLabel()}</div><div class="due">${esc(r.reason)} • ${fmtDay(new Date(r.createdAt + "T00:00:00"))}</div>${r.status === "rejected" && r.rejectReason ? `<div class="due" style="color:var(--coral-ink);font-weight:700">سبب الرفض: ${esc(r.rejectReason)}</div>` : ""}</div>
        <div class="end"><span class="chip${r.status === "rejected" ? " coral" : ""}">${STATUS_LABELS[r.status] || r.status}</span></div>
      </div>
      ${isFather && r.status === "pending" ? `<div class="row-actions">
        <button class="btn small" data-req-approve="${r.id}" type="button">موافقة</button>
        <input class="input" id="req-reason-${r.id}" type="text" placeholder="سبب الرفض (إلزامي)" style="max-width:200px">
        <button class="btn small secondary" data-req-reject="${r.id}" type="button">رفض</button>
      </div>` : ""}
      ${isKid && r.status === "pending" && r.memberId === member.id ? `<div class="row-actions">
        <button class="btn small secondary" data-req-cancel="${r.id}" type="button">إلغاء الطلب</button>
      </div>` : ""}
    </div>`;
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>طلبات المصروف</h1><div class="sub">الأولاد يطلبون من ظرفهم — والأب يوافق أو يرفض داخل التطبيق</div></div>
  </header>
  <p class="due" style="margin-bottom:12px">الموافقة تخصم من ظرف الولد فقط (سقف تخصيص لا وعاء منفصل) ولا تغيّر المتاح الأسبوعي للعائلة؛ والصرف الفعلي يُسجَّل كمصروف (المالك = الولد) ويخصم من المتاح حينها. بلا دفع/واتساب للطلبات في v1.</p>
  <div class="card soft hero-remaining">
    <div class="label">المتبقي في ظرف الأولاد هذا الأسبوع</div>
    <div class="big num">${fmt(envLeft === null ? 0 : envLeft)} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">الظرف الأسبوعي: <span class="num">${fmt(Store.state.kidsEnvelope.weekly)}</span> ${curLabel()}${envLeft !== null && envLeft < 0 ? ` — <span class="chip coral">تجاوز بـ ${fmt(-envLeft)}</span>` : ""}</div>
  </div>
  ${isKid ? `<div class="card form-card">
    <div class="field"><label for="reqAmount">المبلغ (${curLabel()})</label><input class="input" id="reqAmount" type="number" min="1" inputmode="numeric" placeholder="200"></div>
    <div class="field"><label for="reqReason">السبب</label><input class="input" id="reqReason" type="text" placeholder="مثال: كتب"></div>
    <div id="reqWarn" class="due" style="color:var(--coral-ink);font-weight:700" hidden></div>
    <button class="btn" id="addReqBtn" type="button">+ إرسال الطلب</button>
  </div>` : isFather ? `<div class="card"><p class="due">الطلبات للأولاد فقط — أنت توافق أو ترفض.</p></div>` : `<div class="card"><p class="due">الطلبات للأولاد فقط — أنت تشوفها قراءة فقط.</p></div>`}
  <div class="section-title"><h2>طلبات معلقة</h2><span class="chip">${pending.length}</span></div>
  ${pending.length ? `<div class="card tight">${pending.map(row).join("")}</div>` : `<div class="card"><p class="due empty-note">مفيش طلبات معلقة.</p></div>`}
  ${done.length ? `<div class="section-title"><h2>سجل الطلبات</h2><span class="chip">${done.length}</span></div>
  <div class="card tight">${done.map(row).join("")}</div>` : ""}`;
}

/* ---------- 20) الفلوس المحررة عند انتهاء قسط (P2-21) ---------- */
function renderFreed() {
  const today = new Date();
  const member = Store.currentMemberObj();
  const isFather = member && member.role === "father";
  const total = Store.freedTotal();
  const entries = Store.freedEntries();
  const sugg = Store.freedSuggestions(today, total);
  const suggLabel = (s) => {
    if (s.type === "goal") return `+${fmt(s.amount)} شهرياً لـ${s.goalName} → تكتمل في ${s.targetDate || "—"}`;
    if (s.type === "obligation") return `+${fmt(s.amount)} شهرياً لـ${s.obligationName} — يخلص بدري`;
    if (s.type === "seasonal") return `+${fmt(s.amount)} شهرياً لـ${s.planName} — يغطي العجز ${fmt(s.shortfall)}`;
    return `+${fmt(s.amount)} شهرياً للمتاح الأسبوعي`;
  };
  const row = (f) => {
    const goals = Store.goals();
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("wallet")}</span>
        <div class="grow"><div class="name">${esc(f.obligationName)} — <span class="num">${fmt(f.amount)}</span> ${curLabel()} شهرياً</div><div class="due">تحرر في ${fmtDay(new Date(f.freedAt + "T00:00:00"))}${f.note === "deleted" ? " — حُذف الالتزام" : ""}${f.status === "goal" ? ` — مخصَّص لهدف ${esc(f.goalName || "")}` : f.status === "weekly" ? " — مخصَّص للمتاح الأسبوعي" : f.status === "debt" ? ` — مخصَّص لدين ${esc(f.debtName || "")}${f.once ? " (لمرة واحدة)" : " (شهري)"}` : " — بلا تخصيص"}</div></div>
        <div class="end"><span class="chip${f.status === "unallocated" ? "" : " mint"}">${f.status === "unallocated" ? "بلا تخصيص" : f.status === "weekly" ? "للمتاح الأسبوعي" : f.status === "debt" ? "لدين" : "لهدف"}</span></div>
      </div>
      ${isFather && f.status === "unallocated" ? `<div class="row-actions">
        <select class="input" id="freed-goal-${f.id}" style="max-width:180px">${goals.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join("")}</select>
        <button class="btn small" data-freed-goal="${f.id}" type="button">خصّص لهدف</button>
        <button class="btn small secondary" data-freed-weekly="${f.id}" type="button">خصّص للمتاح الأسبوعي</button>
      </div>` : ""}
      ${isFather && f.status !== "unallocated" ? `<div class="row-actions">
        <button class="btn small secondary" data-freed-unalloc="${f.id}" type="button">إلغاء التخصيص</button>
      </div>` : ""}
    </div>`;
  };
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>فلوس محررة</h1><div class="sub">أقساط انتهت — أعد توزيع مبلغها الشهري</div></div>
  </header>
  <p class="due" style="margin-bottom:12px">إعادة التوزيع خطة (لا حركة بنكية)؛ والمبلغ المحرر شهري متكرر حتى يُخصَّص؛ والتخصيص لهدف شهري حتى يتغير؛ والتخصيص للمتاح الأسبوعي يضيف حصة أسبوعية (المبلغ الشهري ÷ 4).</p>
  <div class="card soft hero-remaining">
    <div class="label">تحرر شهرياً — بلا تخصيص</div>
    <div class="big num">${fmt(total)} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">سجلات محررة: ${entries.length}</div>
  </div>
  ${sugg.length ? `<div class="section-title"><h2>اقتراحات</h2></div>
  <div class="card tight">${sugg.map((s) => `<div class="list-row"><span class="icon-tile">${icon("flag")}</span><div class="grow"><div class="name">${esc(suggLabel(s))}</div></div></div>`).join("")}</div>` : ""}
  <div class="section-title"><h2>سجل الفلوس المحررة</h2><span class="chip">${entries.length}</span></div>
  ${entries.length ? `<div class="card tight">${entries.map(row).join("")}</div>` : `<div class="card"><p class="due empty-note">لسه مفيش أقساط انتهت — سجّل آخر دفعة لقسط وسيظهر مبلغه المحرر هنا.</p></div>`}`;
}

/* ---------- 21) محافظ متعددة (P2-22) ---------- */
function renderWallets() {
  const member = Store.currentMemberObj();
  const isFather = member && member.role === "father";
  const ws = Store.wallets();
  const total = Store.walletsTotal();
  const trs = Store.transfers();
  const row = (w) => {
    const exps = Store.walletExpenses(w.id).length;
    const neg = w.balance < 0;
    // سبب رفض الحذف ظاهر على البطاقة قبل ما المستخدم يجرّب (السلوك نفسه ما اتغيرش).
    const noDeleteWhy = w.balance !== 0
      ? `مش هتتحذف: فيها رصيد ${fmt(w.balance)} ${curLabel()} — انقل الرصيد لمحفظة تانية الأول`
      : exps > 0
        ? `مش هتتحذف: عليها ${exps} مصروف مسجَّل — الحذف بيتاح للمحافظ الفاضية بس`
        : "";
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("wallet")}</span>
        <div class="grow"><div class="name">${esc(w.name)}</div><div class="due">${exps} مصروف مسجَّل من هذه المحفظة</div>${noDeleteWhy ? `<div class="due" style="color:var(--coral-ink)">${noDeleteWhy}</div>` : ""}</div>
        <div class="end"><div class="amount num">${fmt(w.balance)}</div><div class="due">${curLabel()}${neg ? ` • <span style="color:var(--coral-ink);font-weight:700">سالب ${fmt(-w.balance)}</span>` : ""}</div></div>
      </div>
      ${isFather ? `<div class="row-actions">
        <input class="field-input" type="text" id="wallet-rename-${w.id}" value="${esc(w.name)}" style="max-width:160px" aria-label="إعادة تسمية ${esc(w.name)}">
        <button class="btn small secondary" data-wallet-rename="${w.id}" type="button">إعادة تسمية</button>
        <button class="btn small secondary" data-wallet-del="${w.id}" type="button">حذف</button>
      </div>` : ""}
    </div>`;
  };
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>محافظي</h1><div class="sub">فين الفلوس؟ — أرصدة تدخلها بنفسك، بلا ربط بنكي</div></div>
  </header>
  <p class="due" style="margin-bottom:12px">المحافظ عرض منفصل (فين الفلوس) — والمتاح الأسبوعي أساسه المبلغ الأسبوعي اللي حددته ناقص مصاريف الأسبوع — والراتب والمحجوز يحددان المتبقي الشهري فقط؛ والمصروف يخصم من رصيد المحفظة المختارة ومن المتاح الأسبوعي معاً؛ والتحويل تسجيل محلي فقط (لا حركة فلوس حقيقية).</p>
  <div class="card soft hero-remaining">
    <div class="label">إجمالي المحافظ</div>
    <div class="big num">${fmt(total)} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">${ws.length} محافظ</div>
  </div>
  <div class="section-title"><h2>المحافظ</h2></div>
  <div class="card tight">${ws.map(row).join("")}</div>
  ${isFather ? `<div class="section-title"><h2>إضافة محفظة</h2></div>
  <div class="card form-card">
    <div class="form-row">
      <label>اسم المحفظة
        <input class="field-input" type="text" id="walName" placeholder="مثال: محفظة السفر">
      </label>
      <label>الرصيد الأولي (${curLabel()})
        <input class="field-input" type="number" inputmode="numeric" min="0" id="walBalance" value="" placeholder="مثال: 500">
      </label>
    </div>
    <div class="btn-row"><button class="btn" id="addWalletBtn" type="button">إضافة المحفظة</button></div>
  </div>
  <div class="section-title"><h2>تحويل بين المحافظ</h2></div>
  <div class="card form-card">
    <div class="form-row">
      <label>من محفظة
        <select class="input" id="trFrom">${ws.map((w) => `<option value="${w.id}">${esc(w.name)} (${fmt(w.balance)})</option>`).join("")}</select>
      </label>
      <label>إلى محفظة
        <select class="input" id="trTo">${ws.map((w) => `<option value="${w.id}">${esc(w.name)} (${fmt(w.balance)})</option>`).join("")}</select>
      </label>
    </div>
    <div class="form-row">
      <label>المبلغ (${curLabel()})
        <input class="field-input" type="number" inputmode="numeric" min="1" id="trAmount" placeholder="مثال: 1000">
      </label>
      <label>التاريخ
        <input class="field-input" type="date" id="trDate" value="${isoDay(new Date())}">
      </label>
    </div>
    <p class="due">التحويل سجل واحد — لا مصروف ولا دخل؛ ولا يغيّر المتاح الأسبوعي ولا إجماليات التقرير.</p>
    <div class="btn-row"><button class="btn" id="addTransferBtn" type="button">تسجيل التحويل</button></div>
  </div>` : `<p class="due" style="margin:12px 0">إضافة المحافظ والتحويلات للأب فقط — أنت تشوف الأرصدة بس.</p>`}
  <div class="section-title"><h2>سجل التحويلات</h2><span class="chip">${trs.length}</span></div>
  ${trs.length ? `<div class="card tight">${trs.map((t) => `<div class="list-row"><span class="icon-tile">${icon("wallet")}</span><div class="grow"><div class="name">من ${esc(t.fromName)} إلى ${esc(t.toName)}</div><div class="due">${fmtDay(new Date(t.date + "T00:00:00"))}</div></div><div class="end"><div class="amount num">${fmt(t.amount)}</div></div></div>`).join("")}</div>` : `<div class="card"><p class="due empty-note">لسه مفيش تحويلات مسجلة.</p></div>`}`;
}

/* ---------- 22) تقويم مواعيد الدفع (P2-25) ---------- */
const AR_MONTH_NAMES = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let calDay = null;

function renderCalendar() {
  const today = new Date();
  const { daysInMonth, firstOffset } = Store.calendarMonth(calYear, calMonth);
  const items = Store.calendarItems(calYear, calMonth, today);
  const byDay = {};
  for (const it of items) (byDay[it.day] = byDay[it.day] || []).push(it);
  const title = `${AR_MONTH_NAMES[calMonth]} ${calYear}`;
  const weekNames = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
  const isCurrentMonth = calYear === today.getFullYear() && calMonth === today.getMonth();
  const cells = [];
  for (let i = 0; i < firstOffset; i++) cells.push(`<div class="cal-cell empty"></div>`);
  for (let d = 1; d <= daysInMonth; d++) {
    const dayItems = byDay[d] || [];
    const overdue = dayItems.some((it) => it.overdue);
    const isToday = isCurrentMonth && d === today.getDate();
    cells.push(`<button class="cal-cell${isToday ? " today" : ""}${calDay === d ? " selected" : ""}" data-cal-day="${d}" type="button">
      <span class="cal-num num">${d}</span>
      ${dayItems.length ? `<span class="cal-badge">${dayItems.length}</span>` : ""}
      ${overdue ? `<span class="cal-over">متأخر</span>` : ""}
    </button>`);
  }
  const sheet = calDay ? (() => {
    const dayItems = byDay[calDay] || [];
    if (!dayItems.length) return `<div class="card"><p class="due empty-note">لا استحقاقات في يوم ${calDay} ${AR_MONTH_NAMES[calMonth]}.</p></div>`;
    const member = Store.currentMemberObj();
    const isFather = member && member.role === "father";
    const row = (it) => {
      const kindLabel = it.recurring ? "فاتورة متكررة" : it.kind === "obligation" ? "التزام" : it.kind === "receivable" ? "مستحق لك" : it.kind === "gamaya-payout" ? "قبض الجمعية" : it.kind === "seasonal" ? "موسمي" : "تذكير موسمي";
      const typeLabel = it.type === "payout" ? "قبض" : it.type === "reminder" ? `تذكير (قبل ${it.reminderDays} يوم)` : "مستحق";
      let statusLabel;
      if (it.status === "paid") statusLabel = "مدفوع";
      else if (it.status === "skipped") statusLabel = "متخطَّى";
      else if (it.status === "overdue") {
        const o = it.obligationId ? Store.byId(it.obligationId) : null;
        const r = it.receivableId ? Store.receivableById(it.receivableId) : null;
        const n = o ? Store.overdueDays(o, today) : r ? Store.receivableOverdueDays(r, today) : 0;
        statusLabel = `متأخر ${n} يوم`;
      } else statusLabel = "غير مدفوع";
      const payBtn = isFather && it.kind === "obligation" && !it.recurring && it.status !== "paid"
        ? `<button class="btn small" data-cal-pay="${it.obligationId}" type="button">تم الدفع</button>` : "";
      const recBtn = isFather && it.kind === "receivable"
        ? `<button class="btn small" data-cal-rec="${it.receivableId}" type="button">تم الاستلام</button>` : "";
      const link = it.obligationId ? `<a class="link" href="#/obligation/${it.obligationId}">التفاصيل</a>` : "";
      return `<div class="manage-row">
        <div class="list-row">
          <span class="icon-tile${it.type === "payout" ? " mint" : ""}">${icon(it.kind === "receivable" || it.kind === "gamaya-payout" ? "wallet" : "calendar")}</span>
          <div class="grow"><div class="name">${esc(it.name)}</div><div class="due">${kindLabel} • ${typeLabel} • ${statusLabel}</div></div>
          <div class="end"><div class="amount num">${fmt(it.amount)}</div><div class="due">${curLabel()}</div></div>
        </div>
        ${(payBtn || recBtn || link) ? `<div class="row-actions">${payBtn}${recBtn}${link}</div>` : ""}
      </div>`;
    };
    return `<div class="section-title"><h2>يوم ${calDay} ${AR_MONTH_NAMES[calMonth]}</h2><span class="chip">${dayItems.length}</span></div>
    <div class="card tight">${dayItems.map(row).join("")}</div>`;
  })() : "";
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>تقويم الدفع</h1><div class="sub">الشهر كاملاً بنظرة واحدة — عرض فقط</div></div>
  </header>
  <p class="due" style="margin-bottom:12px">عرض فقط — التعديل من التقويم يفتح شاشة الالتزام؛ والمحافظ والأهداف لا تظهر هنا؛ واليوم الذي فيه أكثر من بند يعرض شارة عدد؛ والأيام المتأخرة معلَّمة بالمرجاني.</p>
  <div class="cal-nav">
    <button class="btn secondary" data-cal-prev type="button" aria-label="الشهر السابق">‹</button>
    <div class="cal-title">${title}</div>
    <button class="btn secondary" data-cal-next type="button" aria-label="الشهر التالي">›</button>
  </div>
  ${items.length ? `<div class="cal-week">${weekNames.map((w) => `<div class="cal-weekday">${w}</div>`).join("")}</div>
  <div class="cal-grid">${cells.join("")}</div>` : `<div class="card"><p class="due" style="padding:16px 4px;text-align:center">لا استحقاقات في هذا الشهر</p></div>`}
  ${sheet}`;
}

/* ---------- 23) إدارة الاشتراكات (P2-23) ---------- */
function subDaysChip(days) {
  if (days === null || days === undefined) return "";
  if (days === 0) return ` <span class="chip">يتجدد النهارده</span>`;
  if (days === 1) return ` <span class="chip">بعد يوم</span>`;
  if (days >= 3 && days <= 10) return ` <span class="chip">بعد ${days} أيام</span>`;
  return ` <span class="chip">بعد ${days} يوم</span>`;
}

function renderSubscriptions() {
  const today = new Date();
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const daysLeft = (o) => {
    const d = Store.subscriptionNextRenewal(o, today);
    return d ? Math.round((d - midnight) / 86400000) : null;
  };
  const subs = Store.subscriptions().slice().sort((a, b) => {
    const ca = a.status === "cancelled" ? 1 : 0;
    const cb = b.status === "cancelled" ? 1 : 0;
    if (ca !== cb) return ca - cb;
    const da = Store.subscriptionNextRenewal(a, today);
    const db = Store.subscriptionNextRenewal(b, today);
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return da - db;
  });
  const upcoming = Store.subscriptionsUpcoming(30, today);
  const upcomingTotal = Store.subscriptionsUpcomingTotal(30, today);
  const annualTotal = Store.subscriptionsAnnualTotal();
  const total = Store.subscriptionsMonthlyTotal();
  const overdue = Store.subscriptionsOverdueTotal();
  const reminders = Store.subscriptionCancelReminders(today);
  const member = Store.currentMemberObj();
  const isFather = member && member.role === "father";
  const card = (o) => {
    const monthly = Store.subscriptionMonthlyAmount(o);
    const cancelled = o.status === "cancelled";
    const due = parseDue(o.due, today.getFullYear());
    const dueLabel = due ? fmtDay(due) : "بلا تاريخ تجديد";
    const amountLine = o.billing === "yearly"
      ? `سنوي — ${fmt(monthly)}/شهر (سنوي ${fmt(o.amount)})`
      : `${fmt(monthly)} شهرياً`;
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("bell")}</span>
        <div class="grow"><div class="name">${esc(o.name)}${cancelled ? ` <span style="color:var(--ink-soft)">(ملغاة)</span>` : ""}${cancelled ? "" : subDaysChip(daysLeft(o))}</div>
        <div class="due">${amountLine} • يتجدد ${dueLabel}${cancelled && o.cancelledAt ? ` • أُلغيت في ${o.cancelledAt}` : ""}${!cancelled && (o.rolledOver || 0) ? ` • متأخر ${fmt(o.rolledOver)}` : ""}</div></div>
        <div class="end"><div class="amount num">${fmt(monthly)}</div><div class="due">${curLabel()}/شهر</div></div>
      </div>
      ${isFather ? `<div class="row-actions">${cancelled
        ? `<button class="btn small" data-sub-react="${o.id}" type="button">إعادة التفعيل</button>`
        : `<button class="btn small" data-sub-cancel="${o.id}" type="button">أُلغي</button>`}<a class="link" href="#/obligation/${o.id}">التفاصيل</a></div>` : ""}
    </div>`;
  };
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>الاشتراكات</h1><div class="sub">ملخص شهري + تواريخ تجديد + تذكير إلغاء</div></div>
  </header>
  <p class="due" style="margin-bottom:12px">الاشتراكات التزامات (سجل واحد، عرضان — والإلغاء من أي شاشة يحدّث الأخرى)؛ وبلا إلغاء تلقائي (المستخدم يلغي لدى المزود)؛ والمبالغ يدخلها المستخدم؛ ومحلي فقط.</p>
  <div class="card soft">
    <div class="label">الإجمالي الشهري للاشتراكات النشطة — ${subs.filter((o) => o.status !== "cancelled").length} اشتراك</div>
    <div class="big num num-md">${fmt(total)} <span class="unit">${curLabel()}/شهر</span></div>
    ${overdue ? `<div class="due" style="color:var(--coral-ink);font-weight:700">متأخر ${fmt(overdue)} ${curLabel()} — منفصل عن الإجمالي</div>` : ""}
  </div>
  <div class="card tight">
    <div class="list-row">
      <span class="icon-tile">${icon("calendar")}</span>
      <div class="grow"><div class="name">تكلفة السنة</div><div class="due">الاشتراكات النشطة على ١٢ شهر</div></div>
      <div class="end"><div class="amount num">${fmt(annualTotal)}</div><div class="due">${curLabel()}/سنة</div></div>
    </div>
    <div class="list-row">
      <span class="icon-tile">${icon("bell")}</span>
      <div class="grow"><div class="name">جاي خلال ٣٠ يوم</div><div class="due">${upcoming.length ? upcoming.length + " تجديد مستحق" : "مفيش تجديد في الفترة دي"}</div></div>
      <div class="end"><div class="amount num">${fmt(upcomingTotal)}</div><div class="due">${curLabel()}</div></div>
    </div>
  </div>

  <div class="section-title"><h2>أقرب التجديدات (٣٠ يوم)</h2><span class="chip">${upcoming.length}</span></div>
  ${upcoming.length ? `<div class="card tight">${upcoming.map((x) => `<div class="list-row">
      <span class="icon-tile">${icon("bell")}</span>
      <div class="grow"><div class="name">${esc(x.obligation.name)}${subDaysChip(x.days)}</div><div class="due">يتجدد ${fmtDay(x.date)} • ${x.obligation.billing === "yearly" ? "سنوي" : "شهري"}</div></div>
      <div class="end"><div class="amount num">${fmt(x.charge)}</div><div class="due">${curLabel()}</div></div>
    </div>`).join("")}</div>` : `<div class="card"><div class="empty-note">مفيش تجديد خلال ٣٠ يوم — أي اشتراك بتاريخ قريب هيظهر هنا لوحده.</div></div>`}

  ${reminders.length ? `<div class="section-title"><h2>تذكير إلغاء</h2></div>
  <div class="card soft">${reminders.map((r) => `<div class="list-row"><span class="icon-tile">${icon("bell")}</span><div class="grow"><div class="name">${esc(r.obligation.name)}</div><div class="due">${r.kind === "cancel-today" ? "يتجدد اليوم — ألغه قبل التجديد إن أردت" : "يتجدد بعد 3 أيام — ألغه قبل التجديد إن أردت"}</div></div></div>`).join("")}</div>` : ""}
  <div class="section-title"><h2>كل الاشتراكات</h2><span class="chip">${subs.length}</span></div>
  <div class="card tight">${subs.length ? subs.map(card).join("") : "لسه مفيش اشتراكات مسجلة."}</div>
  ${isFather ? `<div class="section-title"><h2>أضف اشتراكاً</h2></div>
  <div class="card soft">
    <div class="form-row"><label>الاسم <input class="field-input" id="subName" placeholder="مثلاً: نتفليكس"></label>
    <label>المبلغ (${curLabel()}) <input class="field-input" type="number" inputmode="numeric" min="1" id="subAmount" placeholder="150"></label></div>
    <div class="form-row"><label>الدورية <select class="field-input" id="subBilling"><option value="monthly">شهري</option><option value="yearly">سنوي</option></select></label>
    <label>تاريخ التجديد <input class="field-input" id="subDue" placeholder="مثلاً: 5 ديسمبر"></label></div>
    <button class="btn" id="addSubBtn" type="button">أضف الاشتراك</button>
    <p class="due">السنوي يُحوَّل لمكافئ شهري (÷ 12) ويظهر مع ملاحظة «سنوي — المبلغ/شهر»؛ والاشتراك الجديد التزام من نوع «اشتراك» (تجديد تلقائي مفعّل).</p>
  </div>` : ""}`;
}

/* ---------- 24) حاسبة الزكاة (P2-26) ---------- */
function renderZakat() {
  const today = new Date();
  const c = Store.zakatCalc(today);
  const member = Store.currentMemberObj();
  const isFather = member && member.role === "father";
  const z = Store.state.zakat;
  const goldItems = Store.goldItems();
  const excl = new Set(z.excludedGoldIds || []);
  const debts = Store.state.obligations.filter((o) => o.status !== "paid" && (o.kind === "debt" || o.kind === "installment" || o.kind === "school"));
  const goldPrice21 = Store.goldPrice(21);
  const dueLabel = c.dueDate ? `${fmtDay(c.dueDate)} ${c.dueDate.getFullYear()}` : "—";
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>حاسبة الزكاة</h1><div class="sub">2.5% على المال + الذهب فوق النصاب — دليل لا فتوى</div></div>
  </header>
  <p class="due" style="margin-bottom:12px">الحساب دليل (لا فتوى — تأكد مع عالم)؛ والنصاب يحدده المستخدم (لا سعر ذهب لحظي أبداً)؛ والدفعة سجل فقط (لا تغيّر المتبقي ولا المتاح الأسبوعي تلقائياً)؛ ومحلي فقط.</p>
  <div class="card soft">
    <div class="label">المال المدخر (يدخله الأب)</div>
    <div class="big num num-md">${fmt(c.saved)} <span class="unit">${curLabel()}</span></div>
    ${isFather ? `<div class="form-row"><label>المال المدخر (${curLabel()}) <input class="field-input" type="number" inputmode="numeric" min="0" id="zakSaved" value="${c.saved}" placeholder="0"></label></div>
    <div class="row-actions"><button class="btn" id="zakSaveSaved" type="button">حفظ المبلغ المدخر</button>
    <button class="btn secondary" id="zakUseWallets" type="button">استخدم مجموع المحافظ (${fmt(Store.walletsTotal())})</button></div>` : ""}
  </div>
  <div class="section-title"><h2>قيمة الذهب</h2><span class="chip">تلقائي</span></div>
  <div class="card soft">
    <div class="label">قيمة الذهب الداخلة في الزكاة (تلقائياً من تتبع الذهب)</div>
    <div class="big num num-md">${fmt(c.gold)} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">${goldItems.map((g) => `${esc(g.name)} عيار ${g.karat}: <span class="num">${fmt(g.grams)}</span> جرام = <span class="num">${fmt(Store.goldItemValue(g))}</span> ${curLabel()}${excl.has(g.id) ? " — لا يُحسب" : ""}`).join(" • ") || "لسه مفيش ذهب مسجل."}</div>
    ${isFather && goldItems.length ? `<div class="row-actions">${goldItems.map((g) => `<button class="btn small" data-zak-gold="${g.id}" type="button">${excl.has(g.id) ? "أعد " : "استبعد "}${esc(g.name)} من الزكاة</button>`).join("")}</div>
    <p class="due">ذهب الاستعمال الشخصي مشمول افتراضياً — والأب يستبعد قطعة بتبديل («يُحسب في الزكاة / لا يُحسب»)؛ والتطبيق لا يقرر الحكم الفقهي (دليل لا فتوى).</p>` : ""}
  </div>
  <div class="section-title"><h2>الديون المستحقة على الأب</h2><span class="chip">تلقائي للتأكيد</span></div>
  <div class="card soft">
    <div class="label">الديون (تلقائياً من الالتزامات ذات المتبقي)</div>
    <div class="big num num-md">${fmt(c.debts)} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">${debts.map((o) => `${esc(o.name)}: <span class="num">${fmt(o.kind === "debt" ? o.amount : Store.planRemaining(o))}</span>`).join(" • ") || "لا ديون مستحقة."}</div>
  </div>
  <div class="section-title"><h2>النصاب</h2></div>
  <div class="card soft">
    <div class="label">النصاب: ${fmt(c.nisab)} ${curLabel()} — حسب سعر جرام 21: ${fmt(goldPrice21)}${z.nisab != null ? " (مُدخَل يدوياً)" : " (افتراضي: 85 جرام عيار 21)"}</div>
    ${isFather ? `<div class="form-row"><label>مبلغ النصاب (${curLabel()}) — اتركه فاضياً للافتراضي <input class="field-input" type="number" inputmode="numeric" min="0" id="zakNisab" value="${z.nisab == null ? "" : z.nisab}" placeholder="افتراضي: ${fmt(85 * goldPrice21)}"></label></div>
    <div class="row-actions"><button class="btn" id="zakSaveNisab" type="button">حفظ النصاب</button>
    <button class="btn secondary" id="zakResetNisab" type="button">استخدم الافتراضي</button></div>` : ""}
  </div>
  <div class="section-title"><h2>النتيجة</h2></div>
  <div class="card soft">
    <div class="label">الصافي = المال (${fmt(c.saved)}) + الذهب (${fmt(c.gold)}) − الديون (${fmt(c.debts)}) = ${fmt(c.net)} ${curLabel()} — النصاب: ${fmt(c.nisab)}</div>
    ${c.due ? `<div class="big num num-md">الزكاة المستحقة: ${fmt(c.zakat)} <span class="unit">${curLabel()}</span></div>
    <div class="due">${c.paid ? `مدفوعة ✓ (${c.year})` : "لم تُدفع بعد هذه السنة"}</div>` : `<div class="big num num-md">لا زكاة مستحقة</div>
    <div class="due">الصافي (${fmt(c.net)}) أقل من النصاب (${fmt(c.nisab)}).</div>`}
    <div class="due">تاريخ بلوغ النصاب (الحول): ${c.haulDate ? c.haulDate : (c.firstNisabDate ? `${c.firstNisabDate} (تلقائي — أول حساب بلغ فيه الصافي النصاب)` : "لم يُدخل")} — والزكاة مستحقة في: ${dueLabel} (سنة ميلادية كاملة بعد الحول).</div>
    ${isFather ? `<div class="form-row"><label>تاريخ بلوغ النصاب <input class="field-input" type="date" id="zakHaul" value="${c.haulDate || ""}"></label></div>
    <button class="btn" id="zakSaveHaul" type="button">حفظ تاريخ الحول</button>` : ""}
  </div>
  <div class="section-title"><h2>دفعات الزكاة</h2><span class="chip">${Store.zakatPayments().length}</span></div>
  <div class="card tight">${Store.zakatPayments().length ? Store.zakatPayments().map((p) => `<div class="manage-row"><div class="list-row"><span class="icon-tile">${icon("check")}</span><div class="grow"><div class="name">${fmt(p.amount)} ${curLabel()} — سنة ${p.year}</div><div class="due">${fmtDay(new Date(p.date + "T00:00:00"))} • مدفوعة ✓</div></div></div>${isFather ? `<div class="row-actions"><button class="btn small" data-zak-del-pay="${p.id}" type="button">حذف الدفعة</button></div>` : ""}</div>`).join("") : "لسه مفيش دفعات زكاة مسجلة."}</div>
  ${isFather ? `<div class="section-title"><h2>سجّل دفعة زكاة</h2></div>
  <div class="card soft">
    <div class="form-row"><label>المبلغ (${curLabel()}) <input class="field-input" type="number" inputmode="numeric" min="1" id="zakPayAmount" placeholder="3,500"></label>
    <label>التاريخ <input class="field-input" type="date" id="zakPayDate" value="${isoDay(today)}"></label></div>
    <button class="btn" id="zakAddPay" type="button">سجّل الدفعة</button>
    <p class="due">الدفعة سجل فقط — لا تغيّر المتبقي ولا المتاح الأسبوعي تلقائياً؛ وسجّلها كمصروف يدوياً إن أردتها في الإنفاق.</p>
  </div>` : ""}`;
}

/* ---------- 25) خطة سداد الديون (P2-24) ---------- */
function renderDebtPlan() {
  const today = new Date();
  const member = Store.currentMemberObj();
  const isFather = member && member.role === "father";
  const method = Store.state.debtPlan.method;
  const list = Store.debtPlanOrdered(today);
  const totals = Store.debtPlanTotals(today);
  const completed = Store.debtPlanCompleted();
  const freeEntries = Store.freedEntries().filter((f) => f.status === "unallocated");
  const others = Store.state.obligations.filter((o) => o.status !== "paid" && (o.kind === "bill" || o.kind === "subscription" || o.kind === "rent" || o.kind === "gamaya"));
  const inPlan = (id) => Store.debtPlanDebts().some((o) => o.id === id);
  const fmtDate = (d) => d ? `${fmtDay(d)} ${d.getFullYear()}` : "—";
  const row = (d) => {
    const o = d.obligation;
    const extraMonthly = Store.debtMonthlyAllocation(o.id);
    const extraOnce = (Store.state.debtPlan.oneTimeExtras[o.id] || 0);
    const rate = o.interestRate;
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon(o.icon || "wallet")}</span>
        <div class="grow">
          <div class="name">${esc(o.name)}${o.kind === "school" && o.child ? ` — ${esc(o.child)}` : ""}${o.kind === "debt" && o.toWhom ? ` — لـ${esc(o.toWhom)}` : ""}</div>
          <div class="due">المتبقي: <span class="num">${fmt(d.remaining)}</span> ${curLabel()} • الدفعة الشهرية: <span class="num">${fmt(d.monthlyPayment)}</span> ${curLabel()}${extraMonthly > 0 ? ` (منها <span class="num">${fmt(extraMonthly)}</span> تخصيص شهري من الفلوس المحررة)` : ""}</div>
          <div class="due">دفعت <span class="num">${fmt(d.progress.paid)}</span> من <span class="num">${fmt(d.progress.total)}</span> — ${d.progress.pct}%${extraOnce > 0 ? ` • دفعة إضافية لمرة واحدة: <span class="num">${fmt(extraOnce)}</span>` : ""}${rate != null ? ` • معدل الفائدة اليدوي: <span class="num">${rate}</span>%` : ""}</div>
          <div class="due">${d.payoffDate ? `يتحرر في: ${fmtDate(d.payoffDate)}` : "بلا موعد — أدخل الدفعة الشهرية"}</div>
          <div class="progress-bar"><div class="progress-fill" style="width:${Math.min(100, d.progress.pct)}%"></div></div>
        </div>
        <div class="end"><span class="chip">${KIND_LABELS[o.kind] || o.kind}</span></div>
      </div>
      ${isFather ? `<div class="row-actions">
        ${o.kind === "debt" ? `<label>الدفعة الشهرية (${curLabel()}) <input class="field-input" type="number" inputmode="numeric" min="0" id="dp-monthly-${o.id}" value="${Store.debtBaseMonthly(o)}" style="max-width:120px"></label>
        <button class="btn small" data-dp-save-monthly="${o.id}" type="button">حفظ الدفعة</button>` : ""}
        <label>معدل الفائدة اليدوي (%) <input class="field-input" type="number" inputmode="numeric" min="0" step="0.5" id="dp-rate-${o.id}" value="${rate == null ? "" : rate}" placeholder="بلا فائدة" style="max-width:100px"></label>
        <button class="btn small" data-dp-save-rate="${o.id}" type="button">حفظ الفائدة</button>
        ${freeEntries.length ? `<select class="input" id="dp-freed-${o.id}" style="max-width:180px">${freeEntries.map((f) => `<option value="${f.id}">${esc(f.obligationName)} — ${fmt(f.amount)} شهرياً</option>`).join("")}</select>
        <button class="btn small" data-dp-alloc-monthly="${o.id}" type="button">خصّص شهرياً</button>
        <button class="btn small secondary" data-dp-alloc-once="${o.id}" type="button">دفعة لمرة واحدة</button>` : ""}
        ${(extraMonthly > 0 || extraOnce > 0) ? `<button class="btn small secondary" data-dp-unalloc="${o.id}" type="button">إلغاء التخصيص</button>` : ""}
        <button class="btn small secondary" data-dp-toggle="${o.id}" type="button">أخرج من الخطة</button>
      </div>` : ""}
    </div>`;
  };
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>خطة سداد الديون</h1><div class="sub">ترتيب الديون بالأولوية + موعد التحرر المتوقع</div></div>
  </header>
  <p class="due" style="margin-bottom:12px">بلا حساب فوائد (المبالغ يدخلها المستخدم؛ والفائدة حقل يدوي لا تُحسب)؛ والخطة تفترض ثبات الدفعة الشهرية وتتجاهل الرسوم الجديدة؛ ومحلي فقط؛ وبلا مشورة قانونية.</p>
  <div class="card soft hero-remaining">
    <div class="label">المتبقي الكلي لديون الخطة (${totals.count} ديون)</div>
    <div class="big num">${fmt(totals.totalRemaining)} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">مجموع الدفعات الشهرية: <span class="num">${fmt(totals.totalMonthly)}</span> ${curLabel()} • أقرب موعد تحرر: ${fmtDate(totals.earliestPayoff)}${totals.allClear ? ` • تتحرر من كل الديون في ${fmtDate(totals.allClear)}` : ""}</div>
  </div>
  <div class="section-title"><h2>طريقة الترتيب</h2></div>
  ${isFather ? `<div class="row-actions">
    <button class="btn ${method === "snowball" ? "" : "secondary"}" data-dp-method="snowball" type="button">الأصغر أولاً (كرة الثلج)</button>
    <button class="btn ${method === "avalanche" ? "" : "secondary"}" data-dp-method="avalanche" type="button">الأعلى تكلفة أولاً (الانهيار)</button>
  </div>` : `<p class="due">طريقة الترتيب: ${method === "snowball" ? "الأصغر أولاً (كرة الثلج)" : "الأعلى تكلفة أولاً (الانهيار)"}.</p>`}
  <div class="section-title"><h2>الديون بالترتيب</h2><span class="chip">${list.length}</span></div>
  <div class="card tight">${list.length ? list.map(row).join("") : "لسه مفيش ديون في الخطة — أضف التزاماً أو أدخل ديناً من الإدارة."}</div>
  ${completed.length ? `<div class="section-title"><h2>ديون مكتملة</h2><span class="chip">${completed.length}</span></div>
  <div class="card tight">${completed.map((o) => `<div class="manage-row"><div class="list-row"><span class="icon-tile mint">${icon("check")}</span><div class="grow"><div class="name">${esc(o.name)} — مكتمل ✓</div><div class="due">دفعته الشهرية أصبحت مالاً محرراً حسب آلية التحرير (بلا سجل محرر ثانٍ).</div></div></div></div>`).join("")}</div>` : ""}
  <div class="section-title"><h2>التزامات أخرى (متكررة — خارج الخطة افتراضياً)</h2></div>
  <div class="card tight">${others.length ? others.map((o) => `<div class="manage-row"><div class="list-row"><span class="icon-tile">${icon(o.icon || "wallet")}</span><div class="grow"><div class="name">${esc(o.name)}</div><div class="due">${KIND_LABELS[o.kind] || o.kind} • ${fmt(Store.obligationAmount(o))} ${curLabel()}${inPlan(o.id) ? " • في الخطة" : " • خارج الخطة (متكرر — بلا موعد تحرر)"}</div></div></div>${isFather ? `<div class="row-actions"><button class="btn small secondary" data-dp-toggle="${o.id}" type="button">${inPlan(o.id) ? "أخرج من الخطة" : "أدخل في الخطة"}</button></div>` : ""}</div>`).join("") : "مفيش التزامات متكررة."}</div>`;
}

function renderManageForm() {
  const o = manageForm.editingId ? Store.byId(manageForm.editingId) : null;
  const kind = manageForm.kind;
  const v = (key, def) => (o && o[key] !== undefined && o[key] !== null ? o[key] : def);
  const num = (key, def) => (o && o[key] !== undefined && o[key] !== null ? o[key] : def);
  const chk = (key) => (o && o[key] ? "checked" : "");
  const opt = (k) => `<option value="${k}" ${k === kind ? "selected" : ""}>${KIND_LABELS[k]}</option>`;
  const field = (label, inner) => `<div class="field"><label>${label}</label>${inner}</div>`;
  const input = (name, value, type, placeholder) =>
    `<input name="${name}" class="field-input" type="${type || "text"}" value="${esc(value)}" placeholder="${placeholder || ""}">`;
  const group = (k, inner) => `<div class="kind-fields" data-kind="${k}" ${k === kind ? "" : "hidden"}>${inner}</div>`;

  return `<div class="card form-card">
    <h2>${o ? "تعديل: " + esc(o.name) : "إضافة التزام جديد"}</h2>
    ${field("النوع", `<select id="mf-kind" class="field-input">${["installment", "school", "bill", "subscription", "gamaya", "debt", "rent"].map(opt).join("")}</select>`)}
    ${field("الاسم", input("name", v("name", ""), "text", "مثال: قسط التلاجة"))}
    ${field("تاريخ الاستحقاق", input("due", isoDue(v("due", "")), "date", ""))}
    ${group("installment",
      field("الجهة", input("entity", v("entity", ""), "text", "ValU / Contact / محل")) +
      field("المبلغ الشهري", input("monthly", num("monthly", ""), "number", "1200")) +
      field("أقساط مدفوعة", input("paid", num("paid", 0), "number", "0")) +
      field("إجمالي الأقساط", input("total", num("total", ""), "number", "12")))}
    ${group("school",
      field("اسم الطفل", input("child", v("child", ""), "text", "سارة")) +
      field("القسط", input("term", v("term", ""), "text", "القسط الثاني")) +
      field("المبلغ الشهري", input("monthly", num("monthly", ""), "number", "3500")) +
      field("أقساط مدفوعة", input("paid", num("paid", 0), "number", "0")) +
      field("إجمالي الأقساط", input("total", num("total", ""), "number", "4")) +
      field("الباص", input("bus", v("bus", ""), "text", "—")) +
      field("اليونيفورم", input("uniform", v("uniform", ""), "text", "—")))}
    ${group("bill",
      field("جهة الخدمة", input("entity", v("entity", ""), "text", "شركة الكهرباء")) +
      field("المبلغ", input("amount", num("amount", ""), "number", "850")))}
    ${group("subscription",
      field("الجهة", input("entity", v("entity", ""), "text", "النادي")) +
      field("المبلغ", input("amount", num("amount", ""), "number", "600")) +
      field("التجديد", input("renewal", v("renewal", "شهري"), "text", "شهري")) +
      `<label class="check-row"><input name="alertBefore" type="checkbox" ${chk("alertBefore")}> تنبيه قبل الخصم</label>`)}
    ${group("gamaya",
      field("مبلغ الدور", input("round", num("round", ""), "number", "2000")) +
      field("الأعضاء (بترتيب الأدوار — افصل بفاصلة)", input("members", (o && Array.isArray(o.members) ? o.members.slice().sort((a, b) => (a.turn || 0) - (b.turn || 0)).map((m) => m.name).join("، ") : ""), "text", "أبو كريم، عم محمد، خال أحمد")) +
      field("دورك إمتى", input("turn", v("turn", ""), "text", "15 ديسمبر")) +
      `<label class="check-row"><input name="received" type="checkbox" ${chk("received")}> قبضت</label>`)}
    ${group("debt",
      field("لمين", input("toWhom", v("toWhom", ""), "text", "أخي")) +
      field("المبلغ", input("amount", num("amount", ""), "number", "1500")) +
      field("إمتى السداد", input("repay", v("repay", ""), "text", "10 ديسمبر")) +
      `<label class="check-row"><input name="private" type="checkbox" ${chk("private")}> خاص بالأب — مخفي عن الأم</label>`)}
    ${group("rent",
      field("المبلغ الشهري", input("amount", num("amount", ""), "number", "3000")))}
    <div class="btn-row">
      <button class="btn" id="saveFormBtn" type="button">حفظ</button>
      <button class="btn secondary" id="cancelFormBtn" type="button">إلغاء</button>
    </div>
  </div>`;
}

/* ---------- 6) التذكيرات ---------- */
function remDateChip(date, label, today) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = daysBetween(t, d);
  let cls = "", state = "";
  if (diff < 0) { cls = "past"; state = "فات"; }
  else if (diff === 0) { cls = "today"; state = "النهاردة"; }
  else { state = `باقي ${diff} ${diff === 1 ? "يوم" : "أيام"}`; }
  return `<span class="rem-date ${cls}"><span class="rem-label">${label}</span><span class="num">${fmtDay(date)}</span><span class="rem-state">${state}</span></span>`;
}

// ---------- نصوص واتساب الجاهزة + إشعارات المتصفح (P2-19) ----------
// واتساب مشاركة/رابط عميق فقط (لا إرسال تلقائي بلا سيرفر/API — قرار 6:
// wa.me هو مسار واتساب الوحيد في v1، وبلا WhatsApp Business API).
function waReminderText(o, today) {
  const t = today || new Date();
  const overdue = Store.isOverdue(o, t);
  const days = overdue ? Store.overdueDays(o, t) : 0;
  return `تذكير من مصاريف العيلة: ${o.name} — ${fmt(Store.obligationAmount(o))} ${curLabel()} — ميعاده ${dueText(o.due)}${overdue ? ` — اتأخر ${days} يوم` : ""}.`;
}
function weeklySummaryText(today) {
  const t = today || new Date();
  const week = Store.weekList(t);
  const dueLines = week.map((w) => `• ${w.ob.name}: ${fmt(Store.obligationAmount(w.ob))} ${curLabel()} — ${fmtDay(w.due)}${w.overdue ? ` — اتأخر ${w.overdueDays} يوم` : ""}`).join("\n");
  return `ملخص أسبوع مصاريف العيلة (${fmtDay(t)}): المتبقي بعد الحجز ${fmt(Store.remaining(t))} ${curLabel()}، والمتاح هذا الأسبوع ${fmt(Store.weeklyAvailable(t))} ${curLabel()}.\nاللي عليه الدور هذا الأسبوع:\n${dueLines || "مفيش التزامات هذا الأسبوع."}`;
}
// ملخص الشهر كنص جاهز للمشاركة على واتساب — أرقام الشهر من البيانات المحلية
function monthlySummaryText(today) {
  const t = today || new Date();
  const r = Store.report();
  const mKey = monthKey(t);
  const exp = Store.expenseTotals(Store.filterExpenses({ month: mKey }));
  const cats = Store.expenseCategoryTotals(Store.filterExpenses({ month: mKey })).slice(0, 3);
  const catsLine = cats.length
    ? cats.map((c) => `• ${c.category}: ${fmt(c.total)} ${curLabel()}`).join("\n")
    : "مفيش مصاريف مسجلة الشهر ده.";
  const diff = r.diff > 0 ? `أعلى ${fmt(r.diff)}` : r.diff < 0 ? `أقل ${fmt(-r.diff)}` : "زي الشهر اللي فات";
  return `ملخص ${r.month} — مصاريف العيلة\nالتزامات الشهر: ${fmt(r.total)} ${curLabel()} (${diff} عن ${r.lastMonth.month})\nمصاريف مسجلة: ${fmt(exp.total)} ${curLabel()} في ${exp.count} مصروف\nأكبر التصنيفات:\n${catsLine}`;
}

function requestNotificationPermission() {
  if (typeof window === "undefined" || !window.Notification) return "unsupported";
  if (window.Notification.permission === "granted") return "granted";
  if (window.Notification.permission === "denied") return "denied";
  window.Notification.requestPermission();
  return "asked";
}
function sendBrowserNotification(title, body) {
  if (typeof window === "undefined" || !window.Notification) return false;
  if (window.Notification.permission !== "granted") return false;
  try {
    new window.Notification(title, { body });
    return true;
  } catch (e) { return false; }
}
// إشعار متصفح واحد عند الفتح (P2-19): التزامات متأخرة غير مدفوعة + إذن ممنوح — بلا مؤقت وبلا إشعار لكل التزام.
function notifyOverdueOnOpen(today) {
  const t = today || new Date();
  if (typeof window === "undefined" || !window.Notification) return false;
  if (window.Notification.permission !== "granted") return false;
  const n = Store.obligations().filter((o) => Store.isOverdue(o, t)).length;
  if (!n) return false;
  return sendBrowserNotification("مصاريف العيلة والفواتير", `في التزامات متأخرة غير مدفوعة (${n}) — افتح التطبيق لتراجعها.`);
}
// يفتح رابط واتساب الجاهز ويسجّل الضغطة (لا الإرسال المؤكد — قرار 4).
function openWaShare(text, kind, obligationId, obligationName) {
  const link = Store.waLink(text);
  if (!link) { toast("أضف رقم الواتساب في الإعدادات الأول"); return false; }
  if (link.copyText && typeof navigator !== "undefined" && navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  if (typeof window !== "undefined" && typeof window.open === "function") window.open(link.url, "_blank");
  Store.logDelivery({ kind, obligationId, obligationName, channel: "whatsapp", text });
  toast(link.copyText ? "النص اتنسخ — الصقه في المجموعة (الضغطة اتسجلت)" : "اتفتح واتساب — الضغطة اتسجلت (مش تأكيد إرسال)");
  return true;
}

// نص تذكيرات الأسبوع كله — للمشاركة مرة واحدة على واتساب
function weekRemindersText(today) {
  const t = today || new Date();
  const week = Store.weekList(t);
  if (!week.length) return `مفيش التزامات مستحقة في الأسبوع اللي بدأ ${fmtDay(t)} — كل حاجة متظبطة.`;
  const lines = week.map((w) => `• ${w.ob.name}: ${fmt(Store.obligationAmount(w.ob))} ${curLabel()} — ${fmtDay(w.due)}${w.overdue ? ` (اتأخر ${w.overdueDays} يوم)` : ""}`);
  return `تذكيرات الأسبوع (${fmtDay(t)}):\n${lines.join("\n")}`;
}

function renderReminders() {
  const today = new Date();
  const recRems = Store.receivableReminders(today);
  const recRows = recRems.length ? recRems.map((rr) => {
    const r = rr.rec;
    const remaining = Math.max(0, (r.amount || 0) - (r.received || 0));
    const diff = daysBetween(today, rr.due);
    const when = rr.overdue ? `اتأخر ${rr.overdueDays} يوم` : diff === 0 ? "النهاردة" : diff === 1 ? "بكرة" : `باقي ${diff} أيام`;
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("wallet")}</span>
        <div class="grow"><div class="name">${esc(r.debtor)} — مستحق</div><div class="due">متبقٍ <span class="num">${fmt(remaining)}</span> ${curLabel()} من <span class="num">${fmt(r.amount)}</span> • ${when}</div></div>
        <div class="end"><div class="amount num">${fmt(remaining)}</div>${rr.overdue ? `<span class="chip coral">متأخر</span>` : `<span class="chip">متبقي</span>`}</div>
      </div>
    </div>`;
  }).join("") : "";
  const recSection = recRems.length ? `
  <div class="section-title"><h2>مستحقات</h2><span class="chip">${recRems.length}</span></div>
  <div class="card tight">${recRows}</div>` : "";
  const gamRems = Store.gamayaReminders(today);
  const gamRows = gamRems.length ? gamRems.map((gr) => {
    const diff = daysBetween(today, gr.due);
    const when = gr.overdue ? `اتأخر ${gr.overdueDays} يوم` : diff === 0 ? "النهاردة" : diff === 1 ? "بكرة" : `باقي ${diff} أيام`;
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("users")}</span>
        <div class="grow"><div class="name">${esc(gr.ob.name)} — دور ${esc(gr.member)}</div><div class="due">مبلغ القبض: <span class="num">${fmt(Store.gamayaPayoutAmount(gr.ob))}</span> ${curLabel()} • ${when}</div></div>
        <div class="end"><div class="amount num">${fmt(Store.gamayaPayoutAmount(gr.ob))}</div>${gr.overdue ? `<span class="chip coral">متأخر</span>` : `<span class="chip">دور قبض</span>`}</div>
      </div>
    </div>`;
  }).join("") : "";
  const gamSection = gamRems.length ? `
  <div class="section-title"><h2>جمعية</h2><span class="chip">${gamRems.length}</span></div>
  <div class="card tight">${gamRows}</div>` : "";
  const seaRems = Store.seasonalReminders(today);
  const seaRows = seaRems.length ? seaRems.map((sr) => {
    const diff = daysBetween(today, sr.due);
    const when = sr.overdue ? `اتأخر ${sr.overdueDays} يوم` : diff === 0 ? "النهاردة" : diff === 1 ? "بكرة" : `باقي ${diff} أيام`;
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("calendar")}</span>
        <div class="grow"><div class="name">${esc(sr.plan.name)} — موسمي</div><div class="due">الهدف: <span class="num">${fmt(sr.plan.target)}</span> ${curLabel()} • الحجز الشهري: <span class="num">${fmt(Store.seasonalMonthly(sr.plan, today))}</span> • ${when}</div></div>
        <div class="end"><div class="amount num">${fmt(sr.plan.target)}</div>${sr.overdue ? `<span class="chip coral">متأخر</span>` : `<span class="chip">موسمي</span>`}</div>
      </div>
    </div>`;
  }).join("") : "";
  const seaSection = seaRems.length ? `
  <div class="section-title"><h2>موسمية</h2><span class="chip">${seaRems.length}</span></div>
  <div class="card tight">${seaRows}</div>` : "";
  const reqRems = Store.pendingRequests();
  const reqRows = reqRems.length ? reqRems.map((r) => `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("users")}</span>
        <div class="grow"><div class="name">${esc(r.memberName)} — <span class="num">${fmt(r.amount)}</span> ${curLabel()}</div><div class="due">${esc(r.reason)}</div></div>
        <div class="end"><a class="btn small secondary" href="#/requests">مراجعة</a></div>
      </div>
    </div>`).join("") : "";
  const reqSection = reqRems.length ? `
  <div class="section-title"><h2>طلبات</h2><span class="chip">${reqRems.length}</span></div>
  <div class="card tight">${reqRows}</div>` : "";
  const week = Store.weekList(today);
  const weekRows = week.length ? week.map((r) => {
    const diff = daysBetween(today, r.due);
    const when = r.overdue ? `اتأخر ${r.overdueDays} يوم` : diff === 0 ? "النهاردة" : diff === 1 ? "بكرة" : `باقي ${diff} أيام`;
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon(r.ob.icon)}</span>
        <div class="grow"><div class="name">${esc(r.ob.name)}</div><div class="due">ميعاده ${fmtDay(r.due)} • ${when}</div>${rolloverLine(r.ob)}</div>
        <div class="end"><div class="amount num">${fmt(Store.obligationAmount(r.ob))}</div>${statusChip(r.ob, today)}</div>
      </div>
      <div class="row-actions">
        <a class="btn small" href="https://sahlpay.app/ar/Services" target="_blank" rel="noopener">ادفع عبر سهل</a>
        <button class="btn small secondary" data-mark-paid="${r.ob.id}" type="button">تم الدفع</button>
      </div>
    </div>`;
  }).join("") : `<div class="card"><p class="due empty-note">مفيش التزامات هذا الأسبوع — كل حاجة متظبطة.</p></div>`;

  const allRaw = Store.reminders(today);
  const all = remOverdueOnly ? allRaw.filter((r) => r.overdue) : allRaw;
  const allRows = all.map((r) => `
    <article class="card rem-card">
      <div class="list-row" style="padding:0">
        <span class="icon-tile ${r.ob.status === "paid" ? "mint" : ""}">${icon(r.ob.icon)}</span>
        <div class="grow"><div class="name">${esc(r.ob.name)}</div><div class="due">${r.overdue ? `اتأخر ${r.overdueDays} يوم — ميعاده كان ${fmtDay(r.due)}` : `ميعاده ${fmtDay(r.due)}`}</div>${rolloverLine(r.ob)}</div>
        <div class="end"><div class="amount num">${fmt(Store.obligationAmount(r.ob))}</div>${statusChip(r.ob, today)}</div>
      </div>
      <div class="rem-dates">
        ${r.days.map((d) => remDateChip(d.date, d.n === 1 ? "قبل يوم" : `قبل ${d.n} أيام`, today)).join("")}
        ${remDateChip(r.due, "يوم الاستحقاق", today)}
      </div>
      <div class="row-actions">
        <a class="btn small" href="https://sahlpay.app/ar/Services" target="_blank" rel="noopener">ادفع عبر سهل</a>
        <button class="btn small secondary" data-mark-paid="${r.ob.id}" type="button">تم الدفع</button>
        ${r.ob.delivery === "both" ? `<button class="btn small secondary" data-wa-reminder="${r.ob.id}" type="button">إرسال واتساب</button>` : ""}
      </div>
    </article>`).join("");

  const dlv = Store.deliveryLog();
  const dlvRows = dlv.length ? dlv.map((rec) => {
    const ch = rec.channel === "whatsapp" ? "واتساب" : rec.channel === "notification" ? "إشعار متصفح" : "داخل التطبيق";
    return `<div class="list-row">
      <span class="icon-tile">${icon("bell")}</span>
      <div class="grow"><div class="name">${esc(rec.obligationName)}</div><div class="due">${rec.kind === "weekly-summary" ? "ملخص أسبوعي" : "تذكير"} • ${ch} • ${fmtDay(new Date(rec.at))}</div></div>
      <div class="end"><span class="chip">${rec.channel === "whatsapp" ? "ضغطة مسجَّلة" : ch}</span></div>
    </div>`;
  }).join("") : "";
  const dlvSection = dlv.length ? `
  <div class="section-title"><h2>سجل التوصيل</h2><span class="chip">${dlv.length}</span></div>
  <p class="due" style="margin-bottom:8px">لـ wa.me يُسجَّل الضغط على زر الإرسال — مش تأكيد وصول رسالة واتساب.</p>
  <div class="card tight">${dlvRows}</div>` : "";

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>التذكيرات</h1><div class="sub">${Store.settings().reminderDays.join(" / ")} يوم قبل الاستحقاق</div></div>
  </header>

  <p class="due" style="margin-bottom:12px">الدفع عبر سهل — رابط بس، بلا تعبئة مسبقة لبيانات الفاتورة وبلا تأكيد تلقائي: الدفع يتم خارج التطبيق، وبعد الرجوع سجّل «تم الدفع» بنفسك. التطبيق لا يعرف إن كنت دفعت فعلاً.</p>
  <p class="due" style="margin-bottom:12px">تظهر الإشعارات أثناء فتح التطبيق — بلا توصيل والمتصفح مغلق؛ وواتساب مشاركة/رابط عميق (لا إرسال تلقائي بلا سيرفر). <button class="btn small secondary" id="enableNotifBtn" type="button">تفعيل إشعارات المتصفح</button></p>

  <div class="card form-card">
    <div class="btn-row" style="margin:0">
      <button class="btn ${remOverdueOnly ? "" : "secondary"}" id="remOverdueBtn" type="button">${remOverdueOnly ? "متأخر بس ✓" : "متأخر بس"}</button>
    </div>
    <div class="btn-row">
      <button class="btn secondary" id="remShareWeekBtn" type="button">مشاركة تذكيرات الأسبوع</button>
    </div>
    <p class="due">متأخر: ${allRaw.filter((r) => r.overdue).length} • في الأسبوع: ${Store.weekList(today).length} • المعروض: ${all.length}</p>
  </div>

  <div class="section-title"><h2>اللي عليه الدور هذا الأسبوع</h2><span class="chip">${week.length}</span></div>
  <div class="card tight">${weekRows}</div>

  <div class="section-title"><h2>كل التذكيرات</h2><span class="chip">${all.length}</span></div>
  ${allRows}
  ${recSection}
  ${gamSection}
  ${seaSection}
  ${reqSection}
  ${dlvSection}`;
}

/* ---------- تصدير التقرير (Excel عبر SheetJS + بديل CSV) ----------
   buildReportExport: دالة نقية — تبني بيانات التصدير من Store.
   الأرقام عادية (بلا فواصل آلاف) عشان تفضل أرقاماً في Excel. */
function buildReportExport() {
  const r = Store.report();
  const summary = [
    ["التقرير الشهري", r.month],
    [`إجمالي التزامات الشهر (${curLabel()})`, r.total],
    [`الشهر الماضي (${r.lastMonth.month}) (${curLabel()})`, r.lastMonth.total],
    [`الفرق (${curLabel()})`, r.diff],
    [`مصاريف مسجلة هذا الشهر (${curLabel()})`, r.expensesTotal],
    ["عدد المصاريف المسجلة", r.expensesCount],
  ];
  const top3 = [["الترتيب", "البند", "النوع", `المبلغ (${curLabel()})`],
    ...r.top3.map((i, idx) => [idx + 1, i.ob.name, KIND_LABELS[i.ob.kind], i.amount])];
  const obligations = [["البند", "النوع", `المبلغ (${curLabel()})`, "الاستحقاق", "الحالة"],
    ...Store.state.obligations.map((o) => [o.name, KIND_LABELS[o.kind], Store.obligationAmount(o), o.due, o.status === "paid" ? "مدفوع" : "متبقي"])];
  const t = new Date();
  const monthExpenses = Store.state.expenses.filter((e) => {
    const d = new Date(e.date + "T00:00:00");
    return d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear();
  });
  const expenses = [["التاريخ", "التصنيف", `المبلغ (${curLabel()})`],
    ...monthExpenses.map((e) => [e.date, e.category, e.amount])];
  if (monthExpenses.length) expenses.push(["الإجمالي", "", monthExpenses.reduce((a, e) => a + e.amount, 0)]);
  else expenses.push(["لا توجد مصاريف مسجلة هذا الشهر", "", ""]);
  return {
    month: r.month,
    sheets: [
      { name: "التقرير", rows: summary },
      { name: "أكبر 3 بنود", rows: top3 },
      { name: "الالتزامات", rows: obligations },
      { name: "المصاريف", rows: expenses },
    ],
  };
}

function buildCSV(data) {
  const esc = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [];
  for (const sh of data.sheets) {
    lines.push(sh.name);
    for (const row of sh.rows) lines.push(row.map(esc).join(","));
    lines.push("");
  }
  return "\uFEFF" + lines.join("\n");
}

function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportReport() {
  const data = buildReportExport();
  const base = "تقرير-" + data.month.replace(/\s+/g, "-");
  if (typeof window !== "undefined" && window.XLSX) {
    try {
      const wb = window.XLSX.utils.book_new();
      for (const sh of data.sheets) window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(sh.rows), sh.name);
      window.XLSX.writeFile(wb, base + ".xlsx");
      toast("نزل ملف Excel — راجع الأرقام قبل مشاركته");
      return;
    } catch (e) { /* يقع على CSV */ }
  }
  downloadFile(base + ".csv", buildCSV(data), "text/csv;charset=utf-8");
  toast("مكتبة Excel مش محملة (تحتاج اتصال أول مرة) — نزلت CSV بدلها، يفتح في Excel");
}

/* ---------- 7) التقرير الشهري ---------- */
/* ---------- التقرير: اختيار أي شهر + دونات توزيع المصاريف ---------- */
let reportMonth = ""; // "" = الشهر الحالي، أو "YYYY-MM" لشهر فات

function arMonthLabel(m) {
  const parts = String(m || "").split("-");
  const nm = AR_MONTH_NAMES[Number(parts[1]) - 1];
  return ((nm || m) + " " + (parts[0] || "")).trim();
}

const DONUT_COLORS = ["#4B7BAF", "#E4735B", "#4FA98A", "#C9A227", "#8E6FB0", "#5A9BC4", "#D98BA4"];

// دونات SVG: دايرة خلفية + شريحة لكل تصنيف (نسبة من إجمالي الشهر).
function donutSvg(cats) {
  const total = cats.reduce((a, c) => a + (Number(c.total) || 0), 0);
  if (!total) return "";
  let acc = 0;
  const segs = cats.slice(0, 7).map((c, i) => {
    const frac = (Number(c.total) || 0) / total;
    const dash = (frac * 100).toFixed(2);
    const off = (25 - acc * 100).toFixed(2);
    acc += frac;
    return `<circle class="seg" cx="21" cy="21" r="15.915" fill="none" stroke="${DONUT_COLORS[i % DONUT_COLORS.length]}" stroke-width="6" stroke-dasharray="${dash} ${(100 - frac * 100).toFixed(2)}" stroke-dashoffset="${off}"></circle>`;
  }).join("");
  return `<svg class="donut" viewBox="0 0 42 42" role="img" aria-label="توزيع المصاريف" style="width:118px;height:118px;flex:none"><circle class="ring" cx="21" cy="21" r="15.915" fill="none" stroke="#e6ebf3" stroke-width="6"></circle>${segs}</svg>`;
}

function reportMonthOptions(current) {
  const months = Store.expenseMonths();
  const now = monthKey(new Date());
  if (months.indexOf(now) === -1) months.unshift(now);
  return months.map((m) => `<option value="${m}"${m === current ? " selected" : ""}>${arMonthLabel(m)}</option>`).join("");
}

function renderReport() {
  const r = Store.report();
  const mKey = reportMonth || monthKey(new Date());
  const mLabel = arMonthLabel(mKey);
  const mList = Store.filterExpenses({ month: mKey });
  const mTotals = Store.expenseTotals(mList);
  const mCats = Store.expenseCategoryTotals(mList);
  const diffLine = r.diff > 0
    ? `أكثر من ${r.lastMonth.month} بـ <span class="num">${fmt(r.diff)}</span> ${curLabel()}`
    : r.diff < 0
      ? `أقل من ${r.lastMonth.month} بـ <span class="num">${fmt(-r.diff)}</span> ${curLabel()}`
      : `نفس ${r.lastMonth.month} بالظبط`;
  const top = r.top3.map((i, idx) => `<div class="list-row">
      <span class="icon-tile">${icon(i.ob.icon)}</span>
      <div class="grow"><div class="name">${idx + 1}. ${esc(i.ob.name)}</div><div class="due">${KIND_LABELS[i.ob.kind]}</div></div>
      <div class="end"><div class="amount num">${fmt(i.amount)}</div></div>
    </div>`).join("");

  const trend = Store.expenseMonthlyTrend(6);
  const trendMax = Math.max.apply(null, trend.map((t) => t.total).concat([1]));
  const trendHtml = `<div class="section-title"><h2>اتجاه آخر ٦ شهور</h2><span class="chip">مصاريف مسجلة</span></div>
  <div class="card">
    <div style="display:flex;align-items:flex-end;gap:6px;height:140px;padding:8px 2px 0">
      ${trend.map((t) => {
        const h = t.total ? Math.max(6, Math.round((t.total / trendMax) * 100)) : 3;
        const isCur = t.month === monthKey(new Date());
        const nm = AR_MONTH_NAMES[Number(String(t.month).split("-")[1]) - 1] || t.month;
        return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px">
          <div class="num" style="font-size:11px">${t.total ? fmt(t.total) : "—"}</div>
          <div style="width:100%;max-width:30px;height:${h}px;border-radius:8px 8px 0 0;background:${isCur ? "var(--brand, #4B7BAF)" : "var(--card-border, #d9e2ef)"}"></div>
          <div class="due" style="font-size:11px;text-align:center">${esc(nm)}</div>
        </div>`;
      }).join("")}
    </div>
    <p class="due" style="margin-top:8px">آخر ٦ شهور من المصاريف المسجلة على الجهاز — والشهر الحالي باللون الغامق.</p>
  </div>`;

  return `
  <div class="print-head">
    <div class="print-head-title">تقرير مصاريف العيلة والفواتير</div>
    <div class="print-head-sub">${r.month} — طُبع في ${fmtDay(new Date())} ${new Date().getFullYear()}</div>
  </div>
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>التقرير الشهري</h1><div class="sub">${r.month} — أرقام بس، بلا محاضرات</div></div>
  </header>

  <div class="card soft hero-remaining">
    <div class="label">التزامات هذا الشهر</div>
    <div class="big num">${fmt(r.total)} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">${r.lastMonth.month}: <span class="num">${fmt(r.lastMonth.total)}</span> ${curLabel()} — ${diffLine}</div>
    <div class="weekly">مصاريف مسجلة هذا الشهر: <span class="num">${fmt(r.expensesTotal)}</span> ${curLabel()} (${r.expensesCount} مصروف)</div>
    ${r.receivablesCount > 0 ? `<div class="weekly">مستحقات مفتوحة (ليست مصروفاً): <span class="num">${fmt(r.receivablesOpen)}</span> ${curLabel()} (${r.receivablesCount} مستحق)</div>` : ""}
    ${r.gamayaIncome > 0 ? `<div class="weekly">دخل قبض جمعية: <span class="num">${fmt(r.gamayaIncome)}</span> ${curLabel()} (${r.gamayaIncomeCount} قبض هذا الشهر)</div>` : ""}
  </div>

  <div class="section-title"><h2>توزيع المصاريف</h2><span class="chip">${mLabel}</span></div>
  <div class="card">
    <div class="form-row">
      <label class="field-label" for="reportMonthSel">الشهر</label>
      <select class="input" id="reportMonthSel">${reportMonthOptions(mKey)}</select>
    </div>
    ${mTotals.count ? `<div style="display:flex;gap:var(--s-4);align-items:center">
      ${donutSvg(mCats)}
      <div class="grow">${mCats.slice(0, 7).map((c, i) => `<div class="list-row" style="padding:4px 0">
        <span class="icon-tile" style="background:${DONUT_COLORS[i % DONUT_COLORS.length]}"></span>
        <div class="grow"><div class="name">${esc(c.category)}</div><div class="due">${Math.round((c.total / mTotals.total) * 100)}% من الشهر</div></div>
        <div class="end"><div class="amount num">${fmt(c.total)}</div></div>
      </div>`).join("")}</div>
    </div>
    <p class="due" style="margin-top:8px">مصاريف ${mLabel}: <span class="num">${fmt(mTotals.total)}</span> ${curLabel()} في ${mTotals.count} مصروف.</p>`
    : `<p class="due empty-note">مفيش مصاريف مسجلة في ${mLabel} — جرّب شهر تاني من القائمة.</p>`}
  </div>

  ${(() => {
    const cmp = Store.monthCompare(mKey);
    const daily = Store.monthDailyStats(mKey);
    if (!cmp.total && !cmp.prevTotal) return "";
    const dir = cmp.diff > 0 ? "أكثر" : cmp.diff < 0 ? "أقل" : "نفس الشهر اللي فاته";
    const pctTxt = cmp.pct == null ? "—" : (cmp.pct > 0 ? "+" : "") + cmp.pct + "%";
    const topLine = daily.topDay ? `أعلى يوم: ${arDateShort(parseDue(daily.topDay))} بـ ${fmt(daily.topTotal)}` : "مفيش صرف مسجّل";
    return `<div class="section-title"><h2>مقارنة بالشهر اللي فاته</h2><span class="chip">${mLabel}</span></div>
    <div class="card">
      <div class="list-row">
        <div class="grow"><div class="name">مصاريف ${mLabel}</div><div class="due">${cmp.count} مصروف</div></div>
        <div class="end"><div class="amount num">${fmt(cmp.total)}</div><div class="due">${curLabel()}</div></div>
      </div>
      <div class="list-row">
        <div class="grow"><div class="name">${arMonthLabel(cmp.prevKey)}</div><div class="due">${cmp.prevCount} مصروف</div></div>
        <div class="end"><div class="amount num">${fmt(cmp.prevTotal)}</div><div class="due">${curLabel()}</div></div>
      </div>
      <div class="list-row">
        <div class="grow"><div class="name">الفرق</div><div class="due">${cmp.prevTotal ? `${dir} بـ ${fmt(Math.abs(cmp.diff))} ${curLabel()}` : "مفيش شهر سابق للمقارنة"}</div></div>
        <div class="end"><div class="amount num">${cmp.prevTotal ? pctTxt : "—"}</div><div class="due">نسبة التغيير</div></div>
      </div>
      <div class="list-row" style="border-bottom:none">
        <div class="grow"><div class="name">المتوسط اليومي</div><div class="due">${daily.days} يوم • ${topLine}</div></div>
        <div class="end"><div class="amount num">${fmt(Math.round(daily.avg))}</div><div class="due">${curLabel()}/يوم</div></div>
      </div>
    </div>`;
  })()}

  ${renderServerReport()}

  ${trendHtml}

  ${(() => {
    const parts = String(mKey).split("-");
    const ny = Number(parts[0]), nm = Number(parts[1]) - 1 + 1; // الشهر الجاي بعد الشهر المختار
    const nextDate = new Date(ny, nm, 1);
    const rowsNext = Store.recurringInMonth(nextDate.getFullYear(), nextDate.getMonth());
    const label = arMonthLabel(nextDate.getFullYear() + "-" + String(nextDate.getMonth() + 1).padStart(2, "0"));
    if (!rowsNext.length) {
      return `<div class="section-title"><h2>الشهر الجاي</h2><span class="chip">${label}</span></div>
      <div class="card"><p class="due empty-note">مفيش فواتير متكررة مستحقة في ${label}.</p></div>`;
    }
    const totalNext = rowsNext.reduce((a, x) => a + x.amount, 0);
    return `<div class="section-title"><h2>الشهر الجاي</h2><span class="chip">${label}</span></div>
    <div class="card">
      <div class="list-row" style="border-bottom:1px solid var(--card-border)">
        <div class="grow"><div class="name">إجمالي الفواتير المتكررة</div><div class="due">${rowsNext.length} فاتورة مستحقة في ${label}</div></div>
        <div class="end"><div class="amount num">${fmt(totalNext)}</div><div class="due">${curLabel()}</div></div>
      </div>
      ${rowsNext.map((x) => `<div class="list-row">
        <span class="icon-tile">${icon(x.bill.icon || "bolt")}</span>
        <div class="grow"><div class="name">${esc(x.bill.name)}</div><div class="due">${arDateShort(x.due)} • ${recurringCycleLabel(x.bill)}</div></div>
        <div class="end"><div class="amount num">${fmt(x.amount)}</div></div>
      </div>`).join("")}
      <p class="due" style="margin-top:8px">الفواتير دي بتتسجل لوحدها في تواريخها — الأرقام هنا تقديرية للشهر الجاي.</p>
    </div>`;
  })()}

  <div class="section-title"><h2>أكبر 3 بنود</h2></div>
  <div class="card tight">${top}</div>

  <div class="btn-row">
    <button class="btn" id="exportBtn" type="button">تصدير Excel</button>
    <button class="btn secondary" id="pdfBtn" type="button">تصدير PDF</button>
  </div>
  <p class="due" style="margin-top:8px">التصدير يحتاج اتصال أول مرة لتحميل مكتبة Excel؛ بلا اتصال ينزل CSV يفتح في Excel.</p>
  <p class="due" style="margin-top:4px">تصدير PDF عبر طباعة المتصفح — من نافذة الطباعة اختر «حفظ كـ PDF»؛ يعمل دون اتصال وبلا مكتبة إضافية.</p>
  <div class="btn-row">
    <button class="btn secondary" id="shareWeeklyBtn" type="button">مشاركة الملخص الأسبوعي على واتساب</button>
  </div>
  <div class="btn-row">
    <button class="btn secondary" id="shareMonthBtn" type="button">مشاركة ملخص الشهر على واتساب</button>
  </div>
  <p class="due" style="margin-top:4px">مشاركة بضغطة واحدة بنص جاهز — بلا توصيل مجدول؛ والتوصيل المجدول يحتاج سيرفر.</p>
  <div class="btn-row">
    <button class="btn secondary" id="resetBtn" type="button">إعادة تعيين بيانات العرض</button>
  </div>`;
}

/* ---------- 8) أدوار العائلة (عرض) ---------- */
/* ---------- 23) سجل المصاريف (جديد): كل المصاريف بشهر وبحث وفلاتر وإجماليات وتصدير ---------- */
// CSV للصفوف المعروضة — أرقام عادية بلا فواصل عشان تفضل أرقاماً في Excel.
function expensesCSV(rows) {
  const head = ["التاريخ", "التصنيف", "المبلغ", "المحفظة", "الفرد"];
  const cell = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const lines = (rows || []).map((e) => {
    const w = Store.walletById(e.walletId);
    const m = Store.memberById(e.owner || "father");
    return [e.date, e.category, e.amount, w ? w.name : "", m ? m.name : ""].map(cell).join(",");
  });
  // BOM في الأول عشان Excel يقرأ العربي صح.
  return "\uFEFF" + [head.map(cell).join(",")].concat(lines).join("\n");
}

// CSV للالتزامات المعروضة في شاشة الإدارة.
function obligationsCSV(rows) {
  const head = ["الاسم", "النوع", "الجهة", "المبلغ", "الاستحقاق", "الحالة", "مدفوع", "الإجمالي", "خاص"];
  const cell = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const statusAr = (o) => (o.status === "paid" ? "مدفوع" : o.status === "skipped" ? "متخطى" : "متبقي");
  const lines = (rows || []).map((o) => [
    o.name,
    KIND_LABELS[o.kind] || o.kind,
    o.entity || o.child || o.toWhom || "",
    Store.obligationAmount(o),
    o.due || "",
    statusAr(o),
    o.paid != null ? o.paid : "",
    o.total != null ? o.total : "",
    o.private ? "نعم" : "لا",
  ].map(cell).join(","));
  return "\uFEFF" + [head.map(cell).join(",")].concat(lines).join("\n");
}

/* ---------- بحث شامل: الالتزامات والمصاريف والمستحقات والأهداف والمحافظ ---------- */
let searchQuery = "";

function renderSearchResults() {
  if (!String(searchQuery).trim()) {
    return `<div class="card"><p class="due empty-note">اكتب اسم التزام أو تصنيف مصروف أو محفظة. البحث بيشمل الالتزامات والمصاريف والمستحقات والأهداف والمحافظ — مثال: «تلاجة» أو «ترفيه».</p></div>`;
  }
  const rows = Store.globalSearch(searchQuery);
  if (!rows.length) {
    return `<div class="card"><p class="due empty-note">مفيش نتايج عن «${esc(searchQuery)}» — جرّب كلمة أقصر أو جزء من الاسم.</p></div>`;
  }
  const groups = [];
  rows.forEach((r) => {
    let g = groups.find((x) => x.name === r.group);
    if (!g) { g = { name: r.group, rows: [] }; groups.push(g); }
    g.rows.push(r);
  });
  return groups.map((g) => `<div class="section-title"><h2>${g.name}</h2><span class="chip">${g.rows.length}</span></div>
  <div class="card tight">${g.rows.map((r) => `<a class="list-row" href="#${String(r.href).replace(/^#/, "")}" style="text-decoration:none;color:inherit"><span class="icon-tile">${icon("clipboard")}</span><div class="grow"><div class="name">${esc(r.title)}</div><div class="due">${esc(r.sub)}</div></div><div class="end"><div class="amount num">${fmt(r.amount)}</div></div></a>`).join("")}</div>`).join("");
}

function renderSearch() {
  const count = String(searchQuery).trim() ? Store.globalSearch(searchQuery).length : 0;
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>بحث شامل</h1><div class="sub">التزامات ومصاريف ومستحقات وأهداف ومحافظ — مكان واحد</div></div>
  </header>
  <div class="card form-card">
    <label class="field-label" for="globalSearchInput">ابحث في كل حاجة</label>
    <input class="input" id="globalSearchInput" type="search" placeholder="مثال: تلاجة" value="${esc(searchQuery)}" autocomplete="off">
  </div>
  <div id="searchResults">${renderSearchResults()}</div>
  <p class="due" style="margin-top:8px">${String(searchQuery).trim() ? `النتايج: ${count}` : "البحث محلي على الجهاز — بيشتغل أوفلاين."}</p>`;
}

// حقل تاريخ عربي: يوم/شهر/سنة نصاً (بدل mm/dd/yyyy بتاع المتصفح) وبنخزّن ISO
function arDateDisplay(iso) {
  const s2 = String(iso || "").trim();
  const m = s2.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s2;
}
function parseArabicDate(value) {
  const s2 = String(value || "").trim();
  if (!s2) return "";
  let m = s2.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) {
    const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s2)) return s2;
  return null;
}
function arabicDateField(id, value, labelText) {
  return `<label>${labelText} <input class="field-input" id="${id}" type="text" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="يوم/شهر/سنة" value="${esc(arDateDisplay(value))}"></label>`;
}

function renderExpenses() {
  const member = Store.currentMemberObj();
  const canSeeAll = !member || member.permission === "all";
  const months = Store.expenseMonths();
  if (expMonth === null) expMonth = months.length ? months[0] : monthKey(new Date());
  const list = Store.filterExpenses({ month: expMonth, q: expQuery, category: expCatFilter, walletId: expWalletFilter, owner: expOwnerFilter });
  const totals = Store.expenseTotals(list);
  const byCat = Store.expenseCategoryTotals(list);
  const byOwner = canSeeAll ? Store.expenseOwnerTotals(list) : [];
  // سطر الميزانية: بيقارن صرف الشهر كله للتصنيف بحد الميزانية (مش الصفوف المفلترة).
  const monthByCat = expMonth ? Store.expenseCategoryTotals(Store.filterExpenses({ month: expMonth })) : [];
  const budgetLine = (cat) => {
    if (!expMonth) return "";
    const limit = Store.budgetFor(cat);
    if (!limit) return "";
    const row = monthByCat.find((x) => x.category === cat);
    const spent = row ? row.total : 0;
    const pct = Math.round((spent / limit) * 100);
    const over = spent > limit;
    return `<div class="due"${over ? ' style="color:var(--coral-ink);font-weight:700"' : ""}>الشهر: ${fmt(spent)} من حد ${fmt(limit)} — ${pct}%${over ? " (تجاوز)" : ""}</div>`;
  };
  // مقارنة بالشهر اللي فات — بنفس الفلاتر عشان المقارنة تبقى عادلة.
  const prevMonth = expMonth ? Store.previousMonthKey(expMonth) : "";
  const prevTotal = prevMonth
    ? Store.expenseTotals(Store.filterExpenses({ month: prevMonth, q: expQuery, category: expCatFilter, walletId: expWalletFilter, owner: expOwnerFilter })).total
    : 0;
  const diff = totals.total - prevTotal;
  const diffPct = prevTotal > 0 ? Math.round((Math.abs(diff) / prevTotal) * 100) : null;
  const wallets = Store.wallets();
  const cats = (Store.state.quickAdd && Store.state.quickAdd.categories) || [];
  const members = Store.members();
  const monthLabel = (m) => {
    const parts = String(m || "").split("-");
    const nm = AR_MONTH_NAMES[Number(parts[1]) - 1];
    return (nm || m) + " " + (parts[0] || "");
  };
  // مقارنة كل تصنيف بالشهر اللي فات — بتظهر بس لما يكون فيه شهر محدد.
  // بنضم تصنيفات الشهر اللي فات اللي مافيهاش صرف الشهر ده عشان الانخفاض يبان.
  const prevByCat = prevMonth
    ? Store.expenseCategoryTotals(Store.filterExpenses({ month: prevMonth, q: expQuery, category: expCatFilter, walletId: expWalletFilter, owner: expOwnerFilter }))
    : [];
  const catRows = byCat.slice();
  prevByCat.forEach((p2) => {
    if (!catRows.some((c) => c.category === p2.category)) catRows.push({ category: p2.category, total: 0, count: 0 });
  });
  const catDelta = (cat) => {
    if (!prevMonth) return "";
    const cur = (byCat.find((c) => c.category === cat) || {}).total || 0;
    const prev = (prevByCat.find((c) => c.category === cat) || {}).total || 0;
    if (!prev) return cur ? `<div class="due">جديد الشهر ده</div>` : "";
    const pct = Math.round(((cur - prev) / prev) * 100);
    if (pct === 0) return `<div class="due">زي ${monthLabel(prevMonth)} بالظبط</div>`;
    const up = pct > 0;
    return `<div class="due" style="color:${up ? "var(--coral-ink)" : "var(--mint-ink)"};font-weight:700">${up ? "▲" : "▼"} ${Math.abs(pct)}% عن ${monthLabel(prevMonth)}</div>`;
  };

  const row = (e) => {
    const w = Store.walletById(e.walletId);
    const owner = Store.memberById(e.owner || "father");
    if (expEditRow === e.id) {
      return `<div class="card editing">
      <div class="field-label" style="margin:0 2px 8px">تعديل المصروف</div>
      <div style="display:flex;gap:8px;margin-bottom:8px">
        <input class="input num" id="exp2-amount-${e.id}" type="number" inputmode="numeric" min="1" value="${e.amount}" aria-label="مبلغ المصروف" style="flex:1">
        <input class="input" id="exp2-date-${e.id}" type="date" value="${e.date}" aria-label="تاريخ المصروف" style="flex:1">
      </div>
      <select class="input" id="exp2-cat-${e.id}" aria-label="تصنيف المصروف" style="width:100%;margin-bottom:10px">${cats.map((c) => `<option${c === e.category ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <div style="display:flex;gap:8px">
        <button class="btn" type="button" data-exp2-save="${e.id}" style="flex:1">حفظ</button>
        <button class="btn secondary" type="button" data-exp2-cancel="1" style="flex:1">إلغاء</button>
      </div>
    </div>`;
    }
    return `<div class="manage-row">
      <div class="list-row">
        <span class="icon-tile">${icon("wallet")}</span>
        <div class="grow"><div class="name">${esc(e.category)}</div><div class="due">${esc(e.date)}${w ? " • " + esc(w.name) : ""}${canSeeAll && owner ? " • " + esc(owner.name) : ""}</div></div>
        <div class="end"><div class="amount num">${fmt(e.amount)}</div></div>
      </div>
      <div class="row-actions"><div class="btn-row" style="margin-top:0;flex:1">
        <button class="btn small secondary" type="button" data-exp2-edit="${e.id}">تعديل</button>
        <button class="btn small secondary" type="button" data-exp2-del="${e.id}">حذف</button>
      </div></div>
    </div>`;
  };
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>سجل المصاريف</h1><div class="sub">كل مصروفاتك — شهر وبحث وفلتر وإجمالي وتصدير</div></div>
  </header>
  <div class="card soft hero-remaining">
    <div class="label">إجمالي المعروض (${totals.count} مصروف)</div>
    <div class="big num">${fmt(totals.total)} <span class="unit">${curLabel()}</span></div>
    <div class="weekly">${expMonth ? monthLabel(expMonth) : "كل الشهور"}</div>
    ${prevMonth ? `<div class="weekly">الشهر اللي فات (${monthLabel(prevMonth)}): ${fmt(prevTotal)} ${curLabel()}${prevTotal > 0 ? ` — ${diff >= 0 ? "أعلى" : "أقل"} ${fmt(Math.abs(diff))} (${diffPct}%)` : " — مفيش مصاريف"}</div>` : ""}
  </div>
  <div class="card">
    <div class="filter-bar">
      <label>الشهر
        <select class="input" id="expMonthSel">
          ${months.map((m) => `<option value="${m}"${m === expMonth ? " selected" : ""}>${monthLabel(m)}</option>`).join("")}
          <option value=""${expMonth === "" ? " selected" : ""}>كل الشهور</option>
        </select>
      </label>
      <label>بحث
        <input class="field-input" type="text" id="expSearch" value="${esc(expQuery)}" placeholder="تصنيف أو مبلغ أو محفظة">
      </label>
      <div class="filter-grid">
        <label>التصنيف
          <select class="input" id="expCatSel"><option value="">كل التصنيفات</option>${cats.map((c) => `<option value="${esc(c)}"${c === expCatFilter ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>
        </label>
        <label>المحفظة
          <select class="input" id="expWalSel"><option value="">كل المحافظ</option>${wallets.map((w) => `<option value="${esc(w.id)}"${w.id === expWalletFilter ? " selected" : ""}>${esc(w.name)}</option>`).join("")}</select>
        </label>
      </div>
      ${canSeeAll ? `<label>الفرد
          <select class="input" id="expMemSel"><option value="">كل الأفراد</option>${members.map((m) => `<option value="${esc(m.id)}"${m.id === expOwnerFilter ? " selected" : ""}>${esc(m.name)}</option>`).join("")}</select>
        </label>` : ""}
    </div>
    <div class="btn-row"><button class="btn secondary" id="expCsvBtn" type="button">تصدير المعروض CSV</button></div>
  </div>
  ${catRows.length ? `<div class="section-title"><h2>حسب التصنيف</h2><span class="chip">${catRows.length}</span></div>
  <div class="card tight">${catRows.map((c) => `<div class="list-row"><span class="icon-tile">${icon("chart")}</span><div class="grow"><div class="name">${esc(c.category)}</div><div class="due">${c.count} مصروف</div>${catDelta(c.category)}${budgetLine(c.category)}</div><div class="end"><div class="amount num">${fmt(c.total)}</div></div></div>`).join("")}</div>` : ""}
  ${byOwner.length ? `<div class="section-title"><h2>حسب الفرد</h2><span class="chip">${byOwner.length}</span></div>
  <div class="card tight">${byOwner.map((m) => `<div class="list-row"><span class="icon-tile">${icon("users")}</span><div class="grow"><div class="name">${esc(m.name)}</div><div class="due">${m.count} مصروف</div></div><div class="end"><div class="amount num">${fmt(m.total)}</div></div></div>`).join("")}</div>` : ""}
  <div class="section-title"><h2>المصاريف</h2><a class="chip" href="#/add">+ إضافة مصروف</a></div>
  ${list.length ? `<div class="card tight">${list.map(row).join("")}</div>`
    : `<div class="card"><p class="due empty-note">مفيش مصاريف في الفترة دي — غيّر الفلتر أو اضغط «+ إضافة مصروف» لتسجيل أول مصروف.</p></div>`}
  ${expUndo ? `<div class="card form-card"><div class="list-row"><div class="grow"><div class="name">اتحذف مصروف ${esc(expUndo.category)} — ${fmt(expUndo.amount)} ${curLabel()}</div><div class="due">تقدر ترجّعه قبل ما تسيب الشاشة</div></div><div class="end"><button class="btn small" id="expUndoBtn" type="button">تراجع</button></div></div></div>` : ""}`;
}

// فلتر سجل التغييرات (0037) — الحالة على مستوى الشاشة، مش محفوظة.
let changeLogFilter = "all";
let chgClearArm = false; // تأكيد مسح السجل في مكانه (0038)
const CHANGE_LOG_AREAS = [
  { id: "all", label: "الكل" },
  { id: "expenses", label: "مصروفات" },
  { id: "bills", label: "فواتير" },
  { id: "budgets", label: "ميزانيات" },
  { id: "goals", label: "أهداف" },
  { id: "settings", label: "صلاحيات" }
];

// «قبل كام» بالعامية — الأرقام في .num عشان العربي/اللاتيني ما يتعكسوش.
function changeWhen(iso) {
  const t = new Date(iso).getTime();
  if (!t || isNaN(t)) return "";
  const pl = (n, one, two, few) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `<span class="num">${n}</span> ${few}` : `<span class="num">${n}</span> ${one}`);
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return "دلوقتي";
  if (mins < 60) return `قبل ${pl(mins, "دقيقة", "دقيقتين", "دقايق")}`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `قبل ${pl(hrs, "ساعة", "ساعتين", "ساعات")}`;
  const days = Math.round(hrs / 24);
  return `قبل ${pl(days, "يوم", "يومين", "أيام")}`;
}

function renderRoles() {
  const role = Store.state.role;
  const view = Store.roleView(role);
  const today = new Date();
  const btn = (r, label) => `<button class="role-btn ${role === r ? "active" : ""}" data-role="${r}" type="button" aria-pressed="${role === r}">${label}</button>`;

  // كارت حساب الدور: مصاريف الفرد المرتبط بالدور هذا الشهر + آخر طلباته
  const roleMember = Store.members().find((m) => m.role === view.role) || null;
  const roleExp = roleMember
    ? Store.expenseTotals(Store.filterExpenses({ month: monthKey(new Date()), owner: roleMember.id }))
    : { count: 0, total: 0 };
  const roleReqs = roleMember ? Store.requests().filter((r) => r.memberId === roleMember.id).slice(-3).reverse() : [];
  const ROLE_REQ_LABELS = { pending: "معلَّق", approved: "موافَق", rejected: "مرفوض", cancelled: "ملغى" };
  const roleCard = `<div class="section-title"><h2>حساب الدور</h2></div>
  <div class="card">
    <div class="list-row" style="padding:0"><span class="icon-tile">${icon("users")}</span><div class="grow"><div class="name">${esc(roleMember ? roleMember.name : view.label)}</div><div class="due">مصاريف ${currentMonthLabel(new Date())}: <span class="num">${fmt(roleExp.total)}</span> ${curLabel()} في ${roleExp.count} مصروف</div></div></div>
    ${roleReqs.length
      ? `<div class="section-title" style="margin-top:10px"><h2>آخر طلباته</h2><span class="chip">${roleReqs.length}</span></div>${roleReqs.map((r) => `<div class="list-row"><span class="icon-tile">${icon("bell")}</span><div class="grow"><div class="name">${fmt(r.amount)} ${curLabel()}</div><div class="due">${esc(r.reason)}</div></div><div class="end"><span class="chip">${ROLE_REQ_LABELS[r.status] || r.status}</span></div></div>`).join("")}`
      : `<p class="due" style="margin-top:8px">مفيش طلبات مسجّلة للدور ده.</p>`}
  </div>`;
  let body = "";
  if (view.role === "kids") {
    body = `<div class="card soft hero-remaining">
      <div class="label">ظرف مصروفك هذا الأسبوع</div>
      <div class="big num">${fmt(view.envelope.weekly)} <span class="unit">${curLabel()}</span></div>
      <div class="weekly">${view.envelope.note}</div>
    </div>
    <p class="due" style="margin-top:12px">${view.note}</p>`;
  } else {
    const rows = view.obligations.map((o) => `<div class="list-row">
        <span class="icon-tile ${o.status === "paid" ? "mint" : ""}">${icon(o.icon)}</span>
        <div class="grow"><div class="name">${esc(o.name)}</div><div class="due">${KIND_LABELS[o.kind]} • ${dueLine(o, today)}</div></div>
        <div class="end"><div class="amount num">${fmt(Store.obligationAmount(o))}</div>${statusChip(o, today)}</div>
      </div>`).join("");
    body = `<div class="card soft hero-remaining">
      <div class="label">المتبقي بعد حجز الالتزامات</div>
      <div class="big num">${fmt(Store.remaining())} <span class="unit">${curLabel()}</span></div>
      <div class="weekly">المتاح هذا الأسبوع: <span class="num">${fmt(Store.weeklyAvailable(today))}</span> ${curLabel()}</div>
    </div>
    <div class="section-title"><h2>الالتزامات ${view.role === "mother" ? "المشتركة" : ""}</h2><span class="chip">${view.obligations.length}</span></div>
    <div class="card tight">${rows}</div>
    ${view.hiddenCount ? `<p class="due" style="margin-top:12px">مخفي عن هذا الدور: ${view.hiddenCount} التزام خاص بالأب.</p>` : ""}`;
  }

  const logAll = Store.changeLog();
  const logShown = (changeLogFilter === "all" ? logAll : logAll.filter((c) => c.area === changeLogFilter)).slice(0, 8);
  const filterChips = CHANGE_LOG_AREAS.map((f) => {
    const n = f.id === "all" ? logAll.length : logAll.filter((c) => c.area === f.id).length;
    return `<button class="role-btn chg-chip${changeLogFilter === f.id ? " active" : ""}" type="button" data-chg-filter="${f.id}" aria-pressed="${changeLogFilter === f.id}">${f.label}${n ? ` (${n})` : ""}</button>`;
  }).join("");
  const filterLabel = (CHANGE_LOG_AREAS.find((f) => f.id === changeLogFilter) || {}).label || "الكل";
  const logCard = logShown.length
    ? `<div class="section-title"><h2>آخر التغييرات</h2><span class="chip">${logShown.length}</span></div>
  <div class="card tight" style="padding:10px 12px"><div class="btn-row wrap" role="group" aria-label="فلتر سجل التغييرات">${filterChips}</div></div>
  ${chgClearArm
    ? `<div class="card tight" style="padding:10px 12px"><div class="list-row" style="padding:0"><div class="grow"><div class="name">متأكد تمسح السجل؟</div><div class="due">هيتشال كل التغييرات ويفضل سطر واحد إن السجل اتمسح.</div></div></div><div class="btn-row wrap"><button class="btn" data-chg-clear-ok="1" type="button">أيوه امسح</button><button class="btn secondary" data-chg-clear-cancel="1" type="button">إلغاء</button></div></div>`
    : `<div class="btn-row wrap"><button class="btn secondary" id="chgCsvBtn" type="button">تصدير السجل CSV</button><button class="btn secondary" data-chg-clear="1" type="button">مسح السجل</button></div>`}
  <div class="card tight">${logShown.map((c) => `<div class="list-row"><span class="icon-tile">${icon("clock")}</span><div class="grow"><div class="name">${esc(c.text)}</div><div class="due">${esc(c.memberName || "—")}${c.role ? ` • ${ROLE_LABELS[c.role] || ""}` : ""} • ${changeWhen(c.at)}</div></div></div>`).join("")}</div>`
    : `<div class="section-title"><h2>آخر التغييرات</h2></div>
  <div class="card tight" style="padding:10px 12px"><div class="btn-row wrap" role="group" aria-label="فلتر سجل التغييرات">${filterChips}</div></div>
  <div class="card"><p class="due empty-note">${logAll.length ? `مفيش تغييرات في «${filterLabel}» — جرّب «الكل».` : "مفيش تغييرات مسجلة لسه — أي مصروف أو فاتورة أو ميزانية بتتسجل هنا باسم صاحبها."}</p></div>`;

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>أدوار العائلة</h1><div class="sub">منظور كل فرد — بحدود الخصوصية</div></div>
  </header>

  <div class="role-switch" role="group" aria-label="اختر الدور">
    ${btn("father", "الأب")}
    ${btn("mother", "الأم")}
    ${btn("kids", "الأولاد")}
  </div>
  <p class="role-note">${view.label}: ${view.note}</p>
  ${roleCard}
  ${logCard}
  <a class="card hub-card" href="#/perms" style="text-decoration:none"><span class="icon-tile">${icon("users")}</span><div><div class="name">صلاحيات التعديل</div><div class="due">مين يعدّل إيه: فواتير، ميزانيات، أهداف، إعدادات</div></div></a>
  ${body}`;
}

/* ---------- 8ب) مصفوفة الصلاحيات (0035): مين يعدّل إيه — شاشة واحدة ---------- */
// لافتة «عرض فقط» فوق شاشة القسم لما الدور الحالي مش مسموح له يعدّل.
const PERM_AREA_LABELS = { bills: "الفواتير", budgets: "الميزانيات", goals: "الأهداف", settings: "الإعدادات" };
function permLockNotice(area) {
  if (Store.canEdit(area)) return "";
  const label = PERM_AREA_LABELS[area] || area;
  const roleLabel = ROLE_LABELS[Store.currentRole()] || "";
  return `<div class="card perm-lock"><div class="list-row"><span class="icon-tile">${icon("info")}</span><div class="grow"><div class="name">عرض فقط في ${label}</div><div class="due">دورك (${roleLabel}) مش مسموح له يعدّل ${label} — التعديل بيتفتح من «صلاحيات التعديل».</div></div></div></div>`;
}

function renderPerms() {
  const perms = Store.permissions();
  const role = Store.currentRole();
  const canChange = role === "father";
  const areas = Store.permAreas();
  const rows = ["father", "mother", "kids"].map((r) => {
    const list = Store.editAreasFor(r);
    const cells = areas.map((a) => {
      const on = !!perms[r][a.id];
      const locked = r === "father" || !canChange;
      return `<button class="perm-chip${on ? " on" : ""}" type="button" data-perm-role="${r}" data-perm-area="${a.id}" aria-pressed="${on}" aria-label="${a.label}: ${on ? "تعديل" : "عرض فقط"}" ${locked ? "disabled" : ""}>${a.label}${on ? " ✓" : ""}</button>`;
    }).join("");
    const sub = r === "father"
      ? "كل الأقسام — الأب دايمًا بيعدّل"
      : list.length ? `بيعدّل: ${list.join(" • ")}` : "عرض فقط في كل الأقسام";
    return `<div class="perm-row">
      <div class="list-row" style="padding:0">
        <span class="icon-tile ${r === role ? "mint" : ""}">${icon("users")}</span>
        <div class="grow"><div class="name">${ROLE_LABELS[r]}${r === role ? " — دورك الحالي" : ""}</div><div class="due">${sub}</div></div>
      </div>
      <div class="perm-grid">${cells}</div>
    </div>`;
  }).join("");
  const mine = Store.editAreasFor(role);
  const all = areas.map((a) => a.label);
  const rest = all.filter((l) => mine.indexOf(l) === -1);
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="roles" type="button" aria-label="رجوع لأدوار العائلة">${icon("back")}</button>
    <div class="title-block"><h1>صلاحيات التعديل</h1><div class="sub">مين يعدّل إيه — أربع مناطق بس</div></div>
  </header>

  <div class="card blue-light">
    <div class="total-label">دورك الحالي</div>
    <div class="total-value" style="font-size:24px">${ROLE_LABELS[role]}</div>
    <div class="due">${mine.length ? `بيعدّل: ${mine.join(" • ")}${rest.length ? ` • عرض فقط: ${rest.join(" • ")}` : ""}` : "عرض فقط في كل الأقسام"}</div>
  </div>

  <div class="section-title"><h2>المصفوفة</h2><span class="chip">3 أدوار × 4 مناطق</span></div>
  <div class="card tight">${rows}</div>
  <p class="due" id="permStatus">${canChange ? "دوس على أي قسم عشان تسمح بالتعديل أو تمنعه — بيتحفظ فورًا على الجهاز." : "المصفوفة بتتعدل من حساب الأب بس — إنت دلوقتي للعرض فقط."}</p>
  <p class="due">دي صلاحيات التعديل فقط؛ مين يشوف إيه (خصوصية الديون وظرف المصروف) مكانها «أدوار العائلة».</p>`;
}

/* ---------- 9) أفراد الأسرة — حسابات محلية + صلاحيات (P2-13) ---------- */
const PERM_LABELS = { all: "يرى الكل", shared: "المشترك فقط", envelope: "الظرف فقط" };
const ROLE_LABELS = { father: "الأب", mother: "الأم", kids: "الأولاد" };

function renderMembers() {
  const me = Store.currentMemberObj();
  const demoBtn = demoEntryButtonHtml();
  const isFather = me.role === "father" && me.permission === "all";
  const today = new Date();
  const totals = Store.memberTotals(today);
  const cards = Store.members().map((m) => {
    const t = totals.per.find((p) => p.member.id === m.id) || { income: m.income || 0, spent: 0 };
    const active = m.id === me.id;
    const permOptions = ["all", "shared", "envelope"].map((p) =>
      `<option value="${p}" ${m.permission === p ? "selected" : ""}>${PERM_LABELS[p]}</option>`).join("");
    const controls = isFather ? `
      <div class="form-row">
        <label>الصلاحية
          <select class="field-input" data-perm-for="${m.id}" ${m.role === "father" ? "disabled" : ""}>${permOptions}</select>
        </label>
        <label>الدخل الشهري (${curLabel()})
          <input class="field-input" type="number" min="0" value="${m.income || 0}" data-income-for="${m.id}">
        </label>
        ${m.role === "kids" ? `<label>ظرف الأسبوع (${curLabel()})
          <input class="field-input" type="number" min="0" value="${m.allowanceWeekly || 0}" data-allowance-for="${m.id}">
        </label>` : ""}
      </div>
      <div class="btn-row">
        <button class="btn" data-save-member="${m.id}" type="button">حفظ ${esc(m.name)}</button>
        ${m.role !== "father" && !active ? `<button class="btn secondary" data-del-member="${m.id}" type="button">حذف الحساب</button>` : ""}
      </div>` : "";
    return `<div class="card member-card" data-member-card="${m.id}">
      <div class="list-row">
        <span class="icon-tile ${active ? "mint" : ""}">${icon("family")}</span>
        <div class="grow"><div class="name">${esc(m.name)}${active ? " — الحساب النشط" : ""}</div><div class="due">${ROLE_LABELS[m.role] || m.role} • ${PERM_LABELS[m.permission] || m.permission}${m.note ? ` • ${esc(m.note)}` : ""}</div></div>
        <div class="end"><div class="amount num">${fmt(t.spent)}</div><div class="due">مصروف الشهر</div></div>
      </div>
      <div class="weekly" style="margin-top:6px">دخل: <span class="num">${fmt(t.income)}</span> ${curLabel()}${m.role === "kids" ? ` • ظرف: <span class="num">${fmt(m.allowanceWeekly || 0)}</span> ${curLabel()}/أسبوع` : ""}</div>
      <div class="btn-row">
        ${active ? "" : `<button class="btn secondary" data-switch-member="${m.id}" type="button">التبديل لهذا الحساب</button>`}
      </div>
      ${controls}
    </div>`;
  }).join("");

  const addForm = isFather ? `
    <div class="section-title"><h2>إضافة حساب</h2></div>
    <div class="card form-card">
      <div class="form-row">
        <label>الاسم
          <input class="field-input" type="text" id="nm-name" placeholder="مثال: أم كريم">
        </label>
        <label>الدور
          <select class="field-input" id="nm-role">
            <option value="mother">الأم</option>
            <option value="kids">الأولاد</option>
          </select>
        </label>
        <label>الصلاحية
          <select class="field-input" id="nm-permission">
            <option value="shared">المشترك فقط</option>
            <option value="envelope">الظرف فقط</option>
            <option value="all">يرى الكل</option>
          </select>
        </label>
        <label>الدخل الشهري (${curLabel()})
          <input class="field-input" type="number" min="0" value="0" id="nm-income">
        </label>
      </div>
      <div class="btn-row"><button class="btn" id="addMemberBtn" type="button">إضافة الحساب</button></div>
    </div>` : `<p class="due" style="margin-top:12px">التعديل وإضافة الحسابات للأب فقط — أنت ترى حسابك.</p>`;

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>أفراد الأسرة</h1><div class="sub">حساب مستقل لكل فرد — بصلاحيات يحددها الأب</div></div>
  </header>

  <p class="due">الحسابات ملفات محلية على هذا الجهاز — بلا كلمة مرور ولا تسجيل دخول حقيقي؛ المصادقة الحقيقية مع الباك-إند والمزامنة لاحقاً. لكل فرد مصروفاته ودخله الخاصة.</p>
  ${demoBtn ? `<div class="card form-card" style="margin-bottom:12px">
    <p class="due">جرّب التطبيق ببيانات عرض — بلا حساب وبلا PIN. بياناتك المحفوظة لا تُمس.</p>
    <div class="btn-row">${demoBtn}</div>
  </div>` : ""}
  ${cards}
  ${addForm}`;
}

/* ---------- 10) ميزانيات بحدود وتنبيهات (P2-9) ---------- */
// معاينة «بعد هذا المصروف»: بلا حصر عند صفر — التجاوز يظهر كمبلغ تجاوز صريح.
function weeklyAfter(amount) {
  const rem = Store.weeklyAvailable() - Math.max(0, amount || 0);
  return rem >= 0 ? { over: false, amount: rem } : { over: true, amount: -rem };
}

function weeklyAfterText(amount) {
  const wa = weeklyAfter(amount);
  return wa.over
    ? `بعد هذا المصروف: تجاوز بـ <span class="num">${fmt(wa.amount)}</span> ${curLabel()}`
    : `بعد هذا المصروف: <span class="num">${fmt(wa.amount)}</span> ${curLabel()}`;
}

function budgetHintText(category) {
  const b = Store.budgetStatus(category);
  if (b.state === "none") return `${category}: بلا حد شهري — حدد حداً من شاشة الميزانيات لو عايز تنبيه.`;
  if (b.state === "over") return `${category}: تجاوزت الحد — صرفت ${fmt(b.spent)} من ${fmt(b.limit)} (${b.pct}%) — التسجيل مش متوقف.`;
  if (b.state === "near") return `${category}: اقتربت من الحد — صرفت ${fmt(b.spent)} من ${fmt(b.limit)} (${b.pct}%).`;
  return `${category}: صرفت ${fmt(b.spent)} من ${fmt(b.limit)} (${b.pct}%) — متبقي ${fmt(b.limit - b.spent)} ${curLabel()}.`;
}

function budgetBarHtml(b) {
  const pctW = Math.min(100, b.pct);
  return `<div class="plan-progress"><div class="bar ${b.state === "over" ? "over" : ""}"><span style="width:${pctW}%"></span></div><span class="plan-pct num">${b.pct}%</span></div>`;
}

function budgetStateHtml(b) {
  if (b.state === "over") return `<span class="budget-state-over">تجاوزت الحد بـ <span class="num">${fmt(b.spent - b.limit)}</span> ${curLabel()} — التسجيل مش متوقف</span>`;
  if (b.state === "near") return `<span class="budget-state-near">اقتربت من الحد — صرفت <span class="num">${fmt(b.spent)}</span> من <span class="num">${fmt(b.limit)}</span> (<span class="num">${b.pct}%</span>)</span>`;
  if (b.state === "none") return `بلا حد — حدد حداً شهرياً لو عايز تنبيه`;
  return `متبقي <span class="num">${fmt(b.limit - b.spent)}</span> ${curLabel()} من الحد`;
}

function renderBudgets() {
  const today = new Date();
  const cards = Store.budgets(today).map((b) => `<div class="card">
      <div class="list-row">
        <span class="icon-tile">${icon("wallet")}</span>
        <div class="grow"><div class="name">${esc(b.category)}</div><div class="due">${budgetStateHtml(b)}</div></div>
        <div class="end"><div class="amount num">${fmt(b.spent)}</div><div class="due">من ${b.limit ? fmt(b.limit) : "—"}</div></div>
      </div>
      ${budgetBarHtml(b)}
      <div class="form-row" style="margin-top:10px">
        <label>الحد الشهري (${curLabel()})
          <input class="field-input" type="number" min="0" value="${b.limit}" data-limit-for="${b.category}">
        </label>
      </div>
      <div class="btn-row wrap"><button class="btn secondary" data-save-budget="${b.category}" type="button">حفظ الحد</button>${b.limit > 0 ? `<button class="btn secondary" data-clear-budget="${b.category}" type="button">مسح الحد</button>` : ""}</div>
    </div>`).join("");

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>ميزانيات الشهر</h1><div class="sub">حد شهري لكل تصنيف — وتنبيه عند ${Store.settings().budgetWarnPct}% و100%</div></div>
  </header>

  ${permLockNotice("budgets")}
  <p class="due">الحدود يدوية — بتتحدد هنا بس، وبلا اقتراح تلقائي من التاريخ. التنبيه داخل التطبيق فقط (بلا إشعارات نظام). تجاوز الحد لا يمنع التسجيل أبداً.</p>
  ${cards}`;
}

/* ---------- 11ب) الميزانية المشتركة (P3-1) ---------- */
function sharedShareHtml(r) {
  if (r.state === "over") return `<span class="budget-state-over">تجاوز نصيبه بـ <span class="num">${fmt(r.spent - r.share)}</span> ${curLabel()} — التسجيل مش متوقف</span>`;
  if (r.state === "near") return `<span class="budget-state-near">قرب نصيبه — صرف <span class="num">${fmt(r.spent)}</span> من <span class="num">${fmt(r.share)}</span> (<span class="num">${r.pct}%</span>)</span>`;
  if (r.state === "none") return `بلا نصيب من الوعاء — حدد نصيباً لو عايز متابعة`;
  return `متبقي <span class="num">${fmt(r.share - r.spent)}</span> ${curLabel()} من نصيبه`;
}

function renderSharedBudget() {
  const s = Store.sharedSummary(new Date());
  const rows = s.rows.map((r) => `<div class="card">
      <div class="list-row">
        <span class="icon-tile">${icon("users")}</span>
        <div class="grow"><div class="name">${esc(r.member.name)}</div><div class="due">${sharedShareHtml(r)}</div></div>
        <div class="end"><div class="amount num">${fmt(r.spent)}</div><div class="due">من ${r.share ? fmt(r.share) : "—"}</div></div>
      </div>
      ${budgetBarHtml({ state: r.state, limit: r.share, spent: r.spent, pct: r.pct })}
      <div class="form-row" style="margin-top:10px">
        <label>نصيب ${esc(r.member.name)} من الوعاء (${curLabel()})
          <input class="field-input" type="number" min="0" value="${r.share}" data-share-for="${r.member.id}">
        </label>
      </div>
      <div class="btn-row wrap"><button class="btn secondary" data-save-share="${r.member.id}" type="button">حفظ النصيب</button></div>
    </div>`).join("");

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>ميزانية العائلة المشتركة</h1><div class="sub">وعاء واحد للشهر — لكل فرد نصيب، ومصروفه بيتخصم من نصيبه</div></div>
  </header>

  <div class="card">
    <div class="list-row">
      <span class="icon-tile">${icon("wallet")}</span>
      <div class="grow"><div class="name">وعاء الشهر</div><div class="due">مصروف <span class="num">${fmt(s.spent)}</span> من موزّع <span class="num">${fmt(s.allocated)}</span></div></div>
      <div class="end"><div class="amount num">${fmt(s.total)}</div><div class="due">الإجمالي</div></div>
    </div>
    <div class="form-row" style="margin-top:10px">
      <label>إجمالي الميزانية المشتركة (${curLabel()})
        <input class="field-input" type="number" min="0" id="sharedTotal" value="${s.total}">
      </label>
    </div>
    <div class="btn-row wrap"><button class="btn" id="saveSharedTotal" type="button">حفظ الإجمالي</button></div>
    <div class="filter-note">موزّع <span class="num">${fmt(s.allocated)}</span> • غير موزّع <span class="num">${fmt(s.unallocated)}</span> • متبقي بعد المصروف <span class="num">${fmt(s.remaining)}</span> ${curLabel()}</div>
  </div>

  <p class="due">النصيب حد تخطيطي: لو فرد صرف أكتر من نصيبه التطبيق بيوضّح كده وما بيمنعش التسجيل. تقليل نصيب فرد بيرجّع الفرق لغير الموزّع.</p>
  ${rows}`;
}

/* ---------- 11) أهداف ادخار (P2-10) ---------- */
function goalBarHtml(p) {
  const pctW = Math.min(100, p.pct);
  return `<div class="plan-progress"><div class="bar"><span style="width:${pctW}%"></span></div><span class="plan-pct num">${p.pct}%</span></div>`;
}

function renderGoals() {
  const weekly = Store.weeklyAvailable();
  const cards = Store.goals().map((g) => {
    const p = Store.goalProgress(g);
    const doneChip = p.complete ? ` <span class="chip" style="background:var(--mint);color:var(--mint-ink)">اكتمل الهدف</span>` : "";
    return `<div class="card">
      <div class="list-row">
        <span class="icon-tile ${p.complete ? "mint" : ""}">${icon("flag")}</span>
        <div class="grow"><div class="name">${esc(g.name)}${doneChip}</div><div class="due">${g.targetDate ? `التاريخ المستهدف: ${esc(g.targetDate)}` : "بلا تاريخ مستهدف"}${g.note ? ` • ${esc(g.note)}` : ""}${Store.goalMonthlyAllocation(g.id) > 0 ? ` • تخصيص شهري من الفلوس المحررة: +${fmt(Store.goalMonthlyAllocation(g.id))} ${curLabel()}` : ""}</div></div>
        <div class="end"><div class="amount num">${fmt(g.saved)}</div><div class="due">من ${fmt(g.target)}</div></div>
      </div>
      ${goalBarHtml(p)}
      <div class="form-row" style="margin-top:10px">
        <label>إضافة مبلغ (${curLabel()})
          <input class="field-input" type="number" min="1" value="" placeholder="مثال: 5000" data-add-for="${g.id}">
        </label>
        <label>المبلغ المستهدف (${curLabel()})
          <input class="field-input" type="number" min="0" value="${g.target}" data-target-for="${g.id}">
        </label>
      </div>
      <div class="btn-row wrap">
        <button class="btn" data-add-goal="${g.id}" type="button">إضافة للهدف</button>
        <button class="btn secondary" data-save-goal="${g.id}" type="button">حفظ الهدف</button>
        <button class="btn secondary" data-del-goal="${g.id}" type="button">حذف الهدف</button>
      </div>
    </div>`;
  }).join("");

  const addForm = `
    <div class="section-title"><h2>هدف جديد</h2></div>
    <div class="card form-card">
      <div class="form-row">
        <label>اسم الهدف
          <input class="field-input" type="text" id="gl-name" placeholder="مثال: عمرة">
        </label>
        <label>المبلغ المستهدف (${curLabel()})
          <input class="field-input" type="number" min="0" value="50000" id="gl-target">
        </label>
        <label>التاريخ المستهدف (اختياري)
          <input class="field-input" type="text" id="gl-date" placeholder="مثال: يونيو 2027">
        </label>
      </div>
      <div class="btn-row"><button class="btn" id="addGoalBtn" type="button">إضافة الهدف</button></div>
    </div>`;

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>أهداف الادخار</h1><div class="sub">هدف لكل حاجة كبيرة — وتقدم واضح</div></div>
  </header>

  ${permLockNotice("goals")}
  <p class="due">الادخار تخصيص محلي فقط — لا حساب بنكي ولا تحويل فعلي؛ الإضافة تسجيل فقط ولا تخصم من المتاح (المتاح هذا الأسبوع: <span class="num">${fmt(weekly)}</span> ${curLabel()}). الأهداف عائلية — ظاهرة لكل الأفراد. التاريخ المستهدف للعرض فقط. لو المدخر تجاوز الهدف تظهر النسبة الحقيقية والشريط يقف عند 100%. اكتمال الهدف لا يحذفه — يفضل ظاهراً بعلامة «اكتمل الهدف»؛ والحذف يدوي فقط.</p>
  ${cards || `<p class="due empty-note">لسه مفيش أهداف — أضف أول هدف تحت.</p>`}
  ${addForm}`;
}

/* ---------- 12) تتبع الذهب (P2-7) ---------- */
function renderGold() {
  const sav = Store.savingsSummary();
  const prices = Store.goldPrices();
  const priceRows = [21, 18, 24].map((k) => `<div class="list-row">
      <span class="icon-tile">${icon("wallet")}</span>
      <div class="grow"><div class="name">عيار ${k}</div><div class="due">سعر الجرام الحالي (يدوي)</div></div>
      <div class="end"><div class="amount num">${fmt(prices[String(k)] || 0)}</div><div class="due">${curLabel()}/جرام</div></div>
    </div>
    <div class="form-row" style="margin-top:6px">
      <label>سعر جرام عيار ${k} (${curLabel()})
        <input class="field-input" type="number" min="0" value="${prices[String(k)] || 0}" data-price-for="${k}">
      </label>
    </div>
    <div class="btn-row"><button class="btn secondary" data-save-price="${k}" type="button">حفظ سعر عيار ${k}</button></div>`).join("");

  const itemCards = Store.goldItems().map((g) => `<div class="card">
      <div class="list-row">
        <span class="icon-tile">${icon("wallet")}</span>
        <div class="grow"><div class="name">${esc(g.name)} — عيار ${g.karat}</div><div class="due">${fmt(g.grams)} جرام × <span class="num">${fmt(Store.goldPrice(g.karat))}</span> ${curLabel()}/جرام${g.note ? ` • ${esc(g.note)}` : ""}</div></div>
        <div class="end"><div class="amount num">${fmt(Store.goldItemValue(g))}</div><div class="due">${curLabel()}</div></div>
      </div>
      <div class="form-row" style="margin-top:10px">
        <label>بيع (جرام)
          <input class="field-input" type="number" min="1" value="" placeholder="مثال: 2" data-sell-grams-for="${g.id}">
        </label>
        <label>سعر البيع للجرام (${curLabel()})
          <input class="field-input" type="number" min="0" value="${Store.goldPrice(g.karat)}" data-sell-price-for="${g.id}">
        </label>
      </div>
      <div class="btn-row">
        <button class="btn secondary" data-sell-gold="${g.id}" type="button">بيع</button>
        <button class="btn secondary" data-del-gold="${g.id}" type="button">حذف القطعة</button>
      </div>
    </div>`).join("");

  const txRows = Store.goldTransactions().slice().reverse().map((t) => `<div class="list-row">
      <span class="icon-tile">${icon(t.type === "buy" ? "wallet" : "chart")}</span>
      <div class="grow"><div class="name">${t.type === "buy" ? "شراء" : "بيع"}: ${esc(t.name)} — عيار ${t.karat}</div><div class="due">${fmtDay(new Date(t.date + "T00:00:00"))} • ${fmt(t.grams)} جرام × <span class="num">${fmt(t.price)}</span> ${curLabel()}</div></div>
      <div class="end"><div class="amount num">${fmt(t.grams * t.price)}</div><div class="due">${curLabel()}</div></div>
    </div>`).join("");

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>الذهب والمدخرات</h1><div class="sub">مدخراتك في مكان واحد — والذهب أصل منفصل لا يدخل في المتبقي</div></div>
  </header>

  <p class="due">سعر الجرام يدوي لكل عيار (سعر واحد للعيار، مشترك بين القطع) — بلا ربط بسعر لحظي (يحتاج خدمة خارجية)؛ الأسعار قابلة للتعديل وتتحدث القيمة فوراً. الذهب أصل عائلي لا مصروف — ظاهر لكل الأفراد، وقيمته تظهر منفصلة ولا تدخل أي إجمالي آخر (لا المتبقي بعد الحجز ولا المتاح الأسبوعي ولا التقرير)؛ وشراء الذهب لا يُسجَّل كمصروف ولا يخصم من المتاح.</p>

  <div class="card">
    <div class="list-row">
      <span class="icon-tile">${icon("chart")}</span>
      <div class="grow"><div class="name">إجمالي المدخرات</div><div class="due">ذهب + أرصدة المحافظ + المدفوع في الأهداف</div></div>
      <div class="end"><div class="amount num">${fmt(sav.total)}</div><div class="due">${curLabel()}</div></div>
    </div>
    <div class="list-row"><span class="icon-tile">${icon("wallet")}</span><div class="grow"><div class="name">الذهب</div><div class="due">${Store.goldItems().length} قطعة بسعر الجرام اليدوي</div></div><div class="end"><div class="amount num">${fmt(sav.gold)}</div><div class="due">${curLabel()}</div></div></div>
    <div class="list-row"><span class="icon-tile">${icon("wallet")}</span><div class="grow"><div class="name">أرصدة المحافظ</div><div class="due">كاش وبنك ومحفظة إلكترونية</div></div><div class="end"><div class="amount num">${fmt(sav.wallets)}</div><div class="due">${curLabel()}</div></div></div>
    <div class="list-row"><span class="icon-tile">${icon("flag")}</span><div class="grow"><div class="name">أهداف الادخار</div><div class="due">المدفوع في الأهداف</div></div><div class="end"><div class="amount num">${fmt(sav.goals)}</div><div class="due">${curLabel()}</div></div></div>
    ${sav.target ? `<div class="list-row"><span class="icon-tile">${icon("flag")}</span><div class="grow"><div class="name">هدف المدخرات</div><div class="due">فاضل <span class="num">${fmt(sav.remaining)}</span> ${curLabel()} للهدف</div></div><div class="end"><div class="amount num">${fmt(sav.target)}</div><div class="due">${sav.pct}%</div></div></div>
    <div class="plan-progress"><div class="bar"><span style="width:${Math.min(100, sav.pct)}%"></span></div><span class="plan-pct num">${sav.pct}%</span></div>` : ""}
    <div class="form-row" style="margin-top:10px">
      <label>هدف المدخرات (${curLabel()})
        <input class="field-input" type="number" min="0" id="savTarget" value="${sav.target}">
      </label>
    </div>
    <div class="btn-row wrap"><button class="btn secondary" id="saveSavTarget" type="button">حفظ الهدف</button></div>
    <div class="filter-note">المدخرات عرض فقط — مش بتتخصم من المتبقي بعد الحجز، وبتتحدث لوحدها لما تضيف ذهب أو تغيّر رصيد محفظة أو تحوش في هدف.</div>
  </div>

  <div class="card soft hero-remaining">
    <div class="label">إجمالي قيمة الذهب المملوك</div>
    <div class="big num">${fmt(Store.goldTotal())} <span class="unit">${curLabel()}</span></div>
  </div>

  <div class="section-title"><h2>سعر الجرام (يدوي)</h2></div>
  <div class="card tight">${priceRows}</div>

  <div class="section-title"><h2>الذهب المملوك</h2></div>
  ${itemCards || `<p class="due empty-note">لسه مفيش ذهب مسجل — سجّل أول شراء تحت.</p>`}

  <div class="section-title"><h2>شراء ذهب</h2></div>
  <div class="card form-card">
    <div class="form-row">
      <label>اسم القطعة
        <input class="field-input" type="text" id="gd-name" placeholder="مثال: غوايش">
      </label>
      <label>العيار
        <select class="field-input" id="gd-karat">
          <option value="21">21</option>
          <option value="18">18</option>
          <option value="24">24</option>
        </select>
      </label>
      <label>الجرامات
        <input class="field-input" type="number" min="1" value="10" id="gd-grams">
      </label>
      <label>سعر الجرام (${curLabel()})
        <input class="field-input" type="number" min="0" value="4000" id="gd-price">
      </label>
      <label>التاريخ
        <input class="field-input" type="date" id="gd-date">
      </label>
    </div>
    <div class="btn-row"><button class="btn" id="buyGoldBtn" type="button">تسجيل الشراء</button></div>
  </div>

  <div class="section-title"><h2>سجل المشتريات والمبيعات</h2></div>
  <div class="card tight">${txRows || `<p class="due empty-note">لسه مفيش عمليات مسجلة.</p>`}</div>`;
}

/* ---------- 13) رسائل البنك (P2-6) ---------- */
let smsResult = null; // {parsed, text, duplicate, logId}

function renderSms() {
  const q = Store.state.quickAdd;
  const cats = q.categories;
  const r = smsResult;
  const resultCard = r ? `
    <div class="section-title"><h2>المراجعة قبل الحفظ</h2></div>
    <div class="card form-card">
      ${r.parsed.amount <= 0 ? `<p class="due" style="color:var(--coral-ink);font-weight:700">لم أتعرف على المبلغ — أدخله يدوياً</p>` : ""}
      ${r.duplicate ? `<p class="due" style="color:var(--coral-ink);font-weight:700">انتبه: نفس الرسالة لُصقت اليوم — تحقق أنها ليست مكررة</p>` : ""}
      <div class="form-row">
        <label>المبلغ (${curLabel()})
          <input class="field-input" type="number" min="0" value="${r.parsed.amount || ""}" id="smsAmount" placeholder="مثال: 250">
        </label>
        <label>التاجر
          <input class="field-input" type="text" value="${esc(r.parsed.merchant)}" id="smsMerchant" placeholder="مثال: كارفور">
        </label>
        <label>التاريخ
          <input class="field-input" type="date" value="${r.parsed.dateISO || ""}" id="smsDate">
        </label>
      </div>
      <div class="field-label"><span>التصنيف${r.parsed.category ? "" : " — مش معروف من التاجر، اختره بنفسك"}</span></div>
      <div class="chip-row">${cats.map((c) => `<button class="chip ${c === r.parsed.category ? "" : "ghost"}" data-sms-cat="${c}" type="button">${c}</button>`).join("")}</div>
      <div class="btn-row"><button class="btn" id="saveSmsBtn" type="button">${r.duplicate ? "حفظ رغم التكرار" : "حفظ المصروف"}</button></div>
    </div>` : "";

  const tplCards = SMS_TEMPLATES.map((tpl) => `<div class="card">
      <div class="list-row">
        <span class="icon-tile">${icon("clipboard")}</span>
        <div class="grow"><div class="name">${esc(tpl.bank)}</div><div class="due">«${esc(tpl.test)}»</div></div>
        <button class="btn secondary" data-sms-test="${tpl.key}" type="button">جرّب الرسالة</button>
      </div>
    </div>`).join("");

  const logRows = Store.smsLog().slice().reverse().map((e) => `<div class="list-row">
      <span class="icon-tile">${icon("clipboard")}</span>
      <div class="grow"><div class="name">${esc(e.merchant || "بلا تاجر")} — <span class="num">${fmt(e.amount)}</span> ${curLabel()}${e.bank ? ` • ${esc(e.bank)}` : ""}</div><div class="due">${fmtDay(new Date(e.date + "T00:00:00"))} • ${esc(e.category || "بلا تصنيف")}</div></div>
      <div class="end"><span class="chip ${e.saved ? "" : "ghost"}">${e.saved ? "محفوظ" : "لم يُحفظ"}</span></div>
      <button class="btn secondary" data-del-sms="${e.id}" type="button">حذف القيد</button>
    </div>`).join("");

  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>رسائل البنك</h1><div class="sub">الصق رسالة البنك — المبلغ والتاجر يتملوا تلقائياً</div></div>
  </header>

  <p class="due">على الويب لا قراءة تلقائية للرسائل — الصق النص بنفسك؛ القراءة التلقائية الكاملة تحتاج تطبيقاً أصلياً. دقة التحليل تعتمد على صياغة الرسالة — راجع قبل الحفظ.</p>

  <div class="card form-card">
    <div class="form-row">
      <label>نص الرسالة
        <textarea class="field-input" id="smsText" rows="3" placeholder="مثال: تم خصم 250 جنيه من بطاقتك في كارفور">${r ? esc(r.text) : ""}</textarea>
      </label>
    </div>
    <div class="btn-row">
      <button class="btn" id="analyzeSmsBtn" type="button">تحليل الرسالة</button>
      <label class="btn secondary" for="smsPhotoInput">صورة رسالة</label>
      <input id="smsPhotoInput" type="file" accept="image/*" hidden>
    </div>
    <div id="smsStatus" class="due" role="status" aria-live="polite"></div>
    <p class="due">صورة الرسالة تُقرأ بنفس تقنية الإيصالات (Tesseract.js) — دقة قراءة الصورة محدودة — راجع البيانات قبل الحفظ. لو ما تعرفتش على المبلغ هيتفتح النموذج فاضي مع ملاحظة «لم أتعرف على المبلغ — أدخله يدوياً».</p>
  </div>

  <div class="section-title"><h2>قوالب البنوك — جرّب رسالة</h2></div>
  ${tplCards}

  ${resultCard}

  <div class="section-title"><h2>سجل الرسائل المحللة</h2></div>
  <p class="due">حذف قيد من السجل لا يحذف المصروف.</p>
  <div class="card tight">${logRows || `<p class="due empty-note">لسه مفيش رسائل محللة.</p>`}</div>`;
}

/* ---------- 14) قفل PIN + نسخ احتياطي (P2-18) ---------- */
let pendingImport = null; // نص ملف النسخة بانتظار تأكيد الاستعادة
let appLocked = Store.pinSet(); // التطبيق يبدأ مقفلاً لو فيه PIN
let lastActivity = Date.now();
const INACTIVITY_LOCK_MINUTES = 5;
function inactiveTooLong(lastActiveMs, nowMs) {
  return (nowMs - lastActiveMs) > INACTIVITY_LOCK_MINUTES * 60 * 1000;
}
function checkInactivity() {
  if (!Store.pinSet() || appLocked) return;
  if (inactiveTooLong(lastActivity, Date.now())) {
    appLocked = true;
    showScreen("lock");
  }
}

function renderLock() {
  const wait = Store.pinWaitSeconds();
  const demoBtn = demoEntryButtonHtml();
  return `<div class="lock-overlay">
    <div class="card" style="max-width:420px;margin:0 auto">
      <div class="title-block"><h1>التطبيق مقفل</h1><div class="sub">أدخل PIN المكون من 4 أرقام</div></div>
      <p class="due">PIN محلي فقط — بلا سيرفر وبلا استرداد لو نُسي. القفل بوابة واجهة فقط — البيانات في الجهاز تبقى غير مشفرة.</p>
      <div class="form-row">
        <label>PIN (4 أرقام)
          <input class="field-input" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]*" id="lockPin" placeholder="••••">
        </label>
      </div>
      ${wait > 0 ? `<p class="due" style="color:var(--coral-ink);font-weight:700">انتظر ${wait} ثانية قبل المحاولة التالية</p>` : ""}
      <div id="lockStatus" class="due" role="status" aria-live="polite"></div>
      <div class="btn-row"><button class="btn" id="unlockBtn" type="button">فتح التطبيق</button></div>
      ${demoBtn ? `<div class="btn-row">${demoBtn}</div>` : ""}
    </div>
  </div>`;
}

/* ---------- 14-أ) الدخول التجريبي — بلا تسجيل وبلا PIN (استثناء مالك 02:12 2026-11-27) ----------
   نقطة دخول واحدة: #/demo ← currentRoute() ← showScreen() ← enterDemoFlow() ← Store.enterDemo().
   زر الدخول التجريبي نفسه يأتي من دالة واحدة (demoEntryButtonHtml) في كل بوابة دخول
   (القفل، الأمان، أفراد الأسرة) — نفس الشكل ونفس السلوك، بلا نسخ.
   الأمان: التجريبي يعمل على مفتاح منفصل (idea07-v1-demo)؛ save() في وضع التجريبي
   تكتب هناك فقط — بيانات المستخدم في idea07-v1 لا تُمس أبداً. */
function demoEntryButtonHtml() {
  if (Store.isDemo()) return "";
  return `<a class="btn secondary" href="#/demo" data-demo-entry>دخول تجريبي</a>`;
}

function demoBannerHtml() {
  // زر الخروج class — لا id ثابت: البانر يُكتب في كل الأقسام الـ27، وid مكرر
  // يجعل querySelector يربط زر اللوحة فقط ويميت الزر على باقي الشاشات (حكم مراجعة).
  return `<div class="demo-banner" role="status"><span>وضع تجريبي — بيانات للعرض فقط</span><button class="btn secondary exit-demo-btn" type="button">الخروج من التجريبي</button></div>`;
}

function enterDemoFlow() {
  Store.enterDemo();
  appLocked = false;
  location.hash = "#/home";
  showScreen("home");
}

function exitDemoFlow() {
  Store.exitDemo();
  appLocked = Store.pinSet();
  location.hash = appLocked ? "#/lock" : "#/home";
  showScreen(appLocked ? "lock" : "home");
}

function renderSecurity() {
  const pinOn = Store.pinSet();
  const demoBtn = demoEntryButtonHtml();
  const last = Store.state.security && Store.state.security.lastBackupAt;
  const lastText = last ? `آخر نسخة: ${esc(last.slice(0, 10))}` : "لسه مفيش نسخة احتياطية";
  const pinCard = pinOn ? `
    <div class="section-title"><h2>تغيير PIN</h2></div>
    <div class="card form-card">
      <div class="form-row">
        <label>PIN الحالي
          <input class="field-input" type="password" inputmode="numeric" maxlength="4" id="secCurPin">
        </label>
        <label>PIN الجديد (4 أرقام)
          <input class="field-input" type="password" inputmode="numeric" maxlength="4" id="secNewPin">
        </label>
      </div>
      <div class="btn-row">
        <button class="btn" id="changePinBtn" type="button">تغيير PIN</button>
        <button class="btn secondary" data-remove-pin type="button">إزالة القفل</button>
      </div>
      <div id="secPinStatus" class="due" role="status" aria-live="polite"></div>
    </div>` : `
    <div class="section-title"><h2>تعيين PIN</h2></div>
    <div class="card form-card">
      <div class="form-row">
        <label>PIN جديد (4 أرقام)
          <input class="field-input" type="password" inputmode="numeric" maxlength="4" id="secNewPin">
        </label>
      </div>
      <div class="btn-row"><button class="btn" id="setPinBtn" type="button">تعيين PIN</button></div>
      <p class="due">لو نسيت PIN لا يوجد استرداد — احفظه في مكان آمن.</p>
      <div id="secPinStatus" class="due" role="status" aria-live="polite"></div>
    </div>`;
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>الأمان والنسخ</h1><div class="sub">PIN محلي + نسخة من بياناتك</div></div>
  </header>

  <p class="due">PIN محلي فقط — بلا سيرفر وبلا استرداد لو نُسي (احفظه في مكان آمن)؛ والقفل بوابة واجهة فقط — البيانات في الجهاز تبقى غير مشفرة. النسخ ملف يدوي — بلا سحابة حتى المزامنة؛ وبلا بصمة على الويب. بعد 3 محاولات PIN خاطئة تنتظر 30 ثانية؛ وبعد 5 دقائق بلا نشاط يُقفل التطبيق تلقائياً.</p>

  ${pinCard}

  ${demoBtn ? `
  <div class="section-title"><h2>جرّب قبل التسجيل</h2></div>
  <div class="card form-card">
    <p class="due">جرّب التطبيق ببيانات عرض — بلا حساب وبلا PIN. بياناتك المحفوظة لا تُمس.</p>
    <div class="btn-row">${demoBtn}</div>
  </div>` : ""}

  <div class="section-title"><h2>نسخة احتياطية</h2></div>
  <div class="card form-card">
    <p class="due">${lastText} — النسخة ملف JSON بكل البيانات (التزامات، مصاريف، أعضاء، ميزانيات، أهداف، ذهب، رسائل).</p>
    <div class="btn-row">
      <button class="btn" id="exportBackupBtn" type="button">تصدير نسخة احتياطية</button>
      <label class="btn secondary" for="importBackupInput">استعادة من ملف</label>
      <input id="importBackupInput" type="file" accept="application/json,.json" hidden>
    </div>
    <div class="btn-row">
      <button class="btn secondary" id="exportCsvBtn" type="button">تصدير CSV</button>
      <label class="btn secondary" for="mergeBackupInput">دمج من ملف</label>
      <input id="mergeBackupInput" type="file" accept="application/json,.json" hidden>
    </div>
    <div id="mergeConfirm" hidden>
      <p class="due" id="mergePreview"></p>
      <div class="btn-row"><button class="btn" id="confirmMergeBtn" type="button">أكّد الدمج</button><button class="btn secondary" id="cancelMergeBtn" type="button">إلغاء</button></div>
    </div>
    <div id="mergeStatus" class="due" role="status" aria-live="polite"></div>
    <div id="importConfirm" hidden>
      <p class="due" style="color:var(--coral-ink);font-weight:700">ستستبدل جميع البيانات الحالية — الاستعادة تستبدل كل البيانات ببيانات الملف.</p>
      <div class="btn-row"><button class="btn" id="confirmImportBtn" type="button">تأكيد الاستعادة</button></div>
    </div>
    <div id="secBackupStatus" class="due" role="status" aria-live="polite"></div>
  </div>`;
}

/* ---------- 15) تأهيل أول استخدام + إعدادات (P2-12) ---------- */
let onb = { step: 1, salary: "", reserved: "", payday: 25, walletCash: "", walletBank: "", walletEwallet: "", father: "أبو كريم", mother: "أم كريم", kids: "سارة وكريم", kidsAllowance: 300, kind: null, obName: "", obAmount: "", obExtra: "", obDue: "" };
const ONB_KINDS = [
  ["installment", "قسط", "الجهة (مثال: فاليو)"],
  ["bill", "فاتورة", "الجهة (مثال: شركة الكهرباء)"],
  ["school", "مدرسة", "اسم الطفل"],
  ["subscription", "اشتراك", "الجهة (مثال: النادي)"],
  ["gamaya", "جمعية", "اسم الجمعية"],
  ["debt", "دين", "لمن (مثال: أخي)"],
  ["rent", "إيجار", "اسم المكان"]
];
function buildOnbObligation(kind, name, amount, extra, due) {
  const base = { name, due };
  if (kind === "installment") return { ...base, kind, entity: extra || "—", monthly: amount, paid: 0, total: 1, icon: "clipboard" };
  if (kind === "bill") return { ...base, kind, entity: extra || "—", amount, icon: "bolt" };
  if (kind === "school") return { ...base, kind, child: extra || "—", term: "القسط الأول", monthly: amount, paid: 0, total: 1, icon: "school" };
  if (kind === "subscription") return { ...base, kind, entity: extra || "—", amount, renewal: "شهري", alertBefore: true, icon: "play" };
  if (kind === "gamaya") return { ...base, kind, round: amount, members: [], payouts: [], turnLog: [], turn: due, received: false, icon: "users" };
  if (kind === "debt") return { ...base, kind, toWhom: extra || "—", amount, repay: due, icon: "wallet" };
  return { ...base, kind: "rent", amount, icon: "home" };
}

function renderOnboarding() {
  const s = onb;
  const kindLabel = ONB_KINDS.find(([k]) => k === s.kind);
  const kindFields = s.kind ? `
    <div class="form-row">
      <label>اسم الالتزام
        <input class="field-input" type="text" id="onbObName" value="${esc(s.obName)}" placeholder="مثال: قسط الثلاجة">
      </label>
      <label>المبلغ الشهري (${curLabel()})
        <input class="field-input" type="number" inputmode="numeric" min="0" id="onbObAmount" value="${esc(s.obAmount)}" placeholder="مثال: 1200">
      </label>
    </div>
    <div class="form-row">
      <label>${kindLabel[2]}
        <input class="field-input" type="text" id="onbObExtra" value="${esc(s.obExtra)}">
      </label>
      <label>ميعاد الاستحقاق
        <input class="field-input" type="date" id="onbObDue" value="${esc(isoDue(s.obDue))}">
      </label>
    </div>` : "";
  const stepBody = s.step === 1 ? `
    <div class="section-title"><h2>خطوة 1 من 3 — راتبك ويوم القبض</h2></div>
    <div class="card form-card">
      <div class="form-row">
        <label>راتبك الشهري (${curLabel()})
          <input class="field-input" type="number" inputmode="numeric" min="0" id="onbSalary" value="${esc(s.salary)}" placeholder="مثال: 25000">
        </label>
        <label>المحجوز الشهري للالتزامات (${curLabel()})
          <input class="field-input" type="number" inputmode="numeric" min="0" id="onbReserved" value="${esc(s.reserved)}" placeholder="مثال: 14350">
        </label>
      </div>
      <div class="form-row">
        <label>يوم القبض (1–31)
          <input class="field-input" type="number" inputmode="numeric" min="1" max="31" id="onbPayday" value="${esc(s.payday)}">
        </label>
      </div>
      <div class="form-row">
        <label>رصيد الكاش (اختياري — ${curLabel()})
          <input class="field-input" type="number" inputmode="numeric" min="0" id="onbWalletCash" value="${esc(s.walletCash)}" placeholder="افتراضي: 2000">
        </label>
        <label>رصيد البنك (اختياري — ${curLabel()})
          <input class="field-input" type="number" inputmode="numeric" min="0" id="onbWalletBank" value="${esc(s.walletBank)}" placeholder="افتراضي: 6000">
        </label>
      </div>
      <div class="form-row">
        <label>رصيد المحفظة الإلكترونية (اختياري — ${curLabel()})
          <input class="field-input" type="number" inputmode="numeric" min="0" id="onbWalletEwallet" value="${esc(s.walletEwallet)}" placeholder="افتراضي: 2650">
        </label>
      </div>
      <p class="due">المحجوز هو المبلغ اللي بتحجزه شهرياً للالتزامات — والمتبقي = الراتب − المحجوز. يوم القبض يُخزَّن ويُعرض فقط — دورة الشهر تقويمية ولا تتغير. أرصدة المحافظ اختيارية — اتركها فاضية وستُستخدم الأرصدة التجريبية (كاش 2,000 / بنك 6,000 / محفظة إلكترونية 2,650).</p>
      <div class="btn-row"><button class="btn" id="onbNext1" type="button">التالي</button></div>
    </div>` : s.step === 2 ? `
    <div class="section-title"><h2>خطوة 2 من 3 — أفراد الأسرة</h2></div>
    <div class="card form-card">
      <div class="form-row">
        <label>اسم الأب
          <input class="field-input" type="text" id="onbFather" value="${esc(s.father)}">
        </label>
        <label>اسم الأم
          <input class="field-input" type="text" id="onbMother" value="${esc(s.mother)}">
        </label>
      </div>
      <div class="form-row">
        <label>أسماء الأولاد
          <input class="field-input" type="text" id="onbKids" value="${esc(s.kids)}">
        </label>
        <label>مصروف الأولاد الأسبوعي (${curLabel()})
          <input class="field-input" type="number" inputmode="numeric" min="0" id="onbKidsAllowance" value="${esc(s.kidsAllowance)}">
        </label>
      </div>
      <div class="btn-row">
        <button class="btn secondary" id="onbBack2" type="button">رجوع</button>
        <button class="btn" id="onbNext2" type="button">التالي</button>
      </div>
    </div>` : `
    <div class="section-title"><h2>خطوة 3 من 3 — أول التزام</h2></div>
    <div class="card form-card">
      <p class="due">اختر نوعاً واحداً من الأنواع السبعة واملأ حقوله الدنيا — وتقدر تضيف باقي التزاماتك بعدين من شاشة الإدارة.</p>
      <div class="chips">
        ${ONB_KINDS.map(([k, label]) => `<button class="chip ${s.kind === k ? "active" : ""}" data-onb-kind="${k}" type="button">${label}</button>`).join("")}
      </div>
      ${kindFields}
      <div class="btn-row">
        <button class="btn secondary" id="onbBack3" type="button">رجوع</button>
        <button class="btn" id="onbFinish" type="button">إنهاء التأهيل</button>
      </div>
    </div>`;
  return `
  <header class="app-header">
    <div class="title-block"><h1>أهلاً بيك في مصاريف العيلة والفواتير</h1><div class="sub">3 خطوات سريعة — أقل من دقيقتين</div></div>
  </header>
  <p class="due">التأهيل محلي — الاتصال بسيرفر العيلة اختياري من الإعدادات بعد كده؛ وإكماله يستبدل البيانات التجريبية كاملة ببياناتك؛ والتخطي يحتفظ بها. وتقدر تعدّل كل البيانات دي لاحقاً من الإعدادات.</p>
  <div class="btn-row" style="margin-bottom:12px"><button class="btn secondary" id="onbSkip" type="button">تخطي التأهيل — ابدأ بالبيانات التجريبية</button></div>
  ${stepBody}`;
}

// نص حالة المزامنة بين الأجهزة (بيتعرض في الإعدادات)
// ساعة بصيغة ١٢ ساعة بأرقام لاتيني (مثال: 7:05 م) — بدل toLocaleTimeString اللي بتطلع ١٩:٠٧ م
function fmtClock(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return "";
  const h24 = d.getHours();
  const h = h24 % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, "0");
  return h + ":" + m + " " + (h24 < 12 ? "ص" : "م");
}

function crossSyncText() {
  if (typeof CloudSync === "undefined") return "طبقة المزامنة بين الأجهزة مش محمّلة.";
  const st = CloudSync.status;
  if (!CloudSync.signedIn()) return "الجهاز ده مش موصول — كل حاجة محلية لحد ما توصل الجهاز بكود العيلة.";
  const parts = ["موصول"];
  if (st.lastSync) parts.push("آخر مزامنة: " + fmtClock(st.lastSync));
  if (st.pending) parts.push(`${st.pending} تغيير مستني النت`);
  if (st.conflicts) parts.push(`${st.conflicts} تعارض اتحل لصالح الأحدث`);
  if (st.lastError) parts.push("آخر خطأ: " + st.lastError);
  return parts.join(" • ");
}

// نص التقدم وقت التوصيل/المزامنة — بدل ما السطر يفضل ساكت دقيقة كاملة.
function syncProgressText() {
  if (typeof CloudSync === "undefined") return "طبقة المزامنة بين الأجهزة مش محمّلة.";
  const st = CloudSync.status || {};
  if (st.phase === "push") {
    return st.total ? `بترفع البيانات: ${st.done} من ${st.total} صف…` : "بترفع البيانات…";
  }
  if (st.phase === "pull") return "بنسحب بيانات العيلة…";
  return crossSyncText();
}

// بيرسم سطر الحالة وشريط التقدم من حالة المزامنة الحالية — بيتنادى من حدث
// المزامنة نفسها، فالسطر بيتحدث لوحده من غير إعادة تحميل.
function paintSyncState() {
  const el = document.getElementById("syncState");
  if (!el) return;
  el.textContent = syncProgressText();
  const st = (typeof CloudSync !== "undefined" && CloudSync.status) || {};
  const bar = document.getElementById("syncBar");
  const fill = document.getElementById("syncBarFill");
  if (bar) bar.hidden = !st.phase;
  if (fill) {
    const pct = st.phase === "push" && st.total ? Math.round((st.done / st.total) * 100) : st.phase === "pull" ? 100 : 0;
    fill.style.width = pct + "%";
  }
}

// لافتة الأوفلاين والتغييرات المعلّقة فوق المحتوى — بتقرأ من طبقة المزامنة
// اللي التطبيق بيستخدمها فعلًا (CloudSync: كود العيلة والـPIN)، وبتتحدث مع
// أحداث online/offline وكل تقدّم مزامنة. لو الجهاز داخل بحساب عضو في الطبقة
// القديمة (Cloud) نسيب اللافتة لها عشان مفيش اتنين بيكتبوا في نفس العنصر.
// صياغة عدد التغييرات المستنية الرفع بالعامية — من غير مشاكل مطابقة العدد
function pendingChangesText(n) {
  if (n === 1) return "تغيير واحد لسه مترفعش";
  if (n === 2) return "تغييرين لسه مترفعوش";
  return `${n} تغييرات لسه مترفعوش`;
}

function paintCloudBanner() {
  const el = document.getElementById("cloud-banner");
  if (!el) return;
  if (typeof Cloud !== "undefined" && Cloud.status && Cloud.status().signedIn) return;
  const online = !(typeof navigator !== "undefined" && navigator.onLine === false);
  const signedIn = typeof CloudSync !== "undefined" && typeof CloudSync.signedIn === "function" && CloudSync.signedIn();
  const st = (typeof CloudSync !== "undefined" && CloudSync.status) || {};
  const pending = signedIn && typeof CloudSync.outbox === "function" ? CloudSync.outbox().length : signedIn ? st.pending || 0 : 0;
  let text = "";
  let tap = false;
  if (!online) {
    text = pending
      ? `أوفلاين — شغال من نسخة الجهاز، وفيه ${pendingChangesText(pending)}، وهيرفعهم لوحده لما النت يرجع.`
      : "أوفلاين — شغال من نسخة الجهاز، وأي تعديل بيتحفظ عليه.";
  } else if (signedIn && pending) {
    text = `فيه ${pendingChangesText(pending)} — دوس للمزامنة دلوقتي.`;
    tap = true;
  } else if (signedIn && st.lastError) {
    text = `آخر مزامنة فشلت (${st.lastError}) — دوس لإعادة المحاولة.`;
    tap = true;
  }
  el.hidden = !text;
  el.textContent = text;
  el.classList.toggle("offline", !online);
  el.classList.toggle("cloud-banner-tap", tap);
  if (tap) el.dataset.tap = "sync";
  else delete el.dataset.tap;
}

function renderSettings() {
  const s = Store.settings();
  return `
  <header class="app-header">
    <button class="icon-btn" data-go="home" type="button" aria-label="رجوع للرئيسية">${icon("back")}</button>
    <div class="title-block"><h1>الإعدادات</h1><div class="sub">راتبك، عملتك، حدود التنبيه، والنسخ الاحتياطي</div></div>
  </header>

  ${permLockNotice("settings")}
  <a class="card" href="#/perms" style="text-decoration:none"><div class="list-row"><span class="icon-tile">${icon("users")}</span><div class="grow"><div class="name">صلاحيات التعديل</div><div class="due">مين يعدّل إيه: فواتير، ميزانيات، أهداف، إعدادات</div></div></div></a>
  <p class="due">كل حاجة بتتحفظ في الجهاز فورًا، وبتتزامن مع سيرفر العيلة لما تتصل؛ العملة تسمية فقط بلا تحويل؛ اللغة عربي فقط في v1؛ يوم القبض يُخزَّن ويُعرض فقط — دورة الشهر تقويمية.</p>

  <div class="section-title"><h2>الشكل</h2></div>
  <div class="card form-card">
    <p class="due">الوضع الغامق بيغيّر ألوان التطبيق كلها؛ «حسب الجهاز» بيتبع إعداد الجهاز نفسه.</p>
    <div class="btn-row wrap">
      <button class="role-btn theme-btn${(s.theme || "light") === "light" ? " active" : ""}" id="themeLight" type="button">فاتح</button>
      <button class="role-btn theme-btn${s.theme === "dark" ? " active" : ""}" id="themeDark" type="button">غامق</button>
      <button class="role-btn theme-btn${s.theme === "auto" ? " active" : ""}" id="themeAuto" type="button">حسب الجهاز</button>
    </div>
  </div>

  <div class="card form-card">
    <p class="due">كثافة العرض: «مضغوط» بيقلل المسافات وارتفاع الصفوف عشان تشوف حاجات أكتر في الشاشة.</p>
    <div class="btn-row wrap">
      <button class="role-btn theme-btn${(s.density || "cozy") === "cozy" ? " active" : ""}" id="densityCozy" type="button">مريح</button>
      <button class="role-btn theme-btn${s.density === "compact" ? " active" : ""}" id="densityCompact" type="button">مضغوط</button>
    </div>
  </div>

  <div class="section-title"><h2>أسعار الصرف (يدوي)</h2></div>
  <div class="card form-card">
    <p class="due">سعر ثابت بتكتبه إنت — بلا API وبلا إنترنت. بيتحفظ على الجهاز وبيستخدم في تحويل المبالغ الأجنبية للعملة الأساسية (${curLabel()}).</p>
    <div class="form-row">
      <label>دولار (USD) <input class="field-input" id="rateUSD" type="number" min="0" step="0.01" inputmode="decimal" placeholder="مثال: 48.5" value="${Store.rates().USD || ""}"></label>
      <label>ريال سعودي (SAR) <input class="field-input" id="rateSAR" type="number" min="0" step="0.01" inputmode="decimal" placeholder="مثال: 12.9" value="${Store.rates().SAR || ""}"></label>
    </div>
    <div class="form-row">
      <label>درهم (AED) <input class="field-input" id="rateAED" type="number" min="0" step="0.01" inputmode="decimal" placeholder="مثال: 13.2" value="${Store.rates().AED || ""}"></label>
      <label>&nbsp;<button class="btn" id="saveRatesBtn" type="button">حفظ الأسعار</button></label>
    </div>
    <p class="due" id="ratesNote">${(() => { const r = Store.rates(); const names = { USD: "دولار", SAR: "ريال سعودي", AED: "درهم" };
      const parts = ["USD", "SAR", "AED"].filter((c) => r[c]).map((c) => `${names[c]}: <span class="num">${fmt(r[c])}</span> ${curLabel()}`); return parts.length ? parts.join(" • ") : "مفيش أسعار مسجلة — الأرقام دي اختيارية."; })()}</p>
  </div>

  <div class="section-title"><h2>المزامنة بين الأجهزة</h2></div>
  <div class="card form-card" id="crossSyncCard">
    <p class="due">نفس كود العيلة والـPIN على أي جهاز = نفس البيانات. أي تعديل وانت أوفلاين بيتسجل هنا وبيتزامن أول ما النت يرجع؛ ولو جهازين عدّلوا نفس الحاجة، الأحدث بيكسب والتاني بياخد نسخة السيرفر.</p>
    <div class="form-row">
      <label>كود العيلة
        <input class="field-input" id="syncCode" type="text" autocomplete="off" placeholder="مثال: عيلة-عبدو-2026">
      </label>
      <label>PIN المزامنة
        <input class="field-input" id="syncPin" type="password" inputmode="numeric" autocomplete="new-password" placeholder="٤ أرقام أو أكتر">
      </label>
    </div>
    <div class="btn-row wrap">
      <button class="btn" id="syncConnectBtn" type="button">${typeof CloudSync !== "undefined" && CloudSync.signedIn() ? "مزامنة الآن" : "توصيل الجهاز"}</button>
      ${typeof CloudSync !== "undefined" && CloudSync.signedIn() ? `<button class="btn secondary" id="syncOutBtn" type="button">فصل الجهاز</button>` : ""}
    </div>
    <div class="sync-bar" id="syncBar" hidden><span id="syncBarFill"></span></div>
    <p class="due" id="syncState" role="status" aria-live="polite">${crossSyncText()}</p>
  </div>

  <div class="section-title"><h2>المزامنة مع السيرفر المحلي</h2></div>
  <div class="card form-card" id="cloudCard">
    <p class="due" id="cloudStatus" role="status" aria-live="polite">${typeof Cloud !== "undefined" ? Cloud.statusText() : "طبقة المزامنة مش محمّلة."}</p>
    <div class="form-row">
      <label>عنوان السيرفر
        <input class="field-input" type="url" id="cloudBase" placeholder="http://127.0.0.1:8124" value="${typeof Api !== "undefined" ? Api.baseUrl : ""}">
      </label>
      <label>مين اللي بيدخل
        <select class="field-input" id="cloudMember">
          ${(Store.state.members || []).map((m) => `<option value="${m.id}" ${Store.state.currentMember === m.id ? "selected" : ""}>${m.name}</option>`).join("")}
        </select>
      </label>
    </div>
    <div class="form-row">
      <label>رمز الدخول (PIN)
        <input class="field-input" type="password" inputmode="numeric" autocomplete="current-password" id="cloudPin" placeholder="••••">
      </label>
    </div>
    <div class="btn-row">
      <button class="btn" id="cloudConnectBtn" type="button">اتصل</button>
      <button class="btn secondary" id="cloudPullBtn" type="button">مزامنة الآن</button>
    </div>
    <div class="btn-row">
      <button class="btn secondary" id="cloudOutBtn" type="button">خروج من السيرفر</button>
    </div>
    <p class="due">أول اتصال: بيانات السيرفر هي المرجع. بعد كده أي تعديل بيتبعت لوحده، وأي تعديل من جهاز تاني بيتسحب — ولو مفيش نت بيتخزن هنا ويتبعت لما يرجع.</p>
  </div>

  <div class="section-title"><h2>بياناتك</h2></div>
  <div class="card form-card">
    <div class="form-row">
      <label>راتبك الشهري (${curLabel()})
        <input class="field-input" type="number" inputmode="numeric" min="0" id="setSalary" value="${Store.state.salary}">
      </label>
      <label>المحجوز الشهري (${curLabel()})
        <input class="field-input" type="number" inputmode="numeric" min="0" id="setReserved" value="${Store.state.reserved}">
      </label>
    </div>
    <div class="form-row">
      <label>يوم القبض (1–31)
        <input class="field-input" type="number" inputmode="numeric" min="1" max="31" id="setPayday" value="${s.payday}">
      </label>
    </div>
    <div class="btn-row"><button class="btn" id="saveProfileBtn" type="button">حفظ البيانات</button></div>
    <div id="setProfileStatus" class="due" role="status" aria-live="polite"></div>
  </div>

  <div class="section-title"><h2>العملة واللغة</h2></div>
  <div class="card form-card">
    <div class="form-row">
      <label>العملة (تسمية فقط — الأرقام لا تتغير)
        <select class="field-input" id="setCurrency">
          ${["جنيه", "ر.س", "د.إ", "$"].map((c) => `<option value="${c}" ${s.currency === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
      </label>
      <label>اللغة
        <select class="field-input" id="setLanguage" disabled>
          <option value="ar" selected>العربية (فقط في v1)</option>
        </select>
      </label>
    </div>
    <p class="due">اللغة عربي فقط في v1 — بلا واجهة إنجليزية.</p>
  </div>

  <div class="section-title"><h2>حدود التنبيه</h2></div>
  <div class="card form-card">
    <div class="form-row">
      <label>عتبة تحذير الميزانية (%)
        <input class="field-input" type="number" inputmode="numeric" min="1" max="100" id="setWarnPct" value="${s.budgetWarnPct}">
      </label>
      <label>أيام التذكير (مفصولة بفاصلة)
        <input class="field-input" type="text" id="setReminderDays" value="${s.reminderDays.join(",")}">
      </label>
    </div>
    <div class="btn-row"><button class="btn" id="saveAlertsBtn" type="button">حفظ حدود التنبيه</button></div>
    <div id="setAlertsStatus" class="due" role="status" aria-live="polite"></div>
  </div>

  <div class="section-title"><h2>واتساب</h2></div>
  <div class="card form-card">
    <p class="due">رقم الواتساب الافتراضي هو رقم الأب نفسه — التذكير يفتح wa.me لرقمه بنص جاهز. ورابط مجموعة العائلة اختياري (يغيّر المستلم — والنص يُنسخ والصقه في المجموعة لأن رابط الدعوة لا يحمل نصاً جاهزاً).</p>
    <div class="form-row">
      <label>رقم الواتساب (الأب)
        <input class="field-input" type="tel" id="setWaNumber" value="${esc(s.whatsappNumber || "")}" placeholder="مثال: 01xxxxxxxxx">
      </label>
      <label>رابط مجموعة العائلة (اختياري)
        <input class="field-input" type="url" id="setWaGroup" value="${esc(s.whatsappGroup || "")}" placeholder="https://chat.whatsapp.com/...">
      </label>
    </div>
    <div class="btn-row"><button class="btn" id="saveWaBtn" type="button">حفظ واتساب</button></div>
    <div id="setWaStatus" class="due" role="status" aria-live="polite"></div>
  </div>

  <div class="section-title"><h2>النسخ الاحتياطي</h2></div>
  <div class="card form-card">
    <p class="due">تصدير/استيراد JSON محلي فقط — نفس آلية شاشة «الأمان والنسخ» (بلا آلية ثانية)؛ والمشفر/السحابي مع المزامنة.</p>
    <div class="btn-row">
      <button class="btn" id="setExportBtn" type="button">تصدير نسخة احتياطية</button>
      <label class="btn secondary" for="setImportInput">استعادة من ملف</label>
      <input id="setImportInput" type="file" accept="application/json,.json" hidden>
    </div>
    <div id="setImportConfirm" hidden>
      <p class="due" style="color:var(--coral-ink);font-weight:700">ستستبدل جميع البيانات الحالية — الاستعادة تستبدل كل البيانات ببيانات الملف.</p>
      <div class="btn-row"><button class="btn" id="setConfirmImportBtn" type="button">تأكيد الاستعادة</button></div>
    </div>
    <div id="setBackupStatus" class="due" role="status" aria-live="polite"></div>
  </div>

  <div class="section-title"><h2>الأمان والنسخ</h2></div>
  <a class="card hub-card" href="#/security" style="text-decoration:none"><span class="icon-tile">${icon("check")}</span><div><div class="name">الأمان والنسخ</div><div class="due">PIN + نسخة احتياطية لبياناتك</div></div></a>

  <div class="section-title"><h2>إعادة الضبط</h2></div>
  <div class="card form-card">
    <p class="due">إعادة الضبط تعيد البيانات التجريبية كاملة (25,000 / 14,350 / 10,650) — بما فيها إلغاء PIN إن وُجد — ولا تمسح لفراغ.</p>
    <div class="btn-row"><button class="btn secondary" data-reset-demo type="button">إعادة تعيين البيانات التجريبية</button></div>
  </div>`;
}

// قراءة ملف نسخة احتياطية والتحقق منه (مشترك بين #/security و#/settings).
function readBackupFile(file, onOk, onBad) {
  const reader = new FileReader();
  reader.onload = () => {
    const text = String(reader.result || "");
    let ok = false;
    try { const p = JSON.parse(text); const d = p && p.data ? p.data : p; ok = !!(d && typeof d === "object" && Array.isArray(d.expenses) && Array.isArray(d.obligations)); } catch (e) { ok = false; }
    if (ok) onOk(text); else onBad();
  };
  reader.readAsText(file);
}

function readManageForm() {
  const kind = $("#mf-kind").value;
  const form = $(".form-card");
  const g = form.querySelector('.kind-fields:not([hidden])');
  const val = (n) => { const el = g.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ""; };
  const num = (n) => parseInt(val(n), 10) || 0;
  const chk = (n) => { const el = g.querySelector('[name="' + n + '"]'); return el ? el.checked : false; };
  const base = { kind, name: form.querySelector('[name="name"]').value.trim(), due: form.querySelector('[name="due"]').value.trim() };
  if (kind === "installment") Object.assign(base, { entity: val("entity"), monthly: num("monthly"), paid: num("paid"), total: num("total"), icon: "wallet" });
  else if (kind === "school") Object.assign(base, { child: val("child"), term: val("term"), monthly: num("monthly"), paid: num("paid"), total: num("total"), bus: val("bus"), uniform: val("uniform"), icon: "school" });
  else if (kind === "bill") Object.assign(base, { entity: val("entity"), amount: num("amount"), icon: "bolt" });
  else if (kind === "subscription") Object.assign(base, { entity: val("entity"), amount: num("amount"), renewal: val("renewal") || "شهري", alertBefore: chk("alertBefore"), icon: "flag" });
  else if (kind === "gamaya") {
    const editing = manageForm.editingId ? Store.byId(manageForm.editingId) : null;
    const names = val("members").split(/[،,]/).map((s) => s.trim()).filter(Boolean);
    const members = names.length ? names.map((name, i) => ({ name, turn: i + 1 })) : (editing && Array.isArray(editing.members) ? editing.members : []);
    Object.assign(base, { round: num("round"), members, turn: val("turn"), received: chk("received"), payouts: (editing && Array.isArray(editing.payouts) ? editing.payouts : []), turnLog: (editing && Array.isArray(editing.turnLog) ? editing.turnLog : []), icon: "users" });
  }
  else if (kind === "debt") Object.assign(base, { toWhom: val("toWhom"), amount: num("amount"), repay: val("repay"), private: chk("private"), icon: "wallet" });
  else if (kind === "rent") Object.assign(base, { amount: num("amount"), icon: "home" });
  return base;
}

/* ---------- التنقل ---------- */
const ROUTES = {
  home: { el: "screen-home", render: renderHome, title: "مصاريف العيلة والفواتير — لوحة الشهر" },
  installments: { el: "screen-installments", render: renderInstallments, title: "مصاريف العيلة والفواتير — الأقساط" },
  bills: { el: "screen-bills", render: renderBills, title: "مصاريف العيلة والفواتير — الفواتير" },
  add: { el: "screen-add", render: renderAdd, title: "مصاريف العيلة والفواتير — إضافة مصروف" },
  manage: { el: "screen-manage", render: renderManage, title: "مصاريف العيلة والفواتير — إدارة الالتزامات" },
  reminders: { el: "screen-reminders", render: renderReminders, title: "مصاريف العيلة والفواتير — التذكيرات" },
  report: { el: "screen-report", render: renderReport, title: "مصاريف العيلة والفواتير — التقرير الشهري" },
  roles: { el: "screen-roles", render: renderRoles, title: "مصاريف العيلة والفواتير — أدوار العائلة" },
  perms: { el: "screen-perms", render: renderPerms, title: "مصاريف العيلة والفواتير — صلاحيات التعديل" },
  members: { el: "screen-members", render: renderMembers, title: "مصاريف العيلة والفواتير — أفراد الأسرة" },
  budgets: { el: "screen-budgets", render: renderBudgets, title: "مصاريف العيلة والفواتير — ميزانيات الشهر" },
  sharedbudget: { el: "screen-sharedbudget", render: renderSharedBudget, title: "مصاريف العيلة والفواتير — ميزانية العائلة المشتركة" },
  goals: { el: "screen-goals", render: renderGoals, title: "مصاريف العيلة والفواتير — أهداف الادخار" },
  gold: { el: "screen-gold", render: renderGold, title: "مصاريف العيلة والفواتير — الذهب" },
  sms: { el: "screen-sms", render: renderSms, title: "مصاريف العيلة والفواتير — رسائل البنك" },
  lock: { el: "screen-lock", render: renderLock, title: "مصاريف العيلة والفواتير — مقفل" },
  security: { el: "screen-security", render: renderSecurity, title: "مصاريف العيلة والفواتير — الأمان والنسخ" },
  onboarding: { el: "screen-onboarding", render: renderOnboarding, title: "مصاريف العيلة والفواتير — التأهيل" },
  settings: { el: "screen-settings", render: renderSettings, title: "مصاريف العيلة والفواتير — الإعدادات" },
  obligation: { el: "screen-obligation", render: () => renderObligation(), title: "مصاريف العيلة والفواتير — تفاصيل الالتزام" },
  receivables: { el: "screen-receivables", render: renderReceivables, title: "مصاريف العيلة والفواتير — المستحقات" },
  seasonal: { el: "screen-seasonal", render: renderSeasonal, title: "مصاريف العيلة والفواتير — مصاريف موسمية" },
  requests: { el: "screen-requests", render: renderRequests, title: "مصاريف العيلة والفواتير — طلبات المصروف" },
  freed: { el: "screen-freed", render: renderFreed, title: "مصاريف العيلة والفواتير — فلوس محررة" },
  wallets: { el: "screen-wallets", render: renderWallets, title: "مصاريف العيلة والفواتير — محافظي" },
  calendar: { el: "screen-calendar", render: renderCalendar, title: "مصاريف العيلة والفواتير — تقويم الدفع" },
  subscriptions: { el: "screen-subscriptions", render: renderSubscriptions, title: "مصاريف العيلة والفواتير — الاشتراكات" },
  zakat: { el: "screen-zakat", render: renderZakat, title: "مصاريف العيلة والفواتير — حاسبة الزكاة" },
  debtplan: { el: "screen-debtplan", render: renderDebtPlan, title: "مصاريف العيلة والفواتير — خطة سداد الديون" },
  expenses: { el: "screen-expenses", render: renderExpenses, title: "مصاريف العيلة والفواتير — سجل المصاريف" },
  search: { el: "screen-search", render: renderSearch, title: "مصاريف العيلة والفواتير — بحث شامل" },
};

function currentRoute() {
  const h = (location.hash || "").replace(/^#\/?/, "");
  if (h === "demo") return "demo"; // نقطة الدخول التجريبي الواحدة.
  if (h.startsWith("obligation/")) {
    currentObligationId = h.slice("obligation/".length) || null;
    return "obligation";
  }
  return ROUTES[h] ? h : "home";
}

// تبويب الـ bottom-nav النشط لكل شاشة (ملاحظة التلميع (ج)) — الشاشات
// الجديدة تتبع أقرب تبويب (الداشبورد وكل شاشات المحور ← الرئيسية؛
// وتفاصيل الالتزام ← تبويب نوعه)؛ والقفل والتأهيل بلا تبويب.
const ROUTE_TAB = {
  home: "home", installments: "installments", bills: "bills", add: "add",
  manage: "home", reminders: "home", report: "home", roles: "home", perms: "home",
  members: "home", budgets: "home", goals: "home", gold: "home",
  sms: "home", security: "home", settings: "home", receivables: "home",
  seasonal: "home", requests: "home", freed: "home", wallets: "home",
  calendar: "home", subscriptions: "home", zakat: "home", debtplan: "home", expenses: "home",
  search: "home",
  search: "home", sharedbudget: "home"
};
function navTabForRoute(route, obligation) {
  if (route === "obligation") {
    const o = obligation || Store.byId(currentObligationId);
    if (!o) return "home";
    if (o.kind === "installment" || o.kind === "school") return "installments";
    if (o.kind === "bill") return "bills";
    return "home";
  }
  return ROUTE_TAB[route] || null;
}

// الوضع الغامق (0031): بيقرا الإعداد ويحطه على <html>.
function applyTheme() {
  const t = (Store.settings() && Store.settings().theme) || "light";
  let dark = t === "dark";
  if (t === "auto" && typeof window !== "undefined" && window.matchMedia) {
    try { dark = window.matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) {}
  }
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  return dark;
}

// كثافة العرض (0032): مريح أو مضغوط — بتتحط على <html> زي الثيم.
function applyDensity() {
  const d = (Store.settings() && Store.settings().density) === "compact" ? "compact" : "cozy";
  document.documentElement.setAttribute("data-density", d);
  return d;
}

// شارة التنبيهات على تبويب الفواتير (0028) — بتتحسب مع كل تنقل.
function updateNavBadges() {
  const n = Store.alertsBadgeCount(new Date());
  $$("[data-nav-badge]").forEach((el) => {
    if (n > 0) { el.textContent = n > 9 ? "9+" : String(n); el.hidden = false; }
    else { el.textContent = ""; el.hidden = true; }
  });
}

// الصلاحيات (0035): لو الدور مش مسموح له يعدّل القسم، عناصر الإدخال في الشاشة
// بتتعطّل (روابط التنقل والرجوع بتفضل شغالة) — واللافتة فوق بتشرح السبب.
const PERM_AREA_BY_ROUTE = { bills: "bills", budgets: "budgets", sharedbudget: "budgets", goals: "goals", settings: "settings" };
function applyPermLocks(route) {
  const area = PERM_AREA_BY_ROUTE[route];
  if (!area || Store.canEdit(area)) return;
  const sec = document.getElementById(ROUTES[route].el);
  if (!sec) return;
  sec.querySelectorAll("input, select, textarea, button").forEach((el) => {
    if (el.hasAttribute("data-go") || el.hasAttribute("data-bell")) return;
    el.disabled = true;
  });
  // روابط الإجراء (زي «ادفع عبر سهل») بتتقفل كمان — مش زراير فمش بتتعطّل بالخاصية.
  sec.querySelectorAll("a.btn").forEach((el) => {
    el.setAttribute("aria-disabled", "true");
    el.setAttribute("tabindex", "-1");
  });
}

function showScreen(route) {
  applyTheme();
  applyDensity();
  // وضع التعديل في المستحقات/الموسمي بيتقفل لما تسيب الشاشة
  if (route !== "receivables") editRecId = null;
  if (route !== "add") { editExpId = null; deleteExpId = null; }
  if (route !== "expenses") { expEditRow = null; expUndo = null; }
  if (route !== "seasonal") editSeaId = null;
  // الدخول التجريبي: مسار واحد — يدخل وضع التجريبي ويروح للوحة (بلا PIN وبلا تأهيل).
  if (route === "demo") { enterDemoFlow(); return; }
  // لو التطبيق مقفل بـ PIN، كل التنقل يروح لشاشة القفل (P2-18).
  if (typeof appLocked !== "undefined" && appLocked && route !== "lock") route = "lock";
  // لو التأهيل لم يكتمل، كل التنقل يروح للمعالج (P2-12) — بعد القفل.
  else if (typeof appLocked !== "undefined" && !appLocked && !Store.settings().onboarded && route !== "onboarding") route = "onboarding";
  Object.entries(ROUTES).forEach(([key, r]) => {
    const sec = document.getElementById(r.el);
    sec.innerHTML = (Store.isDemo() ? demoBannerHtml() : "") + r.render();
    sec.classList.toggle("active", key === route);
  });
  const tab = navTabForRoute(route);
  $$(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.route === tab));
  document.title = ROUTES[route].title;
  window.scrollTo(0, 0);
  bindScreenEvents(route);
  applyPermLocks(route);
  updateNavBadges();
}

// تصدير سجل التغييرات CSV (0038)
function exportChangeLogCsv() {
  const blob = new Blob([Store.changeLogCsv()], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const el = document.createElement("a");
  el.href = url;
  el.download = "change-log-" + isoDay(new Date()) + ".csv";
  el.click();
  URL.revokeObjectURL(url);
}

/* ---------- تصدير نسخة احتياطية (ملف JSON) — مشترك بين اللوحة وشاشة الأمان ---------- */
function exportBackupFile() {
  const blob = new Blob([Store.exportData()], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "family-expenses-backup-" + isoDay(new Date()) + ".json";
  a.click();
  URL.revokeObjectURL(url);
  Store.markBackup();
}

/* ---------- أحداث كل شاشة ---------- */
function bindScreenEvents(route) {
  $$("[data-go]").forEach((b) => b.addEventListener("click", () => { location.hash = "#/" + b.dataset.go; }));
  // زر الخروج من التجريبي — في بانر كل شاشة أثناء وضع التجريبي؛ يُربط الكل
  // (class لا id — البانر في 27 قسماً، وquerySelector يلتقط الأول فقط).
  $$(".exit-demo-btn").forEach((b) => b.addEventListener("click", () => { exitDemoFlow(); }));

  if (route === "home") {
    const dashBtn = $("#serverDashBtn");
    if (dashBtn) dashBtn.addEventListener("click", () => { loadServerDash(); });
    const bell = $("#bellBtn");
    if (bell) bell.addEventListener("click", () => { location.hash = "#/reminders"; });
    $$("[data-export-backup]").forEach((b) => b.addEventListener("click", () => {
      exportBackupFile();
      toast("اتصدّرت النسخة الاحتياطية");
      showScreen("home");
    }));
  }

  if (route === "installments") {
    const btn = $("#addPlanBtn");
    if (btn) btn.addEventListener("click", () => {
      manageForm = { open: true, editingId: null, kind: "installment" };
      location.hash = "#/manage";
    });
  }

  if (route === "bills") {
    $$("[data-bell]").forEach((b) => b.addEventListener("click", () => { location.hash = "#/reminders"; }));
    $$("[data-mark-paid]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.togglePaid(b.dataset.markPaid);
      if (o) toast(`${o.name}: اتسجل مدفوع`);
      showScreen("bills");
    }));
    const addBillBtn = $("#addBillBtn");
    if (addBillBtn) addBillBtn.addEventListener("click", () => {
      manageForm = { open: true, editingId: null, kind: "bill" };
      location.hash = "#/manage";
    });
    const addRec = $("#addRecurringBtn");
    if (addRec) addRec.addEventListener("click", () => { recurForm = true; recurEditId = null; showScreen("bills"); });
    $$("[data-rec-edit]").forEach((b) => b.addEventListener("click", () => { recurForm = true; recurEditId = b.dataset.recEdit; showScreen("bills"); }));
    const recCancel = $("#recCancel");
    if (recCancel) recCancel.addEventListener("click", () => { recurForm = false; recurEditId = null; showScreen("bills"); });
    const recSave = $("#recSave");
    if (recSave) recSave.addEventListener("click", () => {
      const name = String(($("#recName") || {}).value || "").trim();
      const amount = Math.floor(Number(($("#recAmount") || {}).value) || 0);
      if (!name) { toast("اكتب اسم الفاتورة"); return; }
      if (amount <= 0) { toast("اكتب مبلغ صحيح"); return; }
      const cycle = (($("#recCycle") || {}).value) || "monthly";
      const day = Math.min(31, Math.max(1, Number(($("#recDay") || {}).value) || 1));
      const startDate = parseArabicDate((($("#recStart") || {}).value) || "") || isoDay(new Date());
      const note = String((($("#recNote") || {}).value) || "").trim();
      if (recurEditId) {
        Store.updateObligation(recurEditId, { name, amount, cycle, day, startDate, note });
        toast("اتعدلت");
      } else {
        Store.addObligation({ kind: "bill", name, amount, category: "فواتير", cycle, day, startDate, note, autoPost: true, active: true, status: "due", icon: "bolt" });
        toast("الفاتورة المتكررة اتضافت");
      }
      recurForm = false;
      recurEditId = null;
      Store.postDueRecurring(new Date());
      showScreen("bills");
    });
    $$("[data-rec-history]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.recHistory;
      recHistoryId = recHistoryId === id ? null : id;
      showScreen("bills");
    }));
    $$("[data-rec-skip]").forEach((b) => b.addEventListener("click", () => {
      const key = Store.skipBillNext(b.dataset.recSkip);
      toast(key ? `اتخطى استحقاق ${key} — الاستحقاق اللي بعده` : "مفيش استحقاق يتخطى");
      showScreen("bills");
    }));
    $$("[data-rec-post]").forEach((b) => b.addEventListener("click", () => {
      const e = Store.postRecurringNow(b.dataset.recPost);
      toast(e ? "اتسجلت في المصاريف" : "مش قادر أسجلها");
      showScreen("bills");
    }));
    $$("[data-rec-auto]").forEach((b) => b.addEventListener("click", () => {
      const bill = Store.bills().find((x) => x.id === b.dataset.recAuto);
      if (bill) Store.updateObligation(bill.id, { autoPost: bill.autoPost === false });
      showScreen("bills");
    }));
    $$("[data-rec-toggle]").forEach((b) => b.addEventListener("click", () => {
      const bill = Store.bills().find((x) => x.id === b.dataset.recToggle);
      if (bill) Store.updateObligation(bill.id, { active: bill.active === false });
      showScreen("bills");
    }));
    $$("[data-rec-del]").forEach((b) => b.addEventListener("click", () => {
      recurConfirmId = b.dataset.recDel;
      showScreen("bills");
    }));
    $$("[data-rec-del-cancel]").forEach((b) => b.addEventListener("click", () => { recurConfirmId = null; showScreen("bills"); }));
    $$("[data-rec-del-ok]").forEach((b) => b.addEventListener("click", () => {
      Store.deleteObligation(b.dataset.recDelOk);
      recurConfirmId = null;
      toast("الفاتورة المتكررة اتحذفت");
      showScreen("bills");
    }));
  }

  if (route === "reminders") {
    $$("[data-mark-paid]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.togglePaid(b.dataset.markPaid);
      if (o) toast(`${o.name}: اتسجل مدفوع`);
      showScreen("reminders");
    }));
    $$("[data-wa-reminder]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.byId(b.dataset.waReminder);
      if (!o) return;
      openWaShare(waReminderText(o, new Date()), "reminder", o.id, o.name);
      showScreen("reminders");
    }));
    const remOverdueBtn = $("#remOverdueBtn");
    if (remOverdueBtn) remOverdueBtn.addEventListener("click", () => { remOverdueOnly = !remOverdueOnly; showScreen("reminders"); });
    const remShareWeekBtn = $("#remShareWeekBtn");
    if (remShareWeekBtn) remShareWeekBtn.addEventListener("click", () => {
      openWaShare(weekRemindersText(new Date()), "weekly-summary", null, "تذكيرات الأسبوع");
      showScreen("reminders");
    });
    const notifBtn = $("#enableNotifBtn");
    if (notifBtn) notifBtn.addEventListener("click", () => {
      const res = requestNotificationPermission();
      toast(res === "granted" ? "إشعارات المتصفح مفعّلة — تظهر أثناء فتح التطبيق" : res === "denied" ? "الإشعارات مرفوضة من المتصفح — فعّلها من إعدادات المتصفح" : res === "unsupported" ? "المتصفح ده لا يدعم الإشعارات" : "اطلب الإذن — وافق من نافذة المتصفح");
      showScreen("reminders");
    });
  }

  if (route === "manage") {
    const openBtn = $("#openFormBtn");
    if (openBtn) openBtn.addEventListener("click", () => {
      manageForm = { open: true, editingId: null, kind: "installment" };
      showScreen("manage");
    });

    const mSearch = $("#manageSearch");
    if (mSearch) mSearch.addEventListener("input", () => {
      manageQuery = mSearch.value;
      showScreen("manage");
      const again = $("#manageSearch");
      if (again && again.focus) {
        again.focus();
        try { again.setSelectionRange(again.value.length, again.value.length); } catch (e) { /* مش مدعوم */ }
      }
    });
    const mKind = $("#manageKindSel");
    if (mKind) mKind.addEventListener("change", () => { manageKind = mKind.value; showScreen("manage"); });
    const mOver = $("#manageOverdueBtn");
    if (mOver) mOver.addEventListener("click", () => { manageOnlyOverdue = !manageOnlyOverdue; showScreen("manage"); });
    const mSort = $("#manageSortSel");
    if (mSort) mSort.addEventListener("change", () => { manageSort = mSort.value; showScreen("manage"); });
    const mClear = $("[data-clear-manage]");
    if (mClear) mClear.addEventListener("click", () => { manageQuery = ""; manageKind = ""; manageOnlyOverdue = false; showScreen("manage"); });
    const mCsv = $("#manageCsvBtn");
    if (mCsv) mCsv.addEventListener("click", () => {
      const rows = Store.searchObligations({ q: manageQuery, kind: manageKind, overdueOnly: manageOnlyOverdue, today: new Date() });
      if (!rows.length) { toast("مفيش صفوف تتصدّر بالفلتر الحالي"); return; }
      downloadFile("obligations-" + (manageKind || "all") + ".csv", obligationsCSV(rows), "text/csv;charset=utf-8");
      toast(`نزل ملف CSV فيه ${rows.length} التزام`);
    });

    $$("[data-toggle-paid]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.togglePaid(b.dataset.togglePaid);
      if (o) toast(o.status === "paid" ? `${o.name}: اتعلم مدفوع` : `${o.name}: رجع متبقي`);
      showScreen("manage");
    }));

    $$("[data-skip]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.byId(b.dataset.skip);
      if (Store.skipObligation(b.dataset.skip)) toast(`${o ? o.name : "الالتزام"}: متخطَّى هذا الشهر — يستأنف الشهر التالي`);
      showScreen("manage");
    }));

    $$("[data-edit]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.byId(b.dataset.edit);
      if (!o) return;
      manageForm = { open: true, editingId: o.id, kind: o.kind };
      confirmDeleteId = null;
      showScreen("manage");
    }));

    $$("[data-del]").forEach((b) => b.addEventListener("click", () => {
      confirmDeleteId = b.dataset.del;
      showScreen("manage");
    }));
    $$("[data-cancel-del]").forEach((b) => b.addEventListener("click", () => {
      confirmDeleteId = null;
      showScreen("manage");
    }));
    $$("[data-confirm-del]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.byId(b.dataset.confirmDel);
      Store.deleteObligation(b.dataset.confirmDel);
      confirmDeleteId = null;
      if (o) toast(`اتحذف: ${o.name}`);
      showScreen("manage");
    }));

    const kindSel = $("#mf-kind");
    if (kindSel) kindSel.addEventListener("change", () => {
      manageForm.kind = kindSel.value;
      $$(".kind-fields").forEach((g) => { g.hidden = g.dataset.kind !== kindSel.value; });
    });

    const cancelBtn = $("#cancelFormBtn");
    if (cancelBtn) cancelBtn.addEventListener("click", () => {
      manageForm = { open: false, editingId: null, kind: "installment" };
      showScreen("manage");
    });

    const saveBtn = $("#saveFormBtn");
    if (saveBtn) saveBtn.addEventListener("click", () => {
      const data = readManageForm();
      if (!data.name) { toast("اكتب اسم الالتزام الأول"); return; }
      const amt = Store.obligationAmount(data);
      if (amt <= 0) { toast("اكتب مبلغ أكبر من صفر"); return; }
      if ((data.kind === "installment" || data.kind === "school") && data.paid > data.total) {
        toast("الأقساط المدفوعة أكبر من الإجمالي"); return;
      }
      if (manageForm.editingId) {
        Store.updateObligation(manageForm.editingId, data);
        toast(`اتعدل: ${data.name}`);
      } else {
        Store.addObligation(data);
        toast(`اتضاف: ${data.name}`);
      }
      manageForm = { open: false, editingId: null, kind: "installment" };
      showScreen("manage");
    });
  }

  if (route === "report") {
    const serverRepBtn = $("#serverReportBtn");
    if (serverRepBtn) serverRepBtn.addEventListener("click", () => { loadServerReport(); });
    // التصدير: لو متصل بالسيرفر بننزّل الملف الجاهز منه؛ وإلا الطريقة المحلية.
    const pdfBtn = $("#pdfBtn");
    if (pdfBtn) pdfBtn.addEventListener("click", async () => {
      if (cloudOn()) {
        const res = await Cloud.downloadExport("pdf", serverReportMonth || undefined);
        if (res.ok) { toast(`نزل ${res.filename} — افتحه واطبع أو احفظ PDF`); return; }
        toast("تصدير السيرفر فشل: " + (res.error || "خطأ") + " — بنصدّر من الجهاز");
      }
      if (typeof window.print === "function") window.print();
    });
    const rmSel = $("#reportMonthSel");
    if (rmSel) rmSel.addEventListener("change", () => { reportMonth = rmSel.value; showScreen("report"); });
    const exportBtn = $("#exportBtn");
    if (exportBtn) exportBtn.addEventListener("click", async () => {
      if (cloudOn()) {
        const res = await Cloud.downloadExport("xlsx", serverReportMonth || undefined);
        if (res.ok) { toast(`نزل ${res.filename} — ٤ أوراق جاهزة من السيرفر`); return; }
        toast("تصدير السيرفر فشل: " + (res.error || "خطأ") + " — بنصدّر من الجهاز");
      }
      exportReport();
    });
    const shareMonthBtn = $("#shareMonthBtn");
    if (shareMonthBtn) shareMonthBtn.addEventListener("click", () => {
      openWaShare(monthlySummaryText(new Date()), "monthly-summary", null, "ملخص شهري");
      showScreen("report");
    });
    const shareBtn = $("#shareWeeklyBtn");
    if (shareBtn) shareBtn.addEventListener("click", () => {
      openWaShare(weeklySummaryText(new Date()), "weekly-summary", null, "ملخص أسبوعي");
      showScreen("report");
    });
    const resetBtn = $("#resetBtn");
    if (resetBtn) resetBtn.addEventListener("click", () => {
      Store.reset();
      toast("رجعت بيانات العرض الأولية");
      showScreen("report");
    });
  }

  // مصفوفة الصلاحيات (0035): تبديل إذن التعديل لأي دور — من حساب الأب بس.
  if (route === "perms") {
    $$("[data-perm-role]").forEach((b) => b.addEventListener("click", () => {
      const role = b.dataset.permRole;
      const area = b.dataset.permArea;
      const was = !!(Store.permissions()[role] || {})[area];
      Store.setPermission(role, area, !was);
      showScreen("perms");
      const st = $("#permStatus");
      if (st) {
        const areaLabel = (Store.permAreas().find((x) => x.id === area) || {}).label || area;
        st.textContent = `اتحفظ: ${ROLE_LABELS[role] || role} — ${areaLabel}: ${was ? "عرض فقط" : "تعديل"}`;
      }
    }));
  }

  if (route === "roles") {
    const csvBtn = $("#chgCsvBtn");
    if (csvBtn) csvBtn.addEventListener("click", () => exportChangeLogCsv());
    $$("[data-chg-clear]").forEach((b) => b.addEventListener("click", () => { chgClearArm = true; showScreen("roles"); }));
    $$("[data-chg-clear-ok]").forEach((b) => b.addEventListener("click", () => { Store.clearChangeLog(); chgClearArm = false; showScreen("roles"); }));
    $$("[data-chg-clear-cancel]").forEach((b) => b.addEventListener("click", () => { chgClearArm = false; showScreen("roles"); }));
    $$("[data-chg-filter]").forEach((b) => b.addEventListener("click", () => {
      changeLogFilter = b.dataset.chgFilter || "all";
      showScreen("roles");
    }));
    $$("[data-role]").forEach((b) => b.addEventListener("click", () => {
      const m = Store.members().find((x) => x.role === b.dataset.role);
      if (m) Store.setMember(m.id); else Store.setRole(b.dataset.role);
      showScreen("roles");
    }));
  }

  if (route === "members") {
    $$("[data-switch-member]").forEach((b) => b.addEventListener("click", () => {
      Store.setMember(b.dataset.switchMember);
      showScreen("members");
    }));
    $$("[data-save-member]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.saveMember;
      const card = b.closest("[data-member-card]");
      const perm = card ? card.querySelector("[data-perm-for]") : null;
      const inc = card ? card.querySelector("[data-income-for]") : null;
      const allw = card ? card.querySelector("[data-allowance-for]") : null;
      const patch = {};
      if (perm && !perm.disabled) patch.permission = perm.value;
      if (inc) patch.income = Math.max(0, parseInt(inc.value, 10) || 0);
      if (allw) patch.allowanceWeekly = Math.max(0, parseInt(allw.value, 10) || 0);
      Store.updateMember(id, patch);
      toast("اتحفظ حساب " + (Store.memberById(id) ? Store.memberById(id).name : ""));
      showScreen("members");
    }));
    $$("[data-del-member]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        const name = Store.memberById(b.dataset.delMember) ? Store.memberById(b.dataset.delMember).name : "";
        if (Store.deleteMember(b.dataset.delMember)) toast("اتحذف حساب " + name);
        showScreen("members");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الحذف؟";
      }
    }));
    const addBtn = $("#addMemberBtn");
    if (addBtn) addBtn.addEventListener("click", () => {
      const name = $("#nm-name").value.trim();
      if (!name) { toast("اكتب اسم الحساب الأول"); return; }
      Store.addMember({
        name,
        role: $("#nm-role").value,
        permission: $("#nm-permission").value,
        income: Math.max(0, parseInt($("#nm-income").value, 10) || 0),
        note: ""
      });
      toast("اتضاف حساب " + name);
      showScreen("members");
    });
  }

  if (route === "budgets") {
    $$("[data-clear-budget]").forEach((b) => b.addEventListener("click", () => {
      const cat = b.dataset.clearBudget;
      Store.setBudget(cat, 0);
      toast(`اتمسح حد ${cat} — مفيش حد شهري على التصنيف ده`);
      showScreen("budgets");
    }));
    $$("[data-save-budget]").forEach((b) => b.addEventListener("click", () => {
      const cat = b.dataset.saveBudget;
      const card = b.closest(".card");
      const input = card ? card.querySelector("[data-limit-for]") : null;
      const v = input ? Math.max(0, parseInt(input.value, 10) || 0) : 0;
      Store.setBudget(cat, v);
      toast(`اتحفظ حد ${cat}: ${fmt(v)} ${curLabel()}`);
      showScreen("budgets");
    }));
  }

  if (route === "sharedbudget") {
    const saveTotal = document.getElementById("saveSharedTotal");
    if (saveTotal) saveTotal.addEventListener("click", () => {
      const inp = document.getElementById("sharedTotal");
      const v = inp ? Math.max(0, parseInt(inp.value, 10) || 0) : 0;
      Store.setSharedTotal(v);
      toast(`اتحفظ إجمالي الميزانية المشتركة: ${fmt(v)} ${curLabel()}`);
      showScreen("sharedbudget");
    });
    $$("[data-save-share]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.saveShare;
      const card = b.closest(".card");
      const input = card ? card.querySelector("[data-share-for]") : null;
      const want = input ? Math.max(0, parseInt(input.value, 10) || 0) : 0;
      const got = Store.setAllocation(id, want);
      const nm = Store.memberById(id) ? Store.memberById(id).name : id;
      toast(got < want ? `النصيب اتحدد بـ${fmt(got)} ${curLabel()} — الباقي من الوعاء مش كفاية` : `اتحفظ نصيب ${nm}: ${fmt(got)} ${curLabel()}`);
      showScreen("sharedbudget");
    }));
  }

  if (route === "goals") {
    $$("[data-add-goal]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.addGoal;
      const card = b.closest(".card");
      const input = card ? card.querySelector("[data-add-for]") : null;
      const v = input ? Math.max(0, parseInt(input.value, 10) || 0) : 0;
      if (v <= 0) { toast("اكتب المبلغ الأول"); return; }
      const g = Store.addToGoal(id, v);
      if (!g) return;
      const p = Store.goalProgress(g);
      const wNote = v > Store.weeklyAvailable() ? " — انتبه: أكبر من المتاح هذا الأسبوع" : "";
      toast(`اتضاف ${fmt(v)} ${curLabel()} لهدف ${g.name} — ${p.pct}%${p.complete ? " — اكتمل الهدف" : ""}${wNote}`);
      showScreen("goals");
    }));
    $$("[data-save-goal]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.saveGoal;
      const card = b.closest(".card");
      const input = card ? card.querySelector("[data-target-for]") : null;
      const v = input ? Math.max(0, parseInt(input.value, 10) || 0) : 0;
      Store.updateGoal(id, { target: v });
      toast("اتحفظ هدف " + (Store.goalById(id) ? Store.goalById(id).name : ""));
      showScreen("goals");
    }));
    $$("[data-del-goal]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        const name = Store.goalById(b.dataset.delGoal) ? Store.goalById(b.dataset.delGoal).name : "";
        if (Store.deleteGoal(b.dataset.delGoal)) toast("اتحذف هدف " + name);
        showScreen("goals");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الحذف؟";
      }
    }));
    const addBtn = $("#addGoalBtn");
    if (addBtn) addBtn.addEventListener("click", () => {
      const name = $("#gl-name").value.trim();
      if (!name) { toast("اكتب اسم الهدف الأول"); return; }
      const g = Store.addGoal({
        name,
        target: Math.max(0, parseInt($("#gl-target").value, 10) || 0),
        targetDate: $("#gl-date").value.trim()
      });
      toast("اتضاف هدف " + g.name);
      showScreen("goals");
    });
  }

  if (route === "gold") {
    const savBtn = document.getElementById("saveSavTarget");
    if (savBtn) savBtn.addEventListener("click", () => {
      const inp = document.getElementById("savTarget");
      const v = inp ? Math.max(0, parseInt(inp.value, 10) || 0) : 0;
      Store.setSavingsTarget(v);
      toast(v ? `اتحفظ هدف المدخرات: ${fmt(v)} ${curLabel()}` : "اتمسح هدف المدخرات");
      showScreen("gold");
    });
  }

  if (route === "gold") {
    $$("[data-save-price]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.savePrice;
      const card = b.closest(".card");
      const input = card ? card.querySelector("[data-price-for]") : null;
      const v = input ? Math.max(0, parseInt(input.value, 10) || 0) : 0;
      Store.setGoldPrice(k, v);
      toast(`اتحفظ سعر جرام عيار ${k}: ${fmt(v)} ${curLabel()}`);
      showScreen("gold");
    }));
    $$("[data-sell-gold]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.sellGold;
      const card = b.closest(".card");
      const gramsInput = card ? card.querySelector("[data-sell-grams-for]") : null;
      const priceInput = card ? card.querySelector("[data-sell-price-for]") : null;
      const g = gramsInput ? Math.max(0, Number(gramsInput.value) || 0) : 0;
      const p = priceInput ? Math.max(0, parseInt(priceInput.value, 10) || 0) : 0;
      if (g <= 0) { toast("اكتب جرامات البيع الأول"); return; }
      const item = Store.goldItemById(id);
      if (!item) return;
      if (g > item.grams) { toast(`لا تملك هذا القدر — المملوك ${fmt(item.grams)} جرام فقط`); return; }
      const tx = Store.sellGold(id, g, p);
      if (tx) toast(`اتسجّل بيع ${fmt(g)} جرام من ${item.name} بـ ${fmt(g * p)} ${curLabel()}`);
      showScreen("gold");
    }));
    $$("[data-del-gold]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        const name = Store.goldItemById(b.dataset.delGold) ? Store.goldItemById(b.dataset.delGold).name : "";
        if (Store.deleteGoldItem(b.dataset.delGold)) toast("اتحذفت قطعة " + name);
        showScreen("gold");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الحذف؟";
      }
    }));
    const buyBtn = $("#buyGoldBtn");
    if (buyBtn) buyBtn.addEventListener("click", () => {
      const name = $("#gd-name").value.trim();
      if (!name) { toast("اكتب اسم القطعة الأول"); return; }
      const tx = Store.buyGold({
        name,
        karat: parseInt($("#gd-karat").value, 10),
        grams: Math.max(0, Number($("#gd-grams").value) || 0),
        price: Math.max(0, parseInt($("#gd-price").value, 10) || 0),
        date: $("#gd-date").value.trim()
      });
      if (!tx) { toast("اكتب الجرامات الأول"); return; }
      toast(`اتسجّل شراء ${fmt(tx.grams)} جرام ${tx.name} عيار ${tx.karat} بـ ${fmt(tx.grams * tx.price)} ${curLabel()}`);
      showScreen("gold");
    });
  }

  if (route === "sms") {
    const analyze = (text) => {
      const t = String(text || "").trim();
      if (!t) { toast("الصق نص الرسالة الأول"); return; }
      const parsed = parseSmsText(t);
      const dup = Store.smsDuplicateToday(t);
      const entry = Store.logSms({ text: t, amount: parsed.amount, merchant: parsed.merchant, category: parsed.category, bank: parsed.bank, dateISO: parsed.dateISO });
      smsResult = { parsed, text: t, duplicate: dup, logId: entry.id };
      showScreen("sms");
      if (parsed.amount <= 0) toast("لم أتعرف على المبلغ — أدخله يدوياً");
      else if (dup) toast("انتبه: نفس الرسالة لُصقت اليوم — تحقق أنها ليست مكررة");
      else toast(`اتحللت الرسالة: ${fmt(parsed.amount)} ${curLabel()}${parsed.merchant ? " — " + parsed.merchant : ""} — راجع قبل الحفظ`);
    };
    const analyzeBtn = $("#analyzeSmsBtn");
    if (analyzeBtn) analyzeBtn.addEventListener("click", () => analyze($("#smsText") ? $("#smsText").value : ""));
    $$("[data-sms-test]").forEach((b) => b.addEventListener("click", () => {
      const tpl = SMS_TEMPLATES.find((x) => x.key === b.dataset.smsTest);
      if (!tpl) return;
      analyze(tpl.test);
    }));
    $$("[data-sms-cat]").forEach((b) => b.addEventListener("click", () => {
      if (!smsResult) return;
      smsResult.parsed.category = b.dataset.smsCat;
      showScreen("sms");
    }));
    const photoInput = $("#smsPhotoInput");
    if (photoInput) photoInput.addEventListener("change", async () => {
      const file = photoInput.files && photoInput.files[0];
      if (!file) return;
      const status = $("#smsStatus");
      if (!window.Tesseract) {
        if (status) status.textContent = "قراءة الصور غير متاحة دلوقتي (تحتاج اتصال لتحميل المكتبة) — الصق النص يدوياً";
        toast("قراءة الصور تحتاج اتصال بالإنترنت — الصق النص يدوياً");
        return;
      }
      if (status) status.textContent = "جارٍ قراءة الصورة...";
      try {
        const result = await window.Tesseract.recognize(file, "ara+eng", {
          logger: (m) => { if (m.status === "recognizing text" && status) status.textContent = `جارٍ قراءة الصورة... ${Math.round(m.progress * 100)}%`; }
        });
        const raw = (result.data && result.data.text) || "";
        if (status) status.textContent = raw ? "اتقرأت الصورة — راجع البيانات قبل الحفظ" : "مش لاقي نص في الصورة — الصق النص يدوياً";
        analyze(raw);
      } catch (e) {
        if (status) status.textContent = "قراءة الصورة فشلت — الصق النص يدوياً";
        toast("قراءة الصورة فشلت — الصق النص يدوياً");
      }
    });
    const saveBtn = $("#saveSmsBtn");
    if (saveBtn) saveBtn.addEventListener("click", () => {
      if (!smsResult) return;
      const v = Math.max(0, parseInt($("#smsAmount").value, 10) || 0);
      if (v <= 0) { toast("اكتب المبلغ الأول"); return; }
      const cat = smsResult.parsed.category;
      if (!cat) { toast("اختر التصنيف الأول"); return; }
      const dateVal = $("#smsDate").value.trim();
      const expDate = dateVal ? new Date(dateVal + "T00:00:00") : new Date();
      const wb = weekBounds(new Date());
      const inThisWeek = expDate >= wb.start && expDate <= wb.end;
      const availBefore = Store.weeklyAvailable();
      const overWeekly = inThisWeek && v > availBefore;
      const exp = Store.addExpense(v, cat, dateVal || undefined);
      Store.markSmsSaved(smsResult.logId, exp.id);
      const wNote = overWeekly ? ` — انتبه: أكبر من المتاح هذا الأسبوع (${fmt(availBefore)} ${curLabel()})` : "";
      toast(`اتسجّل: ${fmt(v)} ${curLabel()} — ${cat}${wNote}`);
      smsResult = null;
      showScreen("sms");
    });
    $$("[data-del-sms]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        if (Store.deleteSmsLog(b.dataset.delSms)) toast("اتحذف قيد السجل — المصروف نفسه باقٍ");
        showScreen("sms");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد حذف القيد؟";
      }
    }));
  }

  if (route === "lock") {
    const unlockBtn = $("#unlockBtn");
    if (unlockBtn) unlockBtn.addEventListener("click", () => {
      const pin = $("#lockPin").value.trim();
      const status = $("#lockStatus");
      if (Store.pinWaitSeconds() > 0) {
        if (status) status.textContent = `انتظر ${Store.pinWaitSeconds()} ثانية قبل المحاولة التالية`;
        return;
      }
      if (Store.verifyPin(pin)) {
        appLocked = false;
        lastActivity = Date.now();
        showScreen("home");
      } else {
        const wait = Store.pinWaitSeconds();
        if (status) status.textContent = wait > 0 ? `PIN خاطئ — انتظر ${wait} ثانية قبل المحاولة التالية` : "PIN خاطئ — حاول مرة أخرى";
        showScreen("lock");
      }
    });
  }

  if (route === "security") {
    const setBtn = $("#setPinBtn");
    if (setBtn) setBtn.addEventListener("click", () => {
      const pin = $("#secNewPin").value.trim();
      const status = $("#secPinStatus");
      if (!/^\d{4}$/.test(pin)) { if (status) status.textContent = "PIN لازم يكون 4 أرقام"; toast("PIN لازم يكون 4 أرقام"); return; }
      Store.setPin(pin);
      toast("اتعيّن PIN — التطبيق هيتقفل عند الفتح التالي");
      showScreen("security");
    });
    const changeBtn = $("#changePinBtn");
    if (changeBtn) changeBtn.addEventListener("click", () => {
      const cur = $("#secCurPin").value.trim();
      const pin = $("#secNewPin").value.trim();
      const status = $("#secPinStatus");
      if (!Store.verifyPin(cur)) {
        const wait = Store.pinWaitSeconds();
        if (status) status.textContent = wait > 0 ? `PIN الحالي غلط — انتظر ${wait} ثانية` : "PIN الحالي غلط";
        showScreen("security");
        return;
      }
      if (!/^\d{4}$/.test(pin)) { if (status) status.textContent = "PIN الجديد لازم يكون 4 أرقام"; return; }
      Store.setPin(pin);
      toast("اتغيّر PIN");
      showScreen("security");
    });
    $$("[data-remove-pin]").forEach((b) => b.addEventListener("click", () => {
      const cur = $("#secCurPin").value.trim();
      if (!Store.verifyPin(cur)) {
        const status = $("#secPinStatus");
        if (status) status.textContent = "PIN الحالي غلط — اكتبه الأول";
        showScreen("security");
        return;
      }
      if (b.dataset.armed) {
        Store.clearPin();
        toast("اتشال القفل — التطبيق مفتوح دلوقتي");
        showScreen("security");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الإزالة؟ (أي حد هيفتح التطبيق هيشوف بيانات العيلة)";
      }
    }));
    const exportBtn = $("#exportBackupBtn");
    if (exportBtn) exportBtn.addEventListener("click", () => {
      exportBackupFile();
      toast("اتصدّرت النسخة الاحتياطية");
      showScreen("security");
    });
    const importInput = $("#importBackupInput");
    if (importInput) importInput.addEventListener("change", () => {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        let ok = false;
        try { const p = JSON.parse(text); const d = p && p.data ? p.data : p; ok = !!(d && typeof d === "object" && Array.isArray(d.expenses) && Array.isArray(d.obligations)); } catch (e) { ok = false; }
        const status = $("#secBackupStatus");
        const confirm = $("#importConfirm");
        if (!ok) {
          if (status) status.textContent = "الملف مش نسخة احتياطية صحيحة";
          toast("الملف مش نسخة احتياطية صحيحة");
          return;
        }
        pendingImport = text;
        if (confirm) confirm.hidden = false;
        if (status) status.textContent = "الملف صحيح — أكّد الاستعادة تحت";
      };
      reader.readAsText(file);
    });
    const confirmBtn = $("#confirmImportBtn");
    if (confirmBtn) confirmBtn.addEventListener("click", () => {
      if (!pendingImport) return;
      if (Store.importData(pendingImport)) {
        pendingImport = null;
        toast("اتستعادت البيانات من الملف");
        showScreen("home");
      } else {
        toast("الاستعادة فشلت — الملف مش نسخة احتياطية صحيحة");
      }
    });

    // 0029: تصدير CSV شامل + دمج نسخة احتياطية بدون تكرار
    const csvBtn = $("#exportCsvBtn");
    if (csvBtn) csvBtn.addEventListener("click", () => {
      downloadFile("family-expenses-all-" + isoDay(new Date()) + ".csv", Store.exportAllCsv(), "text/csv;charset=utf-8");
      toast("اتصدّر ملف CSV بكل البيانات");
    });
    const mergeInput = $("#mergeBackupInput");
    let pendingMerge = null;
    if (mergeInput) mergeInput.addEventListener("change", () => {
      const file = mergeInput.files && mergeInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        const pv = Store.previewMerge(text);
        const box = $("#mergeConfirm");
        const pvText = $("#mergePreview");
        const status = $("#mergeStatus");
        if (!pv) { toast("الملف مش نسخة احتياطية صحيحة"); if (status) status.textContent = "الملف مش نسخة احتياطية صحيحة"; return; }
        pendingMerge = text;
        const parts = [
          pv.expenses.add || pv.expenses.dup ? `مصاريف: ${pv.expenses.add} جديد / ${pv.expenses.dup} مكرر` : "",
          pv.obligations.add || pv.obligations.dup ? `التزامات: ${pv.obligations.add} جديد / ${pv.obligations.dup} مكرر` : "",
          pv.goals.add || pv.goals.dup ? `أهداف: ${pv.goals.add} جديد / ${pv.goals.dup} مكرر` : "",
          pv.wallets.add || pv.wallets.dup ? `محافظ: ${pv.wallets.add} جديد / ${pv.wallets.dup} مكرر` : ""
        ].filter(Boolean);
        if (pvText) pvText.textContent = "هيتضاف من الملف: " + (parts.join(" • ") || "مفيش حاجة جديدة") + " — البيانات الموجودة مش هتتغيّر.";
        if (box) box.hidden = false;
        if (status) status.textContent = "الملف صحيح — راجع الأرقام وأكّد الدمج";
      };
      reader.readAsText(file);
      mergeInput.value = "";
    });
    const mergeOk = $("#confirmMergeBtn");
    if (mergeOk) mergeOk.addEventListener("click", () => {
      if (!pendingMerge) return;
      const r = Store.mergeImport(pendingMerge);
      pendingMerge = null;
      if (!r) { toast("الدمج فشل — الملف مش نسخة احتياطية صحيحة"); return; }
      toast(`اتضاف ${r.added} صف — ${r.dup} مكرر اتخطى`);
      showScreen("security");
    });
    const mergeCancel = $("#cancelMergeBtn");
    if (mergeCancel) mergeCancel.addEventListener("click", () => {
      pendingMerge = null;
      const box = $("#mergeConfirm");
      if (box) box.hidden = true;
      const status = $("#mergeStatus");
      if (status) status.textContent = "اتلغى الدمج — مفيش حاجة اتغيّرت";
    });
  }

  if (route === "onboarding") {
    const saveStep3 = () => {
      const n = $("#onbObName"), a = $("#onbObAmount"), e = $("#onbObExtra"), d = $("#onbObDue");
      if (n) onb.obName = n.value.trim();
      if (a) onb.obAmount = a.value.trim();
      if (e) onb.obExtra = e.value.trim();
      if (d) onb.obDue = d.value.trim();
    };
    const skipBtn = $("#onbSkip");
    if (skipBtn) skipBtn.addEventListener("click", () => {
      Store.updateSettings({ onboarded: true });
      toast("أهلاً بيك — اللوحة بالبيانات التجريبية");
      showScreen("home");
    });
    const next1 = $("#onbNext1");
    if (next1) next1.addEventListener("click", () => {
      const sal = Math.max(0, parseInt($("#onbSalary").value, 10) || 0);
      if (sal <= 0) { toast("اكتب راتبك الأول"); return; }
      onb.salary = sal;
      onb.reserved = Math.max(0, parseInt($("#onbReserved").value, 10) || 0);
      onb.payday = Math.min(31, Math.max(1, parseInt($("#onbPayday").value, 10) || 25));
      onb.walletCash = $("#onbWalletCash").value.trim();
      onb.walletBank = $("#onbWalletBank").value.trim();
      onb.walletEwallet = $("#onbWalletEwallet").value.trim();
      onb.step = 2;
      showScreen("onboarding");
    });
    const back2 = $("#onbBack2");
    if (back2) back2.addEventListener("click", () => { onb.step = 1; showScreen("onboarding"); });
    const next2 = $("#onbNext2");
    if (next2) next2.addEventListener("click", () => {
      onb.father = $("#onbFather").value.trim() || "أبو كريم";
      onb.mother = $("#onbMother").value.trim() || "أم كريم";
      onb.kids = $("#onbKids").value.trim() || "سارة وكريم";
      onb.kidsAllowance = Math.max(0, parseInt($("#onbKidsAllowance").value, 10) || 0);
      onb.step = 3;
      showScreen("onboarding");
    });
    const back3 = $("#onbBack3");
    if (back3) back3.addEventListener("click", () => { onb.step = 2; showScreen("onboarding"); });
    $$("[data-onb-kind]").forEach((b) => b.addEventListener("click", () => {
      saveStep3();
      onb.kind = b.dataset.onbKind;
      showScreen("onboarding");
    }));
    const finish = $("#onbFinish");
    if (finish) finish.addEventListener("click", () => {
      saveStep3();
      if (!onb.kind) { toast("اختر نوع الالتزام الأول"); return; }
      const amt = Math.max(0, parseInt(onb.obAmount, 10) || 0);
      if (!onb.obName) { toast("اكتب اسم الالتزام"); return; }
      if (amt <= 0) { toast("اكتب المبلغ الأول"); return; }
      if (!onb.obDue) { toast("اكتب ميعاد الاستحقاق"); return; }
      const ok = Store.completeOnboarding({
        salary: onb.salary, reserved: onb.reserved, payday: onb.payday, father: onb.father, mother: onb.mother,
        kids: onb.kids, kidsAllowance: onb.kidsAllowance,
        wallets: [onb.walletCash, onb.walletBank, onb.walletEwallet],
        obligation: buildOnbObligation(onb.kind, onb.obName, amt, onb.obExtra, onb.obDue)
      });
      if (!ok) { toast("اكتب راتبك الأول"); return; }
      toast("أهلاً بيك — اللوحة دلوقتي بأرقامك");
      showScreen("home");
    });
  }

  if (route === "settings" && typeof CloudSync !== "undefined") {
    const syncBtn = $("#syncConnectBtn");
    if (syncBtn) syncBtn.addEventListener("click", async () => {
      const codeEl = $("#syncCode");
      const pinEl = $("#syncPin");
      const code = codeEl ? codeEl.value.trim() : "";
      const pin = pinEl ? pinEl.value.trim() : "";
      const wasSignedIn = CloudSync.signedIn();
      if (!wasSignedIn && (!code || !pin)) {
        toast("اكتب كود العيلة والـPIN — أو نفس الكود اللي على الجهاز التاني");
        return;
      }
      // الزرار بيتقفل ويتغيّر نصه، والسطر وشريط التقدم بيتحركوا من حدث
      // المزامنة نفسه — عشان محدش يدوس تاني وهو فاكر إن مفيش حاجة بتحصل.
      syncBtn.disabled = true;
      syncBtn.setAttribute("aria-busy", "true");
      syncBtn.textContent = wasSignedIn ? "بنتزامن…" : "بنتوصل…";
      const bar = document.getElementById("syncBar");
      if (bar) bar.hidden = false;
      paintSyncState();
      let msg = "";
      try {
        if (!wasSignedIn) {
          await CloudSync.signIn(code, pin);
          const res = await CloudSync.connect(Store, Sync);
          msg = `الجهاز اتوصل — اترفع ${res.accepted} صف${res.rejected ? ` و${res.rejected} تعارض اتحل` : ""}${res.failed ? ` (${res.failed} صف فشل)` : ""}`;
        } else {
          const res = await CloudSync.syncNow(Store, Sync);
          msg = res && res.error ? "فشلت المزامنة: " + res.error : "اتزامن";
        }
      } catch (e) {
        msg = "فشل التوصيل: " + (e && e.message ? e.message : e);
      }
      showScreen("settings");
      const stEl = $("#syncState");
      if (stEl) stEl.textContent = crossSyncText();
      const bar2 = document.getElementById("syncBar");
      if (bar2) bar2.hidden = true;
      const noteEl = document.getElementById("demo-note");
      if (noteEl && CloudSync.signedIn()) {
        noteEl.textContent = "المزامنة بين الأجهزة شغالة على الجهاز ده. البيانات بتتزامن أول ما النت يرجع، وبتتحفظ على الجهاز طول الوقت.";
      }
      toast(msg);
    });
    const outBtn = $("#syncOutBtn");
    if (outBtn) outBtn.addEventListener("click", () => {
      CloudSync.signOut();
      toast("الجهاز اتفصل — البيانات المحلية زي ما هي");
      showScreen("settings");
      const stEl = $("#syncState");
      if (stEl) stEl.textContent = crossSyncText();
    });
  }

  if (route === "settings" && typeof Cloud !== "undefined") {
    const paint = () => { const el = $("#cloudStatus"); if (el) el.textContent = Cloud.statusText(); };
    const connectBtn = $("#cloudConnectBtn");
    if (connectBtn) connectBtn.addEventListener("click", async () => {
      const baseUrl = ($("#cloudBase").value || "").trim();
      const memberId = $("#cloudMember") ? $("#cloudMember").value : "father";
      const pin = $("#cloudPin") ? $("#cloudPin").value : "";
      connectBtn.disabled = true;
      connectBtn.textContent = "بنتصل…";
      const res = await Cloud.signIn({ memberId, pin, baseUrl });
      if (res.ok) toast("اتصلنا بالسيرفر — البيانات اتزامنت");
      else toast("الدخول فشل: " + res.error);
      showScreen("settings");
    });
    const pullBtn = $("#cloudPullBtn");
    if (pullBtn) pullBtn.addEventListener("click", async () => {
      pullBtn.disabled = true;
      const res = await Cloud.pullNow();
      pullBtn.disabled = false;
      if (res.skipped) toast("مش متصل بسيرفر — الشغل محلي");
      else if (res.error) toast("المزامنة فشلت: " + res.error);
      else toast(res.applied ? `اتسحب ${res.applied} تغيير من السيرفر` : "مفيش جديد على السيرفر");
      showScreen("settings");
    });
    const outBtn = $("#cloudOutBtn");
    if (outBtn) outBtn.addEventListener("click", async () => {
      await Cloud.signOut();
      toast("خرجنا من السيرفر — الشغل بيكمل محلي في الجهاز");
      showScreen("settings");
    });
    paint();
  }

  if (route === "settings") {
    [["light", "#themeLight", "رجعنا للوضع الفاتح"], ["dark", "#themeDark", "الوضع الغامق اتفعّل"], ["auto", "#themeAuto", "الشكل بقى بيتبع الجهاز"]].forEach(([mode, sel, msg]) => {
      const btn = $(sel);
      if (btn) btn.addEventListener("click", () => { Store.setTheme(mode); applyTheme(); toast(msg); showScreen("settings"); });
    });
    [["cozy", "#densityCozy", "كثافة مريحة"], ["compact", "#densityCompact", "كثافة مضغوطة"]].forEach(([mode, sel, msg]) => {
      const btn = $(sel);
      if (btn) btn.addEventListener("click", () => { Store.setDensity(mode); applyDensity(); toast(msg); showScreen("settings"); });
    });
    const saveRates = $("#saveRatesBtn");
    if (saveRates) saveRates.addEventListener("click", () => {
      ["USD", "SAR", "AED"].forEach((c) => {
        const el = $("#rate" + c);
        if (el) Store.setRate(c, el.value);
      });
      toast("اتحفظت أسعار الصرف");
      showScreen("settings");
    });
    const saveProfile = $("#saveProfileBtn");
    if (saveProfile) saveProfile.addEventListener("click", () => {
      const sal = Math.max(0, parseInt($("#setSalary").value, 10) || 0);
      const res = Math.max(0, parseInt($("#setReserved").value, 10) || 0);
      const pd = Math.min(31, Math.max(1, parseInt($("#setPayday").value, 10) || 25));
      Store.setSalary(sal);
      Store.setReserved(res);
      Store.updateSettings({ payday: pd });
      const st = $("#setProfileStatus");
      if (st) st.textContent = `اتحفظت — الراتب ${fmt(sal)} ${curLabel()}، والمحجوز ${fmt(res)} ${curLabel()}، ويوم القبض ${pd} (يُعرض فقط — إجماليات الشهر لم تتغير).`;
      toast("اتحفظت بياناتك");
      showScreen("settings");
    });
    const currencySel = $("#setCurrency");
    if (currencySel) currencySel.addEventListener("change", () => {
      Store.updateSettings({ currency: currencySel.value });
      toast(`العملة بقت ${currencySel.value} — الأرقام نفسها، والتسمية اتغيرت`);
      showScreen("settings");
    });
    const saveAlerts = $("#saveAlertsBtn");
    if (saveAlerts) saveAlerts.addEventListener("click", () => {
      const warn = Math.min(100, Math.max(1, parseInt($("#setWarnPct").value, 10) || 80));
      const days = $("#setReminderDays").value.split(",").map((x) => parseInt(x.trim(), 10)).filter((n) => n >= 1 && n <= 30);
      Store.updateSettings({ budgetWarnPct: warn, reminderDays: days.length ? days : [7, 3, 1] });
      const st = $("#setAlertsStatus");
      if (st) st.textContent = `اتحفظت — التحذير عند ${warn}%، والتذكيرات قبل ${Store.settings().reminderDays.join(" / ")} يوم.`;
      toast("اتحفظت حدود التنبيه");
      showScreen("settings");
    });
    const saveWa = $("#saveWaBtn");
    if (saveWa) saveWa.addEventListener("click", () => {
      Store.updateSettings({ whatsappNumber: $("#setWaNumber").value, whatsappGroup: $("#setWaGroup").value });
      const st = $("#setWaStatus");
      if (st) st.textContent = Store.settings().whatsappNumber ? `اتحفظ — التذكيرات تفتح واتساب لرقم ${Store.settings().whatsappNumber}.` : "اتحفظ — أضف رقم الواتساب عشان زر الإرسال يشتغل.";
      toast("اتحفظت إعدادات واتساب");
      showScreen("settings");
    });
    const exportBtn = $("#setExportBtn");
    if (exportBtn) exportBtn.addEventListener("click", () => {
      exportBackupFile();
      toast("اتصدّرت النسخة الاحتياطية");
      showScreen("settings");
    });
    const importInput = $("#setImportInput");
    if (importInput) importInput.addEventListener("change", () => {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      readBackupFile(file, (text) => {
        pendingImport = text;
        const confirm = $("#setImportConfirm");
        if (confirm) confirm.hidden = false;
        const st = $("#setBackupStatus");
        if (st) st.textContent = "الملف صحيح — أكّد الاستعادة تحت";
      }, () => {
        const st = $("#setBackupStatus");
        if (st) st.textContent = "الملف مش نسخة احتياطية صحيحة";
        toast("الملف مش نسخة احتياطية صحيحة");
      });
    });
    const confirmBtn2 = $("#setConfirmImportBtn");
    if (confirmBtn2) confirmBtn2.addEventListener("click", () => {
      if (!pendingImport) return;
      if (Store.importData(pendingImport)) {
        pendingImport = null;
        toast("اتستعادت البيانات من الملف");
        showScreen("home");
      } else {
        toast("الاستعادة فشلت — الملف مش نسخة احتياطية صحيحة");
      }
    });
    $$("[data-reset-demo]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        Store.resetToDemo();
        toast("رجعت البيانات التجريبية (25,000 / 14,350 / 10,650)");
        showScreen("home");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد إعادة الضبط؟ (بياناتك الحالية هتتمسح)";
      }
    }));
  }

  if (route === "obligation") {
    $$("[data-ob-delivery]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.byId(currentObligationId);
      if (Store.setObligationDelivery(currentObligationId, b.dataset.obDelivery)) toast(`${o ? o.name : "الالتزام"}: توصيل التذكير ${b.dataset.obDelivery === "both" ? "داخل التطبيق + واتساب" : "داخل التطبيق فقط"}`);
      showScreen("obligation");
    }));
    $$("[data-ob-toggle-paid]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.togglePaid(b.dataset.obTogglePaid);
      if (o) toast(o.status === "paid" ? `${o.name}: اتعلم مدفوع` : `${o.name}: رجع متبقي`);
      showScreen("obligation");
    }));
    $$("[data-ob-skip]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.byId(b.dataset.obSkip);
      if (Store.skipObligation(b.dataset.obSkip)) toast(`${o ? o.name : "الالتزام"}: متخطَّى هذا الشهر — يستأنف الشهر التالي`);
      showScreen("obligation");
    }));
    $$("[data-ob-autorenew]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.byId(b.dataset.obAutorenew);
      if (!o) return;
      Store.setAutoRenew(o.id, o.autoRenew === false);
      toast(o.autoRenew ? `${o.name}: التجديد التلقائي مفعّل` : `${o.name}: التجديد التلقائي متوقف`);
      showScreen("obligation");
    }));
    $$("[data-ob-edit]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.byId(b.dataset.obEdit);
      if (!o) return;
      manageForm = { open: true, editingId: o.id, kind: o.kind };
      confirmDeleteId = null;
      showScreen("manage");
    }));
    $$("[data-ob-del]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        const o = Store.byId(b.dataset.obDel);
        Store.deleteObligation(b.dataset.obDel);
        if (o) toast(`اتحذف: ${o.name}`);
        showScreen("manage");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الحذف؟";
      }
    }));
    // دور قبض الجمعية (P2-17) — للأب فقط في الواجهة.
    const payoutBtn = $("#gamPayoutBtn");
    if (payoutBtn) payoutBtn.addEventListener("click", () => {
      const id = currentObligationId;
      const member = $("#gamMember").value;
      const expected = Math.max(0, parseInt($("#gamExpected").value, 10) || 0);
      const received = Math.max(0, parseInt($("#gamReceived").value, 10) || 0);
      const date = $("#gamDate").value || isoDay(new Date());
      if (!member) { toast("اختار مين قبض الأول"); return; }
      if (expected <= 0) { toast("اكتب المبلغ المتوقع الأول"); return; }
      const p = Store.recordGamayaPayout(id, { member, expected, received, date });
      if (!p) { toast("تسجيل القبض فشل — تأكد من العضو والمبلغ"); return; }
      toast(p.shortfall > 0 ? `${member}: قبض ${fmt(received)} ${curLabel()} — ناقص ${fmt(p.shortfall)}` : `${member}: قبض ${fmt(received)} ${curLabel()} كاملاً`);
      showScreen("obligation");
    });
    const swapBtn = $("#gamSwapBtn");
    if (swapBtn) swapBtn.addEventListener("click", () => {
      const id = currentObligationId;
      const a = $("#gamSwapA").value;
      const b = $("#gamSwapB").value;
      if (!a || !b || a === b) { toast("اختار عضوين مختلفين للتبديل"); return; }
      if (swapBtn.dataset.armed) {
        if (Store.swapGamayaTurns(id, a, b)) toast(`اتبدّل الدوران: ${a} ↔ ${b}`);
        showScreen("obligation");
      } else {
        swapBtn.dataset.armed = "1";
        swapBtn.textContent = "تأكيد التبديل؟";
      }
    });
    $$("[data-gam-shortfall]").forEach((b) => b.addEventListener("click", () => {
      const id = currentObligationId;
      const r = Store.gamayaShortfallReceivable(id, parseInt(b.dataset.gamShortfall, 10));
      if (r) toast(`الفرق اتسجَّل كمستحق على ${r.debtor}: ${fmt(r.amount)} ${curLabel()}`);
      else toast("الفرق متسجَّل قبل كده كمستحق");
      showScreen("obligation");
    }));
  }

  if (route === "seasonal") {
    // تاريخ ISO للاستحقاق الجاي (الشهر يوم) — الشكل الموحّد yyyy-mm-dd.
    const nextDue = (month, day) => {
      const t = new Date();
      let y = t.getFullYear();
      if (new Date(y, month - 1, day) < new Date(y, t.getMonth(), t.getDate())) y += 1;
      return isoDay(new Date(y, month - 1, day));
    };
    const SEASONAL_TEMPLATE_DEFAULTS = {
      school: { name: "دخول مدارس", due: nextDue(9, 1) },
      ramadan: { name: "رمضان", due: "" },
      "eid-fitr": { name: "عيد الفطر", due: "" },
      "eid-adha": { name: "عيد الأضحى", due: "" },
      license: { name: "رخصة السيارة", due: "" },
      custom: { name: "", due: "" }
    };
    const tplSel = $("#seaTemplate");
    if (tplSel) tplSel.addEventListener("change", () => {
      const d = SEASONAL_TEMPLATE_DEFAULTS[tplSel.value] || { name: "", due: "" };
      const nameEl = $("#seaName");
      const dueEl = $("#seaDue");
      if (nameEl && !nameEl.value) nameEl.value = d.name;
      if (dueEl && !dueEl.value) dueEl.value = arDateDisplay(d.due);
    });
    const addBtn = $("#addSeaBtn");
    if (addBtn) addBtn.addEventListener("click", () => {
      let p;
      try {
        p = Store.addSeasonalPlan({
          name: $("#seaName").value,
          target: Math.max(0, parseInt($("#seaTarget").value, 10) || 0),
          due: (() => {
            const parsed = parseArabicDate($("#seaDue").value);
            if (parsed === null) throw new Error("التاريخ مش مفهوم — اكتبه يوم/شهر/سنة");
            return parsed;
          })(),
          template: $("#seaTemplate").value,
          monthlyOverride: Math.max(0, parseInt($("#seaOverride").value, 10) || 0) || null
        });
      } catch (e) {
        toast(e && e.message ? e.message : "مقدرتش أضيف الخطة");
        return;
      }
      toast(`اتضافت خطة موسمية: ${p.name} — حجز شهري ${fmt(Store.seasonalMonthly(p, new Date()))} ${curLabel()}`);
      showScreen("seasonal");
    });
    $$("[data-sea-save]").forEach((b) => b.addEventListener("click", () => {
      const input = $("#sea-save-" + b.dataset.seaSave);
      const amount = Math.max(0, parseInt(input ? input.value : "", 10) || 0);
      if (amount <= 0) { toast("اكتب المبلغ اللي ادخرته الأول"); return; }
      const p = Store.recordSeasonalSaving(b.dataset.seaSave, amount);
      if (!p) { toast("تسجيل الادخار فشل"); return; }
      toast(`${p.name}: اتسجل ادخار ${fmt(amount)} ${curLabel()} — المدخر ${fmt(p.saved)} من ${fmt(p.target)}`);
      showScreen("seasonal");
    }));
    $$("[data-sea-done]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        const input = $("#sea-amt-" + b.dataset.seaDone);
        const amount = Math.max(0, parseInt(input ? input.value : "", 10) || 0);
        if (amount <= 0) { toast("اكتب المبلغ الفعلي الأول"); return; }
        const e = Store.completeSeasonalPlan(b.dataset.seaDone, amount);
        if (!e) { toast("إتمام الخطة فشل"); return; }
        toast(`اتسجل المصروف ${fmt(amount)} ${curLabel()} — الخطة مكتملة والحجز اتحرر`);
        showScreen("seasonal");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الإتمام؟ (يسجَّل المصروف ويتوقف الحجز)";
      }
    }));
    $$("[data-sea-edit]").forEach((b) => b.addEventListener("click", () => {
      editSeaId = b.dataset.seaEdit;
      showScreen("seasonal");
    }));
    $$("[data-sea-edit-cancel]").forEach((b) => b.addEventListener("click", () => {
      editSeaId = null;
      showScreen("seasonal");
    }));
    $$("[data-sea-edit-save]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.seaEditSave;
      const nameEl = $("#sea-edit-name-" + id);
      const targetEl = $("#sea-edit-target-" + id);
      const dueEl = $("#sea-edit-due-" + id);
      const monthlyEl = $("#sea-edit-monthly-" + id);
      try {
        Store.updateSeasonalPlan(id, {
          name: nameEl ? nameEl.value : "",
          target: targetEl ? parseInt(targetEl.value, 10) || 0 : 0,
          due: (() => {
            const parsed = parseArabicDate(dueEl ? dueEl.value : "");
            if (parsed === null) throw new Error("التاريخ مش مفهوم — اكتبه يوم/شهر/سنة");
            return parsed;
          })(),
          monthlyOverride: monthlyEl ? parseInt(monthlyEl.value, 10) || 0 : 0
        });
        editSeaId = null;
        toast("اتحفظ تعديل الخطة");
      } catch (e) {
        toast(e && e.message ? e.message : "مقدرتش أحفظ التعديل");
      }
      showScreen("seasonal");
    }));
    $$("[data-sea-del]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        const p = Store.seasonalById(b.dataset.seaDel);
        Store.deleteSeasonalPlan(b.dataset.seaDel);
        if (p) toast(`اتحذفت خطة: ${p.name}`);
        showScreen("seasonal");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الحذف؟";
      }
    }));
  }

  if (route === "requests") {
    const amtInput = $("#reqAmount");
    const warnEl = $("#reqWarn");
    const syncWarn = () => {
      if (!amtInput || !warnEl) return;
      const v = Math.max(0, parseInt(amtInput.value, 10) || 0);
      const left = Store.envelopeRemaining("kids", new Date());
      if (left !== null && v > left) {
        warnEl.hidden = false;
        warnEl.textContent = `أكبر من المتبقي في الظرف (${fmt(left)} ${curLabel()}) — تحذير بس، مش منع.`;
      } else {
        warnEl.hidden = true;
        warnEl.textContent = "";
      }
    };
    if (amtInput) amtInput.addEventListener("input", syncWarn);
    const addBtn = $("#addReqBtn");
    if (addBtn) addBtn.addEventListener("click", () => {
      const r = Store.addRequest({
        memberId: Store.currentMemberObj().id,
        amount: Math.max(0, parseInt($("#reqAmount").value, 10) || 0),
        reason: $("#reqReason").value
      });
      if (!r) { toast("اكتب المبلغ والسبب الأول"); return; }
      toast(`اترسل الطلب: ${fmt(r.amount)} ${curLabel()} — ${r.reason}`);
      showScreen("requests");
    });
    $$("[data-req-approve]").forEach((b) => b.addEventListener("click", () => {
      const r = Store.approveRequest(b.dataset.reqApprove);
      if (!r) { toast("الموافقة فشلت"); return; }
      const left = Store.envelopeRemaining("kids", new Date());
      toast(`اتوفق على ${fmt(r.amount)} ${curLabel()} — المتبقي في الظرف: ${fmt(left === null ? 0 : left)} ${curLabel()}${left !== null && left < 0 ? ` (تجاوز بـ ${fmt(-left)})` : ""}`);
      showScreen("requests");
    }));
    $$("[data-req-reject]").forEach((b) => b.addEventListener("click", () => {
      const input = $("#req-reason-" + b.dataset.reqReject);
      const reason = input ? input.value : "";
      if (!reason || !reason.trim()) { toast("اكتب سبب الرفض الأول (إلزامي)"); return; }
      const r = Store.rejectRequest(b.dataset.reqReject, reason);
      if (!r) { toast("الرفض فشل"); return; }
      toast(`اترفض الطلب — السبب: ${r.rejectReason}`);
      showScreen("requests");
    }));
    $$("[data-req-cancel]").forEach((b) => b.addEventListener("click", () => {
      if (Store.cancelRequest(b.dataset.reqCancel)) toast("اتلغى الطلب");
      showScreen("requests");
    }));
  }

  if (route === "freed") {
    $$("[data-freed-goal]").forEach((b) => b.addEventListener("click", () => {
      const sel = $("#freed-goal-" + b.dataset.freedGoal);
      const f = Store.allocateFreed(b.dataset.freedGoal, { type: "goal", goalId: sel ? sel.value : "" });
      if (!f) { toast("التخصيص لهدف فشل"); return; }
      toast(`اتخصّص ${fmt(f.amount)} شهرياً لهدف ${f.goalName} — يُخصم من المتبقي مثل الحجز`);
      showScreen("freed");
    }));
    $$("[data-freed-weekly]").forEach((b) => b.addEventListener("click", () => {
      const f = Store.allocateFreed(b.dataset.freedWeekly, { type: "weekly" });
      if (!f) { toast("التخصيص للمتاح فشل"); return; }
      toast(`اتخصّص ${fmt(f.amount)} شهرياً للمتاح الأسبوعي (حصة أسبوعية ${fmt(Math.floor(f.amount / 4))} ${curLabel()})`);
      showScreen("freed");
    }));
    $$("[data-freed-unalloc]").forEach((b) => b.addEventListener("click", () => {
      if (Store.unallocateFreed(b.dataset.freedUnalloc)) toast("اتلغى التخصيص — المبلغ رجع «بلا تخصيص»");
      showScreen("freed");
    }));
  }

  if (route === "wallets") {
    const addBtn = $("#addWalletBtn");
    if (addBtn) addBtn.addEventListener("click", () => {
      const w = Store.addWallet({ name: $("#walName").value, balance: parseInt($("#walBalance").value, 10) || 0 });
      if (!w) { toast("اكتب اسم المحفظة الأول"); return; }
      toast(`اتضافت محفظة ${w.name} برصيد ${fmt(w.balance)} ${curLabel()}`);
      showScreen("wallets");
    });
    const trBtn = $("#addTransferBtn");
    if (trBtn) trBtn.addEventListener("click", () => {
      const tr = Store.recordTransfer($("#trFrom").value, $("#trTo").value, parseInt($("#trAmount").value, 10) || 0, $("#trDate").value || undefined);
      if (!tr) { toast("التحويل يحتاج محفظتين مختلفتين ومبلغاً أكبر من صفر"); return; }
      toast(`اتسجّل التحويل: ${fmt(tr.amount)} ${curLabel()} من ${tr.fromName} إلى ${tr.toName}`);
      showScreen("wallets");
    });
    $$("[data-wallet-rename]").forEach((b) => b.addEventListener("click", () => {
      const inp = $("#wallet-rename-" + b.dataset.walletRename);
      if (Store.renameWallet(b.dataset.walletRename, inp ? inp.value : "")) toast("اتغير اسم المحفظة");
      else toast("اكتب اسماً غير فاضي");
      showScreen("wallets");
    }));
    $$("[data-wallet-del]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        const w = Store.walletById(b.dataset.walletDel);
        if (Store.deleteWallet(b.dataset.walletDel)) toast("اتحذفت المحفظة");
        else if (w && w.balance !== 0) toast(`مش هتتحذف: فيها رصيد ${fmt(w.balance)} ${curLabel()} — انقل الرصيد لمحفظة تانية الأول`);
        else if (w) toast(`مش هتتحذف: عليها ${Store.walletExpenses(w.id).length} مصروف مسجَّل — الحذف بيتاح للمحافظ الفاضية بس`);
        else toast("لا يمكن حذف المحفظة");
        showScreen("wallets");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الحذف؟";
      }
    }));
  }

  if (route === "search") {
    const sInput = $("#globalSearchInput");
    if (sInput) {
      sInput.addEventListener("input", () => {
        searchQuery = sInput.value;
        const box = $("#searchResults");
        if (box) box.innerHTML = renderSearchResults();
        if (sInput.focus) sInput.focus();
      });
    }
  }
  if (route === "search") {
    const sInput = $("#globalSearchInput");
    if (sInput) {
      sInput.addEventListener("input", () => {
        searchQuery = sInput.value;
        const box = $("#searchResults");
        if (box) box.innerHTML = renderSearchResults();
        if (sInput.focus) sInput.focus();
      });
    }
  }
  if (route === "expenses") {
    const monthSel = $("#expMonthSel");
    if (monthSel) monthSel.addEventListener("change", () => { expMonth = monthSel.value; expEditRow = null; showScreen("expenses"); });
    const search = $("#expSearch");
    if (search) search.addEventListener("input", () => {
      expQuery = search.value;
      showScreen("expenses");
      const again = $("#expSearch");
      if (again && again.focus) {
        again.focus();
        try { again.setSelectionRange(again.value.length, again.value.length); } catch (e) { /* مش مدعوم */ }
      }
    });
    const catSel = $("#expCatSel");
    if (catSel) catSel.addEventListener("change", () => { expCatFilter = catSel.value; showScreen("expenses"); });
    const walSel = $("#expWalSel");
    if (walSel) walSel.addEventListener("change", () => { expWalletFilter = walSel.value; showScreen("expenses"); });
    const memSel = $("#expMemSel");
    if (memSel) memSel.addEventListener("change", () => { expOwnerFilter = memSel.value; showScreen("expenses"); });
    const csvBtn = $("#expCsvBtn");
    if (csvBtn) csvBtn.addEventListener("click", () => {
      const rows = Store.filterExpenses({ month: expMonth, q: expQuery, category: expCatFilter, walletId: expWalletFilter, owner: expOwnerFilter });
      if (!rows.length) { toast("مفيش صفوف تتصدّر بالفلتر الحالي"); return; }
      downloadFile("expenses-" + (expMonth || "all") + ".csv", expensesCSV(rows), "text/csv;charset=utf-8");
      toast(`نزل ملف CSV فيه ${rows.length} مصروف`);
    });
    $$("[data-exp2-edit]").forEach((b) => b.addEventListener("click", () => { expEditRow = b.dataset.exp2Edit; showScreen("expenses"); }));
    $$("[data-exp2-cancel]").forEach((b) => b.addEventListener("click", () => { expEditRow = null; showScreen("expenses"); }));
    $$("[data-exp2-save]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.exp2Save;
      const amtEl = $("#exp2-amount-" + id);
      const dateEl = $("#exp2-date-" + id);
      const catEl = $("#exp2-cat-" + id);
      const amt = parseInt(amtEl ? amtEl.value : "", 10);
      if (!amt || amt <= 0) { toast("اكتب مبلغاً أكبر من صفر"); return; }
      Store.updateExpense(id, { amount: amt, date: (dateEl && dateEl.value) || undefined, category: (catEl && catEl.value) || undefined });
      expEditRow = null;
      toast("اتحفظ التعديل");
      showScreen("expenses");
    }));
    $$("[data-exp2-del]").forEach((b) => b.addEventListener("click", () => {
      if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "تأكيد الحذف؟"; return; }
      const removed = Store.removeExpense(b.dataset.exp2Del);
      expEditRow = null;
      expUndo = removed ? { amount: removed.amount, category: removed.category, date: removed.date, walletId: removed.walletId, owner: removed.owner } : null;
      toast(removed ? "اتحذف المصروف — تقدر ترجّعه بالتراجع" : "المصروف مش موجود");
      showScreen("expenses");
    }));
    const undoBtn = $("#expUndoBtn");
    if (undoBtn) undoBtn.addEventListener("click", () => {
      if (!expUndo) return;
      Store.addExpense(expUndo.amount, expUndo.category, expUndo.date, { walletId: expUndo.walletId, owner: expUndo.owner });
      expUndo = null;
      toast("رجع المصروف زي ما كان");
      showScreen("expenses");
    });
  }

  if (route === "debtplan") {
    $$("[data-dp-method]").forEach((b) => b.addEventListener("click", () => {
      Store.setDebtPlanMethod(b.dataset.dpMethod);
      toast(b.dataset.dpMethod === "snowball" ? "الترتيب: الأصغر أولاً (كرة الثلج)" : "الترتيب: الأعلى تكلفة أولاً (الانهيار)");
      showScreen("debtplan");
    }));
    $$("[data-dp-save-monthly]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.dpSaveMonthly;
      Store.setDebtMonthlyPayment(id, $(`#dp-monthly-${id}`).value);
      toast("اتحفظت الدفعة الشهرية");
      showScreen("debtplan");
    }));
    $$("[data-dp-save-rate]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.dpSaveRate;
      Store.setDebtInterestRate(id, $(`#dp-rate-${id}`).value);
      toast("اتحفظ معدل الفائدة اليدوي");
      showScreen("debtplan");
    }));
    $$("[data-dp-alloc-monthly]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.dpAllocMonthly;
      const f = Store.allocateFreedToDebt($(`#dp-freed-${id}`).value, id);
      if (!f) { toast("اختر بنداً محرراً بلا تخصيص أولاً"); return; }
      toast(`اتخصّص ${fmt(f.amount)} ${curLabel()} شهرياً لـ${Store.byId(id).name} — موعد التحرر اتقدّم`);
      showScreen("debtplan");
    }));
    $$("[data-dp-alloc-once]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.dpAllocOnce;
      const f = Store.applyFreedOnceToDebt($(`#dp-freed-${id}`).value, id);
      if (!f) { toast("اختر بنداً محرراً بلا تخصيص أولاً"); return; }
      toast(`دفعة إضافية لمرة واحدة ${fmt(f.amount)} ${curLabel()} لـ${Store.byId(id).name} — المتبقي نقص`);
      showScreen("debtplan");
    }));
    $$("[data-dp-unalloc]").forEach((b) => b.addEventListener("click", () => {
      Store.unallocateFreedForDebt(b.dataset.dpUnalloc);
      toast("اتلغى التخصيص — موعد التحرر رجع للأصلي");
      showScreen("debtplan");
    }));
    $$("[data-dp-toggle]").forEach((b) => b.addEventListener("click", () => {
      const inPlan = Store.toggleDebtPlan(b.dataset.dpToggle);
      toast(inPlan ? "اتدخل في الخطة" : "اتخرج من الخطة");
      showScreen("debtplan");
    }));
  }

  if (route === "zakat") {
    const saveSaved = $("#zakSaveSaved");
    if (saveSaved) saveSaved.addEventListener("click", () => {
      Store.setZakatSavedMoney($("#zakSaved").value);
      toast("اتحفظ المبلغ المدخر");
      showScreen("zakat");
    });
    const useWal = $("#zakUseWallets");
    if (useWal) useWal.addEventListener("click", () => {
      Store.setZakatSavedMoney(Store.walletsTotal());
      toast(`اتحفظ المبلغ المدخر من مجموع المحافظ (${fmt(Store.walletsTotal())} ${curLabel()})`);
      showScreen("zakat");
    });
    const saveNisab = $("#zakSaveNisab");
    if (saveNisab) saveNisab.addEventListener("click", () => {
      Store.setZakatNisab($("#zakNisab").value);
      toast("اتحفظ النصاب");
      showScreen("zakat");
    });
    const resetNisab = $("#zakResetNisab");
    if (resetNisab) resetNisab.addEventListener("click", () => {
      Store.setZakatNisab(null);
      toast("رجع النصاب للافتراضي (85 جرام عيار 21)");
      showScreen("zakat");
    });
    const saveHaul = $("#zakSaveHaul");
    if (saveHaul) saveHaul.addEventListener("click", () => {
      Store.setZakatHaulDate($("#zakHaul").value);
      toast("اتحفظ تاريخ الحول");
      showScreen("zakat");
    });
    const addPay = $("#zakAddPay");
    if (addPay) addPay.addEventListener("click", () => {
      const p = Store.recordZakatPayment($("#zakPayAmount").value, $("#zakPayDate").value || undefined);
      if (!p) { toast("اكتب مبلغاً أكبر من صفر"); return; }
      toast(`اتسجّلت دفعة زكاة ${fmt(p.amount)} ${curLabel()} — سنة ${p.year} مدفوعة ✓`);
      showScreen("zakat");
    });
    $$("[data-zak-del-pay]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        if (Store.deleteZakatPayment(b.dataset.zakDelPay)) toast("اتحذفت الدفعة — السنة رجعت غير مدفوعة");
        showScreen("zakat");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الحذف؟";
      }
    }));
    $$("[data-zak-gold]").forEach((b) => b.addEventListener("click", () => {
      const included = Store.toggleZakatGold(b.dataset.zakGold);
      toast(included ? "القطعة تُحسب في الزكاة" : "القطعة لا تُحسب في الزكاة");
      showScreen("zakat");
    }));
  }

  if (route === "subscriptions") {
    $$("[data-sub-cancel]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        const o = Store.cancelSubscription(b.dataset.subCancel);
        if (o) toast(`اتسجّل إلغاء ${o.name} — توقف التجديد`);
        showScreen("subscriptions");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الإلغاء؟";
      }
    }));
    $$("[data-sub-react]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.reactivateSubscription(b.dataset.subReact);
      if (o) toast(`اتفعّل ${o.name} تاني`);
      showScreen("subscriptions");
    }));
    const addBtn = $("#addSubBtn");
    if (addBtn) addBtn.addEventListener("click", () => {
      const amt = parseInt($("#subAmount").value, 10) || 0;
      const name = $("#subName").value.trim();
      if (!name || amt <= 0) { toast("اكتب اسم الاشتراك ومبلغاً أكبر من صفر"); return; }
      const t = new Date();
      const o = Store.addObligation({
        kind: "subscription", name, amount: amt, billing: $("#subBilling").value,
        due: $("#subDue").value.trim() || "1 ديسمبر", status: "due", icon: "bell",
        autoRenew: true, cycleMonth: t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0"), renewals: [], rolledOver: 0
      });
      toast(`اتضاف اشتراك ${o.name} (${fmt(Store.subscriptionMonthlyAmount(o))} ${curLabel()}/شهر)`);
      showScreen("subscriptions");
    });
  }

  if (route === "calendar") {
    $$("[data-cal-day]").forEach((b) => b.addEventListener("click", () => {
      calDay = parseInt(b.dataset.calDay, 10);
      showScreen("calendar");
    }));
    const prev = $("[data-cal-prev]");
    if (prev) prev.addEventListener("click", () => {
      calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; }
      calDay = null; showScreen("calendar");
    });
    const next = $("[data-cal-next]");
    if (next) next.addEventListener("click", () => {
      calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; }
      calDay = null; showScreen("calendar");
    });
    $$("[data-cal-pay]").forEach((b) => b.addEventListener("click", () => {
      const o = Store.togglePaid(b.dataset.calPay);
      if (o) toast(`اتسجّل الدفع: ${o.name}`);
      showScreen("calendar");
    }));
    $$("[data-cal-rec]").forEach((b) => b.addEventListener("click", () => {
      const r = Store.receivableById(b.dataset.calRec);
      if (!r) return;
      Store.recordReceipt(r.id, Math.max(0, r.amount - (r.received || 0)));
      toast(`اتسجّل الاستلام: ${r.debtor}`);
      showScreen("calendar");
    }));
  }

  if (route === "receivables") {
    const addBtn = $("#addRecBtn");
    if (addBtn) addBtn.addEventListener("click", () => {
      const r = Store.addReceivable({
        debtor: $("#recDebtor").value,
        amount: Math.max(0, parseInt($("#recAmount").value, 10) || 0),
        due: $("#recDue").value
      });
      if (!r) { toast("اكتب المدين والمبلغ وميعاد الاستحقاق"); return; }
      toast(`اتسجل مستحق: ${r.debtor} — ${fmt(r.amount)} ${curLabel()} (يخصم من المتاح الأسبوعي)`);
      showScreen("receivables");
    });
    $$("[data-rec-receipt]").forEach((b) => b.addEventListener("click", () => {
      const input = $("#rec-amt-" + b.dataset.recReceipt);
      const amount = Math.max(0, parseInt(input ? input.value : "", 10) || 0);
      if (amount <= 0) { toast("اكتب المبلغ المستلم الأول"); return; }
      const r = Store.recordReceipt(b.dataset.recReceipt, amount);
      if (!r) { toast("الاستلام فشل — المبلغ أكبر من المتبقي أو المستحق مغلق"); return; }
      const remaining = Math.max(0, (r.amount || 0) - (r.received || 0));
      toast(r.status === "received" ? `${r.debtor}: اتقفل — استلمت كامل المبلغ (${fmt(r.amount)} ${curLabel()})` : `${r.debtor}: استلمت ${fmt(amount)} ${curLabel()} — متبقٍ ${fmt(remaining)}`);
      showScreen("receivables");
    }));
    $$("[data-rec-writeoff]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        const r = Store.receivableById(b.dataset.recWriteoff);
        if (Store.writeOffReceivable(b.dataset.recWriteoff)) toast(`${r ? r.debtor : "المستحق"}: اتشطب — المبلغ مفقود ولم يضف للمتاح`);
        showScreen("receivables");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الشطب؟ (المبلغ مش هيرجع للمتاح)";
      }
    }));
    $$("[data-rec-edit]").forEach((b) => b.addEventListener("click", () => {
      editRecId = b.dataset.recEdit;
      showScreen("receivables");
    }));
    $$("[data-rec-edit-cancel]").forEach((b) => b.addEventListener("click", () => {
      editRecId = null;
      showScreen("receivables");
    }));
    $$("[data-rec-save]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.recSave;
      const amountEl = $("#rec-edit-amount-" + id);
      const dueEl = $("#rec-edit-due-" + id);
      const debtorEl = $("#rec-edit-debtor-" + id);
      try {
        Store.updateReceivable(id, {
          debtor: debtorEl ? debtorEl.value : "",
          amount: amountEl ? parseInt(amountEl.value, 10) || 0 : 0,
          due: dueEl ? dueEl.value : ""
        });
        editRecId = null;
        toast("اتحفظ تعديل المستحق");
      } catch (e) {
        toast(e && e.message ? e.message : "مقدرتش أحفظ التعديل");
      }
      showScreen("receivables");
    }));
    $$("[data-rec-del]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.armed) {
        const r = Store.receivableById(b.dataset.recDel);
        Store.deleteReceivable(b.dataset.recDel);
        if (r) toast(`اتحذف مستحق: ${r.debtor}`);
        showScreen("receivables");
      } else {
        b.dataset.armed = "1";
        b.textContent = "تأكيد الحذف؟";
      }
    }));
  }

  if (route === "add") {
    // تعديل/حذف مصروف من قائمة الأسبوع — المصروف كان بيتسجل ومفيش طريقة
    // تصلّحه لو اتسجل بالغلط.
    // «رجّع» من قسم المصاريف المحذوفة — متاح في أي وقت، مش بس لحظة الحذف.
    $$("[data-exp-restore]").forEach((b) => b.addEventListener("click", () => {
      const back = Store.restoreExpense(b.dataset.expRestore);
      showScreen("add");
      toast(back
        ? `رجعت المصروف: ${fmt(back.amount)} ${curLabel()}، اخصم من المحفظة`
        : "مقدرتش أرجّع المصروف");
    }));
    $$("[data-exp-edit]").forEach((b) => b.addEventListener("click", () => {
      editExpId = b.dataset.expEdit;
      deleteExpId = null;
      showScreen("add");
    }));
    $$("[data-exp-cancel]").forEach((b) => b.addEventListener("click", () => {
      editExpId = null;
      showScreen("add");
    }));
    $$("[data-exp-save]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.expSave;
      const amtEl = document.getElementById("expAmt-" + id);
      const catEl = document.getElementById("expCat-" + id);
      const dateEl = document.getElementById("expDate-" + id);
      const amt = Math.max(0, parseInt(amtEl && amtEl.value, 10) || 0);
      if (!amt) { toast("اكتب مبلغ أكبر من صفر"); return; }
      const before = Store.state.expenses.find((x) => x.id === id);
      const old = before ? before.amount : 0;
      Store.updateExpense(id, { amount: amt, category: catEl ? catEl.value : "", date: dateEl ? dateEl.value : "" });
      editExpId = null;
      showScreen("add");
      toast(`اتعدّل المصروف: ${fmt(amt)} ${curLabel()}${old && old !== amt ? ` (كان ${fmt(old)})` : ""}`);
    }));
    $$("[data-exp-del]").forEach((b) => b.addEventListener("click", () => {
      const raw = b.dataset.expDel || "";
      const asking = raw.indexOf("confirm:") === 0;
      const id = asking ? raw.slice(8) : raw;
      if (!asking) { deleteExpId = id; showScreen("add"); return; }
      const gone = Store.removeExpense(id);
      deleteExpId = null;
      showScreen("add");
      if (!gone) { toast("المصروف مش موجود"); return; }
      // الحذف بيرجّع المبلغ للمحفظة، و«رجّع» بيلغيه: المصروف يرجع بنفس الـid
      // والمبلغ يتخصم تاني، وبصمة الحذف تتشال عشان المزامنة ما تمسحهوش.
      toast(`اتحذف المصروف: ${fmt(gone.amount)} ${curLabel()}، رجع للمحفظة`, {
        label: "رجّع",
        onClick: () => {
          const back = Store.restoreExpense(gone.id);
          state.amount = 0;
          const amtEl = $("#amountInput");
          if (amtEl) amtEl.value = "";
          showScreen("add");
          toast(back
            ? `رجعت المصروف: ${fmt(back.amount)} ${curLabel()}، اخصم من المحفظة`
            : "مقدرتش أرجّع المصروف");
        }
      });
    }));
    const input = $("#amountInput");
    const weekly = () => Store.weeklyAvailable();
    const updateAfter = () => {
      const v = Math.max(0, parseInt(input.value, 10) || 0);
      state.amount = v;
      const bar = $(".info-bar");
      if (bar) {
        bar.querySelector("div").innerHTML =
          `المتاح هذا الأسبوع: <span class="num">${fmt(weekly())}</span> ${curLabel()}<br>` +
          weeklyAfterText(v);
      }
    };
    const syncWalletWarn = () => {
      const h = $("#walletWarn");
      const sel = $("#walletSelect");
      if (!h || !sel) return;
      const v = Math.max(0, parseInt(input.value, 10) || 0);
      const w = Store.walletById(sel.value);
      h.textContent = (w && v > w.balance) ? `أكبر من رصيد ${w.name} (${fmt(w.balance)}) — تحذير بس، مش منع` : "";
    };
    input.addEventListener("input", updateAfter);
    input.addEventListener("input", syncWalletWarn);
    const walletSel = $("#walletSelect");
    if (walletSel) walletSel.addEventListener("change", syncWalletWarn);

    const syncChips = () => {
      $$("[data-cat]").forEach((x) => {
        const on = x.dataset.cat === state.category;
        x.classList.toggle("ghost", !on);
        x.setAttribute("aria-pressed", String(on));
      });
    };
    const syncBudgetHint = () => {
      const h = $("#budgetHint");
      if (h) h.textContent = budgetHintText(state.category);
    };
    $$("[data-cat]").forEach((c) => c.addEventListener("click", () => {
      state.category = c.dataset.cat;
      syncChips();
      syncBudgetHint();
    }));

    const mic = $("#micBtn");
    if (mic) mic.addEventListener("click", () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { toast("التسجيل الصوتي غير مدعوم في هذا المتصفح — الإدخال اليدوي شغال"); return; }
      const rec = new SR();
      rec.lang = "ar-EG";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      const h3 = mic.querySelector("h3");
      mic.classList.add("listening");
      if (h3) h3.textContent = "بسمع... قول المصروف";
      rec.onresult = (e) => {
        const transcript = e.results[0][0].transcript;
        const parsed = parseVoiceTranscript(transcript);
        if (parsed.amount > 0) {
          input.value = parsed.amount;
          state.amount = parsed.amount;
          if (parsed.category) { state.category = parsed.category; syncChips(); syncBudgetHint(); }
          updateAfter();
          toast(`سمعت: «${transcript}» — المبلغ ${fmt(parsed.amount)} ${curLabel()}${parsed.category ? " — " + parsed.category : ""} — راجع قبل الحفظ`);
        } else {
          toast(`سمعت: «${transcript}» — مش لاقي مبلغ، اكتبه يدوياً`);
        }
      };
      rec.onerror = (ev) => { toast(`التسجيل الصوتي مش شغال دلوقتي (${(ev && ev.error) || "خطأ"}) — الإدخال اليدوي شغال`); };
      rec.onend = () => { mic.classList.remove("listening"); if (h3) h3.textContent = "سجّل بصوتك"; };
      try { rec.start(); } catch (e) { toast("التسجيل الصوتي مش شغال دلوقتي — الإدخال اليدوي شغال"); mic.classList.remove("listening"); if (h3) h3.textContent = "سجّل بصوتك"; }
    });

    const receiptInput = $("#receiptInput");
    if (receiptInput) receiptInput.addEventListener("change", async () => {
      const file = receiptInput.files && receiptInput.files[0];
      if (!file) return;
      const status = $("#receiptStatus");
      const preview = $("#receiptPreview");
      if (!window.Tesseract) {
        if (status) status.textContent = "قراءة الإيصالات غير متاحة دلوقتي (تحتاج اتصال لتحميل المكتبة) — الإدخال اليدوي شغال";
        toast("قراءة الإيصالات تحتاج اتصال بالإنترنت — الإدخال اليدوي شغال");
        return;
      }
      if (status) status.textContent = "جارٍ قراءة الإيصال...";
      try {
        const result = await window.Tesseract.recognize(file, "ara+eng", {
          logger: (m) => { if (m.status === "recognizing text" && status) status.textContent = `جارٍ قراءة الإيصال... ${Math.round(m.progress * 100)}%`; }
        });
        const parsed = parseReceiptText(result.data.text);
        if (parsed.amount > 0) {
          input.value = parsed.amount;
          state.amount = parsed.amount;
          receiptDate = parsed.dateISO;
          updateAfter();
          if (status) status.textContent = `اتقرأ من الإيصال: ${fmt(parsed.amount)} ${curLabel()}${parsed.date ? " — " + parsed.date : ""} — راجع قبل الحفظ`;
          if (preview) { preview.hidden = false; preview.textContent = parsed.raw; }
          toast(`اتملى المبلغ من الإيصال: ${fmt(parsed.amount)} ${curLabel()} — راجع قبل الحفظ`);
        } else {
          receiptDate = null; // بلا مبلغ في الإيصال — التاريخ القديم لا يلتصق بإدخال يدوي لاحق (minor 4).
          if (status) status.textContent = "مش لاقي مبلغ في الإيصال — اكتبه يدوياً";
          toast("مش لاقي مبلغ في الإيصال — اكتبه يدوياً");
        }
      } catch (e) {
        receiptDate = null; // فشلت القراءة — التاريخ القديم لا يلتصق بإدخال يدوي لاحق (minor 4).
        if (status) status.textContent = "قراءة الإيصال فشلت — اكتب المبلغ يدوياً";
        toast("قراءة الإيصال فشلت — الإدخال اليدوي شغال");
      }
    });

    const save = $("#saveExpenseBtn");
    if (save) save.addEventListener("click", () => {
      const v = parseInt(input.value, 10) || 0;
      if (v <= 0) { toast("اكتب المبلغ الأول"); input.focus(); return; }
      // حد المتاح الأسبوعي يسري على مصروف هذا الأسبوع فقط؛
      // إيصال من أسبوع سابق يُسجَّل بتاريخه ولا يخصم من هذا الأسبوع.
      const expDate = receiptDate ? new Date(receiptDate + "T00:00:00") : new Date();
      const wb = weekBounds(new Date());
      const inThisWeek = expDate >= wb.start && expDate <= wb.end;
      // التحذير فقط — التجاوز لا يمنع التسجيل أبداً (إصلاح Major 2 من التدقيق).
      const availBefore = weekly();
      const overWeekly = inThisWeek && v > availBefore;
      const walletSel = $("#walletSelect");
      const wBefore = walletSel ? Store.walletById(walletSel.value) : null;
      const overWallet = wBefore && v > wBefore.balance;
      const curSel = $("#expCurrency");
      const curCode = curSel ? curSel.value : "";
      let baseAmount = v;
      if (curCode) {
        const conv = Store.convertToBase(v, curCode);
        if (conv == null) { toast("سعر الصرف مش متسجل — سجّله من الإعدادات الأول"); return; }
        baseAmount = Math.round(conv);
      }
      Store.addExpense(baseAmount, state.category, receiptDate, Object.assign({ walletId: walletSel ? walletSel.value : undefined }, curCode ? { currency: curCode, amountOriginal: v } : {}));
      receiptDate = null;
      state.amount = 0;
      const bs = Store.budgetStatus(state.category);
      const bNote = bs.state === "over" ? ` — تجاوزت حد ${state.category}` : bs.state === "near" ? ` — اقتربت من حد ${state.category}` : "";
      const wNote = overWeekly ? ` — انتبه: أكبر من المتاح هذا الأسبوع (${fmt(availBefore)} ${curLabel()})` : "";
      const walNote = overWallet ? ` — من ${wBefore.name} (رصيدها ${fmt(wBefore.balance)} — سالب ${fmt(v - wBefore.balance)})` : "";
      const curNote = curCode ? ` — ${fmt(v)} ${curCode} = ${fmt(baseAmount)} ${curLabel()}` : "";
      toast(`اتسجّل: ${fmt(baseAmount)} ${curLabel()} — ${state.category}${curNote}${bNote}${wNote}${walNote}`);
      showScreen("add");
    });
  }
}

// عنوان الشهر في اللوحة بيتبع الشهر الحقيقي اللي فيه البيانات — مش نص ثابت
// محفوظ من أول يوم (كان بيفضل «نوفمبر ٢٠٢٦» وفوقه مجاميع ديسمبر).
function currentMonthLabel(d) {
  const t = d instanceof Date ? d : new Date();
  return AR_MONTH_NAMES[t.getMonth()] + " " + t.getFullYear();
}

/* ---------- تشغيل ---------- */
Store.state.month = currentMonthLabel();
$$(".nav-btn").forEach((b) => b.addEventListener("click", () => { location.hash = "#/" + b.dataset.route; }));
window.addEventListener("hashchange", () => showScreen(currentRoute()));
// التجديد التلقائي (P2-14): عند أول فتح في/بعد اليوم الأول من شهر جديد.
Store.maybeRenew(new Date());
// الفواتير المتكررة: تسجيل اللي فات لوحده عند الفتح (مرة واحدة لكل فترة).
Store.postDueRecurring(new Date());
showScreen(currentRoute());
// قفل بعد خمول 5 دقائق (P2-18) — المؤقت في المتصفح فقط (بلا setInterval في بيئة الاختبار).
["click", "keydown", "touchstart"].forEach((ev) => window.addEventListener(ev, () => { lastActivity = Date.now(); }, { passive: true }));
if (typeof window !== "undefined" && window.document) setInterval(checkInactivity, 30000);
showScreen(currentRoute());
// إشعار متصفح واحد عند الفتح (P2-19): التزامات متأخرة + إذن ممنوح — بلا مؤقت.
notifyOverdueOnOpen(new Date());

/* ---------- المزامنة بين الأجهزة (سحابة — لو cloud-sync.js محمّل) ---------- */
if (typeof CloudSync !== "undefined" && typeof Sync !== "undefined") {
  try {
    window.addEventListener("cloudsync:progress", () => { paintSyncState(); paintCloudBanner(); });
    window.addEventListener("online", () => paintCloudBanner());
    window.addEventListener("offline", () => paintCloudBanner());
    const bannerEl = document.getElementById("cloud-banner");
    if (bannerEl) {
      bannerEl.addEventListener("click", async () => {
        if (bannerEl.dataset.tap !== "sync") return;
        bannerEl.textContent = "بندفع التغييرات…";
        try {
          await CloudSync.syncNow(Store, Sync);
        } catch (e) {}
        paintCloudBanner();
      });
    }
    CloudSync.start(Store, Sync);
    paintCloudBanner();
    // سطر التوضيح في الشل بيتغير لما الجهاز يبقى موصول بالمزامنة
    if (CloudSync.signedIn()) {
      const note = document.getElementById("demo-note");
      if (note) note.textContent = "المزامنة بين الأجهزة شغالة على الجهاز ده. البيانات بتتزامن أول ما النت يرجع، وبتتحفظ على الجهاز طول الوقت.";
    }
  } catch (e) {}
}

/* ---------- المزامنة مع السيرفر (اختيارية — لو cloud.js محمّل) ---------- */
if (typeof Cloud !== "undefined") {
  Cloud.start();
  if (cloudOn()) loadServerDash();
  // لما السحب بيجيب صفوف جديدة، الشاشة اللي مفتوحة بتترسم تاني بالبيانات الجديدة.
  window.addEventListener("cloud:applied", () => showScreen(currentRoute()));
}


