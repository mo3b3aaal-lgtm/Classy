import puppeteer from 'puppeteer-core';
const THEME = process.argv[2] || 'dark';
const TAG = process.argv[3] || 'now';
const screens = (process.argv[4] || 'dashboard,sessions,students,groups,reports,settings,quickadd').split(',');
const browser = await puppeteer.launch({
  executablePath: '/opt/google/chrome/chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none'],
});
for (const s of screens) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0, 300)));
  await page.goto(`http://127.0.0.1:8099/index.html?screen=${s}&theme=${THEME}`, { waitUntil: 'networkidle2', timeout: 30000 });
  await new Promise((r) => setTimeout(r, 1200));
  await page.screenshot({ path: `/downloads/shots/${TAG}-${s}-${THEME}.png` });
  console.log(`${s}: ${errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'ok'}`);
  await page.close();
}
await browser.close();
