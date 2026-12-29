import type {
  DashboardData,
  Expense,
  RecurringPayment,
  RecurringPaymentCheck,
} from './finance'

/**
 * Pure transforms behind the optimistic dashboard updates. Each one touches a
 * single record, so undoing a failed action never discards another one.
 */

/** Same order the server returns: by due day. */
function sortByDueDay(payments: RecurringPayment[]) {
  return [...payments].sort((left, right) => left.dueDay - right.dueDay)
}

/** Takes only what lives in the browser; the rest comes from the database. */
export function mergeLocalCollections(
  data: DashboardData,
  local: DashboardData,
): DashboardData {
  return {
    ...data,
    incomes: local.incomes,
    investments: local.investments,
    goals: local.goals,
    settings: local.settings,
  }
}

export function addExpense(
  data: DashboardData,
  expense: Expense,
): DashboardData {
  return { ...data, expenses: [expense, ...data.expenses] }
}

export function setExpenseCategory(
  data: DashboardData,
  id: string,
  category: string,
): DashboardData {
  return {
    ...data,
    expenses: data.expenses.map((expense) =>
      expense.id === id ? { ...expense, category } : expense,
    ),
  }
}

export function removeExpense(data: DashboardData, id: string): DashboardData {
  return {
    ...data,
    expenses: data.expenses.filter((expense) => expense.id !== id),
  }
}

/** Inserts the payment, or replaces the one that has the same id. */
export function putRecurringPayment(
  data: DashboardData,
  payment: RecurringPayment,
): DashboardData {
  return {
    ...data,
    recurringPayments: sortByDueDay([
      ...data.recurringPayments.filter((item) => item.id !== payment.id),
      payment,
    ]),
  }
}

/** Applies the defined fields only, like the server does. */
export function patchRecurringPayment(
  data: DashboardData,
  id: string,
  value: Partial<Omit<RecurringPayment, 'id' | 'createdAt'>>,
): DashboardData {
  const changes = Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== undefined),
  )

  return {
    ...data,
    recurringPayments: sortByDueDay(
      data.recurringPayments.map((payment) =>
        payment.id === id ? { ...payment, ...changes } : payment,
      ),
    ),
  }
}

export function removeRecurringPayment(
  data: DashboardData,
  id: string,
): DashboardData {
  return {
    ...data,
    recurringPayments: data.recurringPayments.filter(
      (payment) => payment.id !== id,
    ),
  }
}

/** Swaps a temporary id for the one the server assigned. */
export function replaceRecurringPaymentId(
  data: DashboardData,
  temporaryId: string,
  id: string,
): DashboardData {
  return {
    ...data,
    recurringPayments: data.recurringPayments.map((payment) =>
      payment.id === temporaryId ? { ...payment, id } : payment,
    ),
  }
}

export function findRecurringPaymentCheck(
  data: DashboardData,
  recurringPaymentId: string,
  month: string,
): RecurringPaymentCheck | undefined {
  return data.recurringPaymentChecks.find(
    (check) =>
      check.recurringPaymentId === recurringPaymentId && check.month === month,
  )
}

/** Sets the check of one payment and month; `undefined` clears it. */
export function putRecurringPaymentCheck(
  data: DashboardData,
  recurringPaymentId: string,
  month: string,
  check: RecurringPaymentCheck | undefined,
): DashboardData {
  const others = data.recurringPaymentChecks.filter(
    (item) =>
      item.recurringPaymentId !== recurringPaymentId || item.month !== month,
  )

  return {
    ...data,
    recurringPaymentChecks: check ? [...others, check] : others,
  }
}

/**
 * Mirrors the server's `setCheck`: a repeated state is a no-op, and a new check
 * stores the payment's current amount and today's UTC date.
 */
export function toggleRecurringPaymentCheck(
  data: DashboardData,
  { id, month, paid }: { id: string; month: string; paid: boolean },
  { checkId, now }: { checkId: string; now: Date },
): DashboardData {
  const today = now.toISOString().slice(0, 10)

  if (!paid) {
    return putRecurringPaymentCheck(data, id, month, undefined)
  }

  const payment = data.recurringPayments.find((item) => item.id === id)

  if (!payment || findRecurringPaymentCheck(data, id, month)) {
    return data
  }

  return putRecurringPaymentCheck(data, id, month, {
    id: checkId,
    recurringPaymentId: id,
    month,
    amount: payment.amount,
    paidAt: today,
  })
}
