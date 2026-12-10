import puppeteer from 'puppeteer-core';

const UID = 'acc_master_teacher';
const today = new Date();
const iso = (d) => d.toISOString().slice(0, 10);
const day = (o) => { const d = new Date(today); d.setDate(d.getDate() + o); return d; };
const AR = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const S = (id, name, grade, color, frame) => ({ id, userId: UID, name, gradeLevel: grade, status: 'active', avatarColor: color,
  avatarMode: 'manual', achievementFrame: frame, createdAt: '2026-02-01T10:00:00.000Z',
  phone: '01001234567', parentName: 'والد ' + name.split(' ')[0], parentPhone: '01112345678' });
const students = [S('st_1','أحمد محمود','ثانوي 3','#17375E','level_6'), S('st_2','مريم سيد','ثانوي 2','#2E8B83','level_4'),
  S('st_3','يوسف عبد الرحمن','ثانوي 3','#F5A04A','level_3'), S('st_4','سلمى خالد','إعدادي 3','#B9DAD6','level_5'),
  S('st_5','عمر طارق','ثانوي 1','#D64545','level_2'), S('st_6','نورهان أحمد','إعدادي 2','#5F7083','level_1')];
const groups = [
  { id:'gr_1', userId:UID, name:'مجموعة السبت والثلاثاء', subject:'رياضيات', gradeLevel:'ثانوي 3', type:'group', billingType:'monthly', billingMode:'monthly',
    defaultPrice:600, baseSessionsPerMonth:8, scheduleDays:['السبت','الثلاثاء'], scheduleTime:'04:30 م', roomOrLocation:'قاعة 1', accentColor:'#17375E', createdAt:'2026-02-01T10:00:00.000Z' },
  { id:'gr_2', userId:UID, name:'مجموعة الأحد للمراجعة', subject:'رياضيات', gradeLevel:'ثانوي 2', type:'group', billingType:'monthly', billingMode:'monthly',
    defaultPrice:500, baseSessionsPerMonth:4, scheduleDays:['الأحد'], scheduleTime:'06:00 م', roomOrLocation:'قاعة 2', accentColor:'#2E8B83', createdAt:'2026-02-01T10:00:00.000Z' },
  { id:'gr_3', userId:UID, name:'درس خاص — أحمد محمود', subject:'رياضيات', gradeLevel:'ثانوي 3', type:'private', billingType:'per_session', billingMode:'postpaid',
    defaultPrice:250, hourlyRate:200, scheduleDays:['الخميس'], scheduleTime:'08:00 م', roomOrLocation:'المنزل', accentColor:'#F5A04A', createdAt:'2026-02-01T10:00:00.000Z' },
];
const enrollments = [
  { id:'en_1', userId:UID, studentId:'st_1', groupId:'gr_1', serviceType:'group', billingType:'monthly', billingMode:'monthly', customPrice:600, baseSessionsPerMonth:8, sessionCredit:3, financialCredit:0, discount:0, status:'active', joinedAt:'2026-02-05', createdAt:'2026-02-05T10:00:00.000Z' },
  { id:'en_2', userId:UID, studentId:'st_2', groupId:'gr_1', serviceType:'group', billingType:'monthly', billingMode:'monthly', customPrice:600, baseSessionsPerMonth:8, sessionCredit:2, financialCredit:50, discount:0, status:'active', joinedAt:'2026-02-05', createdAt:'2026-02-05T10:00:00.000Z' },
  { id:'en_3', userId:UID, studentId:'st_3', groupId:'gr_1', serviceType:'group', billingType:'monthly', billingMode:'monthly', customPrice:600, baseSessionsPerMonth:8, sessionCredit:4, financialCredit:0, discount:100, status:'active', joinedAt:'2026-02-05', createdAt:'2026-02-05T10:00:00.000Z' },
  { id:'en_4', userId:UID, studentId:'st_4', groupId:'gr_2', serviceType:'group', billingType:'monthly', billingMode:'monthly', customPrice:500, baseSessionsPerMonth:4, sessionCredit:1, financialCredit:0, discount:0, status:'active', joinedAt:'2026-03-01', createdAt:'2026-03-01T10:00:00.000Z' },
  { id:'en_5', userId:UID, studentId:'st_5', groupId:'gr_2', serviceType:'group', billingType:'monthly', billingMode:'monthly', customPrice:500, baseSessionsPerMonth:4, sessionCredit:2, financialCredit:0, discount:0, status:'active', joinedAt:'2026-03-01', createdAt:'2026-03-01T10:00:00.000Z' },
  { id:'en_6', userId:UID, studentId:'st_1', groupId:'gr_3', serviceType:'private', billingType:'per_session', billingMode:'postpaid', customPrice:250, hourlyRate:200, sessionCredit:0, financialCredit:0, discount:0, status:'active', joinedAt:'2026-03-01', createdAt:'2026-03-01T10:00:00.000Z' },
];
const mkSe = (i, groupId, d, start, end, status, extra = {}) => ({ id:'se_'+i, userId:UID, groupId, title: extra.title || 'مراجعة الفصل الثاني',
  date: iso(d), dayName: AR[d.getDay()], month: d.getMonth()+1, year: d.getFullYear(), startTime: start, endTime: end,
  sessionNumber: i, status, pricePerStudent: 75, createdAt:'2026-11-01T10:00:00.000Z', ...extra });
const sessions = [
  mkSe(1,'gr_1',day(0),'16:30','18:00','completed',{ title:'المتتابعات والمتسلسلات' }),
  mkSe(2,'gr_2',day(0),'18:00','19:30','scheduled',{ title:'مراجعة التفاضل' }),
  mkSe(3,'gr_3',day(0),'20:00','21:30','scheduled',{ title:'درس خاص — النهايات', sessionUnits:1.5, hours:1.5 }),
  mkSe(4,'gr_1',day(1),'16:30','18:00','scheduled',{ title:'تمارين على اللوغاريتمات' }),
  mkSe(5,'gr_2',day(2),'18:00','19:30','scheduled',{ title:'التكامل المحدد' }),
  mkSe(6,'gr_1',day(-2),'16:30','18:00','completed',{ title:'الدوال الزائدية' }),
  mkSe(7,'gr_3',day(-1),'20:00','21:30','completed',{ title:'درس خاص — الاتصال', sessionUnits:1 }),
];
const attendance = [
  { id:'at_1', userId:UID, sessionId:'se_1', studentId:'st_1', status:'present', isCharged:true, isPaid:true, homeworkDone:true, behaviorRating:'excellent', recordedAt:'2026-12-10T14:05:00.000Z' },
  { id:'at_2', userId:UID, sessionId:'se_1', studentId:'st_2', status:'late', isCharged:true, isPaid:false, homeworkDone:true, behaviorRating:'very_good', recordedAt:'2026-12-10T14:05:00.000Z' },
  { id:'at_3', userId:UID, sessionId:'se_1', studentId:'st_3', status:'absent_charged', isCharged:true, isPaid:false, recordedAt:'2026-12-10T14:05:00.000Z' },
  { id:'at_4', userId:UID, sessionId:'se_6', studentId:'st_1', status:'present', isCharged:true, isPaid:true, quizScore:18, recordedAt:'2026-12-08T14:05:00.000Z' },
  { id:'at_5', userId:UID, sessionId:'se_6', studentId:'st_2', status:'present', isCharged:true, isPaid:true, quizScore:15, recordedAt:'2026-12-08T14:05:00.000Z' },
  { id:'at_6', userId:UID, sessionId:'se_6', studentId:'st_3', status:'excused', isCharged:false, recordedAt:'2026-12-08T14:05:00.000Z' },
  { id:'at_7', userId:UID, sessionId:'se_7', studentId:'st_1', status:'present', isCharged:true, isPaid:false, sessionUnits:1, recordedAt:'2026-12-09T18:30:00.000Z' },
];
const payments = [
  { id:'pa_1', userId:UID, studentId:'st_1', enrollmentId:'en_1', groupId:'gr_1', amount:600, paymentType:'specific_month', targetMonth:12, targetYear:2026, paymentMethod:'cash', date:iso(day(-6)), month:12, year:2026, createdAt:'2026-12-04T10:00:00.000Z' },
  { id:'pa_2', userId:UID, studentId:'st_2', enrollmentId:'en_2', groupId:'gr_1', amount:500, paymentType:'specific_month', targetMonth:12, targetYear:2026, paymentMethod:'vodafone_cash', date:iso(day(-4)), month:12, year:2026, createdAt:'2026-12-06T10:00:00.000Z' },
  { id:'pa_3', userId:UID, studentId:'st_4', enrollmentId:'en_4', groupId:'gr_2', amount:500, paymentType:'specific_month', targetMonth:12, targetYear:2026, paymentMethod:'instapay', date:iso(day(-2)), month:12, year:2026, createdAt:'2026-12-08T10:00:00.000Z' },
  { id:'pa_4', userId:UID, studentId:'st_1', enrollmentId:'en_6', groupId:'gr_3', amount:250, paymentType:'single_session', paymentMethod:'cash', date:iso(day(-1)), month:12, year:2026, createdAt:'2026-12-09T10:00:00.000Z' },
];
const account = { id: UID, name: 'أ/ محمد عبد العال', email: 'teacher@classy.app', phone: '01020336257', subject: 'رياضيات', centerOrSchool: 'سنتر الأوائل', createdAt: '2026-01-04T10:00:00.000Z' };
const teacherProfile = { name:'أ/ محمد عبد العال', subject:'رياضيات', phone:'01020336257', centerOrSchool:'سنتر الأوائل', academicYear:'2026', currency:'ج.م', achievementFrame:'level_4' };

const seed = {
  'tm_v2_accounts': [account],
  'tm_v2_current_session': account,
  'tm_v2_students': students,
  'tm_v2_groups': groups,
  'tm_v2_enrollments': enrollments,
  'tm_v2_sessions': sessions,
  'tm_v2_attendance': attendance,
  'tm_v2_payments': payments,
  'tm_v2_teacher_profile': teacherProfile,
  'tm_app_theme_v1': 'dark',
  'tm_app_animation_speed_v1': 'fast',
};

const THEME = process.argv[2] || 'dark';
const TAG = process.argv[3] || 'seed';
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
// dismiss first-run tutorial overlay if present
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
  document.body.style.overflow = 'auto';
  document.querySelectorAll('[class*="backdrop"]').forEach((el) => { if (el.getBoundingClientRect().height > 500) el.remove(); });
});
await new Promise(r => setTimeout(r, 700));
await page.screenshot({ path: `/downloads/shots/${TAG}-dashboard-${THEME}.png` });
console.log('dash text:', (await page.evaluate(() => document.body.innerText.slice(0, 220))).replace(/\n/g,' | '));
const tabs = [['الحصص','sessions'],['الطلاب','students'],['التقارير','reports']];
for (const [label, name] of tabs) {
  const ok = await page.evaluate((l) => {
    const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === l);
    if (b) { b.click(); return true; } return false;
  }, label);
  await new Promise(r => setTimeout(r, 1600));
  await page.screenshot({ path: `/downloads/shots/${TAG}-${name}-${THEME}.png` });
  console.log(name, ok);
}
// settings via gear
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '').includes('إعداد') || (x.getAttribute('aria-label') || '').toLowerCase().includes('settings'));
  if (b) b.click();
});
await new Promise(r => setTimeout(r, 1800));
await page.screenshot({ path: `/downloads/shots/${TAG}-settings-${THEME}.png` });
// back to students, open a profile
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'الطلاب');
  if (b) b.click();
});
await new Promise(r => setTimeout(r, 1500));
await page.evaluate(() => {
  const el = [...document.querySelectorAll('div,button')].find(x => (x.textContent || '').trim().startsWith('أحمد محمود') && x.textContent.length < 120);
  if (el) el.click();
});
await new Promise(r => setTimeout(r, 1800));
await page.screenshot({ path: `/downloads/shots/${TAG}-profile-${THEME}.png` });
console.log('ERRS', errs.slice(0,4).join(' || '));
await browser.close();
