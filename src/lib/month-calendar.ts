import { parseExpenseDescription } from './expense-description'
import { getDebtPlannedPayment } from './finance'
import type {
  Debt,
  EmailExpenseImport,
  Expense,
  RecurringPayment,
  RecurringPaymentCheck,
} from './finance'
import { detectRecurringMatches, findRecurringMatch } from './recurring-match'

/**
 * One month of money leaving the account, day by day: debt installments, fixed
 * (recurring) charges and everyday expenses.
 *
 * Every entry is either `out` (it was really paid or spent) or `due` (still to
 * be paid). A due date in the past does not make something paid, so late items
 * stay `due` and are flagged as overdue.
 */
export type OutflowKind = 'debt' | 'fixed' | 'expense'

export type CalendarEntry = {
  id: string
  kind: OutflowKind
  category?: string
  merchant?: string
  label: string
  amount: number
  currency: string
  /** Day of the month, 1-31. */
  day: number
  status: 'out' | 'due'
  overdue: boolean
}

export type CurrencyTotal = { currency: string; amount: number }

export type MonthOutflow = {
  /** YYYY-MM. */
  monthKey: string
  today: number
  daysInMonth: number
  /** Empty cells before day 1 in a week that starts on Monday. */
  leadingBlanks: number
  entries: CalendarEntry[]
  /**
   * Payments read from bank emails this month that nobody confirmed yet. They
   * never count as spending until the person confirms them.
   */
  unconfirmed: Array<{ amount: number; currency: string }>
  /** Installments that were due before this month and are still unpaid. */
  overdueFromEarlier: Array<{
    id: string
    label: string
    amount: number
    currency: string
    dueDate: string
  }>
}

export function buildMonthOutflow(
  {
    debts,
    expenses,
    emailExpenseImports,
    recurringPayments,
    recurringPaymentChecks,
    usdPenRate,
  }: {
    debts: Debt[]
    expenses: Expense[]
    emailExpenseImports: EmailExpenseImport[]
    recurringPayments: RecurringPayment[]
    recurringPaymentChecks: RecurringPaymentCheck[]
    usdPenRate: number
  },
  reference: Date = new Date(),
): MonthOutflow {
  const year = reference.getFullYear()
  const month = reference.getMonth()
  const today = reference.getDate()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`
  const entries: CalendarEntry[] = []
  const overdueFromEarlier: MonthOutflow['overdueFromEarlier'] = []

  const add = (entry: Omit<CalendarEntry, 'overdue'>) => {
    if (
      !Number.isFinite(entry.amount) ||
      entry.amount <= 0 ||
      !(entry.day >= 1 && entry.day <= daysInMonth)
    ) {
      return
    }
    entries.push({
      ...entry,
      currency: entry.currency.toUpperCase(),
      overdue: entry.status === 'due' && entry.day < today,
    })
  }

  for (const debt of debts) {
    for (const payment of debt.installmentPayments ?? []) {
      if (payment.paidAt.startsWith(monthKey)) {
        add({
          id: `debt-payment-${payment.id}`,
          kind: 'debt',
          label: debt.name,
          amount: payment.amountPaid,
          currency: debt.currency,
          day: dayOf(payment.paidAt),
          status: 'out',
        })
      }
    }

    if (debt.status === 'closed' || debt.balance <= 0) {
      continue
    }

    const amount = Math.min(debt.balance, getDebtPlannedPayment(debt))
    if (debt.dueDate.startsWith(monthKey)) {
      add({
        id: `debt-due-${debt.id}`,
        kind: 'debt',
        label: debt.name,
        amount,
        currency: debt.currency,
        day: dayOf(debt.dueDate),
        status: 'due',
      })
    } else if (debt.dueDate && debt.dueDate < monthKey) {
      overdueFromEarlier.push({
        id: debt.id,
        label: debt.name,
        amount,
        currency: debt.currency.toUpperCase(),
        dueDate: debt.dueDate,
      })
    }
  }

  const matches = detectRecurringMatches(
    recurringPayments,
    expenses,
    monthKey,
    usdPenRate,
  )
  const checks = new Map(
    recurringPaymentChecks
      .filter((check) => check.month === monthKey)
      .map((check) => [check.recurringPaymentId, check]),
  )
  /** Expenses that settle a fixed charge, so they are not listed twice. */
  const claimed = new Set<string>()

  for (const payment of recurringPayments) {
    const check = checks.get(payment.id)
    // A cancelled schedule stops future charges, but its paid months still count.
    const archived = payment.status === 'cancelled' && !!check
    if (payment.status !== 'active' && !archived) {
      continue
    }

    const day = Math.min(Math.max(Math.round(payment.dueDay), 1), daysInMonth)
    const dueDate = `${monthKey}-${String(day).padStart(2, '0')}`
    if (
      dueDate < payment.startDate ||
      (payment.endDate && dueDate > payment.endDate)
    ) {
      continue
    }

    const base = {
      id: `fixed-${payment.id}`,
      kind: 'fixed' as const,
      label: payment.name,
      category: payment.category,
    }
    const matched = archived
      ? findRecurringMatch(payment, expenses, monthKey, usdPenRate)?.expense
      : matches.get(payment.id)?.expense

    if (matched && !claimed.has(matched.id)) {
      claimed.add(matched.id)
      add({
        ...base,
        merchant: matched.merchant,
        amount: matched.amount,
        currency: matched.currency,
        day: dayOf(matched.spentAt),
        status: 'out',
      })
    } else if (check) {
      add({
        ...base,
        amount: check.amount || payment.amount,
        currency: payment.currency,
        day: check.paidAt.startsWith(monthKey) ? dayOf(check.paidAt) : day,
        status: 'out',
      })
    } else {
      add({
        ...base,
        amount: payment.amount,
        currency: payment.currency,
        day,
        status: 'due',
      })
    }
  }

  for (const expense of expenses) {
    if (expense.spentAt.startsWith(monthKey) && !claimed.has(expense.id)) {
      add({
        id: `expense-${expense.id}`,
        kind: 'expense',
        category: expense.category,
        merchant: expense.merchant,
        label: parseExpenseDescription(expense.description).title,
        amount: expense.amount,
        currency: expense.currency,
        day: dayOf(expense.spentAt),
        status: 'out',
      })
    }
  }

  const unconfirmed = emailExpenseImports.flatMap((item) =>
    item.status === 'pending' &&
    typeof item.amount === 'number' &&
    item.currency &&
    item.spentAt?.startsWith(monthKey)
      ? [{ amount: item.amount, currency: item.currency.toUpperCase() }]
      : [],
  )

  return {
    monthKey,
    unconfirmed,
    today,
    daysInMonth,
    leadingBlanks: (new Date(year, month, 1).getDay() + 6) % 7,
    entries: entries.sort(
      (left, right) => left.day - right.day || right.amount - left.amount,
    ),
    overdueFromEarlier,
  }
}

/** Totals per currency, biggest first. S/ and $ are never added together. */
export function sumByCurrency(
  items: Array<{ amount: number; currency: string }>,
): CurrencyTotal[] {
  const totals = new Map<string, number>()
  for (const item of items) {
    totals.set(item.currency, (totals.get(item.currency) ?? 0) + item.amount)
  }
  return Array.from(totals, ([currency, amount]) => ({
    currency,
    amount: Math.round(amount * 100) / 100,
  })).sort((left, right) => right.amount - left.amount)
}

function dayOf(date: string) {
  return Number(date.slice(8, 10))
}
