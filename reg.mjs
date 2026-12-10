import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR ' + String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') logs.push('ERR ' + m.text().slice(0, 200)); });
await page.goto('http://127.0.0.1:8097/index.html', { waitUntil: 'networkidle2', timeout: 40000 });
await new Promise(r => setTimeout(r, 2500));
const clicked = await page.evaluate(() => {
  const btns = [...document.querySelectorAll('button')];
  const b = btns.find(x => (x.textContent || '').includes('إنشاء حساب جديد'));
  if (b) { b.click(); return true; } return false;
});
await new Promise(r => setTimeout(r, 800));
const filled = await page.evaluate(() => {
  const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  const inputs = [...document.querySelectorAll('input')].filter(i => i.offsetParent !== null);
  const values = ['أ/ محمد عبد العال', 'رياضيات', '01020336257', 'teacher@classy.app', 'سنتر الأوائل', '123456', '123456', '135790'];
  const out = [];
  inputs.forEach((el, idx) => {
    if (values[idx] !== undefined) { s.call(el, values[idx]); el.dispatchEvent(new Event('input', { bubbles: true })); out.push(idx + ':' + (el.placeholder || el.type)); }
  });
  return out;
});
await new Promise(r => setTimeout(r, 400));
const submitted = await page.evaluate(() => {
  const btns = [...document.querySelectorAll('button')];
  const b = btns.find(x => /إنشاء|تسجيل الحساب|تسجيل/.test((x.textContent || '')) && x.type === 'submit');
  if (b) { b.click(); return b.textContent.trim().slice(0,40); } return null;
});
await new Promise(r => setTimeout(r, 4000));
const txt = await page.evaluate(() => document.body.innerText.slice(0, 400));
await page.screenshot({ path: '/downloads/shots/after-reg.png' });
console.log('clickedTab', clicked, 'filled', JSON.stringify(filled), 'submitBtn', submitted);
console.log('TEXT:', txt.replace(/\n/g, ' | '));
console.log('LOGS:', logs.slice(0, 8).join(' || '));
await browser.close();
