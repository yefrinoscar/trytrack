import { useMemo, useState } from 'react'
import type { KindFilter } from '@/components/month-grid'
import { FinancePageState } from '@/features/finance/shared'
import type { FinanceActions } from '@/features/finance/shared'
import type { DashboardData } from '@/lib/finance'
import { buildMonthOutflow } from '@/lib/month-calendar'
import {
  buildMonthForecast,
  dateKey,
  getMonthReference,
  getMonths,
} from '@/lib/month-forecast'
import { buildMonthLine } from '@/lib/month-line'
import { cn } from '@/lib/utils'
import { IncomeDialog } from './components/income-dialog'
import { SpendingReport } from './components/spending-report'
import { MonthLinePanel } from './components/month-line-panel'
import { DebtsListColumn } from './components/debts-list-column'
import { DailyExpensesColumn } from './components/daily-expenses-column'
import { RecurringPaymentsColumn } from './components/recurring-payments-column'
import { MonthCalendarView, MonthHeader } from './components/month-overview'
import type { DebtsViewMode } from './components/month-overview'

const PAGE_CLASS =
  'page-wrap debts-page-wrap flex flex-1 flex-col gap-3 px-4 pt-4 pb-16 lg:pt-6'

/** One column on a phone; expenses next to everything else from `lg` up. */
const SECTIONS_CLASS =
  'grid items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-4 xl:grid-cols-[26.25rem_minmax(0,1fr)]'

/**
 * On desktop the expenses take the height of the sections beside them, and
 * their list scrolls. On a phone the estimate comes first.
 */
const EXPENSES_CLASS =
  'order-2 min-w-0 lg:relative lg:order-1 lg:min-h-[40rem] lg:self-stretch'

export function DebtsPage({ view }: { view: DebtsViewMode }) {
  return (
    <FinancePageState loading={<DebtsLoadingState view={view} />}>
      {(data, actions) => (
        <DebtsView actions={actions} data={data} view={view} />
      )}
    </FinancePageState>
  )
}

function DebtsView({
  data,
  actions,
  view,
}: {
  data: DashboardData
  actions: FinanceActions
  view: DebtsViewMode
}) {
  const [filter, setFilter] = useState<KindFilter>('all')
  const today = dateKey(new Date())
  const currentMonth = today.slice(0, 7)
  // Every section shows this month, and the picked day when there is one.
  const [shownMonth, setShownMonth] = useState(currentMonth)
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const isCurrent = shownMonth === currentMonth
  const showMonth = (next: string) => {
    setShownMonth(next)
    setSelectedDay(null)
  }
  const months = useMemo(() => getMonths(data), [data])
  const previousMonth = months[months.indexOf(shownMonth) - 1]
  const nextMonth = months[months.indexOf(shownMonth) + 1]

  const month = useMemo(() => {
    const outflow = buildMonthOutflow(
      {
        debts: data.debts,
        expenses: data.expenses,
        emailExpenseImports: data.emailExpenseImports,
        recurringPayments: data.recurringPayments,
        recurringPaymentChecks: data.recurringPaymentChecks,
        usdPenRate: data.settings.usdPenRate,
      },
      getMonthReference(shownMonth),
    )
    return isCurrent
      ? outflow
      : {
          ...outflow,
          entries: outflow.entries.map((entry) => ({
            ...entry,
            // Not marked as paid is not the same as late.
            overdue: false,
          })),
        }
  }, [data, isCurrent, shownMonth])
  // A past month only counts what is known to have been paid.
  const counted = useMemo(
    () =>
      isCurrent
        ? month
        : {
            ...month,
            entries: month.entries.filter((entry) => entry.status === 'out'),
            overdueFromEarlier: [],
          },
    [isCurrent, month],
  )
  const defaultCurrency = data.settings.currency
  const forecast = useMemo(
    () => buildMonthForecast(data, counted, getMonthReference(shownMonth)),
    [counted, data, shownMonth],
  )
  const [incomeOpen, setIncomeOpen] = useState(false)
  const latestMonth =
    data.expenses
      .map((expense) => expense.spentAt.slice(0, 7))
      .filter((key) => months.includes(key))
      .sort()
      .at(-1) ?? currentMonth
  const line = useMemo(
    () => buildMonthLine(counted, forecast, data.settings.usdPenRate),
    [counted, data.settings.usdPenRate, forecast],
  )
  const enabledCurrencies = data.settings.enabledCurrencies

  // Future days only have an estimate, so the expense list ignores them.
  const expensesDay = selectedDay && selectedDay <= today ? selectedDay : null

  return (
    <main className={PAGE_CLASS}>
      <MonthHeader
        fallbackCurrency={defaultCurrency}
        // The filter belongs to the calendar; the columns show everything.
        filter={view === 'calendar' ? filter : 'all'}
        month={month}
        view={view}
        onCurrent={isCurrent ? undefined : () => showMonth(currentMonth)}
        onNext={nextMonth ? () => showMonth(nextMonth) : undefined}
        onPrevious={previousMonth ? () => showMonth(previousMonth) : undefined}
      />

      {view === 'calendar' ? (
        <MonthCalendarView
          key={shownMonth}
          isCurrent={isCurrent}
          fallbackCurrency={defaultCurrency}
          filter={filter}
          month={month}
          onFilterChange={setFilter}
        />
      ) : (
        <>
          <div className={SECTIONS_CLASS}>
            <div className={EXPENSES_CLASS}>
              <div className="lg:absolute lg:inset-0">
                <DailyExpensesColumn
                  actions={actions}
                  defaultCurrency={forecast.currency}
                  emailExpenseImports={data.emailExpenseImports}
                  expenses={data.expenses}
                  latestMonth={latestMonth}
                  monthKey={shownMonth}
                  selectedDay={expensesDay}
                  onClearDay={() => setSelectedDay(null)}
                  onShowMonth={showMonth}
                />
              </div>
            </div>

            <div className="contents lg:order-2 lg:grid lg:min-w-0 lg:gap-4">
              <div className="order-1 min-w-0">
                <SpendingReport
                  key={shownMonth}
                  month={counted}
                  currency={forecast.currency}
                  rate={data.settings.usdPenRate}
                  onLeaveForecast={() => setSelectedDay(null)}
                >
                  <MonthLinePanel
                    forecast={forecast}
                    line={line}
                    monthKey={shownMonth}
                    selectedKey={selectedDay}
                    todayKey={today}
                    unmarked={month.entries.length - counted.entries.length}
                    onEditIncome={() => setIncomeOpen(true)}
                    onSelect={setSelectedDay}
                  />
                </SpendingReport>
              </div>
              <div className="order-3 min-w-0">
                <RecurringPaymentsColumn
                  monthKey={shownMonth}
                  actions={actions}
                  defaultCurrency={defaultCurrency}
                  enabledCurrencies={enabledCurrencies}
                  expenses={data.expenses}
                  recurringPaymentChecks={data.recurringPaymentChecks}
                  recurringPayments={data.recurringPayments}
                  usdPenRate={data.settings.usdPenRate}
                />
              </div>
              <div className="order-4 min-w-0">
                <DebtsListColumn
                  monthKey={shownMonth}
                  actions={actions}
                  debts={data.debts}
                  defaultCurrency={defaultCurrency}
                  enabledCurrencies={enabledCurrencies}
                  usdPenRate={data.settings.usdPenRate}
                />
              </div>
            </div>
          </div>
          <IncomeDialog
            actions={actions}
            currency={forecast.currency}
            enabledCurrencies={enabledCurrencies}
            incomes={data.incomes}
            open={incomeOpen}
            settingsCurrency={defaultCurrency}
            onOpenChange={setIncomeOpen}
          />
        </>
      )}
    </main>
  )
}

function DebtsLoadingState({ view }: { view: DebtsViewMode }) {
  return (
    <main aria-busy="true" className={PAGE_CLASS}>
      <span className="sr-only">Loading your month</span>
      <div className="flex animate-pulse flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-5">
        <div className="bg-muted h-9 w-44 rounded-sm sm:h-10" />
        <div className="bg-muted h-[2.875rem] w-56 rounded-sm lg:h-[2.125rem]" />
      </div>
      {view === 'calendar' ? (
        <div className="bg-muted h-[36rem] animate-pulse rounded-md" />
      ) : (
        <div className={cn(SECTIONS_CLASS, 'animate-pulse')}>
          <div className={EXPENSES_CLASS}>
            <div className="grid gap-3">
              <div className="bg-muted h-11 w-32 rounded-sm" />
              <div className="bg-muted h-8 rounded-sm" />
              <div className="bg-muted mt-36 h-8 rounded-sm" />
            </div>
          </div>
          <div className="contents lg:order-2 lg:grid lg:gap-4">
            <LoadingPanel className="order-1 h-[28rem]" />
            <LoadingPanel className="order-3 h-72" />
            <LoadingPanel className="order-4 h-16" />
          </div>
        </div>
      )}
    </main>
  )
}

/** The frame and header band of a section, before its content arrives. */
function LoadingPanel({ className }: { className: string }) {
  return (
    <div
      className={cn(
        'border-border bg-card overflow-hidden rounded-md border',
        className,
      )}
    >
      <div className="border-border bg-muted h-13 border-b" />
    </div>
  )
}
