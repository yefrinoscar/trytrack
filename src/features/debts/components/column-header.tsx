import type { ReactNode } from 'react'
import { convertCurrency, formatCurrency } from '@/lib/finance'
import type { CurrencyTotal } from '@/lib/month-calendar'

/**
 * Top of every column: title and its control on one line, then what the column
 * adds up to on the next. Two currencies share that line, so the columns keep
 * the same header height.
 */
export function ColumnHeader({
  title,
  totals,
  period,
  defaultCurrency,
  usdPenRate,
  children,
}: {
  title: string
  totals: CurrencyTotal[]
  /** Reads after the amount, e.g. "per month". */
  period: string
  /** Currency of the zero shown when there is nothing to add up. */
  defaultCurrency: string
  /** PEN per USD, used to show the equivalent in the other currency. */
  usdPenRate: number
  /** The control on the right of the title. */
  children: ReactNode
}) {
  const shown = totals.length
    ? totals
    : [{ currency: defaultCurrency, amount: 0 }]
  const only = shown.length === 1 && shown[0].amount > 0 ? shown[0] : null
  const target =
    only?.currency === 'USD' ? 'PEN' : only?.currency === 'PEN' ? 'USD' : null
  const converted =
    only && target
      ? convertCurrency(only.amount, only.currency, target, usdPenRate)
      : null

  return (
    <div className="pb-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-medium tracking-tight">{title}</h2>
        {children}
      </div>
      <p className="text-muted-foreground mt-1 text-sm">
        {shown.map(({ currency, amount }, index) => (
          <span key={currency}>
            {index ? ' + ' : ''}
            <span className="text-foreground font-mono whitespace-nowrap">
              {formatCurrency(amount, currency)}
            </span>
          </span>
        ))}{' '}
        <span className="whitespace-nowrap">
          {period}
          {converted !== null && target ? ',' : ''}
        </span>
        {converted !== null && target ? (
          <span className="whitespace-nowrap">
            {' '}
            about {formatCurrency(converted, target)}
          </span>
        ) : null}
      </p>
    </div>
  )
}

/** The button that adds an item to the column. */
export function ColumnHeaderButton({
  children,
  onClick,
}: {
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      className="touch-tall border-border-strong hover:bg-hover inline-flex h-8 shrink-0 items-center rounded-sm border px-3 text-sm font-medium"
      type="button"
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/** One quiet line above a group of rows, with an optional control. */
export function ColumnGroupHeading({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <div className="column-inset flex h-8 items-center justify-between gap-3">
      <h3 className="text-muted-foreground truncate text-xs">{title}</h3>
      {children}
    </div>
  )
}
