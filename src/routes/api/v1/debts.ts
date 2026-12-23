import { createFileRoute } from '@tanstack/react-router'
import {
  createForApi,
  debtTypes,
  listForApi,
  removeByIdForApi,
  removeMatchingForApi,
  updateForApi,
} from '#/server/api/debts'
import { asTrimmedString, jsonResponse } from '#/server/api-key'
import {
  asNumber,
  assertValid,
  fail,
  handleApi,
  isCalendarDate,
  readJsonObject,
  requireAccount,
} from '#/server/api-request'
import type { DebtType } from '#/server/api/debts'
import type { Fields } from '#/server/api-request'

/**
 * Public API to manage debts from outside the browser session.
 *
 *   GET    /api/v1/debts?email=you@example.com
 *   POST   /api/v1/debts
 *   PATCH  /api/v1/debts
 *   DELETE /api/v1/debts?id=<debtId>
 *   DELETE /api/v1/debts?email=you@example.com&status=closed
 *
 * Same `EXPENSES_API_KEY` and `Authorization: Bearer <key>` header as the
 * expenses endpoint; `email` selects the account. Payments live in
 * `/api/v1/debt-payments`. Full reference: `docs/api-debts.md`.
 */

const STATUSES = ['active', 'closed'] as const
type Status = (typeof STATUSES)[number]

const MAX_INSTALLMENTS = 600

type DebtValues = {
  name?: string
  lender?: string
  type?: DebtType
  currency?: string
  balance?: number
  rate?: number
  payments?: number
  dueDate?: string
}

function matchDebtType(value: string) {
  return debtTypes.find((type) => type.toLowerCase() === value.toLowerCase())
}

/** Validates the fields present in the body; absent ones are left out. */
function parseDebtValues(body: Record<string, unknown>, fields: Fields) {
  const values: DebtValues = {}

  if (body.name !== undefined) {
    values.name = asTrimmedString(body.name)
    if (!values.name) fields.name = 'Cannot be empty.'
  }
  if (body.lender !== undefined) {
    values.lender = asTrimmedString(body.lender)
    if (!values.lender) fields.lender = 'Cannot be empty.'
  }
  if (body.type !== undefined) {
    values.type = matchDebtType(asTrimmedString(body.type))
    if (!values.type) fields.type = `Must be one of: ${debtTypes.join(', ')}.`
  }
  if (body.currency !== undefined) {
    values.currency = asTrimmedString(body.currency).toUpperCase()
    if (!/^[A-Z]{3}$/.test(values.currency)) {
      fields.currency = 'Must be a 3-letter code, for example USD or PEN.'
    }
  }
  if (body.balance !== undefined) {
    values.balance = Math.round(asNumber(body.balance) * 100) / 100
    if (!Number.isFinite(values.balance) || values.balance <= 0) {
      fields.balance = 'Must be a number greater than 0.'
    }
  }
  if (body.rate !== undefined) {
    values.rate = asNumber(body.rate)
    if (!Number.isFinite(values.rate) || values.rate < 0) {
      fields.rate = 'Must be a number of 0 or more.'
    }
  }
  if (body.payments !== undefined) {
    values.payments = asNumber(body.payments)
    if (
      !Number.isInteger(values.payments) ||
      values.payments < 1 ||
      values.payments > MAX_INSTALLMENTS
    ) {
      fields.payments = `Must be an integer between 1 and ${MAX_INSTALLMENTS}.`
    }
  }
  if (body.dueDate !== undefined) {
    values.dueDate = asTrimmedString(body.dueDate)
    if (!isCalendarDate(values.dueDate)) {
      fields.dueDate = 'Must be a real date in YYYY-MM-DD format.'
    }
  }

  return values
}

export function handleListDebts(request: Request) {
  return handleApi(request, async () => {
    const params = new URL(request.url).searchParams
    const email = asTrimmedString(params.get('email')).toLowerCase()
    const id = asTrimmedString(params.get('id'))
    const status = asTrimmedString(params.get('status')).toLowerCase()

    const fields: Fields = {}
    if (!email) fields.email = 'Required.'
    if (status && !STATUSES.includes(status as Status)) {
      fields.status = `Must be one of: ${STATUSES.join(', ')}.`
    }
    assertValid(fields)

    const user = await requireAccount(email)
    const debts = await listForApi({
      userId: user.id,
      ...(id ? { id } : {}),
      ...(status ? { status } : {}),
    })
    if (id && !debts.length) {
      fail(404, `No debt found with id ${id}.`)
    }

    return jsonResponse({ ok: true, debts })
  })
}

export function handleCreateDebt(request: Request) {
  return handleApi(request, async () => {
    const body = await readJsonObject(request)
    const email = asTrimmedString(body.email).toLowerCase()

    const fields: Fields = {}
    const values = parseDebtValues(body, fields)
    const { name, balance, currency, dueDate } = values
    if (!email) fields.email = 'Required.'
    if (name === undefined) fields.name = 'Required.'
    if (balance === undefined) fields.balance = 'Required.'
    if (currency === undefined) fields.currency = 'Required.'
    if (dueDate === undefined) fields.dueDate = 'Required.'
    assertValid(fields)

    const user = await requireAccount(email)
    const id = await createForApi({
      userId: user.id,
      name: name!,
      lender: values.lender ?? 'Personal ledger',
      type: values.type ?? 'Other',
      currency: currency!,
      balance: balance!,
      rate: values.rate ?? 0,
      payments: values.payments ?? 1,
      dueDate: dueDate!,
    })

    return jsonResponse({ ok: true, id }, 201)
  })
}

export function handleUpdateDebt(request: Request) {
  return handleApi(request, async () => {
    const body = await readJsonObject(request)
    const email = asTrimmedString(body.email).toLowerCase()
    const id = asTrimmedString(body.id)

    const fields: Fields = {}
    const changes: DebtValues & { status?: Status } = parseDebtValues(
      body,
      fields,
    )
    if (body.status !== undefined) {
      const status = asTrimmedString(body.status).toLowerCase()
      changes.status = STATUSES.find((item) => item === status)
      if (!changes.status) {
        fields.status = `Must be one of: ${STATUSES.join(', ')}.`
      }
    }
    if (!email) fields.email = 'Required.'
    if (!id) fields.id = 'Required.'
    assertValid(fields)

    if (!Object.keys(changes).length) {
      fail(
        422,
        'Provide at least one field to change: name, lender, type, currency, balance, rate, payments, dueDate or status.',
      )
    }

    const user = await requireAccount(email)
    const updated = await updateForApi({ userId: user.id, id, changes })
    if (!updated) {
      fail(404, `No debt found with id ${id}.`)
    }

    const [debt] = await listForApi({ userId: user.id, id })
    return jsonResponse({ ok: true, debt })
  })
}

/**
 * Deleting by `email` requires at least one more filter, so a typo cannot wipe
 * every debt by accident. Plans and payment history go with the debt.
 */
export function handleDeleteDebt(request: Request) {
  return handleApi(request, async () => {
    const params = new URL(request.url).searchParams
    const read = (key: string) => asTrimmedString(params.get(key))
    const id = read('id')
    const email = read('email').toLowerCase()

    if (id) {
      const user = email ? await requireAccount(email) : null
      const deleted = await removeByIdForApi({
        id,
        ...(user ? { userId: user.id } : {}),
      })
      if (!deleted) {
        fail(404, `No debt found with id ${id}.`)
      }
      return jsonResponse({ ok: true, deleted: 1 })
    }

    if (!email) {
      fail(422, 'Provide ?id= to delete one debt, or ?email= plus a filter.')
    }

    const filters = {
      name: read('name'),
      lender: read('lender'),
      type: read('type'),
      currency: read('currency'),
      status: read('status'),
    }
    if (!Object.values(filters).some(Boolean)) {
      fail(
        422,
        'Deleting by email needs at least one filter: name, lender, type, currency or status.',
      )
    }

    const user = await requireAccount(email)
    const deleted = await removeMatchingForApi({ userId: user.id, ...filters })
    return jsonResponse({ ok: true, deleted })
  })
}

export const Route = createFileRoute('/api/v1/debts')({
  server: {
    handlers: {
      DELETE: ({ request }) => handleDeleteDebt(request),
      GET: ({ request }) => handleListDebts(request),
      OPTIONS: () => new Response(null, { status: 204 }),
      PATCH: ({ request }) => handleUpdateDebt(request),
      POST: ({ request }) => handleCreateDebt(request),
    },
  },
})
