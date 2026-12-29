'use strict';
const { layout, escape, icon } = require('./layout');
const { price } = require('./marketing');

function pageShell({ title, kicker, heading, intro, body, user, active, settings, payStatus, narrow = true }) {
  return layout({
    title,
    description: intro,
    user,
    active,
    settings,
    payStatus,
    body: `
<section class="section--tight" style="background:linear-gradient(180deg,#fff,var(--bg));border-bottom:1px solid var(--line-2)">
  <div class="${narrow ? 'wrap-narrow' : 'wrap'}">
    ${kicker ? `<span class="badge">${escape(kicker)}</span>` : ''}
    <h1 style="font-size:clamp(1.8rem,3.4vw,2.6rem);margin-top:.75rem">${escape(heading)}</h1>
    ${intro ? `<p class="lead" style="margin-bottom:0">${escape(intro)}</p>` : ''}
  </div>
</section>
${body}`,
  });
}

function pricing({ user, settings, payStatus }) {
  const p = settings.plans;
  const yearly = { ...p.yearly, monthlyEquivalent: p.yearly.monthlyEquivalent || Math.round(p.yearly.price / 12), savingVsMonthly: p.yearly.savingVsMonthly || p.monthly.price * 12 - p.yearly.price };
  const body = `
<section class="section">
  <div class="wrap">
    <div class="price-grid">
      <div class="price-card reveal">
        <p class="price-name">تحليل ملف واحد</p>
        <div class="price-amount">${price(p.single.price)} <span class="cur">ج.م</span></div>
        <p class="price-sub">دفعة واحدة — بدون تجديد تلقائي</p>
        <ul class="price-list">
          <li>${icon('check', 16)}<span>ملف واحد حتى ${p.single.maxFileMb} ميجابايت</span></li>
          <li>${icon('check', 16)}<span>تقرير كامل + لوحة مؤشرات</span></li>
          <li>${icon('check', 16)}<span>التقرير يفضل في حسابك وتقدر تحذفه وقت ما تحب</span></li>
        </ul>
        <a class="btn btn--ghost btn--block" href="/upload?plan=single">حلّل ملفًا واحدًا</a>
      </div>
      <div class="price-card price-card--feature reveal" style="--d:70ms">
        <p class="price-name">اشتراك شهري</p>
        <div class="price-amount">${price(p.monthly.price)} <span class="cur">ج.م / شهر</span></div>
        <p class="price-sub">حتى ${p.monthly.filesPerPeriod} ملف شهريًا · مستخدم واحد</p>
        <ul class="price-list">
          <li>${icon('check', 16)}<span>${p.monthly.filesPerPeriod} ملف كل شهر</span></li>
          <li>${icon('check', 16)}<span>حد أقصى ${p.monthly.maxFileMb} ميجابايت للملف</span></li>
          <li>${icon('check', 16)}<span>مدة الاشتراك 30 يومًا من تاريخ الدفع</span></li>
          <li>${icon('check', 16)}<span>بدون تجديد تلقائي في النسخة الحالية</span></li>
        </ul>
        <a class="btn btn--primary btn--block" href="/upload?plan=monthly">اشترك شهريًا</a>
      </div>
      <div class="price-card reveal" style="--d:140ms">
        <p class="price-name">اشتراك سنوي</p>
        <div class="price-amount">${price(yearly.price)} <span class="cur">ج.م / سنة</span></div>
        <p class="price-sub">مقدمًا · يعادل ${price(yearly.monthlyEquivalent)} ج.م شهريًا</p>
        <ul class="price-list">
          <li>${icon('check', 16)}<span>نفس حدود الشهري لمدة سنة كاملة</span></li>
          <li>${icon('check', 16)}<span>توفير ${price(yearly.savingVsMonthly)} ج.م مقارنة بالدفع الشهري لمدة سنة</span></li>
          <li>${icon('check', 16)}<span>مدة الاشتراك 365 يومًا من تاريخ الدفع</span></li>
        </ul>
        <a class="btn btn--ghost btn--block" href="/upload?plan=yearly">اشترك سنويًا</a>
      </div>
    </div>

    <div class="grid grid-2" style="margin-top:2rem">
      <div class="card">
        <h3>قبل ما تدفع، اعرف ده</h3>
        <ul class="price-list" style="font-size:.94rem">
          <li>${icon('check', 16)}<span>مدة الاشتراك: 30 يومًا للشهري و365 يومًا للسنوي، من لحظة تأكيد الدفع.</span></li>
          <li>${icon('check', 16)}<span>التجديد: مفيش تجديد تلقائي في النسخة الحالية. الاشتراك بينتهي ومش بيتجدد لوحده.</span></li>
          <li>${icon('check', 16)}<span>الإلغاء: تقدر تلغي الاشتراك من حسابك، والخدمة تفضل لحد آخر المدة المدفوعة.</span></li>
          <li>${icon('check', 16)}<span>الاسترداد: تفاصيله في <a href="/terms">الشروط وسياسة الاسترداد</a>.</span></li>
          <li>${icon('check', 16)}<span>لو التحليل فشل بسبب خطأ في النظام، ما بيتخصمش منك تحليل، وتقدر تعيد المحاولة.</span></li>
        </ul>
      </div>
      <div class="card">
        <h3>الحدود</h3>
        <table class="data" style="width:100%">
          <thead><tr><th>البند</th><th>الحد</th></tr></thead>
          <tbody>
            <tr><td>حجم الملف</td><td>${p.single.maxFileMb} ميجابايت (قابل للتعديل من الإدارة)</td></tr>
            <tr><td>الملفات في الشهر</td><td>${p.monthly.filesPerPeriod} ملف</td></tr>
            <tr><td>المستخدمون</td><td>مستخدم واحد لكل اشتراك</td></tr>
            <tr><td>أنواع الملفات</td><td>XLSX · XLS · CSV</td></tr>
            <tr><td>حذف الملف الأصلي</td><td>بعد 30 يومًا من اكتمال التحليل أو فور طلبك</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="notice notice--info" style="margin-top:1.5rem">${icon('info', 16)} الأسعار والحدود دي قابلة للتعديل من لوحة الإدارة قبل الإطلاق. ${payStatus && !payStatus.isLive ? '<strong>وضع الدفع الحالي تجريبي معلَّم، ومفيش أي مبلغ بيتخصم.</strong>' : ''}</div>
  </div>
</section>`;
  return pageShell({
    title: 'الأسعار والباقات',
    kicker: 'الأسعار',
    heading: 'أسعار واضحة، بدون مفاجآت',
    intro: 'تحليل ملف واحد بـ420 جنيهًا، أو اشتراك شهري أو سنوي لو شغلك مستمر. كل الأسعار بالجنيه المصري.',
    body, user, active: 'pricing', settings, payStatus, narrow: false,
  });
}

function faq({ user, settings, payStatus }) {
  const items = (settings.faqs || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const body = `
<section class="section">
  <div class="wrap-narrow stack">
    ${items.map((f, i) => `
    <details class="card card--flat reveal" style="--d:${i * 40}ms" ${i === 0 ? 'open' : ''}>
      <summary style="cursor:pointer;font-family:var(--font-head);font-weight:700;font-size:1.02rem;color:var(--navy-900);list-style:none">${escape(f.q)}</summary>
      <p class="muted" style="margin:.75rem 0 0;font-size:.96rem">${escape(f.a)}</p>
    </details>`).join('')}
    <div class="notice notice--info" style="margin-top:.5rem">${icon('info', 16)} لو سؤالك مش موجود، ابعت من <a href="/support">صفحة الدعم</a> مع رقم الطلب.</div>
  </div>
</section>`;
  return pageShell({
    title: 'الأسئلة الشائعة',
    kicker: 'الأسئلة الشائعة',
    heading: 'أسئلة بتتكرر',
    intro: 'إجابات مباشرة عن التحليل والملفات والدفع والخصوصية.',
    body, user, active: 'faq', settings, payStatus,
  });
}

function privacy({ user, settings, payStatus }) {
  const contact = settings.supportEmail
    ? `على البريد <a href="mailto:${escape(settings.supportEmail)}">${escape(settings.supportEmail)}</a>`
    : 'من خلال <a href="/support">صفحة الدعم</a> (بريد الدعم لسه مش متظبط في الإعدادات)';
  const body = `
<section class="section">
  <div class="wrap-narrow card card--pad-lg">
    <p class="muted" style="font-size:.88rem">آخر تحديث: ديسمبر 2026 · النسخة الأولى قبل الإطلاق</p>
    <h2>١. البيانات اللي بنجمعها</h2>
    <ul>
      <li>بيانات الحساب: الاسم والبريد الإلكتروني وكلمة مرور مشفّرة.</li>
      <li>الملف اللي ترفعه (Excel/CSV) والمعلومات المستخرجة منه لحساب التقرير.</li>
      <li>بيانات الطلبات والدفع: الباقة، حالة الدفع، ومعرّف العملية عند مزود الدفع. إحنا مش بنحتفظ ببيانات البطاقة.</li>
      <li>سجلات تشغيل محدودة: وقت الرفع، حالة التحليل، والأخطاء — بدون محتوى صفوف الملف.</li>
    </ul>
    <h2>٢. ليه بنجمعها</h2>
    <p>لتشغيل التحليل وإنتاج التقرير، وتأكيد الدفع وربطه بالطلب الصح، ودعمك لو حصلت مشكلة، وحماية الخدمة من إساءة الاستخدام.</p>
    <h2>٣. مدة الاحتفاظ</h2>
    <ul>
      <li>الملف الأصلي: حتى 30 يومًا من اكتمال التحليل، ثم يُحذف تلقائيًا. لو طلبت الحذف، بيتحذف فورًا.</li>
      <li>التقرير والنتائج: يفضل في حسابك طول مدة اشتراكك، وتقدر تحذفه وقت ما تحب.</li>
      <li>بيانات الحساب: لحد ما تطلب حذف الحساب.</li>
    </ul>
    <h2>٤. طريقة الحذف</h2>
    <p>من صفحة التقرير فيه زر «حذف الملف والتقرير». حذف الملف الأصلي بيتم فورًا. حذف الحساب بالكامل بيتم بالتواصل مع الدعم.</p>
    <h2>٥. مين يصل للبيانات</h2>
    <p>الملفات والتقارير خاصة بصاحب الحساب، والتحقق من الصلاحية بيتم على الخادم في كل طلب — مش بمجرد تغيير الرابط. فريق الدعم بيشوف بيانات الطلب وحالته، ومش بيشوف محتوى ملفك إلا لو ده لازم لمعالجة مشكلة وطلبتها.</p>
    <h2>٦. الذكاء الاصطناعي</h2>
    <p>التحليل الحالي حسابي بالكامل داخل النظام. مفيش إرسال صفوف خام أو بيانات حساسة لأي خدمة ذكاء اصطناعي. أي طبقة شرح لغوية مستقبلية هتشتغل على ملخصات محسوبة ومحدودة فقط، وبموافقة صريحة قبل أي استخدام لملفاتك في أمثلة عامة أو تدريب نماذج.</p>
    <h2>٧. ملفات تعريف الارتباط</h2>
    <p>بنستخدم كوكيز ضرورية فقط لجلسة تسجيل الدخول. مفيش كوكيز تتبّع إعلاني.</p>
    <h2>٨. حقوقك</h2>
    <p>تقدر تطلب نسخة من بياناتك، أو تصحيحها، أو حذفها. التواصل ${contact}.</p>
    <div class="notice notice--warn" style="margin-top:1.5rem">${icon('info', 16)} <strong>قبل الإطلاق:</strong> النص ده لازم يُراجع قانونيًا، وتُضاف بيانات الكيان القانوني وبريد الدعم الرسمي. مفيش بيانات قانونية مخترعة هنا.</div>
  </div>
</section>`;
  return pageShell({
    title: 'سياسة الخصوصية', kicker: 'قانوني', heading: 'سياسة الخصوصية',
    intro: 'إيه البيانات اللي بنجمعها، وليه، ومدة الاحتفاظ، وإزاي تحذفها.', body, user, active: '', settings, payStatus,
  });
}

function terms({ user, settings, payStatus }) {
  const contact = settings.supportEmail ? escape(settings.supportEmail) : 'صفحة الدعم';
  const body = `
<section class="section">
  <div class="wrap-narrow card card--pad-lg">
    <p class="muted" style="font-size:.88rem">آخر تحديث: ديسمبر 2026 · النسخة الأولى قبل الإطلاق</p>
    <h2>١. الخدمة</h2>
    <p>«بياناتك» خدمة تحليل ملفات Excel/CSV: تقرأ الملف وتحسب مؤشرات وملاحظات وتقدمها في لوحة وتقرير. التحليل آلي، والنتائج بتعتمد على جودة الملف اللي ترفعه. الخدمة مش بديل عن مراجعة محاسب أو مستشار.</p>
    <h2>٢. الحساب</h2>
    <p>لازم حساب صحيح وبيانات دقيقة. أنت مسؤول عن سرية كلمة المرور وعن كل استخدام لحسابك. ممنوع مشاركة الحساب مع أكثر من مستخدم في باقات المستخدم الواحد.</p>
    <h2>٣. الدفع والتجديد</h2>
    <ul>
      <li>الأسعار بالجنيه المصري، وتظهر قبل تأكيد الدفع مع مدة الاشتراك والحدود.</li>
      <li>مفيش تجديد تلقائي في النسخة الحالية. الاشتراك بينتهي في تاريخه ومش بيتجدد لوحده.</li>
      <li>تفعيل الخدمة بيتم بعد تأكيد الدفع من مزود الدفع على الخادم، مش من الواجهة.</li>
    </ul>
    <h2>٤. الإلغاء والاسترداد</h2>
    <ul>
      <li>تقدر تلغي الاشتراك من حسابك، والخدمة تفضل متاحة لحد آخر يوم مدفوع.</li>
      <li>لو التحليل فشل بسبب خطأ في النظام، ما بيتخصمش منك تحليل، وتقدر تعيد المحاولة بدون دفع جديد.</li>
      <li>طلبات الاسترداد بتتراجع حالة بحالة، وبترجع للمحفظة أو وسيلة الدفع الأصلية حسب مزود الدفع.</li>
    </ul>
    <div class="notice notice--warn" style="margin:1rem 0">${icon('info', 16)} <strong>مدة الاسترداد وشروطه النهائية لسه محتاجة اعتمادك ومراجعة قانونية قبل الإطلاق.</strong> النص الحالي مبدئي وواضح إنه غير نهائي.</div>
    <h2>٥. الاستخدام المقبول</h2>
    <p>ممنوع رفع ملفات مش من حقك، أو محاولة الوصول لتقارير أو ملفات حساب تاني، أو إساءة استخدام الخدمة بشكل آلي مكثف.</p>
    <h2>٦. حدود المسؤولية</h2>
    <p>التحليل أداة مساعدة للقرار، ومش ضمان لنتيجة. راجع الأرقام المهمة قبل أي قرار مالي أو تشغيلي. الخدمة غير مسؤولة عن قرارات مبنية على ملفات ناقصة أو غير دقيقة.</p>
    <h2>٧. التعديلات</h2>
    <p>ممكن نحدّث الشروط، وأي تغيير جوهري بيتم إبلاغه قبل تطبيقه. استمرارك في استخدام الخدمة بعد التحديث يعني موافقتك.</p>
    <h2>٨. التواصل</h2>
    <p>لأي استفسار قانوني أو طلب استرداد: ${contact}.</p>
    <div class="notice notice--warn" style="margin-top:1.5rem">${icon('info', 16)} <strong>قبل الإطلاق:</strong> لازم تُضاف بيانات الكيان القانوني (الاسم والسجل التجاري والعنوان) وبريد رسمي، ومراجعة قانونية للنص. مفيش بيانات قانونية أو وسائل تواصل مخترعة في الصفحة دي.</div>
  </div>
</section>`;
  return pageShell({
    title: 'الشروط وسياسة الاسترداد', kicker: 'قانوني', heading: 'الشروط وسياسة الاسترداد',
    intro: 'قواعد استخدام الخدمة، والدفع، والإلغاء، والاسترداد.', body, user, active: '', settings, payStatus,
  });
}

function support({ user, settings, payStatus, sent = false, error = null, prefill = {} }) {
  const body = `
<section class="section">
  <div class="wrap-narrow">
    ${sent ? `<div class="notice notice--ok" style="margin-bottom:1.25rem">${icon('check', 16)} وصلنا طلبك. رقم التذكرة <b class="mono">${escape(prefill.ticketId || '')}</b>. هنرجع لك على البريد اللي كتبته.</div>` : ''}
    ${error ? `<div class="notice notice--danger" style="margin-bottom:1.25rem">${icon('alert', 16)} ${escape(error)}</div>` : ''}
    <div class="card card--pad-lg">
      <h2 style="margin-bottom:.35rem">كلّم الدعم</h2>
      <p class="muted" style="margin-bottom:1.25rem">اكتب رقم الطلب ووصف المشكلة. من فضلك متبعتش ملفات العملاء في الرسالة — بنطلبها منك لو احتجناها.</p>
      <form method="post" action="/support" data-form="support">
        <div class="grid grid-2">
          <div class="field"><label for="orderId">رقم الطلب</label><input class="input" id="orderId" name="orderId" placeholder="ord_..." required></div>
          <div class="field"><label for="email">بريدك الإلكتروني</label><input class="input" id="email" name="email" type="email" value="${escape(user ? user.email : '')}" required></div>
        </div>
        <div class="field"><label for="subject">نوع المشكلة</label>
          <select class="select" id="subject" name="subject">
            <option>مشكلة في التحليل</option>
            <option>مشكلة في الدفع</option>
            <option>حذف ملف أو تقرير</option>
            <option>سؤال قبل الاشتراك</option>
            <option>أخرى</option>
          </select>
        </div>
        <div class="field"><label for="message">وصف المشكلة</label><textarea class="textarea" id="message" name="message" required placeholder="اكتب اللي حصل بالتفصيل، بدون بيانات عملاء حساسة."></textarea></div>
        <button class="btn btn--primary" type="submit">إرسال الطلب</button>
        <p class="form-note">الطلبات بتتسجل في لوحة الإدارة. ${settings.supportEmail ? `البريد الرسمي: ${escape(settings.supportEmail)}` : 'بريد الدعم لسه مش متظبط — الطلبات بتوصل لوحة الإدارة فقط.'}</p>
      </form>
    </div>
    <div class="grid grid-2" style="margin-top:1.25rem">
      <div class="card"><h3>قبل ما تبعت</h3><ul class="price-list" style="font-size:.93rem">
        <li>${icon('check', 16)}<span>لو التحليل فشل: افتح الطلب من «حسابي» واضغط «إعادة المحاولة» — مش بيتخصم تحليل.</span></li>
        <li>${icon('check', 16)}<span>لو الملف مش قابل للقراءة: جرّب تحويله إلى XLSX.</span></li>
        <li>${icon('check', 16)}<span>لو الدفع اتخصم والطلب مش مدفوع: ابعت رقم الطلب ووقت الدفع.</span></li>
      </ul></div>
      <div class="card"><h3>بيانات التواصل</h3>
        <p class="muted" style="font-size:.93rem">${settings.supportEmail ? `البريد: <a href="mailto:${escape(settings.supportEmail)}">${escape(settings.supportEmail)}</a>` : 'بريد الدعم لسه مش متظبط في إعدادات الموقع. الطلبات بتوصل لوحة الإدارة.'}</p>
        ${settings.supportPhone ? `<p class="muted" style="font-size:.93rem">الهاتف: <span class="num" dir="ltr">${escape(settings.supportPhone)}</span></p>` : ''}
        <p class="hint">مفيش أرقام أو عناوين مخترعة. البيانات دي بتتظبط من إعدادات الإدارة.</p>
      </div>
    </div>
  </div>
</section>`;
  return pageShell({
    title: 'الدعم والتواصل', kicker: 'الدعم', heading: 'الدعم والتواصل',
    intro: 'مشكلة في تحليل أو دفع؟ ابعت رقم الطلب ووصف المشكلة.', body, user, active: '', settings, payStatus,
  });
}

module.exports = { pricing, faq, privacy, terms, support, pageShell };
