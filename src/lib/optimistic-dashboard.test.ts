// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { ReactNode } from 'react'
import type { DashboardData, RecurringPayment } from './finance'

const mutation = vi.fn()
const query = vi.fn()

vi.mock('./api-client', () => {
  const client = {
    mutation: (...args: unknown[]) => mutation(...args),
    query: (...args: unknown[]) => query(...args),
  }
  return { createApiClient: () => client, useApi: () => client }
})

const { DASHBOARD_QUERY_KEY, useFinanceActions } = await import('./finance')
const {
  addExpense,
  patchRecurringPayment,
  putRecurringPayment,
  putRecurringPaymentCheck,
  removeExpense,
  removeRecurringPayment,
  replaceRecurringPaymentId,
  toggleRecurringPaymentCheck,
} = await import('./optimistic-dashboard')

function payment(id: string, dueDay: number): RecurringPayment {
  return {
    id,
    name: id,
    category: 'Home',
    amount: 10 * dueDay,
    currency: 'USD',
    cadence: 'monthly',
    dueDay,
    status: 'active',
    startDate: '2026-01-01',
    createdAt: '2026-01-01T00:00:00.000Z',
  }
}

function dashboard(): DashboardData {
  return {
    debts: [],
    expenses: [],
    emailExpenseImports: [],
    incomes: [],
    investments: [],
    goals: [],
    recurringPayments: [payment('rent', 1), payment('phone', 5)],
    recurringPaymentChecks: [],
    settings: {
      currency: 'USD',
      enabledCurrencies: ['USD'],
      theme: 'dark',
      motion: 'full',
      usdPenRate: 3.38,
      lastUpdated: '2026-01-01T00:00:00.000Z',
    },
  }
}

const ids = (data: DashboardData) => data.recurringPayments.map((p) => p.id)

describe('optimistic dashboard transforms', () => {
  const now = new Date('2026-03-31T23:30:00.000Z')
  const options = { checkId: 'check-1', now }
  const march = { id: 'phone', month: '2026-03', paid: true }

  it('adds a check with the amount and date the server would store', () => {
    expect(
      toggleRecurringPaymentCheck(dashboard(), march, options)
        .recurringPaymentChecks,
    ).toEqual([
      {
        id: 'check-1',
        recurringPaymentId: 'phone',
        month: '2026-03',
        amount: 50,
        paidAt: '2026-03-31',
      },
    ])
  })

  it('ignores repeated checks and unknown payments', () => {
    const data = dashboard()
    const paid = toggleRecurringPaymentCheck(data, march, options)

    expect(toggleRecurringPaymentCheck(paid, march, options)).toBe(paid)
    expect(
      toggleRecurringPaymentCheck(data, { ...march, id: 'missing' }, options),
    ).toBe(data)
  })

  it('marks a past month as paid', () => {
    const february = { ...march, month: '2026-02' }
    const paid = toggleRecurringPaymentCheck(dashboard(), february, options)

    expect(paid.recurringPaymentChecks.map((check) => check.month)).toContain(
      '2026-02',
    )
  })

  it('clears and restores one check without touching the others', () => {
    const both = toggleRecurringPaymentCheck(
      toggleRecurringPaymentCheck(dashboard(), march, options),
      { ...march, id: 'rent' },
      { ...options, checkId: 'check-2' },
    )
    const cleared = toggleRecurringPaymentCheck(
      both,
      { ...march, paid: false },
      options,
    )
    expect(cleared.recurringPaymentChecks.map((c) => c.id)).toEqual(['check-2'])

    const restored = putRecurringPaymentCheck(
      cleared,
      'phone',
      '2026-03',
      both.recurringPaymentChecks[0],
    )
    expect(restored.recurringPaymentChecks.map((c) => c.id)).toEqual([
      'check-2',
      'check-1',
    ])
  })

  it('patches defined fields only and keeps due day order', () => {
    const next = patchRecurringPayment(dashboard(), 'rent', {
      dueDay: 9,
      name: undefined,
    })
    expect(ids(next)).toEqual(['phone', 'rent'])
    expect(next.recurringPayments[1]).toMatchObject({ name: 'rent', dueDay: 9 })
  })

  it('adds, renames, removes and restores a payment', () => {
    const added = putRecurringPayment(dashboard(), payment('temp', 3))
    expect(ids(added)).toEqual(['rent', 'temp', 'phone'])
    expect(ids(replaceRecurringPaymentId(added, 'temp', 'real'))).toEqual([
      'rent',
      'real',
      'phone',
    ])
    const removed = removeRecurringPayment(dashboard(), 'rent')
    expect(ids(removed)).toEqual(['phone'])
    expect(ids(putRecurringPayment(removed, payment('rent', 1)))).toEqual([
      'rent',
      'phone',
    ])
  })

  it('adds and removes a single expense', () => {
    const expense = {
      id: 'temp',
      amount: 5,
      currency: 'USD',
      category: 'Daily',
      description: 'Coffee',
      spentAt: '2026-03-31',
      createdAt: now.toISOString(),
    }
    const added = addExpense(
      addExpense(dashboard(), { ...expense, id: 'other' }),
      expense,
    )
    expect(added.expenses.map((e) => e.id)).toEqual(['temp', 'other'])
    expect(removeExpense(added, 'temp').expenses.map((e) => e.id)).toEqual([
      'other',
    ])
  })
})

describe('useFinanceActions optimistic mutations', () => {
  const month = new Date().toISOString().slice(0, 7)
  let client: QueryClient
  let requests: Array<{
    path: string
    args: Record<string, unknown>
    resolve: (value?: unknown) => void
    reject: (error: Error) => void
  }>

  const data = () => client.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)!
  const paidIds = () =>
    data().recurringPaymentChecks.map((check) => check.recurringPaymentId)
  const flush = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
    })

  function setup() {
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderHook(() => useFinanceActions(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    })
    return { actions: () => result.current, invalidate }
  }

  beforeEach(() => {
    requests = []
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
    client = new QueryClient()
    client.setQueryData(DASHBOARD_QUERY_KEY, dashboard())
    const send = (path: string, args: Record<string, unknown>) =>
      new Promise((resolve, reject) => {
        // Resolving the account is a prerequisite, not the change under test.
        if (path.startsWith('users')) {
          resolve({ _id: 'user-1' })
          return
        }
        requests.push({ path, args, resolve, reject })
      })
    mutation.mockImplementation(send)
    query.mockImplementation(send)
  })

  afterEach(() => {
    client.clear()
    vi.unstubAllGlobals()
  })

  it('saves only the category and rolls back only the failed expense', async () => {
    const expense = {
      id: 'a',
      amount: 5,
      currency: 'USD',
      category: 'Food',
      description: 'Coffee',
      spentAt: '2026-03-31',
      createdAt: '2026-03-31T12:00:00Z',
    }
    client.setQueryData(DASHBOARD_QUERY_KEY, {
      ...dashboard(),
      expenses: [expense, { ...expense, id: 'b' }],
    })
    const { actions, invalidate } = setup()
    const failing = actions()
      .updateExpenseCategory({ id: 'a', category: 'Other' })
      .catch((error: Error) => error.message)
    const saved = actions().updateExpenseCategory({
      id: 'b',
      category: 'Groceries',
    })
    await flush()
    expect(data().expenses.map((item) => item.category)).toEqual([
      'Other',
      'Groceries',
    ])
    expect(requests[1]).toMatchObject({ path: 'expenses.update' })
    expect(requests[1]!.args).toEqual({ id: 'b', category: 'Groceries' })
    requests[1]!.resolve()
    await saved
    requests[0]!.reject(new Error('offline'))
    expect(await failing).toBe('offline')
    expect(data().expenses).toEqual([
      expense,
      { ...expense, id: 'b', category: 'Groceries' },
    ])
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('shows same-row toggles at once, sends them in order, refetches once', async () => {
    const { actions, invalidate } = setup()

    void actions().setRecurringPaymentCheck({ id: 'rent', month, paid: true })
    await flush()
    expect(paidIds()).toEqual(['rent'])

    void actions().setRecurringPaymentCheck({ id: 'rent', month, paid: false })
    await flush()
    expect(paidIds()).toEqual([])
    expect(requests.map((r) => r.args.paid)).toEqual([true])

    requests[0]!.resolve()
    await flush()
    expect(requests.map((r) => r.args.paid)).toEqual([true, false])
    expect(invalidate).not.toHaveBeenCalled()

    requests[1]!.resolve()
    await flush()
    expect(paidIds()).toEqual([])
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('rolls back only the row that failed', async () => {
    const { actions, invalidate } = setup()
    const failing = actions()
      .setRecurringPaymentCheck({ id: 'rent', month, paid: true })
      .catch((error: Error) => error.message)
    void actions().setRecurringPaymentCheck({ id: 'phone', month, paid: true })
    await flush()
    expect(paidIds()).toEqual(['rent', 'phone'])

    requests[0]!.reject(new Error('nope'))
    await flush()
    expect(await failing).toBe('nope')
    expect(paidIds()).toEqual(['phone'])
    expect(invalidate).not.toHaveBeenCalled()

    requests[1]!.resolve()
    await flush()
    expect(paidIds()).toEqual(['phone'])
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('keeps a newer edit of the same row when an older one fails', async () => {
    const { actions } = setup()
    const failing = actions()
      .updateRecurringPayment({ id: 'rent', value: { name: 'First' } })
      .catch((error: Error) => error.message)
    void actions().updateRecurringPayment({
      id: 'rent',
      value: { name: 'Second' },
    })
    await flush()
    requests[0]!.reject(new Error('nope'))
    await failing
    await flush()
    expect(data().recurringPayments[0]!.name).toBe('Second')
  })

  it('restores a payment when removing it fails', async () => {
    const { actions } = setup()
    const failing = actions()
      .removeRecurringPayment('rent')
      .catch((error: Error) => error.message)
    await flush()
    expect(ids(data())).toEqual(['phone'])
    requests[0]!.reject(new Error('nope'))
    await failing
    expect(ids(data())).toEqual(['rent', 'phone'])
  })

  it('creates a payment at once and adopts the server id', async () => {
    const { actions } = setup()
    const { id: _id, createdAt: _createdAt, ...value } = payment('gym', 3)
    const created = actions().createRecurringPayment(value)
    await flush()
    expect(data().recurringPayments[1]).toMatchObject({ name: 'gym' })
    expect(ids(data())[1]).toMatch(/^temp-recurring-/)

    requests[0]!.resolve('server-id')
    await act(async () => void (await created))
    expect(ids(data())).toEqual(['rent', 'server-id', 'phone'])
  })

  it('removes the new payment and rejects when creating it fails', async () => {
    const { actions } = setup()
    const { id: _id, createdAt: _createdAt, ...value } = payment('gym', 3)
    const failing = actions()
      .createRecurringPayment(value)
      .catch((error: Error) => error.message)
    await flush()
    requests[0]!.reject(new Error('nope'))
    expect(await failing).toBe('nope')
    expect(ids(data())).toEqual(['rent', 'phone'])
  })

  it('adds an expense at once and drops only that one on failure', async () => {
    const { actions, invalidate } = setup()
    const create = (description: string) =>
      actions()
        .createItem({
          kind: 'expenses',
          value: {
            amount: 5,
            currency: 'USD',
            category: 'Daily',
            description,
            spentAt: `${month}-01`,
          },
        })
        .catch((error: Error) => error.message)
    const failing = create('Coffee')
    void create('Lunch')
    await flush()
    const names = () => data().expenses.map((e) => e.description)
    expect(names()).toEqual(['Lunch', 'Coffee'])

    requests[0]!.reject(new Error('nope'))
    expect(await failing).toBe('nope')
    expect(names()).toEqual(['Lunch'])
    expect(invalidate).not.toHaveBeenCalled()

    requests[1]!.resolve('server-id')
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1))
  })
})
