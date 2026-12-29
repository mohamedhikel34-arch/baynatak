'use strict';
/**
 * طبقة الدفع: وضع تجريبي معلَّم (افتراضي) + مسار Paymob الحقيقي.
 * لا يُفعّل أي وضع حقيقي بدون مفاتيح، ولا ندّعي أن الدفع الحقيقي شغّال في الوضع التجريبي.
 */
const config = require('../config');
const store = require('../lib/store');
const billing = require('../lib/billing');
const paymob = require('./paymob');
const { HttpError } = require('../lib/http');
const backend = require('../lib/backend');

const MODE_LABEL = {
  mock: 'وضع تجريبي — لا يتم خصم أي مبلغ',
  paymob: 'Paymob — دفع حقيقي',
};

function mode() {
  return config.paymentMode;
}

function status() {
  return {
    mode: mode(),
    label: MODE_LABEL[mode()],
    paymobReady: paymob.ready(),
    paymobRequested: config.paymobRequested,
    missing: config.missingForPaymob,
    isLive: mode() === 'paymob',
  };
}

async function start(order, user) {
  if (mode() === 'paymob') {
    const res = await paymob.createPayment({
      order,
      user,
      amount: order.amount,
      currency: order.currency || 'EGP',
      items: [{ name: order.planLabel, amount_cents: Math.round(order.amount * 100), quantity: 1 }],
    });
    store.update((d) => {
      const o = d.orders.find((x) => x.id === order.id);
      if (o) { o.provider = 'paymob'; o.providerOrderId = res.providerOrderId; }
    });
    return { mode: 'paymob', redirect: res.iframeUrl };
  }
  // الوضع التجريبي: صفحة دفع محلية معلَّمة
  return { mode: 'mock', redirect: `/pay/${order.id}` };
}

/** تأكيد الدفع (تجريبي أو من Webhook موثّق) — idempotent */
async function markPaid(orderId, meta = {}) {
  if (backend.isSb()) {
    const order = await backend.getOrder(orderId);
    if (!order) throw new HttpError(404, 'الطلب غير موجود.');
    if (order.paymentStatus === 'paid') return order;
    await backend.patchOrder(orderId, {
      paymentStatus: 'paid', status: 'paid', paymentMode: meta.mode || mode(),
      paymentRef: meta.ref || null, paidAt: new Date().toISOString(),
    });
    if (order.planId === 'monthly' || order.planId === 'yearly') await backend.activateSubscription(order.userId, order.planId);
    else await backend.addCredits(order.userId, 1);
    return await backend.getOrder(orderId);
  }
  return store.update((d) => {
    const o = d.orders.find((x) => x.id === orderId);
    if (!o) throw new HttpError(404, 'الطلب غير موجود.');
    if (o.paymentStatus === 'paid') return o;
    o.paymentStatus = 'paid';
    o.status = 'paid';
    o.paidAt = new Date().toISOString();
    o.paymentRef = meta.ref || o.paymentRef || null;
    o.paymentMode = meta.mode || mode();
    const u = d.users.find((x) => x.id === o.userId);
    if (u) {
      if (o.planId === 'monthly' || o.planId === 'yearly') {
        const days = o.planId === 'yearly' ? 365 : 30;
        const now = new Date();
        const base = u.subscription && u.subscription.expiresAt && new Date(u.subscription.expiresAt) > now ? new Date(u.subscription.expiresAt) : now;
        u.subscription = {
          ...(u.subscription || {}),
          plan: o.planId,
          expiresAt: new Date(base.getTime() + days * 86400000).toISOString(),
          periodStart: now.toISOString(),
          usedThisPeriod: 0,
        };
      } else {
        u.subscription = u.subscription || { plan: null, credits: 0 };
        u.subscription.credits = (u.subscription.credits || 0) + 1;
      }
    }
    return o;
  });
}

function markFailed(orderId, reason) {
  return store.update((d) => {
    const o = d.orders.find((x) => x.id === orderId);
    if (!o || o.paymentStatus === 'paid') return o;
    o.paymentStatus = 'failed';
    o.status = 'failed';
    o.failureReason = String(reason || 'لم يكتمل الدفع').slice(0, 200);
    return o;
  });
}

function markCanceled(orderId) {
  return store.update((d) => {
    const o = d.orders.find((x) => x.id === orderId);
    if (!o || o.paymentStatus === 'paid') return o;
    o.paymentStatus = 'canceled';
    o.status = 'canceled';
    return o;
  });
}

module.exports = { mode, status, start, markPaid, markFailed, markCanceled, MODE_LABEL };
