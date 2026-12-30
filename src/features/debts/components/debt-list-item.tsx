import { memo } from 'react'
import { MoreVertical, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatCurrency, getDebtPlannedPayment } from '@/lib/finance'
import { formatDay } from '@/lib/month-format'
import { dateKey } from '@/lib/month-forecast'

import type { Debt } from '@/lib/finance'
import { getDebtInstallmentState } from '../utils/debt-installments'

export function nextDebtAmount(debt: Debt) {
  const { activePlan } = getDebtInstallmentState(debt)
  return Math.min(
    debt.balance,
    activePlan?.installmentAmount ?? getDebtPlannedPayment(debt),
  )
}
export const DebtListItem = memo(function DebtListItem({
  debt,
  onOpenEdit,
  onPayNext,
  onRemove,
}: {
  debt: Debt
  onOpenEdit: (debtId: string) => void
  onPayNext: (debtId: string, expectedInstallmentNumber: number) => void
  onRemove: (debtId: string) => void
}) {
  const {
    nextInstallmentNumber,
    paidCount,
    totalInstallments,
    paidAmount,
    totalDebt,
  } = getDebtInstallmentState(debt)

  const isClosed = debt.status === 'closed' || debt.balance <= 0
  const canPayNext = !isClosed && nextInstallmentNumber <= totalInstallments
  const revolving = debt.paymentMode
    ? debt.paymentMode === 'revolving'
    : debt.type === 'Credit card'
  const late = !isClosed && debt.dueDate < dateKey(new Date())
  return (
    <div data-debt-id={debt.id} className="column-row">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="min-h-10 min-w-0 flex-1 text-left after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset"
          onClick={() => onOpenEdit(debt.id)}
        >
          <span className="column-row-title block truncate">{debt.name}</span>
          <span className="column-row-meta block truncate">
            {debt.lender} · {debt.type}
          </span>
        </button>
        <span className="text-right text-xs text-muted-foreground">
          Remaining
          <strong className="block font-mono text-sm text-foreground">
            {formatCurrency(debt.balance, debt.currency)}
          </strong>
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              className="column-row-icon relative size-10 sm:size-8"
              size="icon"
              variant="ghost"
              aria-label={`Actions for ${debt.name}`}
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
                onOpenEdit(debt.id)
              }}
            >
              <Pencil className="h-4 w-4" />
              Edit debt
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-danger"
              onClick={(event) => {
                event.stopPropagation()
                onRemove(debt.id)
              }}
            >
              <Trash2 className="h-4 w-4" />
              Delete debt
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>
          Paid{' '}
          <strong className="font-mono text-foreground">
            {formatCurrency(paidAmount, debt.currency)}
          </strong>
        </span>
        <span>
          Total{' '}
          <strong className="font-mono text-foreground">
            {formatCurrency(totalDebt, debt.currency)}
          </strong>
        </span>
      </div>
      {!revolving && (
        <div className="my-2 flex items-center gap-3 text-xs text-muted-foreground">
          <progress
            aria-label={debt.name + ' installments paid'}
            className="bg-border-strong [&::-moz-progress-bar]:bg-kind-debt [&::-webkit-progress-bar]:bg-border-strong [&::-webkit-progress-value]:bg-kind-debt h-1.5 min-w-0 flex-1 appearance-none overflow-hidden rounded-full border-0"
            value={paidCount}
            max={totalInstallments}
          />
          {paidCount} of {totalInstallments} paid
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        {isClosed ? (
          <span>Closed</span>
        ) : (
          <span>
            {late ? <strong className="text-danger">Late · </strong> : null}Next{' '}
            {formatDay(debt.dueDate)} ·{' '}
            <span className="font-mono">
              {formatCurrency(nextDebtAmount(debt), debt.currency)}
            </span>
          </span>
        )}
        {canPayNext ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="relative touch-tall min-h-10 sm:min-h-8 px-2.5 text-xs"
            onClick={(event) => {
              event.stopPropagation()
              onPayNext(debt.id, nextInstallmentNumber)
            }}
          >
            {revolving ? 'Pay' : 'Pay #' + nextInstallmentNumber}
          </Button>
        ) : null}
      </div>
    </div>
  )
})
