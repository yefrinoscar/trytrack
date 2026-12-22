import { convertCurrency, formatCurrency } from '@/lib/finance'
import type { CurrencyTotal } from '@/lib/month-calendar'

/** Column title, what it costs per month, and the button that adds an item. */
export function ColumnHeader({
  title,
  perMonth,
  usdPenRate,
  actionLabel,
  onAction,
}: {
  title: string
  perMonth: CurrencyTotal[]
  /** PEN per USD, used to show the equivalent in the other currency. */
  usdPenRate: number
  actionLabel: string
  onAction: () => void
}) {
  return (
    <div className="pb-3">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-medium tracking-tight">{title}</h2>
        <button
          className="touch-tall border-border-strong hover:bg-hover inline-flex h-8 shrink-0 items-center rounded-sm border px-3 text-sm font-medium"
          type="button"
          onClick={onAction}
        >
          {actionLabel}
        </button>
      </div>
      {perMonth.map(({ currency, amount }) => {
        const target =
          currency === 'USD' ? 'PEN' : currency === 'PEN' ? 'USD' : null
        const converted = target
          ? convertCurrency(amount, currency, target, usdPenRate)
          : null
        return (
          <p key={currency} className="text-muted-foreground mt-1 text-sm">
            <span className="text-foreground font-mono">
              {formatCurrency(amount, currency)}
            </span>{' '}
            per month
            {converted !== null && target
              ? `, about ${formatCurrency(converted, target)}`
              : ''}
          </p>
        )
      })}
    </div>
  )
}
