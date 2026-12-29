'use strict';
/** التخطيط العام والهيدر والفوتر والأيقونات */

const ASSET_V = '20261229a';

function escape(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ICONS = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
  chart: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6"/><rect x="12" y="8" width="3" height="10"/><rect x="17" y="5" width="3" height="13"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M17.7 6.3l-2.8 2.8M9.1 14.9l-2.8 2.8"/>',
  alert: '<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  print: '<path d="M6 9V2h12v7"/><rect x="6" y="14" width="12" height="8"/><path d="M6 18H4a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8Z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.2 3.9"/><path d="M6.4 7.6A17.4 17.4 0 0 0 2.5 12S6 18 12 18a9.4 9.4 0 0 0 3.6-.7"/><path d="M9.9 10a3 3 0 0 0 4.2 4.2"/>',
};

function icon(name, size = 18, cls = '') {
  const p = ICONS[name] || '';
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

function brandMark(size = 38) {
  return `<svg class="brand-mark" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">
    <defs><linearGradient id="bm${size}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0E4257"/><stop offset="1" stop-color="#0C6B5D"/></linearGradient></defs>
    <rect width="48" height="48" rx="13" fill="url(#bm${size})"/>
    <rect x="11.5" y="26" width="5.4" height="11.5" rx="2.7" fill="#fff" opacity=".55"/>
    <rect x="21.3" y="20" width="5.4" height="17.5" rx="2.7" fill="#fff" opacity=".78"/>
    <rect x="31.1" y="13" width="5.4" height="24.5" rx="2.7" fill="#fff"/>
    <circle cx="33.8" cy="9.6" r="2.2" fill="#8FE3D2"/>
  </svg>`;
}

const NAV = [
  { href: '/', label: 'الرئيسية', key: 'home' },
  { href: '/#how', label: 'كيف تعمل الخدمة', key: 'how' },
  { href: '/pricing', label: 'الأسعار', key: 'pricing' },
  { href: '/example', label: 'مثال التقرير', key: 'example' },
  { href: '/faq', label: 'الأسئلة الشائعة', key: 'faq' },
];

function header(user, active) {
  const links = NAV.map((n) => `<a href="${n.href}" class="${active === n.key ? 'active' : ''}">${n.label}</a>`).join('');
  const account = user
    ? `<a href="/account" class="${active === 'account' ? 'active' : ''}">حسابي</a>`
    : `<a href="/login" class="${active === 'login' ? 'active' : ''}">تسجيل الدخول</a>`;
  return `<header class="site-header">
  <div class="wrap nav">
    <a class="brand" href="/" aria-label="بياناتك — الصفحة الرئيسية">
      ${brandMark(38)}
      <span class="brand-text"><span class="brand-name">بياناتك</span><span class="brand-tag">افهم أرقامك. قرّر بثقة.</span></span>
    </a>
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="navLinks" data-nav-toggle>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0E4257" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
    </button>
    <nav class="nav-links" id="navLinks" aria-label="التنقل الرئيسي">
      ${links}
      ${account}
      <a class="btn btn--primary btn--sm nav-cta" href="/upload">حلّل ملفك</a>
    </nav>
  </div>
</header>`;
}

function footer(settings, payStatus) {
  const demoNote = payStatus && !payStatus.isLive
    ? `<div class="footer-note"><span>وضع الدفع الحالي: تجريبي — لا يتم خصم أي مبلغ.</span></div>`
    : '';
  return `<footer class="site-footer">
  <div class="wrap">
    <div class="footer-grid">
      <div class="footer-brand">
        <a class="brand" href="/" style="margin-bottom:.75rem">
          ${brandMark(36)}
          <span class="brand-text"><span class="brand-name">بياناتك</span><span class="brand-tag">افهم أرقامك. قرّر بثقة.</span></span>
        </a>
        <p style="font-size:.92rem;max-width:34ch;color:#A9BEC8">منصة عربية لتحليل ملفات Excel وCSV وتحويلها إلى لوحة مؤشرات وتقرير واضح، مبني على بياناتك أنت.</p>
      </div>
      <div>
        <h4>الخدمة</h4>
        <ul>
          <li><a href="/#how">كيف تعمل الخدمة</a></li>
          <li><a href="/pricing">الأسعار والباقات</a></li>
          <li><a href="/example">مثال التقرير</a></li>
          <li><a href="/upload">رفع ملف</a></li>
        </ul>
      </div>
      <div>
        <h4>الحساب والدعم</h4>
        <ul>
          <li><a href="/login">تسجيل الدخول</a></li>
          <li><a href="/account">حسابي وتقاريري</a></li>
          <li><a href="/support">الدعم والتواصل</a></li>
          <li><a href="/faq">الأسئلة الشائعة</a></li>
        </ul>
      </div>
      <div>
        <h4>قانوني</h4>
        <ul>
          <li><a href="/privacy">سياسة الخصوصية</a></li>
          <li><a href="/terms">الشروط والاسترداد</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-note">
      <span>© ${new Date().getFullYear()} بياناتك. كل الحقوق محفوظة.</span>
      <span>التحليل آلي ومبني على الملف الذي ترفعه. راجع النتائج قبل القرارات المهمة.</span>
    </div>
    ${demoNote}
  </div>
</footer>`;
}

function authHeader() {
  return `<header class="site-header site-header--auth">
  <div class="wrap nav">
    <a class="brand" href="/" aria-label="بياناتك — الصفحة الرئيسية">
      ${brandMark(36)}
      <span class="brand-text"><span class="brand-name">بياناتك</span></span>
    </a>
    <nav class="nav-links" aria-label="التنقل">
      <a href="/pricing">الأسعار</a>
      <a href="/example">مثال التقرير</a>
      <a class="btn btn--ghost btn--sm" href="/">الرئيسية</a>
    </nav>
  </div>
</header>`;
}

function layout({ title, description = '', user = null, active = '', body = '', scripts = [], bodyClass = '', settings = {}, payStatus = null, noFooter = false }) {
  const fullTitle = title ? `${title} · بياناتك` : 'بياناتك — افهم أرقامك. قرّر بثقة.';
  const isAuth = active === 'login' && !user;
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(fullTitle)}</title>
<meta name="description" content="${escape(description || 'ارفع ملف Excel أو CSV واحصل على لوحة مؤشرات وتقرير واضح مبني على بياناتك.')}">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles/main.css?v=${ASSET_V}">
<meta name="theme-color" content="#0A3245">
<meta name="bn-max-file-mb" content="${Number(settings.maxFileMb) || 20}">
${scripts.map((s) => `<script src="${s}?v=${ASSET_V}" defer></script>`).join('\n')}
</head>
<body class="${escape(bodyClass)}${isAuth ? ' page-auth' : ''}">
${isAuth ? authHeader() : header(user, active)}
<main id="main">
${body}
</main>
${noFooter || isAuth ? '' : footer(settings, payStatus)}
<script>
// شبكة أمان: لو Supabase رجّع توكنات الاستعادة على أي صفحة، نكمّل من صفحة التأكيد
(function () {
  var h = location.hash || '';
  if (h.indexOf('access_token=') > -1 && h.indexOf('type=recovery') > -1 && location.pathname !== '/auth/callback') {
    location.replace('/auth/callback' + h);
  }
})();
</script>
<script src="/js/app.js?v=${ASSET_V}" defer></script>
</body>
</html>`;
}

module.exports = { layout, escape, icon, brandMark, header, authHeader, footer, NAV };
