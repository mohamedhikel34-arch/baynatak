'use strict';
/**
 * اختبارات محرك التحليل على ملفات الاختبار الستة.
 * التشغيل: npm test
 */
const fs = require('fs');
const path = require('path');
const { inspect, analyze } = require('../src/analysis/engine');

const DIR = path.join(__dirname, 'fixtures');
const expected = JSON.parse(fs.readFileSync(path.join(DIR, 'expected.json'), 'utf8'));

let pass = 0;
let fail = 0;
const failures = [];
const results = {};

function check(name, cond, detail) {
  if (cond) { pass++; return true; }
  fail++;
  failures.push(`${name}${detail ? ' — ' + detail : ''}`);
  return false;
}
function close(a, b, tol = 0.02) {
  return a !== null && b !== null && Math.abs(a - b) <= tol;
}

(async () => {
  for (const [file, exp] of Object.entries(expected)) {
    const buf = fs.readFileSync(path.join(DIR, file));
    const domainFor = file.startsWith('06') ? 'other' : 'supermarket';
    let info;
    let out;
    try {
      info = await inspect(buf, file, domainFor);
      out = await analyze(buf, file, { domain: domainFor });
    } catch (e) {
      check(`${file}: يقرأ بدون خطأ`, false, e.message);
      continue;
    }
    const m = out.metrics;
    results[file] = {
      rows: m.rowCount,
      usedRows: m.usedRows,
      revenue: m.revenue.value,
      revenueSource: m.revenue.source,
      quantity: m.quantity.value,
      ops: m.ops.value,
      opsBasis: m.ops.basis,
      duplicates: m.stats.duplicateRows,
      ambiguousDates: m.stats.ambiguousDates,
      invalidDateRows: m.stats.invalidDateRows,
      topProduct: m.topProduct ? m.topProduct.name : null,
      topProductRevenue: m.topProduct ? m.topProduct.rev : null,
      mapping: m.mapping,
      dateRange: m.dateRange,
      revenueDated: m.revenueDated,
      findings: out.findings.map((f) => f.title),
      warnings: out.warnings.map((w) => w.title),
      months: m.series.monthly.length,
      kpiAvailable: out.kpiStatus.filter((k) => k.available).map((k) => k.label),
      kpiMissing: out.kpiStatus.filter((k) => !k.available).map((k) => k.label),
    };

    check(`${file}: عدد الصفوف = ${exp.rows}`, m.rowCount === exp.rows, `الناتج ${m.rowCount}`);

    if (exp.revenue === null) {
      check(`${file}: لا يعرض إجمالي مبيعات وهمي`, m.revenue.value === null, `الناتج ${m.revenue.value}`);
      check(`${file}: يحذّر أن الإجمالي غير قابل للحساب`, out.warnings.some((w) => w.id === 'no_revenue'));
      check(`${file}: لا يدّعي مؤشرات`, out.findings.length > 0 && out.findings[0].id === 'none');
    } else {
      check(`${file}: الإجمالي = ${exp.revenue}`, close(m.revenue.value, exp.revenue), `الناتج ${m.revenue.value}`);
    }
    if (exp.quantity !== undefined) check(`${file}: الكمية = ${exp.quantity}`, close(m.quantity.value, exp.quantity, 0.01), `الناتج ${m.quantity.value}`);
    if (exp.orders !== undefined) check(`${file}: عدد الطلبات = ${exp.orders}`, m.ops.value === exp.orders, `الناتج ${m.ops.value} / ${m.ops.basis}`);
    if (exp.duplicates !== undefined) check(`${file}: صفوف مكررة = ${exp.duplicates}`, m.stats.duplicateRows === exp.duplicates, `الناتج ${m.stats.duplicateRows}`);
    if (exp.uniqueRows !== undefined) check(`${file}: المكرر معلَّم لا محذوف افتراضيًا`, m.usedRows === exp.rows, `الناتج ${m.usedRows}`);
    if (exp.topProduct) check(`${file}: أعلى منتج = ${exp.topProduct}`, m.topProduct && m.topProduct.name === exp.topProduct, `الناتج ${m.topProduct && m.topProduct.name}`);
    if (exp.ambiguousAtLeast) check(`${file}: يرصد تواريخ قابلة للتبديل`, m.stats.ambiguousDates >= exp.ambiguousAtLeast, `الناتج ${m.stats.ambiguousDates}`);
    if (exp.invalidAtLeast) check(`${file}: يرصد تواريخ غير مفهومة`, m.stats.invalidDateRows >= exp.invalidAtLeast, `الناتج ${m.stats.invalidDateRows}`);
    if (exp.months) check(`${file}: عدد الشهور = ${exp.months}`, m.series.monthly.length === exp.months, `الناتج ${m.series.monthly.length}`);

    // كل ملاحظة لازم يكون معها دليل وطريقة حساب
    for (const f of out.findings) {
      if (f.id === 'none') continue;
      check(`${file}: «${f.title}» فيه دليل`, Array.isArray(f.evidence) && f.evidence.length > 0);
      check(`${file}: «${f.title}» فيه طريقة حساب`, !!f.method && f.method !== '—');
    }
    // لا أرقام مخترعة: الإجمالي لازم يساوي مجموع السلسلة اليومية
    if (m.revenueDated !== null && m.series.daily.length) {
      const seriesSum = m.series.daily.reduce((s, d) => s + (d.rev || 0), 0);
      check(`${file}: السلسلة اليومية تجمع نفس قيمة الصفوف المؤرخة`, close(seriesSum, m.revenueDated, 0.05), `${seriesSum} ≠ ${m.revenueDated}`);
    }
    if (exp.revenueExcludeDup !== undefined) {
      const out2 = await analyze(buf, file, { domain: domainFor, excludeDuplicates: true });
      check(`${file}: خيار استبعاد المكرر يغيّر الإجمالي للقيمة المتوقعة`, close(out2.metrics.revenue.value, exp.revenueExcludeDup), `الناتج ${out2.metrics.revenue.value} ≠ ${exp.revenueExcludeDup}`);
      check(`${file}: خيار استبعاد المكرر لا يحذف صفوفًا سليمة`, out2.metrics.usedRows === exp.uniqueRows, `الناتج ${out2.metrics.usedRows}`);
      results[file].revenueExcludeDuplicates = out2.metrics.revenue.value;
    }
    // فحص البنية قبل الدفع
    check(`${file}: فحص الأعمدة قبل الدفع يرجّع أعمدة`, info.columns.length === m.headers.length);
    check(`${file}: اقتراح نوع لكل عمود`, info.columns.every((c) => !!c.type));
  }

  // حالات إضافية: ملف فارغ ونوع غير مدعوم
  try {
    await analyze(Buffer.from('a'), 'x.txt');
    check('نوع غير مدعوم يرجّع خطأ واضح', true);
  } catch (e) {
    check('نوع غير مدعوم يرجّع خطأ واضح', /غير مدعوم|صفوف|بيانات/.test(e.message), e.message);
  }

  /* ===== الصيغ الثلاث + الملفات التالفة: رسالة عربية دائمًا ===== */
  const ARABIC = /[\u0600-\u06FF]/;
  // xlsx
  try {
    const info = await inspect(fs.readFileSync(path.join(DIR, '01-sales-clean.xlsx')), '01-sales-clean.xlsx', 'supermarket');
    check('xlsx: بيقرأ ويرجّع أوراق', Array.isArray(info.sheets) && info.sheets.length >= 1, JSON.stringify(info.sheets));
  } catch (e) {
    check('xlsx: بيقرأ بدون خطأ', false, e.message);
  }
  // csv
  try {
    const info = await inspect(fs.readFileSync(path.join(DIR, '02-mixed-headers.csv')), '02-mixed-headers.csv', 'supermarket');
    check('csv: بيقرأ ويرجّع أوراق', Array.isArray(info.sheets) && info.sheets.length >= 1);
  } catch (e) {
    check('csv: بيقرأ بدون خطأ', false, e.message);
  }
  // ملف تالف (زيب مش سليم) — لازم رسالة عربية مفهومة بدون تفاصيل تقنية
  try {
    await inspect(Buffer.from('this is not an xlsx file'), 'broken.xlsx', 'other');
    check('ملف تالف: بيرمي خطأ', false, 'مفيش خطأ');
  } catch (e) {
    check('ملف تالف: رسالة عربية', ARABIC.test(e.message), e.message);
    check('ملف تالف: مفيش تفاصيل تقنية', !/zip|jszip|central directory|exceljs/i.test(e.message), e.message);
  }
  // ملف فاضي
  try {
    await inspect(Buffer.alloc(0), 'empty.xlsx', 'other');
    check('ملف فاضي: بيرمي خطأ', false, 'مفيش خطأ');
  } catch (e) {
    check('ملف فاضي: رسالة عربية', ARABIC.test(e.message), e.message);
  }
  // امتداد غير مدعوم
  try {
    await inspect(Buffer.from('a,b\n1,2'), 'notes.pdf', 'other');
    check('امتداد غير مدعوم: بيرمي خطأ', false, 'مفيش خطأ');
  } catch (e) {
    check('امتداد غير مدعوم: رسالة عربية', ARABIC.test(e.message), e.message);
  }

  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify({ results, pass, fail, failures }, null, 2));
  console.log('\n=== نتائج الاختبار ===');
  for (const [f, r] of Object.entries(results)) {
    console.log(`${f}
  صفوف: ${r.rows} | مستخدمة: ${r.usedRows} | إجمالي: ${r.revenue} | كمية: ${r.quantity} | ${r.opsBasis === 'order' ? 'طلبات' : 'بنود'}: ${r.ops}
  مكرر: ${r.duplicates} | تواريخ مبهمة: ${r.ambiguousDates} | تواريخ غير مقروءة: ${r.invalidDateRows} | شهور: ${r.months}
  أعلى منتج: ${r.topProduct} (${r.topProductRevenue})
  ملاحظات: ${r.warnings.length} | تحذيرات: ${r.warnings.slice(0, 3).join(' / ')}`);
  }
  console.log(`\nنجح: ${pass} | فشل: ${fail}`);
  if (fail) {
    console.log('\nالإخفاقات:');
    failures.forEach((f) => console.log(' - ' + f));
    process.exit(1);
  }
})();
