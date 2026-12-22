import { convertCurrency } from './finance'
import type { DashboardData, Expense, Income } from './finance'
import { buildMonthOutflow, sumByCurrency } from './month-calendar'
import type { MonthOutflow } from './month-calendar'

/** Days of spending the usual daily amount is based on. */
const USUAL_WINDOW_DAYS = 30
/** A purchase this many times the median one is treated as a one-off. */
const ONE_OFF_FACTOR = 8
/** Below this many purchases the median says too little to exclude anything. */
const ONE_OFF_MIN_EXPENSES = 8

export type IncomeArrival = {
  id: string
  incomeId: string
  label: string
  amount: number
  currency: string
  day: number
  received: boolean
}

export type MonthForecast = {
  currency: string
  /** At least one amount was converted, so the sums are approximate. */
  converted: boolean
  /** Amounts in a currency that cannot be converted, left out of the sums. */
  skipped: number
  arrivals: IncomeArrival[]
  nextArrival: IncomeArrival | null
  income: number
  paid: number
  due: number
  late: number
  spent: number
  spentToday: number
  usualDaily: number
  /** Purchases left out of the usual daily amount. */
  oneOffs: Expense[]
  /** Days after today until the month ends. */
  daysLeft: number
  /** Income minus every payment and what was already spent. */
  available: number
  /** Null without income or on the last day of the month. */
  perDay: number | null
  /** What the month ends with at the usual daily amount. */
  estimatedLeft: number
}

export function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`
}

/** The dates in the month on which an income arrives. */
export function getIncomeDays(income: Income, monthKey: string): number[] {
  const [year, month] = monthKey.split('-').map(Number)
  const [anchorYear, anchorMonth, anchorDay] = income.nextDate
    .slice(0, 10)
    .split('-')
    .map(Number)
  if (!anchorYear || !anchorMonth || !anchorDay) {
    return []
  }
  const daysInMonth = new Date(year, month, 0).getDate()

  if (income.frequency === 'Weekly' || income.frequency === 'Biweekly') {
    const step = income.frequency === 'Weekly' ? 7 : 14
    // UTC, so a clock change never shifts a payday.
    const anchor = Date.UTC(anchorYear, anchorMonth - 1, anchorDay) / 86_400_000
    const first = Date.UTC(year, month - 1, 1) / 86_400_000
    const offset = (((anchor - first) % step) + step) % step
    const days: number[] = []
    for (let day = offset + 1; day <= daysInMonth; day += step) {
      days.push(day)
    }
    return days
  }

  const distance = (year - anchorYear) * 12 + (month - anchorMonth)
  const every = {
    Monthly: 1,
    Quarterly: 3,
    Yearly: 12,
    'One-time': 0,
  }[income.frequency]
  const arrives = every === 0 ? distance === 0 : distance % every === 0
  return arrives ? [Math.min(anchorDay, daysInMonth)] : []
}

/** The currency everything is shown in: income first, then the most used. */
export function getForecastCurrency(data: DashboardData, month: MonthOutflow) {
  const byUse = (items: Array<{ currency: string }>) =>
    sumByCurrency(
      items.map((item) => ({
        amount: 1,
        currency: item.currency.toUpperCase(),
      })),
    )[0]?.currency

  return (
    data.incomes[0]?.currency?.toUpperCase() ??
    byUse(month.entries) ??
    byUse(data.expenses.slice(0, 50)) ??
    data.settings.currency
  )
}

export function buildMonthForecast(
  data: DashboardData,
  month: MonthOutflow,
  reference: Date = new Date(),
): MonthForecast {
  const currency = getForecastCurrency(data, month)
  const rate = data.settings.usdPenRate
  let converted = false
  let skipped = 0

  const total = (items: Array<{ amount: number; currency: string }>) =>
    round(
      items.reduce((sum, item) => {
        const amount = convertCurrency(
          item.amount,
          item.currency,
          currency,
          rate,
        )
        if (amount === null) {
          skipped += 1
          return sum
        }
        converted ||= item.currency.toUpperCase() !== currency
        return sum + amount
      }, 0),
    )

  const arrivals = data.incomes
    .flatMap((income) =>
      getIncomeDays(income, month.monthKey).map((day) => ({
        id: `${income.id}-${day}`,
        incomeId: income.id,
        label: income.name,
        amount: income.amount,
        currency: income.currency ?? data.settings.currency,
        day,
        received: day <= month.today,
      })),
    )
    .sort((left, right) => left.day - right.day)

  const payments = month.entries.filter((entry) => entry.kind !== 'expense')
  const everyday = month.entries.filter((entry) => entry.kind === 'expense')
  const todayKey = dateKey(reference)

  const income = total(arrivals)
  const paid = total(payments.filter((entry) => entry.status === 'out'))
  const due = total(payments.filter((entry) => entry.status === 'due'))
  const late = total(month.overdueFromEarlier)
  const spent = total(everyday)
  const spentToday = totalIn(
    data.expenses.filter((expense) => expense.spentAt.startsWith(todayKey)),
    currency,
    rate,
  )
  const { usualDaily, oneOffs } = getUsualDaily(data, currency, reference)
  const daysLeft = month.daysInMonth - month.today
  const available = round(income - paid - due - late - spent)

  return {
    currency,
    converted,
    skipped,
    arrivals,
    nextArrival: arrivals.find((arrival) => !arrival.received) ?? null,
    income,
    paid,
    due,
    late,
    spent,
    spentToday,
    usualDaily,
    oneOffs,
    daysLeft,
    available,
    // Rounded down, so following it never ends the month below zero.
    perDay:
      data.incomes.length && daysLeft > 0
        ? Math.max(0, Math.floor((available / daysLeft) * 100 + 1e-6) / 100)
        : null,
    estimatedLeft: round(available - usualDaily * daysLeft),
  }
}

/**
 * Average spending per day over the last 30 days. Fixed charges are left out,
 * since the month already counts them, and so are unusually large purchases.
 */
function getUsualDaily(
  data: DashboardData,
  currency: string,
  reference: Date,
): { usualDaily: number; oneOffs: Expense[] } {
  const rate = data.settings.usdPenRate
  const today = dateKey(reference)
  const start = new Date(reference)
  start.setDate(start.getDate() - (USUAL_WINDOW_DAYS - 1))
  const startKey = dateKey(start)

  // Each month knows which expenses really are a fixed charge being paid.
  const everydayIds = new Set<string>()
  const cursor = new Date(start.getFullYear(), start.getMonth() + 1, 0)
  while (
    cursor.getFullYear() * 12 + cursor.getMonth() <=
    monthIndex(reference)
  ) {
    for (const entry of buildMonthOutflow({ ...data, usdPenRate: rate }, cursor)
      .entries) {
      if (entry.kind === 'expense') {
        everydayIds.add(entry.id)
      }
    }
    cursor.setDate(1)
    cursor.setMonth(cursor.getMonth() + 2, 0)
  }

  const items = data.expenses.flatMap((expense) => {
    const day = expense.spentAt.slice(0, 10)
    const amount = convertCurrency(
      expense.amount,
      expense.currency,
      currency,
      rate,
    )
    return day >= startKey &&
      day <= today &&
      amount !== null &&
      everydayIds.has(`expense-${expense.id}`)
      ? [{ expense, amount }]
      : []
  })
  if (!items.length) {
    return { usualDaily: 0, oneOffs: [] }
  }

  const sorted = items.map((item) => item.amount).sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]!
  const isOneOff = (amount: number) =>
    items.length >= ONE_OFF_MIN_EXPENSES && amount > median * ONE_OFF_FACTOR

  // Someone who started recording last week has a shorter window.
  const firstDay = data.expenses.reduce(
    (first, expense) =>
      expense.spentAt.slice(0, 10) < first
        ? expense.spentAt.slice(0, 10)
        : first,
    today,
  )
  const from = firstDay > startKey ? firstDay : startKey
  const days =
    Math.round((Date.parse(today) - Date.parse(from)) / 86_400_000) + 1
  const sum = items.reduce(
    (acc, item) => (isOneOff(item.amount) ? acc : acc + item.amount),
    0,
  )

  return {
    usualDaily: round(sum / days),
    oneOffs: items
      .filter((item) => isOneOff(item.amount))
      .map((item) => item.expense),
  }
}

/** Months to page through, oldest first, without gaps, up to the current one. */
export function getMonths(
  data: Pick<DashboardData, 'expenses' | 'debts' | 'recurringPaymentChecks'>,
  reference: Date = new Date(),
) {
  const current = dateKey(reference).slice(0, 7)
  const first = [
    ...data.expenses.map((expense) => expense.spentAt.slice(0, 7)),
    ...data.recurringPaymentChecks.map((check) => check.month),
    ...data.debts.flatMap((debt) =>
      (debt.installmentPayments ?? []).map((item) => item.paidAt.slice(0, 7)),
    ),
  ]
    .filter((month) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    .reduce((min, month) => (month < min ? month : min), current)

  const months: string[] = []
  const cursor = new Date(Number(first.slice(0, 4)), Number(first.slice(5)) - 1)
  while (dateKey(cursor).slice(0, 7) <= current) {
    months.push(dateKey(cursor).slice(0, 7))
    cursor.setMonth(cursor.getMonth() + 1)
  }
  return months
}

/** Today in the current month, or the last day of a past one. */
export function getMonthReference(monthKey: string, now: Date = new Date()) {
  return dateKey(now).startsWith(monthKey)
    ? now
    : new Date(Number(monthKey.slice(0, 4)), Number(monthKey.slice(5)), 0)
}

export function groupByDay(expenses: Expense[]) {
  const groups = new Map<string, Expense[]>()
  for (const expense of expenses) {
    const key = expense.spentAt.slice(0, 10)
    const group = groups.get(key)
    if (group) {
      group.push(expense)
    } else {
      groups.set(key, [expense])
    }
  }
  return groups
}

function totalIn(
  items: Array<{ amount: number; currency: string }>,
  currency: string,
  rate: number,
) {
  return round(
    items.reduce(
      (sum, item) =>
        sum +
        (convertCurrency(item.amount, item.currency, currency, rate) ?? 0),
      0,
    ),
  )
}

function monthIndex(date: Date) {
  return date.getFullYear() * 12 + date.getMonth()
}

function round(value: number) {
  return Math.round(value * 100) / 100
}
