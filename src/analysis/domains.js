'use strict';
/**
 * مجالات النشاط والمؤشرات المقترحة لكل مجال.
 * كل مؤشر يحدد الأعمدة اللي محتاجها؛ لو مش موجودة يظهر كـ«غير متاح في بياناتك» مع سبب.
 */

const DOMAINS = [
  {
    id: 'supermarket',
    label: 'سوبرماركت أو بقالة',
    kpis: [
      { id: 'revenue', label: 'إجمالي المبيعات', needs: ['value|qty+price'] },
      { id: 'quantity', label: 'إجمالي الكميات المبيعة', needs: ['quantity'] },
      { id: 'topProducts', label: 'الأكثر بيعًا (منتج وفئة)', needs: ['product'] },
      { id: 'trend', label: 'المبيعات حسب اليوم والشهر', needs: ['date', 'value|qty+price'] },
      { id: 'basket', label: 'متوسط قيمة البند', needs: ['value|qty+price'] },
    ],
  },
  {
    id: 'pharmacy',
    label: 'صيدلية',
    kpis: [
      { id: 'revenue', label: 'إجمالي المبيعات', needs: ['value|qty+price'] },
      { id: 'quantity', label: 'الكميات المبيعة', needs: ['quantity'] },
      { id: 'topProducts', label: 'المنتجات والفئات الأعلى حركة', needs: ['product'] },
      { id: 'trend', label: 'تغيّر المبيعات حسب الفترة', needs: ['date'] },
    ],
    caution: 'التحليل مالي وتشغيلي فقط. لا نستنتج أي شيء صحي أو طبي من بيانات صيدلية، ولا نربط بين منتج وحالة مرضية.',
  },
  {
    id: 'cafe',
    label: 'كافيه',
    kpis: [
      { id: 'revenue', label: 'إجمالي المبيعات', needs: ['value|qty+price'] },
      { id: 'topProducts', label: 'المنتجات والفئات الأعلى مبيعًا', needs: ['product'] },
      { id: 'trend', label: 'المبيعات حسب اليوم', needs: ['date'] },
      { id: 'basket', label: 'متوسط قيمة الطلب أو البند', needs: ['value|qty+price'] },
    ],
  },
  {
    id: 'restaurant',
    label: 'مطعم',
    kpis: [
      { id: 'revenue', label: 'إجمالي المبيعات', needs: ['value|qty+price'] },
      { id: 'topProducts', label: 'الأصناف الأعلى مبيعًا', needs: ['product'] },
      { id: 'trend', label: 'المبيعات حسب اليوم والشهر', needs: ['date'] },
      { id: 'basket', label: 'متوسط قيمة الطلب أو البند', needs: ['value|qty+price'] },
    ],
  },
  {
    id: 'factory',
    label: 'مصنع أو إنتاج',
    kpis: [
      { id: 'quantity', label: 'إجمالي الإنتاج أو الكميات', needs: ['quantity'] },
      { id: 'revenue', label: 'قيمة المبيعات', needs: ['value|qty+price'] },
      { id: 'expense', label: 'التكاليف أو الهدر', needs: ['expense'] },
      { id: 'trend', label: 'الإنتاج والمبيعات حسب الفترة', needs: ['date'] },
      { id: 'topProducts', label: 'أعلى الأصناف إنتاجًا أو بيعًا', needs: ['product'] },
    ],
  },
  {
    id: 'ecommerce',
    label: 'متجر إلكتروني',
    kpis: [
      { id: 'orders', label: 'عدد الطلبات', needs: ['order'] },
      { id: 'revenue', label: 'إجمالي المبيعات', needs: ['value|qty+price'] },
      { id: 'basket', label: 'متوسط قيمة الطلب', needs: ['order', 'value|qty+price'] },
      { id: 'topProducts', label: 'المنتجات الأعلى مبيعًا', needs: ['product'] },
      { id: 'trend', label: 'الطلبات والمبيعات حسب الفترة', needs: ['date'] },
    ],
  },
  {
    id: 'retail',
    label: 'محل بيع بالتجزئة',
    kpis: [
      { id: 'revenue', label: 'إجمالي المبيعات', needs: ['value|qty+price'] },
      { id: 'quantity', label: 'الكميات المبيعة', needs: ['quantity'] },
      { id: 'topProducts', label: 'الأكثر بيعًا', needs: ['product'] },
      { id: 'trend', label: 'المبيعات حسب الفترة', needs: ['date'] },
    ],
  },
  {
    id: 'services',
    label: 'شركة خدمات',
    kpis: [
      { id: 'revenue', label: 'قيمة الأعمال أو الفواتير', needs: ['value|qty+price'] },
      { id: 'orders', label: 'عدد الأعمال أو الفواتير', needs: ['order'] },
      { id: 'basket', label: 'متوسط قيمة العمل', needs: ['value|qty+price'] },
      { id: 'trend', label: 'الأعمال حسب الفترة', needs: ['date'] },
    ],
  },
  {
    id: 'wholesale',
    label: 'شركة توزيع أو جملة',
    kpis: [
      { id: 'revenue', label: 'إجمالي المبيعات', needs: ['value|qty+price'] },
      { id: 'quantity', label: 'الكميات الموزعة', needs: ['quantity'] },
      { id: 'topProducts', label: 'أعلى الأصناف أو العملاء', needs: ['product'] },
      { id: 'trend', label: 'المبيعات حسب الفترة', needs: ['date'] },
      { id: 'expense', label: 'التكاليف', needs: ['expense'] },
    ],
  },
  {
    id: 'clinic',
    label: 'عيادة أو مركز طبي',
    kpis: [
      { id: 'revenue', label: 'إجمالي الإيرادات', needs: ['value|qty+price'] },
      { id: 'orders', label: 'عدد الزيارات أو الفواتير', needs: ['order'] },
      { id: 'basket', label: 'متوسط قيمة الزيارة', needs: ['order', 'value|qty+price'] },
      { id: 'trend', label: 'الإيرادات حسب الفترة', needs: ['date'] },
    ],
    caution: 'التحليل مالي وتشغيلي فقط. لا نستنتج أي شيء صحي أو طبي من بيانات عيادة، ولا نصنّف حالات أو أمراض.',
  },
  {
    id: 'education',
    label: 'تعليم أو تدريب',
    kpis: [
      { id: 'revenue', label: 'إجمالي الإيرادات', needs: ['value|qty+price'] },
      { id: 'orders', label: 'عدد الاشتراكات أو الدفعات', needs: ['order'] },
      { id: 'topProducts', label: 'أعلى الكورسات أو المجموعات', needs: ['product'] },
      { id: 'trend', label: 'الإيرادات حسب الفترة', needs: ['date'] },
    ],
  },
  {
    id: 'realestate',
    label: 'عقارات',
    kpis: [
      { id: 'revenue', label: 'قيمة الصفقات أو العمولات', needs: ['value|qty+price'] },
      { id: 'orders', label: 'عدد الصفقات', needs: ['order'] },
      { id: 'trend', label: 'القيمة حسب الفترة', needs: ['date'] },
      { id: 'topProducts', label: 'أعلى الوحدات أو المناطق', needs: ['product'] },
    ],
  },
  {
    id: 'finance',
    label: 'مصروفات وإدارة مالية',
    kpis: [
      { id: 'expense', label: 'إجمالي المصروفات', needs: ['expense'] },
      { id: 'revenue', label: 'إجمالي الدخل', needs: ['value|qty+price'] },
      { id: 'topProducts', label: 'أكبر بنود المصروف', needs: ['product'] },
      { id: 'trend', label: 'المصروفات حسب الشهر', needs: ['date'] },
    ],
  },
  {
    id: 'other',
    label: 'نشاط آخر',
    custom: true,
    kpis: [
      { id: 'revenue', label: 'إجمالي القيم أو المبيعات', needs: ['value|qty+price'] },
      { id: 'quantity', label: 'إجمالي الكميات', needs: ['quantity'] },
      { id: 'topProducts', label: 'الأعلى تكرارًا أو قيمة', needs: ['product'] },
      { id: 'trend', label: 'التغيّر حسب الفترة', needs: ['date'] },
    ],
  },
];

function getDomain(id) {
  return DOMAINS.find((d) => d.id === id) || DOMAINS[DOMAINS.length - 1];
}

/** أي مؤشرات المجال مدعومة فعلًا بالأعمدة المتاحة، وأيها ناقص ولماذا */
function domainKpiStatus(domainId, mapping) {
  const domain = getDomain(domainId);
  const has = {
    date: !!mapping.date || mapping.date === 0,
    quantity: mapping.quantity !== null && mapping.quantity !== undefined,
    price: mapping.price !== null && mapping.price !== undefined,
    value: mapping.value !== null && mapping.value !== undefined,
    product: mapping.product !== null && mapping.product !== undefined,
    category: mapping.category !== null && mapping.category !== undefined,
    order: mapping.order !== null && mapping.order !== undefined,
    expense: mapping.expense !== null && mapping.expense !== undefined,
  };
  const revenueOk = has.value || (has.quantity && has.price);
  const check = (need) => {
    if (need === 'value|qty+price') return revenueOk;
    if (need === 'quantity') return has.quantity;
    return !!has[need];
  };
  const NEED_LABEL = {
    date: 'عمود تاريخ صالح',
    quantity: 'عمود كمية',
    price: 'عمود سعر وحدة',
    value: 'عمود قيمة بيع أو إجمالي',
    product: 'عمود منتج أو صنف',
    category: 'عمود فئة',
    order: 'عمود رقم طلب',
    expense: 'عمود مصروف أو تكلفة',
    'value|qty+price': 'عمود قيمة، أو كمية + سعر وحدة',
  };
  return domain.kpis.map((k) => {
    const missing = k.needs.filter((n) => !check(n)).map((n) => NEED_LABEL[n] || n);
    return { ...k, available: missing.length === 0, missing };
  });
}

module.exports = { DOMAINS, getDomain, domainKpiStatus };
