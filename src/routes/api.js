'use strict';
const path = require('path');
const store = require('../lib/store');
const auth = require('../lib/auth');
const billing = require('../lib/billing');
const filesLib = require('../lib/files');
const backend = require('../lib/backend');
const jobs = require('../lib/jobs');
const payments = require('../payments');
const engine = require('../analysis/engine');
const { HttpError, sendJson, readBody, readJson } = require('../lib/http');
const { getDomain } = require('../analysis/domains');

const ALLOWED_EXT = ['.xlsx', '.xls', '.csv'];

const routes = [];
const get = (p, h) => routes.push({ method: 'GET', path: p, handler: h });
const post = (p, h) => routes.push({ method: 'POST', path: p, handler: h });

function maxBytes() {
  return Number(store.load().settings.maxFileMb || 20) * 1024 * 1024;
}

post('/api/inspect', async (req, res, params, ctx) => {
  const user = auth.currentUser(req);
  if (!user) throw new HttpError(401, 'سجّل الدخول الأول عشان ترفع ملف.');
  let filename = '';
  try {
    filename = decodeURIComponent(req.headers['x-filename'] || '');
  } catch (_e) {
    filename = '';
  }
  filename = path.basename(filename).replace(/[\\/:*?"<>|]/g, '_').slice(0, 160);
  if (!filename) throw new HttpError(400, 'مفيش اسم ملف في الطلب.');
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXT.includes(ext)) throw new HttpError(415, 'نوع الملف غير مدعوم. المسموح: XLSX أو XLS أو CSV.', 'UNSUPPORTED_TYPE');

  const domainId = String(req.headers['x-domain'] || 'other').slice(0, 40);
  const buffer = await readBody(req, maxBytes());
  if (!buffer.length) throw new HttpError(400, 'الملف فاضي.');

  let inspection;
  try {
    inspection = await engine.inspect(buffer, filename, domainId);
  } catch (e) {
    const code = e.code || 'INSPECT_FAILED';
    store.logEvent('inspect_failed', { code });
    // رسالة عربية دائمًا — مفيش تفاصيل تقنية للمستخدم
    const friendly = /[\u0600-\u06FF]/.test(String(e.message || ''))
      ? e.message
      : 'الملف مش مقروء. جرّب تحفظه بصيغة XLSX أو CSV تاني وارفعه.';
    throw new HttpError(422, friendly, code);
  }

  const rec = await backend.saveFile(buffer, { userId: user.id, filename, mime: req.headers['content-type'] });
  store.logEvent('file_uploaded', { fileId: rec.id, size: rec.size });

  sendJson(res, 200, {
    fileId: rec.id,
    fileName: rec.name,
    fileSize: rec.size,
    fileSizeText: filesLib.humanSize(rec.size),
    domain: domainId,
    inspection,
  });
});

post('/api/checkout', async (req, res, params, ctx) => {
  const user = auth.currentUser(req);
  if (!user) throw new HttpError(401, 'سجّل الدخول الأول.');
  const body = await readJson(req, 256 * 1024);
  const fileRec = await backend.getFileRecord(body.fileId, user);
  if (fileRec.deletedAt) throw new HttpError(410, 'الملف اتحذف. ارفعه من جديد.');
  const planId = ['single', 'monthly', 'yearly'].includes(body.plan) ? body.plan : 'single';
  const plan = billing.plan(planId);
  if (!plan) throw new HttpError(400, 'الباقة غير معروفة.');
  const domain = String(body.domain || 'other').slice(0, 40);
  const domainLabel = body.domainLabel ? String(body.domainLabel).slice(0, 80) : null;
  const mapping = body.mapping && typeof body.mapping === 'object' ? body.mapping : {};

  // تحقق من أن الملف قابل للتحليل فعلًا
  const buf = await backend.readFileBuffer(fileRec);
  const inspection = await engine.inspect(buf, fileRec.name, domain);
  if (!inspection.enoughToAnalyze) {
    throw new HttpError(422, 'الملف مش كافي للتحليل: مفيش أعمدة رقمية أو تاريخ يمكن استخدامها. مش هيتخصم أي مبلغ.', 'INSUFFICIENT_DATA');
  }

  const ent = billing.entitlement(user);
  const coveredByPlan = planId === 'single' && ent.allowed;
  let orderId = store.uid('ord');
  const order = {
    id: orderId,
    userId: user.id,
    planId,
    planLabel: plan.label,
    amount: coveredByPlan ? 0 : plan.price,
    currency: plan.currency || 'EGP',
    status: coveredByPlan ? 'paid' : 'pending_payment',
    paymentStatus: coveredByPlan ? 'paid' : 'unpaid',
    paymentMode: coveredByPlan ? 'entitlement' : payments.mode(),
    stage: 'queued',
    fileId: fileRec.id,
    fileName: fileRec.name,
    fileSize: fileRec.size,
    domain,
    domainLabel: domainLabel || getDomain(domain).label,
    mapping,
    excludeDuplicates: !!body.excludeDuplicates,
    createdAt: new Date().toISOString(),
    paidAt: coveredByPlan ? new Date().toISOString() : null,
    entitlementConsumed: false,
    entitlementRefunded: false,
    retries: 0,
  };
  const savedOrder = await backend.createOrder(order);
  orderId = savedOrder.id || orderId; // في Supabase الـid uuid من القاعدة
  order.id = orderId;
  store.logEvent('order_created', { orderId, planId, coveredByPlan });

  if (coveredByPlan) {
    jobs.start(orderId);
    return sendJson(res, 200, { orderId, redirect: `/order/${orderId}`, coveredByPlan: true });
  }

  const started = await payments.start(order, user);
  sendJson(res, 200, { orderId, redirect: started.redirect, mode: started.mode, coveredByPlan: false });
});

get('/api/orders/:id', async (req, res, params) => {
  const user = auth.currentUser(req);
  if (!user) throw new HttpError(401, 'سجّل الدخول.');
  const order = await backend.getOrder(params.id);
  if (!order) throw new HttpError(404, 'الطلب غير موجود.');
  if (order.userId !== user.id && !user.isAdmin) throw new HttpError(403, 'الطلب مش بتاع حسابك.');
  sendJson(res, 200, {
    id: order.id,
    status: order.status,
    stage: order.stage,
    paymentStatus: order.paymentStatus,
    reportId: order.reportId || null,
    errorMessage: order.status === 'failed' ? order.errorMessage : null,
  });
});

get('/api/me', (req, res) => {
  const user = auth.currentUser(req);
  if (!user) return sendJson(res, 200, { user: null });
  sendJson(res, 200, { user: auth.publicUser(user), entitlement: billing.entitlement(user) });
});

get('/api/health', (req, res) => {
  sendJson(res, 200, {
    ok: true,
    payment: payments.status().mode,
    paymobReady: payments.status().paymobReady,
    // الوضع الحقيقي للتخزين (مش ثابت) — عشان الفحص يبان بصراحة
    storage: require('../config').supabaseBackend ? 'supabase' : 'local-json',
    backend: require('../config').dataBackend,
    supabaseConfigured: require('../config').supabaseEnabled,
    time: new Date().toISOString(),
  });
});

module.exports = { routes };
