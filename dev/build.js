'use strict';
/**
 * بناء نسخة النشر: فحص مسبق + نسخ نظيف إلى dist/
 * الاستخدام: npm run build
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const REQUIRED = [
  'src/server.js', 'src/config.js', 'schema.sql', 'package.json',
  'public/styles/main.css', 'public/js/app.js', 'public/js/upload.js', 'public/js/report.js', 'public/js/order.js',
  'public/assets/logo-mark.svg', 'public/assets/logo-horizontal.svg', 'public/assets/favicon.svg',
  'public/assets/hero-dashboard.svg', 'public/assets/fonts/fonts.css',
];

const COPY = ['src', 'public', 'schema.sql', 'package.json', 'package-lock.json', '.env.example', 'README.md', 'tests/fixtures'];

let errors = 0;
const fail = (m) => { console.error('✗ ' + m); errors++; };
const ok = (m) => console.log('✓ ' + m);

// 1) ملفات مطلوبة
for (const f of REQUIRED) {
  if (!fs.existsSync(path.join(ROOT, f))) fail('ملف مطلوب غير موجود: ' + f);
}
if (!errors) ok('كل الملفات المطلوبة موجودة');

// 2) فحص صياغة كل ملفات JS
function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'data') continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (entry.name.endsWith('.js')) out.push(p);
  }
  return out;
}
let checked = 0;
for (const file of walk(ROOT)) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    checked++;
  } catch (e) {
    fail('خطأ صياغة في ' + path.relative(ROOT, file) + ': ' + String(e.stderr || e.message).split('\n')[0]);
  }
}
if (!errors) ok(`صياغة سليمة لـ${checked} ملف JS`);

// 3) مسارات مطلقة أو أسرار داخل الكود
const BANNED = [
  { re: /\/downloads\//g, msg: 'مسار محلي مطلق /downloads/' },
  { re: /\/Users\/[a-z]/gi, msg: 'مسار macOS محلي' },
  { re: /C:\\\\Users/gi, msg: 'مسار Windows محلي' },
  { re: /(sk_live|pk_live|SUPABASE_SERVICE_ROLE_KEY\s*=\s*ey)/g, msg: 'مفتاح حقيقي محتمل' },
  { re: /127\.0\.0\.1:4173/g, msg: 'عنوان محلي مثبت (يُقرأ من PORT)' },
  { re: /SITE_PASSWORD\s*[=:]\s*['"][^'"\s]{4,}['"]/g, msg: 'كلمة مرور الموقع مكتوبة في الكود (لازم تيجي من env)' },
  { re: /BaynatakDemo2026/g, msg: 'كلمة مرور تجريبية حقيقية داخل الملفات' },
];
// dev/ مستثنى: أدوات تطوير محلية مش بتتنشر
const scanDirs = ['src', 'public/js', 'public/styles', '.env.example', 'schema.sql', 'package.json'];
function scanFile(p) {
  const text = fs.readFileSync(p, 'utf8');
  for (const b of BANNED) {
    const m = text.match(b.re);
    if (m) fail(`${b.msg} في ${path.relative(ROOT, p)} (${m.length} موضع)`);
  }
}
for (const d of scanDirs) {
  const p = path.join(ROOT, d);
  if (!fs.existsSync(p)) continue;
  if (fs.statSync(p).isDirectory()) {
    for (const f of walk(p)) scanFile(f);
  } else scanFile(p);
}
if (!errors) ok('مفيش مسارات مطلقة ولا مفاتيح حقيقية في الكود');

// 4) نسخ نظيف
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
function copy(src, dest) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const e of fs.readdirSync(src)) copy(path.join(src, e), path.join(dest, e));
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}
for (const item of COPY) {
  const src = path.join(ROOT, item);
  if (fs.existsSync(src)) copy(src, path.join(DIST, item));
}
const size = (dir) => {
  let total = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    total += e.isDirectory() ? size(p) : fs.statSync(p).size;
  }
  return total;
};
ok(`dist/ جاهز — ${walk(DIST).length} ملف JS · ${(size(DIST) / 1024 / 1024).toFixed(1)} ميجابايت`);

if (errors) {
  console.error(`\nالبناء فشل: ${errors} مشكلة.`);
  process.exit(1);
}
console.log('\nالتشغيل: PORT=8080 NODE_ENV=production node dist/src/server.js');
