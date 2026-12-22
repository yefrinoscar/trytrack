// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { ReactNode } from 'react'
import type { DashboardData } from './finance'

const mutation = vi.fn()
const query = vi.fn()

vi.mock('./api-client', () => {
  const client = {
    mutation: (...args: unknown[]) => mutation(...args),
    query: (...args: unknown[]) => query(...args),
  }
  return { createApiClient: () => client, useApi: () => client }
})

const { DASHBOARD_QUERY_KEY, fetchDashboardData, useFinanceActions } =
  await import('./finance')

const STORAGE_KEY = 'spends.sh:dashboard:v1'
let storage: Map<string, string>
let rows: Array<Record<string, unknown>>

function debtRow(id: string) {
  return {
    _id: id,
    name: id,
    lender: 'Bank',
    type: 'Loan',
    currency: 'USD',
    balance: 100,
    rate: 0,
    payments: 2,
    dueDate: '2026-05-20',
    status: 'active',
    createdAt: 0,
    updatedAt: 0,
  }
}

beforeEach(() => {
  storage = new Map()
  rows = []
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  mutation.mockReset()
  query.mockReset()
  mutation.mockImplementation(async (path: string, args: any) => {
    if (path === 'debts.create') {
      rows.push({ ...debtRow(`db-${args.name}`), name: args.name })
    }
  })
  query.mockImplementation(async (path: string) =>
    path === 'debts.listByUser'
      ? [...rows]
      : {
          user: { _id: 'user-1' },
          debts: [...rows],
          expenses: [],
          recurringPayments: [],
          recurringPaymentChecks: [],
          emailExpenseImports: [],
          installmentOverview: [],
        },
  )
})

afterEach(() => vi.unstubAllGlobals())

describe('loading with no debts in the database', () => {
  it('does not create the demo debts', async () => {
    expect((await fetchDashboardData()).debts).toEqual([])
    expect(mutation).not.toHaveBeenCalled()
  })

  it('migrates local debts once, and not again after deleting them', async () => {
    const { _id: id, ...debt } = debtRow('mine')
    storage.set(STORAGE_KEY, JSON.stringify({ debts: [{ ...debt, id }] }))

    expect((await fetchDashboardData()).debts.map((d) => d.name)).toEqual([
      'mine',
    ])

    rows = []
    expect((await fetchDashboardData()).debts).toEqual([])
    expect(mutation).toHaveBeenCalledTimes(1)
  })
})

describe('debt actions', () => {
  async function setup() {
    rows = [debtRow('a'), debtRow('b')]
    const client = new QueryClient()
    client.setQueryData(DASHBOARD_QUERY_KEY, await fetchDashboardData())
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderHook(() => useFinanceActions(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    })
    const ids = () =>
      client
        .getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)!
        .debts.map((debt) => debt.id)
    return { actions: () => result.current, ids, invalidate }
  }
  const flush = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
    })

  it('restores only the failed deletion and refetches once at the end', async () => {
    const { actions, ids, invalidate } = await setup()
    const requests: Array<{
      resolve: (value?: unknown) => void
      reject: (error: Error) => void
    }> = []
    mutation.mockImplementation(
      () =>
        new Promise((resolve, reject) => requests.push({ resolve, reject })),
    )

    const failing = actions()
      .removeItem({ kind: 'debts', id: 'a' })
      .catch((error: Error) => error.message)
    void actions().removeItem({ kind: 'debts', id: 'b' })
    await flush()
    expect(ids()).toEqual([])

    requests[0]!.reject(new Error('nope'))
    await flush()
    expect(await failing).toBe('nope')
    expect(ids()).toEqual(['a'])
    expect(invalidate).not.toHaveBeenCalled()

    requests[1]!.resolve()
    await flush()
    expect(ids()).toEqual(['a'])
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('keeps the real debts when saving settings', async () => {
    const { actions, ids } = await setup()
    await act(async () => {
      await actions().updateSettings({ currency: 'PEN' })
    })
    expect(ids()).toEqual(['a', 'b'])
  })
})
