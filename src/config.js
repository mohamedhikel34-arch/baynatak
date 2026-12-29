'use strict';
const path = require('path');

const ROOT = path.join(__dirname, '..');

// تحميل .env يدويًا (بدون مكتبات) — لا يطغى على متغيرات البيئة الحقيقية
(function loadDotEnv() {
  try {
    const fs = require('fs');
    const file = path.join(ROOT, '.env');
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
  } catch (_e) { /* تجاهل */ }
})();

const env = process.env;

function bool(v, def) {
  if (v === undefined || v === '') return def;
  return /^(1|true|yes|on)$/i.test(String(v));
}

const paymob = {
  apiKey: env.PAYMOB_API_KEY || '',
  integrationId: env.PAYMOB_INTEGRATION_ID || '',
  iframeId: env.PAYMOB_IFRAME_ID || '',
  hmacSecret: env.PAYMOB_HMAC_SECRET || '',
  baseUrl: env.PAYMOB_BASE_URL || 'https://accept.paymob.com/api',
};

const supabase = {
  url: env.SUPABASE_URL || '',
  anonKey: env.SUPABASE_ANON_KEY || '',
  serviceKey: env.SUPABASE_SERVICE_ROLE_KEY || '',
};

const config = {
  root: ROOT,
  port: Number(env.PORT || 4173),
  host: env.HOST || '127.0.0.1',
  dataDir: env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(ROOT, 'data'),
  publicDir: path.join(ROOT, 'public'),
  sessionDays: 30,
  maxFileMb: Number(env.MAX_FILE_MB || 20),
  retentionDays: Number(env.FILE_RETENTION_DAYS || 30),
  paymentMode: (env.PAYMENT_MODE || 'mock').toLowerCase() === 'paymob' && paymob.apiKey && paymob.integrationId && paymob.iframeId ? 'paymob' : 'mock',
  paymobRequested: (env.PAYMENT_MODE || 'mock').toLowerCase(),
  paymob,
  supabase,
  supabaseEnabled: !!(supabase.url && supabase.serviceKey),
  storage: env.STORAGE || 'local',
  // local | supabase — التبديل بيتم بمتغير بيئة، والوضع المحلي يفضل هو الافتراضي
  dataBackend: (env.DATA_BACKEND || 'local').toLowerCase(),
  adminEmail: env.ADMIN_EMAIL || '',
  // إيميلات المالك: حساب غير محدود (بدون دفع وبدون سقف) — من متغير بيئة أو الإيميل الافتراضي
  ownerEmails: (env.OWNER_EMAILS || 'mohamedhikel34@gmail.com')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean),
  adminPassword: env.ADMIN_PASSWORD || '',
  demoMode: bool(env.DEMO_MODE, true),
  contactEmail: env.CONTACT_EMAIL || '',
  contactPhone: env.CONTACT_PHONE || '',
  legalName: env.LEGAL_NAME || '',
  isProd: env.NODE_ENV === 'production',
  cookieSecure: env.COOKIE_SECURE !== undefined ? /^(1|true|yes|on)$/i.test(env.COOKIE_SECURE) : env.NODE_ENV === 'production',
  sitePassword: env.SITE_PASSWORD || '',
  // رابط الموقع العام (يُستخدم في لينك استعادة كلمة المرور)
  siteUrl: (env.SITE_URL || '').replace(/\/$/, ''),
  trustProxy: bool(env.TRUST_PROXY, false),
};

config.supabaseBackend = config.dataBackend === 'supabase' && !!(supabase.url && supabase.serviceKey);

config.paymobReady = !!(paymob.apiKey && paymob.integrationId && paymob.iframeId && paymob.hmacSecret);
config.missingForPaymob = [
  !paymob.apiKey && 'PAYMOB_API_KEY',
  !paymob.integrationId && 'PAYMOB_INTEGRATION_ID',
  !paymob.iframeId && 'PAYMOB_IFRAME_ID',
  !paymob.hmacSecret && 'PAYMOB_HMAC_SECRET',
].filter(Boolean);

module.exports = config;
