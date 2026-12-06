# مصاريف العيلة والفواتير — idea07

تطبيق إدارة مصاريف العائلة والفواتير والالتزامات: خادم باك-إند (Python، مكتبة قياسية فقط) وواجهة فرونت (JavaScript بلا أدوات بناء).

## المصدر والحالة

- الكود مصدره مكتبة Muse عند معز — نسخة المكتبة بتاريخ ٢٥–٢٧ نوفمبر ٢٠٢٦ (فكرة 07).
  النسخة الأحدث (اللي اتدمج فيها تصدير الإكسل ٢–٣ ديسمبر) لسه في الريبو عند معز، وتتنقل هنا لما توصل.
- الريبو ده بيئة تطوير محلية فقط: السيرفر بيربط 127.0.0.1 وبلا TLS وبلا نشر.
- كل الفحوص خضراء: 1557 فحصًا (70 للمخطط + 1381 عبر HTTP + 39 للنسخ الاحتياطي + 25 للمصادقة + 42 لطبقة الربط في الفرونت).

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
  sync.js                خرائط الحقول Store ↔ جداول السيرفر
  test-sync.cjs          اختبارات طبقة الربط (node، بلا شبكة)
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

```bash
cd backend
python3 server.py --db dev/dev.db --port 8124
```

ثم افتح `frontend/index.html` (الواجهة بتكلّم السيرفر على المنفذ المحلي).

## الفحوص

```bash
./backend/run-tests.sh     # Python: مخطط + كل اختبارات HTTP
./frontend/run-tests.sh    # node: طبقة الربط
```

كل اختبار بيبني قاعدة مؤقتة من `schema.sql` + `seed.sql`، بيشغّل السيرفر على منفذ حر، وبيفحص الردود والقاعدة.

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
