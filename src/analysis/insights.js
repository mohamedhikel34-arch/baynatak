'use strict';
/**
 * بناء «أهم ما ظهر في بياناتك» و«ملاحظات تحتاج انتباهك» من نتائج الحساب فقط.
 * كل عبارة هنا مبنية على رقم محسوب؛ لا استنتاج أسباب ولا أرقام غير موجودة.
 */
const { getDomain } = require('./domains');

const round2 = (n) => Math.round(n * 100) / 100;

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const pct = (n) => `${nf.format(n)}%`;
const money = (n) => (n === null || n === undefined ? '—' : nf.format(n));

function periodText(range) {
  if (!range) return 'كامل الملف (لا يوجد عمود تاريخ صالح)';
  return `من ${range.from} إلى ${range.to} (${range.days} يوم، ${range.months} شهر)`;
}

function buildFindings(m, domainId) {
  const out = [];
  const range = m.dateRange;

  if (m.revenue.value !== null) {
    out.push({
      id: 'revenue',
      title: 'إجمالي القيمة المحسوبة',
      body: `إجمالي ${m.revenue.source === 'value' ? 'قيم عمود «' + m.revenue.column + '»' : 'المبيعات المحسوبة من الكمية × سعر الوحدة'} = ${money(m.revenue.value)}.`,
      evidence: [{ label: 'الإجمالي', value: money(m.revenue.value) }, { label: 'طريقة الحساب', value: m.revenue.formula }],
      method: m.revenue.formula,
      columns: m.revenue.column ? [m.revenue.column] : [],
      period: periodText(range),
    });
  }

  if (m.topProduct && m.topProduct.rev !== null && m.revenue.value) {
    const share = (m.topProduct.rev / m.revenue.value) * 100;
    out.push({
      id: 'topProduct',
      title: 'أعلى منتج بالقيمة',
      body: `«${m.topProduct.name}» أعلى بند بالقيمة: ${money(m.topProduct.rev)}، أي ${pct(Math.round(share * 10) / 10)} من الإجمالي المحسوب.`,
      evidence: [
        { label: 'القيمة', value: money(m.topProduct.rev) },
        { label: 'الكمية', value: m.topProduct.qty === null ? 'لا يوجد عمود كمية' : nf.format(m.topProduct.qty) },
        { label: 'عدد البنود', value: nf.format(m.topProduct.ops) },
      ],
      method: `مجموع قيم الصفوف اللي فيها «${m.topProduct.name}» في العمود «${m.mapping.product}» ÷ الإجمالي`,
      columns: [m.mapping.product].filter(Boolean),
      period: periodText(range),
    });
  }

  if (m.topCategory && m.topCategory.share !== null) {
    out.push({
      id: 'topCategory',
      title: 'تركيز الفئات',
      body: `فئة «${m.topCategory.name}» تمثل ${pct(m.topCategory.share)} من الإجمالي المحسوب (${money(m.topCategory.rev)}).`,
      evidence: [
        { label: 'الفئة', value: m.topCategory.name },
        { label: 'النسبة', value: pct(m.topCategory.share) },
        { label: 'عدد الفئات', value: nf.format(m.byCategory.length) },
      ],
      method: `قيمة كل فئة ÷ مجموع قيم الفئات، من العمود «${m.mapping.category}»`,
      columns: [m.mapping.category].filter(Boolean),
      period: periodText(range),
    });
  }

  if (m.comparison) {
    const c = m.comparison;
    const dir = c.changePct > 0 ? 'زيادة' : c.changePct < 0 ? 'انخفاض' : 'ثبات';
    out.push({
      id: 'comparison',
      title: 'مقارنة شهرين متتاليين',
      body: `${dir} في ${c.basis} بنسبة ${pct(Math.abs(c.changePct))} بين ${c.from} (${money(c.fromValue)}) و${c.to} (${money(c.toValue)}).${c.partialLastMonth ? ' الشهر الأخير غير مكتمل في الملف، فالنسبة مقارنة جزئية.' : ''}`,
      evidence: [
        { label: c.from, value: money(c.fromValue) },
        { label: c.to, value: money(c.toValue) },
        { label: 'التغيّر', value: pct(c.changePct) },
      ],
      method: `(قيمة ${c.to} − قيمة ${c.from}) ÷ قيمة ${c.from} × 100، بعد تجميع الصفوف على مستوى الشهر من العمود «${m.mapping.date}»`,
      columns: [m.mapping.date].filter(Boolean),
      period: `${c.from} مقابل ${c.to}`,
    });
  }

  if (m.series.daily.length >= 3) {
    const best = m.series.daily.reduce((a, b) => ((b.rev ?? -Infinity) > (a.rev ?? -Infinity) ? b : a));
    if (best && best.rev !== null) {
      out.push({
        id: 'bestDay',
        title: 'أعلى يوم',
        body: `أعلى قيمة يومية كانت في ${best.d} بقيمة ${money(best.rev)}.`,
        evidence: [{ label: 'اليوم', value: best.d }, { label: 'القيمة', value: money(best.rev) }, { label: 'عدد الأيام في الملف', value: nf.format(m.series.daily.length) }],
        method: 'تجميع قيم الصفوف على مستوى اليوم ثم أخذ أعلى قيمة',
        columns: [m.mapping.date].filter(Boolean),
        period: periodText(range),
      });
    }
  }

  if (m.byProduct.length >= 3) {
    const byQty = [...m.byProduct].filter((p) => p.qty !== null).sort((a, b) => b.qty - a.qty);
    if (byQty.length && byQty[0].name !== m.byProduct[0].name) {
      out.push({
        id: 'qtyVsValue',
        title: 'الكمية لا تساوي القيمة',
        body: `أعلى كمية هي «${byQty[0].name}» (${nf.format(byQty[0].qty)} وحدة) بينما أعلى قيمة هي «${m.byProduct[0].name}». راجع السعر لكل وحدة قبل أي قرار.`,
        evidence: [
          { label: 'أعلى كمية', value: `${byQty[0].name} — ${nf.format(byQty[0].qty)}` },
          { label: 'أعلى قيمة', value: `${m.byProduct[0].name} — ${money(m.byProduct[0].rev)}` },
        ],
        method: 'ترتيب المنتجات مرة بالكمية ومرة بالقيمة ومقارنة المرتبتين',
        columns: [m.mapping.product, m.mapping.quantity].filter(Boolean),
        period: periodText(range),
      });
    }
  }

  if (m.avg.value !== null) {
    out.push({
      id: 'avg',
      title: m.avg.label,
      body: `${m.avg.label} = ${money(m.avg.value)}، محسوب على ${nf.format(m.ops.value)} ${m.ops.basis === 'order' ? 'طلب' : 'بند'}.`,
      evidence: [{ label: 'المتوسط', value: money(m.avg.value) }, { label: 'الأساس', value: m.ops.label }],
      method: m.avg.formula ? `${m.revenue.value} ÷ ${m.ops.value}` : 'قيمة الإجمالي ÷ عدد البنود',
      columns: [m.mapping.value, m.mapping.order].filter(Boolean),
      period: periodText(range),
    });
  }

  if (m.expense && m.expense.value !== null) {
    const ratio = m.revenue.value ? Math.round((m.expense.value / m.revenue.value) * 1000) / 10 : null;
    out.push({
      id: 'expense',
      title: 'المصروفات مقابل القيمة',
      body: `إجمالي عمود «${m.expense.column}» = ${money(m.expense.value)}${ratio !== null ? `، أي ${pct(ratio)} من القيمة المحسوبة` : ''}.`,
      evidence: [{ label: 'المصروفات', value: money(m.expense.value) }, { label: 'النسبة من القيمة', value: ratio === null ? 'غير قابلة للحساب' : pct(ratio) }],
      method: `مجموع قيم العمود «${m.expense.column}» ÷ الإجمالي المحسوب`,
      columns: [m.expense.column],
      period: periodText(range),
    });
  }

  const domain = getDomain(domainId);
  if (!out.length) {
    out.push({
      id: 'none',
      title: 'لا توجد مؤشرات كافية',
      body: 'الملف لا يحتوي على أعمدة كافية لحساب مؤشرات. شوف قسم «ملاحظات تحتاج انتباهك» لمعرفة الأعمدة المطلوبة.',
      evidence: [{ label: 'عدد الصفوف', value: nf.format(m.rowCount) }],
      method: '—',
      columns: [],
      period: '—',
    });
  }
  return out.slice(0, 7).map((f) => ({ ...f, domain: domain.label }));
}

function buildWarnings(m) {
  const out = [];
  const s = m.stats;
  const push = (w) => out.push({ severity: 'warn', ...w });

  if (s.duplicateRows > 0) {
    const dupValue = s.duplicateRevenue ? `بقيمة ${money(round2(s.duplicateRevenue))}` : '';
    if (m.excludeDuplicates) {
      push({
        id: 'duplicates',
        title: `صفوف مكررة مستبعدة: ${nf.format(s.duplicateRows)}`,
        body: `تم استبعاد ${nf.format(s.duplicateRows)} صف مطابق تمامًا لصف آخر ${dupValue} لأنك اخترت استبعاد المكرر. الإجمالي المعروض لا يشملها.`,
        evidence: [{ label: 'صفوف مستبعدة', value: nf.format(s.duplicateRows) }, { label: 'قيمتها', value: dupValue ? money(round2(s.duplicateRevenue)) : 'غير قابلة للحساب' }],
      });
    } else {
      push({
        id: 'duplicates',
        title: `صفوف مكررة: ${nf.format(s.duplicateRows)}`,
        body: `الملف فيه ${nf.format(s.duplicateRows)} صف مطابق تمامًا لصف آخر ${dupValue}، وهي محسوبة داخل الإجمالي. لو كانت تكرارًا بالخطأ فالإجمالي أعلى من الحقيقة بهذه القيمة — تقدر تعيد التحليل مع خيار استبعاد المكرر.`,
        evidence: [{ label: 'صفوف مكررة', value: nf.format(s.duplicateRows) }, { label: 'قيمتها داخل الإجمالي', value: dupValue ? money(round2(s.duplicateRevenue)) : 'غير قابلة للحساب' }],
      });
    }
  }

  for (const [role, info] of Object.entries(s.missing || {})) {
    if (!info.count) continue;
    const share = Math.round((info.count / Math.max(1, m.rowCount)) * 1000) / 10;
    push({
      id: `missing_${role}`,
      title: `قيم ناقصة في «${info.column}»: ${nf.format(info.count)}`,
      body: `${pct(share)} من الصفوف بدون قيمة في هذا العمود. الصفوف اللي فيها نقص في عمود أساسي تدخل الحساب بقيمتها المتاحة فقط، فالأرقام أقل من الحقيقة بمقدار النقص.`,
      evidence: [{ label: 'عدد الصفوف الناقصة', value: nf.format(info.count) }, { label: 'نسبة النقص', value: pct(share) }],
    });
  }

  if (s.invalidDateRows > 0) {
    push({
      id: 'bad_dates',
      title: `تواريخ غير مفهومة: ${nf.format(s.invalidDateRows)}`,
      body: 'صفوف فيها قيمة في عمود التاريخ لكن مش قابلة للقراءة كتاريخ. هذه الصفوف لا تدخل تحليل الفترات (اليوم/الشهر)، لكنها تدخل الإجماليات.',
      evidence: [{ label: 'صفوف بتاريخ غير مقروء', value: nf.format(s.invalidDateRows) }],
    });
  }

  if (s.ambiguousDates > 0) {
    push({
      id: 'ambiguous_dates',
      title: `تواريخ بصيغة قابلة للتبديل: ${nf.format(s.ambiguousDates)}`,
      body: 'قيم مثل 03/04/2026 يمكن قراءتها 3 أبريل أو 4 مارس. النظام قرأها يوم/شهر (الصيغة الشائعة في مصر). لو الملف بصيغة شهر/يوم، النتيجة الشهرية هتتأثر ويجب تصحيح الصيغة قبل الاعتماد على التقرير.',
      evidence: [{ label: 'عدد القيم', value: nf.format(s.ambiguousDates) }, { label: 'القراءة المستخدمة', value: 'يوم/شهر/سنة' }],
    });
  }

  for (const [k, v] of Object.entries(s.nonNumeric || {})) {
    if (!v) continue;
    push({
      id: `nonnum_${k}`,
      title: `قيم غير رقمية في عمود ${k === 'quantity' ? 'الكمية' : k === 'price' ? 'السعر' : 'القيمة'}: ${nf.format(v)}`,
      body: 'هذه الصفوف تم تجاهل قيمتها في الحساب لأنها ليست رقمًا واضحًا (نص أو رمز). الإجمالي مبني على القيم الرقمية فقط.',
      evidence: [{ label: 'عدد القيم', value: nf.format(v) }],
    });
  }

  const negs = (s.negatives.quantity || 0) + (s.negatives.price || 0) + (s.negatives.value || 0);
  if (negs > 0) {
    push({
      id: 'negatives',
      title: `قيم سالبة: ${nf.format(negs)}`,
      body: 'قيم أقل من صفر في أعمدة الكمية أو السعر أو القيمة. قد تكون مرتجعات أو تصحيح قيود. تم حسابها كما هي (بالإشارة السالبة)، فراجعها قبل استخدام الإجمالي.',
      evidence: [
        { label: 'كمية سالبة', value: nf.format(s.negatives.quantity) },
        { label: 'سعر سالب', value: nf.format(s.negatives.price) },
        { label: 'قيمة سالبة', value: nf.format(s.negatives.value) },
      ],
    });
  }

  if (!m.mapping.date) {
    push({
      id: 'no_date',
      title: 'لا يوجد عمود تاريخ',
      body: 'بدون تاريخ صالح لا يمكن حساب التغيّر حسب اليوم أو الشهر ولا مقارنة الفترات. المؤشرات المعروضة إجماليات للملف كله.',
      evidence: [{ label: 'الأعمدة المتاحة', value: m.headers.slice(0, 6).join(' · ') }],
    });
  }

  if (m.revenue.source === null) {
    push({
      id: 'no_revenue',
      title: 'لا يمكن حساب إجمالي المبيعات',
      body: 'الملف ما فيهوش عمود قيمة بيع، ولا عمود كمية مع سعر وحدة. مجموع سعر الوحدة وحده لا يمثل مبيعات، فلم نعرض رقمًا للمبيعات بدل رقم مضلل.',
      evidence: [{ label: 'عمود السعر', value: m.mapping.price || 'غير موجود' }, { label: 'عمود الكمية', value: m.mapping.quantity || 'غير موجود' }],
    });
  }

  if (m.rowCount < 10) {
    push({
      id: 'small_sample',
      title: `عدد الصفوف قليل: ${nf.format(m.rowCount)}`,
      body: 'أقل من 10 صفوف. أي نسبة أو مقارنة على هذا الحجم غير مستقرة إحصائيًا، والأفضل رفع ملف فترة أطول.',
      evidence: [{ label: 'عدد الصفوف', value: nf.format(m.rowCount) }],
    });
  }

  if (m.dateRange && m.dateRange.months < 2) {
    push({
      id: 'single_month',
      title: 'فترة واحدة فقط',
      body: 'الملف يغطي شهرًا واحدًا، فمفيش مقارنة بين فترات. لو عندك شهور أقدم، ارفعها في ملف واحد للحصول على اتجاه.',
      evidence: [{ label: 'الفترة', value: `${m.dateRange.from} → ${m.dateRange.to}` }],
    });
  }

  if (m.comparison && m.comparison.partialLastMonth) {
    push({
      id: 'partial_month',
      title: 'الشهر الأخير غير مكتمل',
      body: `آخر تاريخ في الملف هو ${m.dateRange.to}، فمقارنة ${m.comparison.to} بالشهر السابق مقارنة جزئية وليست مقارنة شهر كامل.`,
      evidence: [{ label: 'آخر تاريخ', value: m.dateRange.to }, { label: 'الشهر المقارن', value: m.comparison.to }],
    });
  }

  if (m.ops.basis === 'row') {
    push({
      id: 'ops_row_basis',
      title: 'الصفوف ليست بالضرورة طلبات',
      body: 'الملف ما فيهوش عمود رقم طلب، فعدد الصفوف يظهر كـ«عدد البنود». الصف الواحد قد يكون صنفًا داخل طلب أكبر، فلا تعتبره عدد طلبات.',
      evidence: [{ label: 'الأساس المستخدم', value: m.ops.label }],
    });
  }

  return out;
}

function buildMethods(m) {
  const rows = [];
  const add = (kpi, method, columns, period) => rows.push({ kpi, method, columns: columns.filter(Boolean).join(' · ') || '—', period });
  add('الإجمالي المحسوب', m.revenue.formula || 'غير متاح — لا يوجد عمود قيمة ولا كمية مع سعر', [m.revenue.column], periodText(m.dateRange));
  add(m.ops.label, m.ops.basis === 'order' ? `عدد قيم «${m.mapping.order}» المختلفة` : 'عدد الصفوف المستخدمة بعد استبعاد المكرر', [m.mapping.order], periodText(m.dateRange));
  add(m.avg.label, m.avg.formula ? `${m.revenue.value} ÷ ${m.ops.value}` : 'غير متاح', [m.mapping.value], periodText(m.dateRange));
  add('إجمالي الكمية', m.quantity.value === null ? 'غير متاح — لا يوجد عمود كمية' : `مجموع العمود «${m.mapping.quantity}»`, [m.mapping.quantity], periodText(m.dateRange));
  add('الترتيب حسب المنتج/الفئة', 'تجميع القيم والكميات لكل قيمة مختلفة في العمود ثم الترتيب تنازليًا', [m.mapping.product, m.mapping.category], periodText(m.dateRange));
  add('التغيّر الزمني', 'تجميع على مستوى اليوم ثم الشهر من عمود التاريخ', [m.mapping.date], periodText(m.dateRange));
  add('جودة البيانات', 'عدّ الصفوف المكررة والناقصة وغير القابلة للقراءة قبل الحساب', m.headers, 'كامل الملف');
  return rows;
}

module.exports = { buildFindings, buildWarnings, buildMethods, periodText, money };
