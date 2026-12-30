import { parseExpenseDescription } from '@/lib/expense-description'
import { dateKey } from '@/lib/month-forecast'
import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  Cloud,
  Music,
  Wifi,
  Plus,
  Repeat2,
  Check,
  Clock3,
  ChevronRight,
  CircleSlash,
  MoreVertical,
  Pencil,
  Play,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { categoryColorVar } from '@/lib/category-colors'
import { formatTotals, formatMonth } from '@/lib/month-format'
import { RecurringPaymentEditor } from './recurring-payment-form'
import { AnimatedCurrencyValue } from '@/features/finance/shared'
import type { FinanceActions } from '@/features/finance/shared'
import type {
  Expense,
  RecurringPayment,
  RecurringPaymentCheck,
} from '@/lib/finance'
import { sumByCurrency } from '@/lib/month-calendar'
import { detectRecurringMatches } from '@/lib/recurring-match'
import { useRecurringPaymentsColumn } from '../hooks/use-recurring-payments-column'
import { recurringPaymentToDraft } from '../utils/recurring-payment-draft'

interface RecurringPaymentsColumnProps {
  /** Month shown, as YYYY-MM. */
  monthKey: string
  recurringPayments: RecurringPayment[]
  /** Paid state, for every month. */
  recurringPaymentChecks: RecurringPaymentCheck[]
  /** Used to detect a charge that was already imported from email. */
  expenses: Expense[]
  usdPenRate: number
  defaultCurrency: string
  enabledCurrencies: string[]
  actions: FinanceActions
}

export function RecurringPaymentsColumn({
  monthKey: currentMonth,
  recurringPayments,
  recurringPaymentChecks,
  expenses,
  usdPenRate,
  defaultCurrency,
  enabledCurrencies,
  actions,
}: RecurringPaymentsColumnProps) {
  const today = dateKey(new Date())
  const isPast = currentMonth < today.slice(0, 7)
  const paidAmounts = useMemo(
    () =>
      new Map(
        recurringPaymentChecks
          .filter((check) => check.month === currentMonth)
          .map((check) => [check.recurringPaymentId, check.amount]),
      ),
    [recurringPaymentChecks, currentMonth],
  )
  // Most charges arrive as an imported expense, so matching them is what makes
  // the paid state show up without anyone clicking anything.
  const detectedMatches = useMemo(
    () =>
      detectRecurringMatches(
        recurringPayments,
        expenses,
        currentMonth,
        usdPenRate,
      ),
    [currentMonth, expenses, recurringPayments, usdPenRate],
  )
  const {
    cancelPayment,
    closeCreateForm,
    closeEditForm,
    commitEditField,
    createError,
    createInitialDraft,
    editingPayment,
    editingPaymentId,
    openCreateForm,
    openEditForm,
    reactivatePayment,
    removePayment,
    showCreateForm,
    submitCreatePayment,
  } = useRecurringPaymentsColumn({
    actions,
    recurringPayments,
    defaultCurrency,
    enabledCurrencies,
  })

  const lastDay = new Date(
    Date.UTC(
      Number(currentMonth.slice(0, 4)),
      Number(currentMonth.slice(5)),
      0,
    ),
  ).getUTCDate()
  const rows = recurringPayments
    .map((payment) => {
      const day = Math.min(lastDay, Math.max(1, Math.round(payment.dueDay)))
      const date = currentMonth + '-' + String(day).padStart(2, '0')
      const paid =
        paidAmounts.has(payment.id) || detectedMatches.has(payment.id)
      const group =
        payment.status === 'paused'
          ? 'Paused'
          : payment.status === 'cancelled'
            ? 'Cancelled'
            : date < payment.startDate ||
                (payment.endDate && date > payment.endDate)
              ? 'Not this month'
              : paid
                ? 'Paid'
                : 'Still due'
      const match = detectedMatches.get(payment.id)?.expense
      const amount =
        match?.amount ?? (paidAmounts.get(payment.id) || payment.amount)
      const currency = match?.currency ?? payment.currency
      return { payment, date, group, day, amount, currency }
    })
    .sort(
      (a, b) =>
        a.day - b.day || a.payment.startDate.localeCompare(b.payment.startDate),
    )
  const shortMonth = formatMonth(currentMonth).slice(0, 3)
  const [annual, setAnnual] = useState(false)
  const scheduled = rows.filter(
    (row) => row.group === 'Paid' || row.group === 'Still due',
  )
  const inactive = rows.filter(
    (row) => row.group !== 'Paid' && row.group !== 'Still due',
  )
  const [showInactive, setShowInactive] = useState(false)
  function subtotal(items: typeof rows, multiplier = 1) {
    return formatTotals(
      sumByCurrency(
        items.map(({ amount, currency }) => ({
          amount: amount * multiplier,
          currency: currency.toUpperCase(),
        })),
      ),
      defaultCurrency,
    )
  }
  const total = subtotal(scheduled, annual ? 12 : 1)
  const pending = scheduled.filter((row) => row.group === 'Still due')
  const overdue = pending.filter((row) => !isPast && row.date < today)
  const upcoming = pending.filter((row) => isPast || row.date >= today)
  const paid = scheduled.filter((row) => row.group === 'Paid')
  const [showPaid, setShowPaid] = useState(false)
  const [cancelling, setCancelling] = useState<RecurringPayment | null>(null)
  const [error, setError] = useState('')
  const [lastPaid, setLastPaid] = useState<{
    id: string
    month: string
  } | null>(null)
  const recent = paid.find(
    (row) =>
      lastPaid?.month === currentMonth &&
      row.payment.id === lastPaid.id &&
      !detectedMatches.has(row.payment.id),
  )
  async function togglePaid(id: string, mark: boolean) {
    setError('')
    setLastPaid(mark ? { id, month: currentMonth } : null)
    try {
      await actions.setRecurringPaymentCheck({
        id,
        month: currentMonth,
        paid: mark,
      })
    } catch {
      setError('Could not save the payment. Please try again.')
    }
  }
  const sections: { key: string; items: typeof rows }[] = []
  if (annual) sections.push({ key: 'annual', items: scheduled })
  else {
    for (const row of pending) {
      const last = sections.at(-1)
      if (last?.key === row.date) last.items.push(row)
      else sections.push({ key: row.date, items: [row] })
    }
    if (paid.length) sections.push({ key: 'paid', items: paid })
  }
  if (showInactive) sections.push({ key: 'inactive', items: inactive })
  return (
    <section
      aria-label="Recurring payments"
      className="border-border border-t pt-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <div className="flex items-center gap-1">
            <h2 className="text-lg font-medium">Recurring payments</h2>
            <button
              type="button"
              className="hover:bg-hover rounded p-1"
              aria-label="Add recurring payment"
              onClick={openCreateForm}
            >
              <Plus className="size-4" />
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            <span className="font-mono text-foreground">{total}</span>{' '}
            {annual ? 'per year · month × 12' : 'per month'}
          </p>
        </div>
        <div className="flex gap-4">
          {['Month', 'Year'].map((label, i) => (
            <button
              key={label}
              type="button"
              className={
                annual === Boolean(i)
                  ? 'border-b-2 border-foreground py-1 text-sm'
                  : 'text-muted-foreground border-b-2 border-transparent py-1 text-sm hover:text-foreground'
              }
              aria-pressed={annual === Boolean(i)}
              onClick={() => setAnnual(Boolean(i))}
            >
              {label}
            </button>
          ))}
        </div>
      </header>
      {error && (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      )}
      {!annual && scheduled.length > 0 && (
        <div className="mb-4">
          <div className="flex justify-between text-xs">
            <span>
              {paid.length} of {scheduled.length} paid
            </span>
            <span className="text-muted-foreground">
              {overdue.length
                ? overdue.length + ' overdue'
                : pending.length
                  ? pending.length + (isPast ? ' not marked paid' : ' pending')
                  : 'All paid'}
            </span>
          </div>
          <div aria-hidden="true" className="mt-2 flex h-1.5 gap-1">
            {[...paid, ...overdue, ...upcoming].map(
              ({ payment, group, date }) => (
                <span
                  key={payment.id}
                  className={`flex-1 rounded-sm ${group === 'Paid' ? 'bg-success' : !isPast && date < today ? 'bg-danger' : 'bg-border-strong'}`}
                />
              ),
            )}
          </div>
        </div>
      )}
      {rows.length ? (
        <div>
          {sections.map(({ key, items }) => {
            const first = items[0]
            const isDue = !annual && first?.group === 'Still due'
            const lateDays =
              isDue && !isPast && first.date < today
                ? Number(today.slice(8)) - first.day
                : 0
            const label = lateDays
              ? `${lateDays} ${lateDays === 1 ? 'day' : 'days'} overdue`
              : isPast
                ? 'Not marked paid'
                : first?.date === today
                  ? 'Due today'
                  : 'Upcoming'
            return (
              <div key={key} className="@container">
                {isDue && (
                  <div className="border-border mt-3 mb-1 flex items-center flex-wrap justify-between gap-2 border-t pt-3 text-xs">
                    <h3 className="flex gap-1.5 items-center flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${lateDays ? 'text-danger' : isPast ? 'text-muted-foreground' : 'text-warning'}`}
                      >
                        <Clock3 className="size-3.5" />
                        {label}
                      </span>
                      {first.date !== today && (
                        <time
                          className="text-muted-foreground"
                          dateTime={first.date}
                        >
                          · {isPast ? '' : 'Due '}
                          {shortMonth} {first.day}
                        </time>
                      )}
                    </h3>
                    <span className="font-mono font-medium">
                      {subtotal(items)}
                    </span>
                  </div>
                )}
                {key === 'paid' && (
                  <button
                    type="button"
                    aria-expanded={showPaid}
                    onClick={() => setShowPaid(!showPaid)}
                    className="bg-muted hover:bg-hover mt-3 flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-xs"
                  >
                    <span className="flex gap-2 items-center">
                      <ChevronRight
                        className={`size-3.5 ${showPaid ? 'rotate-90' : ''}`}
                      />
                      <Check className="text-success size-4" />
                      Paid ({items.length})
                    </span>
                    <span className="font-mono">{subtotal(items)}</span>
                  </button>
                )}
                {(key !== 'paid' || showPaid) &&
                  items.map(
                    ({ payment, date, day, amount, currency, group }) => {
                      const scheduledHere =
                        group === 'Still due' || group === 'Paid'
                      const Icon = /internet|wifi|fiber/i.test(payment.name)
                        ? Wifi
                        : /cloud|storage/i.test(payment.name)
                          ? Cloud
                          : /music|spotify/i.test(payment.name)
                            ? Music
                            : Repeat2
                      const isPaused = payment.status === 'paused'
                      const isCancelled = payment.status === 'cancelled'
                      const manualPaid = paidAmounts.has(payment.id)
                      const detected = detectedMatches.get(payment.id) ?? null
                      const isPaid = manualPaid || Boolean(detected)
                      const isMatchOnly = Boolean(detected)
                      const paidHint =
                        manualPaid && !detected
                          ? `Marked paid for ${currentMonth}`
                          : detected
                            ? `Paid · matched "${parseExpenseDescription(detected.expense.description).title}" on ${detected.expense.spentAt}`
                            : `Mark ${currentMonth} as paid`
                      const rowClassName = isCancelled
                        ? 'opacity-55 hover:opacity-80'
                        : isPaused
                          ? 'opacity-75 hover:opacity-100'
                          : ''
                      return (
                        <div
                          key={payment.id}
                          className={`hover:bg-hover rounded-sm ${isDue ? 'border-border border-b last:border-b-0' : ''} ${rowClassName}`}
                        >
                          <div
                            className={`flex items-center gap-1 sm:gap-2 ${isDue ? 'min-h-13' : 'min-h-10'}`}
                          >
                            <button
                              type="button"
                              className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left"
                              onClick={() => openEditForm(payment.id)}
                            >
                              <span
                                className="grid size-6 shrink-0 place-items-center rounded-md text-background"
                                style={{
                                  backgroundColor: `var(${categoryColorVar(payment.category)})`,
                                }}
                              >
                                <Icon className="size-4" />
                              </span>
                              <span className="min-w-0 truncate text-sm">
                                {payment.name}
                                {!scheduledHere ? ' · ' + group : ''}
                              </span>
                              <span className="min-w-0 flex-1 border-b border-dotted border-border-strong" />
                              {scheduledHere && !annual && isPaid && (
                                <time
                                  dateTime={date}
                                  className="shrink-0 text-xs text-muted-foreground"
                                >
                                  {shortMonth} {day}
                                </time>
                              )}
                              <AnimatedCurrencyValue
                                className={`ml-auto column-row-amount ${
                                  isCancelled || isPaid
                                    ? 'text-muted-foreground'
                                    : ''
                                }`}
                                currency={currency}
                                value={
                                  annual && scheduledHere ? amount * 12 : amount
                                }
                              />
                            </button>
                            {scheduledHere && !annual ? (
                              <button
                                type="button"
                                aria-pressed={isPaid}
                                aria-disabled={isMatchOnly || undefined}
                                aria-label={
                                  isPaid
                                    ? detected
                                      ? payment.name + ' · ' + paidHint
                                      : 'Undo payment · ' + payment.name
                                    : 'Mark paid · ' + payment.name
                                }
                                title={
                                  manualPaid && !detected
                                    ? `${paidHint} · click to undo`
                                    : paidHint
                                }
                                className={
                                  isPaid
                                    ? `flex size-10 lg:size-7 shrink-0 items-center justify-center rounded-full text-success ${isMatchOnly ? 'cursor-default' : 'hover:bg-success/15'}`
                                    : 'inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-md bg-foreground text-background px-2.5 text-xs font-medium hover:opacity-85 lg:h-8'
                                }
                                onClick={(event) => {
                                  event.stopPropagation()
                                  if (isMatchOnly) {
                                    return
                                  }
                                  void togglePaid(payment.id, !isPaid)
                                }}
                                onPointerDown={(event) =>
                                  event.stopPropagation()
                                }
                              >
                                {isPaid ? (
                                  <CheckCircle2 className="h-4 w-4" />
                                ) : (
                                  <>
                                    <Check className="hidden size-3.5 @[22rem]:block" />
                                    Mark paid
                                  </>
                                )}
                              </button>
                            ) : null}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  className="column-row-icon size-10 lg:size-7"
                                  size="icon"
                                  variant="ghost"
                                  aria-label={`Actions for ${payment.name}`}
                                  onClick={(event) => event.stopPropagation()}
                                  onPointerDown={(event) =>
                                    event.stopPropagation()
                                  }
                                >
                                  <MoreVertical className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align="end"
                                onClick={(event) => event.stopPropagation()}
                              >
                                <DropdownMenuItem
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    openEditForm(payment.id)
                                  }}
                                >
                                  <Pencil className="h-4 w-4" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-danger"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    setCancelling(payment)
                                  }}
                                  disabled={isCancelled}
                                >
                                  <CircleSlash className="h-4 w-4" />
                                  Cancel recurring payment
                                </DropdownMenuItem>
                                {isPaused || isCancelled ? (
                                  <DropdownMenuItem
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      reactivatePayment(payment.id)
                                    }}
                                  >
                                    <Play className="h-4 w-4" />
                                    {isCancelled ? 'Reactivate' : 'Set active'}
                                  </DropdownMenuItem>
                                ) : null}
                                {isCancelled ? (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      className="text-danger"
                                      onClick={(event) => {
                                        event.stopPropagation()
                                        removePayment(payment.id)
                                      }}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                      Delete recurring payment
                                    </DropdownMenuItem>
                                  </>
                                ) : null}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>
                      )
                    },
                  )}
              </div>
            )
          })}
          {!annual && recent && (
            <div
              role="status"
              className="mt-3 flex justify-between items-center text-xs gap-2"
            >
              <span className="text-success truncate">
                {recent.payment.name} marked paid
              </span>
              <button
                type="button"
                onClick={() => void togglePaid(recent.payment.id, false)}
                className="underline underline-offset-4"
              >
                Undo
              </button>
            </div>
          )}
          {inactive.length > 0 && (
            <button
              type="button"
              className="ml-auto block text-xs text-muted-foreground py-2 underline underline-offset-2"
              aria-expanded={showInactive}
              onClick={() => setShowInactive(!showInactive)}
            >
              {showInactive ? 'Hide' : 'Show'} inactive ({inactive.length})
            </button>
          )}
        </div>
      ) : (
        <p className="column-empty">
          No recurring payments yet. Add rent, internet or subscriptions so they
          count from day one.
        </p>
      )}

      <Dialog
        open={!!cancelling}
        onOpenChange={(open) => {
          if (!open) setCancelling(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="pr-8">
              Cancel {cancelling?.name}?
            </DialogTitle>
            <DialogDescription>
              This stops tracking this recurring payment in Trytracker. Recorded
              payments stay in your spending history. To stop charges, cancel
              with the provider too.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2 mt-5">
            <Button variant="outline" onClick={() => setCancelling(null)}>
              Keep payment
            </Button>
            <Button
              className="bg-danger text-background"
              onClick={async () => {
                if (!cancelling) return
                const id = cancelling.id
                setError('')
                setCancelling(null)
                try {
                  await cancelPayment(id)
                } catch {
                  setError('Could not cancel the payment. Please try again.')
                }
              }}
            >
              Cancel recurring payment
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {editingPayment ? (
        <Dialog
          open={Boolean(editingPaymentId)}
          onOpenChange={(open) => !open && closeEditForm()}
        >
          <DialogContent className="max-h-[92vh] overflow-y-auto p-5 sm:p-6">
            <DialogHeader className="sr-only">
              <DialogTitle>Edit recurring payment</DialogTitle>
              <DialogDescription>
                Adjust amount, schedule, currency, and status in one view.
              </DialogDescription>
            </DialogHeader>
            <RecurringPaymentEditor
              busy={actions.isWorking}
              initialDraft={recurringPaymentToDraft(editingPayment)}
              enabledCurrencies={enabledCurrencies}
              defaultCurrency={defaultCurrency}
              mode="edit"
              onFieldCommit={commitEditField}
            />
          </DialogContent>
        </Dialog>
      ) : null}

      <Dialog
        open={showCreateForm}
        onOpenChange={(open) => !open && closeCreateForm()}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto p-5 sm:p-6">
          <DialogHeader className="sr-only">
            <DialogTitle>New recurring payment</DialogTitle>
            <DialogDescription>
              Create a recurring payment with amount, due day, and start date.
            </DialogDescription>
          </DialogHeader>
          <RecurringPaymentEditor
            busy={actions.isWorking}
            initialDraft={createInitialDraft}
            enabledCurrencies={enabledCurrencies}
            defaultCurrency={defaultCurrency}
            mode="create"
            onCancel={closeCreateForm}
            submitError={createError}
            onSubmit={submitCreatePayment}
          />
        </DialogContent>
      </Dialog>
    </section>
  )
}
