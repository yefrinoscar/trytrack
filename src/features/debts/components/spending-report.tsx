import { SpendingMap } from './spending-map'
import { useMemo, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { categoryColorVar } from '@/lib/category-colors'
import { formatCurrency } from '@/lib/finance'
import type { MonthOutflow } from '@/lib/month-calendar'
import { formatMonth } from '@/lib/month-format'
import { spendingReport } from '@/lib/spending-report'
import type { Breakdown } from '@/lib/spending-report'

export function SpendingReport({
  month,
  currency,
  rate,
  children,
  onLeaveForecast,
}: {
  month: MonthOutflow
  currency: string
  rate: number
  children: ReactNode
  onLeaveForecast: () => void
}) {
  const [by, setBy] = useState<Breakdown>('Category')
  const [view, setView] = useState('Map')
  const [all, setAll] = useState(false)
  const { total, count, converted, excluded, peak, groups } = useMemo(
    () =>
      spendingReport(
        month,
        currency,
        rate,
        view === 'Full report' ? by : 'Category',
      ),
    [month, currency, rate, by, view],
  )
  const money = (value: number) =>
    (converted ? '≈ ' : '') + formatCurrency(value, currency)
  const short = formatMonth(month.monthKey).slice(0, 3)
  return (
    <section className="min-w-0 text-sm" aria-label="Spending breakdown">
      <header className="flex flex-wrap min-h-13 items-center justify-between gap-2 pb-2">
        <div>
          <h2 className="text-lg leading-6 font-medium">
            {formatMonth(month.monthKey).split(' ')[0]}
          </h2>
          <p className="font-mono text-xs leading-4">
            {money(total)}
            {excluded.length > 0 && (
              <span className="text-muted-foreground">
                {' '}
                · {excluded.length} excluded
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-3 sm:gap-4">
          {['Map', 'Full report', 'Forecast'].map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={view === name}
              className={
                view === name
                  ? 'touch-tall border-b-2 border-foreground py-1 text-sm font-medium'
                  : 'touch-tall border-b-2 border-transparent py-1 text-sm font-medium text-muted-foreground hover:text-foreground'
              }
              onClick={() => {
                if (view === 'Forecast' && name !== view) onLeaveForecast()
                setView(name)
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </header>
      {view === 'Forecast' && children}
      {view === 'Map' && (
        <SpendingMap
          monthKey={month.monthKey}
          currency={currency}
          converted={converted}
          groups={groups}
        />
      )}
      {view === 'Full report' && (
        <div className="grid gap-3 pt-3">
          <select
            aria-label="Group spending by"
            className="bg-muted border-border rounded-md border px-2 py-1.5 text-xs"
            value={by}
            onChange={(event) => {
              setBy(event.target.value as Breakdown)
              setAll(false)
            }}
          >
            {(['Type', 'Category', 'Merchant', 'Day'] as const).map((item) => (
              <option value={item} key={item}>
                By {item.toLowerCase()}
              </option>
            ))}
          </select>
          {peak ? (
            <>
              <div className="grid grid-cols-2 gap-3 text-xs text-muted-foreground @md:grid-cols-3">
                {[
                  [
                    `Total · ${count} ${count === 1 ? 'transaction' : 'transactions'}`,
                    total,
                  ],
                  ['Daily average', total / month.today],
                  [`Peak · ${short} ${peak[0]}`, peak[1]],
                ].map(([title, value]) => (
                  <div key={title}>
                    {title}
                    <strong className="text-foreground block font-mono text-sm">
                      {money(Number(value))}
                    </strong>
                  </div>
                ))}
              </div>
              <div key={by} className="divide-border divide-y">
                {groups.slice(0, all ? undefined : 5).map((group) => {
                  const share = total
                    ? Math.min(100, (group.amount / total) * 100)
                    : 0
                  const color =
                    by === 'Type'
                      ? (
                          {
                            'Everyday expenses': 'var(--kind-expense)',
                            'Recurring payments': 'var(--kind-fixed)',
                            'Debt installments': 'var(--kind-debt)',
                          } as Record<string, string>
                        )[group.label]
                      : by === 'Category'
                        ? `var(${categoryColorVar(group.label)})`
                        : 'var(--kind-fixed)'
                  return (
                    <details key={group.label} className="group">
                      <summary className="hover:bg-hover grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_7.5rem] items-center gap-x-2 gap-y-1.5 py-2.5 [&::-webkit-details-marker]:hidden">
                        <ChevronRight className="text-muted-foreground size-4 group-open:rotate-90" />
                        <span className="truncate">
                          {group.label}{' '}
                          <span className="text-xs text-muted-foreground">
                            · {group.entries.length}
                          </span>
                        </span>
                        <span className="font-mono text-right text-xs font-medium">
                          {money(group.amount)}
                        </span>
                        <span className="bg-muted col-start-2 h-1.5 overflow-hidden rounded-full">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: share + '%',
                              backgroundColor: color,
                            }}
                          />
                        </span>
                        <span className="text-right text-xs text-muted-foreground tabular-nums">
                          {share.toFixed(1)}%
                        </span>
                      </summary>
                      <ul className="max-h-64 overflow-auto bg-muted/50 px-2 text-xs">
                        {group.entries.map((entry) => (
                          <li
                            key={entry.id}
                            className="flex items-baseline gap-3 py-2"
                          >
                            <span className="text-muted-foreground shrink-0">
                              {short} {entry.day}
                            </span>
                            <span className="min-w-0 flex-1 wrap-anywhere">
                              {entry.label}
                            </span>
                            <span className="font-mono">
                              {formatCurrency(entry.amount, entry.currency)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )
                })}
              </div>
              {groups.length > 5 && (
                <button
                  type="button"
                  className="justify-self-start text-xs underline underline-offset-4"
                  onClick={() => setAll(!all)}
                >
                  {all ? 'Show less' : `Show all ${groups.length} groups`}
                </button>
              )}
              {converted && (
                <p className="text-muted-foreground text-xs">
                  Converted at USD 1 = PEN {rate}. Details show original
                  amounts.
                </p>
              )}
            </>
          ) : (
            <p className="text-muted-foreground">
              No confirmed spending to show yet.
            </p>
          )}
        </div>
      )}
      {view === 'Full report' && excluded.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Excluded without an exchange rate —{' '}
          {excluded
            .map(
              (item) =>
                item.label + ' ' + formatCurrency(item.amount, item.currency),
            )
            .join(', ')}
        </p>
      )}
    </section>
  )
}
