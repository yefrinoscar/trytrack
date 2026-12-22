import { useMemo } from 'react'
import {
  CheckCircle2,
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
import { ColumnHeader } from './column-header'
import { RecurringPaymentEditor } from './recurring-payment-form'
import {
  AnimatedCurrencyValue,
  sortByDateAscending,
} from '@/features/finance/shared'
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
  recurringPayments: RecurringPayment[]
  /** Paid state for the current month. */
  recurringPaymentChecks: RecurringPaymentCheck[]
  /** Used to detect a charge that was already imported from email. */
  expenses: Expense[]
  usdPenRate: number
  defaultCurrency: string
  enabledCurrencies: string[]
  actions: FinanceActions
}

export function RecurringPaymentsColumn({
  recurringPayments,
  recurringPaymentChecks,
  expenses,
  usdPenRate,
  defaultCurrency,
  enabledCurrencies,
  actions,
}: RecurringPaymentsColumnProps) {
  // The card only ever shows this month's paid state.
  const currentMonth = new Date().toISOString().slice(0, 7)
  const manuallyPaidIds = useMemo(
    () =>
      new Set(recurringPaymentChecks.map((check) => check.recurringPaymentId)),
    [recurringPaymentChecks],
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

  const perMonth = useMemo(
    () =>
      sumByCurrency(
        recurringPayments
          .filter((payment) => payment.status === 'active')
          .map((payment) => ({
            amount: payment.amount,
            currency: payment.currency.toUpperCase(),
          })),
      ),
    [recurringPayments],
  )

  const sortedRecurringPayments = useMemo(
    () => sortByDateAscending(recurringPayments, (item) => item.startDate),
    [recurringPayments],
  )

  const recurringPaymentSections = useMemo(() => {
    const sortPayments = (items: RecurringPayment[]) =>
      [...items].sort((left, right) => {
        const dueDayDiff = (left.dueDay ?? 1) - (right.dueDay ?? 1)

        if (dueDayDiff !== 0) {
          return dueDayDiff
        }

        return (
          new Date(left.startDate).getTime() -
          new Date(right.startDate).getTime()
        )
      })

    const active = sortedRecurringPayments.filter(
      (payment) => payment.status === 'active',
    )
    const paused = sortedRecurringPayments.filter(
      (payment) => payment.status === 'paused',
    )
    const cancelled = sortedRecurringPayments.filter(
      (payment) => payment.status === 'cancelled',
    )

    return [
      {
        key: 'active',
        title: 'Active',
        description: 'Included in monthly totals.',
        labelClassName:
          'bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-success',
        items: sortPayments(active),
      },
      {
        key: 'paused',
        title: 'Paused',
        description: 'Temporarily excluded until reactivated.',
        labelClassName:
          'bg-[color-mix(in_srgb,var(--warning)_16%,transparent)] text-warning',
        items: sortPayments(paused),
      },
      {
        key: 'cancelled',
        title: 'Cancelled',
        description: 'Kept as history and shown last.',
        labelClassName:
          'bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-danger',
        items: sortPayments(cancelled),
      },
    ].filter((section) => section.items.length > 0)
  }, [sortedRecurringPayments])

  return (
    <div className="w-full">
      <ColumnHeader
        actionLabel="Add payment"
        perMonth={perMonth}
        title="Fixed payments"
        usdPenRate={usdPenRate}
        onAction={openCreateForm}
      />

      {recurringPaymentSections.length ? (
        <div className="space-y-4">
          {recurringPaymentSections.map((section) => (
            <section key={section.key} className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold tracking-tight text-foreground">
                      {section.title}
                    </h3>
                    <span
                      className={`rounded-[5px] px-1.5 py-0.5 text-xs font-medium ${section.labelClassName}`}
                    >
                      {section.items.length}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {section.description}
                  </p>
                </div>
              </div>

              <div className="border-border border-b">
                {section.items.map((payment) => {
                  const now = new Date()
                  const dueDayNum = payment.dueDay ?? 1
                  const nextDueDate = new Date(
                    now.getFullYear(),
                    now.getMonth(),
                    dueDayNum,
                  )
                  const pDay = dueDayNum
                  const isPaused = payment.status === 'paused'
                  const isCancelled = payment.status === 'cancelled'
                  const manualPaid = manuallyPaidIds.has(payment.id)
                  const detected = detectedMatches.get(payment.id) ?? null
                  const isPaid = manualPaid || Boolean(detected)
                  // Unpaid stays on this month's date even when it is late, so
                  // the row agrees with the calendar.
                  if (isPaid) {
                    nextDueDate.setMonth(nextDueDate.getMonth() + 1)
                  }
                  const pMonth = nextDueDate.toLocaleString('en', {
                    month: 'short',
                  })
                  const paidHint = manualPaid
                    ? `Marked paid for ${currentMonth}`
                    : detected
                      ? `Paid · matched "${detected.expense.description}" on ${detected.expense.spentAt}`
                      : `Mark ${currentMonth} as paid`
                  const rowClassName = isCancelled
                    ? 'opacity-55 hover:opacity-80'
                    : isPaused
                      ? 'opacity-75 hover:opacity-100'
                      : ''
                  const isLate =
                    payment.status === 'active' &&
                    !isPaid &&
                    dueDayNum < now.getDate()
                  const paymentMonthClassName =
                    isCancelled || isLate
                      ? 'text-danger'
                      : isPaused
                        ? 'text-warning'
                        : 'text-kind-fixed'

                  return (
                    <div
                      key={payment.id}
                      className={`border-border hover:bg-hover focus-visible:outline-foreground cursor-pointer border-t py-3 transition-colors focus-visible:outline-2 ${rowClassName}`}
                      onClick={() => openEditForm(payment.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          openEditForm(payment.id)
                        }
                      }}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex w-10 shrink-0 flex-col items-start">
                          <span className={`text-xs ${paymentMonthClassName}`}>
                            {pMonth}
                          </span>
                          <span className="text-foreground font-mono text-lg leading-tight font-medium">
                            {pDay}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-base font-medium text-foreground">
                            {payment.name}
                          </p>
                          <p className="mt-0.5 text-xs text-foreground-faint">
                            {payment.category}
                            {isLate ? (
                              <span className="text-danger"> · Late</span>
                            ) : null}
                          </p>
                        </div>
                        <AnimatedCurrencyValue
                          className={`self-center font-mono text-sm ${
                            isCancelled
                              ? 'text-muted-foreground'
                              : isPaid
                                ? 'text-muted-foreground'
                                : 'text-foreground'
                          }`}
                          currency={payment.currency}
                          value={payment.amount}
                        />
                        {!isCancelled ? (
                          <button
                            type="button"
                            aria-pressed={isPaid}
                            aria-label={paidHint}
                            title={
                              isPaid ? `${paidHint} · click to undo` : paidHint
                            }
                            className={`tap-target flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors ${
                              isPaid
                                ? 'text-success hover:bg-success/15'
                                : 'text-foreground-faint hover:bg-muted hover:text-foreground'
                            }`}
                            onClick={(event) => {
                              event.stopPropagation()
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
                              className="tap-target h-6 w-6 self-center"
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
                                  Delete payment
                                </DropdownMenuItem>
                              </>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <p className="border-border text-muted-foreground border-t py-4 text-sm">
          No fixed payments yet. Add rent, internet or subscriptions so they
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
    </div>
  )
}
