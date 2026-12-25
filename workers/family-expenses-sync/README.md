# family-expenses-sync — Worker مزامنة «مصاريف العيلة»

Cloudflare Worker (module worker، ملف واحد) بيخدم مزامنة تطبيق المصاريف بين الأجهزة، والباك-إند بتاعه Cloudflare D1.

## حالة الملف ده

`index.js` هو **الكود المنشور فعلًا** — اتنزّل من Cloudflare نفسه (script `family-expenses-sync`، tag `a49eb3e72f2b416586e34b8be6cc181d`، آخر deploy ٩ ديسمبر ٢٠٢٦ ٠٦:٤٤ UTC، `last_deployed_from: api`). ده الـbundle الناتج عن البيلد، مش السورس الأصلي: الملف فيه تعليق `sourceMappingURL=index.js.map` بس الـmap مش جزء من المنشور. مفيش ملفات modules تانية ومفيش wrangler config منشور.

## الربط بـD1

| بند | قيمة |
| --- | --- |
| نوع الربط | D1 (`type: d1`) |
| اسم الربط في الكود | `DB` (`env.DB`) |
| database_id | `0e562230-3a4d-42a3-9412-dd4b2ead5944` |

الجداول اللي الكود بيستخدمها: `families` و `tokens` و `rows`.

## Secrets

**مفيش أي secrets.** الكود مش بيقرأ ولا secret من `env` غير `DB`. المصادقة كلها متولّدة داخليًا: كود العيلة وPIN بيتخزنوا hash (PBKDF2-SHA256، ١٠٠ ألف دورة، مع salt)، والتوكنات بتتولد عشوائي (٣٢ بايت) وبتتخزن SHA-256 hash في جدول `tokens`. مفيش أي مفتاح أو توكن مكتوب جوه الملف.

## المسارات

| المسار | الميثود | الوظيفة |
| --- | --- | --- |
| `/health` | GET | فحص حياة: `{ok:true, service:"family-expenses-sync"}` |
| `/auth/setup` | POST | الدخول بكود عيلة موجود + PIN، وبيرجّع توكن الجهاز. **كود مش موجود = 404، مش إنشاء** |
| `/auth/create` | POST | إنشاء عيلة جديدة (كود + PIN). كود مستخدم = 409 |
| `/sync/push` | POST | رفع تغييرات (حد أقصى ٥٠٠ تغيير في الطلب) — بيرجّع المقبول والمرفوض وآخر `seq` |
| `/sync/pull` | GET | سحب الصفوف بعد `since` (حد أقصى ١٠٠٠ في الصفحة) |

كل الردود JSON، وCORS مفتوح (`*`) عشان الديمو بيشتغل من pages.dev.

## الاختبارات

`node test-worker.cjs` — بيحمّل `index.js` نفسه ويشتغل على D1 وهمي في الذاكرة (بلا شبكة وبلا Cloudflare). يغطي الدخول/الإنشاء/الرفض، والمزامنة (دفع، سحب، ورفض نسخة أقدم).

## ملاحظات إعادة النشر

- `wrangler.toml` هنا إعادة تركيب للاستخدام عند إعادة النشر، مش الملف الأصلي. اللي مؤكد من النسخة الحية: الاسم و`main` وربط D1. اللي لازم يتحدد قبل أول deploy: `database_name` و`compatibility_date` (النسخة الحية مش مضبوط عليها compatibility date ولا flags).
- ممنوع deploy من فرع `main` مباشرة؛ أي تغيير بيمشي بفرع وPR.
