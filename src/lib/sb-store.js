'use strict';
/**
 * مستودعات البيانات على Supabase — نفس الشكل اللي المسارات بتستخدمه.
 * تُستخدم فقط لما DATA_BACKEND=supabase؛ الوضع المحلي (JSON) بيفضل زي ما هو.
 */
const sb = require('./supabase');
const { HttpError } = require('./http');

/* ---------- الحسابات ---------- */
function mapProfile(p, sub) {
  if (!p) return null;
  return {
    id: p.id,
    name: p.full_name || (p.email || '').split('@')[0],
    email: p.email,
    isAdmin: !!p.is_admin,
    status: p.status,
    createdAt: p.created_at,
    subscription: {
      plan: sub ? sub.plan : null,
      credits: sub ? sub.credits || 0 : 0,
      usedThisPeriod: sub ? sub.files_used || 0 : 0,
      expiresAt: sub ? sub.current_period_end : null,
      periodStart: sub ? sub.current_period_start : null,
      // رصيد التحليل الواحد مش اشتراك: مايتحسبش subscriptionId عشان الاستهلاك يخصم من الكريدت
      subscriptionId: sub && sub.plan && sub.plan !== 'single' ? sub.id : null,
      filesLimit: sub ? sub.files_limit : 0,
    },
  };
}

const users = {
  async byId(id) {
    const rows = await sb.rest.select('profiles', { filters: { id }, limit: 1 });
    if (!rows.length) return null;
    const subs = await sb.rest.select('subscriptions', {
      filters: { user_id: id, status: 'active' },
      order: 'created_at.desc',
      limit: 1,
    });
    return mapProfile(rows[0], subs[0] || null);
  },
  async byEmail(email) {
    const rows = await sb.rest.select('profiles', { filters: { email: String(email).toLowerCase() }, limit: 1 });
    if (!rows.length) return null;
    return users.byId(rows[0].id);
  },
  async setStatus(id, status) {
    return sb.rest.update('profiles', { id }, { status });
  },
  async list() {
    return sb.rest.select('profiles', { order: 'created_at.desc', limit: 200 });
  },
};

/* ---------- الملفات ---------- */
const files = {
  async create(row) {
    const [rec] = await sb.rest.insert('files', row);
    return rec;
  },
  async byId(id) {
    const rows = await sb.rest.select('files', { filters: { id }, limit: 1 });
    return rows[0] || null;
  },
  async markDeleted(id, by = 'user') {
    return sb.rest.update('files', { id }, { deleted_at: new Date().toISOString() });
  },
  async listForUser(userId) {
    return sb.rest.select('files', { filters: { user_id: userId }, order: 'created_at.desc', limit: 100 });
  },
  async expired() {
    const now = new Date().toISOString();
    return sb.rest.select('files', { filters: { deleted_at: 'is.null' }, order: 'delete_after.asc', limit: 200 })
      .then((rows) => rows.filter((r) => r.delete_after <= now));
  },
};

/* ---------- الطلبات ---------- */
const orders = {
  async create(row) {
    const [o] = await sb.rest.insert('orders', row);
    return o;
  },
  async byId(id) {
    const rows = await sb.rest.select('orders', { filters: { id }, limit: 1 });
    return rows[0] || null;
  },
  async byUser(userId) {
    return sb.rest.select('orders', { filters: { user_id: userId }, order: 'created_at.desc', limit: 100 });
  },
  async all() {
    return sb.rest.select('orders', { order: 'created_at.desc', limit: 200 });
  },
  async patch(id, fields) {
    const [o] = await sb.rest.update('orders', { id }, fields);
    return o;
  },
};

/* ---------- مهام التحليل ---------- */
const jobs = {
  async create(row) {
    const [j] = await sb.rest.insert('analysis_jobs', row);
    return j;
  },
  async patch(id, fields) {
    const [j] = await sb.rest.update('analysis_jobs', { id }, fields);
    return j;
  },
  async forOrder(orderId) {
    const rows = await sb.rest.select('analysis_jobs', { filters: { order_id: orderId }, order: 'created_at.desc', limit: 1 });
    return rows[0] || null;
  },
};

/* ---------- التقارير ---------- */
const reports = {
  async create(row) {
    const [r] = await sb.rest.insert('reports', row);
    return r;
  },
  async byId(id) {
    const rows = await sb.rest.select('reports', { filters: { id }, limit: 1 });
    return rows[0] || null;
  },
  async byUser(userId) {
    return sb.rest.select('reports', { filters: { user_id: userId }, order: 'analyzed_at.desc', limit: 100 });
  },
  async remove(id) {
    return sb.rest.remove('reports', { id });
  },
};

/* ---------- إعدادات/أسئلة/تذاكر/سجل ---------- */
const settings = {
  async get() {
    const rows = await sb.rest.select('site_settings', { filters: { id: 1 }, limit: 1 });
    const s = rows[0];
    if (!s) throw new HttpError(500, 'إعدادات الموقع غير موجودة في القاعدة.');
    return {
      plans: s.plans,
      siteTexts: s.site_texts,
      businessTypes: s.business_types,
      maxFileMb: s.max_file_mb,
      retentionDays: s.retention_days,
      supportEmail: s.support_email || '',
      supportPhone: s.support_phone || '',
      legalName: '',
    };
  },
  async patch(fields) {
    const map = { plans: 'plans', siteTexts: 'site_texts', businessTypes: 'business_types', maxFileMb: 'max_file_mb', retentionDays: 'retention_days', supportEmail: 'support_email', supportPhone: 'support_phone' };
    const body = {};
    for (const [k, v] of Object.entries(fields)) if (map[k]) body[map[k]] = v;
    return sb.rest.update('site_settings', { id: 1 }, body);
  },
};

const faqs = {
  async list(onlyActive = true) {
    const rows = await sb.rest.select('faqs', { order: 'sort_order.asc', limit: 100 });
    return rows.filter((f) => (onlyActive ? f.active : true));
  },
  async create({ question, answer, sortOrder = 0 }) {
    const [f] = await sb.rest.insert('faqs', { question, answer, sort_order: sortOrder });
    return f;
  },
  async patch(id, fields) {
    const [f] = await sb.rest.update('faqs', { id }, fields);
    return f;
  },
  async remove(id) {
    return sb.rest.remove('faqs', { id });
  },
};

const tickets = {
  async create(row) {
    const [t] = await sb.rest.insert('support_tickets', row);
    return t;
  },
  async all() {
    return sb.rest.select('support_tickets', { order: 'created_at.desc', limit: 200 });
  },
};

const access = {
  async log(actorId, action, target) {
    try {
      await sb.rest.insert('access_log', { actor_id: actorId, action, target: target || null });
    } catch (_e) { /* السجل مش حرج */ }
  },
  async recent(limit = 20) {
    return sb.rest.select('access_log', { order: 'created_at.desc', limit });
  },
};

module.exports = { users, files, orders, jobs, reports, settings, faqs, tickets, access, mapProfile };
