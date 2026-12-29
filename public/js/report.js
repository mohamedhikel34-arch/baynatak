/* بياناتك — رسوم وفلاتر لوحة التقرير (SVG بدون مكتبات) */
(function () {
  'use strict';
  var node = document.getElementById('reportData');
  if (!node) return;
  var DATA = JSON.parse(node.textContent);
  var S = DATA.summary;
  var nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  var short = function (n) {
    if (n === null || n === undefined) return '—';
    var a = Math.abs(n);
    if (a >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (a >= 1000) return (n / 1000).toFixed(a >= 10000 ? 0 : 1) + 'K';
    return nf.format(n);
  };
  var COLORS = ['#0C6B5D', '#14917E', '#5FB3A4', '#0E4257', '#7FA9BC', '#B7D6CE'];

  function svgEl(tag, attrs) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (var k in attrs) if (attrs[k] !== undefined) e.setAttribute(k, attrs[k]);
    return e;
  }
  function emptyBox(host, text) {
    host.innerHTML = '<div class="chart-empty">' + text + '</div>';
  }

  /* ---------- رسم خطي بمساحة ---------- */
  function lineChart(host, points, opts) {
    opts = opts || {};
    if (!points || points.length < 2) return emptyBox(host, opts.emptyText || 'مفيش بيانات كافية لرسم الاتجاه.');
    var W = 620, H = 240, padR = 14, padL = 52, padT = 16, padB = 34;
    var vals = points.map(function (p) { return p.v; });
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals, 0);
    var span = max - min || 1;
    var innerW = W - padL - padR, innerH = H - padT - padB;
    var step = points.length > 1 ? innerW / (points.length - 1) : 0;
    var pts = points.map(function (p, i) {
      // RTL: أول نقطة على اليمين
      var x = W - padR - i * step;
      var y = padT + innerH - ((p.v - min) / span) * innerH;
      return { x: x, y: y, p: p };
    });
    var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart-svg', role: 'img' });
    var g = svgEl('g', { class: 'chart-grid' });
    for (var i = 0; i <= 4; i++) {
      var y = padT + (innerH / 4) * i;
      g.appendChild(svgEl('line', { x1: padL, y1: y, x2: W - padR, y2: y }));
      var t = svgEl('text', { x: padL - 8, y: y + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#7C8F9B' });
      t.textContent = short(max - (span / 4) * i);
      svg.appendChild(t);
    }
    svg.appendChild(g);
    var d = 'M ' + pts[0].x + ' ' + pts[0].y;
    for (var j = 1; j < pts.length; j++) d += ' L ' + pts[j].x + ' ' + pts[j].y;
    var area = d + ' L ' + pts[pts.length - 1].x + ' ' + (padT + innerH) + ' L ' + pts[0].x + ' ' + (padT + innerH) + ' Z';
    var gradId = 'g' + Math.random().toString(36).slice(2, 8);
    var defs = svgEl('defs', {});
    var lg = svgEl('linearGradient', { id: gradId, x1: 0, y1: 0, x2: 0, y2: 1 });
    lg.appendChild(svgEl('stop', { offset: 0, 'stop-color': '#14917E', 'stop-opacity': .26 }));
    lg.appendChild(svgEl('stop', { offset: 1, 'stop-color': '#14917E', 'stop-opacity': 0 }));
    defs.appendChild(lg); svg.appendChild(defs);
    svg.appendChild(svgEl('path', { d: area, fill: 'url(#' + gradId + ')' }));
    svg.appendChild(svgEl('path', { d: d, fill: 'none', stroke: '#0C6B5D', 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    pts.forEach(function (pt, idx) {
      if (pts.length > 14 && idx % Math.ceil(pts.length / 10) !== 0) return;
      var c = svgEl('circle', { cx: pt.x, cy: pt.y, r: 3, fill: '#fff', stroke: '#0C6B5D', 'stroke-width': 2 });
      c.appendChild(svgEl('title', {})).textContent = pt.p.label + ': ' + nf.format(pt.p.v);
      svg.appendChild(c);
    });
    // محور الوقت
    var labelEvery = Math.max(1, Math.ceil(points.length / 6));
    pts.forEach(function (pt, idx) {
      if (idx % labelEvery !== 0 && idx !== pts.length - 1) return;
      var t = svgEl('text', { x: pt.x, y: H - 10, 'text-anchor': 'middle', 'font-size': 11, fill: '#7C8F9B' });
      t.textContent = pt.p.label;
      svg.appendChild(t);
    });
    host.innerHTML = '';
    host.appendChild(svg);
  }

  /* ---------- أعمدة أفقية ---------- */
  function barChart(host, items, opts) {
    opts = opts || {};
    if (!items || !items.length) return emptyBox(host, opts.emptyText || 'مفيش بيانات.');
    var max = Math.max.apply(null, items.map(function (i) { return i.v; })) || 1;
    var html = '<div class="stack" style="gap:.6rem">';
    items.forEach(function (it, i) {
      var w = Math.max(3, Math.round((it.v / max) * 100));
      html += '<div><div class="row" style="justify-content:space-between;font-size:.86rem;margin-bottom:.2rem">' +
        '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:62%">' + esc(it.label) + '</span>' +
        '<b class="num" style="font-weight:600">' + (opts.money ? nf.format(it.v) : nf.format(it.v)) + (opts.unit ? ' ' + opts.unit : '') + '</b></div>' +
        '<div style="height:9px;background:#F1F5F7;border-radius:99px;overflow:hidden"><i style="display:block;height:100%;width:' + w + '%;background:' + COLORS[i % COLORS.length] + ';border-radius:99px;transition:width .5s ease"></i></div></div>';
    });
    html += '</div>';
    host.innerHTML = html;
  }

  /* ---------- دونات ---------- */
  function donut(host, items, opts) {
    if (!items || !items.length) return emptyBox(host, 'مفيش عمود فئة في الملف، فمفيش توزيع فئات.');
    var total = items.reduce(function (s, i) { return s + i.v; }, 0) || 1;
    var R = 70, r = 44, cx = 90, cy = 90, start = -Math.PI / 2;
    var svg = svgEl('svg', { viewBox: '0 0 180 180', class: 'chart-svg', style: 'max-width:190px;margin-inline:auto' });
    items.forEach(function (it, i) {
      var ang = (it.v / total) * Math.PI * 2;
      var end = start + ang;
      var large = ang > Math.PI ? 1 : 0;
      var x1 = cx + R * Math.cos(start), y1 = cy + R * Math.sin(start);
      var x2 = cx + R * Math.cos(end), y2 = cy + R * Math.sin(end);
      var x3 = cx + r * Math.cos(end), y3 = cy + r * Math.sin(end);
      var x4 = cx + r * Math.cos(start), y4 = cy + r * Math.sin(start);
      var d = 'M ' + x1 + ' ' + y1 + ' A ' + R + ' ' + R + ' 0 ' + large + ' 1 ' + x2 + ' ' + y2 +
        ' L ' + x3 + ' ' + y3 + ' A ' + r + ' ' + r + ' 0 ' + large + ' 0 ' + x4 + ' ' + y4 + ' Z';
      var p = svgEl('path', { d: d, fill: COLORS[i % COLORS.length], opacity: .92 });
      p.appendChild(svgEl('title', {})).textContent = it.label + ': ' + nf.format(it.v) + ' (' + Math.round((it.v / total) * 1000) / 10 + '%)';
      svg.appendChild(p);
      start = end;
    });
    var t = svgEl('text', { x: cx, y: cy - 2, 'text-anchor': 'middle', 'font-size': 13, fill: '#26414F' });
    t.textContent = 'الإجمالي';
    svg.appendChild(t);
    var t2 = svgEl('text', { x: cx, y: cy + 16, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: '#082A3B' });
    t2.textContent = short(total);
    svg.appendChild(t2);
    var legend = '<div class="stack" style="gap:.3rem;margin-top:.5rem;font-size:.84rem">' + items.map(function (it, i) {
      return '<div class="row" style="gap:.4rem"><span style="width:9px;height:9px;border-radius:3px;background:' + COLORS[i % COLORS.length] + '"></span>' +
        '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(it.label) + '</span>' +
        '<b class="num">' + Math.round((it.v / total) * 1000) / 10 + '%</b></div>';
    }).join('') + '</div>';
    host.innerHTML = '';
    host.appendChild(svg);
    host.insertAdjacentHTML('beforeend', legend);
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  /* ---------- الفلاتر ---------- */
  var daily = S.series.daily || [];
  var cube = S.cube || { categories: [], dates: [], cells: {} };
  var fFrom = document.getElementById('fFrom');
  var fTo = document.getElementById('fTo');
  var fCat = document.getElementById('fCat');
  var hint = document.getElementById('filterHint');

  if (daily.length && fFrom && fTo) {
    fFrom.value = daily[0].d;
    fTo.value = daily[daily.length - 1].d;
    fFrom.min = daily[0].d; fFrom.max = daily[daily.length - 1].d;
    fTo.min = daily[0].d; fTo.max = daily[daily.length - 1].d;
  }
  if (fCat) {
    fCat.innerHTML = '<option value="">كل الفئات</option>' + (cube.categories || []).map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
  }

  function filteredSeries() {
    var from = fFrom && fFrom.value ? fFrom.value : null;
    var to = fTo && fTo.value ? fTo.value : null;
    var cat = fCat && fCat.value ? fCat.value : null;
    if (cat && cube.cells && cube.cells[cat]) {
      return Object.keys(cube.cells[cat]).sort().filter(function (d) {
        return (!from || d >= from) && (!to || d <= to);
      }).map(function (d) {
        var b = cube.cells[cat][d];
        return { d: d, rev: b.rev, qty: b.qty, ops: b.ops };
      });
    }
    return daily.filter(function (x) { return (!from || x.d >= from) && (!to || x.d <= to); });
  }

  function sum(rows, key) {
    var any = false, total = 0;
    rows.forEach(function (r) { if (r[key] !== null && r[key] !== undefined) { any = true; total += r[key]; } });
    return any ? total : null;
  }

  function render() {
    var rows = filteredSeries();
    var rev = sum(rows, 'rev');
    var qty = sum(rows, 'qty');
    var ops = rows.reduce(function (s, r) { return s + (r.ops || 0); }, 0);
    var firstDate = daily.length ? daily[0].d : null;
    var lastDate = daily.length ? daily[daily.length - 1].d : null;
    var fromVal = fFrom && fFrom.value ? fFrom.value : null;
    var toVal = fTo && fTo.value ? fTo.value : null;
    var isFiltered = !!cat || (!!fromVal && fromVal !== firstDate) || (!!toVal && toVal !== lastDate);
    var kpiRow = document.getElementById('kpiRow');
    if (kpiRow) {
      var cards = kpiRow.children;
      if (cards[0]) {
        cards[0].querySelector('.kpi-value').innerHTML = (rev === null ? 'غير متاح' : nf.format(rev) + ' <small>ج.م</small>');
      }
      if (cards[2]) cards[2].querySelector('.kpi-value').textContent = qty === null ? 'غير متاح' : nf.format(qty);
      // عدد الطلبات ومتوسطه من الخادم: الفلترة مش بتعيد حساب أرقام طلبات مختلفة
      if (cards[1]) {
        var foot = cards[1].querySelector('.kpi-foot');
        if (foot) foot.textContent = (S.opsBasis === 'order' ? 'أرقام طلبات مختلفة' : 'صفوف مستخدمة') + (isFiltered ? ' · لكامل الفترة' : '');
      }
    }

    var monthly = S.series.monthly || [];
    var trendHost = document.getElementById('trendChart');
    if (monthly.length >= 2) {
      lineChart(trendHost, monthly.map(function (m) { return { label: m.m, v: m.rev !== null ? m.rev : m.qty }; }));
    } else {
      lineChart(trendHost, rows.map(function (r) { return { label: r.d.slice(5), v: r.rev !== null ? r.rev : r.qty }; }),
        { emptyText: 'مفيش عمود تاريخ صالح، فمفيش اتجاه زمني.' });
    }

    var catItems = (S.byCategory || []).slice(0, 6).map(function (c) { return { label: c.name, v: c.rev !== null ? c.rev : c.qty }; }).filter(function (c) { return c.v > 0; });
    donut(document.getElementById('catChart'), catItems);

    var cat = fCat && fCat.value ? fCat.value : null;
    var prods = (S.byProduct || []).filter(function (p) { return !cat || p.category === cat; }).slice(0, 6);
    barChart(document.getElementById('prodChart'), prods.map(function (p) { return { label: p.name, v: p.rev !== null ? p.rev : 0 }; }), { money: true });
    var qtyProds = prods.filter(function (p) { return p.qty !== null; }).sort(function (a, b) { return b.qty - a.qty; });
    barChart(document.getElementById('qtyChart'), qtyProds.map(function (p) { return { label: p.name, v: p.qty }; }), { emptyText: 'مفيش عمود كمية.' });

    if (hint) {
      var parts = [];
      if (cat) parts.push('الفئة: ' + cat);
      if (rows.length && rows.length !== daily.length) parts.push(rows.length + ' يوم من ' + daily.length);
      hint.textContent = parts.length ? parts.join(' · ') + ' — الأرقام محسوبة من نفس بيانات الملف.' : 'الفلاتر بتحسب المؤشرات من نفس بيانات الملف، مش أرقام جديدة.';
    }
  }

  ['fFrom', 'fTo', 'fCat'].forEach(function (id) {
    var e = document.getElementById(id);
    if (e) e.addEventListener('change', render);
  });
  var reset = document.getElementById('fReset');
  if (reset) reset.addEventListener('click', function () {
    if (daily.length && fFrom && fTo) { fFrom.value = daily[0].d; fTo.value = daily[daily.length - 1].d; }
    if (fCat) fCat.value = '';
    render();
  });

  render();
})();
