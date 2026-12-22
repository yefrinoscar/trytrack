import { useMemo } from 'react'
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
import { sumByCurrency } from '@/lib/month-calendar'
import { useDebtsListColumn } from '../hooks/use-debts-list-column'
import { debtToDraft } from '../utils/debt-draft'
import { ColumnHeader, ColumnHeaderButton } from './column-header'
import { DebtEditor } from './debt-editor'
import { DebtInstallmentPanel } from './debt-installment-panel'
import { DebtListItem } from './debt-list-item'

interface DebtsListColumnProps {
  debts: Debt[]
  usdPenRate: number
  defaultCurrency: string
  enabledCurrencies: string[]
  actions: FinanceActions
}

export function DebtsListColumn({
  debts,
  usdPenRate,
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

  const perMonth = useMemo(
    () =>
      sumByCurrency(
        debts
          .filter((debt) => debt.status !== 'closed' && debt.balance > 0)
          .map((debt) => ({
            amount: getDebtPlannedPayment(debt),
            currency: debt.currency.toUpperCase(),
          })),
      ),
    [debts],
  )

  return (
    <>
      <ColumnHeader
        defaultCurrency={defaultCurrency}
        period="per month"
        title="Debts"
        totals={perMonth}
        usdPenRate={usdPenRate}
      >
        <ColumnHeaderButton onClick={openCreateDebtForm}>
          Add debt
        </ColumnHeaderButton>
      </ColumnHeader>

      {debtScope.length ? (
        <div className="column-list">
          <div className="column-rows">
            {debtScope.map((debt) => (
              <DebtListItem
                key={debt.id}
                debt={debt}
                onOpenEdit={openEditDebtForm}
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
          <DialogContent className="max-h-[92vh] overflow-y-auto p-5 sm:p-6">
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
        <DialogContent className="max-h-[92vh] overflow-y-auto p-5 sm:p-6">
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
    </>
  )
}
