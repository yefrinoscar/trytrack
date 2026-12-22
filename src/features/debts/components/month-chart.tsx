import { useEffect, useRef, useState } from 'react'
import { formatCurrency } from '@/lib/finance'
import { formatDay } from '@/lib/month-format'
import { getAxisTicks } from '@/lib/month-line'
import type { MonthLinePoint } from '@/lib/month-line'

const LEFT = 47
const RIGHT = 13
const TOP = 43
const LINE_HEIGHT = 200
const HEIGHT = TOP + LINE_HEIGHT + 36
/** Outlined in the panel colour, so grid lines never cross the text. */
const LABEL_CLASS =
  'fill-foreground stroke-card font-bold [paint-order:stroke] [stroke-width:5px]'

/** "S/" or "$", as formatCurrency writes it. */
function currencySymbol(currency: string) {
  return formatCurrency(0, currency).replace(/[\d.,\s]/g, '')
}

function axisLabel(value: number) {
  const size = Math.abs(value)
  const text = size >= 1000 ? `${size / 1000}k` : String(size)
  return value < 0 ? `−${text}` : text
}

/** The month as one line: income minus what went out, day by day. */
export function MonthChart({
  points,
  monthKey,
  currency,
  selected,
  today,
  onSelect,
}: {
  points: MonthLinePoint[]
  monthKey: string
  currency: string
  /** Index of the picked day, if any. */
  selected: number | null
  /** Index of today, or null in a past month. */
  today: number | null
  /** Null clears the picked day. */
  onSelect: (index: number | null) => void
}) {
  const chart = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      // A hidden chart measures zero; keep the last real width.
      if (entry?.contentRect.width) setWidth(entry.contentRect.width)
    })
    if (chart.current) observer.observe(chart.current)
    return () => observer.disconnect()
  }, [])

  const last = points.length - 1
  const step = (width - LEFT - RIGHT) / last
  const x = (index: number) => LEFT + step * index
  const ticks = getAxisTicks(points.map((point) => point.value))
  const top = ticks[0]!
  const range = top - ticks.at(-1)!
  const y = (value: number) => TOP + ((top - value) / range) * LINE_HEIGHT
  const path = points.map((point, index) => `${x(index)},${y(point.value)}`)
  const solidEnd = today ?? last
  const marked = selected ?? today
  const showsDay = (index: number) =>
    step >= 16 ||
    index === marked ||
    ((index === 0 || index === last || (index + 1) % 5 === 0) &&
      !(index === 29 && last === 30) &&
      (marked === null || Math.abs(index - marked) > 2))

  // The largest payment gets its name on the chart, when there is room.
  const largest = points
    .flatMap((point, index) =>
      point.payments.map((payment) => ({ ...payment, index })),
    )
    .reduce<{ index: number; label: string; amount: number } | null>(
      (max, payment) => (payment.amount > (max?.amount ?? 0) ? payment : max),
      null,
    )
  const named =
    largest &&
    largest.index < last - 6 &&
    !points
      .slice(largest.index, largest.index + 5)
      .some((point) => point.income.length > 0)
      ? largest
      : null

  const focusDay = (index: number) => {
    const target = Math.max(0, Math.min(last, index))
    onSelect(target)
    chart.current?.querySelectorAll('button')[target]?.focus()
  }

  return (
    <div className="relative" ref={chart}>
      <svg
        aria-hidden="true"
        className="fill-muted-foreground block text-xs"
        height={HEIGHT}
        width="100%"
      >
        {selected !== null ? (
          <rect
            className="fill-foreground/12"
            height={HEIGHT}
            width={Math.min(30, step)}
            x={x(selected) - Math.min(30, step) / 2}
          />
        ) : null}
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className={
                tick === 0 ? 'stroke-muted-foreground' : 'stroke-border'
              }
              x1={LEFT - 7}
              x2={width}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text
              className={tick === 0 ? 'fill-foreground font-bold' : undefined}
              textAnchor="end"
              x={LEFT - 12}
              y={y(tick) + 4}
            >
              {tick === 0 ? `${currencySymbol(currency)} 0` : axisLabel(tick)}
            </text>
          </g>
        ))}
        {today !== null ? (
          <>
            <line
              className="stroke-muted-foreground"
              x1={x(today)}
              x2={x(today)}
              y1={26}
              y2={TOP + LINE_HEIGHT}
            />
            <text
              className="fill-foreground font-bold"
              textAnchor={today > last - 2 ? 'end' : 'middle'}
              x={today > last - 2 ? width : x(today)}
              y={16}
            >
              Today
            </text>
          </>
        ) : null}
        <g
          className="stroke-foreground"
          fill="none"
          strokeLinejoin="round"
          strokeWidth={2.3}
        >
          <polyline
            points={[`${LEFT},${y(0)}`, ...path.slice(0, solidEnd + 1)].join(
              ' ',
            )}
          />
          <polyline
            points={path.slice(solidEnd).join(' ')}
            strokeDasharray="6 5"
          />
        </g>
        {points.map((point, index) => {
          const left = x(index)
          const middle = y(point.value)
          const income = point.income.reduce((sum, a) => sum + a.amount, 0)
          const marks = [
            point.payments.some((payment) => payment.kind === 'fixed') &&
              'fixed',
            point.payments.some((payment) => payment.kind === 'debt') && 'debt',
            income > 0 && 'income',
          ].filter((mark) => mark !== false)
          return (
            <g key={point.day}>
              {marks.map((mark, order) => {
                // Marks of the same day hang below the first one.
                const at = middle + (marks.length - 1 - order) * 12
                return mark === 'income' ? (
                  <path
                    key={mark}
                    className="fill-foreground"
                    d={`M${left} ${at - 7}l7 7-7 7-7-7Z`}
                  />
                ) : mark === 'fixed' ? (
                  <circle
                    key={mark}
                    className="fill-kind-fixed"
                    cx={left}
                    cy={at}
                    r={4.5}
                  />
                ) : (
                  <rect
                    key={mark}
                    className="fill-kind-debt"
                    height={10}
                    width={10}
                    x={left - 5}
                    y={at - 5}
                  />
                )
              })}
              {income > 0 ? (
                <text
                  className={LABEL_CLASS}
                  textAnchor={
                    index > last - 3 ? 'end' : index < 2 ? 'start' : 'middle'
                  }
                  x={left}
                  y={middle - 14}
                >
                  +{Math.round(income).toLocaleString('en-US')}
                </text>
              ) : null}
              {named?.index === index ? (
                <text className={LABEL_CLASS} x={left + 7} y={middle - 12}>
                  {named.label.length > 16
                    ? `${named.label.slice(0, 15)}…`
                    : named.label}
                </text>
              ) : null}
              {index === marked || index === last ? (
                <circle
                  className="stroke-foreground fill-none"
                  cx={left}
                  cy={middle}
                  r={8}
                  strokeWidth={1.5}
                />
              ) : null}
              {showsDay(index) ? (
                <text
                  className={
                    index === marked ? 'fill-foreground font-bold' : undefined
                  }
                  textAnchor="middle"
                  x={left}
                  y={HEIGHT - 9}
                >
                  {point.day}
                </text>
              ) : null}
            </g>
          )
        })}
      </svg>
      <div
        className="absolute inset-y-0 flex"
        style={{ left: LEFT - step / 2, width: step * points.length }}
      >
        {points.map((point, index) => {
          const label = [
            formatDay(`${monthKey}-${String(point.day).padStart(2, '0')}`),
            point.estimated ? 'estimated spending' : 'spent',
            formatCurrency(point.spending, currency),
            ...point.income.map((arrival) => arrival.label),
            ...point.payments.map((payment) => payment.label),
          ].join(', ')
          return (
            <button
              key={point.day}
              aria-label={label}
              aria-pressed={index === selected}
              className="hover:bg-foreground/5 min-w-0 flex-1 cursor-pointer focus-visible:outline-2"
              tabIndex={index === (marked ?? 0) ? 0 : -1}
              title={label}
              type="button"
              onClick={() => onSelect(index === selected ? null : index)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  onSelect(null)
                  return
                }
                const target = {
                  ArrowLeft: index - 1,
                  ArrowDown: index - 1,
                  ArrowRight: index + 1,
                  ArrowUp: index + 1,
                  Home: 0,
                  End: last,
                }[event.key]
                if (target !== undefined) {
                  event.preventDefault()
                  focusDay(target)
                }
              }}
            />
          )
        })}
      </div>
    </div>
  )
}
