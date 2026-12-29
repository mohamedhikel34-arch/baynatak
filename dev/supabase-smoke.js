'use strict';
/**
 * اختبار حقيقي على مشروع Supabase: Auth + trigger البروفايل + الجداول + Storage + RLS.
 * التشغيل: node dev/supabase-smoke.js
 * بيستخدم متغيرات .env، وبيحذف بيانات الاختبار في الآخر.
 */
const fs = require('fs');
const path = require('path');

// تحميل .env يدويًا (بدون مكتبات)
(function loadEnv() {
  const p = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
})();

const config = require('../src/config');
const sb = require('../src/lib/supabase');

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
}

(async () => {
  if (!sb.enabled()) {
    record('إعداد Supabase', false, 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY مش موجودين في .env');
    process.exit(1);
  }

  const stamp = Date.now();
  const email = `smoke+${stamp}@baynatak.test`;
  const password = 'Smoke!' + Math.random().toString(36).slice(2, 12) + '9';
  let userId = null;
  let orderId = null;
  let filePath = null;

  try {
    // 1) الإعدادات المقروءة من القاعدة
    const h = await sb.health();
    record('قراءة site_settings بمفتاح الخدمة', h.ok && !!h.settings, h.settings ? `maxFileMb=${h.settings.max_file_mb}` : 'لا صف');

    // 2) إنشاء مستخدم في Supabase Auth
    const user = await sb.auth.createUser({ email, password, emailConfirm: true, fullName: 'حساب اختبار' });
    userId = user.id;
    record('إنشاء مستخدم في Auth', !!userId, `id=${userId.slice(0, 8)}…`);

    // 3) trigger إنشاء البروفايل
    await new Promise((r) => setTimeout(r, 800));
    const profiles = await sb.rest.select('profiles', { filters: { id: userId } });
    record('trigger أنشأ صف البروفايل', profiles.length === 1, profiles[0] ? `email=${profiles[0].email}` : 'مفيش صف');

    // 4) تسجيل دخول حقيقي بالمستخدم (كلمة المرور)
    const session = await sb.auth.signInWithPassword({ email, password });
    record('تسجيل الدخول بكلمة المرور', !!session.access_token, `token=${String(session.access_token).slice(0, 12)}…`);

    // 5) قراءة البروفايل بتوكن المستخدم (RLS: صفّه فقط)
    const ownRes = await fetch(config.supabase.url + '/rest/v1/profiles?select=id,email', {
      headers: { apikey: config.supabase.anonKey, Authorization: `Bearer ${session.access_token}` },
    });
    const own = await ownRes.json();
    record('RLS: المستخدم يقرأ صفّه بتوكنه', ownRes.ok && Array.isArray(own) && own.length === 1 && own[0].id === userId, `rows=${Array.isArray(own) ? own.length : '?'}`);

    // 6) طلب (order) + قراءته
    const [order] = await sb.rest.insert('orders', {
      user_id: userId,
      plan_id: 'single',
      plan_label: 'تحليل ملف واحد',
      amount: 420,
      domain: 'supermarket',
      domain_label: 'سوبرماركت أو بقالة',
      status: 'pending_payment',
      payment_status: 'unpaid',
    });
    orderId = order.id;
    record('إنشاء طلب في الجدول', !!orderId, `amount=${order.amount} ${order.currency}`);

    // 7) تحديث حالة الطلب (paid → analyzing) وقراءة updated_at
    await new Promise((r) => setTimeout(r, 400));
    const [updated] = await sb.rest.update('orders', { id: orderId }, { status: 'paid', payment_status: 'paid', paid_at: new Date().toISOString() });
    record('تحديث حالة الطلب + updated_at تلقائي', updated.status === 'paid' && !!updated.updated_at, `updated_at=${String(updated.updated_at).slice(0, 19)}`);

    // 8) رفع ملف في bucket خاص
    filePath = `${userId}/smoke-${stamp}.csv`;
    await sb.storage.upload('uploads', filePath, Buffer.from('product,qty\nتجربة,3\n', 'utf8'), 'text/csv');
    record('رفع ملف إلى Storage (bucket خاص)', true, filePath.replace(userId, '<uid>'));

    // 9) رابط موقّع مؤقت + تنزيله
    const url = await sb.storage.signedUrl('uploads', filePath, 60);
    const dl = await fetch(url);
    const body = await dl.text();
    record('تنزيل الملف برابط موقّع', dl.ok && body.includes('تجربة'), `bytes=${body.length}`);

    // 10) الوصول غير المصرّح: مفتاح anon بدون توكن
    const anonRes = await fetch(config.supabase.url + '/rest/v1/orders?select=id&limit=1', {
      headers: { apikey: config.supabase.anonKey },
    });
    record('anon لا يقرأ الطلبات', anonRes.status === 401 || anonRes.status === 403, `status=${anonRes.status}`);

    // 11) مستخدم تاني لا يقرأ طلب المستخدم الأول (RLS)
    const otherEmail = `smoke2+${stamp}@baynatak.test`;
    const other = await sb.auth.createUser({ email: otherEmail, password, emailConfirm: true });
    const otherSession = await sb.auth.signInWithPassword({ email: otherEmail, password });
    const crossRes = await fetch(config.supabase.url + `/rest/v1/orders?select=id&id=eq.${orderId}`, {
      headers: { apikey: config.supabase.anonKey, Authorization: `Bearer ${otherSession.access_token}` },
    });
    const cross = await crossRes.json();
    record('مستخدم آخر لا يرى طلب غيره', crossRes.ok && Array.isArray(cross) && cross.length === 0, `rows=${Array.isArray(cross) ? cross.length : crossRes.status}`);

    // تنظيف
    await sb.auth.deleteUser(other.id);
    await sb.storage.remove('uploads', filePath);
    await sb.rest.remove('orders', { id: orderId });
    await sb.auth.deleteUser(userId);
    record('تنظيف بيانات الاختبار', true, 'user + order + file اتحذفوا');

    const failed = results.filter((r) => !r.ok).length;
    console.log(`\nالنتيجة: ${results.length - failed}/${results.length} نجح`);
    fs.writeFileSync(path.join(__dirname, '..', 'tests', 'supabase-smoke.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
    process.exit(failed ? 1 : 0);
  } catch (e) {
    record('تشغيل الاختبار', false, e.message.slice(0, 200));
    try {
      if (filePath) await sb.storage.remove('uploads', filePath);
      if (orderId) await sb.rest.remove('orders', { id: orderId });
      if (userId) await sb.auth.deleteUser(userId);
    } catch (_e) {}
    fs.writeFileSync(path.join(__dirname, '..', 'tests', 'supabase-smoke.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
    process.exit(1);
  }
})();
