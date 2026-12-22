import { useMemo, useState } from 'react'
import type { KindFilter } from '@/components/month-grid'
import { FinancePageState } from '@/features/finance/shared'
import type { FinanceActions } from '@/features/finance/shared'
import type { DashboardData } from '@/lib/finance'
import { buildMonthOutflow } from '@/lib/month-calendar'
import { cn } from '@/lib/utils'
import { DebtsListColumn } from './components/debts-list-column'
import { DailyExpensesColumn } from './components/daily-expenses-column'
import { RecurringPaymentsColumn } from './components/recurring-payments-column'
import { MonthCalendarView, MonthHeader } from './components/month-overview'
import type { DebtsViewMode } from './components/month-overview'

const PAGE_CLASS =
  'page-wrap debts-page-wrap flex flex-1 flex-col gap-3 px-4 pt-4 pb-16 lg:pt-0'

/** On desktop the columns fill the window and each one scrolls its own list. */
const FILL_CLASS = 'lg:min-h-0 lg:pb-4'

/**
 * One column on a phone and three on a wide screen. In between, expenses (the
 * long list) take the full height next to debts and fixed payments.
 * On a wide screen the headers share a grid row, so every list starts at the
 * same height whatever its header holds.
 */
const COLUMNS_CLASS =
  'border-border grid gap-x-8 gap-y-10 border-t pt-6 lg:min-h-0 lg:flex-1 lg:grid-cols-2 lg:grid-rows-2 lg:gap-y-6 xl:grid-cols-3 xl:grid-rows-[auto_minmax(0,1fr)] xl:gap-y-0'

/** Holds exactly two elements: the header and the content below it. */
const COLUMN_CLASS =
  'min-w-0 lg:flex lg:min-h-0 lg:flex-col xl:row-span-2 xl:grid xl:grid-cols-1 xl:grid-rows-subgrid'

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
  const month = useMemo(
    () =>
      buildMonthOutflow({
        debts: data.debts,
        expenses: data.expenses,
        emailExpenseImports: data.emailExpenseImports,
        recurringPayments: data.recurringPayments,
        recurringPaymentChecks: data.recurringPaymentChecks,
        usdPenRate: data.settings.usdPenRate,
      }),
    [data],
  )
  const defaultCurrency = data.settings.currency
  const enabledCurrencies = data.settings.enabledCurrencies

  return (
    <main
      className={cn(PAGE_CLASS, view === 'columns' && FILL_CLASS)}
      data-fill-viewport={view === 'columns' ? '' : undefined}
    >
      <MonthHeader
        fallbackCurrency={defaultCurrency}
        // The filter belongs to the calendar; the columns show everything.
        filter={view === 'calendar' ? filter : 'all'}
        month={month}
        view={view}
      />

      {view === 'calendar' ? (
        <MonthCalendarView
          fallbackCurrency={defaultCurrency}
          filter={filter}
          month={month}
          onFilterChange={setFilter}
        />
      ) : (
        <section className={COLUMNS_CLASS}>
          <div className={COLUMN_CLASS}>
            <DebtsListColumn
              debts={data.debts}
              usdPenRate={data.settings.usdPenRate}
              defaultCurrency={defaultCurrency}
              enabledCurrencies={enabledCurrencies}
              actions={actions}
            />
          </div>

          <div className={`${COLUMN_CLASS} lg:row-span-2`}>
            <DailyExpensesColumn
              expenses={data.expenses}
              emailExpenseImports={data.emailExpenseImports}
              usdPenRate={data.settings.usdPenRate}
              defaultCurrency={defaultCurrency}
              actions={actions}
            />
          </div>

          <div className={COLUMN_CLASS}>
            <RecurringPaymentsColumn
              recurringPayments={data.recurringPayments}
              recurringPaymentChecks={data.recurringPaymentChecks}
              expenses={data.expenses}
              usdPenRate={data.settings.usdPenRate}
              defaultCurrency={defaultCurrency}
              enabledCurrencies={enabledCurrencies}
              actions={actions}
            />
          </div>
        </section>
      )}
    </main>
  )
}

function DebtsLoadingState({ view }: { view: DebtsViewMode }) {
  return (
    <main
      aria-busy="true"
      className={cn(PAGE_CLASS, view === 'columns' && FILL_CLASS)}
      data-fill-viewport={view === 'columns' ? '' : undefined}
    >
      <span className="sr-only">Loading your month</span>
      <div className="flex animate-pulse flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-5">
        <div>
          <div className="bg-muted h-9 w-44 rounded-sm sm:h-10" />
          <div className="mt-4 flex gap-8">
            <div className="bg-muted h-[3.375rem] w-36 rounded-sm" />
            <div className="bg-muted h-[3.375rem] w-36 rounded-sm" />
          </div>
        </div>
        <div className="bg-muted h-[2.875rem] w-56 rounded-sm lg:h-[2.125rem]" />
      </div>
      <div className={cn(COLUMNS_CLASS, 'animate-pulse')}>
        {Array.from({ length: 3 }, (_, column) => (
          <div
            key={column}
            className={cn(
              COLUMN_CLASS,
              'lg:overflow-hidden',
              // Expenses, in the same place as in the loaded page.
              column === 1 && 'lg:row-span-2',
            )}
          >
            <div className="pb-3">
              <div className="flex h-10 items-center justify-between lg:h-8">
                <div className="bg-muted h-6 w-28 rounded-sm" />
                <div className="bg-muted h-full w-24 rounded-sm" />
              </div>
              <div className="bg-muted mt-2 h-4 w-48 rounded-sm" />
            </div>
            <div>
              {column === 1 ? (
                <div className="bg-muted mb-3 h-[3.125rem] rounded-sm" />
              ) : null}
              {Array.from({ length: 4 }, (_row, index) => (
                <div
                  key={index}
                  className="column-inset border-border border-t py-3.5"
                >
                  <div className="bg-muted h-4 w-2/3 rounded-sm" />
                  <div className="bg-muted mt-2 h-3 w-1/3 rounded-sm" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}
