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

  // تبويبات الدخول
  document.querySelectorAll('[data-auth-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var which = btn.getAttribute('data-auth-tab');
      document.querySelectorAll('[data-auth-tab]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      var lf = document.getElementById('loginForm');
      var sf = document.getElementById('signupForm');
      if (lf) lf.classList.toggle('hidden', which !== 'login');
      if (sf) sf.classList.toggle('hidden', which !== 'signup');
    });
  });
})();
