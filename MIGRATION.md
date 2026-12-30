# خطة ربط بياناتك بـSupabase (المتبقي في الكود)

الحالة الآن:
- **Supabase جاهز ومتحقق منه**: مخطط منفّذ، RLS مفعّلة، Storage خاص، Auth شغال، واختبار حقيقي 12/12 (`node dev/supabase-smoke.js`).
- **التطبيق لسه على JSON المحلي** (`src/lib/store.js`). الطبقة الجديدة جاهزة في `src/lib/supabase.js` لكن مش موصولة بمسارات الموقع.

## حالة الدفعات

| الدفعة | الحالة | التحقق |
|---|---|---|
| ١ — Auth (تسجيل/دخول/جلسة/بروفايل) | ✅ مكتملة | مستخدم جديد على Supabase Auth → trigger أنشأ البروفايل → كوكي `bn_at`/`bn_rt` → `/account` بيعرض الاسم من القاعدة · دخول بكلمة مرور صح 200 · كلمة غلط 401 · خروج يمسح الكوكيز |
| ٢ — الملفات (Storage) | ⏳ التالي | — |
| ٣ — الطلبات/التحليل/التقارير على الجداول | ⏳ | — |
| ٤ — الإعدادات/الأسئلة/التذاكر/لوحة الإدارة | ⏳ | — |

## ١) خريطة البيانات (JSON → Postgres)

| في الكود الحالي | في Supabase | ملاحظات |
|---|---|---|
| `users[]` + `passwordHash` | `auth.users` + `profiles` | كلمة المرور تخرج من الكود تمامًا؛ Supabase Auth يتولاها |
| `sessions[]` + كوكي `bn_sid` | توكن Supabase (access + refresh) | تحقق الخادم بـ`auth.getUser(access_token)` |
| `files[]` + `data/uploads/*` | `files` + Storage `uploads/<uid>/<uuid>.xlsx` | التنزيل بـSigned URL 60 ثانية |
| `orders[]` | `orders` | نفس الحالات الست + `stage` |
| `reports[]` | `reports` | نفس حقول jsonb (summary/findings/warnings/methods/kpi_status) |
| `jobs` (in-process) | `analysis_jobs` | `attempts`, `charged`, `refunded` |
| `settings` | `site_settings` (صف واحد) | الأسعار/النصوص/الحدود |
| `faqs[]` | `faqs` | قراءة عامة، كتابة من الخادم |
| `tickets[]` | `support_tickets` | |
| `access[]` | `access_log` | |

## ٢) نقاط التعديل في الكود (6 ملفات)

1. **`src/lib/auth.js`** — استبدال scrypt والجلسات:
   - `signup` → `sb.auth.createUser` ثم إدخال الكوكي بتوكن Supabase (HttpOnly).
   - `currentUser(req)` → `sb.auth.getUser(access_token)` + قراءة `profiles` (مع `is_admin`).
   - حذف `sessions` و`passwordHash` من الكود.
2. **`src/lib/store.js`** — يتحول إلى واجهة repositories فوق `sb.rest`:
   `users.get(id)`, `orders.byUser(id)`, `orders.create(row)`, `orders.setStatus(id, patch)`, `reports.byUser`, `reports.create`, `files.create`, `files.markDeleted`, `settings.get`, `faqs.list`.
   كل مسار يتصل بالجدول مباشرة بدل `store.update(d => ...)`.
3. **`src/lib/files.js`** — `saveUpload` → `sb.storage.upload` + صف في `files`؛ `readBuffer` → Signed URL أو تنزيل بمفتاح الخدمة؛ `deleteFile` → `storage.remove` + `deleted_at`.
4. **`src/lib/jobs.js`** — إنشاء صف `analysis_jobs` قبل البدء، تحديث `status` في كل مرحلة، `charged/refunded` عند الفشل، وحفظ التقرير في `reports` ثم `orders.report_id`.
5. **`src/routes/api.js` + `pages.js`** — `/api/inspect` يرفع لـStorage بدل القرص؛ `/api/checkout` ينشئ `orders` في القاعدة؛ `/report/:id` يقرأ من `reports` مع فحص الملكية (أو الاعتماد على RLS بتوكن المستخدم).
6. **`src/server.js`** — `store.load()` في الإقلاع يستبدل بفحص اتصال (`sb.health()`)، وحذف `ensureSeedUsers` (المستخدمون في Auth) مع إبقاء بذر `site_settings`/`faqs`.

## ٣) قواعد لازم تفضل زي ما هي

- **مفيش صفوف خام** في القاعدة: `reports.summary` مجمّعات فقط (نفس الشكل الحالي).
- **التحليل ما يبدأش قبل تحقق الدفع**: `orders.status='paid'` شرط لإنشاء `analysis_jobs`.
- **الفشل ما يخصمش**: `charged=false` أو `refunded=true` + `attempts++`.
- **الحذف**: `files.delete_after` (30 يوم) + job يومي؛ التقرير يفضل لحد حذف المستخدم.
- **المفاتيح**: `service_role` على الخادم فقط؛ الواجهة تستخدم `anon` + RLS.

## ٤) اختبار القبول بعد الربط

1. تسجيل حساب جديد → تأكيد البريد → دخول.
2. رفع `01-sales-clean.xlsx` → Storage → تحليل → تقرير بنفس أرقام 48,603.50 / 120 طلب.
3. فتح رابط تقرير مستخدم تاني → 403/404.
4. حذف الملف → الكائن يختفي من Storage والصف يتعلّم `deleted_at`.
5. فشل تحليل مصطنع → `analysis_jobs.refunded=true` وإعادة المحاولة بدون خصم.
6. تشغيل `npm test` (113 تحقق) + `node dev/supabase-smoke.js` (12) — كلهم أخضر.


## حالة النشر الحي (٢٩ ديسمبر ٢٠٢٦)

- **الرابط:** https://baynatak.onrender.com — محمي بـ Basic auth (SITE_PASSWORD).
- **Render:** service `srv-dcpjlvss728c73cdre10` · خطة Free · Docker · فرع main من `github.com/mohamedhikel34-arch/baynatak`.
- **التخزين:** `DATA_BACKEND=supabase` — Postgres + Storage على مشروع `kcmavuecksxgrlmkpycn`. البيانات بتفضل بعد أي restart.
- **متحقق على الرابط الحي:** تسجيل حساب (صف في profiles) → رفع xlsx (240 صف) → checkout → دفع تجريبي → الطلب completed → تقرير فيه 48,603.50 و405.03.
- **حساب المالك:** أي إيميل في `OWNER_EMAILS` (متغير بيئة، مفيش قيمة افتراضية في الكود) بيبقى admin وغير محدود: مفيش دفع، مفيش سقف، ومفيش خصم من الرصيد.
- **حدود معروفة:** الخدمة المجانية بتنام بعد ~١٥ دقيقة خمول (أول طلب بعدها ~٥٠ ثانية)، وحذف الملفات بعد ٣٠ يوم بيتم لما التطبيق يبقى صاحي.


## استعادة كلمة المرور (٢٩ ديسمبر ٢٠٢٦)

- المسار: `/forgot-password` → بريد Supabase المدمج → `/auth/callback` → `/reset-password`.
- **لازم** `redirect_to` يتبعت كـquery param على `/auth/v1/recover`؛ لو جوه الـbody بيتجاهله Supabase ويرجع للـSite URL.
- إعدادات Supabase: Site URL = https://baynatak.onrender.com، وRedirect URLs فيه `https://baynatak.onrender.com/auth/callback`.
- **حد الإرسال المدمج: إيميلين في الساعة لكل مشروع** (الرابع رجّع `over_email_send_rate_limit: email rate limit exceeded`)، وفيه تهدئة ~٦٠ ثانية لنفس العنوان. للاستخدام الحقيقي لازم SMTP مخصص (Resend/Brevo مثلاً).
- التسليم نفسه سريع: الإيميل وصل خلال ثانية من الطلب.

### إعدادات Auth الحالية (Supabase)

- **Confirm email = OFF** (٢٩ ديسمبر): التسجيل بيدخل على طول من غير إيميل تأكيد، عشان حد البريد المدمج (٢/ساعة) ما يبقاش سقف للتسجيلات. الكود بيعمل الحساب عبر Admin API بـ`email_confirm: true` أصلًا.
- الإيميل مستخدم في **استعادة كلمة المرور فقط** لحد ما يتركب SMTP مخصص (Resend: 3,000/شهر و100/يوم، من غير كارت).
