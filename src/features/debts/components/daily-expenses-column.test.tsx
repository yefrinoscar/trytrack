// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vite-plus/test'
import type { FinanceActions } from '@/features/finance/shared'
import { DailyExpensesColumn } from './daily-expenses-column'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('opens the current category and lets the user change just that expense', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  const updateExpenseCategory = vi.fn().mockResolvedValue(undefined)
  const expense = {
    id: 'coffee',
    amount: 5,
    currency: 'PEN',
    category: 'Food',
    description: 'Coffee',
    spentAt: '2026-12-29',
    createdAt: '2026-12-29T12:00:00Z',
  }
  render(
    <DailyExpensesColumn
      actions={{ updateExpenseCategory } as unknown as FinanceActions}
      expenses={[
        expense,
        { ...expense, id: 'bus', description: 'Bus', category: 'Travel' },
      ]}
      emailExpenseImports={[]}
      defaultCurrency="PEN"
      monthKey="2026-12"
      latestMonth="2026-12"
      selectedDay={null}
      onClearDay={vi.fn()}
      onShowMonth={vi.fn()}
    />,
  )
  const trigger = screen.getByRole('button', {
    name: /Change category for Coffee/,
  })
  fireEvent.keyDown(trigger, { key: 'Enter' })
  expect(
    await screen.findByRole('menuitemradio', { name: 'Food', checked: true }),
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Travel' }))
  expect(updateExpenseCategory).toHaveBeenCalledExactlyOnceWith({
    id: 'coffee',
    category: 'Travel',
  })
})
