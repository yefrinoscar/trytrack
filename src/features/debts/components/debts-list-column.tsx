import { useSyncExternalStore, useRef } from 'react'
import { ChevronRight, Landmark } from 'lucide-react'
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import { sumByCurrency } from '@/lib/month-calendar'
import { formatDay, formatMonth } from '@/lib/month-format'
import { dateKey } from '@/lib/month-forecast'
import { formatCurrency } from '@/lib/finance'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { FinanceActions } from '@/features/finance/shared'
import { getDebtPlannedPayment } from '@/lib/finance'
import type { Debt } from '@/lib/finance'

import { useDebtsListColumn } from '../hooks/use-debts-list-column'
import { debtToDraft } from '../utils/debt-draft'
import { ColumnHeaderButton } from './column-header'
import { DebtEditor } from './debt-editor'
import { DebtInstallmentPanel } from './debt-installment-panel'
import { DebtListItem, nextDebtAmount } from './debt-list-item'

interface DebtsListColumnProps {
  /** Month shown, as YYYY-MM. */
  monthKey: string
  debts: Debt[]
  usdPenRate: number
  defaultCurrency: string
  enabledCurrencies: string[]
  actions: FinanceActions
}

export function DebtsListColumn({
  monthKey,
  debts,
  defaultCurrency,
  enabledCurrencies,
  actions,
}: DebtsListColumnProps) {
  const {
    closeCreateDebtForm,
    closeEditDebtForm,
    commitEditField,
    createInitialDraft,
    debtScope,
    editingDebt,
    editingDebtId,
    openCreateDebtForm,
    openEditDebtForm,
    payNextInstallment,
    undoDebtPayment,
    setInstallmentAmount,
    paymentActionError,
    removeDebt,
    showCreateDebt,
    createDebtError,
    submitCreateDebt,
  } = useDebtsListColumn({
    actions,
    debts,
    defaultCurrency,
    enabledCurrencies,
  })

  const phone = useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia('(width < 640px)').matches,
    () => false,
  )
  const panel = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  function restoreFocus(event: Event) {
    event.preventDefault()
    const target = returnFocus.current
    if (target?.isConnected) target.focus()
    else panel.current?.querySelector('button')?.focus()
  }
  const active = debtScope.filter((d) => d.status !== 'closed' && d.balance > 0)
  const isPast = monthKey < dateKey(new Date()).slice(0, 7)
  // What was paid in the month shown, also on debts closed since.
  const paid = sumByCurrency(
    debts.flatMap((debt) =>
      (debt.installmentPayments ?? [])
        .filter((payment) => payment.paidAt.startsWith(monthKey))
        .map((payment) => ({
          amount: payment.amountPaid,
          currency: debt.currency.toUpperCase(),
        })),
    ),
  )
  const currencies = [
    ...new Set([
      ...active.map((d) => d.currency.toUpperCase()),
      ...(isPast ? paid.map((row) => row.currency) : []),
    ]),
  ]
  return (
    <Sheet>
      <SheetTrigger asChild>
        <button
          type="button"
          className="bg-card border-border hover:bg-hover flex w-full min-w-0 flex-wrap items-center gap-3 rounded-md border px-4 py-3 text-left"
        >
          <span className="flex items-center gap-2 text-sm font-medium">
            <Landmark className="size-4 text-kind-debt" />
            Debts
          </span>
          <span className="flex min-w-0 flex-1 basis-64 flex-col gap-2 text-xs">
            {currencies.length
              ? currencies.map((currency) => {
                  const group = active.filter(
                    (d) => d.currency.toUpperCase() === currency,
                  )
                  const next = group.at(0)
                  return (
                    <span
                      key={currency}
                      className="flex flex-wrap justify-between gap-2 text-muted-foreground"
                    >
                      <span>
                        {isPast ? 'Remaining today' : 'Remaining'}
                        <strong className="block font-mono text-foreground">
                          {formatCurrency(
                            group.reduce((sum, d) => sum + d.balance, 0),
                            currency,
                          )}
                        </strong>
                      </span>
                      <span>
                        {isPast
                          ? `Paid in ${formatMonth(monthKey).split(' ')[0]}`
                          : 'Per month'}
                        <strong className="block font-mono text-foreground">
                          {formatCurrency(
                            isPast
                              ? (paid.find((row) => row.currency === currency)
                                  ?.amount ?? 0)
                              : group.reduce(
                                  (sum, d) => sum + getDebtPlannedPayment(d),
                                  0,
                                ),
                            currency,
                          )}
                        </strong>
                      </span>
                      {next ? (
                        <span>
                          Next · {formatDay(next.dueDate)}{' '}
                          {next.dueDate < dateKey(new Date()) && (
                            <strong className="text-danger">Late</strong>
                          )}
                          <strong className="block font-mono text-foreground">
                            {formatCurrency(nextDebtAmount(next), currency)}
                          </strong>
                        </span>
                      ) : null}
                    </span>
                  )
                })
              : debts.length
                ? 'All debts closed'
                : 'No debts'}
          </span>
          <ChevronRight className="size-4" />
        </button>
      </SheetTrigger>
      <SheetContent
        ref={panel}
        side={phone ? 'bottom' : 'right'}
        className="flex max-h-[88dvh] flex-col p-4 sm:max-h-none sm:max-w-lg"
      >
        <div className="flex min-h-10 items-center justify-between pr-12">
          <SheetTitle>Debts</SheetTitle>
          <SheetDescription className="sr-only">
            Manage debts and installments.
          </SheetDescription>
          <ColumnHeaderButton
            onClick={() => {
              returnFocus.current =
                panel.current?.querySelector('button') ?? null
              openCreateDebtForm()
            }}
          >
            Add debt
          </ColumnHeaderButton>
        </div>
        {paymentActionError && !editingDebt && (
          <p role="alert" className="text-danger text-sm">
            {paymentActionError}
          </p>
        )}
        {debtScope.length ? (
          <div className="min-h-0 overflow-y-auto">
            <div className="column-rows">
              {debtScope.map((debt) => (
                <DebtListItem
                  key={debt.id}
                  debt={debt}
                  onOpenEdit={(id) => {
                    returnFocus.current =
                      panel.current?.querySelector(
                        '[data-debt-id="' + CSS.escape(id) + '"] button',
                      ) ?? null
                    openEditDebtForm(id)
                  }}
                  onPayNext={payNextInstallment}
                  onRemove={removeDebt}
                />
              ))}
            </div>
          </div>
        ) : (
          <p className="column-empty">
            No debts yet. Add one to see its installments in your month.
          </p>
        )}

        {editingDebt ? (
          <Dialog
            open={Boolean(editingDebtId)}
            onOpenChange={(open) => !open && closeEditDebtForm()}
          >
            <DialogContent
              onCloseAutoFocus={restoreFocus}
              className="max-h-[92vh] overflow-y-auto p-5 sm:p-6"
            >
              <DialogHeader className="sr-only">
                <DialogTitle>Edit debt</DialogTitle>
                <DialogDescription>
                  Update the debt title, lender, amount, and schedule.
                </DialogDescription>
              </DialogHeader>
              <DebtEditor
                busy={actions.isWorking}
                initialDraft={debtToDraft(editingDebt)}
                enabledCurrencies={enabledCurrencies}
                mode="edit"
                onFieldCommit={commitEditField}
              />
              <div className="mt-4">
                <DebtInstallmentPanel
                  busy={actions.isWorking}
                  debt={editingDebt}
                  onPayNext={payNextInstallment}
                  onUndoPayment={undoDebtPayment}
                  onSetInstallmentAmount={setInstallmentAmount}
                />
                {paymentActionError ? (
                  <p className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {paymentActionError}
                  </p>
                ) : null}
              </div>
            </DialogContent>
          </Dialog>
        ) : null}

        <Dialog
          open={showCreateDebt}
          onOpenChange={(open) => !open && closeCreateDebtForm()}
        >
          <DialogContent
            onCloseAutoFocus={restoreFocus}
            className="max-h-[92vh] overflow-y-auto p-5 sm:p-6"
          >
            <DialogHeader className="sr-only">
              <DialogTitle>New debt</DialogTitle>
              <DialogDescription>
                Add a new debt with amount, interest, and payment schedule.
              </DialogDescription>
            </DialogHeader>
            <DebtEditor
              busy={actions.isWorking}
              initialDraft={createInitialDraft}
              enabledCurrencies={enabledCurrencies}
              mode="create"
              onCancel={closeCreateDebtForm}
              submitError={createDebtError}
              onSubmit={submitCreateDebt}
            />
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  )
}

function subscribePhone(update: () => void) {
  const query = window.matchMedia('(width < 640px)')
  query.addEventListener('change', update)
  return () => query.removeEventListener('change', update)
}
