import { formatCurrency } from './finance'
import type { CurrencyTotal } from './month-calendar'

/** "Tue, Dec 22" for a YYYY-MM-DD key. */
export function formatDay(key: string) {
  return new Date(`${key}T00:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

/** "December 2026" for a YYYY-MM key. */
export function formatMonth(monthKey: string) {
  return new Date(`${monthKey}-01T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })
}

/** "S/20.00 + $4.35", or a zero in the given currency. */
export function formatTotals(totals: CurrencyTotal[], currency: string) {
  return (totals.length ? totals : [{ currency, amount: 0 }])
    .map((row) => formatCurrency(row.amount, row.currency))
    .join(' + ')
}
