'use strict';
/**
 * يولّد ملفات الاختبار الستة + القيم المتوقعة المحسوبة مباشرة من نفس البيانات.
 * كل الأرقام والأسماء مصطنعة (لا توجد أي بيانات عملاء حقيقية).
 */
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const OUT = path.join(__dirname, 'fixtures');
fs.mkdirSync(OUT, { recursive: true });

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r2 = (n) => Math.round(n * 100) / 100;
function countDup(rows) {
  const seen = new Set();
  let d = 0;
  for (const r of rows) {
    const sig = r.map((v) => (v === null || v === undefined ? '' : String(v).trim())).join('|');
    if (seen.has(sig)) d++;
    else seen.add(sig);
  }
  return d;
}
function dedupe(rows) {
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const sig = r.map((v) => (v === null || v === undefined ? '' : String(v).trim())).join('|');
    if (!seen.has(sig)) { seen.add(sig); out.push(r); }
  }
  return out;
}

const PRODUCTS = [
  { name: 'لبن جهينة 1 لتر', cat: 'ألبان', price: 32.5 },
  { name: 'أرز مصري 1 كجم', cat: 'بقالة', price: 28 },
  { name: 'شاي العروسة 250 جم', cat: 'مشروبات', price: 45 },
  { name: 'زيت عافية 1 لتر', cat: 'زيوت', price: 78.5 },
  { name: 'مياه نستله 1.5 لتر', cat: 'مشروبات', price: 7 },
  { name: 'جبنة رومي 250 جم', cat: 'ألبان', price: 95 },
  { name: 'مكرونة إيطالية 400 جم', cat: 'بقالة', price: 18.75 },
];

function isoAddDays(startIso, days) {
  const d = new Date(startIso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}
const iso = (d) => d.toISOString().slice(0, 10);

function ddmmyyyy(d) {
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

async function writeXlsx(file, headers, rows, sheetName = 'البيانات') {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName);
  ws.addRow(headers);
  for (const row of rows) ws.addRow(row);
  ws.getRow(1).font = { bold: true };
  headers.forEach((_, i) => { ws.getColumn(i + 1).width = 18; });
  await wb.xlsx.writeFile(path.join(OUT, file));
}

function writeCsv(file, headers, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [headers.map(esc).join(',')];
  for (const row of rows) lines.push(row.map(esc).join(','));
  fs.writeFileSync(path.join(OUT, file), '\ufeff' + lines.join('\r\n'), 'utf8');
}

(async () => {
  const expected = {};

  // 1) مبيعات سليمة — 240 صف، 3 شهور، أرقام طلبات مشتركة
  {
    const rnd = mulberry32(20261201);
    const rows = [];
    let orderNo = 1000;
    const start = '2026-10-01';
    for (let i = 0; i < 240; i++) {
      if (i % 2 === 0) orderNo++;
      const p = PRODUCTS[Math.floor(rnd() * PRODUCTS.length)];
      const qty = 1 + Math.floor(rnd() * 8);
      const total = r2(qty * p.price);
      const day = isoAddDays(start, Math.floor(rnd() * 81));
      rows.push([iso(day), `ORD-${orderNo}`, p.name, p.cat, qty, p.price, total]);
    }
    await writeXlsx('01-sales-clean.xlsx', ['التاريخ', 'رقم الطلب', 'المنتج', 'الفئة', 'الكمية', 'سعر الوحدة', 'الإجمالي'], rows);
    const sum = (f) => r2(rows.reduce((s, r) => s + f(r), 0));
    const byProd = {};
    for (const r of rows) byProd[r[2]] = r2((byProd[r[2]] || 0) + r[6]);
    const top = Object.entries(byProd).sort((a, b) => b[1] - a[1])[0];
    expected['01-sales-clean.xlsx'] = {
      rows: 240,
      revenue: sum((r) => r[6]),
      quantity: r2(rows.reduce((s, r) => s + r[4], 0)),
      orders: new Set(rows.map((r) => r[1])).size,
      duplicates: 0,
      topProduct: top[0],
      topProductRevenue: top[1],
      months: 3,
    };
  }

  // 2) أعمدة عربية وإنجليزية مختلطة + CSV + أرقام عربية-هندية في بعض الخلايا
  {
    const rnd = mulberry32(77);
    const rows = [];
    const start = '2026-11-01';
    for (let i = 0; i < 80; i++) {
      const p = PRODUCTS[Math.floor(rnd() * PRODUCTS.length)];
      const qty = 1 + Math.floor(rnd() * 5);
      const day = isoAddDays(start, Math.floor(rnd() * 40));
      rows.push([iso(day), p.name, p.cat, qty, p.price, r2(qty * p.price)]);
    }
    // قيمتين بأرقام عربية-هندية لاختبار التحويل
    rows[3][3] = '٤';
    rows[3][5] = r2(4 * PRODUCTS.find((p) => p.name === rows[3][1]).price);
    writeCsv('02-mixed-headers.csv', ['Date', 'Product', 'Category', 'Qty', 'Unit Price', 'Total'], rows);
    const byProd = {};
    for (const r of rows) byProd[r[1]] = r2((byProd[r[1]] || 0) + r[5]);
    const top = Object.entries(byProd).sort((a, b) => b[1] - a[1])[0];
    expected['02-mixed-headers.csv'] = {
      rows: 80,
      revenue: r2(rows.reduce((s, r) => s + r[5], 0)),
      quantity: r2(rows.reduce((s, r) => s + Number(String(r[3]).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))), 0)),
      duplicates: countDup(rows),
      topProduct: top[0],
    };
  }

  // 3) قيم ناقصة
  {
    const rnd = mulberry32(555);
    const rows = [];
    let expectedRevenue = 0;
    const start = '2026-09-01';
    for (let i = 0; i < 120; i++) {
      const p = PRODUCTS[Math.floor(rnd() * PRODUCTS.length)];
      let qty = 1 + Math.floor(rnd() * 6);
      const day = isoAddDays(start, Math.floor(rnd() * 60));
      let total = r2(qty * p.price);
      const roll = rnd();
      let qtyOut = qty;
      let totalOut = total;
      let dateOut = iso(day);
      if (roll < 0.15) qtyOut = null;            // كمية ناقصة
      else if (roll < 0.25) { totalOut = null; } // إجمالي ناقص → المحرك يحسب كمية × سعر
      if (rnd() < 0.08) dateOut = null;          // تاريخ ناقص
      // القيمة المتوقعة: الإجمالي لو موجود، وإلا كمية×سعر
      const eff = totalOut !== null ? totalOut : qtyOut !== null ? r2(qtyOut * p.price) : 0;
      expectedRevenue += eff;
      rows.push([dateOut, `INV-${9000 + i}`, p.name, p.cat, qtyOut, p.price, totalOut]);
    }
    await writeXlsx('03-missing-values.xlsx', ['تاريخ الفاتورة', 'رقم الفاتورة', 'الصنف', 'الفئة', 'الكمية', 'السعر', 'المبلغ'], rows);
    expected['03-missing-values.xlsx'] = { rows: 120, revenue: r2(expectedRevenue) };
  }

  // 4) تكرارات — 100 صف فريد + 10 صفوف مكررة حرفيًا
  {
    const rnd = mulberry32(4242);
    const unique = [];
    const start = '2026-10-05';
    for (let i = 0; i < 100; i++) {
      const p = PRODUCTS[Math.floor(rnd() * PRODUCTS.length)];
      const qty = 1 + Math.floor(rnd() * 4);
      unique.push([iso(isoAddDays(start, Math.floor(rnd() * 50))), p.name, p.cat, qty, p.price, r2(qty * p.price)]);
    }
    const rows = unique.concat(unique.slice(0, 10));
    await writeXlsx('04-duplicates.xlsx', ['التاريخ', 'المنتج', 'الفئة', 'الكمية', 'السعر', 'الإجمالي'], rows);
    const dd = dedupe(rows);
    expected['04-duplicates.xlsx'] = {
      rows: 110,
      uniqueRows: dd.length,
      duplicates: countDup(rows),
      revenue: r2(rows.reduce((s, r) => s + r[5], 0)),
      revenueExcludeDup: r2(dd.reduce((s, r) => s + r[5], 0)),
    };
  }

  // 5) تواريخ غير واضحة (صيغ مختلطة + نص غير مفهوم)
  {
    const rnd = mulberry32(9090);
    const rows = [];
    const start = '2026-03-01';
    let ambiguous = 0;
    let invalid = 0;
    for (let i = 0; i < 60; i++) {
      const p = PRODUCTS[Math.floor(rnd() * PRODUCTS.length)];
      const qty = 1 + Math.floor(rnd() * 5);
      const day = isoAddDays(start, Math.floor(rnd() * 45));
      const mode = i % 4;
      let dateOut;
      if (mode === 0) { dateOut = ddmmyyyy(day); if (day.getUTCDate() <= 12 && day.getUTCMonth() + 1 <= 12) ambiguous++; }
      else if (mode === 1) dateOut = iso(day);
      else if (mode === 2) { const mn = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو'][day.getUTCMonth()] || 'مايو'; dateOut = `${day.getUTCDate()} ${mn} ${day.getUTCFullYear()}`; }
      else { dateOut = i % 8 === 3 ? 'غير محدد' : ddmmyyyy(day); if (dateOut === 'غير محدد') invalid++; }
      rows.push([dateOut, p.name, p.cat, qty, p.price, r2(qty * p.price)]);
    }
    await writeXlsx('05-unclear-dates.xlsx', ['التاريخ', 'المنتج', 'الفئة', 'الكمية', 'السعر', 'الإجمالي'], rows);
    expected['05-unclear-dates.xlsx'] = { rows: 60, ambiguousAtLeast: 1, invalidAtLeast: 1, revenue: r2(rows.reduce((s, r) => s + r[5], 0)), duplicates: countDup(rows) };
  }

  // 6) بيانات غير كافية — أعمدة نصية فقط
  {
    const rows = [
      ['أحمد', 'عميل جديد', 'اتصل'],
      ['منى', 'عميل قديم', 'زيارة'],
      ['سيد', 'عميل جديد', 'واتساب'],
      ['هدى', 'عميل قديم', 'زيارة'],
      ['كريم', 'عميل جديد', 'اتصل'],
    ];
    await writeXlsx('06-insufficient.xlsx', ['الاسم', 'ملاحظة', 'طريقة التواصل'], rows);
    expected['06-insufficient.xlsx'] = { rows: 5, revenue: null };
  }

  fs.writeFileSync(path.join(OUT, 'expected.json'), JSON.stringify(expected, null, 2), 'utf8');
  console.log('fixtures written:', fs.readdirSync(OUT).join(', '));
})();
