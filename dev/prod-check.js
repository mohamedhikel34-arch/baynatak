'use strict';
/**
 * تحقق من نسخة الإنتاج: دورة كاملة (رفع → دفع تجريبي → تقرير) + سكرين شوت.
 * التشغيل: BASE_URL=http://127.0.0.1:4180 SITE_PASSWORD=... node dev/prod-check.js
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const OUT = path.join(__dirname, '..', 'screenshots');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4180';
const SITE_PASSWORD = process.env.SITE_PASSWORD || '';
const PORT = 9334;
const FIXTURE = path.join(__dirname, '..', 'tests', 'fixtures', '01-sales-clean.xlsx');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = (url) => new Promise((res, rej) => { http.get(url, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej); });

(async () => {
  const chrome = spawn('/usr/bin/google-chrome', ['--headless=new', '--remote-debugging-port=' + PORT, '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--user-data-dir=/tmp/chrome-prod-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
  let v = null;
  for (let i = 0; i < 40; i++) { try { v = await getJson(`http://127.0.0.1:${PORT}/json/version`); break; } catch (_e) { await sleep(250); } }
  const ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pend = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } });
  const send = (method, params = {}, sessionId) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params, sessionId })); return new Promise((r) => pend.set(i, r)); };
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = sessionId;
  await send('Page.enable', {}, S); await send('Runtime.enable', {}, S); await send('DOM.enable', {}, S); await send('Network.enable', {}, S);
  if (SITE_PASSWORD) {
    await send('Network.setExtraHTTPHeaders', { headers: { Authorization: 'Basic ' + Buffer.from('demo:' + SITE_PASSWORD).toString('base64') } }, S);
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false }, S);
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, S); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.text)); return r.result && r.result.value; };
  const nav = async (u, ms = 900) => {
    await send('Page.navigate', { url: BASE + u }, S); await sleep(ms);
    await ev('document.fonts&&document.fonts.ready?document.fonts.ready.then(()=>1):1');
    await ev(`(function(){document.querySelectorAll('.reveal').forEach(function(e){e.classList.add('is-in')});var s=document.createElement('style');s.textContent='*,*::before,*::after{animation:none!important;transition:none!important}.reveal{opacity:1!important;transform:none!important}';document.head.appendChild(s);return 1})()`);
    await sleep(200);
  };
  const waitFor = async (expr, t = 20000) => { const s = Date.now(); while (Date.now() - s < t) { if (await ev(`(function(){try{return !!(${expr})}catch(e){return false}})()`)) return; await sleep(200); } throw new Error('انتظار: ' + expr); };
  const shot = async (name) => {
    const m = await send('Page.getLayoutMetrics', {}, S);
    const cs = m.cssContentSize;
    const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86, captureBeyondViewport: true, clip: { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.min(Math.ceil(cs.height), 14000), scale: 1 } }, S);
    const f = path.join(OUT, name + '.jpg');
    fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
    console.log('  ', name, Math.ceil(cs.width) + 'x' + Math.ceil(cs.height), Math.round(fs.statSync(f).size / 1024) + 'KB');
  };

  await nav('/login');
  await ev(`(function(){document.getElementById('email').value='demo@baynatak.local';document.getElementById('password').value='Demo!2345';var n=document.querySelector('#loginForm input[name=next]');if(n)n.value='/upload';document.getElementById('loginForm').submit();return 1})()`);
  await sleep(1200);
  console.log('  بعد الدخول:', await ev('location.pathname'));

  await nav('/upload', 1000);
  await ev("document.querySelector('.type-option[data-type=\"supermarket\"]').click()");
  const doc = await send('DOM.getDocument', { depth: -1 }, S);
  const q = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#fileInput' }, S);
  await send('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [FIXTURE] }, S);
  await waitFor("document.querySelector('#reviewCard') && !document.querySelector('#reviewCard').classList.contains('hidden')");
  await shot('prod-01-upload-review-1440');
  await ev("document.getElementById('checkoutBtn').click()");
  await waitFor("location.pathname.indexOf('/pay/')===0");
  const payPath = await ev('location.pathname');
  await nav(payPath);
  await shot('prod-02-payment-1440');
  await ev("document.querySelector('form[action$=\"/mock-confirm\"] button').click()");
  await waitFor("location.pathname.indexOf('/result')>0");
  const orderId = payPath.split('/')[2];
  let rep = null;
  for (let i = 0; i < 40; i++) {
    const st = await ev(`fetch('/api/orders/${orderId}').then(r=>r.json())`);
    if (st.status === 'completed') { rep = st.reportId; break; }
    if (st.status === 'failed') throw new Error('فشل التحليل: ' + st.errorMessage);
    await sleep(400);
  }
  await nav('/report/' + rep, 1200);
  await shot('prod-03-report-1440');
  const txt = await ev("document.body.innerText.replace(/\\n+/g,' | ').slice(0,400)");
  console.log('  تقرير الإنتاج:', txt);
  const health = await ev("fetch('/api/health').then(r=>r.json())");
  console.log('  health:', JSON.stringify(health));
  fs.writeFileSync(path.join(OUT, 'prod-run.json'), JSON.stringify({ base: BASE, orderId, reportId: rep, health, text: txt }, null, 2));
  ws.close(); chrome.kill('SIGKILL');
})().then(() => process.exit(0)).catch((e) => { console.error('فشل:', e.message); process.exit(1); });
