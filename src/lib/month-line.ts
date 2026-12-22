import { convertCurrency } from './finance'
import type { CalendarEntry, MonthOutflow } from './month-calendar'
import type { IncomeArrival, MonthForecast } from './month-forecast'

export type MonthLinePoint = {
  day: number
  value: number
  spending: number
  estimated: boolean
  income: IncomeArrival[]
  payments: CalendarEntry[]
}

export function buildMonthLine(
  month: MonthOutflow,
  forecast: MonthForecast,
  usdPenRate: number,
): MonthLinePoint[] {
  const next = Math.min(month.today + 1, month.daysInMonth)
  const points = Array.from(
    { length: month.daysInMonth },
    (_, index): MonthLinePoint => ({
      day: index + 1,
      value: 0,
      estimated: index >= month.today,
      spending: index >= month.today ? forecast.usualDaily : 0,
      income: [],
      payments: [],
    }),
  )
  const convert = (item: { amount: number; currency: string }) =>
    convertCurrency(item.amount, item.currency, forecast.currency, usdPenRate)
  for (const arrival of forecast.arrivals) {
    const amount = convert(arrival)
    if (amount !== null)
      points[arrival.day - 1]!.income.push({
        ...arrival,
        amount,
        currency: forecast.currency,
      })
  }
  for (const entry of month.entries) {
    const amount = convert(entry)
    if (amount === null) continue
    const day = entry.status === 'due' ? Math.max(next, entry.day) : entry.day
    const point = points[day - 1]!
    if (entry.kind === 'expense') point.spending += amount
    else point.payments.push({ ...entry, amount, currency: forecast.currency })
  }
  // The forecast rounds each category once, after conversion.
  const cents = (amount: number) => Math.round(amount * 100)
  let income = 0,
    paid = 0,
    due = 0,
    spent = 0
  for (const point of points) {
    for (const arrival of point.income) income += arrival.amount
    for (const payment of point.payments) {
      if (payment.status === 'out') paid += payment.amount
      else due += payment.amount
    }
    spent += point.spending
    point.spending = cents(point.spending) / 100
    point.value =
      (cents(income) -
        cents(paid) -
        cents(due) -
        cents(spent) -
        (point.day >= next ? cents(forecast.late) : 0)) /
      100
  }
  for (const item of month.overdueFromEarlier) {
    const amount = convert(item)
    if (amount !== null)
      points[next - 1]!.payments.push({
        ...item,
        amount,
        currency: forecast.currency,
        kind: 'debt',
        day: next,
        status: 'due',
        overdue: true,
      })
  }
  return points
}

/** Round axis values that cover every point and always include zero. */
export function getAxisTicks(values: number[], target = 4): number[] {
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  const rough = (max - min) / target || 1
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].find((n) => n * power >= rough)! * power
  const first = Math.floor(min / step)
  const last = Math.max(first + 1, Math.ceil(max / step))
  return Array.from(
    { length: last - first + 1 },
    // Adding zero turns -0 into 0.
    (_, index) => (last - index) * step + 0,
  )
}
