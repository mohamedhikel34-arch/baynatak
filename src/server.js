'use strict';
/**
 * بياناتك — خادم التطبيق
 * Node.js فقط بدون إطار عمل، عشان يشتغل على أي استضافة صغيرة.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const store = require('./lib/store');
const auth = require('./lib/auth');
const filesLib = require('./lib/files');
const jobs = require('./lib/jobs');
const pages = require('./routes/pages');
const api = require('./routes/api');
const { HttpError, sendHtml, sendJson, serveStatic, safeJoin, csrfOk, securityHeaders } = require('./lib/http');
const { layout: layoutFn } = require('./views/layout');

const ALL_ROUTES = [...pages.routes, ...api.routes];

function compile(pathPattern) {
  const keys = [];
  const re = new RegExp(
    '^' + pathPattern.replace(/\/:([A-Za-z0-9_]+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; }) + '/?$'
  );
  return { re, keys };
}
for (const r of ALL_ROUTES) Object.assign(r, compile(r.path));

function matchRoute(method, pathname) {
  for (const r of ALL_ROUTES) {
    if (r.method !== method) continue;
    const m = pathname.match(r.re);
    if (!m) continue;
    const params = {};
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    return { handler: r.handler, params };
  }
  return null;
}

function errorPage(ctx, status, message) {
  const body = `
<section class="section">
  <div class="wrap-narrow center">
    <div style="font-family:var(--font-head);font-size:4rem;color:var(--teal-600);line-height:1">${status}</div>
    <h1 style="margin-top:.5rem">${status === 404 ? 'الصفحة مش موجودة' : 'حصلت مشكلة'}</h1>
    <p class="muted">${message || ''}</p>
    <div class="row" style="justify-content:center">
      <a class="btn btn--primary" href="/">الرئيسية</a>
      <a class="btn btn--ghost" href="/upload">رفع ملف</a>
      <a class="btn btn--quiet" href="/support">الدعم</a>
    </div>
  </div>
</section>`;
  return layoutFn({
    title: status === 404 ? 'الصفحة مش موجودة' : 'خطأ',
    user: ctx.user, body, settings: ctx.settings, payStatus: ctx.payStatus,
  });
}

function basicAuthOk(header, password) {
  if (!header || !header.startsWith('Basic ')) return false;
  let decoded = '';
  try { decoded = Buffer.from(header.slice(6), 'base64').toString('utf8'); } catch (_e) { return false; }
  const supplied = decoded.includes(':') ? decoded.slice(decoded.indexOf(':') + 1) : decoded;
  const a = Buffer.from(String(supplied), 'utf8');
  const b = Buffer.from(String(password), 'utf8');
  return a.length === b.length && require('crypto').timingSafeEqual(a, b);
}

async function handle(req, res) {
  securityHeaders(res);
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);
  req.query = Object.fromEntries(url.searchParams.entries());

  // ملفات ثابتة
  if (pathname.startsWith('/assets/') || pathname.startsWith('/styles/') || pathname.startsWith('/js/')) {
    const target = safeJoin(config.publicDir, pathname);
    if (target && serveStatic(res, target, req)) return;
    return sendHtml(res, 404, 'not found');
  }
  if (pathname === '/favicon.ico') {
    const target = path.join(config.publicDir, 'assets', 'favicon.svg');
    if (serveStatic(res, target, req)) return;
    return sendHtml(res, 404, '');
  }

  // بوابة الوصول التجريبي: كلمة مرور واحدة للموقع كله (تتظبط من SITE_PASSWORD)
  if (config.sitePassword && pathname !== '/api/health') {
    if (!basicAuthOk(req.headers.authorization, config.sitePassword)) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="baynatak-demo", charset="UTF-8"', 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('الوصول محصور بدعوة. اكتب كلمة المرور للمتابعة.');
    }
  }

  if (!csrfOk(req)) {
    return sendJson(res, 403, { error: 'طلب غير موثوق (CSRF).' });
  }

  // حلّ المستخدم مرة واحدة لكل طلب (وضع Supabase) أو قراءة الجلسة المحلية
  try {
    const resolved = await auth.resolveUser(req);
    req._user = resolved.user;
    if (resolved.cookies && resolved.cookies.length) res.setHeader('Set-Cookie', resolved.cookies);
  } catch (_e) {
    req._user = null;
  }

  const ctx = pages.baseCtx(req);
  const route = matchRoute(req.method, pathname);
  if (!route) {
    if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'المسار غير موجود.' });
    return sendHtml(res, 404, errorPage(ctx, 404, 'الرابط اللي فتحته مش موجود.'));
  }
  try {
    await route.handler(req, res, route.params, ctx);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    if (pathname.startsWith('/api/')) {
      return sendJson(res, status, { error: err.message || 'خطأ غير متوقع.', code: err.code || null });
    }
    if (status === 401) return sendHtml(res, 401, errorPage(ctx, 401, 'محتاج تسجّل الدخول. <a href="/login">تسجيل الدخول</a>'));
    if (status === 403) return sendHtml(res, 403, errorPage(ctx, 403, err.message || 'مش مسموح لك بالصفحة دي.'));
    return sendHtml(res, status, errorPage(ctx, status, err.message || 'حصل خطأ غير متوقع.'));
  }
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    if (!res.headersSent) sendJson(res, 500, { error: 'خطأ في الخادم.' });
    else res.end();
  });
});

async function start() {
  store.load();
  auth.ensureSeedUsers();
  filesLib.cleanupExpired();
  jobs.ensureExampleReport().catch(() => {});
  setInterval(() => {
    try { filesLib.cleanupExpired(); } catch (_e) {}
  }, 60 * 60 * 1000).unref();

  if (pages.refreshSettings) await pages.refreshSettings();
  server.listen(config.port, config.host, () => {
    const db = store.load();
    const admin = config.supabaseBackend ? null : db.users.find((u) => u.isAdmin);
    const liveSettings = pages.settings() || db.settings;
    console.log(`بياناتك شغّال على http://${config.host}:${config.port}`);
    console.log(`وضع الدفع: ${config.paymentMode === 'paymob' ? 'Paymob (حقيقي)' : 'تجريبي — لا يتم خصم أي مبلغ'}`);
    const backend = config.supabaseBackend ? 'Supabase (Postgres + Auth)' : 'محلي JSON';
    console.log(`التخزين: ${backend} · حذف الملفات بعد ${liveSettings.retentionDays} يوم`);
    if (admin) console.log(`حساب الإدارة: ${admin.email}`);
  });
  return server;
}

if (require.main === module) start();

module.exports = { start, server };
