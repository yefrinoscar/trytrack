import {
  assertValid,
  handleApi,
  isCalendarDate,
  requireAccount,
} from '#/server/api-request'
import { isPaymentDate, matchingRecurringBills } from '#/lib/recurring-match'
import { listForApi, setCheckForApi } from '#/server/api/recurringPayments'
import { createFileRoute } from '@tanstack/react-router'
import {
  createForUser,
  listForApi as listExpenses,
  removeByIdForApi,
  removeMatchingForApi,
} from '#/server/api/expenses'
import { findUserByEmail } from '#/server/api/users'
import {
  API_DISABLED_MESSAGE,
  asTrimmedString,
  isApiAuthorized,
  isApiKeyConfigured,
  jsonResponse as json,
} from '#/server/api-key'

/**
 * Public API to register an expense from outside the browser session.
 *
 *   POST /api/v1/expenses
 *   Authorization: Bearer <EXPENSES_API_KEY>
 *   Content-Type: application/json
 *
 *   {
 *     "email": "you@example.com",
 *     "amount": 42.5,
 *     "currency": "USD",
 *     "description": "Lunch",
 *     "category": "Food",
 *     "merchant": "Cafe",
 *     "spentAt": "2026-09-22"
 *   }
 *
 * Authenticates with a single shared key stored as the `EXPENSES_API_KEY`
 * Worker secret, so it never runs without a configured key.
 */

type Payload = {
  detectRecurring?: unknown
  email?: unknown
  amount?: unknown
  currency?: unknown
  description?: unknown
  category?: unknown
  merchant?: unknown
  spentAt?: unknown
}

const CURRENCY_PATTERN = /^[A-Za-z]{3}$/

export function handleListExpenses(request: Request) {
  return handleApi(request, async () => {
    const params = new URL(request.url).searchParams
    const read = (key: string) => asTrimmedString(params.get(key))
    const email = read('email').toLowerCase()
    const month = read('month')
    const from = read('from')
    const to = read('to')
    const category = read('category')
    const currency = read('currency').toUpperCase()
    const fields: Record<string, string> = {}
    if (!email) fields.email = 'Required.'
    if (params.has('month') && !isCalendarDate(month + '-01'))
      fields.month = 'Use YYYY-MM.'
    if (month && (from || to)) fields.month = 'Use month or a date range.'
    if (params.has('from') && !isCalendarDate(from))
      fields.from = 'Use YYYY-MM-DD.'
    if (params.has('to') && !isCalendarDate(to)) fields.to = 'Use YYYY-MM-DD.'
    if (from && to && from > to) fields.to = 'Must be on or after from.'
    if (currency && !CURRENCY_PATTERN.test(currency))
      fields.currency = 'Use a 3-letter code.'
    assertValid(fields)

    const user = await requireAccount(email)
    const expenses = await listExpenses({
      userId: user.id,
      from: month ? month + '-01' : from,
      to: month ? month + '-31' : to,
      category,
      currency,
    })
    const totals = new Map<string, number>()
    for (const expense of expenses) {
      totals.set(
        expense.currency,
        (totals.get(expense.currency) ?? 0) + Math.round(expense.amount * 100),
      )
    }
    const response = json({
      ok: true,
      count: expenses.length,
      totals: Object.fromEntries(
        Array.from(totals, ([code, cents]) => [code, cents / 100]),
      ),
      expenses,
    })
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  })
}

export async function handleCreateExpense(request: Request) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 })
  }

  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed. Use POST.' }, 405)
  }

  if (!isApiKeyConfigured()) {
    return json({ error: API_DISABLED_MESSAGE }, 503)
  }

  if (!isApiAuthorized(request)) {
    return json({ error: 'Unauthorized.' }, 401)
  }

  let payload: Payload
  try {
    payload = (await request.json()) as Payload
  } catch {
    return json({ error: 'Body must be valid JSON.' }, 400)
  }

  const email = asTrimmedString(payload.email).toLowerCase()
  const description = asTrimmedString(payload.description)
  const currency = asTrimmedString(payload.currency).toUpperCase()
  const category = asTrimmedString(payload.category) || 'API'
  const merchant = asTrimmedString(payload.merchant)
  const spentAt = asTrimmedString(payload.spentAt)
  const amount = Number(payload.amount)

  const fields: Record<string, string> = {}
  if (!email) fields.email = 'Required.'
  if (!description) fields.description = 'Required.'
  if (
    payload.detectRecurring !== undefined &&
    typeof payload.detectRecurring !== 'boolean'
  )
    fields.detectRecurring = 'Must be a boolean.'
  if (!Number.isFinite(amount * 100) || Math.round(amount * 100) <= 0) {
    fields.amount = 'Required. Must be a number greater than 0.'
  }
  if (!currency) {
    fields.currency = 'Required.'
  } else if (!CURRENCY_PATTERN.test(currency)) {
    fields.currency = 'Must be a 3-letter code, for example USD or PEN.'
  }
  if (!spentAt) {
    fields.spentAt = 'Required.'
  } else if (!isPaymentDate(spentAt)) {
    fields.spentAt = 'Must use YYYY-MM-DD format.'
  }

  if (Object.keys(fields).length > 0) {
    return json({ error: 'Validation failed.', fields }, 422)
  }

  const user = await findUserByEmail(email)
  if (!user) {
    return json({ error: `No account found for ${email}.` }, 404)
  }

  if (payload.detectRecurring !== false) {
    const matches = matchingRecurringBills(await listForApi(user.id), {
      merchant,
      description,
      currency,
      spentAt,
    })
    if (matches.length > 1)
      return json(
        {
          error: 'Multiple recurring payments match.',
          ids: matches.map((p) => p.id),
        },
        409,
      )
    const payment = matches[0]
    if (payment) {
      const month = spentAt.slice(0, 7)
      const result = await setCheckForApi({
        userId: user.id,
        id: payment.id,
        month,
        paid: true,
        amount: Math.round(amount * 100) / 100,
        paidAt: spentAt,
        automatic: true,
      })
      if (result !== true)
        return json(
          {
            error: 'Review the recurring payment for this month.',
            recurringPaymentId: payment.id,
            month,
          },
          409,
        )
      return json(
        { ok: true, recurringPaymentId: payment.id, month, paid: true },
        200,
      )
    }
  }

  const id = await createForUser({
    userId: user.id,
    amount: Math.round(amount * 100) / 100,
    currency,
    description,
    category,
    ...(merchant ? { merchant } : {}),
    spentAt,
  })

  return json({ ok: true, id }, 201)
}

/**
 * Deletes expenses. Same key as the create endpoint.
 *
 *   DELETE /api/v1/expenses?id=<expenseId>
 *   DELETE /api/v1/expenses?email=you@example.com&spentAt=2026-09-22
 *   DELETE /api/v1/expenses?email=you@example.com&category=Other
 *
 * Deleting by `id` removes a single expense. Deleting by `email` requires at
 * least one more filter, so a typo cannot wipe every expense by accident.
 */
export async function handleDeleteExpense(request: Request) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 })
  }

  if (!isApiKeyConfigured()) {
    return json({ error: API_DISABLED_MESSAGE }, 503)
  }

  if (!isApiAuthorized(request)) {
    return json({ error: 'Unauthorized.' }, 401)
  }

  const params = new URL(request.url).searchParams
  const id = asTrimmedString(params.get('id'))
  const email = asTrimmedString(params.get('email')).toLowerCase()
  const spentAt = asTrimmedString(params.get('spentAt'))
  const category = asTrimmedString(params.get('category'))
  const currency = asTrimmedString(params.get('currency'))
  const description = asTrimmedString(params.get('description'))

  if (id) {
    const deleted = await removeByIdForApi(id)
    if (!deleted) {
      return json({ error: `No expense found with id ${id}.` }, 404)
    }
    return json({ ok: true, deleted: 1 })
  }

  if (!email) {
    return json(
      {
        error: 'Provide ?id= to delete one expense, or ?email= plus a filter.',
      },
      422,
    )
  }

  if (!spentAt && !category && !currency && !description) {
    return json(
      {
        error:
          'Deleting by email needs at least one filter: spentAt, category, currency or description.',
      },
      422,
    )
  }

  const user = await findUserByEmail(email)
  if (!user) {
    return json({ error: `No account found for ${email}.` }, 404)
  }

  const deleted = await removeMatchingForApi({
    userId: user.id,
    ...(spentAt ? { spentAt } : {}),
    ...(category ? { category } : {}),
    ...(currency ? { currency } : {}),
    ...(description ? { description } : {}),
  })

  return json({ ok: true, deleted })
}

export const Route = createFileRoute('/api/v1/expenses')({
  server: {
    handlers: {
      GET: ({ request }) => handleListExpenses(request),
      DELETE: ({ request }) => handleDeleteExpense(request),
      OPTIONS: ({ request }) => handleCreateExpense(request),
      POST: ({ request }) => handleCreateExpense(request),
    },
  },
})
