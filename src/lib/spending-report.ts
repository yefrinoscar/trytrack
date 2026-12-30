import { convertCurrency } from './finance'
import type { CalendarEntry, MonthOutflow } from './month-calendar'
import { formatDay } from './month-format'

const kinds = {
  expense: 'Everyday expenses',
  fixed: 'Recurring payments',
  debt: 'Debt installments',
}
export type Breakdown = 'Type' | 'Category' | 'Merchant' | 'Day'

export function spendingReport(
  month: MonthOutflow,
  currency: string,
  rate: number,
  by: Breakdown,
) {
  const groups = new Map<
    string,
    { label: string; amount: number; entries: CalendarEntry[] }
  >()
  const days = new Map<number, number>()
  const excluded: CalendarEntry[] = []
  let everyday = 0,
    payments = 0,
    count = 0
  let converted = false
  for (const entry of month.entries) {
    if (entry.status !== 'out' || entry.day > month.today) continue
    const amount = convertCurrency(entry.amount, entry.currency, currency, rate)
    if (amount === null) {
      excluded.push(entry)
      continue
    }
    converted ||= entry.currency !== currency
    count++
    if (entry.kind === 'expense') everyday += amount
    else payments += amount
    days.set(entry.day, (days.get(entry.day) ?? 0) + amount)
    let label = kinds[entry.kind]
    if (by === 'Category' && entry.kind !== 'debt')
      label = entry.category?.trim() || 'Uncategorized'
    if (by === 'Merchant') label = entry.merchant?.trim() || entry.label
    if (by === 'Day')
      label = formatDay(
        month.monthKey + '-' + String(entry.day).padStart(2, '0'),
      )
    const key = label.toLowerCase()
    const group = groups.get(key) ?? { label, amount: 0, entries: [] }
    group.amount += amount
    group.entries.push(entry)
    groups.set(key, group)
  }
  // Keep the same two rounding boundaries as the balance chart.
  const total = (Math.round(everyday * 100) + Math.round(payments * 100)) / 100
  const peak = [...days].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]
  return {
    total,
    count,
    converted,
    excluded,
    peak,
    groups: [...groups.values()].sort((a, b) => b.amount - a.amount),
  }
}
