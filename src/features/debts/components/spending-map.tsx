import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { formatCurrency } from '@/lib/finance'
import { formatMonth } from '@/lib/month-format'
import type { spendingReport } from '@/lib/spending-report'

type Group = ReturnType<typeof spendingReport>['groups'][number]
const colors = ['#b7a6f3', '#8ec5e9', '#ebbc85', '#8ad9b4', '#e6a1b3']
const sum = (groups: Group[]) => groups.reduce((n, g) => n + g.amount, 0)

export function SpendingMap({
  groups,
  currency,
  converted,
  monthKey,
}: {
  groups: Group[]
  currency: string
  converted: boolean
  monthKey: string
}) {
  const total = sum(groups)
  if (!groups.length)
    return <p className="column-empty">No confirmed spending this month.</p>
  const tiles =
    groups.length > 5
      ? [
          ...groups.slice(0, 4),
          {
            label: 'More categories',
            amount: sum(groups.slice(4)),
            entries: groups.slice(4).flatMap((g) => g.entries),
          },
        ]
      : groups
  const columns =
    tiles.length < 3
      ? [tiles]
      : [
          tiles.filter((_, i) => i === 0 || i === 2),
          tiles.filter((_, i) => i !== 0 && i !== 2),
        ]
  const short = formatMonth(monthKey).slice(0, 3)
  return (
    <div className="flex h-52 gap-1 sm:h-60">
      {columns.map((column, i) => (
        <div
          key={i}
          className="flex min-w-[38%] flex-col gap-1"
          style={{ flex: sum(column) }}
        >
          {column.map((tile) => {
            const id = tiles.indexOf(tile)
            const share = (100 * tile.amount) / total
            const amount =
              (converted ? '≈ ' : '') + formatCurrency(tile.amount, currency)
            return (
              <Dialog key={id}>
                <DialogTrigger asChild>
                  <button
                    type="button"
                    title={tile.label}
                    className="flex min-h-16 flex-col items-start justify-center rounded-[5px] px-2 sm:px-3 @container text-left text-[#111] transition-[filter] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-1"
                    style={{ flex: tile.amount, backgroundColor: colors[id] }}
                  >
                    <span className="w-full truncate text-sm font-semibold">
                      {tile.label}
                    </span>
                    <span className="flex w-full flex-wrap items-baseline justify-between gap-x-1 font-mono text-[11px] @[10rem]:text-xs">
                      <span className="max-w-full truncate">{amount}</span>
                      <span>{share < 1 ? '<1' : Math.round(share)}%</span>
                    </span>
                  </button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogTitle className="pr-10">{tile.label}</DialogTitle>
                  <DialogDescription>
                    {formatMonth(monthKey)} · {amount} · {share.toFixed(1)}%
                  </DialogDescription>
                  <ul className="mt-3 divide-y divide-border">
                    {tile.entries.map((e) => (
                      <li
                        key={e.id}
                        className="flex items-center justify-between gap-2 py-1.5 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="truncate">{e.label}</div>
                          <div className="text-muted-foreground text-xs">
                            {e.category || 'Debt installment'} · {short} {e.day}
                          </div>
                        </div>
                        <span className="font-mono text-xs">
                          {formatCurrency(e.amount, e.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </DialogContent>
              </Dialog>
            )
          })}
        </div>
      ))}
    </div>
  )
}
