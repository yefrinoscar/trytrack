import { describe, expect, test } from 'vite-plus/test'
import { DEFAULT_USD_PEN_RATE } from '#/lib/finance'
import type { DashboardData, Expense, Income } from '#/lib/finance'
import { buildMonthOutflow } from '#/lib/month-calendar'
import {
  buildMonthForecast,
  getIncomeDays,
  getMonthReference,
  getMonths,
} from '#/lib/month-forecast'

const reference = new Date(2026, 9, 18)
const createdAt = '2026-01-01T00:00:00.000Z'

const income = (overrides: Partial<Income> = {}): Income => ({
  id: 'i1',
  name: 'Salary',
  source: '',
  amount: 2000,
  currency: 'PEN',
  frequency: 'Monthly',
  nextDate: '2026-01-15',
  createdAt,
  ...overrides,
})

const expense = (overrides: Partial<Expense> = {}): Expense => ({
  id: 'e1',
  amount: 50,
  currency: 'PEN',
  category: 'Food',
  description: 'Lunch',
  spentAt: '2026-10-18',
  createdAt,
  ...overrides,
})

const dashboard = (overrides: Partial<DashboardData> = {}): DashboardData => ({
  debts: [],
  expenses: [],
  emailExpenseImports: [],
  incomes: [],
  investments: [],
  goals: [],
  recurringPayments: [],
  recurringPaymentChecks: [],
  settings: {
    currency: 'PEN',
    usdPenRate: DEFAULT_USD_PEN_RATE,
  } as DashboardData['settings'],
  ...overrides,
})

const forecast = (data: DashboardData, date = reference) =>
  buildMonthForecast(
    data,
    buildMonthOutflow({ ...data, usdPenRate: data.settings.usdPenRate }, date),
    date,
  )

const rent = {
  id: 'r1',
  name: 'Rent',
  category: 'Home',
  amount: 700,
  currency: 'PEN',
  dueDay: 25,
  status: 'active' as const,
  startDate: '2026-01-01',
  createdAt,
}

describe('getIncomeDays', () => {
  test('moves a payday on the 31st to the end of a short month', () => {
    expect(
      getIncomeDays(income({ nextDate: '2026-01-31' }), '2026-02'),
    ).toEqual([28])
  })

  test('repeats every two weeks before and after the saved date', () => {
    expect(
      getIncomeDays(
        income({ frequency: 'Biweekly', nextDate: '2026-10-16' }),
        '2026-10',
      ),
    ).toEqual([2, 16, 30])
  })

  test('counts a one-time income only in its own month', () => {
    const once = income({ frequency: 'One-time', nextDate: '2026-10-05' })
    expect(getIncomeDays(once, '2026-10')).toEqual([5])
    expect(getIncomeDays(once, '2026-11')).toEqual([])
  })
})

describe('buildMonthForecast', () => {
  test('takes payments and spending from income and splits the rest by day', () => {
    const result = forecast(
      dashboard({
        incomes: [income()],
        recurringPayments: [rent],
        expenses: [expense()],
      }),
    )
    expect(result).toMatchObject({
      income: 2000,
      due: 700,
      spent: 50,
      spentToday: 50,
      daysLeft: 13,
      available: 1250,
      perDay: 96.15,
      estimatedLeft: 600,
    })
    expect(result.perDay! * result.daysLeft).toBeLessThanOrEqual(
      result.available,
    )
  })

  test('never suggests a negative daily amount', () => {
    const result = forecast(
      dashboard({
        incomes: [income({ amount: 100 })],
        recurringPayments: [rent],
      }),
    )
    expect(result.available).toBe(-600)
    expect(result.perDay).toBe(0)
  })

  test('has no daily amount without income or on the last day', () => {
    expect(forecast(dashboard()).perDay).toBeNull()
    expect(
      forecast(dashboard({ incomes: [income()] }), new Date(2026, 9, 31))
        .perDay,
    ).toBeNull()
  })

  test('leaves fixed charges and large one-offs out of the usual day', () => {
    const lunches = Array.from({ length: 10 }, (_, index) =>
      expense({
        id: `lunch-${index}`,
        amount: 20,
        spentAt: `2026-10-${String(index + 9).padStart(2, '0')}`,
      }),
    )
    const result = forecast(
      dashboard({
        recurringPayments: [{ ...rent, dueDay: 10 }],
        expenses: [
          ...lunches,
          expense({
            id: 'rent',
            description: 'Rent',
            amount: 700,
            spentAt: '2026-10-10',
          }),
          expense({
            id: 'shoes',
            description: 'Shoes',
            amount: 300,
            spentAt: '2026-10-12',
          }),
        ],
      }),
    )
    expect(result.usualDaily).toBe(20)
    expect(result.oneOffs.map((item) => item.id)).toEqual(['shoes'])
    expect(result.paid).toBe(700)
    expect(result.spent).toBe(500)
  })

  test('uses spending from the previous month at the start of a month', () => {
    const result = forecast(
      dashboard({
        expenses: [
          expense({ amount: 90, spentAt: '2026-09-23' }),
          expense({ id: 'e2', amount: 10, spentAt: '2026-10-02' }),
        ],
      }),
      new Date(2026, 9, 2),
    )
    expect(result.usualDaily).toBe(10)
  })

  test('converts dollars and reports what it cannot convert', () => {
    const result = forecast(
      dashboard({
        incomes: [income()],
        expenses: [
          expense({ amount: 10, currency: 'USD' }),
          expense({ id: 'e2', amount: 10, currency: 'EUR' }),
        ],
      }),
    )
    expect(result.spent).toBe(33.8)
    expect(result.converted).toBe(true)
    expect(result.skipped).toBe(1)
  })
})

test('getMonths has no gaps and ends on the current month', () => {
  expect(
    getMonths(
      dashboard({ expenses: [expense({ spentAt: '2026-08-03' })] }),
      reference,
    ),
  ).toEqual(['2026-08', '2026-09', '2026-10'])
  expect(getMonths(dashboard(), reference)).toEqual(['2026-10'])
})

test('a past month is read from its last day', () => {
  expect(getMonthReference('2026-02', reference).getDate()).toBe(28)
  expect(getMonthReference('2026-10', reference)).toBe(reference)
})
