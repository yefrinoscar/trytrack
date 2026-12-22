import { Link } from '@tanstack/react-router'
import { CalendarDays, ChevronLeft, ChevronRight, Columns3 } from 'lucide-react'
import { useState } from 'react'
import {
  KIND_COLOR,
  KindFilterBar,
  MonthGrid,
  StatusMark,
} from '@/components/month-grid'
import type { KindFilter } from '@/components/month-grid'
import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/finance'
import { formatMonth } from '@/lib/month-format'
import { sumByCurrency } from '@/lib/month-calendar'
import type {
  CalendarEntry,
  CurrencyTotal,
  MonthOutflow,
} from '@/lib/month-calendar'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export type DebtsViewMode = 'columns' | 'calendar'

const VIEWS = [
  { mode: 'columns', label: 'Columns', icon: Columns3 },
  { mode: 'calendar', label: 'Calendar', icon: CalendarDays },
] as const

const FILTER_LABELS: Record<KindFilter, string> = {
  all: 'All',
  debt: 'Installments',
  fixed: 'Fixed',
  expense: 'Expenses',
}

/** The month everything on the page is about, and the view switch. */
export function MonthHeader({
  month,
  filter,
  fallbackCurrency,
  view,
  onPrevious,
  onNext,
  onCurrent,
}: {
  month: MonthOutflow
  filter: KindFilter
  fallbackCurrency: string
  view: DebtsViewMode
  onPrevious?: () => void
  onNext?: () => void
  /** Goes back to the current month; missing when it is the one shown. */
  onCurrent?: () => void
}) {
  const shown = month.entries.filter(
    (entry) => filter === 'all' || entry.kind === filter,
  )
  const currency = getPrimaryCurrency(month, fallbackCurrency)

  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-5">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1
            aria-live="polite"
            className="text-3xl font-medium tracking-tight sm:text-4xl"
          >
            {formatMonth(month.monthKey)}
          </h1>
          <div className="flex items-center gap-1">
            <Button
              aria-label="Previous month"
              disabled={!onPrevious}
              size="icon"
              variant="outline"
              onClick={onPrevious}
            >
              <ChevronLeft />
            </Button>
            <Button
              aria-label="Next month"
              disabled={!onNext}
              size="icon"
              variant="outline"
              onClick={onNext}
            >
              <ChevronRight />
            </Button>
            {onCurrent ? (
              <Button variant="ghost" onClick={onCurrent}>
                This month
              </Button>
            ) : null}
          </div>
        </div>
        {/* The columns view opens with the forecast, which has these sums. */}
        {view === 'calendar' ? (
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
            <Total
              currency={currency}
              label="Already out"
              status="out"
              totals={sumByCurrency(
                shown.filter((entry) => entry.status === 'out'),
              )}
            />
            <Total
              currency={currency}
              label={onCurrent ? 'Not marked paid' : 'Still to go out'}
              status="due"
              totals={sumByCurrency(
                shown.filter((entry) => entry.status === 'due'),
              )}
            />
          </dl>
        ) : null}
      </div>
      <nav
        aria-label="View"
        className="border-border flex rounded-sm border p-0.5"
      >
        {VIEWS.map(({ mode, label, icon: Icon }) => (
          <Link
            key={mode}
            aria-current={view === mode ? 'page' : undefined}
            className={cn(
              'touch-tall focus-visible:outline-foreground inline-flex h-7 items-center gap-2 rounded-[5px] px-3 text-sm font-medium no-underline focus-visible:outline-2',
              view === mode
                ? 'bg-hover text-foreground'
                : 'text-muted-foreground',
            )}
            resetScroll={false}
            search={mode === 'calendar' ? { view: 'calendar' } : {}}
            to="/debts"
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </Link>
        ))}
      </nav>
    </header>
  )
}

function getMonthName(month: MonthOutflow) {
  return new Date(`${month.monthKey}-01T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
  })
}

function getPrimaryCurrency(month: MonthOutflow, fallback: string) {
  return sumByCurrency(month.entries)[0]?.currency ?? fallback
}

/** The month day by day, with what is still to pay next to it. */
export function MonthCalendarView({
  month,
  isCurrent,
  filter,
  fallbackCurrency,
  onFilterChange,
}: {
  month: MonthOutflow
  isCurrent: boolean
  filter: KindFilter
  fallbackCurrency: string
  onFilterChange: (filter: KindFilter) => void
}) {
  const [selectedDay, setSelectedDay] = useState<number | null>(null)
  const monthName = getMonthName(month)
  const primaryCurrency = getPrimaryCurrency(month, fallbackCurrency)
  const listed = month.entries.filter(
    (entry) =>
      (filter === 'all' || entry.kind === filter) &&
      (selectedDay === null
        ? entry.status === 'due'
        : entry.day === selectedDay),
  )

  return (
    <section aria-label={`${monthName} calendar`}>
      <div className="mb-4">
        <KindFilterBar
          groupLabel="Show"
          labels={FILTER_LABELS}
          value={filter}
          onChange={onFilterChange}
        />
      </div>

      <div className="grid gap-x-6 gap-y-5 xl:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="min-w-0">
          <MonthGrid
            daysInMonth={month.daysInMonth}
            describeDay={(day, entries) =>
              `${monthName} ${day}: ${
                entries.length
                  ? entries
                      .map(
                        (entry) =>
                          `${entry.label} ${formatCurrency(entry.amount, entry.currency)} ${statusText(entry).toLowerCase()}`,
                      )
                      .join(', ')
                  : 'nothing'
              }`
            }
            entries={month.entries}
            filter={filter}
            leadingBlanks={month.leadingBlanks}
            primaryCurrency={primaryCurrency}
            selectedDay={selectedDay}
            today={isCurrent ? month.today : 0}
            todayLabel="today"
            weekdays={WEEKDAYS}
            onSelectDay={(day) =>
              setSelectedDay((current) => (current === day ? null : day))
            }
          />
          <p className="text-muted-foreground mt-2.5 text-sm">
            Amounts in {primaryCurrency} unless marked. Select a day to see its
            detail.
          </p>
          {month.unconfirmed.length ? (
            <p className="mt-1 text-sm">
              {month.unconfirmed.length === 1
                ? '1 payment from your email is not counted yet'
                : `${month.unconfirmed.length} payments from your email are not counted yet`}{' '}
              (
              {sumByCurrency(month.unconfirmed)
                .map((row) => formatCurrency(row.amount, row.currency))
                .join(', ')}
              ). Confirm {month.unconfirmed.length === 1 ? 'it' : 'them'} under
              Expenses.
            </p>
          ) : null}
        </div>

        <div className="min-w-0">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <h2 className="font-medium">
              {selectedDay === null
                ? isCurrent
                  ? 'Still to pay'
                  : 'Not marked paid'
                : `${monthName} ${selectedDay}`}
            </h2>
            {selectedDay === null ? null : (
              <button
                className="touch-tall text-muted-foreground hover:text-foreground text-sm underline"
                type="button"
                onClick={() => setSelectedDay(null)}
              >
                Show all due
              </button>
            )}
          </div>
          {listed.length ? (
            <ul className="mt-1">
              {listed.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  showDay={selectedDay === null}
                />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground border-border mt-1 border-t py-3 text-sm">
              {selectedDay === null
                ? isCurrent
                  ? 'Nothing left to pay this month.'
                  : 'Everything is marked as paid.'
                : 'Nothing on this day.'}
            </p>
          )}

          {selectedDay === null &&
          (filter === 'all' || filter === 'debt') &&
          month.overdueFromEarlier.length ? (
            <div className="mt-4">
              <h2 className="text-danger font-medium">Late from before</h2>
              <p className="text-muted-foreground mt-0.5 text-sm">
                Not included in this month's total.
              </p>
              <ul className="mt-2">
                {month.overdueFromEarlier.map((item) => (
                  <li
                    key={item.id}
                    className="border-border flex justify-between gap-3 border-t py-2.5 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{item.label}</span>
                      <span className="text-muted-foreground">
                        Due {item.dueDate}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono">
                      {formatCurrency(item.amount, item.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}

function statusText(entry: CalendarEntry) {
  if (entry.status === 'out') {
    return entry.kind === 'expense' ? 'Spent' : 'Paid'
  }
  return entry.overdue ? 'Overdue' : 'Due'
}

function EntryRow({
  entry,
  showDay,
}: {
  entry: CalendarEntry
  showDay: boolean
}) {
  return (
    <li className="border-border flex items-start justify-between gap-3 border-t py-2.5 text-sm">
      <span className="min-w-0">
        <span className={cn('flex items-center gap-2', KIND_COLOR[entry.kind])}>
          <StatusMark status={entry.status} />
          <span className="truncate">{entry.label}</span>
        </span>
        <span
          className={entry.overdue ? 'text-danger' : 'text-muted-foreground'}
        >
          {statusText(entry)}
          {showDay
            ? ` ${entry.overdue ? 'since' : 'on'} the ${ordinal(entry.day)}`
            : ''}
        </span>
      </span>
      <span className="shrink-0 font-mono">
        {formatCurrency(entry.amount, entry.currency)}
      </span>
    </li>
  )
}

function ordinal(day: number) {
  const suffix =
    day >= 11 && day <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][day % 10] ?? 'th')
  return `${day}${suffix}`
}

function Total({
  label,
  status,
  totals,
  currency,
}: {
  label: string
  status: CalendarEntry['status']
  totals: CurrencyTotal[]
  currency: string
}) {
  const rows = totals.length ? totals : [{ currency, amount: 0 }]
  return (
    <div>
      <dt className="text-muted-foreground flex items-center gap-2 text-sm">
        <StatusMark status={status} />
        {label}
      </dt>
      <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-3 font-mono font-medium tracking-tight">
        {rows.map((row, index) => (
          <span
            key={row.currency}
            className={
              index === 0
                ? 'text-xl sm:text-2xl'
                : 'text-muted-foreground text-base'
            }
          >
            {formatCurrency(row.amount, row.currency)}
          </span>
        ))}
      </dd>
    </div>
  )
}
