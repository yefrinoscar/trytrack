import { afterAll, beforeAll, describe, expect, test } from 'vite-plus/test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Public debts API. Same shared key as the expenses endpoint. */
const KEY = 'test-api-key-1234567890'
const EMAIL = 'debts@test.local'
const OTHER = 'other@test.local'

let dir: string
let debtsRoute: typeof import('#/routes/api/v1/debts')
let paymentsRoute: typeof import('#/routes/api/v1/debt-payments')

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'trytrack-debts-'))
  process.env.LOCAL_DB_PATH = join(dir, 'debts.db')
  process.env.EXPENSES_API_KEY = KEY

  const sql = readdirSync('migrations')
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => readFileSync(join('migrations', name), 'utf8'))
    .join('\n')
  execFileSync('sqlite3', [process.env.LOCAL_DB_PATH], { input: sql })

  const { getDb } = await import('#/server/db/client')
  const { users } = await import('#/server/db/schema')
  const db = await getDb()
  for (const email of [EMAIL, OTHER]) {
    await db.insert(users).values({
      id: email,
      email,
      name: null,
      currency: 'PEN',
      createdAt: 0,
      updatedAt: 0,
    })
  }

  debtsRoute = await import('#/routes/api/v1/debts')
  paymentsRoute = await import('#/routes/api/v1/debt-payments')
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
  delete process.env.EXPENSES_API_KEY
})

async function send(
  handler: (request: Request) => Promise<Response>,
  method: string,
  input: string | object,
  key = KEY,
) {
  const query = typeof input === 'string' ? input : ''
  const response = await handler(
    new Request(`https://trytrack.test/api${query}`, {
      method,
      headers: key ? { authorization: `Bearer ${key}` } : {},
      ...(typeof input === 'object' ? { body: JSON.stringify(input) } : {}),
    }),
  )
  return { status: response.status, body: (await response.json()) as any }
}

const create = (body: object, key?: string) =>
  send(debtsRoute.handleCreateDebt, 'POST', body, key)
const list = (query: string, key?: string) =>
  send(debtsRoute.handleListDebts, 'GET', query, key)
const patch = (body: object, key?: string) =>
  send(debtsRoute.handleUpdateDebt, 'PATCH', body, key)
const del = (query: string, key?: string) =>
  send(debtsRoute.handleDeleteDebt, 'DELETE', query, key)
const pay = (body: object, key?: string) =>
  send(paymentsRoute.handleCreateDebtPayment, 'POST', body, key)
const undo = (query: string, key?: string) =>
  send(paymentsRoute.handleDeleteDebtPayment, 'DELETE', query, key)

const valid = {
  email: EMAIL,
  name: 'Laptop',
  lender: 'BCP',
  type: 'loan',
  balance: 1000,
  currency: 'pen',
  payments: 10,
  dueDate: '2026-01-31',
}

async function createDebt(overrides: object = {}) {
  const { status, body } = await create({ ...valid, ...overrides })
  expect(status).toBe(201)
  return body.id as string
}

async function getDebt(id: string) {
  return (await list(`?email=${EMAIL}&id=${id}`)).body.debts[0]
}

describe('public debts API', () => {
  test('every endpoint rejects a missing or wrong key', async () => {
    for (const key of ['', 'x'.repeat(KEY.length)]) {
      expect((await create(valid, key)).status).toBe(401)
      expect((await list(`?email=${EMAIL}`, key)).status).toBe(401)
      expect((await patch({}, key)).status).toBe(401)
      expect((await del('?id=x', key)).status).toBe(401)
      expect((await pay({}, key)).status).toBe(401)
      expect((await undo('?id=x', key)).status).toBe(401)
    }
  })

  test('validates the body', async () => {
    const missing = await create({})
    expect(missing.status).toBe(422)
    expect(Object.keys(missing.body.fields).sort()).toEqual([
      'balance',
      'currency',
      'dueDate',
      'email',
      'name',
    ])

    const bad = await create({
      ...valid,
      type: 'gift',
      balance: null,
      payments: 1.5,
      rate: -1,
      dueDate: '2026-02-31',
    })
    expect(Object.keys(bad.body.fields).sort()).toEqual([
      'balance',
      'dueDate',
      'payments',
      'rate',
      'type',
    ])
    expect((await create([])).status).toBe(400)
  })

  test('returns 404 for an unknown account', async () => {
    expect((await create({ ...valid, email: 'no@test.local' })).status).toBe(
      404,
    )
  })

  test('creates a debt, with defaults, and lists it', async () => {
    const id = await createDebt({ email: EMAIL.toUpperCase() })
    expect(await getDebt(id)).toMatchObject({
      name: 'Laptop',
      type: 'Loan',
      currency: 'PEN',
      balance: 1000,
      status: 'active',
      nextInstallment: { number: 1, amount: 100, dueDate: '2026-01-31' },
      paymentHistory: [],
    })

    const simple = await createDebt({
      lender: undefined,
      type: undefined,
      payments: undefined,
    })
    expect(await getDebt(simple)).toMatchObject({
      lender: 'Personal ledger',
      type: 'Other',
      payments: 1,
      rate: 0,
    })
  })

  test("never reaches another account's debt", async () => {
    const id = await createDebt()
    const paid = await pay({ email: EMAIL, debtId: id })

    expect((await list(`?email=${OTHER}`)).body.debts).toEqual([])
    expect((await list(`?email=${OTHER}&id=${id}`)).status).toBe(404)
    expect((await patch({ email: OTHER, id, name: 'x' })).status).toBe(404)
    expect((await pay({ email: OTHER, debtId: id })).status).toBe(404)
    expect((await undo(`?email=${OTHER}&id=${paid.body.id}`)).status).toBe(404)
    expect((await del(`?email=${OTHER}&id=${id}`)).status).toBe(404)
    expect((await getDebt(id)).balance).toBe(900)
  })

  test('edits a debt and recalculates an unpaid plan', async () => {
    const id = await createDebt()
    const res = await patch({
      email: EMAIL,
      id,
      name: 'Phone',
      balance: 600,
      payments: 6,
    })
    expect(res.status).toBe(200)
    expect(res.body.debt).toMatchObject({
      name: 'Phone',
      lender: 'BCP',
      balance: 600,
      originalBalance: 600,
      nextInstallment: { number: 1, amount: 100 },
    })
    expect((await patch({ email: EMAIL, id })).status).toBe(422)
  })

  test('changing payments after a payment starts a new plan', async () => {
    const id = await createDebt()
    await pay({ email: EMAIL, debtId: id })

    const mixed = await patch({ email: EMAIL, id, payments: 3, name: 'x' })
    expect(mixed.status).toBe(409)
    expect((await getDebt(id)).name).toBe('Laptop')

    const res = await patch({ email: EMAIL, id, payments: 3 })
    expect(res.body.debt).toMatchObject({
      balance: 900,
      originalBalance: 1000,
      nextInstallment: { number: 1, amount: 300 },
    })
    expect(res.body.debt.paymentHistory).toHaveLength(1)
  })

  test('pays installments and custom amounts', async () => {
    const id = await createDebt()
    const first = await pay({
      email: EMAIL,
      debtId: id,
      paidAt: '2026-01-30',
    })
    expect(first.status).toBe(201)
    expect(first.body.payment).toMatchObject({
      installmentNumber: 1,
      amountPaid: 100,
      paidAt: '2026-01-30',
    })
    expect(first.body.debt).toMatchObject({
      balance: 900,
      dueDate: '2026-02-28',
    })

    const custom = await pay({ email: EMAIL, debtId: id, amount: 500 })
    expect(custom.body.debt).toMatchObject({
      balance: 400,
      nextInstallment: { number: 3, amount: 50 },
    })

    const stale = { email: EMAIL, debtId: id, installmentNumber: 2 }
    expect((await pay(stale)).status).toBe(409)
    expect((await pay({ email: EMAIL, debtId: id, amount: 401 })).status).toBe(
      409,
    )
    expect((await pay({ email: EMAIL, debtId: id, amount: 0 })).status).toBe(
      422,
    )
    expect((await getDebt(id)).balance).toBe(400)
  })

  test('a repeated requestId pays once, even when it closed the debt', async () => {
    const id = await createDebt({ payments: 1 })
    const body = { email: EMAIL, debtId: id, requestId: 'req-close' }
    const first = await pay(body)
    const retry = await pay(body)

    expect([first.status, retry.status]).toEqual([201, 200])
    expect(retry.body.id).toBe(first.body.id)
    expect(retry.body.debt).toMatchObject({
      balance: 0,
      status: 'closed',
      nextInstallment: null,
    })

    expect((await pay({ email: EMAIL, debtId: id })).status).toBe(409)
    expect((await patch({ email: EMAIL, id, status: 'active' })).status).toBe(
      409,
    )
    const another = await createDebt()
    expect((await pay({ ...body, debtId: another })).status).toBe(409)
  })

  test('undoes only the latest payment', async () => {
    const id = await createDebt()
    const first = await pay({ email: EMAIL, debtId: id })
    const second = await pay({ email: EMAIL, debtId: id })

    expect((await undo(`?email=${EMAIL}&id=${first.body.id}`)).status).toBe(409)
    const res = await undo(`?email=${EMAIL}&id=${second.body.id}`)
    expect(res.status).toBe(200)
    expect(res.body.debt).toMatchObject({
      balance: 900,
      nextInstallment: { number: 2, amount: 100 },
    })
    expect((await undo(`?email=${EMAIL}&id=${second.body.id}`)).status).toBe(
      404,
    )
  })

  test('deletes by id together with plans and payments', async () => {
    const id = await createDebt()
    await pay({ email: EMAIL, debtId: id })
    expect((await del(`?id=${id}`)).body).toEqual({ ok: true, deleted: 1 })
    expect((await del(`?id=${id}`)).status).toBe(404)

    const { getDb } = await import('#/server/db/client')
    const { debtPayments, debtPlans } = await import('#/server/db/schema')
    const db = await getDb()
    const children = [
      ...(await db.select().from(debtPlans)),
      ...(await db.select().from(debtPayments)),
    ]
    expect(children.filter((row) => row.debtId === id)).toEqual([])
  })

  test('bulk delete needs a filter and stays inside the account', async () => {
    await createDebt({ lender: 'Bulk' })
    await createDebt({ lender: 'Bulk' })
    const other = await createDebt({ lender: 'Bulk', email: OTHER })

    expect((await del(`?email=${EMAIL}`)).status).toBe(422)
    expect((await del('')).status).toBe(422)
    expect((await del(`?email=${EMAIL}&lender=Bulk`)).body.deleted).toBe(2)
    expect((await list(`?email=${OTHER}`)).body.debts[0].id).toBe(other)
  })
})
