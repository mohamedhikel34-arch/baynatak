'use strict';
const crypto = require('crypto');
const store = require('./store');
const config = require('../config');
const { parseCookies, setCookie, HttpError, token } = require('./http');
const sb = require('./supabase');

const AT_COOKIE = 'bn_at';
const RT_COOKIE = 'bn_rt';

const COOKIE = 'bn_sid';
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(String(password), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt}$${key.toString('hex')}`;
}

function verifyPassword(password, stored) {
  try {
    const [algo, N, r, p, salt, hash] = String(stored || '').split('$');
    if (algo !== 'scrypt') return false;
    const key = crypto.scryptSync(String(password), salt, hash.length / 2, { N: +N, r: +r, p: +p });
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), key);
  } catch (_e) {
    return false;
  }
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    // إيميل المالك بياخد صلاحية الإدارة تلقائيًا حتى لو الحساب قديم
    isAdmin: !!u.isAdmin || isOwnerEmail(u.email),
    status: u.status,
    createdAt: u.createdAt,
    subscription: u.subscription || { plan: null, credits: 0, expiresAt: null, usedThisPeriod: 0 },
  };
}

function createSession(userId) {
  const t = token(32);
  const now = Date.now();
  const expiresAt = new Date(now + config.sessionDays * 86400000).toISOString();
  store.update((d) => {
    d.sessions = d.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
    d.sessions.push({ token: t, userId, createdAt: new Date(now).toISOString(), expiresAt });
  });
  return { token: t, cookie: setCookie(COOKIE, t, { maxAge: config.sessionDays * 86400, secure: config.cookieSecure }) };
}

function destroySession(req, res) {
  const t = parseCookies(req)[COOKIE];
  if (t) store.update((d) => { d.sessions = d.sessions.filter((s) => s.token !== t); });
  res.setHeader('Set-Cookie', setCookie(COOKIE, '', { maxAge: 0 }));
}

function currentUser(req) {
  if (req && req._user !== undefined) return req._user;   // تم حلّه في server.js (وضع Supabase)
  const t = parseCookies(req)[COOKIE];
  if (!t) return null;
  const db = store.load();
  const s = db.sessions.find((x) => x.token === t);
  if (!s) return null;
  if (new Date(s.expiresAt).getTime() < Date.now()) return null;
  const u = db.users.find((x) => x.id === s.userId);
  if (!u || u.status === 'suspended') return null;
  return u;
}

function requireUser(req) {
  const u = currentUser(req);
  if (!u) throw new HttpError(401, 'محتاج تسجّل الدخول الأول.', 'AUTH_REQUIRED');
  return u;
}

function requireAdmin(req) {
  const u = requireUser(req);
  if (!u.isAdmin) throw new HttpError(403, 'الصفحة دي للمدير فقط.', 'FORBIDDEN');
  return u;
}

function findUserByEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  return store.load().users.find((u) => u.email === e) || null;
}

function isOwnerEmail(email) {
  return (config.ownerEmails || []).includes(String(email || '').trim().toLowerCase());
}

function createUser({ name, email, password, isAdmin = false }) {
  const clean = String(email || '').trim().toLowerCase();
  if (isOwnerEmail(clean)) isAdmin = true;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) throw new HttpError(400, 'اكتب بريدًا إلكترونيًا صحيحًا.');
  if (String(password || '').length < 8) throw new HttpError(400, 'كلمة المرور لازم 8 أحرف على الأقل.');
  if (findUserByEmail(clean)) throw new HttpError(409, 'البريد مسجّل بالفعل. جرّب تسجيل الدخول.');
  const user = {
    id: store.uid('usr'),
    name: String(name || '').trim() || clean.split('@')[0],
    email: clean,
    passwordHash: hashPassword(password),
    isAdmin,
    status: 'active',
    createdAt: new Date().toISOString(),
    subscription: { plan: null, credits: 0, expiresAt: null, usedThisPeriod: 0, periodStart: null },
  };
  store.update((d) => d.users.push(user));
  return user;
}

function ensureSeedUsers() {
  const db = store.load();
  if (!db.users.length) {
    const adminEmail = (config.adminEmail || 'admin@baynatak.local').toLowerCase();
    const adminPassword = config.adminPassword || 'Admin!2345';
    createUser({ name: 'مدير بياناتك', email: adminEmail, password: adminPassword, isAdmin: true });
    if (config.demoMode) {
      createUser({ name: 'حساب تجريبي', email: 'demo@baynatak.local', password: 'Demo!2345' });
    }
  }
  // حساب إدارة احتياطي لو القاعدة موجودة بدون مدير
  if (!store.load().users.some((u) => u.isAdmin)) {
    const adminEmail = (config.adminEmail || 'admin@baynatak.local').toLowerCase();
    if (!findUserByEmail(adminEmail)) {
      createUser({ name: 'مدير بياناتك', email: adminEmail, password: config.adminPassword || 'Admin!2345', isAdmin: true });
    }
  }
}



/* ================= وضع Supabase ================= */
function supabaseMode() {
  return config.supabaseBackend === true;
}

function authCookies(tokens) {
  return [
    setCookie(AT_COOKIE, tokens.access_token, { maxAge: 3600, secure: config.cookieSecure }),
    setCookie(RT_COOKIE, tokens.refresh_token || '', { maxAge: 30 * 86400, secure: config.cookieSecure }),
  ];
}

async function refreshTokens(refreshToken) {
  const res = await fetch(config.supabase.url.replace(/\/$/, '') + '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    headers: { apikey: config.supabase.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res.ok) return null;
  return res.json();
}

/** تسجيل دخول عبر Supabase Auth */
async function signIn(email, password) {
  let tokens;
  try {
    tokens = await sb.auth.signInWithPassword({ email, password });
  } catch (e) {
    if (e.status === 400 || e.status === 401) throw new HttpError(401, 'البريد أو كلمة المرور غير صحيحة.');
    throw e;
  }
  const profile = await require('./sb-store').users.byId(tokens.user.id);
  if (!profile) throw new HttpError(403, 'الحساب موجود لكن البروفايل مش متسجل. كلّم الدعم.');
  if (profile.status === 'suspended') throw new HttpError(403, 'الحساب موقوف. كلّم الدعم.');
  return { user: profile, cookies: authCookies(tokens) };
}

/** إرسال لينك استعادة كلمة المرور عبر بريد Supabase المدمج */
async function requestPasswordReset(email, redirectTo) {
  const clean = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) throw new HttpError(400, 'اكتب بريدًا إلكترونيًا صحيحًا.');
  if (!supabaseMode()) throw new HttpError(503, 'استعادة كلمة المرور متاحة في وضع Supabase فقط.');
  await sb.auth.recover({ email: clean, redirectTo });
  return true;
}

/** تحويل توكنات لينك الاستعادة إلى جلسة عادية */
async function completeRecovery({ accessToken, refreshToken }) {
  if (!supabaseMode()) throw new HttpError(503, 'غير متاح في هذا الوضع.');
  const authUser = await sb.auth.getUser(accessToken);
  if (!authUser || !authUser.id) throw new HttpError(401, 'لينك الاستعادة غير صالح أو انتهت صلاحيته.');
  const profile = await require('./sb-store').users.byId(authUser.id);
  if (!profile) throw new HttpError(403, 'الحساب موجود لكن البروفايل مش متسجل. كلّم الدعم.');
  return { user: profile, cookies: authCookies({ access_token: accessToken, refresh_token: refreshToken || '' }) };
}

/** تعيين كلمة مرور جديدة بجلسة الاستعادة ثم تسجيل الدخول */
async function setNewPassword(accessToken, newPassword) {
  if (!supabaseMode()) throw new HttpError(503, 'غير متاح في هذا الوضع.');
  if (String(newPassword || '').length < 8) throw new HttpError(400, 'كلمة المرور لازم 8 أحرف على الأقل.');
  const authUser = await sb.auth.getUser(accessToken);
  if (!authUser || !authUser.email) throw new HttpError(401, 'انتهت الجلسة. افتح لينك الاستعادة تاني.');
  await sb.auth.setPassword(accessToken, newPassword);
  return signIn(authUser.email, newPassword);
}

/** إنشاء حساب عبر Supabase Auth ثم تسجيل الدخول */
async function signUp({ name, email, password }) {
  const clean = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) throw new HttpError(400, 'اكتب بريدًا إلكترونيًا صحيحًا.');
  if (String(password || '').length < 8) throw new HttpError(400, 'كلمة المرور لازم 8 أحرف على الأقل.');
  try {
    await sb.auth.createUser({ email: clean, password, emailConfirm: true, fullName: name });
  } catch (e) {
    const msg = (e.detail && (e.detail.msg || e.detail.message)) || '';
    if (/already|registered|exists/i.test(msg)) throw new HttpError(409, 'البريد مسجّل بالفعل. جرّب تسجيل الدخول.');
    throw new HttpError(400, msg || 'تعذّر إنشاء الحساب.');
  }
  if (isOwnerEmail(clean) && sb && sb.rest) {
    // حساب المالك لازم يبقى مدير في القاعدة كذلك
    try {
      const rows = await sb.rest.select('profiles', { filters: { email: clean }, limit: 1 });
      if (rows.length && !rows[0].is_admin) await sb.rest.update('profiles', { id: rows[0].id }, { is_admin: true });
    } catch (_e) { /* مش حرج: الصلاحية بتتحسب من الإيميل كذلك */ }
  }
  return signIn(clean, password);
}

/** يحلّ المستخدم من توكن Supabase (ويجدّد لو انتهى) — يُنادى مرة لكل طلب في server.js */
async function resolveUser(req) {
  if (!supabaseMode()) return { user: currentUser(req), cookies: [] };
  const cookies = parseCookies(req);
  let accessToken = cookies[AT_COOKIE];
  const refreshToken = cookies[RT_COOKIE];
  const outCookies = [];
  if (!accessToken && !refreshToken) return { user: null, cookies: [] };

  let authUser = accessToken ? await sb.auth.getUser(accessToken) : null;
  if (!authUser && refreshToken) {
    const refreshed = await refreshTokens(refreshToken);
    if (refreshed && refreshed.access_token) {
      accessToken = refreshed.access_token;
      authUser = refreshed.user;
      outCookies.push(...authCookies(refreshed));
    }
  }
  if (!authUser) return { user: null, cookies: outCookies };

  const profile = await require('./sb-store').users.byId(authUser.id);
  if (!profile || profile.status === 'suspended') return { user: null, cookies: outCookies };
  return { user: profile, cookies: outCookies };
}

function clearSupabaseCookies(res) {
  res.setHeader('Set-Cookie', [
    setCookie(AT_COOKIE, '', { maxAge: 0 }),
    setCookie(RT_COOKIE, '', { maxAge: 0 }),
  ]);
}

module.exports = {
  isOwnerEmail,
  AT_COOKIE_NAME: AT_COOKIE,
  COOKIE,
  hashPassword,
  verifyPassword,
  publicUser,
  createSession,
  destroySession,
  currentUser,
  requireUser,
  requireAdmin,
  findUserByEmail,
  createUser,
  ensureSeedUsers,
  supabaseMode,
  requestPasswordReset,
  completeRecovery,
  setNewPassword,
  signIn,
  signUp,
  resolveUser,
  clearSupabaseCookies,
  authCookies,
};
