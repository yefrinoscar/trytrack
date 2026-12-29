import { and, asc, eq } from 'drizzle-orm'
import { getDb } from '../db/client'
import { recurringPaymentChecks, recurringPayments } from '../db/schema'
import { newId } from '../db/ids'
import { toDoc } from '../db/serialize'
import { requireOwnRecord, requireOwnUserId } from './authz'
import type { InferSelectModel } from 'drizzle-orm'

type RecurringStatus = 'active' | 'paused' | 'cancelled'
type RecurringRow = InferSelectModel<typeof recurringPayments>
type RecurringCheckRow = InferSelectModel<typeof recurringPaymentChecks>

export async function listByUser(args: { userId: string }) {
  await requireOwnUserId(args.userId)

  const db = await getDb()
  const rows = await db
    .select()
    .from(recurringPayments)
    .where(eq(recurringPayments.userId, args.userId))
    .orderBy(asc(recurringPayments.dueDay))
    .limit(100)
  return rows.map(toDoc)
}

export async function create(args: {
  userId: string
  name: string
  category: string
  currency: string
  amount: number
  dueDay: number
  startDate: string
  endDate?: string
  status?: RecurringStatus
}) {
  await requireOwnUserId(args.userId)

  const db = await getDb()
  const now = Date.now()
  const id = newId()
  await db.insert(recurringPayments).values({
    id,
    userId: args.userId,
    name: args.name,
    category: args.category,
    currency: args.currency,
    amount: args.amount,
    cadence: 'monthly',
    dueDay: args.dueDay,
    startDate: args.startDate,
    endDate: args.endDate ?? null,
    status: args.status ?? 'active',
    createdAt: now,
    updatedAt: now,
  })
  return id
}

export async function update(args: {
  id: string
  name?: string
  category?: string
  currency?: string
  amount?: number
  dueDay?: number
  startDate?: string
  endDate?: string
  status?: RecurringStatus
}) {
  await requireOwnRecord('recurringPayments', args.id)

  const db = await getDb()
  const { id, ...value } = args
  const updates: Partial<RecurringRow> = {
    ...value,
    updatedAt: Date.now(),
  }
  await db
    .update(recurringPayments)
    .set(updates)
    .where(eq(recurringPayments.id, id))
}

export async function remove(args: { id: string }) {
  await requireOwnRecord('recurringPayments', args.id)

  const db = await getDb()
  await db.delete(recurringPayments).where(eq(recurringPayments.id, args.id))
}

/* ------------------------------------------------------------------ */
/* Session-less helpers used by the public API                         */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Paid / unpaid tracking, one check per payment per month              */
/* ------------------------------------------------------------------ */

/** Every check of one account, so the page can show any month. */
export async function listAllChecks(args: { userId: string }) {
  await requireOwnUserId(args.userId)

  const db = await getDb()
  const rows = await db
    .select()
    .from(recurringPaymentChecks)
    .where(eq(recurringPaymentChecks.userId, args.userId))

  return rows.map(toDoc)
}

/** Checks recorded for one account in a month, as `YYYY-MM`. */
export async function listChecks(args: { userId: string; month: string }) {
  await requireOwnUserId(args.userId)

  const db = await getDb()
  const rows = await db
    .select()
    .from(recurringPaymentChecks)
    .where(
      and(
        eq(recurringPaymentChecks.userId, args.userId),
        eq(recurringPaymentChecks.month, args.month),
      ),
    )

  return rows.map(toDoc)
}

/**
 * Marks a recurring payment as paid (or clears it) for one month.
 * No-op when the state already matches, so double clicks are safe.
 */
export async function setCheck(args: {
  id: string
  month: string
  paid: boolean
  amount?: number
}) {
  await requireOwnRecord('recurringPayments', args.id)

  const db = await getDb()
  const [payment] = await db
    .select()
    .from(recurringPayments)
    .where(eq(recurringPayments.id, args.id))
    .limit(1)

  if (!payment) {
    throw new Error('Recurring payment not found')
  }

  const existing = await db
    .select()
    .from(recurringPaymentChecks)
    .where(
      and(
        eq(recurringPaymentChecks.recurringPaymentId, args.id),
        eq(recurringPaymentChecks.month, args.month),
      ),
    )
    .limit(1)

  if (!args.paid) {
    if (existing.length) {
      await db
        .delete(recurringPaymentChecks)
        .where(eq(recurringPaymentChecks.id, existing[0]!.id))
    }
    return
  }

  if (existing.length) {
    return
  }

  await db.insert(recurringPaymentChecks).values({
    id: newId(),
    userId: payment.userId,
    recurringPaymentId: args.id,
    month: args.month,
    amount: args.amount ?? payment.amount,
    paidAt: new Date().toISOString().slice(0, 10),
    createdAt: Date.now(),
  })
}

/* ------------------------------------------------------------------ */
/* Session-less helpers used by the public API                         */
/* ------------------------------------------------------------------ */

export async function listForApi(userId: string) {
  const db = await getDb()
  return db
    .select()
    .from(recurringPayments)
    .where(eq(recurringPayments.userId, userId))
    .orderBy(asc(recurringPayments.dueDay))
}

/** Checks for an account in a month, without a browser session. */
export async function listChecksForApi(args: {
  userId: string
  month: string
}): Promise<RecurringCheckRow[]> {
  const db = await getDb()
  return await db
    .select()
    .from(recurringPaymentChecks)
    .where(
      and(
        eq(recurringPaymentChecks.userId, args.userId),
        eq(recurringPaymentChecks.month, args.month),
      ),
    )
}

/**
 * Marks a recurring payment paid (or unpaid) by id, without a session.
 * Returns false when the recurring payment does not exist.
 */
export async function setCheckForApi(args: {
  userId: string
  id: string
  month: string
  paid: boolean
  amount?: number
  paidAt?: string
  automatic?: boolean
}) {
  const db = await getDb()
  const [payment] = await db
    .select()
    .from(recurringPayments)
    .where(eq(recurringPayments.id, args.id))
    .limit(1)

  if (!payment || payment.userId !== args.userId) {
    return false
  }

  const checks = recurringPaymentChecks
  const where = and(
    eq(checks.userId, args.userId),
    eq(checks.recurringPaymentId, args.id),
    eq(checks.month, args.month),
  )
  if (!args.paid) {
    await db.delete(checks).where(where)
    return true
  }

  const insert = db.insert(checks).values({
    id: newId(),
    userId: payment.userId,
    recurringPaymentId: args.id,
    month: args.month,
    amount: args.amount ?? payment.amount,
    paidAt: args.paidAt ?? new Date().toISOString().slice(0, 10),
    createdAt: Date.now(),
  })
  const target = [checks.recurringPaymentId, checks.month]
  if (args.automatic || (args.amount === undefined && !args.paidAt)) {
    await insert.onConflictDoNothing({ target })
    if (args.automatic) {
      const [saved] = await db.select().from(checks).where(where)
      if (saved?.amount !== args.amount || saved?.paidAt !== args.paidAt)
        return 'conflict'
    }
  } else {
    await insert.onConflictDoUpdate({
      target,
      set: { amount: args.amount, paidAt: args.paidAt },
    })
  }
  return true
}

/** Creates a recurring payment without a browser session. */
export async function createForApi(args: {
  userId: string
  name: string
  category: string
  currency: string
  amount: number
  dueDay: number
  startDate: string
  endDate?: string
  status?: RecurringStatus
}) {
  const db = await getDb()
  const now = Date.now()
  const id = newId()

  await db.insert(recurringPayments).values({
    id,
    userId: args.userId,
    name: args.name,
    category: args.category,
    currency: args.currency,
    amount: args.amount,
    cadence: 'monthly',
    dueDay: args.dueDay,
    startDate: args.startDate,
    endDate: args.endDate ?? null,
    status: args.status ?? 'active',
    createdAt: now,
    updatedAt: now,
  })

  return id
}

/** Deletes one recurring payment by id. Returns false when it does not exist. */
export async function removeByIdForApi(id: string) {
  const db = await getDb()
  const [row] = await db
    .select({ id: recurringPayments.id })
    .from(recurringPayments)
    .where(eq(recurringPayments.id, id))
    .limit(1)

  if (!row) {
    return false
  }

  await db.delete(recurringPayments).where(eq(recurringPayments.id, id))
  return true
}

/**
 * Deletes every recurring payment of one account that matches the filters.
 * At least one filter is required so a mistake cannot wipe the table.
 */
export async function removeMatchingForApi(args: {
  userId: string
  name?: string
  category?: string
  currency?: string
  status?: string
}) {
  const filters = [
    args.name ? eq(recurringPayments.name, args.name) : null,
    args.category ? eq(recurringPayments.category, args.category) : null,
    args.currency
      ? eq(recurringPayments.currency, args.currency.toUpperCase())
      : null,
    args.status ? eq(recurringPayments.status, args.status) : null,
  ].filter((condition): condition is NonNullable<typeof condition> =>
    Boolean(condition),
  )

  if (!filters.length) {
    throw new Error('At least one filter is required.')
  }

  const where = and(eq(recurringPayments.userId, args.userId), ...filters)
  const db = await getDb()
  const rows = await db
    .select({ id: recurringPayments.id })
    .from(recurringPayments)
    .where(where)

  if (!rows.length) {
    return 0
  }

  await db.delete(recurringPayments).where(where)
  return rows.length
}
