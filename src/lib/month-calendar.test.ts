import { spendingReport } from './spending-report'
import { describe, expect, test } from 'vite-plus/test'
import { buildMonthOutflow, sumByCurrency } from '#/lib/month-calendar'
import type {
  Debt,
  EmailExpenseImport,
  Expense,
  RecurringPayment,
} from '#/lib/finance'

const reference = new Date(2026, 11, 21) // Monday 21 Dec 2026
const createdAt = '2026-01-01T00:00:00.000Z'

const expense = (overrides: Partial<Expense> = {}): Expense => ({
  id: 'e1',
  amount: 86,
  currency: 'PEN',
  category: 'Food',
  description: 'Cena',
  spentAt: '2026-12-19',
  createdAt,
  ...overrides,
})

const fixed = (
  overrides: Partial<RecurringPayment> = {},
): RecurringPayment => ({
  id: 'r1',
  name: 'Netflix',
  category: 'Subscription',
  amount: 44.9,
  currency: 'PEN',
  dueDay: 8,
  status: 'active',
  startDate: '2026-01-01',
  createdAt,
  ...overrides,
})

const debt = (overrides: Partial<Debt> = {}): Debt => ({
  id: 'd1',
  name: 'Laptop',
  lender: 'Tienda',
  type: 'Other',
  currency: 'PEN',
  balance: 1225,
  rate: 0,
  payments: 12,
  remainingInstallments: 5,
  dueDate: '2026-12-28',
  status: 'active',
  createdAt,
  ...overrides,
})

const imported = (
  overrides: Partial<EmailExpenseImport> = {},
): EmailExpenseImport => ({
  id: 'i1',
  emailId: 'm1',
  to: [],
  merchant: 'NETFLIX.COM',
  amount: 44.9,
  currency: 'PEN',
  spentAt: '2026-12-09',
  status: 'pending',
  createdAt,
  updatedAt: createdAt,
  ...overrides,
})

const build = (
  input: Partial<Parameters<typeof buildMonthOutflow>[0]>,
  date = reference,
) =>
  buildMonthOutflow(
    {
      debts: [],
      expenses: [],
      emailExpenseImports: [],
      recurringPayments: [],
      recurringPaymentChecks: [],
      usdPenRate: 3.38,
      ...input,
    },
    date,
  )

describe('buildMonthOutflow', () => {
  test('lays the month out from Monday', () => {
    const month = build({})
    // 1 Dec 2026 is a Tuesday.
    expect(month.leadingBlanks).toBe(1)
    expect(month.daysInMonth).toBe(31)
    expect(month.today).toBe(21)
    // 1 Nov 2026 is a Sunday.
    expect(build({}, new Date(2026, 10, 3)).leadingBlanks).toBe(6)
  })

  test('counts a fixed charge once when its expense was recorded', () => {
    const { entries } = build({
      recurringPayments: [fixed()],
      expenses: [
        expense({
          description: 'NETFLIX.COM',
          amount: 44.9,
          spentAt: '2026-12-09',
        }),
      ],
    })

    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      kind: 'fixed',
      status: 'out',
      day: 9,
      amount: 44.9,
    })
  })

  test('never counts an email payment before it is confirmed', () => {
    const month = build({
      recurringPayments: [fixed()],
      emailExpenseImports: [
        imported(),
        imported({ id: 'i2', status: 'confirmed' }),
        imported({ id: 'i3', spentAt: '2026-11-30' }),
      ],
    })

    expect(month.entries).toMatchObject([{ kind: 'fixed', status: 'due' }])
    expect(month.unconfirmed).toEqual([{ amount: 44.9, currency: 'PEN' }])
  })

  test('one expense settles only one of two identical charges', () => {
    const { entries } = build({
      recurringPayments: [fixed(), fixed({ id: 'r2' })],
      expenses: [expense({ description: 'Netflix', amount: 44.9 })],
    })

    expect(entries.map((entry) => entry.status).sort()).toEqual(['due', 'out'])
  })

  test('keeps an unpaid past charge as due and overdue', () => {
    const { entries } = build({ recurringPayments: [fixed()] })
    expect(entries[0]).toMatchObject({ status: 'due', overdue: true, day: 8 })
  })

  test('a manual mark moves a charge to paid', () => {
    const { entries } = build({
      recurringPayments: [fixed()],
      recurringPaymentChecks: [
        {
          id: 'c1',
          recurringPaymentId: 'r1',
          month: '2026-12',
          amount: 44.9,
          paidAt: '2026-12-10',
        },
      ],
    })
    expect(entries[0]).toMatchObject({ status: 'out', overdue: false, day: 10 })
  })

  test('shows the installment paid this month, not the one due next month', () => {
    const { entries } = build({
      debts: [
        debt({
          dueDate: '2027-01-15',
          installmentPayments: [
            {
              id: 'p1',
              planVersion: 1,
              installmentNumber: 7,
              amountPaid: 245,
              paidAt: '2026-12-15',
              createdAt,
            },
          ],
        }),
      ],
    })

    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ status: 'out', day: 15, amount: 245 })
  })

  test('reports installments late from earlier months separately', () => {
    const month = build({ debts: [debt({ dueDate: '2026-11-15' })] })
    expect(month.entries).toHaveLength(0)
    expect(month.overdueFromEarlier).toMatchObject([
      { label: 'Laptop', amount: 245 },
    ])
  })

  test('clamps day 31 and skips inactive or ended charges', () => {
    const { entries } = build(
      {
        recurringPayments: [
          fixed({ dueDay: 31 }),
          fixed({ id: 'r2', status: 'paused' }),
          fixed({ id: 'r3', endDate: '2026-10-01' }),
          fixed({ id: 'r4', startDate: '2026-12-01' }),
        ],
      },
      new Date(2026, 10, 3),
    )
    expect(entries.map((entry) => entry.day)).toEqual([30])
  })
})

test('sumByCurrency never adds S/ to $', () => {
  expect(
    sumByCurrency([
      { amount: 0.1, currency: 'PEN' },
      { amount: 0.2, currency: 'PEN' },
      { amount: 100, currency: 'USD' },
    ]),
  ).toEqual([
    { currency: 'USD', amount: 100 },
    { currency: 'PEN', amount: 0.3 },
  ])
})

describe('December spending report', () => {
  test('counts a matched payment once and excludes unpaid, future and unconfirmed charges', () => {
    const month = build({
      recurringPayments: [fixed()],
      debts: [debt()],
      emailExpenseImports: [imported()],
      expenses: [
        expense({
          description: 'NETFLIX.COM',
          amount: 44.9,
          spentAt: '2026-12-09',
        }),
        expense({ id: 'e2', amount: 10, currency: 'USD', merchant: 'Cafe' }),
        expense({ id: 'e3', spentAt: '2026-12-31' }),
        expense({ id: 'e4', spentAt: '2026-11-30' }),
      ],
    })
    const report = spendingReport(month, 'PEN', 3.38, 'Type')
    expect(report).toMatchObject({
      total: 78.7,
      count: 2,
      peak: [9, 44.9],
      converted: true,
      groups: [
        { label: 'Recurring payments', amount: 44.9 },
        { label: 'Everyday expenses', amount: 33.8 },
      ],
    })
    expect(
      spendingReport(month, 'PEN', 3.38, 'Category').groups.map((g) => g.label),
    ).toEqual(['Subscription', 'Food'])
    expect(spendingReport(month, 'PEN', 3.38, 'Merchant').groups[1].label).toBe(
      'Cafe',
    )
  })
  test('groups a paid installment with same-day spending and flags missing exchange rates', () => {
    const month = build({
      debts: [
        debt({
          installmentPayments: [
            {
              id: 'p1',
              planVersion: 1,
              installmentNumber: 1,
              amountPaid: 100,
              paidAt: '2026-12-19',
              createdAt,
            },
          ],
        }),
      ],
      expenses: [expense(), expense({ id: 'e2', currency: 'USD' })],
    })
    const report = spendingReport(month, 'PEN', 0, 'Day')
    expect(report).toMatchObject({
      total: 186,
      count: 2,
      peak: [19, 186],
      groups: [{ amount: 186 }],
      excluded: [{ currency: 'USD' }],
    })
  })
})

test('cancelling keeps paid months without duplicating imported charges or scheduling new ones', () => {
  const recurringPayments = [fixed({ status: 'cancelled' })]
  const recurringPaymentChecks = [
    {
      id: 'c1',
      recurringPaymentId: 'r1',
      month: '2026-12',
      amount: 44.9,
      paidAt: '2026-12-08',
    },
  ]
  const history = { recurringPayments, recurringPaymentChecks }
  expect(build(history).entries).toMatchObject([
    { status: 'out', amount: 44.9, day: 8 },
  ])
  expect(
    build({
      ...history,
      expenses: [
        expense({
          description: 'NETFLIX.COM',
          amount: 44.9,
          spentAt: '2026-12-09',
        }),
      ],
    }).entries,
  ).toMatchObject([{ status: 'out', amount: 44.9, day: 9 }])
  expect(build(history, new Date(2027, 0, 10)).entries).toHaveLength(0)
})
