# نشر بياناتك

## أ) Render (الأسرع — نسخة عرض)

1. ارفع المشروع على GitHub (مستودع خاص مناسب).
2. Render → **New → Blueprint** → اختر المستودع → **Apply**. سيقرأ `render.yaml` ويبني `Dockerfile`.
3. بعد أول نشر: Render → الخدمة → **Environment** → انسخ قيم `SITE_PASSWORD` و`ADMIN_PASSWORD` (متولّدة)، واضبط `ADMIN_EMAIL`.
4. افتح اللينك: المتصفح هيطلب اسم مستخدم (أي حاجة) + `SITE_PASSWORD`.
5. سجّل دخول بالبريد/كلمة المرور بتاعة الإدارة من نفس الصفحة.

**حدود لازم تعرفها:** Free instance 512MB · بينام بعد 15 دقيقة بدون زيارات (أول طلب بعده ~دقيقة) · 750 ساعة/شهر · **القرص مؤقت** فالملفات وقاعدة JSON بتتصفّر مع كل نشر أو إعادة تشغيل · لا يمكن تركيب قرص دائم على الخطة المجانية.

## ب) Fly.io (لو عايز بيانات دائمة)

```bash
fly launch --no-deploy --dockerfile Dockerfile --name baynatak
fly volumes create data --size 1 --region fra
# في fly.toml: [mounts] source="data" destination="/data"  +  [env] DATA_DIR="/data" HOST="0.0.0.0" PORT="8080"
fly secrets set SITE_PASSWORD=... ADMIN_EMAIL=... ADMIN_PASSWORD=...
fly deploy
```
الـ1GB volume داخل حد الـ5 دولار الشهري المجاني، والماكينة 256MB كفاية لتطبيق زي ده.

## ج) قبل أول عميل يدفع

1. تخزين دائم: Supabase (Postgres + Storage خاص) — نفّذ `schema.sql`، وبعدها طبقة تخزين على Postgres بدل JSON.
2. Paymob بعد KYC → `PAYMENT_MODE=paymob` + 4 مفاتيح.
3. `SITE_PASSWORD` يتشال، وبدله حساب حقيقي لكل مستخدم.
4. مراجعة قانونية لصفحتي الخصوصية والشروط + بريد دعم رسمي.

## د) تشغيل محلي للإنتاج

```bash
npm run build
PORT=8080 NODE_ENV=production DATA_DIR=./data COOKIE_SECURE=0 SITE_PASSWORD=demo node dist/src/server.js
```
`COOKIE_SECURE=0` للتجربة على http محلي فقط؛ على أي استضافة HTTPS سيبه على الوضع الافتراضي (true).
