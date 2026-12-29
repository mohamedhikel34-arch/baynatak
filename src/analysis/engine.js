'use strict';
/**
 * واجهة محرك التحليل:
 *   inspect(buffer, filename) → فحص بنية الملف (قبل الدفع)
 *   analyze(buffer, filename, {domain, mapping}) → تحليل كامل (بعد الدفع)
 */
const { parseFile } = require('./parse');
const { profileSheet, parseNumber } = require('./columns');
const { computeMetrics } = require('./metrics');
const { buildFindings, buildWarnings, buildMethods } = require('./insights');
const { domainKpiStatus, getDomain } = require('./domains');

const ROLES = ['order', 'date', 'value', 'quantity', 'price', 'product', 'category', 'expense'];
const ROLE_LABEL = {
  order: 'رقم الطلب',
  date: 'التاريخ',
  value: 'قيمة البيع / الإجمالي',
  quantity: 'الكمية',
  price: 'سعر الوحدة',
  product: 'المنتج / الصنف',
  category: 'الفئة',
  expense: 'المصروف / التكلفة',
};

function pickMapping(table, overrides = {}) {
  const cols = table.columns;
  const taken = new Set();
  const mapping = {};
  const reasons = {};

  const take = (role, col, reason) => {
    if (!col || taken.has(col.index)) return false;
    mapping[role] = col.index;
    taken.add(col.index);
    reasons[role] = reason;
    return true;
  };

  const byType = (type) => cols.filter((c) => c.type === type && c.nonEmpty > 0);
  const bestDate = byType('date').sort((a, b) => b.dateRatio - a.dateRatio)[0];
  const bestOrder = byType('orderId')[0];
  const bestValue = byType('salesValue')[0];
  const bestQty = byType('quantity')[0];
  const bestPrice = byType('price')[0];
  const bestExpense = byType('expense')[0];
  const bestProduct = byType('product').sort((a, b) => b.distinct - a.distinct)[0];
  const bestCategory = byType('category').sort((a, b) => a.distinct - b.distinct)[0];

  take('order', bestOrder, `العمود «${bestOrder ? bestOrder.name : ''}» فيه أرقام طلبات`);
  take('date', bestDate, `العمود «${bestDate ? bestDate.name : ''}» فيه ${Math.round((bestDate ? bestDate.dateRatio : 0) * 100)}% تواريخ قابلة للقراءة`);
  take('value', bestValue, `العمود «${bestValue ? bestValue.name : ''}» اسمه يوحي بقيمة/إجمالي`);
  take('quantity', bestQty, `العمود «${bestQty ? bestQty.name : ''}» يمثل عدد قطع`);
  take('price', bestPrice, `العمود «${bestPrice ? bestPrice.name : ''}» يمثل سعر وحدة`);
  take('product', bestProduct, bestProduct ? `العمود «${bestProduct.name}» فيه ${bestProduct.distinct} قيمة مختلفة` : '');
  take('category', bestCategory, bestCategory ? `العمود «${bestCategory.name}» فيه ${bestCategory.distinct} فئة` : '');
  take('expense', bestExpense, `العمود «${bestExpense ? bestExpense.name : ''}» يمثل تكلفة أو مصروف`);

  for (const role of ROLES) {
    if (overrides[role] === undefined) continue;
    if (overrides[role] === null || overrides[role] === '') {
      if (mapping[role] !== undefined) taken.delete(mapping[role]);
      delete mapping[role];
      reasons[role] = 'تم إلغاؤه يدويًا';
      continue;
    }
    const idx = Number(overrides[role]);
    const col = cols.find((c) => c.index === idx);
    if (!col) continue;
    if (mapping[role] !== undefined) taken.delete(mapping[role]);
    if (taken.has(idx)) {
      // استبعاد العمود من دوره السابق
      for (const r of Object.keys(mapping)) if (mapping[r] === idx && r !== role) delete mapping[r];
    }
    mapping[role] = idx;
    taken.add(idx);
    reasons[role] = 'اختيار يدوي';
  }

  const full = {};
  for (const role of ROLES) full[role] = mapping[role] === undefined ? null : mapping[role];
  return { mapping: full, reasons };
}

function previewRows(table, limit = 6) {
  return table.rows.slice(0, limit).map((row) =>
    table.headers.map((_, i) => {
      const v = row[i];
      if (v === null || v === undefined) return '';
      if (v instanceof Date) return v.toISOString().slice(0, 10);
      return String(v).slice(0, 40);
    })
  );
}

function quickQuality(table) {
  const seen = new Set();
  let dup = 0;
  for (const row of table.rows) {
    const sig = row.map((v) => (v === null || v === undefined ? '' : String(v).trim())).join('\u0001');
    if (seen.has(sig)) dup++;
    else seen.add(sig);
  }
  const empties = table.columns.filter((c) => c.nonEmpty === 0).map((c) => c.name);
  const mostlyEmpty = table.columns.filter((c) => c.nonEmpty > 0 && c.empty / Math.max(1, table.rows.length) > 0.3).map((c) => ({ name: c.name, empty: c.empty }));
  return { rows: table.rows.length, duplicates: dup, emptyColumns: empties, mostlyEmpty };
}

async function inspect(buffer, filename, domainId) {
  const sheets = await parseFile(buffer, filename);
  const profiles = sheets.map((s) => {
    const p = profileSheet(s);
    return {
      name: p.sheetName,
      headerIndex: p.headerIndex,
      headers: p.headers,
      rowCount: p.rows.length,
      columns: p.columns,
      emptyColumns: p.emptyColumns,
      preview: previewRows(p),
      quality: quickQuality(p),
    };
  });
  const main = profiles[0];
  const table = profileSheet(sheets[0]);
  const { mapping, reasons } = pickMapping(table);
  const kpis = domainKpiStatus(domainId || 'other', mapping);
  const warnings = [];
  const has = (v) => v !== null && v !== undefined;
  if (!has(mapping.date)) warnings.push('لا يوجد عمود تاريخ واضح؛ تحليل الفترات لن يعمل.');
  if (!has(mapping.value) && !(has(mapping.quantity) && has(mapping.price)))
    warnings.push('لا يوجد عمود قيمة، ولا كمية مع سعر وحدة؛ إجمالي المبيعات لن يُحسب.');
  if (main.quality.duplicates) warnings.push(`الملف فيه ${main.quality.duplicates} صف مكرر تمامًا.`);
  if (main.quality.emptyColumns.length) warnings.push(`أعمدة فاضية تمامًا: ${main.quality.emptyColumns.join('، ')}.`);
  if (main.rowCount < 10) warnings.push('عدد الصفوف أقل من 10؛ النتائج غير مستقرة.');

  return {
    filename,
    sheets: profiles.map((p) => ({ name: p.name, rowCount: p.rowCount, headers: p.headers })),
    activeSheet: main.name,
    headers: main.headers,
    columns: main.columns,
    preview: main.preview,
    rowCount: main.rowCount,
    quality: main.quality,
    mapping,
    reasons,
    roleLabels: ROLE_LABEL,
    kpiStatus: kpis,
    warnings,
    enoughToAnalyze: has(mapping.value) || (has(mapping.quantity) && has(mapping.price)) || has(mapping.quantity) || has(mapping.date),
  };
}

async function analyze(buffer, filename, opts = {}) {
  const sheets = await parseFile(buffer, filename);
  const table = profileSheet(sheets[0]);
  const { mapping } = pickMapping(table, opts.mapping || {});
  const metrics = computeMetrics(table, mapping, { excludeDuplicates: opts.excludeDuplicates === true });
  const domainId = opts.domain || 'other';
  const findings = buildFindings(metrics, domainId);
  const warnings = buildWarnings(metrics);
  const methods = buildMethods(metrics);
  const kpiStatus = domainKpiStatus(domainId, mapping);
  const domain = getDomain(domainId);

  const notes = [];
  if (domain.caution) notes.push({ type: 'caution', text: domain.caution });
  if (metrics.revenue.source === null)
    notes.push({ type: 'danger', text: 'البيانات غير كافية لحساب إجمالي المبيعات. التقرير يعرض ما يمكن حسابه فقط.' });

  return {
    ok: true,
    sheetName: table.sheetName,
    headers: table.headers,
    mapping: metrics.mapping,
    rowCount: metrics.rowCount,
    usedRows: metrics.usedRows,
    domain: { id: domain.id, label: domain.label, customLabel: opts.domainLabel || null },
    metrics,
    findings,
    warnings,
    methods,
    kpiStatus,
    notes,
    summary: {
      revenue: metrics.revenue.value,
      revenueSource: metrics.revenue.source,
      quantity: metrics.quantity.value,
      ops: metrics.ops.value,
      opsBasis: metrics.ops.basis,
      avg: metrics.avg.value,
      avgLabel: metrics.avg.label,
      dateRange: metrics.dateRange,
      comparison: metrics.comparison,
      quality: metrics.stats,
      excludeDuplicates: metrics.excludeDuplicates,
      revenueDated: metrics.revenueDated,
      topProduct: metrics.topProduct,
      topCategory: metrics.topCategory,
      byProduct: metrics.byProduct,
      byCategory: metrics.byCategory,
      series: metrics.series,
      cube: metrics.cube,
    },
  };
}

module.exports = { inspect, analyze, pickMapping, ROLES, ROLE_LABEL };
