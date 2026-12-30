// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import type { FinanceActions } from '@/features/finance/shared'
import type { RecurringPayment } from '@/lib/finance'
import { RecurringPaymentsColumn } from './recurring-payments-column'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 30, 12))
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function bill(
  name: string,
  dueDay: number,
  amount: number,
  currency = 'PEN',
): RecurringPayment {
  return {
    id: name,
    name,
    dueDay,
    amount,
    currency,
    status: 'active',
    category: 'Utilities',
    startDate: '2026-01-01',
    createdAt: '2026-01-01',
  }
}

function show(monthKey = '2026-12', updateRecurringPayment = vi.fn()) {
  const setRecurringPaymentCheck = vi.fn()
  render(
    <RecurringPaymentsColumn
      monthKey={monthKey}
      recurringPayments={[
        bill('Music', 2, 10),
        bill('Internet', 28, 69.98),
        bill('Cloud', 28, 23.6, 'USD'),
        bill('Mobile', 30, 50),
        bill('Insurance', 31, 100),
        { ...bill('Paused service', 1, 10), status: 'paused' },
      ]}
      recurringPaymentChecks={[
        {
          id: 'check',
          recurringPaymentId: 'Music',
          amount: 10,
          month: monthKey,
          paidAt: monthKey + '-02',
        },
      ]}
      expenses={[]}
      usdPenRate={3.8}
      enabledCurrencies={['PEN', 'USD']}
      defaultCurrency="PEN"
      actions={
        {
          setRecurringPaymentCheck,
          updateRecurringPayment,
        } as unknown as FinanceActions
      }
    />,
  )
  return setRecurringPaymentCheck
}
it('prioritizes overdue charges, separates currencies and marks only the selected month paid', () => {
  const mark = show()
  expect(screen.getByText('1 of 5 paid')).toBeTruthy()
  expect(screen.getByText('2 overdue')).toBeTruthy()
  expect(screen.queryByText('Music')).toBeNull()
  fireEvent.click(screen.getByText('Paid (1)'))
  expect(screen.getByText('Music')).toBeTruthy()
  expect(screen.getByText('S/69.98 + $23.60')).toBeTruthy()
  expect(screen.getByText('2 days overdue')).toBeTruthy()
  expect(screen.getByText('Upcoming')).toBeTruthy()
  expect(screen.getByText('Due today')).toBeTruthy()
  expect(screen.queryByText('Paused service')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Mark paid · Internet' }))
  expect(mark).toHaveBeenCalledExactlyOnceWith({
    id: 'Internet',
    month: '2026-12',
    paid: true,
  })
  fireEvent.click(screen.getByText('Year'))
  expect(screen.queryByText(/overdue/i)).toBeNull()
  expect(screen.queryByText('Mark paid')).toBeNull()
})
it('does not treat missing confirmations from previous months as overdue', () => {
  show('2026-11')
  expect(screen.getByText('4 not marked paid')).toBeTruthy()
  expect(screen.queryByText(/overdue/i)).toBeNull()
})

it.each(['Internet', 'Music'])(
  'confirms cancellation of only %s without marking a payment',
  (name) => {
    const update = vi.fn()
    const mark = show('2026-12', update)
    if (name === 'Music') fireEvent.click(screen.getByText('Paid (1)'))
    function open() {
      fireEvent.keyDown(
        screen.getByRole('button', { name: 'Actions for ' + name }),
        { key: 'Enter' },
      )
      fireEvent.click(
        screen.getByRole('menuitem', { name: 'Cancel recurring payment' }),
      )
    }
    open()
    expect(screen.getByRole('dialog').textContent).toContain(
      'Cancel ' + name + '?',
    )
    fireEvent.click(screen.getByText('Keep payment'))
    expect(update).not.toHaveBeenCalled()
    open()
    fireEvent.click(
      screen.getByRole('button', { name: 'Cancel recurring payment' }),
    )
    expect(update).toHaveBeenCalledExactlyOnceWith({
      id: name,
      value: { status: 'cancelled' },
    })
    expect(mark).not.toHaveBeenCalled()
  },
)

it('allows a manual payment to be undone and a cancelled schedule to be reactivated', () => {
  const updateRecurringPayment = vi.fn()
  const setRecurringPaymentCheck = vi.fn()
  const props = {
    monthKey: '2026-12',
    recurringPayments: [
      bill('Internet', 28, 70),
      { ...bill('Cloud', 30, 10), status: 'cancelled' as const },
    ],
    expenses: [],
    usdPenRate: 3.8,
    enabledCurrencies: ['PEN'],
    defaultCurrency: 'PEN',
    actions: {
      updateRecurringPayment,
      setRecurringPaymentCheck,
    } as unknown as FinanceActions,
  }
  const { rerender } = render(
    <RecurringPaymentsColumn {...props} recurringPaymentChecks={[]} />,
  )
  fireEvent.click(screen.getByText('Mark paid'))
  rerender(
    <RecurringPaymentsColumn
      {...props}
      recurringPaymentChecks={[
        {
          id: 'c',
          month: '2026-12',
          paidAt: '2026-12-30',
          amount: 70,
          recurringPaymentId: 'Internet',
        },
      ]}
    />,
  )
  expect(screen.getByText('All paid')).toBeTruthy()
  fireEvent.click(screen.getByText('Undo'))
  expect(setRecurringPaymentCheck).toHaveBeenLastCalledWith({
    id: 'Internet',
    month: '2026-12',
    paid: false,
  })
  fireEvent.click(screen.getByText('Show inactive (1)'))
  fireEvent.keyDown(screen.getByRole('button', { name: 'Actions for Cloud' }), {
    key: 'Enter',
  })
  fireEvent.click(screen.getByText('Reactivate'))
  expect(updateRecurringPayment).toHaveBeenCalledExactlyOnceWith({
    id: 'Cloud',
    value: { status: 'active' },
  })
})
