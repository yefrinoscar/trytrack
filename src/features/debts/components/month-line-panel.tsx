import { ChartLine, ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/finance'
import type { MonthForecast } from '@/lib/month-forecast'
import { formatMonth } from '@/lib/month-format'
import type { MonthLinePoint } from '@/lib/month-line'
import { cn } from '@/lib/utils'
import { MonthChart } from './month-chart'
import { SectionPanel } from './section-panel'

type Props = {
  line: MonthLinePoint[]
  forecast: MonthForecast
  monthKey: string
  todayKey: string
  /** Payments of a past month nobody marked as paid, left out of the line. */
  unmarked: number
  selectedKey: string | null
  onSelect: (key: string | null) => void
  onEditIncome: () => void
}

export function MonthLinePanel({
  line,
  forecast,
  monthKey,
  todayKey,
  unmarked,
  selectedKey,
  onSelect,
  onEditIncome,
}: Props) {
  const current = todayKey.startsWith(monthKey)
  const monthName = formatMonth(monthKey).split(' ')[0]!
  const date = (day: number) => `${monthName.slice(0, 3)} ${day}`
  const today = current ? Number(todayKey.slice(8, 10)) - 1 : null
  const selected = selectedKey ? Number(selectedKey.slice(8, 10)) - 1 : null
  const select = (index: number | null) =>
    onSelect(
      index === null
        ? null
        : `${monthKey}-${String(index + 1).padStart(2, '0')}`,
    )

  return (
    <SectionPanel
      title={monthName + ' forecast'}
      icon={ChartLine}
      tone="neutral"
      bodyClassName="@container grid gap-4 p-4"
      action={
        selected === null ? null : (
          <div className="flex shrink-0 items-center text-sm">
            <Button
              aria-label="Previous day"
              disabled={selected === 0}
              size="icon-sm"
              variant="ghost"
              onClick={() => select(selected - 1)}
            >
              <ChevronLeft />
            </Button>
            <span aria-live="polite" className="min-w-13 text-center">
              {date(selected + 1)}
            </span>
            <Button
              aria-label="Next day"
              disabled={selected === line.length - 1}
              size="icon-sm"
              variant="ghost"
              onClick={() => select(selected + 1)}
            >
              <ChevronRight />
            </Button>
            <Button
              aria-label="Show the whole month"
              size="icon-sm"
              variant="ghost"
              onClick={() => select(null)}
            >
              <X />
            </Button>
          </div>
        )
      }
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 @md:grid-cols-3">
        {selected === null ? (
          <MonthStats
            current={current}
            date={date}
            forecast={forecast}
            line={line}
            onEditIncome={onEditIncome}
          />
        ) : (
          <DayStats
            date={date(selected + 1)}
            forecast={forecast}
            point={line[selected]!}
            previousValue={line[selected - 1]?.value ?? 0}
          />
        )}
      </dl>
      <MonthChart
        currency={forecast.currency}
        monthKey={monthKey}
        points={line}
        selected={selected}
        today={today}
        onSelect={select}
      />
      <Legend current={current} hasIncome={forecast.arrivals.length > 0} />
      {unmarked > 0 ? (
        <p className="text-muted-foreground text-xs">
          {unmarked === 1
            ? '1 payment is not marked as paid, so it is not counted.'
            : `${unmarked} payments are not marked as paid, so they are not counted.`}
        </p>
      ) : null}
    </SectionPanel>
  )
}

/** The whole month: what came in, what went out and how it ends. */
function MonthStats({
  line,
  forecast,
  current,
  date,
  onEditIncome,
}: {
  line: MonthLinePoint[]
  forecast: MonthForecast
  current: boolean
  date: (day: number) => string
  onEditIncome: () => void
}) {
  const { currency, converted, nextArrival, perDay } = forecast
  const money = (amount: number, about = converted) =>
    (about && amount ? '≈ ' : '') + formatCurrency(amount, currency)
  const hasIncome = forecast.arrivals.length > 0
  const past = line.filter((point) => !point.estimated)
  const cameIn = past.reduce((sum, point) => sum + incomeOf(point), 0)
  // The final point also reserves outstanding payments on the last day.
  const wentOut =
    current && past.length === line.length
      ? forecast.spent + forecast.paid
      : cameIn - (past.at(-1)?.value ?? 0)
  const due = forecast.due + forecast.late
  const left = line.at(-1)!.value
  const end = date(line.length)

  return (
    <>
      <Stat
        label="Came in"
        value={money(cameIn)}
        action={
          <button
            className="tap-target text-foreground underline underline-offset-2"
            type="button"
            onClick={onEditIncome}
          >
            {hasIncome ? 'Edit' : 'Add income'}
          </button>
        }
      >
        {nextArrival
          ? `+${formatCurrency(nextArrival.amount, nextArrival.currency)} on ${date(nextArrival.day)}`
          : null}
      </Stat>
      <Stat label="Went out" value={money(wentOut)}>
        {due > 0 ? `${money(due)} still due` : null}
      </Stat>
      {hasIncome ? (
        <Stat
          className="@max-md:col-span-2"
          label={`${left < 0 ? 'Short' : 'Left'} on ${end}`}
          tone={left < 0 ? 'text-danger' : 'text-kind-expense'}
          value={money(Math.abs(left), current || converted)}
        >
          {perDay !== null ? `${money(perDay, true)} per day until then` : null}
        </Stat>
      ) : current ? (
        <Stat
          className="@max-md:col-span-2"
          label={`Going out by ${end}`}
          value={money(-left, true)}
        />
      ) : null}
    </>
  )
}

/** The same figures for the day picked in the chart. */
function DayStats({
  point,
  previousValue,
  date,
  forecast: { currency, converted },
}: {
  point: MonthLinePoint
  previousValue: number
  date: string
  forecast: MonthForecast
}) {
  const money = (amount: number) =>
    ((converted || point.estimated) && amount ? '≈ ' : '') +
    formatCurrency(amount, currency)
  const income = incomeOf(point)
  const projected =
    point.estimated ||
    point.payments.some((payment) => payment.status === 'due')
  const payments = point.payments.map((payment) =>
    payment.status === 'due' ? payment.label + ' (due)' : payment.label,
  )

  return (
    <>
      <Stat
        label={point.estimated ? 'Expected in' : 'Came in'}
        value={money(income)}
      >
        {point.income.map((arrival) => arrival.label).join(', ')}
      </Stat>
      <Stat
        label={projected ? 'Estimated out' : 'Went out'}
        // Rounded, since it is the difference of two rounded sums.
        value={money(
          Math.round((previousValue + income - point.value) * 100) / 100,
        )}
      >
        {[...payments, point.spending ? 'daily expenses' : null]
          .filter(Boolean)
          .join(', ')}
      </Stat>
      <Stat
        className="@max-md:col-span-2"
        label={projected ? `Estimate through ${date}` : `Month through ${date}`}
        value={money(point.value)}
      />
    </>
  )
}

function incomeOf(point: MonthLinePoint) {
  return point.income.reduce((sum, arrival) => sum + arrival.amount, 0)
}

function Stat({
  label,
  value,
  tone,
  action,
  className,
  children,
}: {
  label: string
  value: string
  tone?: string
  action?: ReactNode
  className?: string
  children?: ReactNode
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-muted-foreground flex h-5 items-center gap-2 text-xs">
        {label}
        {action}
      </dt>
      <dd>
        <span
          className={cn(
            'block min-h-7 font-mono text-lg font-bold tracking-tight whitespace-nowrap',
            tone,
          )}
        >
          {value}
        </span>
        {/* Keeps its height, so picking a day does not move the chart. */}
        <span className="text-muted-foreground block min-h-4 truncate text-xs">
          {children}
        </span>
      </dd>
    </div>
  )
}

function Legend({
  current,
  hasIncome,
}: {
  current: boolean
  hasIncome: boolean
}) {
  return (
    <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {current ? (
        <>
          <Key label="Through today">
            <path className="stroke-foreground" d="M0 6h22" strokeWidth={2} />
          </Key>
          <Key label="Estimate">
            <path
              className="stroke-foreground"
              d="M0 6h22"
              strokeDasharray="4 3"
              strokeWidth={2}
            />
          </Key>
        </>
      ) : null}
      {hasIncome ? (
        <Key label="Payday" narrow>
          <path className="fill-foreground" d="M6 1l5 5-5 5-5-5Z" />
        </Key>
      ) : null}
      <Key label="Recurring payment" narrow>
        <circle className="fill-kind-fixed" cx={6} cy={6} r={4} />
      </Key>
      <Key label="Debt installment" narrow>
        <rect className="fill-kind-debt" height={8} width={8} x={2} y={2} />
      </Key>
    </ul>
  )
}

function Key({
  label,
  narrow,
  children,
}: {
  label: string
  narrow?: boolean
  children: ReactNode
}) {
  return (
    <li className="flex items-center gap-1.5 whitespace-nowrap">
      <svg aria-hidden="true" height={12} width={narrow ? 12 : 22}>
        {children}
      </svg>
      {label}
    </li>
  )
}
