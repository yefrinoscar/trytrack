import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Select } from '@/components/ui/select'
import type { FinanceActions } from '@/features/finance/shared'
import { parseMoney } from '@/features/finance/shared'
import { formatCurrency } from '@/lib/finance'
import type { EmailExpenseImport, Expense } from '@/lib/finance'
import { categoryColorVar } from '@/lib/category-colors'
import { sumByCurrency } from '@/lib/month-calendar'
import { cn } from '@/lib/utils'
import { ColumnGroupHeading, ColumnHeader } from './column-header'

interface DailyExpensesColumnProps {
  expenses: Expense[]
  emailExpenseImports: EmailExpenseImport[]
  usdPenRate: number
  defaultCurrency: string
  actions: FinanceActions
}

function todayKey() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function timeValue(value: string | undefined) {
  if (!value) {
    return 0
  }

  const timestamp = Date.parse(
    value.includes('T') ? value : `${value}T00:00:00`,
  )

  return Number.isFinite(timestamp) ? timestamp : 0
}

function compareEmailImportsByMostRecent(
  left: EmailExpenseImport,
  right: EmailExpenseImport,
) {
  const rightTime =
    timeValue(right.occurredAt) ||
    timeValue(right.spentAt) ||
    timeValue(right.createdAt)
  const leftTime =
    timeValue(left.occurredAt) ||
    timeValue(left.spentAt) ||
    timeValue(left.createdAt)

  return rightTime - leftTime
}

const EMAIL_REVIEW_PAGE_SIZE = 12

const EXPENSE_TABS = [
  { key: 'expenses', label: 'List' },
  { key: 'charts', label: 'Charts' },
] as const

const EMAIL_EXPENSE_CATEGORIES = [
  'Food',
  'Health',
  'Gifts',
  'Entertainment',
  'Software',
  'Groceries',
  'Transport',
  'Utilities',
  'Education',
  'Home',
  'Shopping',
  'Transfer',
  'Other',
]

const CATEGORY_CHART_COLORS = [
  {
    bar: 'bg-emerald-400',
    dot: 'bg-emerald-300',
    soft: 'bg-emerald-400/12 text-emerald-200',
  },
  { bar: 'bg-sky-400', dot: 'bg-sky-300', soft: 'bg-sky-400/12 text-sky-200' },
  {
    bar: 'bg-amber-400',
    dot: 'bg-amber-300',
    soft: 'bg-amber-400/12 text-amber-200',
  },
  {
    bar: 'bg-rose-400',
    dot: 'bg-rose-300',
    soft: 'bg-rose-400/12 text-rose-200',
  },
  {
    bar: 'bg-violet-400',
    dot: 'bg-violet-300',
    soft: 'bg-violet-400/12 text-violet-200',
  },
  {
    bar: 'bg-cyan-400',
    dot: 'bg-cyan-300',
    soft: 'bg-cyan-400/12 text-cyan-200',
  },
] as const

const emailSourceLabels: Record<
  string,
  {
    brand: string
    label: string
    logo?: string
    tone: string
  }
> = {
  'bbva-card-consumption': {
    brand: 'BBVA',
    label: 'Card',
    logo: '/bbva.svg',
    tone: 'border-[#004481]/20 bg-[#004481]/8 text-[#004481]',
  },
  'bbva-plin-transfer': {
    brand: 'BBVA',
    label: 'Plin',
    logo: '/bbva.svg',
    tone: 'border-[#004481]/20 bg-[#004481]/8 text-[#004481]',
  },
  'bbva-qr-payment': {
    brand: 'BBVA',
    label: 'QR',
    logo: '/bbva.svg',
    tone: 'border-[#004481]/20 bg-[#004481]/8 text-[#004481]',
  },
  'bbva-service-payment': {
    brand: 'BBVA',
    label: 'Service',
    logo: '/bbva.svg',
    tone: 'border-[#004481]/20 bg-[#004481]/8 text-[#004481]',
  },
  'bcp-bank-transfer': {
    brand: 'BCP',
    label: 'Transfer',
    logo: '/bcp.svg',
    tone: 'border-[#f58220]/25 bg-[#f58220]/10 text-[#8a4300]',
  },
  'bcp-card-consumption': {
    brand: 'BCP',
    label: 'Card',
    logo: '/bcp.svg',
    tone: 'border-[#f58220]/25 bg-[#f58220]/10 text-[#8a4300]',
  },
  'yape-payment': {
    brand: 'Yape',
    label: 'Payment',
    logo: '/yape.png',
    tone: 'border-[#742384]/20 bg-[#742384]/8 text-[#742384]',
  },
  'yape-transfer': {
    brand: 'Yape',
    label: 'Transfer',
    logo: '/yape.png',
    tone: 'border-[#742384]/20 bg-[#742384]/8 text-[#742384]',
  },
}

function getEmailSourceMeta(source: string | undefined) {
  if (!source) {
    return {
      brand: 'Email',
      label: 'Import',
      tone: 'border-border bg-card text-muted-foreground',
    }
  }

  return (
    emailSourceLabels[source] ?? {
      brand: 'Email',
      label: source,
      tone: 'border-border bg-card text-muted-foreground',
    }
  )
}

function EmailSourceTag({ source }: { source: string | undefined }) {
  const meta = getEmailSourceMeta(source)

  return (
    <span
      className={`inline-flex h-7 w-7 items-center justify-center rounded-full border ${meta.tone}`}
      title={`${meta.brand} ${meta.label}`}
    >
      {meta.logo ? (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white">
          <img
            alt=""
            aria-hidden="true"
            className={
              meta.brand === 'BBVA'
                ? 'h-3 w-5 object-contain'
                : 'h-6 w-6 object-cover'
            }
            src={meta.logo}
          />
        </span>
      ) : (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/70 text-[0.55rem] font-semibold">
          {meta.brand}
        </span>
      )}
      <span className="sr-only">
        {meta.brand} {meta.label}
      </span>
    </span>
  )
}

function normalizeCategoryText(value: string | undefined) {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function suggestEmailExpenseCategory(item: EmailExpenseImport) {
  const merchant = normalizeCategoryText(item.merchant)
  const source = item.source ?? ''

  if (/tripo/.test(merchant)) {
    return 'Software'
  }

  if (/boticas|farmacia|pharma/.test(merchant)) {
    return 'Health'
  }

  if (/floreria|floraza/.test(merchant)) {
    return 'Gifts'
  }

  if (/cinemark|cineplanet/.test(merchant)) {
    return 'Entertainment'
  }

  if (/pvea|plaza vea|tottus|wong|market donna/.test(merchant)) {
    return 'Groceries'
  }

  if (/claro|win internet/.test(merchant)) {
    return 'Utilities'
  }

  if (/britanico/.test(merchant)) {
    return 'Education'
  }

  if (/sodimac/.test(merchant)) {
    return 'Home'
  }

  if (
    /pedidosya|rappi|chicharron|bagu|kfc|puku puku|beso frances|starbucks/.test(
      merchant,
    ) ||
    /^sb\d|^sb -/.test(merchant)
  ) {
    return 'Food'
  }

  if (
    source.includes('plin') ||
    source.includes('yape') ||
    source.includes('bank-transfer') ||
    merchant.startsWith('plin ')
  ) {
    return 'Transfer'
  }

  if (/anomaly|ideas y mas ideas|remign?ton|punto pop/.test(merchant)) {
    return 'Shopping'
  }

  return 'Other'
}

function shortImportId(value: string) {
  return value.length > 18
    ? `${value.slice(0, 10)}...${value.slice(-6)}`
    : value
}

function formatEmailImportDate(value: string | undefined) {
  if (!value) {
    return 'No date'
  }

  const date = new Date(`${value}T00:00:00`)

  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function formatEmailImportDateTime(value: string | undefined) {
  if (!value) {
    return '--'
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))
}

function isMissingCategory(item: EmailExpenseImport) {
  return !item.category?.trim()
}

function getCurrentMonthInfo() {
  const today = new Date()
  const year = today.getFullYear()
  const month = today.getMonth()

  return {
    daysElapsed: today.getDate(),
    monthKey: `${year}-${String(month + 1).padStart(2, '0')}`,
  }
}

function ExpenseCategoryChart({ expenses }: { expenses: Expense[] }) {
  const monthKey = todayKey().slice(0, 7)
  const { currency, rows, total } = useMemo(() => {
    const categories = new Map<
      string,
      {
        category: string
        count: number
        currency: string
        total: number
      }
    >()
    const currencyTotals = new Map<string, number>()

    function addCategory(category: string, currency: string, amount: number) {
      currencyTotals.set(currency, (currencyTotals.get(currency) ?? 0) + amount)

      const key = `${currency}:${category}`
      const current = categories.get(key) ?? {
        category,
        count: 0,
        currency,
        total: 0,
      }

      categories.set(key, {
        ...current,
        count: current.count + 1,
        total: current.total + amount,
      })
    }

    for (const expense of expenses) {
      if (!expense.spentAt.startsWith(monthKey)) {
        continue
      }

      const category = expense.category.trim() || 'Uncategorized'
      addCategory(category, expense.currency, expense.amount)
    }

    const selectedCurrency =
      [...currencyTotals.entries()].sort(
        (left, right) => right[1] - left[1],
      )[0]?.[0] ?? 'PEN'
    const rankedRows = [...categories.values()]
      .filter((item) => item.currency === selectedCurrency)
      .filter((item) => item.total > 0)
      .sort((left, right) => right.total - left.total)
    const visibleRows = rankedRows.slice(0, 5)
    const remainingRows = rankedRows.slice(5)

    if (remainingRows.length) {
      visibleRows.push({
        category: 'Other categories',
        count: remainingRows.reduce((sum, row) => sum + row.count, 0),
        currency: selectedCurrency,
        total: remainingRows.reduce((sum, row) => sum + row.total, 0),
      })
    }

    return {
      currency: selectedCurrency,
      rows: visibleRows,
      total: rankedRows.reduce((sum, row) => sum + row.total, 0),
    }
  }, [expenses, monthKey])
  const topCategory = rows[0] ?? null

  if (!rows.length) {
    return (
      <div className="column-inset border-border border-t pt-4 pb-5">
        <p className="text-xs font-medium text-foreground-faint">By category</p>
        <p className="mt-2 text-sm text-muted-foreground">
          No categorized spending this month.
        </p>
      </div>
    )
  }

  return (
    <div className="column-inset border-border border-t pt-4 pb-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-foreground-faint">
            By category
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-foreground">
            {topCategory?.category ?? 'No category'}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-base font-semibold text-foreground">
            {formatCurrency(total, currency)}
          </p>
          <p className="text-xs text-muted-foreground">This month</p>
        </div>
      </div>

      <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-border">
        {rows.map((row, index) => {
          const color =
            CATEGORY_CHART_COLORS[index % CATEGORY_CHART_COLORS.length]

          return (
            <div
              key={row.category}
              className={color.bar}
              style={{ width: `${Math.max((row.total / total) * 100, 3)}%` }}
            />
          )
        })}
      </div>

      <div className="mt-3 space-y-2.5">
        {rows.map((row, index) => (
          <div key={row.category} className="grid gap-1">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    CATEGORY_CHART_COLORS[index % CATEGORY_CHART_COLORS.length]
                      .dot
                  }`}
                />
                <span className="truncate text-xs text-foreground">
                  {row.category}
                </span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-xs ${'bg-card text-muted-foreground'}`}
                >
                  {row.count}
                </span>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-mono text-xs text-foreground">
                  {formatCurrency(row.total, currency)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {Math.round((row.total / total) * 100)}%
                </p>
              </div>
            </div>
            <div className="ml-4 h-1.5 overflow-hidden rounded-full bg-border">
              <div
                className={`h-full rounded-full ${
                  CATEGORY_CHART_COLORS[index % CATEGORY_CHART_COLORS.length]
                    .bar
                }`}
                style={{
                  width: `${Math.max((row.total / total) * 100, 4)}%`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function DailySpendChart({ expenses }: { expenses: Expense[] }) {
  const { daysElapsed, monthKey } = getCurrentMonthInfo()
  const [hoveredDayKey, setHoveredDayKey] = useState<string | null>(null)
  const { average, currency, maxTotal, peakDay, rows, total } = useMemo(() => {
    const currencyTotals = new Map<string, number>()
    const dailyTotals = new Map<string, { count: number; total: number }>()

    function addSpend(spentAt: string, currency: string, amount: number) {
      if (!spentAt.startsWith(monthKey)) {
        return
      }

      currencyTotals.set(currency, (currencyTotals.get(currency) ?? 0) + amount)

      const current = dailyTotals.get(`${currency}:${spentAt}`) ?? {
        count: 0,
        total: 0,
      }

      dailyTotals.set(`${currency}:${spentAt}`, {
        count: current.count + 1,
        total: current.total + amount,
      })
    }

    for (const expense of expenses) {
      addSpend(expense.spentAt, expense.currency, expense.amount)
    }

    const selectedCurrency =
      [...currencyTotals.entries()].sort(
        (left, right) => right[1] - left[1],
      )[0]?.[0] ?? 'PEN'
    const dailyRows = Array.from({ length: daysElapsed }, (_, index) => {
      const day = index + 1
      const dateKey = `${monthKey}-${String(day).padStart(2, '0')}`
      const date = new Date(`${dateKey}T00:00:00`)
      const daily = dailyTotals.get(`${selectedCurrency}:${dateKey}`) ?? {
        count: 0,
        total: 0,
      }

      return {
        count: daily.count,
        day,
        key: dateKey,
        label: new Intl.DateTimeFormat('en-US', {
          day: 'numeric',
          month: 'short',
        }).format(date),
        total: daily.total,
        weekday: new Intl.DateTimeFormat('en-US', {
          weekday: 'short',
        }).format(date),
      }
    })
    const monthTotal = dailyRows.reduce((sum, row) => sum + row.total, 0)
    const nonZeroDays = dailyRows.filter((row) => row.total > 0)
    const topDay =
      nonZeroDays.slice().sort((left, right) => right.total - left.total)[0] ??
      null

    return {
      average: nonZeroDays.length ? monthTotal / nonZeroDays.length : 0,
      currency: selectedCurrency,
      maxTotal: Math.max(...dailyRows.map((row) => row.total), 0),
      peakDay: topDay,
      rows: dailyRows,
      total: monthTotal,
    }
  }, [expenses, daysElapsed, monthKey])
  const selectedDay =
    rows.find((row) => row.key === hoveredDayKey) ?? peakDay ?? null

  if (!total) {
    return (
      <div className="column-inset border-border border-t pt-4 pb-5">
        <p className="text-xs font-medium text-foreground-faint">By day</p>
        <p className="mt-2 text-sm text-muted-foreground">
          No daily spending this month.
        </p>
      </div>
    )
  }

  return (
    <div className="column-inset border-border border-t pt-4 pb-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-foreground-faint">By day</p>
          <p className="mt-1 truncate text-sm font-semibold text-foreground">
            {selectedDay
              ? `${selectedDay.label}, ${selectedDay.weekday}`
              : 'No day selected'}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {selectedDay
              ? `${selectedDay.count} ${
                  selectedDay.count === 1 ? 'movement' : 'movements'
                }`
              : 'Hover a bar'}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-base font-semibold text-foreground">
            {selectedDay
              ? formatCurrency(selectedDay.total, currency)
              : formatCurrency(total, currency)}
          </p>
          <p className="text-xs text-muted-foreground">
            {selectedDay ? 'Selected day' : 'This month'}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="py-1">
          <p className="text-xs text-foreground-faint">Active avg</p>
          <p className="mt-1 font-mono text-sm font-semibold text-foreground">
            {formatCurrency(average, currency)}
          </p>
        </div>
        <div className="py-1">
          <p className="text-xs text-foreground-faint">Peak day</p>
          <p className="mt-1 font-mono text-sm font-semibold text-foreground">
            {peakDay ? formatCurrency(peakDay.total, currency) : '--'}
          </p>
        </div>
      </div>

      <div
        className="mt-3 grid h-24 items-end gap-1"
        onMouseLeave={() => {
          setHoveredDayKey(null)
        }}
        style={{
          gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))`,
        }}
      >
        {rows.map((row) => {
          const isToday = row.day === daysElapsed
          const height = row.total
            ? `${Math.max((row.total / maxTotal) * 100, 7)}%`
            : '4%'

          return (
            <button
              key={row.key}
              type="button"
              className="flex h-full min-w-0 items-end rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={`${row.label}: ${formatCurrency(row.total, currency)} (${row.count})`}
              onBlur={() => {
                setHoveredDayKey(null)
              }}
              onFocus={() => {
                setHoveredDayKey(row.key)
              }}
              onMouseEnter={() => {
                setHoveredDayKey(row.key)
              }}
            >
              <div
                className={`w-full rounded-t-sm ${
                  selectedDay?.key === row.key
                    ? 'bg-foreground'
                    : row.total
                      ? isToday
                        ? 'bg-kind-expense'
                        : 'bg-kind-expense/60'
                      : 'bg-border'
                }`}
                style={{ height }}
              />
            </button>
          )
        })}
      </div>

      <div className="mt-2 flex items-center justify-between font-mono text-xs text-muted-foreground">
        <span>1</span>
        <span>{Math.max(1, Math.ceil(daysElapsed / 2))}</span>
        <span>{daysElapsed}</span>
      </div>
    </div>
  )
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string | number | undefined
  mono?: boolean
}) {
  return (
    <div className="grid gap-1 rounded-lg bg-muted p-2.5">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd
        className={
          mono
            ? 'break-all font-mono text-xs text-foreground'
            : 'break-words text-sm text-foreground'
        }
      >
        {value ?? '--'}
      </dd>
    </div>
  )
}

export function DailyExpensesColumn({
  expenses,
  emailExpenseImports: allEmailImports,
  usdPenRate,
  defaultCurrency,
  actions,
}: DailyExpensesColumnProps) {
  // A confirmed import already has its own expense, so it is not listed twice.
  const emailExpenseImports = useMemo(
    () => allEmailImports.filter((item) => item.status !== 'confirmed'),
    [allEmailImports],
  )
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'expenses' | 'charts'>('expenses')
  const [emailReviewPage, setEmailReviewPage] = useState(0)
  const [emailImportCategory, setEmailImportCategory] = useState('Other')
  const [selectedEmailImport, setSelectedEmailImport] =
    useState<EmailExpenseImport | null>(null)
  const today = todayKey()
  const allExpenseEntries = useMemo(
    () =>
      expenses
        .slice()
        .sort(
          (left, right) =>
            timeValue(right.spentAt) - timeValue(left.spentAt) ||
            timeValue(right.createdAt) - timeValue(left.createdAt),
        ),
    [expenses],
  )
  const thisMonth = useMemo(
    () =>
      sumByCurrency(
        expenses
          .filter((expense) => expense.spentAt.startsWith(today.slice(0, 7)))
          .map((expense) => ({
            amount: expense.amount,
            currency: expense.currency.toUpperCase(),
          })),
      ),
    [expenses, today],
  )
  const sortedEmailExpenseImports = useMemo(
    () => emailExpenseImports.slice().sort(compareEmailImportsByMostRecent),
    [emailExpenseImports],
  )
  const emailReviewPageCount = Math.max(
    1,
    Math.ceil(sortedEmailExpenseImports.length / EMAIL_REVIEW_PAGE_SIZE),
  )
  const currentEmailReviewPage = Math.min(
    emailReviewPage,
    emailReviewPageCount - 1,
  )
  const visibleEmailExpenseImports = sortedEmailExpenseImports.slice(
    currentEmailReviewPage * EMAIL_REVIEW_PAGE_SIZE,
    currentEmailReviewPage * EMAIL_REVIEW_PAGE_SIZE + EMAIL_REVIEW_PAGE_SIZE,
  )

  useEffect(() => {
    setEmailReviewPage((page) => Math.min(page, emailReviewPageCount - 1))
  }, [emailReviewPageCount])

  const submitExpense = () => {
    const parsedAmount = parseMoney(amount)

    if (!description.trim()) {
      setError('Expense name is required.')
      return
    }

    if (parsedAmount <= 0) {
      setError('Amount must be greater than 0.')
      return
    }

    setError(null)
    void actions.createItem({
      kind: 'expenses',
      value: {
        amount: parsedAmount,
        currency: defaultCurrency,
        category: 'Daily',
        description: description.trim(),
        spentAt: today,
      },
    })
    setDescription('')
    setAmount('')
  }

  return (
    <>
      <ColumnHeader
        defaultCurrency={defaultCurrency}
        period="this month"
        title="Expenses"
        totals={thisMonth}
        usdPenRate={usdPenRate}
      >
        <div className="touch-tall border-border-strong flex h-8 shrink-0 rounded-sm border p-0.5">
          {EXPENSE_TABS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              // The ::after reaches the frame, so the whole height is tappable.
              className={cn(
                'relative rounded-[5px] px-3 text-sm font-medium transition-colors after:absolute after:inset-x-0 after:-inset-y-[3px]',
                tab === key
                  ? 'bg-hover text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </ColumnHeader>

      {tab === 'charts' ? (
        <div key="charts" className="column-list">
          <ExpenseCategoryChart expenses={expenses} />
          <DailySpendChart expenses={expenses} />
        </div>
      ) : (
        <div className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
          {/* Border plus padding add up to the inset of the rows. */}
          <div className="border-border-strong focus-within:border-foreground rounded-sm border px-[calc(var(--column-inset)-1px)] py-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Coffee, lunch..."
                className="min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground outline-none placeholder:text-foreground-faint"
                value={description}
                onChange={(event) => setDescription(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    submitExpense()
                  }
                }}
              />
              <div className="flex w-24 items-baseline gap-1">
                <span className="text-xs text-foreground-faint">
                  {defaultCurrency === 'PEN' ? 'S/' : '$'}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="0.00"
                  className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-foreground outline-none placeholder:text-foreground-faint [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  value={amount}
                  onChange={(event) => setAmount(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      submitExpense()
                    }
                  }}
                />
              </div>
              <Button
                type="button"
                size="icon-sm"
                variant="secondary"
                className="tap-target"
                aria-label="Add expense"
                disabled={actions.isWorking}
                onClick={submitExpense}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {error ? (
              <p className="mt-2 text-xs text-destructive">{error}</p>
            ) : null}
          </div>

          <div key="list" className="column-list mt-3">
            {emailExpenseImports.length ? (
              <div className="mb-4">
                <ColumnGroupHeading
                  title={`${emailExpenseImports.length} from your email to confirm`}
                >
                  {emailReviewPageCount > 1 ? (
                    <div className="column-row-icon flex shrink-0 items-center">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        className="tap-target"
                        aria-label="Previous emails"
                        disabled={currentEmailReviewPage === 0}
                        onClick={() => {
                          setEmailReviewPage((page) => Math.max(0, page - 1))
                        }}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <span className="min-w-12 px-1 text-center font-mono text-xs font-semibold text-foreground">
                        {currentEmailReviewPage + 1}/{emailReviewPageCount}
                      </span>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        className="tap-target"
                        aria-label="Next emails"
                        disabled={
                          currentEmailReviewPage >= emailReviewPageCount - 1
                        }
                        onClick={() => {
                          setEmailReviewPage((page) =>
                            Math.min(emailReviewPageCount - 1, page + 1),
                          )
                        }}
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </ColumnGroupHeading>

                {visibleEmailExpenseImports.map((item) => (
                  <div
                    key={item.id}
                    className="column-row flex items-center gap-1"
                  >
                    <button
                      type="button"
                      // Fills the row up to the edges of its highlight.
                      className="focus-visible:outline-foreground -my-3 -ml-(--column-inset) min-w-0 flex-1 rounded-sm py-3 pr-1 pl-(--column-inset) text-left focus-visible:outline-2 focus-visible:-outline-offset-2"
                      onClick={() => {
                        setSelectedEmailImport(item)
                        setEmailImportCategory(
                          item.category?.trim() ||
                            suggestEmailExpenseCategory(item),
                        )
                      }}
                    >
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
                        <div className="min-w-0 self-start">
                          <div className="flex min-w-0 items-center gap-2">
                            {isMissingCategory(item) ? (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full bg-emerald-400"
                                title="Needs category"
                              />
                            ) : null}
                            <p className="column-row-title">
                              {item.merchant ?? item.subject ?? 'Email expense'}
                            </p>
                          </div>
                        </div>
                        <p className="column-row-amount text-right">
                          {typeof item.amount === 'number'
                            ? formatCurrency(
                                item.amount,
                                item.currency ?? defaultCurrency,
                              )
                            : '--'}
                        </p>
                        <div className="flex min-w-0">
                          <EmailSourceTag source={item.source} />
                        </div>
                        <p className="column-row-meta self-center text-right">
                          {formatEmailImportDate(item.spentAt)}
                        </p>
                      </div>
                    </button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="touch-tall h-7 px-2.5 text-xs"
                      aria-label={`Confirm ${item.merchant ?? 'email expense'}`}
                      disabled={
                        actions.isWorking || !item.amount || !item.spentAt
                      }
                      onClick={() => {
                        void actions.confirmEmailExpenseImport({
                          id: item.id,
                          category:
                            item.category?.trim() ||
                            suggestEmailExpenseCategory(item),
                        })
                      }}
                    >
                      Confirm
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}

            {allExpenseEntries.length ? (
              <div className="column-rows">
                {allExpenseEntries.map((expense) => (
                  <div
                    key={expense.id}
                    className="column-row flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="column-row-title">{expense.description}</p>
                      <div className="column-row-meta flex min-w-0 items-center gap-2">
                        <span
                          className="category-tag shrink-0"
                          style={
                            {
                              '--cat-color': `var(${categoryColorVar(expense.category)})`,
                            } as React.CSSProperties
                          }
                        >
                          {expense.category}
                        </span>
                        <span className="truncate">{expense.spentAt}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="column-row-amount">
                        {formatCurrency(expense.amount, expense.currency)}
                      </span>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        className="tap-target column-row-icon"
                        aria-label={`Delete ${expense.description}`}
                        onClick={() => {
                          void actions.removeItem({
                            kind: 'expenses',
                            id: expense.id,
                          })
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="column-empty">No expenses yet.</p>
            )}
          </div>

          <Dialog
            open={Boolean(selectedEmailImport)}
            onOpenChange={(open) => {
              if (!open) {
                setSelectedEmailImport(null)
              }
            }}
          >
            <DialogContent className="max-h-[92vh] overflow-y-auto p-5 sm:p-6">
              {selectedEmailImport ? (
                <>
                  <DialogHeader>
                    <DialogTitle>
                      {selectedEmailImport.merchant ??
                        selectedEmailImport.subject ??
                        'Email expense'}
                    </DialogTitle>
                    <DialogDescription>
                      {formatEmailImportDate(selectedEmailImport.spentAt)}
                    </DialogDescription>
                  </DialogHeader>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <EmailSourceTag source={selectedEmailImport.source} />
                    <p className="font-mono text-lg font-semibold text-foreground">
                      {typeof selectedEmailImport.amount === 'number'
                        ? formatCurrency(
                            selectedEmailImport.amount,
                            selectedEmailImport.currency ?? defaultCurrency,
                          )
                        : '--'}
                    </p>
                  </div>

                  <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                    <DetailRow
                      label="Spent date"
                      value={formatEmailImportDate(selectedEmailImport.spentAt)}
                    />
                    <DetailRow
                      label="Occurred at"
                      value={formatEmailImportDateTime(
                        selectedEmailImport.occurredAt,
                      )}
                    />
                    <DetailRow
                      label="Currency"
                      value={selectedEmailImport.currency ?? defaultCurrency}
                    />
                    <DetailRow
                      label="Subject"
                      value={selectedEmailImport.subject}
                    />
                    <DetailRow
                      label="From"
                      value={selectedEmailImport.from}
                      mono
                    />
                    <DetailRow
                      label="To"
                      value={selectedEmailImport.to.join(', ')}
                      mono
                    />
                    <DetailRow
                      label="Email ID"
                      value={shortImportId(selectedEmailImport.emailId)}
                      mono
                    />
                    <DetailRow
                      label="Message ID"
                      value={selectedEmailImport.messageId}
                      mono
                    />
                    <DetailRow
                      label="Full email ID"
                      value={selectedEmailImport.emailId}
                      mono
                    />
                  </dl>

                  <div className="mt-4 space-y-2">
                    <label className="flex items-center justify-between gap-3 rounded-lg bg-muted p-2.5 text-sm font-medium text-foreground">
                      <span>Don't count</span>
                      <input
                        type="checkbox"
                        checked={false}
                        disabled={actions.isWorking}
                        className="h-4 w-4 accent-foreground"
                        onChange={(event) => {
                          if (event.currentTarget.checked) {
                            void actions.dismissEmailExpenseImport(
                              selectedEmailImport.id,
                            )
                            setSelectedEmailImport(null)
                          }
                        }}
                      />
                    </label>

                    <label
                      className="text-xs font-medium text-muted-foreground"
                      htmlFor="email-import-category"
                    >
                      Category
                    </label>
                    <Select
                      id="email-import-category"
                      value={emailImportCategory}
                      onChange={(event) => {
                        const category = event.currentTarget.value
                        setEmailImportCategory(category)
                        setSelectedEmailImport({
                          ...selectedEmailImport,
                          category,
                        })
                        void actions.updateEmailExpenseImportCategory({
                          category,
                          id: selectedEmailImport.id,
                        })
                      }}
                    >
                      {EMAIL_EXPENSE_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </Select>
                  </div>
                </>
              ) : null}
            </DialogContent>
          </Dialog>
        </div>
      )}
    </>
  )
}
