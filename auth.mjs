import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--hide-scrollbars','--font-render-hinting=none'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.evaluateOnNewDocument(() => { localStorage.setItem('tm_app_theme_v1', 'dark'); });
await page.goto('http://127.0.0.1:8097/index.html', { waitUntil: 'networkidle2', timeout: 45000 });
await new Promise(r => setTimeout(r, 4200));
await page.screenshot({ path: '/downloads/shots/auth-dark.png' });
const page2 = await browser.newPage();
await page2.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const { build } = await import('./seed-data.mjs');
const seed = build();
await page2.evaluateOnNewDocument((data) => {
  for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v));
  localStorage.setItem('tm_app_theme_v1', 'dark');
}, seed);
await page2.goto('http://127.0.0.1:8097/index.html', { waitUntil: 'networkidle2', timeout: 45000 });
await new Promise(r => setTimeout(r, 4200));
await page2.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').trim() === 'تخطي');
  if (b) b.click();
  document.querySelectorAll('[role="dialog"]').forEach((el) => { if ((el.textContent||'').includes('تحديث نظام المزامنة')) el.remove(); });
});
await new Promise(r => setTimeout(r, 900));
const ok = await page2.evaluate(() => {
  const b = document.querySelector('button[aria-label="المساعد"]');
  if (b) { b.click(); return true; } return false;
});
await new Promise(r => setTimeout(r, 1600));
await page2.screenshot({ path: '/downloads/shots/assistant-dark.png' });
console.log('assistant', ok);
await browser.close();
