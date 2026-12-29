'use strict';
const config = require('../config');
const store = require('../lib/store');
const auth = require('../lib/auth');
const billing = require('../lib/billing');
const filesLib = require('../lib/files');
const jobs = require('../lib/jobs');
const backend = require('../lib/backend');
const sbStore = require('../lib/sb-store');
const sb = require('../lib/supabase');
const payments = require('../payments');
const views = require('../views');
const { HttpError, sendHtml, sendJson, redirect, readBody, parseCookies, setCookie } = require('../lib/http');

let settingsCache = null;

function settings() {
  if (config.supabaseBackend) return settingsCache || store.load().settings;
  return store.load().settings;
}

// في وضع Supabase الإعدادات بتتحمّل من القاعدة مرة عند التشغيل وبعد أي تعديل من الإدارة
async function refreshSettings() {
  if (!config.supabaseBackend) return;
  try {
    settingsCache = await backend.getSettings();
  } catch (e) {
    console.error('[settings] تعذّر تحميل الإعدادات من Supabase:', e.message);
  }
}

function payStatus() {
  return payments.status();
}

function baseCtx(req) {
  const user = auth.currentUser(req);
  return { user, settings: settings(), payStatus: payStatus() };
}

function activeBusinessTypes() {
  return (settings().businessTypes || []).filter((t) => t.active !== false);
}

function requirePageUser(req, nextPath) {
  const user = auth.currentUser(req);
  if (!user) {
    const res = { __redirect: `/login?next=${encodeURIComponent(nextPath)}` };
    return { user: null, redirectTo: res.__redirect };
  }
  return { user };
}

function logAccess(userId, action, target) {
  if (config.supabaseBackend) { sbStore.access.log(userId, action, target); return; }
  store.logAccess(userId, action, target);
}

function parseForm(buf) {
  const text = buf.toString('utf8');
  const params = new URLSearchParams(text);
  const out = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

const routes = [];
const get = (p, h) => routes.push({ method: 'GET', path: p, handler: h });
const post = (p, h) => routes.push({ method: 'POST', path: p, handler: h });

/* ================= الصفحات العامة ================= */
get('/', (req, res, params, ctx) => sendHtml(res, 200, views.home(ctx)));
get('/pricing', (req, res, params, ctx) => sendHtml(res, 200, views.pricing(ctx)));
get('/faq', (req, res, params, ctx) => sendHtml(res, 200, views.faq(ctx)));
get('/privacy', (req, res, params, ctx) => sendHtml(res, 200, views.privacy(ctx)));
get('/terms', (req, res, params, ctx) => sendHtml(res, 200, views.terms(ctx)));
get('/support', (req, res, params, ctx) => sendHtml(res, 200, views.support(ctx)));
get('/example', async (req, res, params, ctx) => {
  const report = await jobs.ensureExampleReport();
  if (!report) return sendHtml(res, 500, '<p>تقرير المثال غير متاح.</p>');
  return sendHtml(res, 200, views.reportPage({ ...ctx, report, isExample: true }));
});

get('/login', (req, res, params, ctx) => {
  if (ctx.user) return redirect(res, '/account');
  const q = new URL(req.url, 'http://local');
  const tab = q.searchParams.get('tab') === 'signup' ? 'signup' : 'login';
  const next = q.searchParams.get('next') || '/upload';
  sendHtml(res, 200, views.login({ ...ctx, next, tab }));
});

get('/logout', (req, res) => {
  if (auth.supabaseMode()) auth.clearSupabaseCookies(res);
  else auth.destroySession(req, res);
  redirect(res, '/');
});

get('/upload', (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login?next=' + encodeURIComponent('/upload'));
  const plan = ['single', 'monthly', 'yearly'].includes(params.plan) ? params.plan : 'single';
  const ent = billing.entitlement(ctx.user);
  sendHtml(res, 200, views.upload({ ...ctx, businessTypes: activeBusinessTypes(), plan, entitlement: ent }));
});

get('/account', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login?next=' + encodeURIComponent('/account'));
  const orders = await backend.listOrders(ctx.user.id);
  const reports = await backend.listReports(ctx.user.id);
  sendHtml(res, 200, views.account({ ...ctx, orders, reports, entitlement: billing.entitlement(ctx.user) }));
});

/* ================= الدفع ================= */
get('/pay/:id', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login?next=' + encodeURIComponent(req.url));
  const order = await backend.getOrder(params.id);
  if (!order) throw new HttpError(404, 'الطلب غير موجود.');
  if (order.userId !== ctx.user.id && !ctx.user.isAdmin) throw new HttpError(403, 'الطلب مش بتاع حسابك.');
  if (order.paymentStatus === 'paid') return redirect(res, `/pay/${order.id}/result?status=success`);
  sendHtml(res, 200, views.payment({ ...ctx, order }));
});

post('/pay/:id/mock-confirm', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login');
  const order = await backend.getOrder(params.id);
  if (!order) throw new HttpError(404, 'الطلب غير موجود.');
  if (order.userId !== ctx.user.id) throw new HttpError(403, 'الطلب مش بتاع حسابك.');
  if (payments.mode() !== 'mock') throw new HttpError(400, 'الوضع التجريبي غير مفعّل.');
  await payments.markPaid(order.id, { mode: 'mock', ref: 'mock_' + Date.now() });
  jobs.start(order.id);
  redirect(res, `/pay/${order.id}/result?status=success`);
});

post('/pay/:id/cancel', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login');
  const order = await backend.getOrder(params.id);
  if (!order) throw new HttpError(404, 'الطلب غير موجود.');
  if (order.userId !== ctx.user.id) throw new HttpError(403, 'الطلب مش بتاع حسابك.');
  payments.markCanceled(order.id);
  redirect(res, `/pay/${order.id}/result?status=canceled`);
});

get('/pay/:id/result', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login');
  const order = await backend.getOrder(params.id);
  if (!order) throw new HttpError(404, 'الطلب غير موجود.');
  if (order.userId !== ctx.user.id && !ctx.user.isAdmin) throw new HttpError(403, 'الطلب مش بتاع حسابك.');
  const status = ['success', 'failed', 'canceled'].includes(params.status) ? params.status : order.paymentStatus === 'paid' ? 'success' : 'failed';
  sendHtml(res, 200, views.paymentResult({ ...ctx, order, status, reportId: order.reportId }));
});

get('/pay/:id/paymob', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login');
  const order = await backend.getOrder(params.id);
  if (!order) throw new HttpError(404, 'الطلب غير موجود.');
  if (order.userId !== ctx.user.id) throw new HttpError(403, 'الطلب مش بتاع حسابك.');
  if (!payments.status().paymobReady) throw new HttpError(503, 'بوابة Paymob غير مفعّلة على الخادم.');
  const start = await payments.start(order, ctx.user);
  redirect(res, start.redirect);
});

post('/api/payments/paymob/webhook', async (req, res) => {
  const raw = await readBody(req, 1024 * 1024);
  let payload;
  try { payload = JSON.parse(raw.toString('utf8')); } catch (_e) { return sendHtml(res, 400, 'bad json'); }
  const hmac = req.query && req.query.hmac ? req.query.hmac : (payload.hmac || '');
  const obj = payload.obj || payload;
  const paymob = require('../payments/paymob');
  if (!paymob.verifyHmac(obj, hmac)) {
    store.logEvent('paymob_bad_hmac', {});
    return sendHtml(res, 401, 'invalid hmac');
  }
  const merchantOrderId = obj.order && obj.order.merchant_order_id;
  const order = await backend.getOrder(merchantOrderId);
  if (!order) return sendHtml(res, 404, 'unknown order');
  if (obj.success === true) {
    await payments.markPaid(order.id, { mode: 'paymob', ref: String(obj.id || '') });
    jobs.start(order.id);
  } else {
    await payments.markFailed(order.id, 'فشل الدفع من المزود');
  }
  sendHtml(res, 200, 'ok');
});

get('/order/:id', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login');
  const order = await backend.getOrder(params.id);
  if (!order) throw new HttpError(404, 'الطلب غير موجود.');
  if (order.userId !== ctx.user.id && !ctx.user.isAdmin) throw new HttpError(403, 'الطلب مش بتاع حسابك.');
  sendHtml(res, 200, views.orderStatus({ ...ctx, order }));
});

post('/order/:id/retry', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login');
  const r = await jobs.retry(params.id, ctx.user.id);
  redirect(res, `/order/${params.id}` + (r.ok ? '' : '?error=1'));
});

/* ================= التقرير ================= */
get('/report/:id', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login?next=' + encodeURIComponent(req.url));
  const report = await backend.getReport(params.id, ctx.user);
  if (report.userId !== ctx.user.id && !ctx.user.isAdmin) {
    logAccess(ctx.user.id, 'report_forbidden', params.id);
    throw new HttpError(403, 'التقرير مش بتاع حسابك.');
  }
  logAccess(ctx.user.id, 'report_view', params.id);
  sendHtml(res, 200, views.reportPage({ ...ctx, report }));
});

post('/report/:id/delete', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login');
  await backend.deleteReport(params.id, ctx.user);
  logAccess(ctx.user.id, 'report_delete', params.id);
  redirect(res, '/account');
});

/* ================= الحساب ================= */

/* ================= استعادة كلمة المرور ================= */
function siteBase(req) {
  if (config.siteUrl) return config.siteUrl;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:4173').split(',')[0].trim();
  return `${proto}://${host}`;
}

get('/forgot-password', (req, res, params, ctx) => {
  if (ctx.user) return redirect(res, '/account');
  sendHtml(res, 200, views.forgot({ ...ctx }));
});

post('/forgot-password', async (req, res, params, ctx) => {
  const body = parseForm(await readBody(req, 32 * 1024));
  const email = String(body.email || '').trim();
  let error = null;
  try {
    await auth.requestPasswordReset(email, siteBase(req) + '/auth/callback');
  } catch (e) {
    // مفيش تسريب: لو الإيميل مش موجود أو الإرسال فشل، الرسالة تفضل عامة
    if (e.status && e.status >= 500) error = 'تعذّر إرسال اللينك دلوقتي. جرّب بعد شوية.';
  }
  sendHtml(res, 200, views.forgot({ ...ctx, sent: !error, error, email }));
});

get('/auth/callback', (req, res, params, ctx) => {
  sendHtml(res, 200, views.authCallback({ ...ctx }));
});

post('/auth/recovery', async (req, res) => {
  const raw = await readBody(req, 16 * 1024);
  let body = {};
  try { body = JSON.parse(raw.toString('utf8') || '{}'); } catch (_e) { body = {}; }
  try {
    const out = await auth.completeRecovery({ accessToken: body.access_token, refreshToken: body.refresh_token });
    res.setHeader('Set-Cookie', out.cookies);
    sendJson(res, 200, { ok: true });
  } catch (e) {
    sendJson(res, e.status || 400, { error: e.message || 'تعذّر التحقق من اللينك.' });
  }
});

get('/reset-password', (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/forgot-password');
  sendHtml(res, 200, views.resetPassword({ ...ctx }));
});

post('/reset-password', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/forgot-password');
  const body = parseForm(await readBody(req, 32 * 1024));
  const pw = String(body.password || '');
  if (pw !== String(body.confirm || '')) {
    return sendHtml(res, 400, views.resetPassword({ ...ctx, error: 'كلمتا المرور مش متطابقتين.' }));
  }
  if (pw.length < 8) {
    return sendHtml(res, 400, views.resetPassword({ ...ctx, error: 'كلمة المرور لازم 8 أحرف على الأقل.' }));
  }
  try {
    const cookies = parseCookies(req);
    const out = await auth.setNewPassword(cookies[auth.AT_COOKIE_NAME] || '', pw);
    res.setHeader('Set-Cookie', out.cookies);
    redirect(res, '/account?pw=1');
  } catch (e) {
    sendHtml(res, e.status || 400, views.resetPassword({ ...ctx, error: e.message || 'تعذّر تعيين كلمة المرور.' }));
  }
});

post('/login', async (req, res, params, ctx) => {
  const body = parseForm(await readBody(req, 64 * 1024));
  const email = String(body.email || '').trim().toLowerCase();
  const next = body.next && body.next.startsWith('/') ? body.next : '/upload';

  if (auth.supabaseMode()) {
    try {
      const { cookies } = await auth.signIn(email, body.password || '');
      res.setHeader('Set-Cookie', cookies);
      store.logEvent('login_supabase', {});
      return redirect(res, next);
    } catch (e) {
      return sendHtml(res, e.status || 401, views.login({ ...ctx, next, error: e.message || 'تعذّر تسجيل الدخول.', tab: 'login', values: { email } }));
    }
  }

  const user = auth.findUserByEmail(email);
  if (!user || !auth.verifyPassword(body.password || '', user.passwordHash)) {
    return sendHtml(res, 401, views.login({ ...ctx, next, error: 'البريد أو كلمة المرور غير صحيحة.', tab: 'login', values: { email } }));
  }
  if (user.status === 'suspended') {
    return sendHtml(res, 403, views.login({ ...ctx, next, error: 'الحساب موقوف. كلّم الدعم.', tab: 'login', values: { email } }));
  }
  const session = auth.createSession(user.id);
  res.setHeader('Set-Cookie', session.cookie);
  logAccess(user.id, 'login', email);
  redirect(res, next);
});

post('/signup', async (req, res, params, ctx) => {
  const body = parseForm(await readBody(req, 64 * 1024));
  const next = body.next && body.next.startsWith('/') ? body.next : '/upload';

  if (auth.supabaseMode()) {
    try {
      const { cookies } = await auth.signUp({ name: body.name, email: body.email, password: body.password });
      res.setHeader('Set-Cookie', cookies);
      return redirect(res, next);
    } catch (e) {
      return sendHtml(res, e.status || 400, views.login({ ...ctx, next, error: e.message || 'تعذّر إنشاء الحساب.', tab: 'signup', values: { email: body.email, name: body.name } }));
    }
  }

  try {
    const user = auth.createUser({ name: body.name, email: body.email, password: body.password });
    const session = auth.createSession(user.id);
    res.setHeader('Set-Cookie', session.cookie);
    logAccess(user.id, 'signup', user.email);
    redirect(res, next);
  } catch (e) {
    return sendHtml(res, 400, views.login({ ...ctx, next, error: e.message, tab: 'signup', values: { email: body.email, name: body.name } }));
  }
});

post('/support', async (req, res, params, ctx) => {
  const body = parseForm(await readBody(req, 128 * 1024));
  const orderId = String(body.orderId || '').trim();
  const email = String(body.email || '').trim();
  const message = String(body.message || '').trim();
  if (!orderId || !email || !message) {
    return sendHtml(res, 400, views.support({ ...ctx, error: 'اكتب رقم الطلب والبريد ووصف المشكلة.' }));
  }
  if (config.supabaseBackend) {
    const [t] = [await sbStore.tickets.create({
      user_id: ctx.user ? ctx.user.id : null, order_id: orderId || null, email: String(body.email || (ctx.user && ctx.user.email) || '').slice(0, 200),
      subject: String(body.subject || 'أخرى').slice(0, 200), message: message.slice(0, 4000), status: 'open',
    })];
    return sendHtml(res, 200, views.support({ ...ctx, sent: true, prefill: { ticketId: t && t.id } }));
  }
  const ticketId = store.uid('tkt');
  store.update((d) => {
    d.tickets.unshift({
      id: ticketId, orderId, email, subject: String(body.subject || 'أخرى'),
      message: message.slice(0, 4000), createdAt: new Date().toISOString(),
      userId: ctx.user ? ctx.user.id : null, status: 'open',
    });
  });
  store.logEvent('support_ticket', { ticketId, orderId });
  sendHtml(res, 200, views.support({ ...ctx, sent: true, prefill: { ticketId } }));
});

/* ================= الإدارة ================= */
async function adminCtxSb(ctx) {
  const [userRows, orderRows, ticketRows, faqRows, fileRows, accessRows] = await Promise.all([
    sbStore.users.list(),
    sbStore.orders.all(),
    sbStore.tickets.all(),
    sbStore.faqs.list(false),
    sb.rest.select('files', { order: 'created_at.desc', limit: 500 }),
    sbStore.access.recent(50),
  ]);
  const fileName = new Map(fileRows.map((f) => [f.id, f.original_name]));
  const orders = orderRows.map((o) => ({
    id: o.id, userId: o.user_id, fileName: fileName.get(o.file_id) || '—', domain: o.domain, domainLabel: o.domain_label,
    planLabel: o.plan_label, amount: Number(o.amount), currency: o.currency, status: o.status,
    paymentStatus: o.payment_status, paymentMode: o.payment_mode, createdAt: o.created_at,
    completedAt: o.completed_at, failedAt: o.failed_at, errorCode: o.error_code, errorMessage: o.error_message,
  }));
  const users = userRows.map((u) => sbStore.mapProfile(u, null));
  const tickets = ticketRows.map((t) => ({ id: t.id, orderId: t.order_id, email: t.email, subject: t.subject, message: t.message, createdAt: t.created_at, status: t.status }));
  const faqs = faqRows.map((f) => ({ id: f.id, q: f.question, a: f.answer, order: f.sort_order, active: f.active }));
  const access = accessRows.map((a) => ({ action: a.action, target: a.target, at: a.created_at, actorId: a.actor_id }));
  const st = settings();
  return {
    ...ctx,
    orders, tickets, faqs, users, access,
    businessTypes: st.businessTypes || [],
    failed: orders.filter((o) => o.status === 'failed'),
    stats: {
      users: users.length,
      admins: users.filter((u) => u.isAdmin).length,
      orders: orders.length,
      completed: orders.filter((o) => o.status === 'completed').length,
      failed: orders.filter((o) => o.status === 'failed').length,
      tickets: tickets.length,
      paidAmount: orders.filter((o) => o.paymentStatus === 'paid').reduce((s2, o) => s2 + (o.amount || 0), 0),
    },
  };
}

function adminCtx(ctx) {
  const db = store.load();
  const orders = db.orders.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return {
    ...ctx,
    orders,
    tickets: db.tickets,
    faqs: db.faqs,
    businessTypes: db.settings.businessTypes,
    failed: orders.filter((o) => o.status === 'failed'),
    access: db.access,
    users: db.users,
    stats: {
      users: db.users.length,
      admins: db.users.filter((u) => u.isAdmin).length,
      orders: orders.length,
      completed: orders.filter((o) => o.status === 'completed').length,
      failed: orders.filter((o) => o.status === 'failed').length,
      tickets: db.tickets.length,
      paidAmount: orders.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + (o.amount || 0), 0),
    },
  };
}

get('/admin', async (req, res, params, ctx) => {
  if (!ctx.user) return redirect(res, '/login?next=/admin');
  if (!ctx.user.isAdmin) throw new HttpError(403, 'الصفحة دي للمدير فقط.');
  const data = config.supabaseBackend ? await adminCtxSb(ctx) : adminCtx(ctx);
  sendHtml(res, 200, views.adminPage({ ...data, saved: req.url.includes('saved=1') || null }));
});

post('/admin/settings', async (req, res, params, ctx) => {
  if (!ctx.user || !ctx.user.isAdmin) throw new HttpError(403, 'غير مسموح.');
  const b = parseForm(await readBody(req, 64 * 1024));
  if (config.supabaseBackend) {
    const cur = await backend.getSettings();
    const p = cur.plans;
    if (b.singlePrice) p.single.price = Number(b.singlePrice);
    if (b.monthlyPrice) p.monthly.price = Number(b.monthlyPrice);
    if (b.yearlyPrice) { p.yearly.price = Number(b.yearlyPrice); p.yearly.monthlyEquivalent = Math.round(p.yearly.price / 12); p.yearly.savingVsMonthly = p.monthly.price * 12 - p.yearly.price; }
    if (b.monthlyFiles) p.monthly.filesPerPeriod = Number(b.monthlyFiles);
    await sbStore.settings.patch({
      plans: p,
      maxFileMb: b.maxFileMb ? Number(b.maxFileMb) : cur.maxFileMb,
      retentionDays: b.retentionDays ? Number(b.retentionDays) : cur.retentionDays,
    });
    await refreshSettings();
    logAccess(ctx.user.id, 'admin_settings', 'pricing');
    return redirect(res, '/admin?saved=1');
  }
  store.update((d) => {
    const p = d.settings.plans;
    if (b.singlePrice) p.single.price = Number(b.singlePrice);
    if (b.monthlyPrice) p.monthly.price = Number(b.monthlyPrice);
    if (b.yearlyPrice) { p.yearly.price = Number(b.yearlyPrice); p.yearly.monthlyEquivalent = Math.round(p.yearly.price / 12); p.yearly.savingVsMonthly = p.monthly.price * 12 - p.yearly.price; }
    if (b.monthlyFiles) p.monthly.filesPerPeriod = Number(b.monthlyFiles);
    if (b.maxFileMb) d.settings.maxFileMb = Number(b.maxFileMb);
    if (b.retentionDays) d.settings.retentionDays = Number(b.retentionDays);
  });
  logAccess(ctx.user.id, 'admin_settings', 'pricing');
  redirect(res, '/admin?saved=1');
});

post('/admin/texts', async (req, res, params, ctx) => {
  if (!ctx.user || !ctx.user.isAdmin) throw new HttpError(403, 'غير مسموح.');
  const b = parseForm(await readBody(req, 128 * 1024));
  if (config.supabaseBackend) {
    const cur = await backend.getSettings();
    const t = cur.siteTexts || {};
    await sbStore.settings.patch({
      siteTexts: {
        ...t,
        heroTitle: b.heroTitle || t.heroTitle,
        heroSubtitle: b.heroSubtitle || t.heroSubtitle,
        startingPriceNote: b.startingPriceNote || t.startingPriceNote,
      },
      supportEmail: b.supportEmail || '',
      supportPhone: b.supportPhone || '',
    });
    await refreshSettings();
    return redirect(res, '/admin?saved=1');
  }
  store.update((d) => {
    d.settings.siteTexts.heroTitle = b.heroTitle || d.settings.siteTexts.heroTitle;
    d.settings.siteTexts.heroSubtitle = b.heroSubtitle || d.settings.siteTexts.heroSubtitle;
    d.settings.siteTexts.startingPriceNote = b.startingPriceNote || d.settings.siteTexts.startingPriceNote;
    d.settings.supportEmail = b.supportEmail || '';
    d.settings.supportPhone = b.supportPhone || '';
  });
  redirect(res, '/admin?saved=1');
});

post('/admin/faqs', async (req, res, params, ctx) => {
  if (!ctx.user || !ctx.user.isAdmin) throw new HttpError(403, 'غير مسموح.');
  const b = parseForm(await readBody(req, 128 * 1024));
  if (config.supabaseBackend) {
    if (b.q && b.a) {
      const list = await sbStore.faqs.list(false);
      await sbStore.faqs.create({ question: b.q.slice(0, 300), answer: b.a.slice(0, 3000), sortOrder: list.length + 1 });
    }
    return redirect(res, '/admin?saved=1');
  }
  if (b.q && b.a) {
    store.update((d) => d.faqs.push({ id: store.uid('faq'), q: b.q.slice(0, 300), a: b.a.slice(0, 3000), order: d.faqs.length + 1 }));
  }
  redirect(res, '/admin?saved=1');
});

post('/admin/faqs/:id', async (req, res, params, ctx) => {
  if (!ctx.user || !ctx.user.isAdmin) throw new HttpError(403, 'غير مسموح.');
  const b = parseForm(await readBody(req, 128 * 1024));
  if (config.supabaseBackend) {
    const fields = {};
    if (b.q) fields.question = b.q.slice(0, 300);
    if (b.a) fields.answer = b.a.slice(0, 3000);
    if (Object.keys(fields).length) await sbStore.faqs.patch(params.id, fields);
    return redirect(res, '/admin?saved=1');
  }
  store.update((d) => {
    const f = d.faqs.find((x) => x.id === params.id);
    if (f) { f.q = (b.q || f.q).slice(0, 300); f.a = (b.a || f.a).slice(0, 3000); }
  });
  redirect(res, '/admin?saved=1');
});

post('/admin/faqs/:id/delete', async (req, res, params, ctx) => {
  if (!ctx.user || !ctx.user.isAdmin) throw new HttpError(403, 'غير مسموح.');
  if (config.supabaseBackend) {
    await sbStore.faqs.remove(params.id);
    return redirect(res, '/admin?saved=1');
  }
  store.update((d) => { d.faqs = d.faqs.filter((x) => x.id !== params.id); });
  redirect(res, '/admin?saved=1');
});

post('/admin/types', async (req, res, params, ctx) => {
  if (!ctx.user || !ctx.user.isAdmin) throw new HttpError(403, 'غير مسموح.');
  const b = parseForm(await readBody(req, 64 * 1024));
  if (config.supabaseBackend) {
    if (b.label) {
      const cur = await backend.getSettings();
      const types = (cur.businessTypes || []).concat([{ id: 'type_' + Math.random().toString(36).slice(2, 8), label: b.label.slice(0, 80), active: true }]);
      await sbStore.settings.patch({ businessTypes: types });
      await refreshSettings();
    }
    return redirect(res, '/admin?saved=1');
  }
  if (b.label) {
    store.update((d) => d.settings.businessTypes.push({ id: store.uid('type'), label: b.label.slice(0, 80), active: true }));
  }
  redirect(res, '/admin?saved=1');
});

post('/admin/types/:id/toggle', async (req, res, params, ctx) => {
  if (!ctx.user || !ctx.user.isAdmin) throw new HttpError(403, 'غير مسموح.');
  if (config.supabaseBackend) {
    const cur = await backend.getSettings();
    const types = (cur.businessTypes || []).map((t) => (t.id === params.id ? { ...t, active: !t.active } : t));
    await sbStore.settings.patch({ businessTypes: types });
    await refreshSettings();
    return redirect(res, '/admin?saved=1');
  }
  store.update((d) => {
    const t = d.settings.businessTypes.find((x) => x.id === params.id);
    if (t) t.active = !t.active;
  });
  redirect(res, '/admin?saved=1');
});

post('/admin/users/:id/toggle', async (req, res, params, ctx) => {
  if (!ctx.user || !ctx.user.isAdmin) throw new HttpError(403, 'غير مسموح.');
  if (config.supabaseBackend) {
    const u = await sbStore.users.byId(params.id);
    if (u && !u.isAdmin) await sbStore.users.setStatus(params.id, u.status === 'suspended' ? 'active' : 'suspended');
    logAccess(ctx.user.id, 'admin_user_toggle', params.id);
    return redirect(res, '/admin?saved=1');
  }
  store.update((d) => {
    const u = d.users.find((x) => x.id === params.id);
    if (u && !u.isAdmin) u.status = u.status === 'suspended' ? 'active' : 'suspended';
  });
  logAccess(ctx.user.id, 'admin_user_toggle', params.id);
  redirect(res, '/admin?saved=1');
});

post('/admin/orders/:id/status', async (req, res, params, ctx) => {
  if (!ctx.user || !ctx.user.isAdmin) throw new HttpError(403, 'غير مسموح.');
  const b = parseForm(await readBody(req, 64 * 1024));
  if (config.supabaseBackend) {
    if (b.status) await sbStore.orders.patch(params.id, { status: String(b.status).slice(0, 30) });
    logAccess(ctx.user.id, 'admin_order_status', params.id);
    return redirect(res, '/admin?saved=1');
  }
  store.update((d) => {
    const o = d.orders.find((x) => x.id === params.id);
    if (o && b.status) o.status = String(b.status).slice(0, 30);
  });
  logAccess(ctx.user.id, 'admin_order_status', params.id);
  redirect(res, '/admin?saved=1');
});

module.exports = { routes, settings, refreshSettings, payStatus, baseCtx };
