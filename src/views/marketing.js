'use strict';
const fs = require('fs');
const path = require('path');
const { layout, escape, icon, brandMark } = require('./layout');

function asset(name) {
  try {
    return fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'assets', name), 'utf8').replace(/<\?xml[^>]*\?>/, '');
  } catch (_e) {
    return '';
  }
}

// تنسيق الأرقام بأمان: أي قيمة مش رقم حقيقي تطلع «—» بدل NaN
const price = (n) => {
  const v = typeof n === 'number' ? n : Number(n);
  if (n === null || n === undefined || n === '' || !Number.isFinite(v)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v);
};

function home({ user, settings, payStatus }) {
  const heroArt = asset('hero-dashboard.svg');
  const plans = settings.plans;
  const body = `
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <span class="hero-kicker"><span class="dot"></span> تحليل ملفات Excel وCSV بالعربي</span>
      <h1>افهم أرقامك. <span class="accent">قرّر بثقة.</span></h1>
      <p class="lead">${escape(settings.siteTexts.heroSubtitle)}</p>
      <div class="hero-actions">
        <a class="btn btn--primary btn--lg" href="/upload">حلّل ملفك ${icon('arrowLeft', 18)}</a>
        <a class="btn btn--ghost btn--lg" href="/example">شاهد مثال التقرير</a>
      </div>
      <p class="hero-note">${icon('info', 16)} ${escape(settings.siteTexts.startingPriceNote)}</p>
    </div>
    <div class="hero-art reveal" aria-hidden="false">
      ${heroArt}
      <div class="hero-badge">${icon('info', 16)} <span>معاينة للعرض فقط — <b>بيانات تجريبية</b></span></div>
    </div>
  </div>
</section>

<section class="section--tight" style="background:#fff;border-bottom:1px solid var(--line-2)">
  <div class="wrap grid grid-3">
    <div class="feature reveal">
      <div class="feature-ico">${icon('chart', 20)}</div>
      <div><h3>مؤشرات من ملفك</h3><p>كل رقم محسوب من صفوف ملفك، ومعه طريقة الحساب والأعمدة اللي بنى عليها.</p></div>
    </div>
    <div class="feature reveal" style="--d:80ms">
      <div class="feature-ico">${icon('alert', 20)}</div>
      <div><h3>ملاحظات جودة البيانات</h3><p>ناقص، مكرر، تواريخ غير واضحة — بنقول لك قبل ما تعتمد على النتيجة.</p></div>
    </div>
    <div class="feature reveal" style="--d:160ms">
      <div class="feature-ico">${icon('shield', 20)}</div>
      <div><h3>ملفاتك خاصة</h3><p>تخزين خاص غير عام، وحذف تلقائي للملف الأصلي بعد 30 يومًا أو فور طلبك.</p></div>
    </div>
  </div>
</section>

<section class="section" id="how">
  <div class="wrap">
    <div class="row-between" style="margin-bottom:1.75rem">
      <div>
        <span class="badge">كيف تعمل الخدمة</span>
        <h2 style="margin-top:.75rem">خمس خطوات من الملف للتقرير</h2>
        <p class="muted" style="max-width:60ch;margin:0">مفيش إعداد معقد. تختار نشاطك، ترفع الملف، تراجع الأعمدة اللي النظام تعرّف عليها، تدفع، وتستلم التحليل.</p>
      </div>
      <a class="btn btn--ghost" href="/upload">ابدأ الآن</a>
    </div>
    <div class="steps">
      <div class="step reveal"><div class="step-num">1</div><div><h3>اختر مجال نشاطك</h3><p>سوبرماركت، صيدلية، كافيه، مصنع، متجر إلكتروني… الاختيار بيحدد نوع التحليل والمؤشرات المقترحة.</p></div></div>
      <div class="step reveal" style="--d:60ms"><div class="step-num">2</div><div><h3>ارفع الملف</h3><p>XLSX أو XLS أو CSV. بنفحص النوع والحجم، ونقرا أسماء الأوراق والأعمدة وعدد الصفوف.</p></div></div>
      <div class="step reveal" style="--d:120ms"><div class="step-num">3</div><div><h3>راجع الأعمدة</h3><p>بنعرض نوع كل عمود (تاريخ، منتج، كمية، سعر، قيمة، فئة) وتقدر تعدّله، وبنوضّح المشاكل اللي ممكن تأثر على الدقة.</p></div></div>
      <div class="step reveal" style="--d:180ms"><div class="step-num">4</div><div><h3>ادفع</h3><p>تحليل ملف واحد أو اشتراك. الدفع مربوط بالطلب والباقة الصح، والتحقق على الخادم قبل تفعيل الخدمة.</p></div></div>
      <div class="step reveal" style="--d:240ms"><div class="step-num">5</div><div><h3>استلم التحليل والتقرير</h3><p>لوحة مؤشرات ورسوم وتقرير مكتوب: أهم ما ظهر في بياناتك، وملاحظات تحتاج انتباهك، والدليل وراء كل ملاحظة.</p></div></div>
    </div>
  </div>
</section>

<section class="section section--alt">
  <div class="wrap">
    <span class="badge">العميل بياخد إيه</span>
    <h2 style="margin-top:.75rem">مش مجرد أرقام على شاشة</h2>
    <div class="grid grid-4" style="margin-top:1.5rem">
      <div class="card card-hover reveal"><div class="feature-ico" style="margin-bottom:.75rem">${icon('chart', 20)}</div><h3>لوحة مؤشرات</h3><p class="muted" style="font-size:.93rem;margin:0">بطاقات مؤشرات ورسوم بعناوين ومحاور مفهومة، بفلترة للفترة والفئة لو البيانات تسمح.</p></div>
      <div class="card card-hover reveal" style="--d:70ms"><div class="feature-ico" style="margin-bottom:.75rem">${icon('file', 20)}</div><h3>تقرير مكتوب</h3><p class="muted" style="font-size:.93rem;margin:0">«أهم ما ظهر في بياناتك» و«ملاحظات تحتاج انتباهك» بلغة واضحة، مع الدليل وراء كل ملاحظة.</p></div>
      <div class="card card-hover reveal" style="--d:140ms"><div class="feature-ico" style="margin-bottom:.75rem">${icon('spark', 20)}</div><h3>طريقة الحساب</h3><p class="muted" style="font-size:.93rem;margin:0">لكل مؤشر: معناه، وطريقة حسابه، والفترة، والأعمدة اللي استند عليها. مفيش رقم بلا مصدر.</p></div>
      <div class="card card-hover reveal" style="--d:210ms"><div class="feature-ico" style="margin-bottom:.75rem">${icon('trash', 20)}</div><h3>تحكم في ملفك</h3><p class="muted" style="font-size:.93rem;margin:0">تحذف الملف والتقرير وقت ما تحب. الملف الأصلي بيتحذف تلقائيًا بعد 30 يومًا من اكتمال التحليل.</p></div>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap grid grid-2" style="align-items:center;gap:clamp(1.5rem,4vw,3rem)">
    <div>
      <span class="badge">التحليل بيشتغل إزاي</span>
      <h2 style="margin-top:.75rem">حساب برمجي دقيق، وشرح بلغة مفهومة</h2>
      <p class="lead">المحرك بيقرا كل عمود ويحدد نوعه من اسمه وقيمه، ويحسب المؤشرات اللي بياناتك بتسمح بيها بس. لو عمود ناقص، بيقول لك إن المؤشر غير متاح بدل ما يخمّن.</p>
      <div class="stack">
        <div class="feature"><div class="feature-ico">${icon('file', 18)}</div><div><h3>قراءة الأعمدة</h3><p>تواريخ بصيغ مختلفة، أرقام بأرقام عربية أو فواصل آلاف، وعملات مكتوبة. وبنرصد التواريخ القابلة للتبديل (03/04).</p></div></div>
        <div class="feature"><div class="feature-ico">${icon('chart', 18)}</div><div><h3>حساب المؤشرات</h3><p>إجمالي القيمة، الكميات، متوسط قيمة البند أو الطلب، الأعلى بيعًا، والتغيّر حسب اليوم والشهر.</p></div></div>
        <div class="feature"><div class="feature-ico">${icon('alert', 18)}</div><div><h3>جودة البيانات</h3><p>ناقص، مكرر، أعمدة فاضية، قيم سالبة، وتواريخ غير مفهومة — كلها بتظهر مع تأثيرها على دقة التقرير.</p></div></div>
      </div>
    </div>
    <div class="card card--pad-lg reveal" style="background:linear-gradient(180deg,#fff,#F7FBFA)">
      <h3 style="margin-bottom:1rem">اللي مش بنعمله</h3>
      <ul class="price-list" style="font-size:.95rem">
        <li>${icon('check', 16)}<span>مش بنخترع أرقام أو نتائج تجريبية تتعرض كتحليل حقيقي.</span></li>
        <li>${icon('check', 16)}<span>مش بنعتبر كل ملف مبيعات: بنعرض تفسيرنا للأعمدة قبل الاعتماد عليه.</span></li>
        <li>${icon('check', 16)}<span>مش بنجمع سعر الوحدة كأنه إجمالي مبيعات، ولا بنعتبر الصفوف طلبات إلا لو فيه رقم طلب.</span></li>
        <li>${icon('check', 16)}<span>مش بنستنتج أسباب مش موجودة في البيانات، ولا أي استنتاج صحي من بيانات صيدلية أو عيادة.</span></li>
      </ul>
    </div>
  </div>
</section>

<section class="section section--alt">
  <div class="wrap grid grid-2" style="align-items:center;gap:clamp(1.5rem,4vw,3rem)">
    <div class="card card--pad-lg reveal">
      <div class="row" style="gap:.6rem;margin-bottom:.5rem">${icon('shield', 22)} <strong style="color:var(--navy-800)">الملفات بتتحمي إزاي</strong></div>
      <ul class="price-list" style="font-size:.95rem">
        <li>${icon('lock', 16)}<span>تخزين خاص غير عام. مفيش رابط مباشر دائم للملف الأصلي.</span></li>
        <li>${icon('clock', 16)}<span>حذف تلقائي للملف الأصلي بعد 30 يومًا من اكتمال التحليل.</span></li>
        <li>${icon('users', 16)}<span>كل ملف وتقرير تابع لصاحب الحساب، والتحقق من الصلاحية على الخادم في كل طلب.</span></li>
        <li>${icon('alert', 16)}<span>مفيش إرسال صفوف خام لأي خدمة ذكاء اصطناعي، ولا استخدام ملفات العملاء في أمثلة عامة.</span></li>
      </ul>
      <a href="/privacy" style="font-size:.92rem;display:inline-block;margin-top:.9rem">اقرأ سياسة الخصوصية ${icon('arrowLeft', 14)}</a>
    </div>
    <div class="center reveal">
      <div style="max-width:260px;margin-inline:auto">${asset('illus-security.svg')}</div>
      <h2 style="margin-top:1rem">بياناتك تفضل بياناتك</h2>
      <p class="muted" style="max-width:46ch;margin-inline:auto">بنحتفظ بالملف الأصلي للفترة اللازمة لإنتاج التقرير ومراجعة الطلب فقط، وبعدها بيتحذف. التقرير يفضل في حسابك طول اشتراكك، وتقدر تحذفه وقت ما تحب.</p>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="row-between" style="margin-bottom:1.5rem">
      <div>
        <span class="badge badge--muted">معاينة التقرير</span>
        <h2 style="margin-top:.75rem">شكل التقرير اللي بتستلمه</h2>
      </div>
      <a class="btn btn--ghost" href="/example">شاهد المثال الكامل</a>
    </div>
    <div class="notice notice--warn" style="margin-bottom:1.25rem">${icon('info', 16)} المعاينة دي <strong>بيانات تجريبية</strong> للعرض فقط، مش نتائج عميل حقيقي.</div>
    <div class="kpis">
      <div class="kpi reveal"><p class="kpi-label">إجمالي المبيعات</p><div class="kpi-value">48,603.50 <small>ج.م</small></div><div class="kpi-foot">مجموع عمود «الإجمالي» · بيانات تجريبية</div></div>
      <div class="kpi reveal" style="--d:60ms"><p class="kpi-label">عدد الطلبات</p><div class="kpi-value">120</div><div class="kpi-foot">أرقام طلبات مختلفة · بيانات تجريبية</div></div>
      <div class="kpi reveal" style="--d:120ms"><p class="kpi-label">إجمالي الكميات</p><div class="kpi-value">1,106</div><div class="kpi-foot">مجموع عمود «الكمية» · بيانات تجريبية</div></div>
      <div class="kpi reveal" style="--d:180ms"><p class="kpi-label">جودة البيانات</p><div class="kpi-value">0 <small>صف مكرر</small></div><div class="kpi-foot">فحص التكرار والنقص · بيانات تجريبية</div></div>
    </div>
  </div>
</section>

<section class="section section--alt" id="pricing">
  <div class="wrap">
    <div class="center" style="max-width:60ch;margin-inline:auto;margin-bottom:2rem">
      <span class="badge">الأسعار</span>
      <h2 style="margin-top:.75rem">باقة واحدة بسيطة، أو اشتراك لو الشغل مستمر</h2>
      <p class="muted">كل الأسعار بالجنيه المصري. الأسعار والحدود قابلة للتعديل من لوحة الإدارة قبل الإطلاق.</p>
    </div>
    <div class="price-grid">
      <div class="price-card">
        <p class="price-name">تحليل ملف واحد</p>
        <div class="price-amount">${price(plans.single.price)} <span class="cur">ج.م / مرة</span></div>
        <p class="price-sub">ملف واحد + تقرير + لوحة</p>
        <ul class="price-list">
          <li>${icon('check', 16)}<span>ملف واحد حتى ${plans.single.maxFileMb} ميجابايت</span></li>
          <li>${icon('check', 16)}<span>لوحة مؤشرات وتقرير كامل</span></li>
          <li>${icon('check', 16)}<span>بدون تجديد تلقائي</span></li>
        </ul>
        <a class="btn btn--ghost" href="/upload?plan=single">حلّل ملفًا واحدًا</a>
      </div>
      <div class="price-card price-card--feature">
        <p class="price-name">اشتراك شهري</p>
        <div class="price-amount">${price(plans.monthly.price)} <span class="cur">ج.م / شهر</span></div>
        <p class="price-sub">حتى ${plans.monthly.filesPerPeriod} ملف شهريًا · مستخدم واحد</p>
        <ul class="price-list">
          <li>${icon('check', 16)}<span>حتى ${plans.monthly.filesPerPeriod} ملف كل شهر</span></li>
          <li>${icon('check', 16)}<span>حد أقصى ${plans.monthly.maxFileMb} ميجابايت للملف</span></li>
          <li>${icon('check', 16)}<span>مستخدم واحد</span></li>
        </ul>
        <a class="btn btn--primary" href="/upload?plan=monthly">اشترك شهريًا</a>
      </div>
      <div class="price-card">
        <p class="price-name">اشتراك سنوي</p>
        <div class="price-amount">${price(plans.yearly.price)} <span class="cur">ج.م / سنة</span></div>
        <p class="price-sub">مقدمًا · يعادل ${price(plans.yearly.monthlyEquivalent || 1500)} ج.م شهريًا</p>
        <ul class="price-list">
          <li>${icon('check', 16)}<span>نفس حدود الشهري لمدة سنة</span></li>
          <li>${icon('check', 16)}<span>توفير ${price(plans.yearly.savingVsMonthly || 6000)} ج.م مقارنة بالدفع الشهري</span></li>
          <li>${icon('check', 16)}<span>مستخدم واحد · ${plans.yearly.maxFileMb} ميجابايت للملف</span></li>
        </ul>
        <a class="btn btn--ghost" href="/upload?plan=yearly">اشترك سنويًا</a>
      </div>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap grid grid-2" style="gap:2rem">
    <div>
      <span class="badge">الأسئلة الشائعة</span>
      <h2 style="margin-top:.75rem">أسئلة بتتكرر</h2>
      <p class="muted">أشهر ${Math.min(3, (settings.faqs || []).length || 3)} أسئلة. عندك سؤال تاني؟ <a href="/support">كلّم الدعم</a>.</p>
      <a class="btn btn--ghost" href="/faq">كل الأسئلة</a>
    </div>
    <div class="stack">
      <div class="card card--flat reveal"><h3 style="font-size:1rem">هل التحليل بيقرأ ملفي فعلًا؟</h3><p class="muted" style="margin:0;font-size:.93rem">نعم. النظام يقرأ الأوراق والأعمدة والصفوف ويحسب المؤشرات برمجيًا. مفيش نتائج ثابتة بتتعرض كتحليل.</p></div>
      <div class="card card--flat reveal" style="--d:70ms"><h3 style="font-size:1rem">هل تعدّلون ملفي الأصلي؟</h3><p class="muted" style="margin:0;font-size:.93rem">لا. الملف يُقرأ فقط ويُحفظ في تخزين خاص، ويتحذف بعد 30 يومًا أو فور طلبك.</p></div>
      <div class="card card--flat reveal" style="--d:140ms"><h3 style="font-size:1rem">إيه اللي يحصل لو الملف مش مناسب؟</h3><p class="muted" style="margin:0;font-size:.93rem">بنقول لك قبل الدفع، ومش بناخد فلوس على ملف مش قابل للتحليل.</p></div>
    </div>
  </div>
</section>

<section class="section--tight" style="background:linear-gradient(180deg,#0A3245,#0E4257);color:#DCE9EE">
  <div class="wrap row-between" style="padding:clamp(1.5rem,4vw,2.5rem) 0">
    <div>
      <h2 style="color:#fff;margin-bottom:.35rem">جاهز تشوف أرقامك بوضوح؟</h2>
      <p style="margin:0;color:#B9D3DC">ارفع ملفك، راجع الأعمدة، وادفع بعد ما تتأكد إن الملف مناسب.</p>
    </div>
    <div class="row">
      <a class="btn btn--primary btn--lg" href="/upload">حلّل ملفك</a>
      <a class="btn btn--ghost btn--lg" href="/example" style="--btn-bg:transparent;--btn-fg:#fff;--btn-bd:rgba(255,255,255,.35)">شاهد المثال</a>
    </div>
  </div>
</section>`;
  return layout({
    title: 'افهم أرقامك. قرّر بثقة.',
    description: settings.siteTexts.heroSubtitle,
    user, active: 'home', body, settings, payStatus,
  });
}

module.exports = { home, asset, price };
