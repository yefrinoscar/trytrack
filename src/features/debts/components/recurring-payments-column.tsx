import { parseExpenseDescription } from '@/lib/expense-description'
import { dateKey } from '@/lib/month-forecast'
import { useMemo } from 'react'
import {
  CheckCircle2,
  Circle,
  CircleSlash,
  Repeat2,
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
import { ColumnHeaderButton } from './column-header'
import { SectionPanel } from './section-panel'
import { formatTotals } from '@/lib/month-format'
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
      return { payment, date, group, day }
    })
    .sort(
      (a, b) =>
        a.day - b.day || a.payment.startDate.localeCompare(b.payment.startDate),
    )
  const sections = [
    'Still due',
    'Paid',
    'Not this month',
    'Paused',
    'Cancelled',
  ].map((title) => {
    const items = rows.filter((row) => row.group === title)
    const total = formatTotals(
      sumByCurrency(
        items.map(({ payment }) => ({
          amount: paidAmounts.get(payment.id) ?? payment.amount,
          currency: payment.currency.toUpperCase(),
        })),
      ),
      // A zero reads in the currency of the payments, not the default one.
      recurringPayments.at(0)?.currency ?? defaultCurrency,
    )
    return { title, items, total }
  })
  const month = new Date(currentMonth + '-01T00:00:00').toLocaleString('en', {
    month: 'short',
  })
  return (
    <SectionPanel
      title="Recurring payments"
      tone="fixed"
      icon={Repeat2}
      className="[&_header_p]:whitespace-normal"
      summary={
        <>
          Paid {sections[1].total} · {isPast ? 'Not marked paid' : 'Still due'}{' '}
          {sections[0].total}
        </>
      }
      action={
        <ColumnHeaderButton onClick={openCreateForm}>Add</ColumnHeaderButton>
      }
      bodyClassName="px-4"
    >
      {rows.length ? (
        <div>
          {sections
            .filter((section) => section.items.length)
            .map((section) => (
              <section key={section.title}>
                <h3 className="flex justify-between gap-2 py-2 text-xs font-medium text-muted-foreground">
                  {isPast && section.title === 'Still due'
                    ? 'Not marked paid'
                    : section.title}
                  {section.title !== 'Paused' &&
                    section.title !== 'Cancelled' && (
                      <span className="font-mono text-right">
                        {section.total}
                      </span>
                    )}
                </h3>
                <div className="column-rows">
                  {section.items.map(({ payment, date, day }) => {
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
                    const isLate =
                      !isPast && section.title === 'Still due' && date < today
                    return (
                      <div
                        key={payment.id}
                        className={`column-row py-0! ${rowClassName}`}
                      >
                        <div className="flex min-h-10 items-center gap-1 sm:gap-2">
                          <button
                            type="button"
                            className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left"
                            onClick={() => openEditForm(payment.id)}
                            title={payment.category}
                          >
                            <time
                              dateTime={date}
                              className="w-11 shrink-0 text-xs text-kind-fixed"
                            >
                              {month} {day}
                            </time>
                            <span className="column-row-title min-w-0 truncate">
                              {payment.name}
                            </span>
                            {isLate && (
                              <span className="text-danger text-xs">Late</span>
                            )}
                            <AnimatedCurrencyValue
                              className={`ml-auto column-row-amount ${
                                isCancelled || isPaid
                                  ? 'text-muted-foreground'
                                  : ''
                              }`}
                              currency={payment.currency}
                              value={
                                paidAmounts.get(payment.id) ?? payment.amount
                              }
                            />
                          </button>
                          {!isCancelled ? (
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
                  })}
                </div>
              </section>
            ))}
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
    </SectionPanel>
  )
}
