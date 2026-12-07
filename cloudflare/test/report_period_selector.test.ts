// =============================================================================
// Report period selector test
// -----------------------------------------------------------------------------
// The report can cover four kinds of period, and everything inside the report
// (the vacation line, the cancelled session, the payments block) follows the
// selected one:
//   1. one month                 (specific_month)
//   2. the whole school year     (school_year)
//   3. month X to month Y        (month_range)
//   4. an exact day-to-day range (custom_range)
//
// The app stores the school year only as a label on the teacher profile
// ("2025 - 2026"), so the window runs from 1 September of its first year to
// 31 August of its second: the Egyptian school year plus the summer after it.
// =============================================================================

import assert from 'node:assert/strict';

// Minimal storage polyfill so i18n and date helpers run under Node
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
  navigator: { onLine: true },
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
};
(globalThis as any).document = {
  addEventListener: () => {},
  removeEventListener: () => {},
  visibilityState: 'visible',
};
Object.defineProperty(globalThis, 'navigator', {
  value: { onLine: true, language: 'ar' },
  configurable: true,
  writable: true,
});

async function runPeriodTests() {
  const {
    doesDateMatchReportPeriod,
    resolveReportPeriodBounds,
    resolveSchoolYearBounds,
  } = await import('../../src/utils/reportExport');

  const base = {
    todayStr: '2026-03-10',
    currentMonth: 3,
    currentYear: 2026,
    selectedSpecificMonth: 2,
    selectedSpecificYear: 2026,
    customStartDate: '',
    customEndDate: '',
  };

  console.log('================================================================');
  console.log('REPORT PERIOD SELECTOR TESTS');
  console.log('================================================================');

  // -----------------------------------------------------------------------
  // 1. One month
  // -----------------------------------------------------------------------
  console.log('[1/5] One month (شهر محدد)...');
  {
    const opts = { ...base, periodFilter: 'specific_month' as const };
    const bounds = resolveReportPeriodBounds(opts);
    console.log(`      bounds=${bounds.startDate}..${bounds.endDate}`);
    assert.equal(bounds.startDate, '2026-02-01');
    assert.equal(bounds.endDate, '2026-02-28');
    assert.equal(doesDateMatchReportPeriod('2026-02-14', 2, 2026, opts), true);
    assert.equal(doesDateMatchReportPeriod('2026-03-01', 3, 2026, opts), false);
    console.log('  OK: February only.');
  }

  // -----------------------------------------------------------------------
  // 2. The whole school year
  // -----------------------------------------------------------------------
  console.log('[2/5] The whole school year (العام الدراسي)...');
  {
    const opts = { ...base, periodFilter: 'school_year' as const, academicYear: '2025 - 2026' };
    const bounds = resolveReportPeriodBounds(opts);
    console.log(`      bounds=${bounds.startDate}..${bounds.endDate}`);
    assert.equal(bounds.startDate, '2025-09-01', 'The school year starts on 1 September');
    assert.equal(bounds.endDate, '2026-08-31', 'and ends on 31 August, after the summer');
    assert.equal(doesDateMatchReportPeriod('2025-08-20', 8, 2025, opts), false, 'Before the year');
    assert.equal(doesDateMatchReportPeriod('2025-09-01', 9, 2025, opts), true, 'First day');
    assert.equal(doesDateMatchReportPeriod('2026-02-10', 2, 2026, opts), true, 'Mid-year');
    assert.equal(doesDateMatchReportPeriod('2026-08-31', 8, 2026, opts), true, 'Last day');
    assert.equal(doesDateMatchReportPeriod('2026-09-01', 9, 2026, opts), false, 'Next year');

    const derived = resolveSchoolYearBounds(undefined, { currentMonth: 3, currentYear: 2026 });
    console.log(`      derived without a label=${derived.startDate}..${derived.endDate}`);
    assert.equal(derived.startDate, '2025-09-01', 'Without a label, March 2026 belongs to 2025 - 2026');
    const derivedSept = resolveSchoolYearBounds(undefined, { currentMonth: 9, currentYear: 2026 });
    assert.equal(derivedSept.startDate, '2026-09-01', 'September starts the new year');
    console.log('  OK: September to August, taken from the teacher profile label.');
  }

  // -----------------------------------------------------------------------
  // 3. From month X to month Y
  // -----------------------------------------------------------------------
  console.log('[3/5] February to April (من شهر إلى شهر)...');
  {
    const opts = {
      ...base,
      periodFilter: 'month_range' as const,
      monthRangeStartMonth: 2,
      monthRangeStartYear: 2026,
      monthRangeEndMonth: 4,
      monthRangeEndYear: 2026,
    };
    const bounds = resolveReportPeriodBounds(opts);
    console.log(`      bounds=${bounds.startDate}..${bounds.endDate}`);
    assert.equal(bounds.startDate, '2026-02-01');
    assert.equal(bounds.endDate, '2026-04-30');
    assert.equal(doesDateMatchReportPeriod('2026-01-31', 1, 2026, opts), false);
    assert.equal(doesDateMatchReportPeriod('2026-02-01', 2, 2026, opts), true);
    assert.equal(doesDateMatchReportPeriod('2026-03-15', 3, 2026, opts), true);
    assert.equal(doesDateMatchReportPeriod('2026-04-30', 4, 2026, opts), true);
    assert.equal(doesDateMatchReportPeriod('2026-05-01', 5, 2026, opts), false);

    const reversed = resolveReportPeriodBounds({
      ...opts,
      monthRangeStartMonth: 4,
      monthRangeEndMonth: 2,
    });
    assert.deepEqual(reversed, bounds, 'Choosing April to February gives the same span');
    console.log('  OK: the two months and everything between them.');
  }

  // -----------------------------------------------------------------------
  // 4. An exact day-to-day range
  // -----------------------------------------------------------------------
  console.log('[4/5] An exact day-to-day range (فترة مخصصة)...');
  {
    const opts = {
      ...base,
      periodFilter: 'custom_range' as const,
      customStartDate: '2026-03-05',
      customEndDate: '2026-03-09',
    };
    const bounds = resolveReportPeriodBounds(opts);
    console.log(`      bounds=${bounds.startDate}..${bounds.endDate}`);
    assert.equal(bounds.startDate, '2026-03-05');
    assert.equal(bounds.endDate, '2026-03-09');
    assert.equal(doesDateMatchReportPeriod('2026-03-04', 3, 2026, opts), false);
    assert.equal(doesDateMatchReportPeriod('2026-03-05', 3, 2026, opts), true);
    assert.equal(doesDateMatchReportPeriod('2026-03-09', 3, 2026, opts), true);
    assert.equal(doesDateMatchReportPeriod('2026-03-10', 3, 2026, opts), false);
    console.log('  OK: exactly those days.');
  }

  // -----------------------------------------------------------------------
  // 5. The existing quick periods still behave
  // -----------------------------------------------------------------------
  console.log('[5/5] The quick periods are unchanged...');
  {
    const today = { ...base, periodFilter: 'today' as const };
    assert.equal(doesDateMatchReportPeriod('2026-03-10', 3, 2026, today), true);
    assert.equal(doesDateMatchReportPeriod('2026-03-09', 3, 2026, today), false);

    const lastMonth = { ...base, periodFilter: 'last_month' as const };
    assert.equal(doesDateMatchReportPeriod('2026-02-20', 2, 2026, lastMonth), true);
    assert.equal(doesDateMatchReportPeriod('2026-03-01', 3, 2026, lastMonth), false);

    const allTime = { ...base, periodFilter: 'all_time' as const };
    assert.deepEqual(resolveReportPeriodBounds(allTime), {}, 'All time has no bounds');
    assert.equal(doesDateMatchReportPeriod('2020-01-01', 1, 2020, allTime), true);
    console.log('  OK: today, last month and all time still match as before.');
  }

  console.log('\n================================================================');
  console.log('PERIOD SELECTOR SUMMARY: 5 / 5 CASES PASSED');
  console.log('================================================================');
}

runPeriodTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Period selector test failed:', err);
    process.exit(1);
  });
