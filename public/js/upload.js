/* بياناتك — رفع الملف ومراجعته وبدء الدفع */
(function () {
  'use strict';

  var TYPE_LABELS = [
    ['date', 'تاريخ'],
    ['product', 'منتج / صنف'],
    ['quantity', 'كمية'],
    ['price', 'سعر وحدة'],
    ['salesValue', 'قيمة بيع / إجمالي'],
    ['category', 'فئة'],
    ['expense', 'مصروف / تكلفة'],
    ['orderId', 'رقم طلب / فاتورة'],
    ['text', 'نص عادي'],
    ['other', 'غير ذلك (لا يُستخدم)']
  ];
  var ROLE_ORDER = ['orderId', 'date', 'salesValue', 'quantity', 'price', 'product', 'category', 'expense'];
  var ROLE_KEY = { orderId: 'order', date: 'date', salesValue: 'value', quantity: 'quantity', price: 'price', product: 'product', category: 'category', expense: 'expense' };

  var state = { domain: '', domainLabel: '', file: null, fileId: null, inspection: null, types: {}, excludeDuplicates: false, busy: false };

  var el = {
    grid: document.getElementById('typeGrid'),
    search: document.getElementById('typeSearch'),
    customField: document.getElementById('customTypeField'),
    custom: document.getElementById('customType'),
    domainValue: document.getElementById('domainValue'),
    domainHint: document.getElementById('domainHint'),
    dropzone: document.getElementById('dropzone'),
    fileInput: document.getElementById('fileInput'),
    fileSlot: document.getElementById('fileSlot'),
    progress: document.getElementById('progressBox'),
    error: document.getElementById('uploadError'),
    review: document.getElementById('reviewCard'),
    reviewBody: document.getElementById('reviewBody'),
    reviewSummary: document.getElementById('reviewSummary'),
    sDomain: document.querySelector('#summaryDomain b'),
    sFile: document.querySelector('#summaryFile b'),
    sRows: document.querySelector('#summaryRows b'),
    plan: document.getElementById('planSelect'),
    total: document.getElementById('summaryTotal'),
    checkout: document.getElementById('checkoutBtn'),
    note: document.getElementById('checkoutNote')
  };

  function fmtSize(b) {
    if (b < 1024) return b + ' بايت';
    if (b < 1048576) return (b / 1024).toFixed(1) + ' كيلوبايت';
    return (b / 1048576).toFixed(1) + ' ميجابايت';
  }
  function nf(n) { return new Intl.NumberFormat('en-US').format(n); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  /* ---------- مجال النشاط ---------- */
  function selectType(btn) {
    el.grid.querySelectorAll('.type-option').forEach(function (b) { b.classList.toggle('is-selected', b === btn); b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
    state.domain = btn.getAttribute('data-type');
    state.domainLabel = btn.textContent.trim();
    el.domainValue.value = state.domain;
    var custom = btn.getAttribute('data-custom') === '1';
    el.customField.classList.toggle('hidden', !custom);
    if (custom && el.custom.value.trim()) state.domainLabel = el.custom.value.trim();
    el.domainHint.textContent = 'المجال المختار: ' + state.domainLabel + (custom ? ' (اكتب اسم المجال)' : '');
    if (el.sDomain) el.sDomain.textContent = state.domainLabel;
    if (state.file && !state.fileId) startInspect();
  }
  if (el.grid) {
    el.grid.addEventListener('click', function (e) {
      var btn = e.target.closest('.type-option');
      if (btn) selectType(btn);
    });
    el.search.addEventListener('input', function () {
      var q = el.search.value.trim();
      el.grid.querySelectorAll('.type-option').forEach(function (b) {
        b.style.display = !q || b.textContent.indexOf(q) >= 0 ? '' : 'none';
      });
    });
    el.custom.addEventListener('input', function () {
      if (state.domain === 'other') {
        state.domainLabel = el.custom.value.trim() || 'نشاط آخر';
        el.domainHint.textContent = 'المجال المختار: ' + state.domainLabel;
        if (el.sDomain) el.sDomain.textContent = state.domainLabel;
      }
    });
  }

  /* ---------- اختيار الملف ---------- */
  function pickFile(file) {
    if (!file) return;
    var okExt = /\.(xlsx|xls|csv)$/i.test(file.name);
    if (!okExt) return showError('نوع الملف غير مدعوم. المسموح: XLSX أو XLS أو CSV.');
    var meta = document.querySelector('meta[name="bn-max-file-mb"]');
    var maxMb = Number((meta && meta.content) || 20);
    if (file.size > maxMb * 1024 * 1024) return showError('حجم الملف أكبر من الحد المسموح (' + maxMb + ' ميجابايت).');
    hideError();
    state.file = file;
    state.fileId = null;
    state.inspection = null;
    el.review.classList.add('hidden');
    renderFilePill();
    if (el.sFile) el.sFile.textContent = file.name;
    if (el.sRows) el.sRows.textContent = '—';
    if (!state.domain) {
      el.progress.classList.add('hidden');
      el.domainHint.textContent = 'اختر مجال النشاط الأول، وبعدها هيبدأ فحص الملف.';
      return;
    }
    startInspect();
  }

  function renderFilePill() {
    if (!state.file) { el.fileSlot.classList.add('hidden'); el.fileSlot.innerHTML = ''; return; }
    el.fileSlot.classList.remove('hidden');
    el.fileSlot.innerHTML = '<div class="file-pill"><span class="feature-ico" style="width:38px;height:38px;border-radius:10px">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg></span>' +
      '<div class="meta"><b>' + esc(state.file.name) + '</b><span>' + fmtSize(state.file.size) + ' · ' + esc((state.file.name.split('.').pop() || '').toUpperCase()) + '</span></div>' +
      '<span class="spacer"></span><button type="button" class="btn btn--sm btn--quiet" id="removeFile">استبدال / حذف</button></div>';
    var rm = document.getElementById('removeFile');
    if (rm) rm.addEventListener('click', function () {
      state.file = null; state.fileId = null; state.inspection = null;
      el.fileInput.value = '';
      el.review.classList.add('hidden');
      el.progress.classList.add('hidden');
      renderFilePill();
      updateCheckout();
      if (el.sFile) el.sFile.textContent = '—';
      if (el.sRows) el.sRows.textContent = '—';
    });
  }

  function showError(msg) { el.error.textContent = msg; el.error.classList.remove('hidden'); }
  function hideError() { el.error.classList.add('hidden'); }

  function steps(activeIdx) {
    var labels = ['فحص نوع الملف وحجمه', 'قراءة الأوراق والأعمدة', 'فحص جودة البيانات'];
    return '<div class="progress-bar" style="margin-bottom:.75rem"><i style="width:' + Math.round(((activeIdx + 1) / labels.length) * 100) + '%"></i></div>' +
      labels.map(function (l, i) {
        var cls = i < activeIdx ? 'is-done' : i === activeIdx ? 'is-active' : '';
        return '<div class="progress-step ' + cls + '"><span class="bullet">' + (i < activeIdx ? '✓' : '•') + '</span> ' + l + '</div>';
      }).join('');
  }

  function startInspect() {
    if (!state.file || state.busy) return;
    state.busy = true;
    hideError();
    el.progress.classList.remove('hidden');
    el.progress.innerHTML = steps(0);
    setTimeout(function () { if (state.busy) el.progress.innerHTML = steps(1); }, 350);

    fetch('/api/inspect', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': state.file.type || 'application/octet-stream',
        'X-Filename': encodeURIComponent(state.file.name),
        'X-Domain': state.domain
      },
      body: state.file
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; });
    }).then(function (res) {
      state.busy = false;
      if (!res.ok) {
        el.progress.classList.add('hidden');
        return showError(res.body.error || 'تعذّر فحص الملف.');
      }
      el.progress.innerHTML = steps(2);
      setTimeout(function () { el.progress.classList.add('hidden'); }, 400);
      if (!res.body || !res.body.inspection) {
        el.progress.classList.add('hidden');
        return showError('تعذّر فحص الملف. جرّب ترفعه تاني، ولو المشكلة كملت حوّله لـCSV.');
      }
      state.fileId = res.body.fileId;
      state.inspection = res.body.inspection;
      state.types = {};
      (state.inspection.columns || []).forEach(function (c) { state.types[c.index] = c.type; });
      renderReview(res.body);
      updateCheckout();
    }).catch(function () {
      state.busy = false;
      el.progress.classList.add('hidden');
      showError('حصل خطأ في الاتصال. جرّب تاني.');
    });
  }

  if (el.dropzone) {
    el.dropzone.addEventListener('click', function () { el.fileInput.click(); });
    el.dropzone.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.fileInput.click(); } });
    ['dragenter', 'dragover'].forEach(function (ev) {
      el.dropzone.addEventListener(ev, function (e) { e.preventDefault(); el.dropzone.classList.add('is-drag'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      el.dropzone.addEventListener(ev, function (e) { e.preventDefault(); el.dropzone.classList.remove('is-drag'); });
    });
    el.dropzone.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      pickFile(f);
    });
    el.fileInput.addEventListener('change', function () { pickFile(el.fileInput.files[0]); });
  }

  /* ---------- المراجعة ---------- */
  function renderReview(payload) {
    var insp = payload && payload.inspection;
    if (!insp) {
      // رد غير متوقع: منع أي TypeError خام واعرض رسالة عربية
      showError('تعذّر فحص الملف. جرّب ترفعه تاني، ولو المشكلة كملت حوّله لـCSV.');
      return;
    }
    var cols = insp.columns || [];
    el.review.classList.remove('hidden');
    el.reviewSummary.textContent = nf(insp.rowCount) + ' صف · ' + cols.length + ' عمود · ' + insp.sheets.length + ' ورقة';
    if (el.sRows) el.sRows.textContent = nf(insp.rowCount);
    if (el.sDomain && state.domainLabel) el.sDomain.textContent = state.domainLabel;

    var colRows = cols.map(function (c) {
      var opts = TYPE_LABELS.map(function (t) {
        return '<option value="' + t[0] + '"' + (state.types[c.index] === t[0] ? ' selected' : '') + '>' + t[1] + '</option>';
      }).join('');
      var sample = (c.samples || []).slice(0, 3).join(' · ');
      return '<tr><td><b>' + esc(c.name) + '</b><div class="hint">' + esc(sample || '—') + '</div></td>' +
        '<td><select class="select col-type" data-index="' + c.index + '" style="min-height:38px;padding:.35rem .5rem;font-size:.86rem">' + opts + '</select>' +
        (c.notes && c.notes.length ? '<div class="hint" style="color:var(--warn)">' + esc(c.notes[0]) + '</div>' : '') + '</td>' +
        '<td class="num">' + (c.empty ? nf(c.empty) : '0') + '</td>' +
        '<td class="num">' + nf(c.distinct) + '</td></tr>';
    }).join('');

    var prevHead = insp.headers.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('');
    var prevRows = (insp.preview || []).map(function (r) {
      return '<tr>' + r.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>';
    }).join('');

    var warnHtml = (insp.warnings || []).length
      ? '<div class="notice notice--warn" style="margin-bottom:1rem"><b>ملاحظات قبل التحليل:</b><ul style="margin:.5rem 0 0;padding-inline-start:1.1rem">' +
        insp.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>'
      : '<div class="notice notice--ok" style="margin-bottom:1rem">مفيش مشاكل هيكلية واضحة في الملف.</div>';

    var kpiHtml = (insp.kpiStatus || []).map(function (k) {
      return k.available
        ? '<span class="badge badge--ok">' + esc(k.label) + '</span>'
        : '<span class="badge badge--muted" title="محتاج: ' + esc(k.missing.join('، ')) + '">' + esc(k.label) + ' — ناقص</span>';
    }).join(' ');

    var dupHtml = insp.quality && insp.quality.duplicates
      ? '<label class="row" style="gap:.5rem;margin:.75rem 0;font-size:.9rem"><input type="checkbox" id="dupCheck" ' + (state.excludeDuplicates ? 'checked' : '') + '> <span>استبعاد ' + nf(insp.quality.duplicates) + ' صف مكرر تمامًا من الحساب (افتراضيًا بتتحسب وتتعلّم فقط)</span></label>'
      : '';

    el.reviewBody.innerHTML =
      warnHtml +
      '<h4 style="margin:.25rem 0 .5rem;font-size:.95rem">نوع كل عمود — عدّله لو غلط</h4>' +
      '<div class="table-wrap" style="margin-bottom:1rem"><table class="data"><thead><tr><th>العمود</th><th>النوع المستخدم</th><th>قيم فارغة</th><th>قيم مختلفة</th></tr></thead><tbody>' + colRows + '</tbody></table></div>' +
      dupHtml +
      '<h4 style="margin:.5rem 0 .5rem;font-size:.95rem">معاينة أول صفوف</h4>' +
      '<div class="table-wrap" style="margin-bottom:1rem"><table class="data"><thead><tr>' + prevHead + '</tr></thead><tbody>' + prevRows + '</tbody></table></div>' +
      '<h4 style="margin:.5rem 0 .5rem;font-size:.95rem">مؤشرات مقترحة لمجال «' + esc(state.domainLabel || '—') + '»</h4>' +
      '<div class="row" style="gap:.4rem">' + kpiHtml + '</div>' +
      (insp.sheets.length > 1 ? '<p class="hint" style="margin-top:.75rem">الملف فيه ' + insp.sheets.length + ' أوراق. التحليل بيستخدم الورقة الأولى: <b>' + esc(insp.activeSheet) + '</b>.</p>' : '');

    el.reviewBody.querySelectorAll('.col-type').forEach(function (sel) {
      sel.addEventListener('change', function () {
        state.types[Number(sel.getAttribute('data-index'))] = sel.value;
      });
    });
    var dup = document.getElementById('dupCheck');
    if (dup) dup.addEventListener('change', function () { state.excludeDuplicates = dup.checked; });
  }

  function buildMapping() {
    var mapping = {};
    ROLE_ORDER.forEach(function (t) {
      var found = null;
      Object.keys(state.types).forEach(function (idx) {
        if (found === null && state.types[idx] === t) found = Number(idx);
      });
      mapping[ROLE_KEY[t]] = found;
    });
    return mapping;
  }

  function updateCheckout() {
    var ready = !!(state.fileId && state.inspection && state.inspection.enoughToAnalyze);
    el.checkout.disabled = !ready;
    if (!state.fileId) el.note.textContent = 'ارفع ملفًا الأول. مش هيتخصم أي تحليل لو التحليل فشل بسبب خطأ في النظام.';
    else if (!state.inspection.enoughToAnalyze) el.note.textContent = 'الملف مش كافي للتحليل: مفيش أعمدة رقمية أو تاريخ. مش هيتخصم أي مبلغ.';
    else el.note.textContent = 'هيتم إنشاء طلب، وبعد تأكيد الدفع يبدأ التحليل. الملف الأصلي بيتحذف بعد 30 يومًا أو فور طلبك.';
    updateTotal();
  }

  function updateTotal() {
    var opt = el.plan.options[el.plan.selectedIndex];
    var m = opt.textContent.match(/([\d,]+)\s*ج\.م/);
    if (m) el.total.textContent = m[1] + ' ج.م';
  }

  if (el.plan) el.plan.addEventListener('change', updateTotal);

  if (el.checkout) {
    el.checkout.addEventListener('click', function () {
      if (el.checkout.disabled) return;
      el.checkout.disabled = true;
      el.checkout.innerHTML = '<span class="spinner"></span> جاري إنشاء الطلب…';
      fetch('/api/checkout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: state.fileId,
          domain: state.domain,
          domainLabel: state.domainLabel,
          mapping: buildMapping(),
          excludeDuplicates: state.excludeDuplicates,
          plan: el.plan.value
        })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j }; }); })
        .then(function (res) {
          if (!res.ok) {
            el.checkout.disabled = false;
            el.checkout.textContent = 'المتابعة للدفع';
            return showError(res.body.error || 'تعذّر إنشاء الطلب.');
          }
          window.location.href = res.body.redirect;
        })
        .catch(function () {
          el.checkout.disabled = false;
          el.checkout.textContent = 'المتابعة للدفع';
          showError('حصل خطأ في الاتصال. جرّب تاني.');
        });
    });
  }

  updateCheckout();
})();
