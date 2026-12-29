'use strict';
const { layout, escape, icon } = require('./layout');

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const money = (n) => (n === null || n === undefined ? '—' : nf.format(n));

function kpiCards(summary) {
  const rev = summary.revenue;
  const cmp = summary.comparison;
  const delta = cmp
    ? `<span class="delta ${cmp.changePct >= 0 ? 'delta--up' : 'delta--down'}">${cmp.changePct >= 0 ? '▲' : '▼'} ${Math.abs(cmp.changePct)}%</span> <span style="font-size:.72rem;opacity:.8">مقابل ${escape(cmp.from)}</span>`
    : `<span style="font-size:.72rem;opacity:.8">لا توجد فترة سابقة كافية للمقارنة</span>`;
  const revCard = rev.value === null
    ? `<div class="kpi"><p class="kpi-label">إجمالي المبيعات</p><div class="kpi-value" style="font-size:1.15rem">غير متاح</div><div class="kpi-foot">لا يوجد عمود قيمة، ولا كمية مع سعر</div></div>`
    : `<div class="kpi kpi--accent"><p class="kpi-label">إجمالي ${rev.source === 'value' ? 'القيمة المحسوبة' : 'المبيعات'}</p><div class="kpi-value">${money(rev.value)} <small>ج.م</small></div><div class="kpi-foot">${delta}</div></div>`;
  return `
    ${revCard}
    <div class="kpi"><p class="kpi-label">${escape(summary.opsBasis === 'order' ? 'عدد الطلبات' : 'عدد البنود')}</p><div class="kpi-value">${money(summary.ops)}</div><div class="kpi-foot">${summary.opsBasis === 'order' ? 'أرقام طلبات مختلفة' : 'صفوف مستخدمة'}</div></div>
    <div class="kpi"><p class="kpi-label">إجمالي الكميات</p><div class="kpi-value">${summary.quantity === null ? '<span style="font-size:1.1rem">غير متاح</span>' : money(summary.quantity)}</div><div class="kpi-foot">${summary.quantity === null ? 'لا يوجد عمود كمية' : 'مجموع عمود الكمية'}</div></div>
    <div class="kpi"><p class="kpi-label">${escape(summary.avgLabel || 'متوسط القيمة')}</p><div class="kpi-value">${summary.avg === null ? '—' : money(summary.avg)}</div><div class="kpi-foot">${rev.formula ? escape(rev.formula) : 'القيمة المحسوبة ÷ عدد البنود'}</div></div>`;
}

function insightCards(findings) {
  return findings.map((f, i) => `
    <div class="insight reveal" style="--d:${i * 40}ms">
      <div class="row-between" style="margin-bottom:.25rem"><h3>${escape(f.title)}</h3><span class="badge badge--muted">${escape(f.period || '')}</span></div>
      <p>${escape(f.body)}</p>
      <div class="insight-ev">${(f.evidence || []).map((e) => `<span class="ev">${escape(e.label)}: <b>${escape(e.value)}</b></span>`).join('')}</div>
      <div class="method"><b>طريقة الحساب:</b> ${escape(f.method || '—')}${f.columns && f.columns.length ? ` · <b>الأعمدة:</b> ${escape(f.columns.join('، '))}` : ''}</div>
    </div>`).join('');
}

function warningCards(warnings) {
  if (!warnings.length) return `<div class="notice notice--ok">${icon('check', 16)} مفيش ملاحظات جودة مؤثرة في الملف ده.</div>`;
  return warnings.map((w, i) => `
    <div class="insight insight--warn reveal" style="--d:${i * 30}ms">
      <h3 style="font-size:.98rem">${escape(w.title)}</h3>
      <p style="margin-bottom:.5rem">${escape(w.body)}</p>
      <div class="insight-ev">${(w.evidence || []).map((e) => `<span class="ev">${escape(e.label)}: <b>${escape(e.value)}</b></span>`).join('')}</div>
    </div>`).join('');
}

function methodsTable(methods) {
  return `<div class="table-wrap"><table class="data">
    <thead><tr><th>المؤشر</th><th>طريقة الحساب</th><th>الأعمدة</th><th>الفترة</th></tr></thead>
    <tbody>${methods.map((m) => `<tr><td>${escape(m.kpi)}</td><td>${escape(m.method)}</td><td>${escape(m.columns)}</td><td class="nowrap">${escape(m.period)}</td></tr>`).join('')}</tbody>
  </table></div>`;
}

function kpiStatusList(kpiStatus) {
  const ok = kpiStatus.filter((k) => k.available);
  const missing = kpiStatus.filter((k) => !k.available);
  return `<div class="grid grid-2">
    <div><h4 style="margin:0 0 .5rem;font-size:.95rem">مؤشرات مدعومة ببياناتك</h4>
      <div class="row" style="gap:.4rem">${ok.map((k) => `<span class="badge badge--ok">${icon('check', 12)} ${escape(k.label)}</span>`).join('') || '<span class="muted">—</span>'}</div></div>
    <div><h4 style="margin:0 0 .5rem;font-size:.95rem">مؤشرات محتاجة أعمدة ناقصة</h4>
      <div class="stack" style="gap:.4rem">${missing.map((k) => `<div class="hint">• ${escape(k.label)} — محتاج: ${escape(k.missing.join('، '))}</div>`).join('') || '<span class="muted">كل مؤشرات المجال مدعومة.</span>'}</div></div>
  </div>`;
}

function reportPage({ user, settings, payStatus, report, isExample = false }) {
  const s = report.summary;
  const data = JSON.stringify({ summary: s, mapping: report.mapping, headers: report.headers }).replace(/</g, '\\u003c');
  const date = (report.analyzedAt || '').slice(0, 10);
  const body = `
<section class="report-head">
  <div class="wrap">
    <div class="report-title">
      <div>
        ${isExample ? `<div class="notice notice--warn" style="display:inline-flex;gap:.5rem;align-items:center;margin-bottom:.75rem">${icon('info', 16)} <b>بيانات تجريبية</b> — ده مثال للعرض فقط، مش بيانات عميل حقيقي.</div>` : ''}
        <div class="row" style="gap:.5rem;margin-bottom:.5rem">
          <span class="badge badge--navy">${escape(report.domainLabel)}</span>
          <span class="badge badge--muted">${escape(report.analysisType)}</span>
          ${report.excludeDuplicates ? '<span class="badge badge--warn">المكرر مستبعد</span>' : ''}
        </div>
        <h1 style="font-size:clamp(1.6rem,3vw,2.2rem);margin-bottom:.35rem">${escape(report.title)}</h1>
        <p class="muted" style="margin:0;font-size:.93rem">
          الملف: <b>${escape(report.fileName)}</b> · تاريخ التحليل: <span class="num">${escape(date)}</span> · الصفوف: <span class="num">${nf.format(report.rowCount)}</span> · الأعمدة: <span class="num">${report.headers.length}</span>
          ${s.dateRange ? ` · الفترة: <span class="num">${escape(s.dateRange.from)} → ${escape(s.dateRange.to)}</span>` : ''}
        </p>
      </div>
      <div class="row no-print">
        <button class="btn btn--ghost btn--sm" type="button" data-print>${icon('print', 16)} طباعة / حفظ PDF</button>
        ${isExample ? `<a class="btn btn--primary btn--sm" href="/upload">حلّل ملفك</a>` : `
        <form method="post" action="/report/${escape(report.id)}/delete" onsubmit="return confirm('هيتم حذف الملف الأصلي والتقرير نهائيًا. متأكد؟')">
          <button class="btn btn--danger btn--sm" type="submit">${icon('trash', 16)} حذف الملف والتقرير</button>
        </form>`}
      </div>
    </div>
  </div>
</section>

<section class="section--tight">
  <div class="wrap stack">
    ${(report.notes || []).map((n) => `<div class="notice notice--${n.type === 'danger' ? 'danger' : n.type === 'demo' ? 'warn' : 'info'}">${icon('info', 16)} ${escape(n.text)}</div>`).join('')}

    <div class="filters no-print" id="reportFilters">
      <div class="field"><label for="fFrom">من تاريخ</label><input class="input" type="date" id="fFrom"></div>
      <div class="field"><label for="fTo">إلى تاريخ</label><input class="input" type="date" id="fTo"></div>
      <div class="field"><label for="fCat">الفئة</label><select class="select" id="fCat"></select></div>
      <button class="btn btn--ghost btn--sm" type="button" id="fReset">إعادة ضبط</button>
      <span class="hint" id="filterHint" style="margin-inline-start:auto">الفلاتر بتحسب المؤشرات من نفس بيانات الملف، مش أرقام جديدة.</span>
    </div>

    <div class="kpis" id="kpiRow">${kpiCards(s)}</div>

    <div class="grid grid--split">
      <div class="chart-card">
        <h3>${s.series.monthly.length ? 'التغيّر الشهري' : 'التغيّر اليومي'}</h3>
        <p class="chart-sub" id="trendSub">${s.series.monthly.length ? 'مجموع القيمة المحسوبة لكل شهر' : 'مجموع القيمة المحسوبة لكل يوم'}</p>
        <div id="trendChart"></div>
      </div>
      <div class="chart-card">
        <h3>توزيع الفئات</h3>
        <p class="chart-sub">نسبة كل فئة من القيمة المحسوبة</p>
        <div id="catChart"></div>
      </div>
    </div>

    <div class="grid grid-2">
      <div class="chart-card">
        <h3>الأكثر بيعًا (بالقيمة)</h3>
        <p class="chart-sub">أعلى ${Math.min(6, s.byProduct.length)} بنود بعد التجميع</p>
        <div id="prodChart"></div>
      </div>
      <div class="chart-card">
        <h3>الأكثر بيعًا (بالكمية)</h3>
        <p class="chart-sub">${s.quantity === null ? 'غير متاح — لا يوجد عمود كمية' : 'نفس البنود مرتبة بالكمية'}</p>
        <div id="qtyChart"></div>
      </div>
    </div>

    <div>
      <div class="row-between" style="margin-bottom:.85rem">
        <h2 style="margin:0;font-size:1.35rem">أهم ما ظهر في بياناتك</h2>
        <span class="badge badge--muted">${report.findings.length} ملاحظة</span>
      </div>
      <div class="grid grid-2">${insightCards(report.findings)}</div>
    </div>

    <div>
      <div class="row-between" style="margin-bottom:.85rem">
        <h2 style="margin:0;font-size:1.35rem">ملاحظات تحتاج انتباهك</h2>
        <span class="badge badge--warn">${report.warnings.length} ملاحظة</span>
      </div>
      <div class="grid grid-2">${warningCards(report.warnings)}</div>
    </div>

    <div class="card">
      <h3 style="margin-bottom:.75rem">جودة البيانات والأعمدة</h3>
      <div class="table-wrap" style="margin-bottom:1rem">
        <table class="data">
          <thead><tr><th>العمود</th><th>النوع المستخدم</th><th>القيم الفارغة</th><th>صفوف مستخدمة</th></tr></thead>
          <tbody>
            <tr><td>الصفوف</td><td>—</td><td>—</td><td class="num">${nf.format(report.usedRows)} من ${nf.format(report.rowCount)}</td></tr>
            ${Object.entries(report.mapping).filter(([, v]) => v).map(([k, v]) => `<tr><td>${escape(v)}</td><td>${escape(roleLabel(k))}</td><td class="num">${(s.quality && s.quality.missing && s.quality.missing[k]) ? nf.format(s.quality.missing[k].count) : '0'}</td><td class="num">${nf.format(report.usedRows)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      ${kpiStatusList(report.kpiStatus)}
    </div>

    <div class="card">
      <h3 style="margin-bottom:.75rem">طريقة حساب كل مؤشر</h3>
      ${methodsTable(report.methods)}
      <p class="hint" style="margin-top:.75rem">${icon('info', 14)} كل الأرقام محسوبة من ملفك. التحليل آلي، وراجع النتائج قبل أي قرار مهم. مفيش استنتاج أسباب غير موجودة في البيانات.</p>
    </div>
  </div>
</section>
<script type="application/json" id="reportData">${data}</script>
<script src="/js/report.js" defer></script>`;
  return layout({
    title: report.title,
    description: 'لوحة تقرير بياناتك: مؤشرات ورسوم وملاحظات مبنية على الملف.',
    user, active: '', body, settings, payStatus,
  });
}

function roleLabel(k) {
  return {
    order: 'رقم الطلب', date: 'تاريخ', value: 'قيمة بيع', quantity: 'كمية', price: 'سعر وحدة',
    product: 'منتج', category: 'فئة', expense: 'مصروف',
  }[k] || k;
}

module.exports = { reportPage, money };
