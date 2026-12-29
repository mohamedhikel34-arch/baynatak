'use strict';
/**
 * واجهة موحّدة للبيانات: الوضع المحلي (JSON) أو Supabase.
 * كل المسارات بتكلّم الدوال دي، والتبديل بمتغير بيئة DATA_BACKEND.
 */
const crypto = require('crypto');
const config = require('../config');
const store = require('./store');
const sb = require('./supabase');
const sbStore = require('./sb-store');
const localFiles = require('./files');
const billing = require('./billing');
const { HttpError } = require('./http');

const isSb = () => config.supabaseBackend === true;

/* ---------- الإعدادات ---------- */
async function getSettings() {
  if (isSb()) return sbStore.settings.get();
  return store.load().settings;
}

/* ---------- الملفات ---------- */
async function saveFile(buffer, { userId, filename, mime }) {
  if (!isSb()) {
    const rec = localFiles.saveUpload(buffer, { userId, filename, mime });
    return { id: rec.id, name: rec.originalName, size: rec.size, deleteAfter: rec.deleteAfter };
  }
  const ext = (filename.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const storagePath = `${userId}/${crypto.randomUUID()}.${ext}`;
  const contentType = mime || 'application/octet-stream';
  await sb.storage.upload('uploads', storagePath, buffer, contentType);
  const retention = Number((await sbStore.settings.get()).retentionDays || 30);
  const rec = await sbStore.files.create({
    user_id: userId,
    bucket: 'uploads',
    storage_path: storagePath,
    original_name: filename,
    mime: contentType,
    byte_size: buffer.length,
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    delete_after: new Date(Date.now() + retention * 86400000).toISOString(),
  });
  return { id: rec.id, name: rec.original_name, size: rec.byte_size, deleteAfter: rec.delete_after, storagePath };
}

async function getFileRecord(fileId, user) {
  if (!isSb()) {
    const f = localFiles.getOwnedFile(fileId, user);
    return { id: f.id, userId: f.userId, name: f.originalName, size: f.size, mime: f.mime, deletedAt: f.deletedAt, deleteAfter: f.deleteAfter };
  }
  const f = await sbStore.files.byId(fileId);
  if (!f) throw new HttpError(404, 'الملف غير موجود.');
  if (f.user_id !== user.id && !user.isAdmin) throw new HttpError(403, 'الملف ده مش بتاع حسابك.');
  return { id: f.id, userId: f.user_id, name: f.original_name, size: f.byte_size, mime: f.mime, deletedAt: f.deleted_at, deleteAfter: f.delete_after, storagePath: f.storage_path, bucket: f.bucket };
}

async function readFileBuffer(record) {
  if (!isSb()) {
    const f = localFiles.getFile(record.id);
    return localFiles.readBuffer(f);
  }
  if (record.deletedAt) throw new HttpError(410, 'الملف الأصلي اتحذف. تقدر ترفعه تاني.');
  const url = await sb.storage.signedUrl(record.bucket || 'uploads', record.storagePath, 120);
  const res = await fetch(url);
  if (!res.ok) throw new HttpError(410, 'تعذّر تنزيل الملف الأصلي. ارفعه من جديد.');
  return Buffer.from(await res.arrayBuffer());
}

async function deleteFile(fileId, { bySystem = false } = {}) {
  if (!isSb()) return localFiles.deleteFile(fileId, { bySystem });
  const f = await sbStore.files.byId(fileId);
  if (!f) return false;
  try { await sb.storage.remove(f.bucket || 'uploads', f.storage_path); } catch (_e) {}
  await sbStore.files.markDeleted(fileId, bySystem ? 'system' : 'user');
  return true;
}

/* ---------- الطلبات ---------- */
async function createOrder(order) {
  if (!isSb()) {
    store.update((d) => d.orders.push(order));
    return order;
  }
  const row = {
    user_id: order.userId,
    plan_id: order.planId,
    plan_label: order.planLabel,
    amount: order.amount,
    currency: order.currency || 'EGP',
    status: order.status,
    stage: order.stage || 'queued',
    payment_status: order.paymentStatus,
    payment_mode: order.paymentMode,
    file_id: order.fileId,
    domain: order.domain,
    domain_label: order.domainLabel,
    mapping: order.mapping || {},
    exclude_duplicates: !!order.excludeDuplicates,
  };
  const created = await sbStore.orders.create(row);
  return { ...order, id: created.id, createdAt: created.created_at };
}

async function getOrder(id) {
  if (!isSb()) return store.load().orders.find((o) => o.id === id) || null;
  const o = await sbStore.orders.byId(id);
  if (!o) return null;
  return {
    ...o,
    userId: o.user_id,
    planId: o.plan_id,
    planLabel: o.plan_label,
    paymentStatus: o.payment_status,
    paymentMode: o.payment_mode,
    fileId: o.file_id,
    fileName: (await sbStore.files.byId(o.file_id || ''))?.original_name || null,
    domainLabel: o.domain_label,
    excludeDuplicates: o.exclude_duplicates,
    reportId: o.report_id,
    errorMessage: o.error_message,
    createdAt: o.created_at,
  };
}

async function patchOrder(id, fields) {
  if (!isSb()) {
    store.update((d) => {
      const o = d.orders.find((x) => x.id === id);
      if (o) Object.assign(o, fields);
    });
    return;
  }
  const map = {
    status: 'status', stage: 'stage', paymentStatus: 'payment_status', paymentMode: 'payment_mode',
    paymentRef: 'payment_ref', providerOrderId: 'provider_order_id', reportId: 'report_id',
    errorCode: 'error_code', errorMessage: 'error_message', paidAt: 'paid_at', startedAt: 'started_at',
    completedAt: 'completed_at', failedAt: 'failed_at', retries: 'retries',
    // entitlement_* مش أعمدة في القاعدة: التتبع بيتم في analysis_jobs (charged/refunded)
  };
  const body = {};
  for (const [k, v] of Object.entries(fields)) if (map[k]) body[map[k]] = v;
  if (Object.keys(body).length) await sbStore.orders.patch(id, body);
}

async function listOrders(userId) {
  if (!isSb()) {
    return store.load().orders.filter((o) => o.userId === userId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }
  const rows = await sbStore.orders.byUser(userId);
  return rows.map((o) => ({
    ...o, userId: o.user_id, planLabel: o.plan_label, paymentStatus: o.payment_status,
    reportId: o.report_id, errorMessage: o.error_message, createdAt: o.created_at, failedAt: o.failed_at,
  }));
}

/* ---------- التقارير ---------- */
async function createReport(report) {
  if (!isSb()) {
    // لازم id — من غيره الطلب مايقدرش يشاور على التقرير
    const rec = {
      ...report,
      id: report.id || store.uid('rep'),
      analyzedAt: report.analyzedAt || new Date().toISOString(),
    };
    store.update((d) => d.reports.unshift(rec));
    return rec;
  }
  const row = {
    order_id: report.orderId,
    user_id: report.userId,
    title: report.title,
    domain: report.domain,
    domain_label: report.domainLabel,
    analysis_type: report.analysisType,
    file_name: report.fileName,
    file_size: report.fileSize,
    sheet_name: report.sheetName,
    row_count: report.rowCount,
    used_rows: report.usedRows,
    headers: report.headers,
    mapping: report.mapping,
    summary: report.summary,
    findings: report.findings,
    warnings: report.warnings,
    methods: report.methods,
    kpi_status: report.kpiStatus,
  };
  const created = await sbStore.reports.create(row);
  return { ...report, id: created.id, analyzedAt: created.analyzed_at };
}

async function getReport(id, user) {
  if (!isSb()) {
    const r = store.load().reports.find((x) => x.id === id);
    if (!r) throw new HttpError(404, 'التقرير غير موجود.');
    if (r.userId !== user.id && !user.isAdmin) throw new HttpError(403, 'التقرير مش بتاع حسابك.');
    return r;
  }
  const r = await sbStore.reports.byId(id);
  if (!r) throw new HttpError(404, 'التقرير غير موجود.');
  if (r.user_id !== user.id && !user.isAdmin) throw new HttpError(403, 'التقرير مش بتاع حسابك.');
  return {
    id: r.id,
    orderId: r.order_id,
    userId: r.user_id,
    title: r.title,
    domain: r.domain,
    domainLabel: r.domain_label,
    analysisType: r.analysis_type,
    fileName: r.file_name,
    fileSize: r.file_size,
    fileId: null,
    analyzedAt: r.analyzed_at,
    excludeDuplicates: false,
    rowCount: r.row_count,
    usedRows: r.used_rows,
    headers: r.headers,
    mapping: r.mapping,
    summary: r.summary,
    findings: r.findings,
    warnings: r.warnings,
    methods: r.methods,
    kpiStatus: r.kpi_status,
    notes: [],
    sheetName: r.sheet_name,
  };
}

async function listReports(userId) {
  if (!isSb()) return store.load().reports.filter((r) => r.userId === userId);
  const rows = await sbStore.reports.byUser(userId);
  return rows.map((r) => ({ ...r, userId: r.user_id, analyzedAt: r.analyzed_at, summary: r.summary }));
}

async function deleteReport(id, user) {
  if (!isSb()) {
    const db = store.load();
    const report = db.reports.find((r) => r.id === id);
    if (!report) throw new HttpError(404, 'التقرير غير موجود.');
    if (report.userId !== user.id && !user.isAdmin) throw new HttpError(403, 'التقرير مش بتاع حسابك.');
    if (report.fileId) await deleteFile(report.fileId);
    store.update((d) => { d.reports = d.reports.filter((r) => r.id !== id); });
    return;
  }
  const r = await sbStore.reports.byId(id);
  if (!r) throw new HttpError(404, 'التقرير غير موجود.');
  if (r.user_id !== user.id && !user.isAdmin) throw new HttpError(403, 'التقرير مش بتاع حسابك.');
  if (r.order_id) {
    const o = await sbStore.orders.byId(r.order_id);
    if (o && o.file_id) await deleteFile(o.file_id);
  }
  await sbStore.reports.remove(id);
}

/* ---------- مستخدمون / اشتراكات ---------- */
async function addCredits(userId, count = 1) {
  if (!isSb()) return billing.addSingleCredit(userId, count);
  const active = await sb.rest.select('subscriptions', { filters: { user_id: userId, status: 'active' }, limit: 1 });
  if (active.length) {
    await sb.rest.update('subscriptions', { id: active[0].id }, { credits: (active[0].credits || 0) + count });
  } else {
    await sb.rest.insert('subscriptions', { user_id: userId, plan: 'single', files_limit: 1, credits: count, status: 'active' });
  }
}

async function activateSubscription(userId, planId) {
  if (!isSb()) return billing.activateSubscription(userId, planId);
  const days = planId === 'yearly' ? 365 : 30;
  const limit = planId === 'yearly' ? 360 : 30;
  await sb.rest.update('subscriptions', { user_id: userId, status: 'active' }, { status: 'canceled' });
  await sb.rest.insert('subscriptions', {
    user_id: userId,
    plan: planId,
    status: 'active',
    files_limit: limit,
    files_used: 0,
    current_period_start: new Date().toISOString(),
    current_period_end: new Date(Date.now() + days * 86400000).toISOString(),
  });
}

async function consumeEntitlement(user, orderId) {
  if (billing.isOwner(user)) return { type: 'owner' }; // المالك مايتخصمش منه
  if (!isSb()) return billing.consume(user.id, orderId);
  const sub = user.subscription || {};
  if (sub.subscriptionId) {
    const rows = await sb.rest.select('subscriptions', { filters: { id: sub.subscriptionId }, limit: 1 });
    const row = rows[0];
    await sb.rest.update('subscriptions', { id: sub.subscriptionId }, { files_used: (row.files_used || 0) + 1 });

    return { type: 'subscription' };
  }
  const active = await sb.rest.select('subscriptions', { filters: { user_id: user.id, status: 'active' }, limit: 1 });
  if (active.length && (active[0].credits || 0) > 0) {
    await sb.rest.update('subscriptions', { id: active[0].id }, { credits: active[0].credits - 1 });

    return { type: 'credits' };
  }
  throw new HttpError(402, 'مفيش تحليلات متاحة في حسابك.', 'NO_ENTITLEMENT');
}

async function refundEntitlement(user, order) {
  if (billing.isOwner(user)) return { type: 'owner' };
  if (!isSb()) return billing.refund(user.id, order);
  const active = await sb.rest.select('subscriptions', { filters: { user_id: user.id, status: 'active' }, limit: 1 });
  if (!active.length) return;
  const row = active[0];
  if (order && order.entitlementType === 'subscription') {
    await sb.rest.update('subscriptions', { id: row.id }, { files_used: Math.max(0, (row.files_used || 0) - 1) });
  } else {
    await sb.rest.update('subscriptions', { id: row.id }, { credits: (row.credits || 0) + 1 });
  }

}

module.exports = {
  isSb,
  getSettings,
  saveFile, getFileRecord, readFileBuffer, deleteFile,
  createOrder, getOrder, patchOrder, listOrders,
  createReport, getReport, listReports, deleteReport,
  addCredits, activateSubscription, consumeEntitlement, refundEntitlement,
};
