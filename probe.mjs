import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const logs = [];
page.on('console', (m) => logs.push(m.type() + ': ' + m.text().slice(0, 200)));
page.on('pageerror', (e) => logs.push('PAGEERROR ' + String(e).slice(0, 200)));
await page.goto('http://127.0.0.1:8097/index.html', { waitUntil: 'networkidle2', timeout: 40000 });
await new Promise(r => setTimeout(r, 3500));
const txt = await page.evaluate(() => document.body.innerText.slice(0, 400));
const ls = await page.evaluate(() => Object.keys(localStorage).slice(0, 40));
await page.screenshot({ path: '/downloads/shots/real-boot.png' });
console.log('TEXT:', txt.replace(/\n/g, ' | '));
console.log('LS KEYS:', JSON.stringify(ls));
console.log('LOGS:', logs.slice(0, 12).join(' || '));
await browser.close();
