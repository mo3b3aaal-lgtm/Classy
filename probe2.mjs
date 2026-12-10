import puppeteer from 'puppeteer-core';
import { build } from './seed-data.mjs';
const seed = build();
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.evaluateOnNewDocument((data) => {
  for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v));
  localStorage.setItem('tm_app_theme_v1', 'dark');
}, seed);
await page.goto('http://127.0.0.1:8097/index.html', { waitUntil: 'networkidle2', timeout: 45000 });
await new Promise(r => setTimeout(r, 4200));
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').trim() === 'تخطي');
  if (b) b.click();
  document.querySelectorAll('[role="dialog"]').forEach((el) => { if ((el.textContent||'').includes('تحديث نظام المزامنة')) el.remove(); });
});
await new Promise(r => setTimeout(r, 900));
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '').includes('تنبيه') || (x.getAttribute('aria-label') || '').includes('إشعار'));
  if (b) b.click();
});
await new Promise(r => setTimeout(r, 1500));
const info = await page.evaluate(() => {
  const el = [...document.querySelectorAll('*')].find(x => (x.textContent || '').trim() === 'الحصص' && x.children.length === 0);
  if (!el) return 'not found';
  const chain = [];
  let cur = el;
  for (let i = 0; i < 4 && cur; i++) {
    const cs = getComputedStyle(cur);
    chain.push({ tag: cur.tagName, cls: (cur.className || '').toString().slice(0, 140), bg: cs.backgroundColor, br: cs.borderRadius });
    cur = cur.parentElement;
  }
  return chain;
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
