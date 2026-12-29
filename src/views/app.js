'use strict';
const { layout, escape, icon } = require('./layout');
const { pageShell } = require('./pages');
const { price } = require('./marketing');

function login({ user, settings, payStatus, next = '/upload', error = null, tab = 'login', values = {} }) {
  const isSignup = tab === 'signup';
  const fieldIcon = (name) => `<span class="field-icon">${icon(name, 18)}</span>`;
  const body = `
<section class="auth-page">
  <div class="auth-panel">
    <div class="auth-panel-inner">
      <p class="auth-eyebrow">${isSignup ? 'حساب جديد' : 'تسجيل الدخول'}</p>
      <h1 class="auth-title">${isSignup ? 'ابدأ تحليل بياناتك' : 'ادخل على حسابك'}</h1>
      <p class="auth-sub">${isSignup ? 'دقيقة واحدة وتشوف أول تقرير من ملف Excel أو CSV بتاعك.' : 'كمّل من حيث ما وقفت، وكل تقاريرك محفوظة في مكان واحد.'}</p>

      <nav class="tabs tabs--links" aria-label="تبديل بين الدخول وإنشاء حساب">
        <a href="/login?tab=login" class="${!isSignup ? 'is-active' : ''}" data-auth-tab="login" ${!isSignup ? 'aria-current="page"' : ''}>تسجيل الدخول</a>
        <a href="/login?tab=signup" class="${isSignup ? 'is-active' : ''}" data-auth-tab="signup" ${isSignup ? 'aria-current="page"' : ''}>حساب جديد</a>
      </nav>

      ${error ? `<div class="notice notice--danger" role="alert" style="margin-bottom:1.1rem">${icon('alert', 16)} <span>${escape(error)}</span></div>` : ''}

      <form method="post" action="/login" id="loginForm" class="auth-form ${!isSignup ? '' : 'hidden'}" data-auth-form>
        <input type="hidden" name="next" value="${escape(next)}">
        <div class="field">
          <label for="email">البريد الإلكتروني</label>
          <div class="field-control">${fieldIcon('mail')}<input class="input" id="email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="name@company.com" dir="ltr" required value="${escape(values.email || '')}"></div>
        </div>
        <div class="field">
          <label for="password">كلمة المرور</label>
          <div class="field-control">${fieldIcon('lock')}<input class="input" id="password" name="password" type="password" autocomplete="current-password" placeholder="••••••••" required>
            <button class="field-reveal" type="button" data-reveal="password" aria-label="إظهار كلمة المرور">${icon('eye', 18)}</button>
          </div>
        </div>
        <button class="btn btn--primary btn--block btn--lg" type="submit" data-submit-label="دخول">دخول</button>
        <p class="form-note" style="text-align:center"><a href="/forgot-password">نسيت كلمة المرور؟</a></p>
      </form>

      <form method="post" action="/signup" id="signupForm" class="auth-form ${isSignup ? '' : 'hidden'}" data-auth-form>
        <input type="hidden" name="next" value="${escape(next)}">
        <div class="field">
          <label for="name2">الاسم</label>
          <div class="field-control">${fieldIcon('users')}<input class="input" id="name2" name="name" autocomplete="name" placeholder="اسمك" required value="${escape(values.name || '')}"></div>
        </div>
        <div class="field">
          <label for="email2">البريد الإلكتروني</label>
          <div class="field-control">${fieldIcon('mail')}<input class="input" id="email2" name="email" type="email" inputmode="email" autocomplete="email" placeholder="name@company.com" dir="ltr" required value="${escape(values.email || '')}"></div>
        </div>
        <div class="field">
          <label for="password2">كلمة المرور</label>
          <div class="field-control">${fieldIcon('lock')}<input class="input" id="password2" name="password" type="password" autocomplete="new-password" placeholder="••••••••" minlength="8" required data-pw-source>
            <button class="field-reveal" type="button" data-reveal="password2" aria-label="إظهار كلمة المرور">${icon('eye', 18)}</button>
          </div>
          <ul class="pw-rules" data-pw-rules>
            <li data-rule="len">8 أحرف على الأقل</li>
            <li data-rule="num">فيه رقم</li>
          </ul>
        </div>
        <button class="btn btn--primary btn--block btn--lg" type="submit" data-submit-label="إنشاء الحساب">إنشاء الحساب</button>
        <p class="form-note">بإنشاء الحساب أنت موافق على <a href="/terms">الشروط</a> و<a href="/privacy">سياسة الخصوصية</a>.</p>
      </form>

      <ul class="auth-trust">
        <li>${icon('lock', 16)}<span>كلمة المرور مشفّرة (scrypt)</span></li>
        <li>${icon('clock', 16)}<span>الملفات تتحذف بعد ٣٠ يوم</span></li>
        <li>${icon('shield', 16)}<span>بياناتك مش بتتشارك مع حد</span></li>
      </ul>

      ${settings.demoMode !== false ? `<div class="auth-demo">${icon('info', 15)}<span>للعرض والتجربة: <span class="mono" dir="ltr">demo@baynatak.local</span> / <span class="mono" dir="ltr">Demo!2345</span></span></div>` : ''}
    </div>
  </div>

  <aside class="auth-aside" aria-hidden="true">
    <div class="auth-aside-inner">
      <div class="auth-aside-top">
        <span class="auth-aside-pill">${icon('spark', 15)} تحليل في دقايق</span>
        <h2>من ملف إكسل فوضوي…<br>للوحة مؤشرات تقرّر بيها.</h2>
        <p>ارفع ملفك، نراجع الأعمدة معاك، وبعد الدفع يطلع تقرير فيه الأرقام والملاحظات والتوصيات.</p>
      </div>
      <ul class="auth-points">
        <li><span class="auth-point-icon">${icon('upload', 18)}</span><div><strong>ارفع الملف زي ما هو</strong><span>Excel أو CSV — من غير أي تعديل</span></div></li>
        <li><span class="auth-point-icon">${icon('check', 18)}</span><div><strong>راجع الأعمدة قبل الدفع</strong><span>إحنا بنقترح الربط وأنت بتأكده</span></div></li>
        <li><span class="auth-point-icon">${icon('chart', 18)}</span><div><strong>تقرير جاهز للمشاركة</strong><span>مؤشرات + ملاحظات + توصيات</span></div></li>
      </ul>
      <div class="auth-preview">
        <div class="auth-preview-head"><span>لوحة المؤشرات</span><span class="auth-preview-dot"></span></div>
        <div class="auth-bars">
          <span style="height:38%"></span><span style="height:62%"></span><span style="height:47%"></span><span style="height:80%"></span><span style="height:58%"></span><span style="height:92%"></span><span style="height:70%"></span>
        </div>
        <div class="auth-preview-foot"><span>الإيراد</span><span>الطلبات</span><span>متوسط الطلب</span></div>
      </div>
    </div>
  </aside>
</section>`;
  return layout({ title: isSignup ? 'إنشاء حساب' : 'تسجيل الدخول', user, active: 'login', body, settings, payStatus, scripts: ['/js/app.js'] });
}

function upload({ user, settings, payStatus, businessTypes, plan = 'single', entitlement }) {
  const plans = settings.plans;
  const types = businessTypes.map((t) => `<button type="button" class="type-option" data-type="${escape(t.id)}" data-custom="${t.allowsCustom ? '1' : '0'}">${escape(t.label)}</button>`).join('');
  const body = `
<section class="section--tight" style="background:#fff;border-bottom:1px solid var(--line-2)">
  <div class="wrap">
    <div class="row-between">
      <div>
        <span class="badge">رفع الملف</span>
        <h1 style="font-size:clamp(1.6rem,3vw,2.3rem);margin:.6rem 0 .25rem">ارفع ملفك وراجع الأعمدة قبل الدفع</h1>
        <p class="muted" style="margin:0">بنفحص الملف ونعرض نوع كل عمود والمشاكل المؤثرة على الدقة. التقرير الكامل بعد تأكيد الدفع.</p>
      </div>
      <div class="notice notice--info" style="max-width:320px;font-size:.86rem">${icon('info', 16)} الحد الأقصى ${settings.maxFileMb} ميجابايت · XLSX / XLS / CSV</div>
    </div>
  </div>
</section>

<section class="section--tight">
  <div class="wrap grid grid--upload" style="gap:1.5rem" id="uploadLayout">
    <div class="stack">
      <!-- 1) نوع النشاط -->
      <div class="card">
        <div class="row-between" style="margin-bottom:.9rem">
          <div><span class="badge badge--navy">الخطوة ١</span><h3 style="margin:.4rem 0 0">إيه نوع نشاطك؟</h3></div>
          <span class="hint">الاختيار بيحدد نوع التحليل والمؤشرات المقترحة</span>
        </div>
        <div class="type-chips" id="typeGrid" role="group" aria-label="اختر نوع النشاط">${types}</div>
        <div class="field hidden" id="customTypeField" style="margin-top:.75rem">
          <label for="customType">اكتب مجال نشاطك</label>
          <input class="input" id="customType" placeholder="مثال: مكتب محاسبة">
        </div>
        <input type="hidden" id="domainValue" value="">
        <p class="hint" id="domainHint" style="margin-top:.7rem">اختار نوع النشاط الأول — ضغطة واحدة.</p>
      </div>

      <!-- 2) الملف -->
      <div class="card">
        <div class="row-between" style="margin-bottom:.9rem">
          <div><span class="badge badge--navy">الخطوة ٢</span><h3 style="margin:.4rem 0 0">ارفع الملف</h3></div>
        </div>
        <div class="dropzone" id="dropzone" tabindex="0" role="button" aria-label="اختيار ملف">
          <div class="dropzone-ico">${icon('upload', 24)}</div>
          <p style="margin:0 0 .25rem;font-weight:600">اسحب الملف هنا أو اضغط للاختيار</p>
          <p class="muted" style="margin:0;font-size:.9rem">XLSX أو XLS أو CSV — حتى ${settings.maxFileMb} ميجابايت</p>
          <input type="file" id="fileInput" accept=".xlsx,.xls,.csv" class="hidden">
        </div>
        <div id="fileSlot" class="hidden" style="margin-top:.9rem"></div>
        <div class="progress-steps hidden" id="progressBox" style="margin-top:1rem"></div>
        <div class="notice notice--warn hidden" id="uploadError" style="margin-top:.9rem"></div>
      </div>

      <!-- 3) المراجعة -->
      <div class="card hidden" id="reviewCard">
        <div class="row-between" style="margin-bottom:.9rem">
          <div><span class="badge badge--navy">الخطوة ٣</span><h3 style="margin:.4rem 0 0">مراجعة الأعمدة</h3></div>
          <span class="hint" id="reviewSummary"></span>
        </div>
        <div id="reviewBody"></div>
      </div>
    </div>

    <!-- الملخص -->
    <div class="card" style="position:sticky;top:88px">
      <h3 style="margin-bottom:.75rem">ملخص الطلب</h3>
      <div id="summaryDomain" class="row" style="justify-content:space-between;font-size:.92rem;padding:.5rem 0;border-bottom:1px solid var(--line-2)"><span class="muted">مجال النشاط</span><b>—</b></div>
      <div id="summaryFile" class="row" style="justify-content:space-between;font-size:.92rem;padding:.5rem 0;border-bottom:1px solid var(--line-2)"><span class="muted">الملف</span><b>—</b></div>
      <div id="summaryRows" class="row" style="justify-content:space-between;font-size:.92rem;padding:.5rem 0;border-bottom:1px solid var(--line-2)"><span class="muted">الصفوف</span><b>—</b></div>
      <div class="field" style="margin-top:.9rem">
        <label for="planSelect">الباقة</label>
        <select class="select" id="planSelect">
          <option value="single" ${plan === 'single' ? 'selected' : ''}>تحليل ملف واحد — ${price(plans.single.price)} ج.م</option>
          <option value="monthly" ${plan === 'monthly' ? 'selected' : ''}>اشتراك شهري — ${price(plans.monthly.price)} ج.م / شهر</option>
          <option value="yearly" ${plan === 'yearly' ? 'selected' : ''}>اشتراك سنوي — ${price(plans.yearly.price)} ج.م / سنة</option>
        </select>
      </div>
      <div class="row" style="justify-content:space-between;padding:.75rem 0;border-top:1px solid var(--line)">
        <span class="muted">الإجمالي</span><b style="font-family:var(--font-head);font-size:1.3rem" id="summaryTotal">${price(plans.single.price)} ج.م</b>
      </div>
      ${payStatus && !payStatus.isLive ? `<div class="notice notice--warn" style="font-size:.84rem;margin-bottom:.75rem">${icon('info', 16)} وضع تجريبي: مفيش خصم حقيقي.</div>` : ''}
      <button class="btn btn--primary btn--block" id="checkoutBtn" disabled>المتابعة للدفع</button>
      <p class="form-note" id="checkoutNote">ارفع ملفًا الأول. مش هيتخصم أي تحليل لو التحليل فشل بسبب خطأ في النظام.</p>
      ${entitlement && entitlement.allowed ? `<div class="notice notice--ok" style="margin-top:.75rem;font-size:.85rem">${icon('check', 16)} عندك ${entitlement.remaining} تحليل متاح في باقتك — مش هتحتاج تدفع تاني.</div>` : ''}
    </div>
  </div>
</section>
<script src="/js/upload.js" defer></script>`;
  return layout({
    title: 'رفع الملف ومراجعته', user, active: 'upload', body, settings, payStatus,
    description: 'ارفع ملف Excel أو CSV، اختر مجال نشاطك، وراجع الأعمدة والمشاكل قبل الدفع.',
  });
}

function payment({ user, order, settings, payStatus, error = null }) {
  const body = `
<section class="section">
  <div class="wrap-narrow">
    ${error ? `<div class="notice notice--danger" style="margin-bottom:1rem">${icon('alert', 16)} ${escape(error)}</div>` : ''}
    <div class="card card--pad-lg">
      <div class="row-between" style="margin-bottom:1rem">
        <div><span class="badge badge--warn">${escape(payStatus.label)}</span><h1 style="font-size:1.6rem;margin:.6rem 0 0">إتمام الدفع</h1></div>
        <span class="mono muted" style="font-size:.8rem">${escape(order.id)}</span>
      </div>
      <div class="table-wrap" style="margin-bottom:1rem">
        <table class="data">
          <tbody>
            <tr><th>الباقة</th><td>${escape(order.planLabel)}</td></tr>
            <tr><th>الملف</th><td>${escape(order.fileName)}</td></tr>
            <tr><th>مجال النشاط</th><td>${escape(order.domainLabel || order.domain)}</td></tr>
            <tr><th>المبلغ</th><td class="num"><b>${price(order.amount)} ${escape(order.currency)}</b></td></tr>
            <tr><th>الحالة</th><td><span class="badge badge--warn">بانتظار الدفع</span></td></tr>
          </tbody>
        </table>
      </div>
      ${payStatus.isLive
        ? `<p class="muted">هيتم تحويلك لصفحة الدفع المستضافة من Paymob. التحقق من الدفع بيتم على الخادم.</p>
           <a class="btn btn--primary btn--block" href="/pay/${escape(order.id)}/paymob">الانتقال لصفحة الدفع</a>`
        : `<div class="notice notice--warn" style="margin-bottom:1rem">${icon('info', 16)} <strong>وضع تجريبي.</strong> مفيش أي مبلغ بيتخصم ومفيش بوابة دفع حقيقية متصلة. تأكيد الدفع هنا بيسجّل الطلب كمدفوع تجريبيًا عشان تجرب التحليل والتقرير كامل.</div>
           <form method="post" action="/pay/${escape(order.id)}/mock-confirm">
             <button class="btn btn--primary btn--block btn--lg" type="submit">تأكيد الدفع (تجريبي)</button>
           </form>`}
      <form method="post" action="/pay/${escape(order.id)}/cancel" style="margin-top:.6rem">
        <button class="btn btn--quiet btn--block" type="submit">إلغاء الطلب</button>
      </form>
      <p class="form-note">مدة الاشتراك والتجديد والإلغاء وسياسة الاسترداد موضّحة في <a href="/terms">الشروط</a> قبل الدفع. مفيش تجديد تلقائي في النسخة الحالية.</p>
    </div>
  </div>
</section>`;
  return layout({ title: 'الدفع', user, body, settings, payStatus, description: 'إتمام الدفع وربط الطلب بالباقة.' });
}

function paymentResult({ user, order, settings, payStatus, status, reportId }) {
  const map = {
    success: { icon: 'check', cls: 'ok', title: 'تم الدفع', text: 'طلبك اتسجل كمدفوع وبدأ التحليل.' },
    failed: { icon: 'alert', cls: 'danger', title: 'الدفع لم يكتمل', text: 'الطلب اتسجل كفاشل. مفيش مبلغ اتخصم في الوضع التجريبي.' },
    canceled: { icon: 'info', cls: 'warn', title: 'تم إلغاء الطلب', text: 'الطلب ملغي. تقدر ترفع الملف وتجرب تاني وقت ما تحب.' },
  };
  const s = map[status] || map.failed;
  const body = `
<section class="section">
  <div class="wrap-narrow">
    <div class="card card--pad-lg" style="text-align:center">
      <div class="feature-ico" style="margin:0 auto 1rem;width:56px;height:56px;border-radius:16px">${icon(s.icon, 26)}</div>
      <h1 style="font-size:1.7rem">${s.title}</h1>
      <p class="muted">${s.text}</p>
      <div class="row" style="justify-content:center;margin-top:1rem">
        ${status === 'success' && reportId ? `<a class="btn btn--primary" href="/report/${escape(reportId)}">افتح التقرير</a>` : ''}
        ${status === 'success' && !reportId ? `<a class="btn btn--primary" href="/order/${escape(order.id)}">متابعة حالة التحليل</a>` : ''}
        ${status !== 'success' ? `<a class="btn btn--primary" href="/upload">ارفع ملف جديد</a>` : ''}
        <a class="btn btn--ghost" href="/account">حسابي</a>
      </div>
      <p class="hint" style="margin-top:1rem">رقم الطلب <span class="mono">${escape(order.id)}</span> · ${escape(order.planLabel)} · ${price(order.amount)} ${escape(order.currency)}</p>
    </div>
  </div>
</section>`;
  return layout({ title: s.title, user, body, settings, payStatus });
}

function orderStatus({ user, order, settings, payStatus }) {
  const report = order.reportId ? `<a class="btn btn--primary" href="/report/${escape(order.reportId)}">افتح التقرير</a>` : '';
  const body = `
<section class="section">
  <div class="wrap-narrow">
    <div class="card card--pad-lg" data-order="${escape(order.id)}">
      <div class="row-between"><h1 style="font-size:1.5rem;margin:0">حالة التحليل</h1><span class="mono muted" style="font-size:.8rem">${escape(order.id)}</span></div>
      <p class="muted" style="margin-top:.5rem">${escape(order.fileName)} · ${escape(order.planLabel)}</p>
      <div id="orderState" style="margin:1rem 0">
        <div class="progress-steps">
          <div class="progress-step ${['paid', 'analyzing', 'completed'].includes(order.status) ? 'is-done' : 'is-active'}"><span class="bullet">${['paid','analyzing','completed'].includes(order.status) ? '✓' : '•'}</span> الدفع مؤكد</div>
          <div class="progress-step ${order.status === 'analyzing' ? 'is-active' : order.status === 'completed' ? 'is-done' : ''}"><span class="bullet">${order.status === 'completed' ? '✓' : '•'}</span> جاري فحص الملف وتحليله</div>
          <div class="progress-step ${order.status === 'completed' ? 'is-done' : ''}"><span class="bullet">${order.status === 'completed' ? '✓' : '•'}</span> التقرير جاهز</div>
        </div>
      </div>
      ${order.status === 'failed' ? `<div class="notice notice--danger" style="margin-bottom:1rem">${icon('alert', 16)} ${escape(order.errorMessage || 'تعذّر التحليل.')} <form method="post" action="/order/${escape(order.id)}/retry" style="margin-top:.6rem"><button class="btn btn--sm" type="submit">إعادة المحاولة بدون خصم</button></form></div>` : ''}
      ${order.status === 'completed' ? report : `<p class="hint">الصفحة بتتحدث تلقائيًا لما التقرير يخلص.</p>`}
    </div>
  </div>
</section>`;
  return layout({ title: 'حالة التحليل', user, body, settings, payStatus, scripts: ['/js/order.js'] });
}

function account({ user, settings, payStatus, orders, reports, entitlement }) {
  const rows = reports.map((r) => `
    <tr>
      <td data-label="التقرير"><a href="/report/${escape(r.id)}">${escape(r.title)}</a><div class="hint">${escape(r.fileName)}</div></td>
      <td class="nowrap num" data-label="التاريخ">${escape((r.analyzedAt || '').slice(0, 10))}</td>
      <td class="num" data-label="الإجمالي">${price(r.summary && r.summary.revenue ? r.summary.revenue.value : null)}</td>
      <td data-label=""><a class="btn btn--sm btn--ghost" href="/report/${escape(r.id)}">فتح</a></td>
    </tr>`).join('');
  const orderRows = orders.slice(0, 8).map((o) => `
    <tr>
      <td class="mono" style="font-size:.8rem" data-label="الطلب">${escape(o.id)}</td>
      <td data-label="الملف">${escape(o.fileName)}</td>
      <td data-label="الباقة">${escape(o.planLabel)}</td>
      <td data-label="الحالة"><span class="badge ${o.status === 'completed' ? 'badge--ok' : o.status === 'failed' ? 'badge--danger' : 'badge--warn'}">${escape(statusLabel(o.status))}</span></td>
      <td class="num" data-label="المبلغ">${price(o.amount)} ${escape(o.currency)}</td>
    </tr>`).join('');
  const body = `
<section class="account-hero">
  <div class="wrap account-hero-inner">
    <div class="account-hero-text">
      <span class="account-hero-pill">${icon('spark', 15)} حسابي</span>
      <h1>أهلًا ${escape(user.name)}</h1>
      <p>${escape(user.email)} · باقة <strong>${escape(entitlement.planLabel)}</strong></p>
    </div>
    <div class="account-hero-actions">
      <a class="btn btn--primary" href="/upload">${icon('upload', 17)} رفع ملف جديد</a>
      <a class="btn btn--ghost" href="/logout">خروج</a>
    </div>
  </div>
</section>
<section class="section--tight">
  <div class="wrap stack">
    <div class="stat-row">
      <div class="kpi kpi--icon"><span class="kpi-icon">${icon('spark', 18)}</span><p class="kpi-label">الباقة الحالية</p><div class="kpi-value" style="font-size:1.25rem">${escape(entitlement.planLabel)}</div><div class="kpi-foot">${entitlement.expiresAt ? 'تنتهي ' + escape(entitlement.expiresAt.slice(0, 10)) : 'بدون تاريخ انتهاء'}</div></div>
      <div class="kpi kpi--icon"><span class="kpi-icon">${icon('chart', 18)}</span><p class="kpi-label">التحليلات المتاحة</p><div class="kpi-value">${entitlement.remaining}</div><div class="kpi-foot">${entitlement.type === 'subscription' ? `${entitlement.used} من ${entitlement.limit} مستخدم` : 'تحليل ملف واحد'}</div></div>
      <div class="kpi kpi--icon"><span class="kpi-icon">${icon('file', 18)}</span><p class="kpi-label">التقارير</p><div class="kpi-value">${reports.length}</div><div class="kpi-foot">محفوظة في حسابك</div></div>
      <div class="kpi kpi--icon"><span class="kpi-icon">${icon('clock', 18)}</span><p class="kpi-label">الطلبات</p><div class="kpi-value">${orders.length}</div><div class="kpi-foot">آخر ${Math.min(8, orders.length)} معروضين</div></div>
    </div>
    <div class="card">
      <div class="row-between" style="margin-bottom:.75rem"><h3 style="margin:0">تقاريري</h3><a class="btn btn--sm btn--ghost" href="/upload">تحليل جديد</a></div>
      ${reports.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>التقرير</th><th>التاريخ</th><th>الإجمالي</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted" style="margin:0">لسه مفيش تقارير. <a href="/upload">ارفع ملفك الأول</a>.</p>`}
    </div>
    <div class="card">
      <h3>طلباتي</h3>
      ${orders.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>الطلب</th><th>الملف</th><th>الباقة</th><th>الحالة</th><th>المبلغ</th></tr></thead><tbody>${orderRows}</tbody></table></div>` : `<p class="muted" style="margin:0">مفيش طلبات.</p>`}
    </div>
  </div>
</section>`;
  return layout({ title: 'حسابي', user, active: 'account', body, settings, payStatus });
}

function statusLabel(s) {
  return {
    pending_payment: 'بانتظار الدفع',
    paid: 'مدفوع',
    analyzing: 'قيد التحليل',
    completed: 'مكتمل',
    failed: 'فشل',
    canceled: 'ملغي',
  }[s] || s;
}

function forgot({ user, settings, payStatus, error = null, sent = false, email = '' }) {
  const body = `
<section class="auth-page">
  <div class="auth-panel">
    <div class="auth-panel-inner">
      <p class="auth-eyebrow">استعادة الحساب</p>
      <h1 class="auth-title">نسيت كلمة المرور؟</h1>
      <p class="auth-sub">اكتب بريدك، وهنبعتلك لينك تعيّن بيه كلمة مرور جديدة. اللينك صالح لمرة واحدة ومدة محدودة.</p>
      ${error ? `<div class="notice notice--danger" role="alert" style="margin-bottom:1.1rem">${icon('alert', 16)} <span>${escape(error)}</span></div>` : ''}
      ${sent ? `<div class="notice notice--ok" style="margin-bottom:1.1rem">${icon('check', 16)} <span>لو البريد ده مسجّل عندنا، بعتنالك لينك استعادة. بص على صندوق الوارد (والسبام).</span></div>` : ''}
      <form method="post" action="/forgot-password" class="auth-form">
        <div class="field">
          <label for="fp-email">البريد الإلكتروني</label>
          <div class="field-control"><span class="field-icon">${icon('mail', 18)}</span>
            <input class="input" id="fp-email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="name@company.com" dir="ltr" required value="${escape(email)}">
          </div>
        </div>
        <button class="btn btn--primary btn--block btn--lg" type="submit">ابعت لينك الاستعادة</button>
      </form>
      <p class="form-note" style="margin-top:1rem"><a href="/login">رجوع لتسجيل الدخول</a></p>
    </div>
  </div>
  <aside class="auth-aside" aria-hidden="true">
    <div class="auth-aside-inner">
      <span class="auth-aside-pill">${icon('shield', 15)} حسابك محمي</span>
      <h2>لينك واحد…<br>وكلمة مرور جديدة.</h2>
      <p>مش بنبعت كلمة المرور نفسها في أي إيميل. اللينك بيفتح صفحة تختار منها كلمة مرور جديدة، وبعدها الجلسات القديمة بتفضل زي ما هي.</p>
    </div>
  </aside>
</section>`;
  return layout({ title: 'استعادة كلمة المرور', user, active: 'login', body, settings, payStatus });
}

function resetPassword({ user, settings, payStatus, error = null }) {
  const body = `
<section class="auth-page">
  <div class="auth-panel">
    <div class="auth-panel-inner">
      <p class="auth-eyebrow">خطوة أخيرة</p>
      <h1 class="auth-title">عيّن كلمة مرور جديدة</h1>
      <p class="auth-sub">اختار كلمة مرور قوية (8 أحرف على الأقل) ومتستخدمهاش في مكان تاني.</p>
      ${error ? `<div class="notice notice--danger" role="alert" style="margin-bottom:1.1rem">${icon('alert', 16)} <span>${escape(error)}</span></div>` : ''}
      <form method="post" action="/reset-password" class="auth-form" data-auth-form>
        <div class="field">
          <label for="np">كلمة المرور الجديدة</label>
          <div class="field-control"><span class="field-icon">${icon('lock', 18)}</span>
            <input class="input" id="np" name="password" type="password" autocomplete="new-password" placeholder="••••••••" minlength="8" required data-pw-source>
            <button class="field-reveal" type="button" data-reveal="np" aria-label="إظهار كلمة المرور">${icon('eye', 18)}</button>
          </div>
          <ul class="pw-rules" data-pw-rules><li data-rule="len">8 أحرف على الأقل</li><li data-rule="num">فيه رقم</li></ul>
        </div>
        <div class="field">
          <label for="np2">تأكيد كلمة المرور</label>
          <div class="field-control"><span class="field-icon">${icon('lock', 18)}</span>
            <input class="input" id="np2" name="confirm" type="password" autocomplete="new-password" placeholder="••••••••" minlength="8" required>
          </div>
        </div>
        <button class="btn btn--primary btn--block btn--lg" type="submit" data-submit-label="حفظ ودخول">حفظ ودخول</button>
      </form>
    </div>
  </div>
  <aside class="auth-aside" aria-hidden="true">
    <div class="auth-aside-inner">
      <span class="auth-aside-pill">${icon('lock', 15)} أمان</span>
      <h2>كلمة مرور جديدة،<br>وحسابك زي ما هو.</h2>
      <p>تقاريرك وطلباتك مش هتتأثر. بعد الحفظ هتدخل على حسابك على طول.</p>
    </div>
  </aside>
</section>`;
  return layout({ title: 'كلمة مرور جديدة', user, active: 'login', body, settings, payStatus, scripts: ['/js/app.js'] });
}

function authCallback({ user, settings, payStatus }) {
  const body = `
<section class="auth-page">
  <div class="auth-panel">
    <div class="auth-panel-inner" id="cbBox">
      <p class="auth-eyebrow">استعادة الحساب</p>
      <h1 class="auth-title">بنتأكد من اللينك…</h1>
      <p class="auth-sub" id="cbMsg">لحظة واحدة.</p>
      <p class="form-note"><a href="/forgot-password">اطلب لينك جديد</a></p>
    </div>
  </div>
  <aside class="auth-aside" aria-hidden="true"><div class="auth-aside-inner">
    <span class="auth-aside-pill">${icon('shield', 15)} أمان</span>
    <h2>لينك لمرة واحدة.</h2>
    <p>لو اللينك انتهت صلاحيته، اطلب واحد جديد من نفس الصفحة.</p>
  </div></aside>
</section>
<script>
(function () {
  var box = document.getElementById('cbBox');
  var msg = document.getElementById('cbMsg');
  function fail(t) {
    var d = document.createElement('div');
    d.className = 'notice notice--danger';
    d.setAttribute('role', 'alert');
    d.textContent = t;
    box.insertBefore(d, box.querySelector('.form-note'));
    document.querySelector('.auth-title').textContent = 'اللينك مش صالح';
  }
  var hash = new URLSearchParams((location.hash || '').replace(/^#/, ''));
  var query = new URLSearchParams(location.search || '');
  var at = hash.get('access_token') || query.get('access_token');
  var rt = hash.get('refresh_token') || query.get('refresh_token') || '';
  var err = hash.get('error_description') || query.get('error_description') || query.get('error');
  if (err) return fail('اللينك انتهت صلاحيته أو مستخدم قبل كده. اطلب لينك جديد.');
  if (!at) return fail('مفيش توكن في اللينك. اطلب لينك استعادة جديد.');
  msg.textContent = 'ثانية واحدة…';
  fetch('/auth/recovery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ access_token: at, refresh_token: rt }) })
    .then(function (r) { if (r.ok) { location.replace('/reset-password'); } else { return r.json().then(function (j) { fail(j.error || 'تعذّر التحقق من اللينك.'); }); } })
    .catch(function () { fail('حصل خطأ في الاتصال. جرّب تفتح اللينك تاني.'); });
})();
</script>`;
  return layout({ title: 'تأكيد لينك الاستعادة', user, active: 'login', body, settings, payStatus });
}

module.exports = { login, forgot, resetPassword, authCallback, upload, payment, paymentResult, orderStatus, account, statusLabel };
