import type { CalendarEntry, OutflowKind } from '@/lib/month-calendar'
import { cn } from '@/lib/utils'

export type KindFilter = OutflowKind | 'all'

export const KIND_COLOR: Record<OutflowKind, string> = {
  debt: 'text-kind-debt',
  fixed: 'text-kind-fixed',
  expense: 'text-kind-expense',
}

const KINDS: KindFilter[] = ['all', 'debt', 'fixed', 'expense']
/** Entries drawn in one cell before the rest collapse into "+n". */
const MAX_PER_DAY = 2

/** Filled when the money already left, outlined while it is still due. */
export function StatusMark({ status }: { status: CalendarEntry['status'] }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-2 shrink-0 rounded-[2px] border border-current',
        status === 'out' && 'bg-current',
      )}
    />
  )
}

export function KindFilterBar({
  labels,
  groupLabel,
  value,
  onChange,
}: {
  labels: Record<KindFilter, string>
  groupLabel: string
  value: KindFilter
  onChange: (value: KindFilter) => void
}) {
  return (
    <div
      aria-label={groupLabel}
      className="flex flex-wrap gap-1.5"
      role="group"
    >
      {KINDS.map((kind) => (
        <button
          key={kind}
          aria-pressed={value === kind}
          className={cn(
            'touch-tall inline-flex h-8 items-center gap-2 rounded-sm border px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-foreground',
            value === kind
              ? 'border-border-strong bg-hover text-foreground'
              : 'border-border text-muted-foreground hover:text-foreground',
          )}
          type="button"
          onClick={() => onChange(kind)}
        >
          {kind === 'all' ? null : (
            <span
              aria-hidden="true"
              className={cn(
                'size-2 rounded-[2px] bg-current',
                KIND_COLOR[kind],
              )}
            />
          )}
          {labels[kind]}
        </button>
      ))}
    </div>
  )
}

function formatCell(entry: CalendarEntry, primaryCurrency: string) {
  const digits = Number.isInteger(entry.amount) ? 0 : 2
  const format = (fractionDigits: number) =>
    new Intl.NumberFormat('en-US', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(entry.amount)
  // Only the odd one out carries its currency, the caption names the main one.
  const prefix =
    entry.currency === primaryCurrency
      ? ''
      : entry.currency === 'USD'
        ? '$'
        : entry.currency === 'PEN'
          ? 'S/'
          : `${entry.currency} `
  return { full: prefix + format(digits), short: prefix + format(0) }
}

/** The month as a hairline grid. Shared by the landing page and the app. */
export function MonthGrid({
  entries,
  daysInMonth,
  leadingBlanks,
  today,
  filter,
  primaryCurrency,
  weekdays,
  todayLabel,
  selectedDay,
  onSelectDay,
  describeDay,
}: {
  entries: CalendarEntry[]
  daysInMonth: number
  leadingBlanks: number
  today: number
  filter: KindFilter
  primaryCurrency: string
  /** Monday first. */
  weekdays: readonly string[]
  todayLabel: string
  selectedDay?: number | null
  onSelectDay?: (day: number) => void
  describeDay?: (day: number, entries: CalendarEntry[]) => string
}) {
  const trailingBlanks = (7 - ((leadingBlanks + daysInMonth) % 7)) % 7
  const cellClass = 'min-w-0 border-r border-b border-border'

  return (
    <div className="grid grid-cols-7 border-t border-l border-border">
      {weekdays.map((weekday) => (
        <div
          key={weekday}
          className={cn(
            cellClass,
            'text-muted-foreground px-1.5 py-1.5 text-xs sm:px-2 sm:text-[13px]',
          )}
        >
          {weekday}
        </div>
      ))}
      {Array.from({ length: leadingBlanks }, (_, index) => (
        <div key={`lead-${index}`} className={cellClass} />
      ))}
      {Array.from({ length: daysInMonth }, (_, index) => {
        const day = index + 1
        const dayEntries = entries.filter(
          (entry) =>
            entry.day === day && (filter === 'all' || entry.kind === filter),
        )
        const visible = dayEntries.slice(0, MAX_PER_DAY)
        const className = cn(
          cellClass,
          'flex min-h-16 flex-col justify-between gap-1 p-1.5 text-left sm:min-h-[92px] sm:p-2',
          day === today && 'bg-hover',
        )
        const content = (
          <>
            <span
              className={cn(
                'text-xs sm:text-[13px]',
                day === today
                  ? 'text-foreground font-semibold'
                  : 'text-muted-foreground',
              )}
            >
              {day}
              {day === today ? (
                <span className="hidden sm:inline"> {todayLabel}</span>
              ) : null}
            </span>
            <span className="flex w-full min-w-0 flex-col gap-1">
              {visible.map((entry) => {
                const amount = formatCell(entry, primaryCurrency)
                return (
                  <span
                    key={entry.id}
                    className={cn('block min-w-0', KIND_COLOR[entry.kind])}
                  >
                    <span className="hidden items-center gap-1.5 text-[13px] leading-tight sm:flex">
                      <StatusMark status={entry.status} />
                      <span className="truncate">{entry.label}</span>
                    </span>
                    <span
                      className={cn(
                        'block truncate font-mono text-[11px] leading-tight font-medium tracking-tight sm:text-[13px]',
                        entry.overdue ? 'text-danger' : 'sm:text-foreground',
                      )}
                    >
                      <span className="sm:hidden">{amount.short}</span>
                      <span className="hidden sm:inline">{amount.full}</span>
                    </span>
                  </span>
                )
              })}
              {dayEntries.length > MAX_PER_DAY ? (
                <span className="text-muted-foreground text-[11px] leading-none sm:text-xs">
                  +{dayEntries.length - MAX_PER_DAY}
                </span>
              ) : null}
            </span>
          </>
        )

        return onSelectDay ? (
          <button
            key={day}
            aria-label={describeDay?.(day, dayEntries)}
            aria-pressed={selectedDay === day}
            className={cn(
              className,
              'hover:bg-hover focus-visible:outline-foreground focus-visible:outline-2 focus-visible:-outline-offset-2',
              selectedDay === day &&
                'outline-foreground outline-1 -outline-offset-1',
            )}
            type="button"
            onClick={() => onSelectDay(day)}
          >
            {content}
          </button>
        ) : (
          <div key={day} className={className}>
            {content}
          </div>
        )
      })}
      {Array.from({ length: trailingBlanks }, (_, index) => (
        <div key={`trail-${index}`} className={cellClass} />
      ))}
    </div>
  )
}
