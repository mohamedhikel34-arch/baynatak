'use strict';
/**
 * الباقات والاستحقاقات: تحويل طلب مدفوع إلى تحليل مسموح، وإرجاع الحق عند فشل النظام.
 */
const store = require('./store');
const { HttpError } = require('./http');

function plans() {
  return store.load().settings.plans;
}

function plan(id) {
  return plans()[id] || null;
}

function userPlan(user) {
  const sub = user.subscription || {};
  if (sub.plan && sub.expiresAt && new Date(sub.expiresAt).getTime() > Date.now()) return plan(sub.plan);
  if (sub.credits > 0) return { id: 'single', label: 'تحليل ملف واحد', price: plans().single.price, currency: 'EGP', files: 1, period: 'once' };
  return null;
}

function isOwner(user) {
  const email = String((user && user.email) || '').trim().toLowerCase();
  const owners = (require('../config').ownerEmails || []);
  return !!(user && (user.isAdmin || owners.includes(email)));
}

function entitlement(user) {
  if (isOwner(user)) {
    // حساب المالك: غير محدود — مفيش دفع ومفيش سقف
    return { type: 'owner', planId: 'owner', planLabel: 'مالك — غير محدود', remaining: '∞', used: 0, limit: null, expiresAt: null, allowed: true, unlimited: true, reason: null };
  }
  const sub = user.subscription || { credits: 0 };
  const now = Date.now();
  const activeSub = sub.plan && sub.expiresAt && new Date(sub.expiresAt).getTime() > now ? plan(sub.plan) : null;
  if (activeSub) {
    const used = sub.usedThisPeriod || 0;
    const limit = activeSub.filesPerPeriod;
    return {
      type: 'subscription',
      planId: activeSub.id,
      planLabel: activeSub.label,
      remaining: Math.max(0, limit - used),
      used,
      limit,
      expiresAt: sub.expiresAt,
      allowed: used < limit,
      reason: used < limit ? null : 'وصلت لحد الملفات في الباقة الحالية.',
    };
  }
  const credits = sub.credits || 0;
  return {
    type: 'credits',
    planId: 'single',
    planLabel: 'تحليل ملف واحد',
    remaining: credits,
    used: 0,
    limit: credits,
    expiresAt: null,
    allowed: credits > 0,
    reason: credits > 0 ? null : 'محتاج تشتري تحليل ملف واحد الأول.',
  };
}

function assertCanAnalyze(user) {
  const e = entitlement(user);
  if (!e.allowed) throw new HttpError(402, e.reason || 'مفيش تحليلات متاحة في حسابك.', 'NO_ENTITLEMENT');
  return e;
}

/** يسحب استحقاقًا واحدًا ويحتفظ برقم العملية لإرجاعه لو فشل التحليل */
function consume(userId, orderId) {
  const u = store.load().users.find((x) => x.id === userId);
  if (isOwner(u)) return { type: 'owner' };
  return store.update((d) => {
    const u = d.users.find((x) => x.id === userId);
    if (!u) throw new HttpError(404, 'الحساب غير موجود.');
    const e = entitlement(u);
    if (!e.allowed) throw new HttpError(402, e.reason, 'NO_ENTITLEMENT');
    u.subscription = u.subscription || {};
    if (e.type === 'subscription') {
      u.subscription.usedThisPeriod = (u.subscription.usedThisPeriod || 0) + 1;
    } else {
      u.subscription.credits = Math.max(0, (u.subscription.credits || 0) - 1);
    }
    const order = d.orders.find((o) => o.id === orderId);
    if (order) order.entitlementType = e.type;
    return { type: e.type };
  });
}

function refund(userId, order) {
  const u2 = store.load().users.find((x) => x.id === userId);
  if (isOwner(u2)) return { type: 'owner' };
  return store.update((d) => {
    const u = d.users.find((x) => x.id === userId);
    if (!u) return;
    u.subscription = u.subscription || {};
    if (order && order.entitlementType === 'subscription') {
      u.subscription.usedThisPeriod = Math.max(0, (u.subscription.usedThisPeriod || 0) - 1);
    } else {
      u.subscription.credits = (u.subscription.credits || 0) + 1;
    }
    if (order) order.entitlementRefunded = true;
  });
}

function addSingleCredit(userId, count = 1) {
  return store.update((d) => {
    const u = d.users.find((x) => x.id === userId);
    if (!u) return;
    u.subscription = u.subscription || { plan: null, credits: 0 };
    u.subscription.credits = (u.subscription.credits || 0) + count;
  });
}

function activateSubscription(userId, planId) {
  const p = plan(planId);
  if (!p || !['monthly', 'yearly'].includes(planId)) throw new HttpError(400, 'الباقة غير معروفة.');
  const days = planId === 'yearly' ? 365 : 30;
  return store.update((d) => {
    const u = d.users.find((x) => x.id === userId);
    if (!u) return;
    const now = new Date();
    const base = u.subscription && u.subscription.expiresAt && new Date(u.subscription.expiresAt) > now ? new Date(u.subscription.expiresAt) : now;
    const end = new Date(base.getTime() + days * 86400000);
    u.subscription = {
      ...(u.subscription || {}),
      plan: planId,
      expiresAt: end.toISOString(),
      periodStart: now.toISOString(),
      usedThisPeriod: 0,
    };
  });
}

function planSummary() {
  const p = plans();
  return {
    single: p.single,
    monthly: p.monthly,
    yearly: {
      ...p.yearly,
      monthlyEquivalent: p.yearly.monthlyEquivalent || Math.round(p.yearly.price / 12),
      savingVsMonthly: p.yearly.savingVsMonthly || p.monthly.price * 12 - p.yearly.price,
    },
  };
}

module.exports = {
  isOwner, plans, plan, planSummary, entitlement, userPlan, assertCanAnalyze, consume, refund, addSingleCredit, activateSubscription };
