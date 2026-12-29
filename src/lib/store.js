'use strict';
/**
 * تخزين محلي (JSON) بنفس شكل جداول Supabase في schema.sql.
 * كل الكتابات atomic (ملف مؤقت ثم rename) وكل السجلات في الذاكرة.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

const DB_FILE = path.join(config.dataDir, 'db.json');
const TMP_FILE = DB_FILE + '.tmp';

const uid = (p) => `${p}_${crypto.randomBytes(9).toString('hex')}`;

const DEFAULT_SETTINGS = {
  plans: {
    single: { id: 'single', label: 'تحليل ملف واحد', price: 420, currency: 'EGP', files: 1, period: 'once', maxFileMb: 20, note: 'ملف واحد + تقرير + لوحة' },
    monthly: { id: 'monthly', label: 'اشتراك شهري', price: 2000, currency: 'EGP', filesPerPeriod: 30, period: 'month', maxFileMb: 20, seats: 1 },
    yearly: { id: 'yearly', label: 'اشتراك سنوي', price: 18000, currency: 'EGP', filesPerPeriod: 360, period: 'year', maxFileMb: 20, seats: 1, monthlyEquivalent: 1500, savingVsMonthly: 6000 },
  },
  maxFileMb: 20,
  retentionDays: 30,
  supportEmail: config.contactEmail || '',
  supportPhone: config.contactPhone || '',
  legalName: config.legalName || '',
  siteTexts: {
    heroTitle: 'افهم أرقامك. قرّر بثقة.',
    heroSubtitle: 'ارفع ملف Excel أو CSV، واختر مجال شغلك، واكتشف أهم المؤشرات والملاحظات في لوحة واضحة مبنية على بياناتك.',
    startingPriceNote: 'تحليل الملف الواحد يبدأ من 420 جنيهًا.',
    analysisDisclaimer: 'التحليل آلي ومبني على الملف اللي رفعته. راجع النتائج قبل أي قرار مهم.',
  },
  businessTypes: [
    { id: 'supermarket', label: 'سوبرماركت أو بقالة', active: true },
    { id: 'pharmacy', label: 'صيدلية', active: true },
    { id: 'cafe', label: 'كافيه', active: true },
    { id: 'restaurant', label: 'مطعم', active: true },
    { id: 'factory', label: 'مصنع أو إنتاج', active: true },
    { id: 'ecommerce', label: 'متجر إلكتروني', active: true },
    { id: 'retail', label: 'محل بيع بالتجزئة', active: true },
    { id: 'services', label: 'شركة خدمات', active: true },
    { id: 'wholesale', label: 'شركة توزيع أو جملة', active: true },
    { id: 'clinic', label: 'عيادة أو مركز طبي', active: true },
    { id: 'logistics', label: 'شحن أو لوجستيك', active: true },
    { id: 'education', label: 'تعليم أو تدريب', active: true },
    { id: 'realestate', label: 'عقارات', active: true },
    { id: 'finance', label: 'مصروفات وإدارة مالية', active: true },
    { id: 'other', label: 'نشاط آخر', active: true, allowsCustom: true },
  ],
};

const DEFAULT_FAQS = [
  {
    id: 'faq_1',
    q: 'هل التحليل بيقرأ ملفي فعلًا؟',
    a: 'نعم. النظام يقرأ الأوراق والأعمدة والصفوف من الملف نفسه، ويحسب المؤشرات برمجيًا. مفيش أرقام جاهزة أو نتائج ثابتة معروضة كأنها تحليل.',
    order: 1,
  },
  {
    id: 'faq_2',
    q: 'إيه أنواع الملفات المقبولة؟',
    a: 'XLSX وXLS وCSV حتى 20 ميجابايت للملف (الحد قابل للتعديل من الإدارة). لو ملفك XLS قديم جدًا ومقروء بصعوبة، حوّله إلى XLSX.',
    order: 2,
  },
  {
    id: 'faq_3',
    q: 'هل تعدّلون ملفي الأصلي؟',
    a: 'لا. الملف يُقرأ فقط ولا يُعدّل، ويُحفظ في تخزين خاص. يُحذف تلقائيًا بعد 30 يومًا من اكتمال التحليل، أو فورًا لو طلبت حذفه.',
    order: 3,
  },
  {
    id: 'faq_4',
    q: 'هل بتستنتجوا أسباب؟',
    a: 'لا. التقرير يعرض أرقامًا محسوبة من بياناتك وطريقة حساب كل رقم. لو البيانات مش كافية لتفسير، بيقول لك إنها غير كافية بدل تخمين.',
    order: 4,
  },
  {
    id: 'faq_5',
    q: 'إيه اللي يحصل لو الملف مش مناسب؟',
    a: 'قبل الدفع بنعرض لك الأعمدة اللي تعرّفنا عليها والمشاكل المؤثرة على الدقة. لو الملف مش كافي للتحليل، بنقول لك قبل الدفع ومش بناخد فلوس.',
    order: 5,
  },
  {
    id: 'faq_6',
    q: 'هل بياناتي بتتبعت لأي ذكاء اصطناعي؟',
    a: 'لا تُرسل صفوف خام ولا بيانات حساسة. التحليل كله حسابي داخل النظام. أي شرح لغوي مستقبلًا هيبني على ملخصات محسوبة ومحدودة فقط.',
    order: 6,
  },
  {
    id: 'faq_7',
    q: 'إزاي أدفع؟',
    a: 'الدفع في النسخة الحالية وضع تجريبي معلَّم بوضوح، ومفيش أي مبلغ بيتخصم. بوابة Paymob جاهزة في الكود وتتفعّل بعد ربط حساب التاجر.',
    order: 7,
  },
  {
    id: 'faq_8',
    q: 'أقدر ألغي أو أسترد فلوسي؟',
    a: 'شروط الإلغاء والاسترداد مكتوبة في صفحة الشروط. قبل ما نطلق البوابة الحقيقية، الشروط دي لازم مراجعة قانونية منك.',
    order: 8,
  },
];

function defaults() {
  return {
    meta: { version: 1, createdAt: new Date().toISOString() },
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
    users: [],
    sessions: [],
    files: [],
    orders: [],
    reports: [],
    tickets: [],
    faqs: JSON.parse(JSON.stringify(DEFAULT_FAQS)),
    access: [],
    events: [],
  };
}

let db = null;

function ensureDir() {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(path.join(config.dataDir, 'uploads'), { recursive: true });
}

function load() {
  if (db) return db;
  ensureDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    } catch (e) {
      const backup = DB_FILE + '.corrupt-' + Date.now();
      fs.copyFileSync(DB_FILE, backup);
      db = defaults();
      save();
    }
  } else {
    db = defaults();
    save();
  }
  for (const k of Object.keys(defaults())) if (db[k] === undefined) db[k] = defaults()[k];
  return db;
}

function save() {
  if (!db) return;
  fs.writeFileSync(TMP_FILE, JSON.stringify(db), 'utf8');
  fs.renameSync(TMP_FILE, DB_FILE);
}

function update(fn) {
  load();
  const out = fn(db);
  save();
  return out;
}

function logEvent(type, data = {}) {
  update((d) => {
    d.events.unshift({ id: uid('ev'), type, at: new Date().toISOString(), ...data });
    d.events = d.events.slice(0, 500);
  });
}

function logAccess(actorId, action, target) {
  update((d) => {
    d.access.unshift({ id: uid('acc'), actorId, action, target, at: new Date().toISOString() });
    d.access = d.access.slice(0, 500);
  });
}

module.exports = { load, save, update, uid, defaults, logEvent, logAccess, DB_FILE, DEFAULT_SETTINGS };
