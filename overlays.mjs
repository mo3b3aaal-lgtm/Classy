import puppeteer from 'puppeteer-core';
const THEME = process.argv[2] || 'dark';
const TAG = process.argv[3] || 'ov';
const seedSrc = await import('./seed-data.mjs');
const seed = seedSrc.build();
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--hide-scrollbars','--font-render-hinting=none'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0,200)));
await page.evaluateOnNewDocument((data, theme) => {
  for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v));
  localStorage.setItem('tm_app_theme_v1', theme);
  localStorage.setItem('tm_app_animation_speed_v1', 'fast');
}, seed, THEME);
await page.goto('http://127.0.0.1:8097/index.html', { waitUntil: 'networkidle2', timeout: 45000 });
await new Promise(r => setTimeout(r, 4200));
for (let i = 0; i < 3; i++) {
  const hit = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').trim() === 'تخطي');
    if (b) { b.click(); return true; } return false;
  });
  if (hit) await new Promise(r => setTimeout(r, 900)); else break;
}
await page.evaluate(() => {
  document.querySelectorAll('[role="dialog"]').forEach((el) => {
    const t = el.textContent || '';
    if (t.includes('تحديث نظام المزامنة') || t.includes('جولة')) el.remove();
  });
});
await new Promise(r => setTimeout(r, 600));
const click = async (sel, label, name) => {
  const ok = await page.evaluate((s, l) => {
    let b = null;
    if (s === 'text') b = [...document.querySelectorAll('button,div[role=button]')].find(x => (x.textContent || '').trim().includes(l));
    else b = document.querySelector(s);
    if (b) { b.click(); return true; } return false;
  }, sel, label);
  await new Promise(r => setTimeout(r, 1500));
  await page.screenshot({ path: `/downloads/shots/${TAG}-${name}-${THEME}.png` });
  console.log(name, ok);
  return ok;
};
// quick add sheet (FAB)
await click('button[aria-label="إجراء سريع"]', null, 'quickadd');
await page.keyboard.press('Escape');
await new Promise(r => setTimeout(r, 900));
// notifications
await click('button[aria-label*="تنبيه"], button[aria-label*="إشعار"]', null, 'notifications');
await page.keyboard.press('Escape');
await new Promise(r => setTimeout(r, 900));
// timetable
await click('button[aria-label*="جدول"], button[aria-label*="مواعيد"]', null, 'timetable');
await page.keyboard.press('Escape');
await new Promise(r => setTimeout(r, 900));
console.log('ERRS', errs.slice(0,3).join(' || '));
await browser.close();
