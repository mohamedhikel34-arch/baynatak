'use strict';
/**
 * طبقة Supabase (Auth + Postgres REST + Storage) — تُستخدم من الخادم فقط.
 * المفاتيح من متغيرات البيئة، ولا تُرسل للواجهة أبدًا.
 *
 * لسه مش موصولة بمسارات التطبيق: التطبيق بيشتغل حاليًا على التخزين المحلي.
 * الموديول ده + dev/supabase-smoke.js هما الأساس للتحويل.
 */
const config = require('../config');

function enabled() {
  return !!(config.supabase.url && config.supabase.serviceKey);
}

function base() {
  return config.supabase.url.replace(/\/$/, '');
}

function headers(extra = {}) {
  const key = config.supabase.serviceKey;
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function request(pathname, { method = 'GET', body, headers: extra, raw = false } = {}) {
  const res = await fetch(base() + pathname, {
    method,
    headers: headers(extra),
    body: raw ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_e) { data = text; }
  if (!res.ok) {
    const err = new Error(`Supabase ${method} ${pathname} → ${res.status} ${data && data.message ? data.message : ''}`);
    err.status = res.status;
    err.detail = data;
    throw err;
  }
  return data;
}

/* ---------- Postgres (REST) ---------- */
const rest = {
  select(table, { select = '*', filters = {}, order, limit, single = false } = {}) {
    const qs = new URLSearchParams({ select });
    for (const [k, v] of Object.entries(filters)) qs.append(k, `eq.${v}`);
    if (order) qs.append('order', order);
    if (limit) qs.append('limit', String(limit));
    return request(`/rest/v1/${table}?${qs.toString()}`, {
      headers: single ? { Accept: 'application/vnd.pgrst.object+json' } : {},
    });
  },
  insert(table, row, { returning = true } = {}) {
    return request(`/rest/v1/${table}`, {
      method: 'POST',
      body: row,
      headers: { Prefer: returning ? 'return=representation' : 'return=minimal' },
    });
  },
  update(table, filters, patch) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) qs.append(k, `eq.${v}`);
    return request(`/rest/v1/${table}?${qs.toString()}`, {
      method: 'PATCH',
      body: patch,
      headers: { Prefer: 'return=representation' },
    });
  },
  remove(table, filters) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) qs.append(k, `eq.${v}`);
    return request(`/rest/v1/${table}?${qs.toString()}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  },
};

/* ---------- Auth (Admin API + التحقق من توكن المستخدم) ---------- */
const auth = {
  createUser({ email, password, emailConfirm = true, fullName }) {
    return request('/auth/v1/admin/users', {
      method: 'POST',
      body: { email, password, email_confirm: emailConfirm, user_metadata: fullName ? { full_name: fullName } : undefined },
    });
  },
  deleteUser(userId) {
    return request(`/auth/v1/admin/users/${userId}`, { method: 'DELETE' });
  },
  async signInWithPassword({ email, password }) {
    // يستخدم المفتاح العام (anon) لأنه مسار عميل
    const res = await fetch(base() + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { apikey: config.supabase.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(`تسجيل الدخول فشل: ${data.error_description || data.msg || res.status}`);
      err.status = res.status;
      err.detail = data;
      throw err;
    }
    return data; // { access_token, refresh_token, user }
  },
  // إرسال إيميل استعادة كلمة المرور (بريد Supabase المدمج)
  async recover({ email, redirectTo }) {
    // Supabase بيتجاهل redirect_to لو جوه الـbody — لازم يبقى query param
    const qs = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
    const res = await fetch(base() + '/auth/v1/recover' + qs, {
      method: 'POST',
      headers: { apikey: config.supabase.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.msg || data.error_description || `تعذّر إرسال لينك الاستعادة (${res.status})`);
      err.status = res.status;
      err.detail = data;
      throw err;
    }
    return data;
  },
  // تعيين كلمة مرور جديدة باستخدام توكن المستخدم
  async setPassword(accessToken, password) {
    const res = await fetch(base() + '/auth/v1/user', {
      method: 'PUT',
      headers: { apikey: config.supabase.anonKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.msg || data.error_description || 'تعذّر تعيين كلمة المرور.');
      err.status = res.status;
      err.detail = data;
      throw err;
    }
    return data;
  },
  async getUser(accessToken) {
    const res = await fetch(base() + '/auth/v1/user', {
      headers: { apikey: config.supabase.anonKey, Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    return res.json();
  },
};

/* ---------- Storage (bucket خاص + روابط موقّعة) ---------- */
const storage = {
  async upload(bucket, path, buffer, contentType = 'application/octet-stream') {
    const res = await fetch(`${base()}/storage/v1/object/${bucket}/${encodeURI(path)}`, {
      method: 'POST',
      headers: { apikey: config.supabase.serviceKey, Authorization: `Bearer ${config.supabase.serviceKey}`, 'Content-Type': contentType, 'x-upsert': 'true' },
      body: buffer,
    });
    const text = await res.text();
    if (!res.ok) {
      const err = new Error(`رفع الملف فشل: ${res.status} ${text.slice(0, 200)}`);
      err.status = res.status;
      throw err;
    }
    return { path, bucket };
  },
  async signedUrl(bucket, path, expiresIn = 60) {
    const data = await request(`/storage/v1/object/sign/${bucket}/${encodeURI(path)}`, {
      method: 'POST',
      body: { expiresIn },
    });
    return base() + '/storage/v1' + data.signedURL;
  },
  async remove(bucket, path) {
    return request(`/storage/v1/object/${bucket}`, { method: 'DELETE', body: { prefixes: [path] } });
  },
};

async function health() {
  if (!enabled()) return { ok: false, reason: 'SUPABASE_URL أو SERVICE_ROLE_KEY غير موجود' };
  const rows = await rest.select('site_settings', { select: 'id,max_file_mb,retention_days', limit: 1 });
  return { ok: true, settings: rows[0] || null };
}

module.exports = { enabled, base, rest, auth, storage, health };
