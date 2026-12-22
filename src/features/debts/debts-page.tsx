import { useMemo, useState } from 'react'
import type { KindFilter } from '@/components/month-grid'
import { FinancePageState } from '@/features/finance/shared'
import type { FinanceActions } from '@/features/finance/shared'
import type { DashboardData } from '@/lib/finance'
import { buildMonthOutflow } from '@/lib/month-calendar'
import { DebtsListColumn } from './components/debts-list-column'
import { DailyExpensesColumn } from './components/daily-expenses-column'
import { RecurringPaymentsColumn } from './components/recurring-payments-column'
import { MonthCalendarView, MonthHeader } from './components/month-overview'
import type { DebtsViewMode } from './components/month-overview'

export function DebtsPage({ view }: { view: DebtsViewMode }) {
  return (
    <FinancePageState loading={<DebtsLoadingState />}>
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
    <main className="page-wrap debts-page-wrap flex flex-1 flex-col gap-3 px-4 pb-16 pt-4 lg:pt-0">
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
        <section className="border-border grid gap-x-8 gap-y-10 border-t pt-6 lg:grid-cols-2 xl:grid-cols-3">
          <div className="min-w-0">
            <DebtsListColumn
              debts={data.debts}
              usdPenRate={data.settings.usdPenRate}
              defaultCurrency={defaultCurrency}
              enabledCurrencies={enabledCurrencies}
              actions={actions}
            />
          </div>

          <div className="min-w-0">
            <DailyExpensesColumn
              expenses={data.expenses}
              emailExpenseImports={data.emailExpenseImports}
              defaultCurrency={defaultCurrency}
              actions={actions}
            />
          </div>

          <div className="min-w-0">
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

function DebtsLoadingState() {
  return (
    <main
      aria-busy="true"
      className="page-wrap debts-page-wrap flex flex-1 flex-col gap-3 px-4 pt-4 pb-16 lg:pt-0"
    >
      <span className="sr-only">Loading your month</span>
      <div className="animate-pulse pb-6">
        <div className="bg-muted h-9 w-44 rounded-sm" />
        <div className="mt-6 mb-4 flex gap-8">
          <div className="bg-muted h-12 w-36 rounded-sm" />
          <div className="bg-muted h-12 w-36 rounded-sm" />
        </div>
      </div>
      <div className="border-border grid animate-pulse gap-x-8 gap-y-10 border-t pt-6 lg:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, column) => (
          <div key={column}>
            <div className="bg-muted mb-4 h-7 w-32 rounded-sm" />
            {Array.from({ length: 4 }, (_row, index) => (
              <div key={index} className="border-border border-t py-4">
                <div className="bg-muted h-4 w-2/3 rounded-sm" />
                <div className="bg-muted mt-2 h-3 w-1/3 rounded-sm" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </main>
  )
}
