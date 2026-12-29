'use strict';
/**
 * محرك الحساب: يحوّل صفوف الجدول إلى مؤشرات وسلاسل زمنية.
 * كل رقم هنا محسوب من الملف نفسه، ومعه طريقة الحساب والأعمدة المستخدمة.
 */
const { parseNumber, parseDate } = require('./columns');

const TOP_N = 8;
const TOP_CATS = 6;

function round(n, d = 2) {
  if (n === null || n === undefined || !Number.isFinite(n)) return null;
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}
function dayKey(d) { return d.toISOString().slice(0, 10); }
function monthKey(d) { return d.toISOString().slice(0, 7); }

function emptyBucket() { return { rev: 0, qty: 0, ops: 0, hasRev: false, hasQty: false }; }
function addTo(b, rev, qty, ops) {
  if (rev !== null) { b.rev += rev; b.hasRev = true; }
  if (qty !== null) { b.qty += qty; b.hasQty = true; }
  b.ops += ops;
}
function finish(b) {
  return {
    rev: b.hasRev ? round(b.rev) : null,
    qty: b.hasQty ? round(b.qty, 3) : null,
    ops: b.ops,
  };
}

/**
 * mapping: {date, product, quantity, price, value, category, expense, order}
 * كل قيمة فهرس عمود أو null.
 */
function computeMetrics(table, mapping, opts = {}) {
  const excludeDuplicates = opts.excludeDuplicates === true;
  const { headers, rows } = table;
  const col = (i) => (i === null || i === undefined ? null : headers[i]);
  const get = (row, i) => (i === null || i === undefined ? null : row[i]);

  const stats = {
    rowCount: rows.length,
    usedRows: 0,
    skippedRows: 0,
    invalidDateRows: 0,
    duplicateRows: 0,
    duplicateRevenue: 0,
    missing: {},
    negatives: { quantity: 0, price: 0, value: 0 },
    nonNumeric: { quantity: 0, price: 0, value: 0 },
    zeroQty: 0,
    ambiguousDates: 0,
    emptyColumns: [],
  };

  for (const [role, idx] of Object.entries(mapping)) {
    if (idx === null || idx === undefined) continue;
    let missing = 0;
    for (const row of rows) {
      const v = row[idx];
      if (v === null || v === undefined || String(v).trim() === '') missing++;
    }
    stats.missing[role] = { column: headers[idx], count: missing };
  }

  const hasDate = mapping.date !== null && mapping.date !== undefined;
  const hasValue = mapping.value !== null && mapping.value !== undefined;
  const hasQty = mapping.quantity !== null && mapping.quantity !== undefined;
  const hasPrice = mapping.price !== null && mapping.price !== undefined;
  const hasOrder = mapping.order !== null && mapping.order !== undefined;

  const daily = new Map();
  const monthly = new Map();
  const byProduct = new Map();
  const byCategory = new Map();
  const orders = new Set();
  const cube = { categories: [], dates: [], cells: {} };

  let revenue = 0;
  let revenueSeen = false;
  let qtyTotal = 0;
  let qtySeen = false;
  let minDate = null;
  let maxDate = null;
  let usedRows = 0;
  let revenueDated = 0;
  let revenueDatedSeen = false;

  // كشف الصفوف المكررة حرفيًا في تمريرة أولى (بدون حذف افتراضي)
  const dupIdx = new Set();
  {
    const sigSeen = new Set();
    for (let i = 0; i < rows.length; i++) {
      const sig = rows[i].map((v) => (v === null || v === undefined ? '' : String(v).trim())).join('\u0001');
      if (sigSeen.has(sig)) dupIdx.add(i);
      else sigSeen.add(sig);
    }
    stats.duplicateRows = dupIdx.size;
  }

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const isDup = dupIdx.has(r);
    if (isDup && excludeDuplicates) continue;

    let date = null;
    if (hasDate) {
      const p = parseDate(row[mapping.date]);
      if (p) {
        date = p.date;
        if (p.ambiguous) stats.ambiguousDates++;
      } else if (row[mapping.date] !== null && row[mapping.date] !== undefined && String(row[mapping.date]).trim() !== '') {
        stats.invalidDateRows++;
      }
    }

    let qty = hasQty ? parseNumber(row[mapping.quantity]) : null;
    if (hasQty && qty === null && row[mapping.quantity] !== null && String(row[mapping.quantity]).trim() !== '') stats.nonNumeric.quantity++;
    if (qty !== null && qty < 0) stats.negatives.quantity++;
    if (qty === 0) stats.zeroQty++;

    let unitPrice = hasPrice ? parseNumber(row[mapping.price]) : null;
    if (hasPrice && unitPrice === null && row[mapping.price] !== null && String(row[mapping.price]).trim() !== '') stats.nonNumeric.price++;
    if (unitPrice !== null && unitPrice < 0) stats.negatives.price++;

    let lineValue = hasValue ? parseNumber(row[mapping.value]) : null;
    if (hasValue && lineValue === null && row[mapping.value] !== null && String(row[mapping.value]).trim() !== '') stats.nonNumeric.value++;
    if (lineValue !== null && lineValue < 0) stats.negatives.value++;

    let lineRevenue = null;
    if (lineValue !== null) lineRevenue = lineValue;
    else if (qty !== null && unitPrice !== null) lineRevenue = qty * unitPrice;
    else if (hasQty && qty !== null && !hasPrice && !hasValue) lineRevenue = null;

    if (hasOrder) {
      const o = row[mapping.order];
      if (o !== null && o !== undefined && String(o).trim() !== '') orders.add(String(o).trim());
    }

    const productName = mapping.product !== null && mapping.product !== undefined && row[mapping.product] !== null
      ? String(row[mapping.product]).trim() : null;
    const categoryName = mapping.category !== null && mapping.category !== undefined && row[mapping.category] !== null
      ? String(row[mapping.category]).trim() : null;

    usedRows++;
    if (lineRevenue !== null) {
      revenue += lineRevenue;
      revenueSeen = true;
      if (isDup) stats.duplicateRevenue += lineRevenue;
    }
    if (qty !== null) { qtyTotal += qty; qtySeen = true; }

    if (date) {
      if (!minDate || date < minDate) minDate = date;
      if (!maxDate || date > maxDate) maxDate = date;
      if (lineRevenue !== null) { revenueDated += lineRevenue; revenueDatedSeen = true; }
      const dk = dayKey(date);
      const mk = monthKey(date);
      if (!daily.has(dk)) daily.set(dk, emptyBucket());
      addTo(daily.get(dk), lineRevenue, qty, 1);
      if (!monthly.has(mk)) monthly.set(mk, emptyBucket());
      addTo(monthly.get(mk), lineRevenue, qty, 1);
    }

    if (productName) {
      if (!byProduct.has(productName)) byProduct.set(productName, { ...emptyBucket(), category: categoryName });
      addTo(byProduct.get(productName), lineRevenue, qty, 1);
    }
    if (categoryName) {
      if (!byCategory.has(categoryName)) byCategory.set(categoryName, emptyBucket());
      addTo(byCategory.get(categoryName), lineRevenue, qty, 1);
    }

    if (date) {
      const catKey = categoryName || 'بدون فئة';
      if (!cube.cells[catKey]) cube.cells[catKey] = {};
      if (!cube.cells[catKey][dayKey(date)]) cube.cells[catKey][dayKey(date)] = emptyBucket();
      addTo(cube.cells[catKey][dayKey(date)], lineRevenue, qty, 1);
    }
  }

  stats.usedRows = usedRows;
  stats.skippedRows = rows.length - usedRows;

  const opsValue = hasOrder ? orders.size : usedRows;
  const opsBasis = hasOrder ? 'order' : 'row';
  const opsLabel = hasOrder ? 'عدد الطلبات (أرقام طلبات مختلفة)' : 'عدد البنود (صفوف فيها بيانات)';

  const revenueSource = hasValue ? 'value' : hasQty && hasPrice ? 'qty_price' : null;
  const revenueFormula = hasValue
    ? `مجموع قيم العمود «${col(mapping.value)}»`
    : hasQty && hasPrice
      ? `مجموع (الكمية × سعر الوحدة) من العمودين «${col(mapping.quantity)}» و«${col(mapping.price)}»`
      : null;

  const avgLabel = hasOrder ? 'متوسط قيمة الطلب' : 'متوسط قيمة البند';
  const avgValue = revenueSeen && opsValue > 0 ? round(revenue / opsValue) : null;

  // سلاسل مرتبة
  const dailySeries = [...daily.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, b]) => ({ d, ...finish(b) }));
  const monthlySeries = [...monthly.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([m, b]) => ({ m, ...finish(b) }));

  const productList = [...byProduct.entries()]
    .map(([name, b]) => ({ name, ...finish(b), category: b.category }))
    .sort((a, b) => (b.rev || 0) - (a.rev || 0) || (b.qty || 0) - (a.qty || 0));
  const categoryList = [...byCategory.entries()]
    .map(([name, b]) => ({ name, ...finish(b) }))
    .sort((a, b) => (b.rev || 0) - (a.rev || 0) || (b.qty || 0) - (a.qty || 0));
  const catTotal = categoryList.reduce((s, c) => s + (c.rev || 0), 0);
  for (const c of categoryList) c.share = catTotal > 0 && c.rev !== null ? round((c.rev / catTotal) * 100, 1) : null;

  // مكعب الفئات × الأيام لدعم الفلاتر (بيانات مجمّعة فقط)
  const catNames = categoryList.slice(0, TOP_CATS).map((c) => c.name);
  const allDates = dailySeries.map((x) => x.d);
  const cubeOut = { categories: catNames, dates: allDates, cells: {} };
  for (const cat of catNames) {
    cubeOut.cells[cat] = {};
    for (const d of allDates) {
      const b = cube.cells[cat] && cube.cells[cat][d];
      if (b) cubeOut.cells[cat][d] = finish(b);
      else cubeOut.cells[cat][d] = { rev: 0, qty: 0, ops: 0 };
    }
  }

  // مقارنة فترات
  let comparison = null;
  if (monthlySeries.length >= 2) {
    const last = monthlySeries[monthlySeries.length - 1];
    const prev = monthlySeries[monthlySeries.length - 2];
    const field = last.rev !== null && prev.rev !== null ? 'rev' : 'qty';
    const a = prev[field];
    const b = last[field];
    if (a !== null && a !== 0 && b !== null) {
      comparison = {
        basis: field === 'rev' ? 'الإيراد' : 'الكمية',
        from: prev.m,
        to: last.m,
        fromValue: a,
        toValue: b,
        changePct: round(((b - a) / Math.abs(a)) * 100, 1),
        note: last.m === maxDate ? monthKey(maxDate) : null,
        partialLastMonth: maxDate ? monthKey(maxDate) === last.m && maxDate.getUTCDate() < 28 : false,
      };
    }
  }

  const monthsCount = monthlySeries.length;
  const dateRange = minDate && maxDate
    ? {
        from: dayKey(minDate),
        to: dayKey(maxDate),
        days: Math.round((maxDate - minDate) / 86400000) + 1,
        months: monthsCount,
      }
    : null;

  return {
    headers,
    mapping: Object.fromEntries(Object.entries(mapping).map(([k, v]) => [k, v === null || v === undefined ? null : headers[v]])),
    stats,
    rowCount: rows.length,
    usedRows,
    excludeDuplicates,
    revenueDated: revenueDatedSeen ? round(revenueDated) : null,
    revenue: {
      value: revenueSeen ? round(revenue) : null,
      source: revenueSource,
      formula: revenueFormula,
      column: hasValue ? col(mapping.value) : hasQty && hasPrice ? `${col(mapping.quantity)} × ${col(mapping.price)}` : null,
    },
    quantity: { value: qtySeen ? round(qtyTotal, 3) : null, column: col(mapping.quantity) },
    ops: { value: opsValue, basis: opsBasis, label: opsLabel, distinctOrders: hasOrder ? orders.size : null },
    avg: { value: avgValue, label: avgLabel, formula: revenueSeen && opsValue ? `${round(revenue)} ÷ ${opsValue}` : null },
    expense: mapping.expense !== null && mapping.expense !== undefined
      ? { value: round(rows.reduce((s, r) => s + (parseNumber(r[mapping.expense]) || 0), 0)), column: col(mapping.expense) }
      : null,
    dateRange,
    series: { daily: dailySeries, monthly: monthlySeries },
    byProduct: productList.slice(0, TOP_N),
    productsTotal: productList.length,
    byCategory: categoryList,
    cube: cubeOut,
    comparison,
    topCategory: categoryList[0] || null,
    topProduct: productList[0] || null,
  };
}

module.exports = { computeMetrics, round };
