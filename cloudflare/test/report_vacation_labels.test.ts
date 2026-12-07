// =============================================================================
// Report test: how a vacation and a pre-start period appear in the parent report
// -----------------------------------------------------------------------------
// The parent report is the sessions actually taken, how many were executed, the
// notes, and a cancelled session shown as cancelled. It carries no month ledger.
//
// The one addition is a single line per vacation period that falls inside the
// reported period: "كان الطالب في إجازة من 1/1 لحد 2/2".
//
// A period before the student's start date never appears in the report and
// produces no reminder. The money layer keeps its own truth: a month that is
// entirely vacation has nothing due and is not reported as paid.
// =============================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createD1SqliteDatabase } from './d1SqliteAdapter';
import { MemoryOrDiskR2Bucket } from './r2MemoryAdapter';
import { handleWorkerRequest } from '../src/index';
import type { Env } from '../src/types';

const mockStore: Record<string, string> = {};
const mockStorage = {
  getItem: (key: string) => (Object.prototype.hasOwnProperty.call(mockStore, key) ? mockStore[key] : null),
  setItem: (key: string, val: string) => {
    mockStore[key] = String(val);
  },
  removeItem: (key: string) => {
    delete mockStore[key];
  },
  clear: () => {
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  },
  key: (i: number) => Object.keys(mockStore)[i] || null,
  get length() {
    return Object.keys(mockStore).length;
  },
};

(globalThis as any).localStorage = mockStorage;
(globalThis as any).window = {
  location: {
    protocol: 'https:',
    host: 'classy-audit.local',
    hostname: 'classy-audit.local',
    port: '',
    origin: 'https://classy-audit.local',
  },
  localStorage: mockStorage,
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
  navigator: { onLine: true },
};
(globalThis as any).document = {
  addEventListener: () => {},
  removeEventListener: () => {},
  visibilityState: 'visible',
};
Object.defineProperty(globalThis, 'navigator', {
  value: { onLine: true },
  configurable: true,
  writable: true,
});

function makeWorkerEnv(d1: any, bucket: MemoryOrDiskR2Bucket): Env {
  return {
    DB: d1,
    BUCKET: bucket as any,
    JWT_HMAC_SECRET: 'audit_test_jwt_hmac_secret_0123456789',
    DRIVE_TOKEN_ENCRYPTION_KEY: 'audit_test_drive_aes_key_0123456789',
    APP_ENV: 'test',
    SYNC_OPS_MAX_BATCH: '250',
  };
}

async function runReportVacationTests() {
  console.log('================================================================');
  console.log('REPORT VACATION & PRE-START TESTS');
  console.log('================================================================');

  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'cloudflare/migrations/0001_clean_schema.sql'),
    'utf8'
  );
  const d1 = await createD1SqliteDatabase(migrationSql);
  const bucket = new MemoryOrDiskR2Bucket();
  const env = makeWorkerEnv(d1, bucket);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.startsWith('https://classy-audit.local')) {
      const req = input instanceof Request ? input : new Request(urlStr, init);
      return handleWorkerRequest(req, env);
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    const { db, initLocalDatabase, resetAllStorageForTests } = await import('../../src/utils/storage');
    const { setCustomProductionApiUrl } = await import('../../src/config/api');
    const { formatVacationPeriodLine } = await import('../../src/utils/billingLabels');
    const { buildAttendanceExportDataset, generateAttendanceReportCSV } = await import(
      '../../src/utils/reportExport'
    );

    let persisted: Uint8Array | null = null;
    setWebSqlitePersistenceAdapter({
      readBytes: async () => (persisted ? new Uint8Array(persisted) : null),
      writeBytes: async (b) => {
        persisted = new Uint8Array(b);
      },
      clearBytes: async () => {
        persisted = null;
      },
    });
    setCustomProductionApiUrl('https://classy-audit.local');
    await resetAllStorageForTests();
    await initLocalDatabase();

    const reg = await db.registerAccount({
      name: 'معلم اختبار تقرير الإجازات',
      email: 'report.vacation@example.test',
      password: 'ReportVacation123!',
      subject: 'رياضيات',
    });
    assert.equal(reg.success, true, `registerAccount failed: ${reg.error}`);
    const teacherId = reg.user!.id;
    await db.performFullSync(teacherId, true);

    let seq = 0;
    async function seed(label: string, opts: { joinedAt: string; startDate: string; vacations?: any[]; base?: number }) {
      seq += 1;
      const n = seq;
      const ids = { groupId: `grp_rv_${n}`, studentId: `stu_rv_0${n}`, enrollmentId: `enr_rv_${n}` };
      await db.saveGroupAsync({
        id: ids.groupId,
        userId: teacherId,
        name: label,
        subject: 'رياضيات',
        gradeLevel: 'الثالث الثانوي',
        scheduleDays: ['saturday'],
        scheduleTime: '16:00',
        billingType: 'monthly',
        billingMode: 'monthly',
        defaultPrice: 800,
        baseSessionsPerMonth: opts.base || 4,
        createdAt: new Date().toISOString(),
      } as any);
      await db.saveStudentAsync({
        id: ids.studentId,
        userId: teacherId,
        name: label,
        phone: `0170000${n}0000`,
        gradeLevel: 'الثالث الثانوي',
        status: 'active',
        avatarColor: '#1E3A5F',
        createdAt: new Date().toISOString(),
      } as any);
      db.updateEnrollment({
        id: ids.enrollmentId,
        userId: teacherId,
        studentId: ids.studentId,
        groupId: ids.groupId,
        serviceType: 'group',
        billingType: 'monthly',
        billingMode: 'monthly',
        customPrice: 800,
        baseSessionsPerMonth: opts.base || 4,
        sessionCredit: 0,
        financialCredit: 0,
        discount: 0,
        status: 'active',
        joinedAt: opts.joinedAt,
        startDate: opts.startDate,
        vacationPeriods: opts.vacations || [],
        createdAt: `${opts.joinedAt}T00:00:00.000Z`,
      } as any);
      return ids;
    }

    async function addSession(ids: { groupId: string; studentId: string; enrollmentId: string }, date: string) {
      const [y, m] = date.split('-');
      const sessionId = `ses_rv_${ids.enrollmentId}_${date}`;
      await db.saveSessionAsync({
        id: sessionId,
        userId: teacherId,
        groupId: ids.groupId,
        enrollmentId: ids.enrollmentId,
        title: `حصة ${date}`,
        date,
        dayName: 'الأحد',
        month: Number(m),
        year: Number(y),
        startTime: '16:00',
        endTime: '17:00',
        status: 'completed',
      } as any);
      await db.saveAttendanceBatchAsync(sessionId, [
        {
          id: `att_rv_${ids.enrollmentId}_${date}`,
          userId: teacherId,
          sessionId,
          studentId: ids.studentId,
          enrollmentId: ids.enrollmentId,
          status: 'present',
          isCharged: true,
        } as any,
      ]);
    }

    function rowsOf(enrollmentId: string) {
      const summary = db.calculateEnrollmentFinancials(enrollmentId);
      assert.ok(summary, `no summary for ${enrollmentId}`);
      return summary!.monthlyLedger;
    }

    function buildReport(options: {
      studentId: string;
      periodFilter: string;
      customStartDate?: string;
      customEndDate?: string;
      selectedSpecificMonth?: number;
      selectedSpecificYear?: number;
      includeFinancials?: boolean;
      isEn?: boolean;
      academicYear?: string;
      monthRangeStartMonth?: number;
      monthRangeStartYear?: number;
      monthRangeEndMonth?: number;
      monthRangeEndYear?: number;
    }) {
      const students = db.getStudents(teacherId);
      const groups = db.getGroups(teacherId);
      const enrollments = db.getEnrollments(teacherId);
      const sessions = db.getSessions(teacherId);
      const attendance = db.getAttendance(teacherId);
      const payments = db.getPayments(teacherId);
      const isEn = options.isEn ?? false;
      return buildAttendanceExportDataset({
        scope: 'student',
        periodFilter: options.periodFilter as any,
        periodLabel: 'فترة الاختبار',
        todayStr: '2027-03-10',
        currentMonth: 3,
        currentYear: 2027,
        selectedSpecificMonth: options.selectedSpecificMonth ?? 2,
        selectedSpecificYear: options.selectedSpecificYear ?? 2027,
        customStartDate: options.customStartDate,
        customEndDate: options.customEndDate,
        serviceTypeFilter: 'all',
        studentId: options.studentId,
        includeFinancials: options.includeFinancials ?? false,
        isEn,
        currencyLabel: isEn ? 'EGP' : 'ج.م',
        students,
        groups,
        sessions,
        enrollments,
        attendance,
        payments,
        academicYear: options.academicYear,
        monthRangeStartMonth: options.monthRangeStartMonth,
        monthRangeStartYear: options.monthRangeStartYear,
        monthRangeEndMonth: options.monthRangeEndMonth,
        monthRangeEndYear: options.monthRangeEndYear,
        teacherProfile: null,
        studentFinancials: null,
      } as any);
    }

    // -----------------------------------------------------------------------
    // CASE 1: a fully-vacation month owes nothing and is never "paid"
    // -----------------------------------------------------------------------
    console.log('[1/7] A fully-vacation month in the money layer...');
    const a = await seed('طالب إجازة كاملة', {
      joinedAt: '2027-01-01',
      startDate: '2027-01-01',
      vacations: [{ id: 'v1', startDate: '2027-01-01', endDate: '2027-01-31', reason: 'إجازة' }],
    });
    await db.recordPaymentAsync({
      userId: teacherId,
      studentId: a.studentId,
      enrollmentId: a.enrollmentId,
      groupId: a.groupId,
      amount: 1,
      paymentType: 'specific_month',
      targetMonth: 1,
      targetYear: 2027,
      paymentMethod: 'cash',
      date: '2027-01-02',
      month: 1,
      year: 2027,
    } as any);
    const aJan = rowsOf(a.enrollmentId).find((r: any) => r.year === 2027 && r.month === 1)!;
    console.log(`      january: status=${aJan.status} required=${aJan.totalRequired}`);
    assert.equal(aJan.status, 'vacation', 'A vacation month is not reported as paid or unpaid');
    assert.equal(aJan.totalRequired, 0, 'Nothing is due for a vacation month');
    assert.deepEqual(
      aJan.vacationPeriods,
      [{ startDate: '2027-01-01', endDate: '2027-01-31' }],
      'The month still knows its vacation range'
    );
    console.log('  OK: nothing due, and no payment status invented.');

    // -----------------------------------------------------------------------
    // CASE 2: a period before the enrollment starts is absent and reminds nobody
    // -----------------------------------------------------------------------
    console.log('[2/7] Registered on 1 July, sessions start 15 August...');
    const b = await seed('طالب بداية متأخرة', { joinedAt: '2026-07-01', startDate: '2026-08-15' });
    const bRows = rowsOf(b.enrollmentId);
    console.log(`      months in the ledger: ${bRows.map((r: any) => `${r.year}-${r.month}`).join(', ')}`);
    assert.equal(
      bRows.some((r: any) => r.year === 2026 && r.month === 7),
      false,
      'July, before the enrollment starts, is not in the ledger'
    );
    assert.equal(
      bRows.some((r: any) => r.year === 2026 && r.month === 8),
      true,
      'August, the month the enrollment actually starts, does appear'
    );
    const { evaluateStudentPaymentAlerts } = await import('../../src/utils/studentPaymentAlerts');
    const alertMap = evaluateStudentPaymentAlerts({
      students: db.getStudents(teacherId),
      groups: db.getGroups(teacherId),
      enrollments: db.getEnrollments(teacherId),
      sessions: db.getSessions(teacherId),
      allAttendance: db.getAttendance(teacherId),
      payments: [],
      referenceDateStr: '2026-07-10',
    });
    const bAlert = alertMap.get(b.studentId);
    console.log(`      alert before the start date: ${bAlert ? JSON.stringify(bAlert) : 'none'}`);
    assert.equal(
      Boolean(bAlert?.hasOutstandingPayment),
      false,
      'A pre-start student produces no payment reminder'
    );
    console.log('  OK: nothing before the start date, and no reminder.');

    // -----------------------------------------------------------------------
    // CASE 3: vacation 1/1 to 2/2, next session on 3/2 charged normally
    // -----------------------------------------------------------------------
    console.log('[3/7] Vacation 1/1 to 2/2 with a session on 3/2...');
    const c = await seed('طالب إجازة ثم حصة', {
      joinedAt: '2027-01-01',
      startDate: '2027-01-01',
      vacations: [{ id: 'v3', startDate: '2027-01-01', endDate: '2027-02-02', reason: 'إجازة' }],
    });
    await addSession(c, '2027-02-03');
    await db.recordPaymentAsync({
      userId: teacherId,
      studentId: c.studentId,
      enrollmentId: c.enrollmentId,
      groupId: c.groupId,
      amount: 1,
      paymentType: 'specific_month',
      targetMonth: 1,
      targetYear: 2027,
      paymentMethod: 'cash',
      date: '2027-01-02',
      month: 1,
      year: 2027,
    } as any);
    const cRows = rowsOf(c.enrollmentId);
    const cJan = cRows.find((r: any) => r.year === 2027 && r.month === 1)!;
    const cFeb = cRows.find((r: any) => r.year === 2027 && r.month === 2)!;
    console.log(
      `      january: status=${cJan.status} | february: status=${cFeb.status} required=${cFeb.totalRequired}`
    );
    assert.equal(cJan.status, 'vacation', 'January is entirely vacation');
    assert.equal(cFeb.totalRequired, 200, 'The session on 3/2 is charged normally (800 / 4)');
    console.log('  OK: the vacation owes nothing and the next session bills normally.');

    // -----------------------------------------------------------------------
    // CASE 4: the report names the vacation once, and carries no month ledger
    // -----------------------------------------------------------------------
    console.log('[4/7] The exported report for that student...');
    const report = buildReport({
      studentId: c.studentId,
      periodFilter: 'custom_range',
      customStartDate: '2027-01-01',
      customEndDate: '2027-02-28',
    });
    console.log(`      vacation lines: ${JSON.stringify(report.vacationLines)} | rows=${report.rows.length}`);
    assert.deepEqual(
      report.vacationLines,
      ['كان الطالب في إجازة من 1/1 لحد 2/2'],
      'The report names the vacation period once, with its dates'
    );
    assert.equal(
      formatVacationPeriodLine({ startDate: '2027-01-01', endDate: '2027-02-02' }, true),
      'The student was on vacation from 1/1 to 2/2',
      'The English line says the same thing'
    );
    assert.equal(report.rows.length, 1, 'The report still lists the session actually taken');
    assert.equal(report.rows[0].date, '2027-02-03', 'That session is the one on 3/2');
    assert.equal(
      (report.financials as any)?.months,
      undefined,
      'The report carries no month-by-month ledger'
    );

    const csv = generateAttendanceReportCSV(report);
    const vacationRow = csv
      .split('\r\n')
      .find((line) => line.startsWith('الإجازة,'));
    console.log(`      csv vacation row: ${vacationRow}`);
    assert.equal(
      vacationRow,
      'الإجازة,كان الطالب في إجازة من 1/1 لحد 2/2',
      'The CSV carries the vacation line with its dates'
    );
    assert.equal(
      csv.includes('الشهر,الحالة'),
      false,
      'The CSV has no month ledger block'
    );
    console.log('  OK: one vacation line, no month ledger.');

    // -----------------------------------------------------------------------
    // CASE 5: a vacation outside the reported period is not mentioned
    // -----------------------------------------------------------------------
    console.log('[5/7] A report for March, after the vacation...');
    const marchReport = buildReport({
      studentId: c.studentId,
      periodFilter: 'specific_month',
      selectedSpecificMonth: 3,
      selectedSpecificYear: 2027,
    });
    console.log(`      vacation lines: ${JSON.stringify(marchReport.vacationLines)}`);
    assert.deepEqual(
      marchReport.vacationLines,
      [],
      'A vacation that falls outside the reported period is not mentioned'
    );
    console.log('  OK: the line only appears when the vacation is inside the period.');

    // -----------------------------------------------------------------------
    // CASE 6: payments block - one entry per payment, date and amount and receipt
    // -----------------------------------------------------------------------
    console.log('[6/7] The payments block at the end of the report...');
    await db.recordPaymentAsync({
      userId: teacherId,
      studentId: c.studentId,
      enrollmentId: c.enrollmentId,
      groupId: c.groupId,
      amount: 400,
      paymentType: 'specific_month',
      targetMonth: 2,
      targetYear: 2027,
      paymentMethod: 'cash',
      date: '2027-02-20',
      month: 2,
      year: 2027,
      referenceNumber: 'RC-0220',
    } as any);
    await db.recordPaymentAsync({
      userId: teacherId,
      studentId: c.studentId,
      enrollmentId: c.enrollmentId,
      groupId: c.groupId,
      amount: 250,
      paymentType: 'specific_month',
      targetMonth: 3,
      targetYear: 2027,
      paymentMethod: 'cash',
      date: '2027-03-03',
      month: 3,
      year: 2027,
    } as any);
    const paidReport = buildReport({
      studentId: c.studentId,
      periodFilter: 'custom_range',
      customStartDate: '2027-02-01',
      customEndDate: '2027-03-31',
    });
    console.log(`      payments: ${JSON.stringify(paidReport.payments)}`);
    assert.deepEqual(
      paidReport.payments.map((p: any) => [p.dateLabel, p.amount, p.reference]),
      [
        ['20/2', '400 ج.م', 'RC-0220'],
        ['3/3', '250 ج.م', ''],
      ],
      'One entry per payment, in date order: date, amount, receipt reference'
    );
    const paidCsv = generateAttendanceReportCSV(paidReport);
    const paymentRows = paidCsv.split('\r\n').filter((line) => line.startsWith(','));
    console.log(`      csv payment rows: ${paymentRows.join(' | ')}`);
    assert.ok(
      paidCsv.includes('المدفوعات,التاريخ,المبلغ,الإيصال'),
      'The CSV carries the payments block with date, amount and receipt'
    );
    assert.equal(
      paymentRows.some((line) => line.includes('20/2,400 ج.م,RC-0220')),
      true,
      'The first payment is dated 20/2 with its receipt reference'
    );
    assert.equal(
      paidReport.vacationLines.length,
      1,
      'The vacation line still appears when the period covers it'
    );
    console.log('  OK: payments listed with date, amount and receipt.');

    // -----------------------------------------------------------------------
    // CASE 7: a cancelled session stays in the report, named as cancelled
    // -----------------------------------------------------------------------
    console.log('[7/7] A cancelled session in the report...');
    await db.saveSessionAsync({
      id: `ses_rv_cancelled_${c.enrollmentId}`,
      userId: teacherId,
      groupId: c.groupId,
      enrollmentId: c.enrollmentId,
      title: 'حصة ملغاة',
      date: '2027-02-10',
      dayName: 'الأربعاء',
      month: 2,
      year: 2027,
      startTime: '16:00',
      endTime: '17:00',
      status: 'cancelled',
    } as any);
    const cancelledReport = buildReport({
      studentId: c.studentId,
      periodFilter: 'custom_range',
      customStartDate: '2027-02-01',
      customEndDate: '2027-02-28',
    });
    const cancelledRow = cancelledReport.rows.find((row: any) => row.date === '2027-02-10');
    console.log(
      `      cancelled row: ${cancelledRow ? `${cancelledRow.sessionStatus}/${cancelledRow.sessionStatusLabel}` : 'missing'}`
    );
    assert.ok(cancelledRow, 'A cancelled session keeps its place in the report');
    assert.equal(cancelledRow!.sessionStatus, 'cancelled', 'It is reported as cancelled');
    assert.equal(cancelledRow!.sessionStatusLabel, 'ملغاة', 'The Arabic label is the app word for cancelled');
    console.log('  OK: the cancelled session is still there and named.');

    console.log('\n================================================================');
    console.log('REPORT VACATION SUMMARY: 7 / 7 CASES PASSED');
    console.log('================================================================');
  } finally {
    globalThis.fetch = originalFetch;
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    setWebSqlitePersistenceAdapter(null);
  }
}

runReportVacationTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Report vacation test failed:', err);
    process.exit(1);
  });
