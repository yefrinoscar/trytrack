import { useSyncExternalStore, useRef } from 'react'
import { ChevronRight } from 'lucide-react'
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
import { getDebtInstallmentState } from '../utils/debt-installments'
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
  const next = active[0]
  const plan = next && getDebtInstallmentState(next)
  return (
    <Sheet>
      <SheetTrigger asChild>
        <button
          type="button"
          className="border-border hover:bg-hover block w-full border-t pt-4 text-left"
        >
          <span className="flex items-center justify-between">
            <span className="text-lg font-medium">Debts</span>
            <span className="text-muted-foreground flex items-center gap-1 text-xs">
              {active.length} active <ChevronRight className="size-4" />
            </span>
          </span>
          {next && plan ? (
            <>
              <span className="mt-2 flex items-center justify-between gap-3 text-sm">
                <span className="truncate">{next.name}</span>
                <span className="font-mono">
                  {formatCurrency(nextDebtAmount(next), next.currency)}
                </span>
              </span>
              <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                {next.paymentMode !== 'revolving' && (
                  <span className="rounded-[4px] bg-kind-debt px-1.5 py-0.5 text-background">
                    Installment {plan.nextInstallmentNumber} of{' '}
                    {plan.totalInstallments}
                  </span>
                )}
                <span
                  className={
                    next.dueDate < dateKey(new Date()) ? 'text-danger' : ''
                  }
                >
                  {formatDay(next.dueDate)}
                  {next.dueDate < dateKey(new Date()) ? ' · Late' : ''}
                </span>
              </span>
              {next.paymentMode !== 'revolving' && (
                <span
                  className="mt-3 flex h-1.5 gap-0.5"
                  role="progressbar"
                  aria-label="Installments paid"
                  aria-valuenow={plan.paidCount}
                  aria-valuemin={0}
                  aria-valuemax={plan.totalInstallments}
                >
                  {plan.totalInstallments <= 48 ? (
                    Array.from({ length: plan.totalInstallments }, (_, i) => (
                      <span
                        key={i}
                        className={
                          i < plan.paidCount
                            ? 'flex-1 bg-kind-debt rounded-xs'
                            : 'flex-1 bg-border-strong rounded-xs'
                        }
                      />
                    ))
                  ) : (
                    <span className="w-full bg-border-strong">
                      <span
                        className="block h-full bg-kind-debt"
                        style={{
                          width:
                            (100 * plan.paidCount) / plan.totalInstallments +
                            '%',
                        }}
                      />
                    </span>
                  )}
                </span>
              )}
            </>
          ) : (
            <span className="block py-2 text-sm text-muted-foreground">
              {debts.length ? 'All debts closed' : 'Add a debt'}
            </span>
          )}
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
        {currencies.map((currency) => (
          <div key={currency} className="flex justify-between gap-2 text-xs">
            <span>
              Remaining ·{' '}
              {formatCurrency(
                active
                  .filter((d) => d.currency.toUpperCase() === currency)
                  .reduce((n, d) => n + d.balance, 0),
                currency,
              )}
            </span>
            <span>
              Paid in {formatMonth(monthKey).split(' ')[0]} ·{' '}
              {formatCurrency(
                paid.find((p) => p.currency === currency)?.amount ?? 0,
                currency,
              )}
            </span>
          </div>
        ))}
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
