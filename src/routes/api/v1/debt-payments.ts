import { createFileRoute } from '@tanstack/react-router'
import { listForApi, payForApi, undoPaymentForApi } from '#/server/api/debts'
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
import type { Fields } from '#/server/api-request'

/**
 * Public API to record and undo debt payments.
 *
 *   POST   /api/v1/debt-payments
 *   DELETE /api/v1/debt-payments?email=you@example.com&id=<paymentId>
 *
 * Without `amount` the next installment is paid in full. Full reference:
 * `docs/api-debts.md`.
 */

export function handleCreateDebtPayment(request: Request) {
  return handleApi(request, async () => {
    const body = await readJsonObject(request)
    const email = asTrimmedString(body.email).toLowerCase()
    const debtId = asTrimmedString(body.debtId)
    const paidAt = asTrimmedString(body.paidAt)
    const requestId = asTrimmedString(body.requestId)
    const amount =
      body.amount === undefined
        ? undefined
        : Math.round(asNumber(body.amount) * 100) / 100
    const installmentNumber =
      body.installmentNumber === undefined
        ? undefined
        : asNumber(body.installmentNumber)

    const fields: Fields = {}
    if (!email) fields.email = 'Required.'
    if (!debtId) fields.debtId = 'Required.'
    if (amount !== undefined && !(Number.isFinite(amount) && amount > 0)) {
      fields.amount = 'Must be a number greater than 0.'
    }
    if (
      installmentNumber !== undefined &&
      !(Number.isInteger(installmentNumber) && installmentNumber > 0)
    ) {
      fields.installmentNumber = 'Must be an integer of 1 or more.'
    }
    if (body.paidAt !== undefined && !isCalendarDate(paidAt)) {
      fields.paidAt = 'Must be a real date in YYYY-MM-DD format.'
    }
    if (body.requestId !== undefined && !requestId) {
      fields.requestId = 'Must be a non-empty string.'
    }
    assertValid(fields)

    const user = await requireAccount(email)
    const result = await payForApi({
      userId: user.id,
      debtId,
      ...(amount !== undefined ? { amount } : {}),
      ...(installmentNumber !== undefined ? { installmentNumber } : {}),
      ...(paidAt ? { paidAt } : {}),
      ...(requestId ? { requestId } : {}),
    })
    if (!result) {
      fail(404, `No debt found with id ${debtId}.`)
    }

    const [debt] = await listForApi({ userId: user.id, id: debtId })
    return jsonResponse(
      { ok: true, id: result.payment.id, payment: result.payment, debt },
      result.created ? 201 : 200,
    )
  })
}

export function handleDeleteDebtPayment(request: Request) {
  return handleApi(request, async () => {
    const params = new URL(request.url).searchParams
    const email = asTrimmedString(params.get('email')).toLowerCase()
    const id = asTrimmedString(params.get('id'))

    const fields: Fields = {}
    if (!email) fields.email = 'Required.'
    if (!id) fields.id = 'Required.'
    assertValid(fields)

    const user = await requireAccount(email)
    const debtId = await undoPaymentForApi({ userId: user.id, paymentId: id })
    if (!debtId) {
      fail(404, `No payment found with id ${id}.`)
    }

    const [debt] = await listForApi({ userId: user.id, id: debtId })
    return jsonResponse({ ok: true, deleted: 1, debt })
  })
}

export const Route = createFileRoute('/api/v1/debt-payments')({
  server: {
    handlers: {
      DELETE: ({ request }) => handleDeleteDebtPayment(request),
      OPTIONS: () => new Response(null, { status: 204 }),
      POST: ({ request }) => handleCreateDebtPayment(request),
    },
  },
})
