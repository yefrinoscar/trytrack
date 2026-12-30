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
  Circle,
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
  const total = formatTotals(
    sumByCurrency(
      scheduled.map(({ amount, currency }) => ({
        amount: amount * (annual ? 12 : 1),
        currency: currency.toUpperCase(),
      })),
    ),
    defaultCurrency,
  )
  return (
    <section
      aria-label="Recurring payments"
      className="border-border border-t pt-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 pb-3">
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
      <div className="mb-1 flex items-center justify-between gap-2 rounded-sm bg-[color-mix(in_srgb,var(--foreground)_8%,var(--background))] px-2.5 py-2 text-xs">
        <span>{annual ? 'Annualized cost · month × 12' : 'Monthly cost'}</span>
        <span className="text-right font-mono">{total}</span>
      </div>
      {rows.length ? (
        <div>
          {inactive.length > 0 && (
            <button
              type="button"
              className="float-right text-xs text-muted-foreground py-2 underline underline-offset-2"
              onClick={() => setShowInactive(!showInactive)}
            >
              {showInactive ? 'Hide' : 'Show'} inactive ({inactive.length})
            </button>
          )}
          <div className="clear-both">
            {(showInactive ? [...scheduled, ...inactive] : scheduled).map(
              ({ payment, date, amount, currency, group }) => {
                const scheduledHere = group === 'Still due' || group === 'Paid'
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
                const isLate = !isPast && group === 'Still due' && date < today
                return (
                  <div
                    key={payment.id}
                    className={`hover:bg-hover rounded-sm ${rowClassName}`}
                  >
                    <div className="flex min-h-10 items-center gap-1 sm:gap-2">
                      <button
                        type="button"
                        className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left"
                        onClick={() => openEditForm(payment.id)}
                        title={payment.category + ' · ' + date + ' · ' + group}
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
                        <span className="min-w-1 flex-1 border-b border-dotted border-border-strong" />
                        {scheduledHere && !annual && (
                          <time
                            dateTime={date}
                            className="shrink-0 text-xs text-muted-foreground"
                          >
                            {shortMonth} {Number(date.slice(8))}
                          </time>
                        )}
                        {isLate && (
                          <span className="text-danger text-xs">Late</span>
                        )}
                        <AnimatedCurrencyValue
                          className={`ml-auto column-row-amount ${
                            isCancelled || isPaid ? 'text-muted-foreground' : ''
                          }`}
                          currency={currency}
                          value={annual && scheduledHere ? amount * 12 : amount}
                        />
                      </button>
                      {scheduledHere && !annual ? (
                        <button
                          type="button"
                          aria-pressed={isPaid}
                          aria-disabled={isMatchOnly || undefined}
                          aria-label={payment.name + ' · ' + paidHint}
                          title={
                            manualPaid && !detected
                              ? `${paidHint} · click to undo`
                              : paidHint
                          }
                          className={`flex size-10 lg:size-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                            isMatchOnly
                              ? 'text-success cursor-default'
                              : isPaid
                                ? 'text-success hover:bg-success/15'
                                : 'text-foreground-faint hover:bg-muted hover:text-foreground'
                          }`}
                          onClick={(event) => {
                            event.stopPropagation()
                            if (isMatchOnly) {
                              return
                            }
                            void actions.setRecurringPaymentCheck({
                              id: payment.id,
                              month: currentMonth,
                              paid: !isPaid,
                            })
                          }}
                          onPointerDown={(event) => event.stopPropagation()}
                        >
                          {isPaid ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            <Circle className="h-4 w-4" />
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
                            onPointerDown={(event) => event.stopPropagation()}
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
                              cancelPayment(payment.id)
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
        </div>
      ) : (
        <p className="column-empty">
          No recurring payments yet. Add rent, internet or subscriptions so they
          count from day one.
        </p>
      )}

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
