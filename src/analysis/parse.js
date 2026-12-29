'use strict';
/**
 * قراءة الملفات: XLSX / XLS / CSV
 * - يرجّع أوراقًا (sheets) كل واحدة فيها headers + rows (مصفوفات قيم خام)
 * - لا يعدّل الملف الأصلي ولا يكتب أي صف خام في السجلات
 */
const path = require('path');
const { execFileSync } = require('child_process');

const MAX_ROWS_PER_SHEET = 200000;

function extOf(filename) {
  return path.extname(String(filename || '')).toLowerCase();
}

function normalizeCell(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if (v.result !== undefined) return normalizeCell(v.result);
    if (v.text !== undefined) return String(v.text);
    if (v.richText) return v.richText.map((t) => t.text || '').join('');
    if (v.hyperlink !== undefined && v.text !== undefined) return String(v.text);
    if (v.error) return null;
    return String(v);
  }
  if (typeof v === 'string') {
    const t = v.replace(/\u00a0/g, ' ').trim();
    return t === '' ? null : t;
  }
  return v;
}

function decodeText(buf) {
  // UTF-8 مع أو بدون BOM، ثم windows-1256 كبديل للنصوص العربية القديمة
  const hasBom = buf.length > 2 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  const body = hasBom ? buf.slice(3) : buf;
  const utf8 = body.toString('utf8');
  const bad = (utf8.match(/\ufffd/g) || []).length;
  if (bad === 0) return utf8;
  try {
    return new TextDecoder('windows-1256', { fatal: false }).decode(body);
  } catch (_e) {
    return utf8;
  }
}

function sniffDelimiter(text) {
  const head = text.split(/\r?\n/).slice(0, 5).join('\n');
  const counts = { ',': 0, ';': 0, '\t': 0, '|': 0 };
  for (const line of head.split(/\r?\n/)) {
    for (const ch of Object.keys(counts)) counts[ch] += line.split(ch).length - 1;
  }
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
}

function trimTrailingEmpty(row) {
  let end = row.length;
  while (end > 0 && (row[end - 1] === null || row[end - 1] === undefined || row[end - 1] === '')) end--;
  return row.slice(0, end);
}

function parseCsv(buffer) {
  const text = decodeText(buffer).replace(/^\ufeff/, '');
  const { parse } = require('csv-parse/sync');
  const records = parse(text, {
    delimiter: sniffDelimiter(text),
    relax_column_count: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
  });
  const rows = records.map((r) => trimTrailingEmpty(r.map(normalizeCell))).slice(0, MAX_ROWS_PER_SHEET);
  return [{ name: 'الورقة 1', rows }];
}

async function parseXlsx(buffer) {
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch (e) {
    // أي فشل في قراءة الملف يتحول لرسالة عربية مفهومة (مفيش تفاصيل تقنية للمستخدم)
    const err = new Error('الملف مش مقروء. جرّب تحفظه بصيغة XLSX أو CSV تاني وارفعه.');
    err.code = 'UNREADABLE_FILE';
    throw err;
  }
  const sheets = [];
  if (!wb || typeof wb.eachSheet !== 'function') {
    const err = new Error('الملف مش مقروء. جرّب تحفظه بصيغة XLSX أو CSV تاني وارفعه.');
    err.code = 'UNREADABLE_FILE';
    throw err;
  }
  wb.eachSheet((ws) => {
    const rows = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const values = [];
      const n = Math.max(row.cellCount, row.actualCellCount || 0);
      for (let i = 1; i <= n; i++) values.push(normalizeCell(row.getCell(i).value));
      const trimmed = trimTrailingEmpty(values);
      if (trimmed.length) rows.push(trimmed);
    });
    if (rows.length) sheets.push({ name: ws.name || `ورقة ${sheets.length + 1}`, rows: rows.slice(0, MAX_ROWS_PER_SHEET) });
  });
  return sheets;
}

/**
 * XLS القديم (BIFF): لا محلّل JS مضمّن؛ نستخدم مساعد Python اختياري (xlrd).
 * لو غير متاح نرجّع خطأ مفهومًا للمستخدم بدل تخمين.
 */
function parseXls(buffer) {
  const script = `
import sys, json, xlrd
data = sys.stdin.buffer.read()
book = xlrd.open_workbook(file_contents=data)
out = []
for sh in book.sheets():
    rows = []
    for r in range(sh.nrows):
        row = []
        for c in range(sh.ncols):
            cell = sh.cell(r, c)
            v = cell.value
            if cell.ctype == 3:
                try:
                    v = xlrd.xldate.xldate_as_datetime(v, book.datemode).strftime('%Y-%m-%d')
                except Exception:
                    v = None
            elif cell.ctype == 0:
                v = None
            elif cell.ctype == 2:
                if isinstance(v, float) and v.is_integer():
                    v = int(v)
            elif cell.ctype == 1:
                v = v.strip() or None
            elif cell.ctype == 5:
                v = None
            row.append(v)
        while row and (row[-1] is None or row[-1] == ''):
            row.pop()
        if row:
            rows.append(row)
    out.append({'name': sh.name, 'rows': rows})
json.dump(out, sys.stdout, ensure_ascii=False)
`;
  try {
    const res = execFileSync('python3', ['-c', script], {
      input: buffer,
      maxBuffer: 256 * 1024 * 1024,
      timeout: 60000,
    });
    const sheets = JSON.parse(res.toString('utf8'));
    return sheets.map((s) => ({ name: s.name || 'ورقة', rows: s.rows.slice(0, MAX_ROWS_PER_SHEET) }));
  } catch (err) {
    const msg = String(err && err.stderr ? err.stderr : err.message || '');
    const e = new Error(
      'تعذّر قراءة ملف XLS القديم على هذا الخادم. حوّل الملف إلى XLSX أو CSV ثم ارفعه من جديد.' +
        (msg.includes('xlrd') ? ' (مساعد القراءة xlrd غير مثبّت على الخادم)' : '')
    );
    e.code = 'XLS_UNSUPPORTED';
    throw e;
  }
}

async function parseFile(buffer, filename) {
  const ext = extOf(filename);
  let sheets;
  if (ext === '.csv' || ext === '.txt') sheets = parseCsv(buffer);
  else if (ext === '.xlsx' || ext === '.xlsm') sheets = await parseXlsx(buffer);
  else if (ext === '.xls') sheets = parseXls(buffer);
  else {
    const e = new Error('نوع الملف غير مدعوم. المسموح: XLSX أو XLS أو CSV.');
    e.code = 'UNSUPPORTED_TYPE';
    throw e;
  }
  sheets = sheets.filter((s) => s.rows && s.rows.length);
  if (!sheets.length) {
    const e = new Error('الملف لا يحتوي على أي صفوف بيانات.');
    e.code = 'EMPTY_FILE';
    throw e;
  }
  return sheets;
}

module.exports = { parseFile, normalizeCell, extOf };
