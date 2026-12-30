// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vite-plus/test'
import { SpendingReport } from './spending-report'

afterEach(cleanup)

it('opens the original charge and regroups the December total by category', () => {
  render(
    <SpendingReport
      onLeaveForecast={() => {}}
      rate={4}
      currency="PEN"
      month={{
        monthKey: '2026-12',
        today: 30,
        daysInMonth: 31,
        leadingBlanks: 1,
        unconfirmed: [],
        overdueFromEarlier: [],
        entries: [
          {
            id: 'coffee',
            kind: 'expense',
            label: 'Coffee',
            category: 'Food',
            amount: 5,
            currency: 'USD',
            day: 10,
            status: 'out',
            overdue: false,
          },
        ],
      }}
    >
      Forecast content
    </SpendingReport>,
  )
  expect(screen.getByText('December')).toBeTruthy()
  expect(screen.queryByText(/Select a block/)).toBeNull()
  const tile = screen.getByRole('button', { name: /Food/ })
  expect(tile.textContent).toContain('S/20.00')
  expect(tile.textContent).toContain('100%')
  fireEvent.click(tile)
  expect(screen.getByRole('dialog').textContent).toContain('Coffee')
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  fireEvent.click(screen.getByText('Forecast'))
  expect(screen.getByText('Forecast content')).toBeTruthy()
  fireEvent.click(screen.getByText('Full report'))
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Type' } })
  fireEvent.click(screen.getByText('Everyday expenses'))
  expect(screen.getByText('Coffee').closest('details')?.open).toBe(true)
  expect(screen.getByText('$5.00')).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox'), {
    target: { value: 'Category' },
  })
  expect(screen.getByText('Food')).toBeTruthy()
  expect(screen.getByText('100.0%')).toBeTruthy()
  expect(screen.getAllByText(/20\.00/).length).toBeGreaterThan(0)
})
