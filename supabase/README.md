# إعداد Supabase (بياناتك)

المشروع الحالي: `baynatak` — region West EU (Ireland) — ref `kcmavuecksxgrlmkpycn`
(الحساب على بريد محمد). **الملفات دي هي المخطط والإعداد؛ ربط الكود بـSupabase لسه خطوة جاية.**

## ١) تنفيذ المخطط

الطريقة الأسرع (لوحة Supabase):
1. افتح **SQL Editor** في المشروع.
2. الصق محتوى `migrations/0001_init.sql` كامل واضغط **Run**.
3. المفروض تشوف `Success. No rows returned`.

أو من جهاز فيه اتصال Postgres:
```bash
psql "postgresql://postgres:<DB_PASSWORD>@db.kcmavuecksxgrlmkpycn.supabase.co:5432/postgres" \
  -v ON_ERROR_STOP=1 -f supabase/migrations/0001_init.sql
```

## ٢) المفاتيح (تُوضع في `.env` على الخادم فقط)

| المتغير | من فين |
|---|---|
| `SUPABASE_URL` | `https://kcmavuecksxgrlmkpycn.supabase.co` |
| `SUPABASE_ANON_KEY` | Settings → API Keys → publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Settings → API Keys → secret key (يُنشأ ويُقرأ مرة واحدة) |

ممنوع أي مفتاح في الواجهة أو المستودع. `.env.example` فيه الأسماء بدون قيم.

## ٣) Authentication

- Email + Password مفعّل افتراضيًا. **Confirm email** مفعّل: أي مستخدم جديد لازم يأكد بريده قبل الدخول.
- لتجربة سريعة على الديمو: Authentication → Providers → Email → اقفل "Confirm email" مؤقتًا.
- إعدادات إضافية مطلوبة قبل الإطلاق: Site URL = رابط الموقع، Redirect URLs = `https://<domain>/auth/callback`.

## ٤) Storage

- Bucket `uploads` (private) بيتعمل تلقائيًا من المخطط، بحد 20MB وأنواع الملفات المسموحة.
- المسار: `uploads/<user_id>/<file_uuid>.xlsx` — السياسات بتمنع أي مستخدم من قراءة ملف غير ملفه.
- التنزيل عبر **Signed URL** مؤقت (انتهاء 60 ثانية) من الخادم بمفتاح service_role.
- الحذف: بعد 30 يومًا من اكتمال التحليل أو فور طلب المستخدم (job يومي + حذف فوري).

## ٥) RLS

مفعّلة على كل الجداول. القواعد:
- المستخدم يقرأ صفوفه فقط (`auth.uid() = user_id`) — القراءة مش معتمدة على إخفاء عناصر الواجهة.
- الحذف مسموح للمالك على `reports` و`files` فقط.
- الكتابة على `orders`/`files`/`reports`/`analysis_jobs`/`site_settings` من الخادم بمفتاح `service_role` فقط (لا سياسة insert للعميل).
- الإدارة: `is_admin()` (security definer) — ولوحة الإدارة بتقرأ بمفتاح الخادم مع فحص صلاحية قبل كل طلب.

## ٦) اللي لسه في الكود (مش متعمل)

`src/lib/store.js` لسه JSON محلي. الخطوة الجاية: `src/lib/supabase.js` بنفس الواجهة (find/insert/update) + استبدال الجلسات بـSupabase Auth + نقل الملفات لـStorage + نفس منطق `billing`/`jobs` فوق الجداول الجديدة.
