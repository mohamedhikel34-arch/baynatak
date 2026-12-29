'use strict';
/**
 * أداة تحقق بصري: تشغيل Chrome بدون واجهة عبر CDP، وتصوير كل صفحة على 1440 و390.
 * التشغيل: node dev/shoot.js
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const OUT = path.join(__dirname, '..', 'screenshots');
const ROOT = path.join(__dirname, '..');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173';
const PORT = 9333;
const FIXTURE = path.join(ROOT, 'tests', 'fixtures', '01-sales-clean.xlsx');

fs.mkdirSync(OUT, { recursive: true });

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message + ' ' + JSON.stringify(msg.error.data || '')));
        else resolve(msg.result);
      } else if (msg.method && this.handlers.has(msg.method)) {
        this.handlers.get(msg.method).forEach((h) => h(msg.params, msg.sessionId));
      }
    });
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    this.ws.send(JSON.stringify(payload));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('timeout ' + method)); }
      }, 45000);
    });
  }
}

async function main() {
  const profile = '/tmp/chrome-shoot-' + Date.now();
  const chrome = spawn('/usr/bin/google-chrome', [
    '--headless=new', '--remote-debugging-port=' + PORT, '--no-sandbox', '--disable-gpu',
    '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
    '--disable-lcd-text', '--font-render-hinting=none',
    'about:blank',
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 40; i++) {
    try { version = await getJson(`http://127.0.0.1:${PORT}/json/version`); break; } catch (_e) { await sleep(250); }
  }
  if (!version) throw new Error('Chrome لم يبدأ');

  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const cdp = new CDP(ws);

  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = sessionId;
  await cdp.send('Page.enable', {}, S);
  await cdp.send('Runtime.enable', {}, S);
  await cdp.send('DOM.enable', {}, S);

  const errors = [];
  cdp.on('Runtime.exceptionThrown', (p) => { errors.push('JS: ' + (p.exceptionDetails && p.exceptionDetails.text)); });
  cdp.on('Log.entryAdded', (p) => { if (p.entry && p.entry.level === 'error') errors.push('LOG: ' + p.entry.text); });

  async function evalJs(expression, awaitPromise = true) {
    const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true }, S);
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    return r.result && r.result.value;
  }

  async function setViewport(width, height) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 600,
      screenWidth: width, screenHeight: height,
    }, S);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: width < 600 }, S);
  }

  async function navigate(url, waitMs = 700) {
    await cdp.send('Page.navigate', { url: BASE + url }, S);
    await sleep(waitMs);
    await evalJs('document.fonts && document.fonts.ready ? document.fonts.ready.then(()=>true) : true');
    await evalJs(`(function(){
      document.querySelectorAll('.reveal').forEach(function(el){ el.classList.add('is-in'); });
      var s = document.createElement('style');
      s.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}.reveal{opacity:1!important;transform:none!important}';
      document.head.appendChild(s);
      return true;
    })()`);
    await sleep(250);
  }

  async function shot(name, opts = {}) {
    const metrics = await cdp.send('Page.getLayoutMetrics', {}, S);
    const cs = metrics.cssContentSize || metrics.contentSize;
    const width = Math.ceil(cs.width);
    const maxH = opts.maxHeight || 14000;
    const height = Math.min(Math.ceil(cs.height), maxH);
    const res = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg', quality: 84, captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height, scale: 1 },
    }, S);
    const file = path.join(OUT, name + '.jpg');
    fs.writeFileSync(file, Buffer.from(res.data, 'base64'));
    const kb = Math.round(fs.statSync(file).size / 1024);
    console.log(`  ${name}.jpg  ${width}x${height}  ${kb}KB`);
    return { file, width, height, kb };
  }

  async function clickSel(selector) {
    const ok = await evalJs(`(function(){var el=document.querySelector(${JSON.stringify(selector)}); if(!el) return false; el.click(); return true;})()`);
    if (!ok) throw new Error('لم أجد العنصر: ' + selector);
    await sleep(400);
  }

  async function waitFor(expr, timeout = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await evalJs(`(function(){ try { return !!(${expr}); } catch(e){ return false; } })()`)) return true;
      await sleep(200);
    }
    throw new Error('انتظار فشل: ' + expr);
  }

  async function setFile(selector, filePath) {
    const doc = await cdp.send('DOM.getDocument', { depth: -1 }, S);
    const q = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector }, S);
    if (!q.nodeId) throw new Error('مفيش عنصر ملف: ' + selector);
    await cdp.send('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [filePath] }, S);
    await sleep(300);
  }


  async function loginAs(email, password, next) {
    await navigate('/logout', 500);
    await navigate('/login', 700);
    const ok = await evalJs(`(function(){
      var f=document.getElementById('loginForm'); if(!f) return 'no-form';
      document.getElementById('email').value=${JSON.stringify(email)};
      document.getElementById('password').value=${JSON.stringify(password)};
      var n=f.querySelector('input[name=next]'); if(n) n.value=${JSON.stringify(next || '/upload')};
      f.submit(); return 'ok';
    })()`);
    if (ok !== 'ok') throw new Error('login form: ' + ok);
    await sleep(1200);
    return await evalJs('location.pathname');
  }

  const results = [];
  const add = async (name, opts) => { results.push({ name, ...(await shot(name, opts)) }); };

  const PAGES = [
    ['home', '/', 'home'],
    ['pricing', '/pricing', 'pricing'],
    ['upload', '/upload', 'upload'],
    ['payment', 'PAYMENT', 'payment'],
    ['report', 'REPORT', 'report'],
    ['example', '/example', 'example'],
    ['faq', '/faq', 'faq'],
    ['privacy', '/privacy', 'privacy'],
    ['terms', '/terms', 'terms'],
    ['login', '/login', 'login'],
    ['support', '/support', 'support'],
    ['admin', '/admin', 'admin'],
  ];

  console.log('== 1440 ==');
  await setViewport(1440, 960);

  // صفحة الدخول (قبل تسجيل الدخول)
  await navigate('/login');
  await add('10-login-1440');
  await navigate("/login?tab=signup", 500);
  await sleep(300);
  await add('10b-signup-1440');
  await clickSel('[data-auth-tab="login"]');
  await sleep(200);

  // تسجيل الدخول كحساب تجريبي
  console.log('  demo login ->', await loginAs('demo@baynatak.local', 'Demo!2345', '/upload'));

  await navigate('/account', 700);
  await add('13-account-1440');

  const simple = [
    ['01-home-1440', '/'],
    ['02-pricing-1440', '/pricing'],
    ['06-example-1440', '/example'],
    ['07-faq-1440', '/faq'],
    ['08-privacy-1440', '/privacy'],
    ['09-terms-1440', '/terms'],
    ['11-support-1440', '/support'],
  ];
  for (const [name, url] of simple) { await navigate(url); await add(name); }

  // تدفق الرفع والمراجعة
  await navigate('/upload', 900);
  await clickSel('.type-option[data-type="supermarket"]');
  await setFile('#fileInput', FIXTURE);
  await waitFor("document.querySelector('#reviewCard') && !document.querySelector('#reviewCard').classList.contains('hidden')", 20000);
  await sleep(500);
  await add('03-upload-review-1440');
  await add('26-engine-before-1440');

  // الدفع
  await clickSel('#checkoutBtn');
  await waitFor("location.pathname.indexOf('/pay/') === 0", 15000);
  await navigate(await evalJs('location.pathname'), 800);
  await add('04-payment-1440');
  const payUrl = await evalJs('location.pathname');
  await clickSel('form[action$="/mock-confirm"] button[type="submit"]');
  await waitFor("location.pathname.indexOf('/result') > 0", 15000);
  await navigate(await evalJs('location.pathname'), 800);
  await add('04b-payment-result-1440');

  // انتظار التقرير
  const orderId = payUrl.split('/')[2];
  let reportId = null;
  for (let i = 0; i < 40; i++) {
    const st = await evalJs(`fetch('/api/orders/${orderId}').then(r=>r.json()).then(j=>j)`);
    if (st.status === 'completed') { reportId = st.reportId; break; }
    if (st.status === 'failed') throw new Error('التحليل فشل: ' + st.errorMessage);
    await sleep(400);
  }
  if (!reportId) throw new Error('التقرير مش جاهز');
  await navigate('/report/' + reportId, 1000);
  await add('05-report-1440');
  await add('27-engine-after-1440');
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ orderId, reportId }, null, 2));

  // الإدارة (دخول المدير)
  console.log('  admin login ->', await loginAs('admin@baynatak.local', 'Admin!2345', '/admin'));
  await navigate('/admin', 900);
  await add('12-admin-1440');

  // تحقق من الأرقام في صفحة التقرير
  await navigate('/report/' + reportId, 900);
  const reportText = await evalJs("document.body.innerText.slice(0, 1200)");
  fs.writeFileSync(path.join(OUT, 'report-text.txt'), reportText, 'utf8');

  console.log('== 390 ==');
  await setViewport(390, 844);
  const mobile = [
    ['01-home-390', '/'],
    ['02-pricing-390', '/pricing'],
    ['06-example-390', '/example'],
    ['07-faq-390', '/faq'],
    ['08-privacy-390', '/privacy'],
    ['09-terms-390', '/terms'],
    ['11-support-390', '/support'],
  ];
  for (const [name, url] of mobile) { await navigate(url); await add(name); }

  await navigate('/login', 900);
  await add('10-login-390');
  await navigate("/login?tab=signup", 500);
  await sleep(300);
  await add('10b-signup-390');

  // رفع جديد للموبايل (نفس التدفق)
  await loginAs('demo@baynatak.local', 'Demo!2345', '/upload');
  await navigate('/upload', 900);
  await clickSel('.type-option[data-type="supermarket"]');
  await setFile('#fileInput', FIXTURE);
  await waitFor("document.querySelector('#reviewCard') && !document.querySelector('#reviewCard').classList.contains('hidden')", 20000);
  await sleep(400);
  await add('03-upload-review-390');
  await clickSel('#checkoutBtn');
  await waitFor("location.pathname.indexOf('/pay/') === 0", 15000);
  await navigate(await evalJs('location.pathname'), 800);
  await add('04-payment-390');

  await navigate('/report/' + reportId, 900);
  await add('05-report-390');
  await navigate('/account', 700);
  await add('13-account-390');

  await loginAs('admin@baynatak.local', 'Admin!2345', '/admin');
  await navigate('/admin', 900);
  await add('12-admin-390');

  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify({ results, errors }, null, 2));
  console.log('\nأخطاء الصفحات:', errors.length ? errors.slice(0, 10) : 'لا يوجد');
  console.log('عدد الصور:', results.length);

  ws.close();
  chrome.kill('SIGKILL');
}

main().then(() => process.exit(0)).catch((e) => { console.error('فشل:', e.message); process.exit(1); });
