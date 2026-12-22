import { expect, test } from 'vite-plus/test'
import type { DashboardData } from './finance'
import type { MonthOutflow } from './month-calendar'
import { buildMonthForecast } from './month-forecast'
import { buildMonthLine, getAxisTicks } from './month-line'

test.each([
  [15, true],
  [31, true],
  [15, false],
] as const)('day %i, income %s', (today, hasIncome) => {
  const data: DashboardData = {
    debts: [],
    expenses: [
      {
        id: 'a',
        amount: 2,
        currency: 'USD',
        category: 'Food',
        description: 'Lunch',
        spentAt: '2026-12-01',
        createdAt: '',
      },
    ],
    emailExpenseImports: [],
    investments: [],
    goals: [],
    recurringPayments: [],
    recurringPaymentChecks: [],
    settings: { currency: 'PEN', usdPenRate: 4 } as DashboardData['settings'],
    incomes: hasIncome
      ? [
          {
            id: 'i',
            name: 'Pay',
            amount: 200,
            currency: 'PEN',
            frequency: 'Monthly',
            nextDate: '2026-12-20',
            source: '',
            createdAt: '',
          },
        ]
      : [],
  }
  const entry = {
    id: 'bill',
    label: 'Bill',
    day: 3,
    amount: 10,
    currency: 'USD',
    kind: 'fixed',
    status: 'due',
    overdue: true,
  } as const
  const month: MonthOutflow = {
    monthKey: '2026-12',
    daysInMonth: 31,
    today,
    leadingBlanks: 1,
    unconfirmed: [],
    entries: [
      entry,
      { ...entry, id: 'today', day: today, overdue: false },
      { ...entry, id: 'other', currency: 'EUR' },
      { ...entry, id: 'a', day: 1, kind: 'expense', status: 'out', amount: 2 },
      { ...entry, id: 'paid', currency: 'PEN', status: 'out' },
    ],
    overdueFromEarlier: [
      {
        id: 'old',
        label: 'Old',
        dueDate: '2026-11-01',
        currency: 'USD',
        amount: 5,
      },
    ],
  }
  const forecast = buildMonthForecast(data, month, new Date(2026, 11, today))
  const line = buildMonthLine(month, forecast, 4)
  expect(line).toHaveLength(31)
  expect(line[0]?.value).toBe(hasIncome ? -8 : -2)
  expect(line[2]?.value).toBe(hasIncome ? -18 : -4.5)
  expect(line[Math.min(today, 30)]?.payments).toHaveLength(3)
  if (today === 15) {
    expect(line[14]?.value).toBe(hasIncome ? -18 : -4.5)
    expect(line[15]?.value).toBeCloseTo(
      (hasIncome ? -118 : -29.5) - forecast.usualDaily,
      2,
    )
    expect(line[15]?.spending).toBe(forecast.usualDaily)
    expect(line[15]?.estimated).toBe(true)
  }
  expect(line[19]?.income).toHaveLength(hasIncome ? 1 : 0)
  expect(line.at(-1)?.value).toBeCloseTo(forecast.estimatedLeft, 2)
})

test('axis ticks are round, cover the values and include zero', () => {
  expect(getAxisTicks([-2950, -300])).toEqual([0, -1000, -2000, -3000])
  expect(getAxisTicks([-1700, 480])).toEqual([1000, 0, -1000, -2000])
  expect(getAxisTicks([])).toEqual([1, 0])
})
