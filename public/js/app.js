/* بياناتك — سلوك الواجهة العام */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // قائمة الموبايل
  var toggle = document.querySelector('[data-nav-toggle]');
  var links = document.getElementById('navLinks');
  if (toggle && links) {
    toggle.addEventListener('click', function () {
      var open = links.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // ظهور تدريجي عند التمرير
  var items = document.querySelectorAll('.reveal');
  if (!items.length) return;
  if (reduce || !('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('is-in'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  items.forEach(function (el) { io.observe(el); });

  // طباعة التقرير
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-print]');
    if (t) { e.preventDefault(); window.print(); }
  });

  // إظهار/إخفاء كلمة المرور
  document.querySelectorAll('[data-reveal]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var input = document.getElementById(btn.getAttribute('data-reveal'));
      if (!input) return;
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.classList.toggle('is-on', show);
      btn.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
    });
  });

  // قواعد كلمة المرور
  var pwSource = document.querySelector('[data-pw-source]');
  var rulesBox = document.querySelector('[data-pw-rules]');
  if (pwSource && rulesBox) {
    var syncRules = function () {
      var v = pwSource.value || '';
      var len = rulesBox.querySelector('[data-rule="len"]');
      var num = rulesBox.querySelector('[data-rule="num"]');
      if (len) len.classList.toggle('is-ok', v.length >= 8);
      if (num) num.classList.toggle('is-ok', /[0-9]/.test(v));
    };
    pwSource.addEventListener('input', syncRules);
    syncRules();
  }

  // حالة التحميل على أزرار الدخول/التسجيل
  document.querySelectorAll('[data-auth-form]').forEach(function (form) {
    form.addEventListener('submit', function () {
      if (!form.checkValidity()) return;
      form.classList.add('is-loading');
      var btn = form.querySelector('button[type="submit"]');
      if (btn) {
        var label = btn.getAttribute('data-submit-label') || btn.textContent;
        btn.textContent = 'لحظة…';
        setTimeout(function () { btn.textContent = label; }, 6000);
      }
    });
  });
})();
