// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vite-plus/test'
import { formatCurrency, type Debt } from '@/lib/finance'
import { DebtListItem } from './debt-list-item'

afterEach(cleanup)

const loan: Debt = {
  id: 'loan',
  name: 'Personal loan',
  lender: 'Bank',
  type: 'Loan',
  currency: 'PEN',
  balance: 0,
  originalBalance: 850,
  rate: 0,
  payments: 1,
  remainingInstallments: 0,
  dueDate: '2026-12-10',
  createdAt: '2026-12-01',
}

function renderDebt(debt: Debt) {
  render(
    <DebtListItem
      debt={debt}
      onOpenEdit={vi.fn()}
      onRemove={vi.fn()}
      onPayNext={vi.fn()}
    />,
  )
}

it('shows the paid amount and total even after the loan is closed', () => {
  renderDebt({ ...loan, status: 'closed' })
  expect(screen.getByText('Paid').textContent).toContain(
    formatCurrency(850, 'PEN'),
  )
  expect(screen.getByText('Total').textContent).toContain(
    formatCurrency(850, 'PEN'),
  )
  expect(screen.getByText('Remaining').textContent).toContain(
    formatCurrency(0, 'PEN'),
  )
})

it('shows the actual amount paid when installments are uneven', () => {
  renderDebt({
    ...loan,
    balance: 320.75,
    payments: 2,
    remainingInstallments: 1,
  })
  expect(screen.getByText('Paid').textContent).toContain(
    formatCurrency(529.25, 'PEN'),
  )
  expect(screen.getByText('Total').textContent).toContain(
    formatCurrency(850, 'PEN'),
  )
})

it('recovers the total from recorded payments when the original amount is missing', () => {
  renderDebt({
    ...loan,
    originalBalance: undefined,
    installmentPayments: [
      {
        id: 'payment',
        planVersion: 1,
        installmentNumber: 1,
        amountPaid: 375,
        paidAt: '2026-12-10',
        createdAt: '2026-12-10',
      },
    ],
  })
  expect(screen.getByText('Paid').textContent).toContain(
    formatCurrency(375, 'PEN'),
  )
  expect(screen.getByText('Total').textContent).toContain(
    formatCurrency(375, 'PEN'),
  )
})
