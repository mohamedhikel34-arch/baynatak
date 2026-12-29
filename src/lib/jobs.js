'use strict';
/**
 * تشغيل التحليل كمهمة خلفية بحالات واضحة:
 * pending_payment → paid → analyzing (reading/analyzing/saving) → completed | failed
 * لا يُعلن النجاح قبل حفظ التقرير فعليًا، ولا يُخصم تحليل عند فشل النظام.
 * يعمل على الوضع المحلي وعلى Supabase بنفس المنطق (عبر lib/backend).
 */
const fs = require('fs');
const path = require('path');
const store = require('./store');
const backend = require('./backend');
const engine = require('../analysis/engine');
const { getDomain } = require('../analysis/domains');
const sbStore = require('./sb-store');

const running = new Set();

function reportTitle(order) {
  const d = getDomain(order.domain);
  const custom = order.domainLabel && order.domainLabel !== d.label ? ` — ${order.domainLabel}` : '';
  return `تقرير ${d.label}${custom}`;
}

async function loadUser(order) {
  if (backend.isSb()) {
    const { users } = sbStore;
    return users.byId(order.userId);
  }
  return store.load().users.find((u) => u.id === order.userId) || null;
}

async function startJobRow(order) {
  if (!backend.isSb()) return null;
  const row = await sbStore.jobs.create({ order_id: order.id, user_id: order.userId, status: 'queued' });
  return row.id;
}

async function patchJob(jobId, fields) {
  if (!jobId) return;
  try { await sbStore.jobs.patch(jobId, fields); } catch (_e) {}
}

function start(orderId) {
  if (running.has(orderId)) return { started: false, reason: 'already_running' };

  running.add(orderId);
  setImmediate(async () => {
    let order = null;
    let jobId = null;
    let consumed = false;
    let consumedType = 'credits';
    try {
      order = await backend.getOrder(orderId);
      if (!order) throw new Error('order not found');
      if (order.status === 'completed') { running.delete(orderId); return; }

      await backend.patchOrder(orderId, { status: 'analyzing', stage: 'reading', startedAt: new Date().toISOString(), errorCode: null, errorMessage: null });
      jobId = await startJobRow(order);
      await patchJob(jobId, { status: 'reading', started_at: new Date().toISOString(), attempts: (order.retries || 0) + 1 });

      const user = await loadUser(order);
      if (!user) throw Object.assign(new Error('user not found'), { code: 'USER_MISSING' });

      // ١) استحقاق — بيتخصم مرة واحدة لكل محاولة، والفشل بيرجّعه
      const ent = await backend.consumeEntitlement(user, orderId);
      consumed = true;
      consumedType = (ent && ent.type) || 'credits';
      await patchJob(jobId, { charged: true });

      // ٢) الملف الأصلي
      const rec = await backend.getFileRecord(order.fileId, user);
      if (!rec || rec.deletedAt) {
        throw Object.assign(new Error('الملف الأصلي غير متاح. ارفعه من جديد.'), { code: 'FILE_GONE' });
      }
      await backend.patchOrder(orderId, { stage: 'analyzing' });
      await patchJob(jobId, { status: 'analyzing' });
      const buffer = await backend.readFileBuffer(rec);

      // ٣) التحليل
      const result = await engine.analyze(buffer, rec.name, {
        domain: order.domain,
        domainLabel: order.domainLabel,
        mapping: order.mapping || {},
        excludeDuplicates: !!order.excludeDuplicates,
      });

      await backend.patchOrder(orderId, { stage: 'saving' });
      await patchJob(jobId, { status: 'saving' });

      // ٤) حفظ التقرير ثم إعلان الاكتمال
      const report = await backend.createReport({
        orderId,
        userId: order.userId,
        title: reportTitle(order),
        domain: order.domain,
        domainLabel: order.domainLabel || getDomain(order.domain).label,
        analysisType: 'تحليل ملف واحد',
        fileName: rec.name,
        fileSize: rec.size,
        fileId: rec.id,
        analyzedAt: new Date().toISOString(),
        excludeDuplicates: !!order.excludeDuplicates,
        rowCount: result.rowCount,
        usedRows: result.usedRows,
        headers: result.headers,
        mapping: result.mapping,
        summary: result.summary,
        findings: result.findings,
        warnings: result.warnings,
        methods: result.methods,
        kpiStatus: result.kpiStatus,
        notes: result.notes,
        sheetName: result.sheetName,
      });

      await backend.patchOrder(orderId, { status: 'completed', stage: 'done', reportId: report.id, completedAt: new Date().toISOString() });
      await patchJob(jobId, { status: 'completed', finished_at: new Date().toISOString(), charged: true });
      store.logEvent('analysis_completed', { orderId, reportId: report.id, rows: result.rowCount });
    } catch (err) {
      const code = (err && err.code) || 'ANALYSIS_FAILED';
      const safeMessage = code === 'FILE_GONE'
        ? 'الملف الأصلي اتحذف. ارفعه من جديد.'
        : code === 'NO_ENTITLEMENT'
          ? 'مفيش تحليلات متاحة في حسابك.'
          : 'تعذّر إكمال التحليل. لم يتم خصم التحليل، وتقدر تعيد المحاولة.';
      try {
        await backend.patchOrder(orderId, { status: 'failed', stage: 'error', errorCode: code, errorMessage: safeMessage, failedAt: new Date().toISOString() });
        await patchJob(jobId, { status: 'failed', error_code: code, error_message: safeMessage, finished_at: new Date().toISOString() });
      } catch (_e) {}
      // إرجاع الحق لو كان اتخصم — الفشل مايخصمش
      if (consumed) {
        try {
          const fresh = await backend.getOrder(orderId);
          const user2 = await loadUser(fresh || order);
          if (user2) await backend.refundEntitlement(user2, { ...(fresh || order), entitlementType: consumedType });
          await patchJob(jobId, { refunded: true, charged: false });
          store.logEvent('entitlement_refunded', { orderId, type: consumedType });
        } catch (e2) {
          console.error('[jobs] تعذّر إرجاع الاستحقاق:', e2 && e2.message);
        }
      }
      store.logEvent('analysis_failed', { orderId, code });
    } finally {
      running.delete(orderId);
    }
  });

  return { started: true };
}

async function retry(orderId, userId) {
  const order = await backend.getOrder(orderId);
  if (!order) return { ok: false, error: 'الطلب غير موجود.' };
  if (order.userId !== userId) return { ok: false, error: 'الطلب مش بتاع حسابك.' };
  if (order.status !== 'failed') return { ok: false, error: 'الطلب ليس في حالة فشل.' };
  const user = await loadUser(order);
  const rec = await backend.getFileRecord(order.fileId, user).catch(() => null);
  if (!rec || rec.deletedAt) return { ok: false, error: 'الملف الأصلي اتحذف. ارفع الملف من جديد.' };
  await backend.patchOrder(orderId, { status: 'paid', stage: 'queued', retries: (order.retries || 0) + 1 });
  start(orderId);
  return { ok: true };
}

/** تقرير المثال: يُحسب بمحرك التحليل نفسه على ملف تجريبي موسوم */
async function ensureExampleReport() {
  const cachePath = path.join(__dirname, '..', '..', 'data', 'example-report.json');
  if (fs.existsSync(cachePath)) {
    try { return JSON.parse(fs.readFileSync(cachePath, 'utf8')); } catch (_e) {}
  }
  const fixture = path.join(__dirname, '..', '..', 'tests', 'fixtures', '01-sales-clean.xlsx');
  if (!fs.existsSync(fixture)) return null;
  const buffer = fs.readFileSync(fixture);
  const result = await engine.analyze(buffer, 'بيانات-تجريبية-سوبرماركت.xlsx', { domain: 'supermarket' });
  const report = {
    id: 'example',
    isExample: true,
    title: 'تقرير سوبرماركت أو بقالة — بيانات تجريبية',
    domain: 'supermarket',
    domainLabel: 'سوبرماركت أو بقالة',
    analysisType: 'تحليل ملف واحد (مثال)',
    fileName: 'بيانات-تجريبية-سوبرماركت.xlsx',
    fileSize: buffer.length,
    analyzedAt: new Date().toISOString(),
    rowCount: result.rowCount,
    usedRows: result.usedRows,
    headers: result.headers,
    mapping: result.mapping,
    summary: result.summary,
    findings: result.findings,
    warnings: result.warnings,
    methods: result.methods,
    kpiStatus: result.kpiStatus,
    notes: [{ type: 'demo', text: 'دي بيانات تجريبية مصطنعة، مش بيانات عميل حقيقي. الأرقام محسوبة بمحرك التحليل نفسه على الملف التجريبي.' }],
  };
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(report), 'utf8');
  return report;
}

module.exports = { start, retry, ensureExampleReport, reportTitle };
