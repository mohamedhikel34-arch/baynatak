'use strict';
/**
 * فحص بنية الجدول: رأس الأعمدة، أنواع القيم، واقتراح نوع كل عمود.
 * كل النتائج قابلة للتعديل من المستخدم قبل التحليل.
 */

const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };

const MONTHS = {
  يناير: 1, فبراير: 2, مارس: 3, ابريل: 4, أبريل: 4, مايو: 5, يونيو: 6, يوليو: 7, اغسطس: 8, أغسطس: 8,
  سبتمبر: 9, اكتوبر: 10, أكتوبر: 10, نوفمبر: 11, ديسمبر: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function toLatinDigits(s) {
  return String(s).replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d] || d);
}

function cleanNumberText(v) {
  let s = toLatinDigits(String(v)).trim();
  s = s.replace(/[\u066B\u066C]/g, (m) => (m === '\u066B' ? '.' : ','));
  s = s.replace(/[٠-٩]/g, (d) => AR_DIGITS[d] || d);
  s = s.replace(/(ج\.?م|جنيه|جنية|EGP|LE|USD|\$|ريال|درهم)/gi, ' ');
  s = s.replace(/\s/g, '');
  s = s.replace(/(?<=\d),(?=\d{3}\b)/g, ''); // فواصل الآلاف
  s = s.replace(/٪|%/g, '');
  return s;
}

function parseNumber(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = cleanNumberText(v);
  if (!/^[-+]?(\d+(\.\d+)?|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function excelSerialToDate(n) {
  if (!Number.isFinite(n) || n < 20000 || n > 80000) return null;
  const ms = Math.round((n - 25569) * 86400 * 1000);
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** يرجّع {date, ambiguous} أو null */
function parseDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? null : { date: v, ambiguous: false };
  }
  if (typeof v === 'number') {
    const d = excelSerialToDate(v);
    return d ? { date: d, ambiguous: false } : null;
  }
  let s = toLatinDigits(String(v)).trim();
  if (!s) return null;
  s = s.replace(/[،,]/g, ' ').replace(/\s+/g, ' ').trim();

  // ISO أو yyyy-mm-dd مع وقت
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)));
    if (!Number.isNaN(d.getTime()) && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) {
      return { date: d, ambiguous: false };
    }
  }
  // dd/mm/yyyy أو mm/dd/yyyy
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) {
    let a = +m[1];
    let b = +m[2];
    let y = +m[3];
    if (y < 100) y += y > 50 ? 1900 : 2000;
    const ambiguous = a <= 12 && b <= 12 && a !== b;
    let day = a;
    let month = b;
    if (a > 12 && b <= 12) { day = a; month = b; }
    else if (b > 12 && a <= 12) { day = b; month = a; }
    const d = new Date(Date.UTC(y, month - 1, day));
    if (!Number.isNaN(d.getTime()) && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { date: d, ambiguous };
    }
  }
  // 12 يناير 2026 / يناير 2026 / 2026 يناير
  const monthNames = Object.keys(MONTHS).join('|');
  m = s.match(new RegExp(`^(\\d{1,2})\\s+(${monthNames})\\s+(\\d{2,4})$`, 'i'));
  if (m) {
    const y = +m[3] < 100 ? +m[3] + 2000 : +m[3];
    const d = new Date(Date.UTC(y, MONTHS[m[2].toLowerCase()] - 1, +m[1]));
    if (!Number.isNaN(d.getTime())) return { date: d, ambiguous: false };
  }
  m = s.match(new RegExp(`^(${monthNames})\\s+(\\d{4})$`, 'i'));
  if (m) {
    const d = new Date(Date.UTC(+m[2], MONTHS[m[1].toLowerCase()] - 1, 1));
    if (!Number.isNaN(d.getTime())) return { date: d, ambiguous: false };
  }
  // 2026-03 (شهر فقط)
  m = s.match(/^(\d{4})[-/](\d{1,2})$/);
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, 1));
    if (!Number.isNaN(d.getTime())) return { date: d, ambiguous: false };
  }
  return null;
}

const HEADER_HINTS = [
  { type: 'date', re: /(تاريخ|يوم|شهر|سنه|سنة|date|day|month|period|time)/i },
  { type: 'orderId', re: /(رقم\s*الطلب|رقم\s*الفاتورة|كود\s*الطلب|الطلب|فاتورة|ايصال|إيصال|order\s*(id|no|number)?|invoice|receipt|bill)/i },
  { type: 'quantity', re: /(كمية|الكمية|عدد\s*القطع|عدد\s*الوحدات|الوحدات|قطع|qty|quantity|units|count\s*of\s*items)/i },
  { type: 'price', re: /(سعر\s*الوحدة|سعر\s*القطعة|السعر|سعر|unit\s*price|price)/i },
  { type: 'salesValue', re: /(اجمالي|إجمالي|المجموع|مجموع|قيمة\s*البيع|قيمة\s*المبيعات|مبيعات|ايراد|إيراد|الايراد|المبلغ|صافي|total|amount|revenue|sales|value|gross)/i },
  { type: 'expense', re: /(مصروف|مصروفات|تكلفة|التكلفة|تكاليف|هدر|خسارة|cost|expense|waste|loss)/i },
  { type: 'product', re: /(منتج|المنتج|صنف|الصنف|اسم\s*الصنف|item|product|sku|description|الوصف|بيان)/i },
  { type: 'category', re: /(فئة|الفئة|تصنيف|التصنيف|قسم|القسم|نوع|category|group|type|class)/i },
  { type: 'customer', re: /(عميل|العميل|اسم\s*العميل|customer|client)/i },
];

function hintFor(name) {
  const n = String(name || '');
  for (const h of HEADER_HINTS) if (h.re.test(n)) return h.type;
  return null;
}

function dateRatio(values) {
  let ok = 0;
  let amb = 0;
  let seen = 0;
  for (const v of values) {
    if (v === null || v === undefined || v === '') continue;
    seen++;
    const p = parseDate(v);
    if (p) {
      ok++;
      if (p.ambiguous) amb++;
    }
  }
  return { ratio: seen ? ok / seen : 0, ambiguous: amb, seen };
}

function numericRatio(values) {
  let ok = 0;
  let seen = 0;
  let decimals = 0;
  let intLike = 0;
  let negative = 0;
  let sum = 0;
  let max = -Infinity;
  for (const v of values) {
    if (v === null || v === undefined || v === '') continue;
    seen++;
    const n = parseNumber(v);
    if (n !== null) {
      ok++;
      sum += n;
      if (n > max) max = n;
      if (n < 0) negative++;
      if (!Number.isInteger(n)) decimals++;
      else intLike++;
    }
  }
  return { ratio: seen ? ok / seen : 0, seen, decimals, intLike, negative, mean: ok ? sum / ok : 0, max };
}

function pickHeaderRow(rows) {
  const limit = Math.min(rows.length, 8);
  let best = 0;
  let bestScore = -1;
  for (let i = 0; i < limit; i++) {
    const row = rows[i] || [];
    const cells = row.filter((c) => c !== null && c !== undefined && String(c).trim() !== '');
    if (cells.length < 2) continue;
    const textCells = cells.filter((c) => typeof c === 'string' && parseNumber(c) === null && !parseDate(c)).length;
    const next = rows[i + 1] || [];
    const nextNumeric = next.filter((c) => parseNumber(c) !== null).length;
    const score = textCells * 2 + Math.min(cells.length, 12) + nextNumeric;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
}

function buildTable(sheet) {
  const rows = sheet.rows || [];
  const headerIdx = pickHeaderRow(rows);
  const rawHeader = rows[headerIdx] || [];
  const width = Math.max(rawHeader.length, ...rows.slice(headerIdx + 1).map((r) => r.length), 0);
  const headers = [];
  const seen = new Set();
  for (let i = 0; i < width; i++) {
    let name = rawHeader[i];
    name = name === null || name === undefined || String(name).trim() === '' ? `عمود ${i + 1}` : String(name).trim();
    let unique = name;
    let k = 2;
    while (seen.has(unique)) unique = `${name} (${k++})`;
    seen.add(unique);
    headers.push(unique);
  }
  const dataRows = rows.slice(headerIdx + 1).filter((r) => r.some((c) => c !== null && c !== undefined && String(c).trim() !== ''));
  return { headerIndex: headerIdx, headers, rows: dataRows, width };
}

function profileColumn(name, index, rows) {
  const values = rows.map((r) => (r[index] === undefined ? null : r[index]));
  const nonEmpty = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
  const distinct = new Set(nonEmpty.map((v) => String(v).trim())).size;
  const num = numericRatio(values);
  const dt = dateRatio(values);
  const hint = hintFor(name);
  const samples = nonEmpty.slice(0, 5);

  let type = 'text';
  let confidence = 0.4;
  const notes = [];

  if (dt.ratio >= 0.6 && dt.seen > 0) {
    type = 'date';
    confidence = Math.min(0.99, dt.ratio);
    if (dt.ambiguous > 0) notes.push(`${dt.ambiguous} قيمة تاريخ مكتوبة بصيغة يوم/شهر قابلة للتبديل (مثال 03/04/2026)`);
  } else if (hint === 'date') {
    type = 'date';
    confidence = 0.45;
    notes.push('اسم العمود يوحي بتاريخ لكن معظم القيم غير قابلة للقراءة كتاريخ');
  } else if (hint && ['quantity', 'price', 'salesValue', 'expense'].includes(hint) && num.ratio >= 0.5) {
    type = hint;
    confidence = 0.9;
  } else if (num.ratio >= 0.85 && num.seen > 0) {
    // رقم بلا دلالة في الاسم: كمية صحيحة صغيرة غالبًا، وإلا سعر/قيمة
    if (num.decimals === 0 && Math.abs(num.max) <= 100000 && num.intLike >= num.seen * 0.9 && distinct <= Math.max(20, num.seen * 0.2)) {
      type = 'quantity';
      confidence = 0.55;
      notes.push('عمود رقمي بلا اسم واضح؛ افرض أنه كمية لو كان يمثل عدد القطع');
    } else {
      type = 'price';
      confidence = 0.5;
      notes.push('عمود رقمي بلا اسم واضح؛ راجع نوعه قبل التحليل');
    }
  } else if (hint === 'product' || hint === 'category' || hint === 'orderId' || hint === 'customer') {
    type = hint;
    confidence = 0.75;
  } else if (distinct <= Math.max(30, nonEmpty.length * 0.5) && nonEmpty.length) {
    type = 'category';
    confidence = 0.45;
    notes.push('قيم متكررة قليلة؛ قد تكون تصنيفًا أو وصفًا وليس منتجًا');
  } else {
    type = 'text';
    confidence = 0.5;
  }

  return {
    index,
    name,
    type,
    confidence: Number(confidence.toFixed(2)),
    nonEmpty: nonEmpty.length,
    empty: values.length - nonEmpty.length,
    distinct,
    numericRatio: Number(num.ratio.toFixed(3)),
    dateRatio: Number(dt.ratio.toFixed(3)),
    samples: samples.map((s) => (s instanceof Date ? s.toISOString().slice(0, 10) : String(s)).slice(0, 60)),
    notes,
  };
}

function profileSheet(sheet) {
  const table = buildTable(sheet);
  const columns = table.headers.map((h, i) => profileColumn(h, i, table.rows));
  const emptyColumns = columns.filter((c) => c.nonEmpty === 0).map((c) => c.name);
  return { ...table, columns, emptyColumns, sheetName: sheet.name };
}

module.exports = { parseNumber, parseDate, profileSheet, buildTable, hintFor, toLatinDigits, MONTHS };
