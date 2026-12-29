'use strict';
/**
 * تكامل Paymob (مصر) — كود جاهز لكنه لا يعمل إلا بوجود مفاتيح التاجر.
 * المفاتيح تُقرأ من متغيرات البيئة على الخادم فقط، ولا تُرسل للواجهة أبدًا.
 */
const crypto = require('crypto');
const config = require('../config');

function ready() {
  return config.paymobReady;
}

async function post(pathname, body) {
  const res = await fetch(config.paymob.baseUrl + pathname, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch (_e) { data = { raw: text }; }
  if (!res.ok) {
    const err = new Error(`Paymob ${pathname} فشل (${res.status})`);
    err.detail = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * ينشئ طلبًا في Paymob ويرجّع رابط صفحة الدفع المستضافة.
 * amount_cents = المبلغ بالقروش (جنيه × 100).
 */
async function createPayment({ order, user, amount, currency = 'EGP', items = [] }) {
  if (!ready()) {
    const e = new Error('Paymob غير مفعّل: مفاتيح التاجر غير موجودة على الخادم.');
    e.code = 'PAYMOB_NOT_CONFIGURED';
    throw e;
  }
  const auth = await post('/auth/tokens', { api_key: config.paymob.apiKey });
  const authToken = auth.token;

  const pmOrder = await post('/ecommerce/orders', {
    auth_token: authToken,
    delivery_needed: false,
    amount_cents: Math.round(amount * 100),
    currency,
    merchant_order_id: order.id,
    items,
  });

  const nameParts = String(user.name || 'عميل بياناتك').split(' ');
  const key = await post('/acceptance/payment_keys', {
    auth_token: authToken,
    amount_cents: Math.round(amount * 100),
    expiration: 3600,
    order_id: pmOrder.id,
    currency,
    integration_id: Number(config.paymob.integrationId),
    billing_data: {
      first_name: nameParts[0] || 'عميل',
      last_name: nameParts.slice(1).join(' ') || 'بياناتك',
      email: user.email,
      phone_number: 'NA',
      apartment: 'NA', floor: 'NA', street: 'NA', building: 'NA', shipping_method: 'NA',
      postal_code: 'NA', city: 'NA', country: 'EG', state: 'NA',
    },
  });

  return {
    mode: 'paymob',
    providerOrderId: pmOrder.id,
    iframeUrl: `${config.paymob.baseUrl}/acceptance/iframes/${config.paymob.iframeId}?payment_token=${key.token}`,
  };
}

/** ترتيب حقول HMAC كما في توثيق Paymob لرسائل المعاملات */
const HMAC_FIELDS = [
  ['amount_cents'], ['created_at'], ['currency'], ['error_occured'], ['has_parent_transaction'], ['id'],
  ['integration_id'], ['is_3d_secure'], ['is_auth'], ['is_capture'], ['is_refunded'], ['is_standalone_payment'],
  ['is_voided'], ['order', 'id'], ['owner'], ['pending'], ['source_data', 'pan'], ['source_data', 'sub_type'],
  ['source_data', 'type'], ['success'],
];

function get(obj, pathArr) {
  return pathArr.reduce((acc, k) => (acc === null || acc === undefined ? acc : acc[k]), obj);
}

function computeHmac(obj) {
  const concatenated = HMAC_FIELDS.map((f) => {
    const v = get(obj, f);
    return v === null || v === undefined ? '' : String(v);
  }).join('');
  return crypto.createHmac('sha512', config.paymob.hmacSecret).update(concatenated).digest('hex');
}

function verifyHmac(obj, received) {
  if (!config.paymob.hmacSecret || !received) return false;
  const expected = computeHmac(obj);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(received), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { ready, createPayment, verifyHmac, computeHmac, HMAC_FIELDS };
