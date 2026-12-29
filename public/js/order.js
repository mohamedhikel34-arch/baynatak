/* متابعة حالة التحليل والتحديث التلقائي */
(function () {
  'use strict';
  var box = document.querySelector('[data-order]');
  if (!box) return;
  var id = box.getAttribute('data-order');
  var state = document.getElementById('orderState');
  var tries = 0;
  function render(o) {
    if (!state) return;
    var paid = ['paid', 'analyzing', 'completed'].includes(o.status);
    var done = o.status === 'completed';
    state.innerHTML = '<div class="progress-steps">' +
      '<div class="progress-step ' + (paid ? 'is-done' : 'is-active') + '"><span class="bullet">' + (paid ? '✓' : '•') + '</span> الدفع مؤكد</div>' +
      '<div class="progress-step ' + (done ? 'is-done' : o.status === 'analyzing' ? 'is-active' : '') + '"><span class="bullet">' + (done ? '✓' : '•') + '</span> جاري فحص الملف وتحليله</div>' +
      '<div class="progress-step ' + (done ? 'is-done' : '') + '"><span class="bullet">' + (done ? '✓' : '•') + '</span> التقرير جاهز</div>' +
      '</div>';
    if (done && o.reportId) {
      var a = document.createElement('a');
      a.className = 'btn btn--primary';
      a.href = '/report/' + o.reportId;
      a.textContent = 'افتح التقرير';
      state.appendChild(a);
      clearInterval(timer);
    }
  }
  function tick() {
    tries++;
    fetch('/api/orders/' + encodeURIComponent(id), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (o) {
        if (!o || o.error) return;
        render(o);
        if (o.status === 'completed' || o.status === 'failed') { clearInterval(timer); if (o.status === 'failed') location.reload(); }
      })
      .catch(function () {});
    if (tries > 150) clearInterval(timer);
  }
  var timer = setInterval(tick, 1500);
  tick();
})();
