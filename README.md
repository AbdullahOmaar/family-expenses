# مصاريف العيلة والفواتير — idea07

تطبيق إدارة مصاريف العائلة والفواتير والالتزامات: خادم باك-إند (Python، مكتبة قياسية فقط) وواجهة فرونت (JavaScript بلا أدوات بناء).

## المصدر والحالة

- الكود مصدره مكتبة Muse عند معز — نسخة المكتبة بتاريخ ٢٥–٢٧ نوفمبر ٢٠٢٦ (فكرة 07).
  النسخة الأحدث (اللي اتدمج فيها تصدير الإكسل ٢–٣ ديسمبر) لسه في الريبو عند معز، وتتنقل هنا لما توصل.
- الريبو ده بيئة تطوير محلية: السيرفر بيربط 127.0.0.1 وبلا TLS. إعدادات نشر الواجهة جاهزة في الريبو، والنشر نفسه قرار المستخدم.
- كل الفحوص خضراء: 1533 فحصًا في الباك إند (70 للمخطط + 1381 عبر HTTP + 39 للنسخ الاحتياطي + 25 للمصادقة + 18 للـCORS) + 293 في الفرونت (78 ربط + 28 شل + 59 مزامنة سحابية + 100 فحص تجربة استخدام + 28 فحص تخطيط موبايل).

## الهيكل

```
backend/
  server.py              خادم HTTP — 86 مسارًا (منها 84 من عقد الـAPI + 2 موثقتان)
  schema.sql             مخطط SQLite (34 جدولًا + 72 محفز مزامنة)
  schema-postgres.sql    نفس المخطط لـPostgres
  seed.sql               بذرة عرض (بلا بيانات حقيقية)
  import-migration.py    استيراد/ترحيل البيانات
  verify-step1.sh        التحقق من المخطط والبذرة
  test-step2..7.py       اختبارات HTTP لكل خطوة
  test-p36.py            اختبارات التحليلات والتوقعات
  test-backup.py         اختبارات النسخ الاحتياطي (تصدير/استرجاع)
  test-auth.py           اختبارات المصادقة (صلاحية الجلسة + حد المحاولات)
  run-tests.sh           تشغيل كل الفحوص
frontend/
  app.js  store.js  styles.css  data.js
  api.js                 عميل الـAPI + طابور الأوفلاين
  cloud.js               مزامنة سحابية (دفع/سحب/طابور)
  sync.js                خرائط الحقول Store ↔ جداول السيرفر
  config.js              إعدادات النشر (عنوان الـAPI — اختياري)
  test-sync.cjs          اختبارات طبقة الربط (node، بلا شبكة)
  audit-layout.cjs       فحص تخطيط الموبايل لكل الشاشات (Chrome headless)
  test-ux.cjs            فحص تجربة الاستخدام: أزرار ميتة، CRUD، حالات فاضية، تطابق أرقام
  clickwalk.cjs          مشي يدوي على أهم ٦ شاشات في Chrome: كل زرار لازم يعمل حاجة
  audit-harness.html     الصفحة اللي الفحص بيرسم فيها الشاشات
run.sh                   أمر واحد يشغّل السيرفر والواجهة مع بعض
scripts/build-web.sh     بيبني dist/ اللي بيتنشر (الواجهة بس)
vercel.json              إعدادات نشر الواجهة على Vercel
```

## الربط بالباك إند (offline-first)

`frontend/api.js` عميل الـAPI (fetch فقط، بلا مكتبات):

- التوكن في `localStorage` (`idea07.token`)؛ `401 session_expired` بيمسحه وبيبلّغ `Api.on("authLost")`.
- كل كتابة بتروح طابور أوفلاين (`idea07.outbox`) لو مفيش اتصال، وبتتفرّغ بالترتيب أول ما يرجع.
- `Api.login/logout/me/pushChanges/drain/pull`.

`frontend/sync.js` بيربط حالة `Store` بجداول السيرفر بخرائط حقول صريحة:

| جدول السيرفر | مفتاح الحالة | ملاحظة |
| --- | --- | --- |
| `family_settings` | الحالة نفسها | salary/reserved/weeklyBase/kidsEnvelope.weekly |
| `users` | `members` | permission ↔ permissions |
| `obligations` | `obligations` | kind↔type، name↔title، monthly↔amount، due/paid ↔ active/paid |
| `expenses` | `expenses` | owner↔user_id، walletId↔wallet_id |
| `wallets` | `wallets` | |
| `allowance_requests` | `requests` | |

`Sync.connect(Api, Store, memberId, pin)` = دخول + تفريغ الطابور + سحب + تطبيق على الحالة.
`Sync.flush(Api, Store, tables)` بعد أي كتابة محلية.

**التغطية:** الست جداول فوق فقط. الباقي (budgets, goals, receivables, gameya, seasonal, zakat, debt, freed, notifications)
لسه محلي — يتضاف بنفس النمط. و**الأبليكيشن شل (`index.html`) مش موجود في نسخة المكتبة دي**،
فالملفان بيتحمّلوا من الشل الحالي بـ`<script src="api.js">` + `<script src="sync.js">` قبل `store.js`.

## التشغيل

### المتطلبات

- Python 3.9 أو أحدث (مكتبة قياسية فقط — مفيش أي pip install).
- للفحوص بس: Node 18+ (لاختبارات الفرونت) وChrome/Chromium (فحص التخطيط).

### أمر واحد

```bash
bash run.sh
```

بيشغّل السيرفر والواجهة مع بعض، وبعدها افتح <http://127.0.0.1:8123/>.

- الواجهة: `http://127.0.0.1:8123/` — السيرفر: `http://127.0.0.1:8124/`
- الإيقاف: `Ctrl+C` (بيقفل الاتنين).
- خيارات: `--port` (منفذ السيرفر)، `--web-port` (منفذ الواجهة)، `--db` (مسار القاعدة)، `--host` (افتراضيًا 127.0.0.1 — يعني الجهاز نفسه بس).
- أول تشغيل بيعمل قاعدة فاضية في `backend/dev/dev.db` من `schema.sql` + بذرة العرض.

من غير أمر واحد، تقدر تشغّلهم لوحدهم:

```bash
python3 backend/server.py --db backend/dev/dev.db --port 8124   # السيرفر
python3 -m http.server 8123                                     # الواجهة من جذر الريبو
```

### النسخ الاحتياطي والاسترجاع

من داخل التطبيق: **الإعدادات ← الأمان والنسخ** — زرار «تصدير نسخة احتياطية» بينزّل ملف JSON فيه كل الجداول،
وزرار الاسترجاع بياخد نفس الملف. الاسترجاع للأب بس، وبيتحقق من البصمة (sha256) قبل أي كتابة، وكله في معاملة واحدة.

من الطرفية (نفس الشيء عبر الـAPI):

```bash
# ١) دخول — بيطلع توكن
TOKEN=$(curl -s -X POST http://127.0.0.1:8124/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"memberId":"father","pin":"<PIN>"}' | python3 -c 'import json,sys;print(json.load(sys.stdin)["token"])')

# ٢) تصدير نسخة
curl -s -X POST http://127.0.0.1:8124/backup/export \
  -H "Authorization: Bearer $TOKEN" -o backup-$(date +%F).json

# ٣) استرجاع نسخة
curl -s -X POST http://127.0.0.1:8124/backup/restore \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d @backup-2026-12-06.json
```

خلّي بالك: الاسترجاع بيستبدل بيانات العائلة ببيانات اللقطة. خُد نسخة طازجة قبل أي استرجاع.

## النشر (جاهز — مش منفّذ)

الواجهة ملفات ثابتة، فبتتنشر على أي استضافة ثابتة. **مفيش أي مفاتيح أو أسرار مطلوبة للنشر**،
ومفيش متغيرات بيئة إلزامية: التطبيق محلي أولًا وبيشتغل كامل من غير سيرفر.

### Vercel

`vercel.json` جاهز في الريبو: بيبني بـ`scripts/build-web.sh` (بيطلع `dist/` فيه `index.html` + `frontend/` بس)
وبينشر `dist`. الخطوات: اربط الريبو في Vercel وسيب الإعدادات زي ما هي — مفيش Build Command أو Output Directory تتحط يدويًا.

### Cloudflare Pages

نفس فكرة Vercel من غير ملف إعدادات: Build command = `bash scripts/build-web.sh`،
Build output directory = `dist`، Framework preset = None.

### لو عايز المزامنة مع سيرفر

الواجهة بتحاول تكلم السيرفر على نفس الجهاز (منفذ 8124) افتراضيًا. على استضافة ثابتة لازم تحدد العنوان:
افتح `frontend/config.js` وحط `apiBase` على عنوان السيرفر بتاعك (HTTPS)، وبعدها ابني وانشر.

```js
window.IDEA07_CONFIG = { apiBase: "https://api.example.com" };
```

السيرفر نفسه (Python + SQLite) مش بيتنشر على Vercel أو Cloudflare Pages — محتاج استضافة بتشغّل Python،
أو يفضل محلي. الـCORS مفتوح للمصادر المسموحة في `backend/server.py`، والتوكن في `localStorage`.

## الفحوص

```bash
./backend/run-tests.sh     # Python: مخطط + كل اختبارات HTTP
./frontend/run-tests.sh    # node: طبقة الربط + الشل + المزامنة + فحص تخطيط الموبايل
node frontend/audit-layout.cjs --width 358   # فحص التخطيط لوحده (بيتخطى نفسه لو مفيش Chrome)
```

كل اختبار بيبني قاعدة مؤقتة من `schema.sql` + `seed.sql`، بيشغّل السيرفر على منفذ حر، وبيفحص الردود والقاعدة.

### تنسيق التاريخ

كل التواريخ المخزّنة والمُدخلة بصيغة `yyyy-mm-dd` (نفس صيغة `<input type="date">`).
`parseDue` بتقبل الشكل القديم («5 ديسمبر») للبيانات المحفوظة قبل التوحيد، والعرض
على الشاشة بيتحوّل للعربي («5 ديسمبر») عن طريق `dueText`.

### ساعة ثابتة للاختبارات (IDEA07_TODAY)

الاختبارات حتمية: كل ملف اختبار بيثبّت «اليوم» على `2026-11-25` عبر متغيّر البيئة `IDEA07_TODAY`،
والسيرفر بيحترمه في `?asOf=` وفي السجلات (`ref_ts`). في التشغيل العادي بلا المتغيّر، اليوم = تاريخ التشغيل الحقيقي.
من غير التثبيت ده، الاختبارات اللي فيها تواريخ متوقعة (الأقساط، الزكاة، التقارير الشهرية) بتفشل بمجرد ما التاريخ يتغيّر.

## ملاحظات نطاق

- مفيش أسرار ولا مفاتيح ولا `.env` في الريبو (الخادم مش محتاج أي اعتماد خارجي).
- النسخ الاحتياطي منفّذ: `POST /backup/export` لقطة كاملة لجداول المزامنة الـ24 + بصمة sha256 في جدول `backups`،
  و`POST /backup/restore` استرجاع داخل معاملة واحدة بعد التحقق من البصمة والأعمدة (الأب فقط).
  المظروف مطابق لـ`exportData` في `store.js`: `{app, version, exportedAt, data}` — و`data` خريطة جداول
  (والاسترجاع يقبل أيضًا الشكل القديم `data.tables`). مطابقة أسماء الحقول مع `state` في الفرونت لسه مطلوبة.
- المصادقة: صلاحية جلسة (12 ساعة سقف مطلق + ساعتين خمول) وحد محاولات دخول لكل عضو (8 في 15 دقيقة → 429)،
  مستقلين عن قفل الـPIN. القيم قابلة للضبط من البيئة للاختبار (IDEA07_SESSION_TTL / _IDLE / _LOGIN_MAX_FAILURES / _LOGIN_WINDOW).
