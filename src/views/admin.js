'use strict';
const { layout, escape, icon } = require('./layout');
const { statusLabel } = require('./app');
const { price } = require('./marketing');

function adminPage({ user, settings, payStatus, stats, orders, tickets, faqs, businessTypes, failed, access, users, saved = null, error = null }) {
  const orderRows = orders.slice(0, 40).map((o) => `
    <tr>
      <td class="mono" style="font-size:.76rem">${escape(o.id)}</td>
      <td>${escape(o.fileName)}<div class="hint">${escape(o.domainLabel || o.domain)}</div></td>
      <td>${escape(o.planLabel)}</td>
      <td class="num">${price(o.amount)} ${escape(o.currency)}</td>
      <td><span class="badge ${o.status === 'completed' ? 'badge--ok' : o.status === 'failed' ? 'badge--danger' : o.status === 'canceled' ? 'badge--muted' : 'badge--warn'}">${escape(statusLabel(o.status))}</span><div class="hint">${escape(o.paymentMode || '—')}</div></td>
      <td class="nowrap num" style="font-size:.8rem">${escape((o.createdAt || '').slice(0, 16).replace('T', ' '))}</td>
      <td>${o.status === 'failed' ? `<form method="post" action="/admin/orders/${escape(o.id)}/status"><input type="hidden" name="status" value="canceled"><button class="btn btn--sm btn--quiet" type="submit">إيقاف</button></form>` : ''}</td>
    </tr>`).join('');

  const p = settings.plans;
  const body = `
<section class="section--tight" style="background:#fff;border-bottom:1px solid var(--line-2)">
  <div class="wrap row-between">
    <div><span class="badge badge--navy">لوحة الإدارة</span><h1 style="font-size:1.7rem;margin:.6rem 0 .2rem">إدارة بياناتك</h1><p class="muted" style="margin:0">${escape(user.email)} · صلاحية مدير</p></div>
    <div class="row"><span class="badge ${payStatus.isLive ? 'badge--ok' : 'badge--warn'}">الدفع: ${escape(payStatus.label)}</span><a class="btn btn--ghost btn--sm" href="/">الموقع</a></div>
  </div>
</section>
<section class="section--tight">
  <div class="wrap admin-shell">
    <nav class="admin-nav">
      <a href="#stats" class="is-active">نظرة عامة</a>
      <a href="#orders">الطلبات والدفع</a>
      <a href="#pricing">الأسعار والحدود</a>
      <a href="#content">الأسئلة والنصوص</a>
      <a href="#types">مجالات النشاط</a>
      <a href="#tickets">الدعم</a>
      <a href="#errors">أخطاء التحليل</a>
      <a href="#access">سجل الوصول</a>
    </nav>
    <div class="stack">
      ${saved ? `<div class="notice notice--ok">${icon('check', 16)} تم الحفظ.</div>` : ''}
      ${error ? `<div class="notice notice--danger">${icon('alert', 16)} ${escape(error)}</div>` : ''}

      <div id="stats" class="stat-row">
        <div class="kpi"><p class="kpi-label">المستخدمون</p><div class="kpi-value">${stats.users}</div><div class="kpi-foot">${stats.admins} مدير</div></div>
        <div class="kpi"><p class="kpi-label">الطلبات</p><div class="kpi-value">${stats.orders}</div><div class="kpi-foot">${stats.completed} مكتمل · ${stats.failed} فشل</div></div>
        <div class="kpi"><p class="kpi-label">إجمالي المدفوع (تجريبي)</p><div class="kpi-value" style="font-size:1.5rem">${price(stats.paidAmount)} <small>ج.م</small></div><div class="kpi-foot">مجموع الطلبات المدفوعة</div></div>
        <div class="kpi"><p class="kpi-label">تذاكر الدعم</p><div class="kpi-value">${stats.tickets}</div><div class="kpi-foot">آخر ${Math.min(5, tickets.length)} معروضين</div></div>
      </div>

      <div class="card" id="orders">
        <div class="row-between" style="margin-bottom:.75rem"><h3 style="margin:0">الطلبات وحالات الدفع</h3><span class="hint">محتوى ملفات العملاء مش معروض هنا — بيانات الطلب فقط</span></div>
        <div class="table-wrap"><table class="data">
          <thead><tr><th>الطلب</th><th>الملف / المجال</th><th>الباقة</th><th>المبلغ</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead>
          <tbody>${orderRows || '<tr><td colspan="7" class="muted">مفيش طلبات لسه.</td></tr>'}</tbody>
        </table></div>
      </div>

      <div class="card" id="pricing">
        <h3 style="margin-bottom:.75rem">الأسعار والحدود</h3>
        <form method="post" action="/admin/settings">
          <div class="grid grid-3">
            <div class="field"><label>تحليل ملف واحد (ج.م)</label><input class="input" name="singlePrice" type="number" min="0" value="${p.single.price}"></div>
            <div class="field"><label>الاشتراك الشهري (ج.م)</label><input class="input" name="monthlyPrice" type="number" min="0" value="${p.monthly.price}"></div>
            <div class="field"><label>الاشتراك السنوي (ج.م)</label><input class="input" name="yearlyPrice" type="number" min="0" value="${p.yearly.price}"></div>
            <div class="field"><label>ملفات الشهر</label><input class="input" name="monthlyFiles" type="number" min="1" value="${p.monthly.filesPerPeriod}"></div>
            <div class="field"><label>حد الملف (ميجابايت)</label><input class="input" name="maxFileMb" type="number" min="1" max="200" value="${settings.maxFileMb}"></div>
            <div class="field"><label>حذف الملف الأصلي بعد (أيام)</label><input class="input" name="retentionDays" type="number" min="1" max="365" value="${settings.retentionDays}"></div>
          </div>
          <button class="btn btn--primary btn--sm" type="submit">حفظ الأسعار</button>
          <p class="form-note">تغيير السعر لا يغيّر الطلبات القديمة؛ بيطبّق على الطلبات الجديدة فقط.</p>
        </form>
      </div>

      <div class="card" id="content">
        <h3 style="margin-bottom:.75rem">نصوص الموقع</h3>
        <form method="post" action="/admin/texts">
          <div class="field"><label>عنوان الرئيسية</label><input class="input" name="heroTitle" value="${escape(settings.siteTexts.heroTitle)}"></div>
          <div class="field"><label>وصف الرئيسية</label><textarea class="textarea" name="heroSubtitle" style="min-height:80px">${escape(settings.siteTexts.heroSubtitle)}</textarea></div>
          <div class="field"><label>ملاحظة السعر في الرئيسية</label><input class="input" name="startingPriceNote" value="${escape(settings.siteTexts.startingPriceNote)}"></div>
          <div class="grid grid-2">
            <div class="field"><label>بريد الدعم (اختياري)</label><input class="input" name="supportEmail" value="${escape(settings.supportEmail)}" placeholder="مش متظبط"></div>
            <div class="field"><label>هاتف الدعم (اختياري)</label><input class="input" name="supportPhone" value="${escape(settings.supportPhone)}" placeholder="مش متظبط"></div>
          </div>
          <button class="btn btn--primary btn--sm" type="submit">حفظ النصوص</button>
        </form>

        <hr>
        <h3 style="margin-bottom:.75rem">الأسئلة الشائعة</h3>
        ${faqs.map((f) => `<form method="post" action="/admin/faqs/${escape(f.id)}" class="card card--flat" style="margin-bottom:.6rem">
          <div class="field"><label>السؤال</label><input class="input" name="q" value="${escape(f.q)}"></div>
          <div class="field"><label>الإجابة</label><textarea class="textarea" name="a" style="min-height:70px">${escape(f.a)}</textarea></div>
          <div class="row"><button class="btn btn--sm" type="submit">حفظ</button>
          <button class="btn btn--sm btn--danger" type="submit" formaction="/admin/faqs/${escape(f.id)}/delete">حذف</button></div>
        </form>`).join('')}
        <form method="post" action="/admin/faqs" class="card card--flat">
          <div class="field"><label>سؤال جديد</label><input class="input" name="q" required></div>
          <div class="field"><label>الإجابة</label><textarea class="textarea" name="a" required style="min-height:70px"></textarea></div>
          <button class="btn btn--sm btn--primary" type="submit">إضافة سؤال</button>
        </form>
      </div>

      <div class="card" id="types">
        <h3 style="margin-bottom:.75rem">مجالات النشاط</h3>
        <div class="table-wrap" style="margin-bottom:.75rem"><table class="data">
          <thead><tr><th>المجال</th><th>الحالة</th><th></th></tr></thead>
          <tbody>${businessTypes.map((t) => `<tr><td>${escape(t.label)} <span class="hint mono">${escape(t.id)}</span></td><td>${t.active ? '<span class="badge badge--ok">مفعّل</span>' : '<span class="badge badge--muted">موقوف</span>'}</td>
            <td><form method="post" action="/admin/types/${escape(t.id)}/toggle"><button class="btn btn--sm btn--quiet" type="submit">${t.active ? 'إيقاف' : 'تفعيل'}</button></form></td></tr>`).join('')}</tbody>
        </table></div>
        <form method="post" action="/admin/types" class="row">
          <input class="input" name="label" placeholder="اسم مجال جديد" style="max-width:260px" required>
          <button class="btn btn--sm btn--ghost" type="submit">إضافة</button>
        </form>
      </div>

      <div class="card" id="tickets">
        <h3 style="margin-bottom:.75rem">تذاكر الدعم</h3>
        ${tickets.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>التذكرة</th><th>الطلب</th><th>البريد</th><th>الوصف</th><th>التاريخ</th></tr></thead><tbody>
          ${tickets.slice(0, 20).map((t) => `<tr><td class="mono" style="font-size:.76rem">${escape(t.id)}</td><td class="mono" style="font-size:.76rem">${escape(t.orderId || '—')}</td><td>${escape(t.email)}</td><td>${escape((t.subject || '') + ' — ' + t.message)}</td><td class="nowrap">${escape((t.createdAt || '').slice(0, 10))}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted" style="margin:0">مفيش تذاكر.</p>'}
      </div>

      <div class="card" id="errors">
        <h3 style="margin-bottom:.75rem">أخطاء التحليل</h3>
        ${failed.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>الطلب</th><th>الكود</th><th>الرسالة</th><th>التاريخ</th></tr></thead><tbody>
          ${failed.map((o) => `<tr><td class="mono" style="font-size:.76rem">${escape(o.id)}</td><td>${escape(o.errorCode || '—')}</td><td>${escape(o.errorMessage || '—')}</td><td class="nowrap">${escape((o.failedAt || '').slice(0, 16).replace('T', ' '))}</td></tr>`).join('')}
        </tbody></table></div><p class="hint">رسائل الأخطاء لا تحتوي على محتوى صفوف الملفات.</p>` : '<p class="muted" style="margin:0">مفيش أخطاء.</p>'}
      </div>

      <div class="card" id="access">
        <h3 style="margin-bottom:.75rem">سجل الوصول والحسابات</h3>
        <div class="table-wrap"><table class="data">
          <thead><tr><th>الحساب</th><th>البريد</th><th>الحالة</th><th>الباقة</th><th>التحليلات المتاحة</th><th></th></tr></thead>
          <tbody>${users.map((u) => `<tr><td>${escape(u.name)}${u.isAdmin ? ' <span class="badge badge--navy">مدير</span>' : ''}</td><td>${escape(u.email)}</td><td>${u.status === 'suspended' ? '<span class="badge badge--danger">موقوف</span>' : '<span class="badge badge--ok">نشط</span>'}</td>
            <td>${escape((u.subscription && u.subscription.plan) || (u.subscription && u.subscription.credits ? 'رصيد ' + u.subscription.credits : '—'))}</td>
            <td class="num">${u.subscription && u.subscription.credits !== undefined ? u.subscription.credits : 0}</td>
            <td><form method="post" action="/admin/users/${escape(u.id)}/toggle"><button class="btn btn--sm btn--quiet" type="submit">${u.status === 'suspended' ? 'تفعيل' : 'إيقاف'}</button></form></td></tr>`).join('')}</tbody>
        </table></div>
        <h4 style="margin:1rem 0 .5rem;font-size:.95rem">آخر أحداث الوصول</h4>
        <div class="stack" style="gap:.35rem">${access.slice(0, 10).map((a) => `<div class="hint">• ${escape(a.action)} — ${escape(a.target || '')} — ${escape((a.at || '').slice(0, 16).replace('T', ' '))}</div>`).join('') || '<span class="muted">—</span>'}</div>
      </div>
    </div>
  </div>
</section>`;
  return layout({ title: 'لوحة الإدارة', user, body, settings, payStatus });
}

module.exports = { adminPage };
