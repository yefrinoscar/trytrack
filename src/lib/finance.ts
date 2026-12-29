import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from './api-paths'
import { createApiClient, useApi } from './api-client'
import type { ApiClient } from './api-client'
import type { Doc, Id } from './db-types'
import {
  addExpense,
  mergeLocalCollections,
  findRecurringPaymentCheck,
  patchRecurringPayment,
  putRecurringPayment,
  putRecurringPaymentCheck,
  removeExpense,
  setExpenseCategory,
  removeRecurringPayment,
  replaceRecurringPaymentId,
  toggleRecurringPaymentCheck,
} from './optimistic-dashboard'

export type DebtType = 'Credit card' | 'Loan' | 'Mortgage' | 'Other'
export type DebtPaymentMode = 'installments' | 'revolving'
export type DebtStatus = 'active' | 'closed'
export type DebtPlanStatus = 'active' | 'restructured' | 'completed'
export type IncomeFrequency =
  | 'Weekly'
  | 'Biweekly'
  | 'Monthly'
  | 'Quarterly'
  | 'Yearly'
  | 'One-time'
export type InvestmentType =
  | 'ETF'
  | 'Retirement'
  | 'Crypto'
  | 'Brokerage'
  | 'Cash'
export type GoalType = 'Emergency' | 'Debt payoff' | 'Investment' | 'Income'

export interface Debt {
  id: string
  name: string
  lender: string
  type: DebtType
  currency: string
  balance: number
  rate: number
  payments: number
  paymentMode?: DebtPaymentMode
  remainingInstallments?: number
  minimumPayment?: number
  targetPayment?: number
  dueDay?: number
  dueDate: string
  originalBalance?: number
  currentPlanVersion?: number
  activePlan?: DebtInstallmentPlan | null
  installmentPlans?: DebtInstallmentPlan[]
  installmentPayments?: DebtInstallmentPayment[]
  status?: DebtStatus
  createdAt: string
  updatedAt?: string
}

export interface DebtInstallmentPlan {
  version: number
  principalAtStart: number
  installmentsTotal: number
  installmentAmount: number
  startMonth: string
  nextInstallmentNumber: number
  status: DebtPlanStatus
  createdAt: string
  updatedAt: string
}

export interface DebtInstallmentPayment {
  id: string
  planVersion: number
  installmentNumber: number
  amountPaid: number
  paidAt: string
  createdAt: string
}

export interface Expense {
  id: string
  amount: number
  currency: string
  category: string
  description: string
  merchant?: string
  spentAt: string
  createdAt: string
  updatedAt?: string
}

export type EmailExpenseImportStatus =
  | 'pending'
  | 'needs_review'
  | 'confirmed'
  | 'dismissed'

export interface EmailExpenseImport {
  id: string
  emailId: string
  messageId?: string
  from?: string
  to: string[]
  subject?: string
  merchant?: string
  amount?: number
  currency?: string
  spentAt?: string
  occurredAt?: string
  source?: string
  category?: string
  status: EmailExpenseImportStatus
  createdAt: string
  updatedAt: string
}

export interface Income {
  id: string
  name: string
  source: string
  amount: number
  /** Missing on incomes saved before each one had its own currency. */
  currency?: string
  frequency: IncomeFrequency
  nextDate: string
  createdAt: string
}

export interface Investment {
  id: string
  name: string
  account: string
  type: InvestmentType
  currentValue: number
  monthlyContribution: number
  changePct: number
  createdAt: string
}

export interface Goal {
  id: string
  name: string
  type: GoalType
  target: number
  current: number
  deadline: string
  createdAt: string
}

export interface DashboardSettings {
  currency: string
  enabledCurrencies: string[]
  theme: DashboardTheme
  motion: DashboardMotion
  /**
   * How many PEN one USD is worth. Only USD<->PEN conversion is supported, and
   * only to show a rough equivalent next to the original amount.
   */
  usdPenRate: number
  lastUpdated: string
}

/** Fallback USD->PEN rate used until the user sets their own. */
export const DEFAULT_USD_PEN_RATE = 3.38

/**
 * Converts between USD and PEN. Returns null when the pair is not supported,
 * so callers never show a confidently wrong number.
 */
export function convertCurrency(
  amount: number,
  from: string,
  to: string,
  usdPenRate: number,
): number | null {
  const source = from.toUpperCase()
  const target = to.toUpperCase()

  if (source === target) {
    return amount
  }

  if (!Number.isFinite(usdPenRate) || usdPenRate <= 0) {
    return null
  }

  if (source === 'USD' && target === 'PEN') {
    return amount * usdPenRate
  }

  if (source === 'PEN' && target === 'USD') {
    return amount / usdPenRate
  }

  return null
}

export type DashboardTheme = 'dark' | 'light'

export type DashboardMotion = 'full' | 'reduced'

export type RecurringPaymentStatus = 'active' | 'paused' | 'cancelled'

export interface RecurringPayment {
  id: string
  name: string
  category: string
  amount: number
  currency: string
  cadence?: 'monthly'
  dueDay: number
  status: RecurringPaymentStatus
  startDate: string
  endDate?: string
  createdAt: string
  updatedAt?: string
}

/** One recurring payment marked as paid for a specific month. */
export interface RecurringPaymentCheck {
  id: string
  recurringPaymentId: string
  /** YYYY-MM. */
  month: string
  amount: number
  paidAt: string
}

export interface DashboardData {
  debts: Debt[]
  expenses: Expense[]
  emailExpenseImports: EmailExpenseImport[]
  incomes: Income[]
  investments: Investment[]
  goals: Goal[]
  recurringPayments: RecurringPayment[]
  /** Paid state for the current month, keyed by recurring payment id. */
  recurringPaymentChecks: RecurringPaymentCheck[]
  settings: DashboardSettings
}

export type RecentEntryKind = 'Debt' | 'Income' | 'Investment' | 'Goal'

export interface RecentEntry {
  id: string
  label: string
  kind: RecentEntryKind
  meta: string
  amount: number
  createdAt: string
}

export interface DebtProjectionPoint {
  monthIndex: number
  label: string
  balance: number
}

export interface DebtMonthPlanItem {
  id: string
  name: string
  payment: number
  interest: number
  principal: number
  endingBalance: number
}

export interface DebtMonthPlanRow {
  monthIndex: number
  label: string
  totalPayment: number
  interest: number
  principal: number
  endingBalance: number
  debts: DebtMonthPlanItem[]
}

export interface MonthlySpendCurrencySummary {
  currency: string
  plannedDebtPayments: number
  plannedRecurringPayments: number
  actualExpenses: number
  totalMonthlySpend: number
}

export interface MonthlySpendSummary {
  month: string
  plannedDebtPayments: number
  plannedRecurringPayments: number
  actualExpenses: number
  totalMonthlySpend: number
  byCurrency: MonthlySpendCurrencySummary[]
  upcomingDebts: Debt[]
  upcomingRecurringPayments: RecurringPayment[]
}

export type FinanceCollection = keyof Pick<
  DashboardData,
  'debts' | 'expenses' | 'incomes' | 'investments' | 'goals'
>

export type CreateItemInput =
  | { kind: 'debts'; value: Omit<Debt, 'id' | 'createdAt'> }
  | { kind: 'expenses'; value: Omit<Expense, 'id' | 'createdAt'> }
  | { kind: 'incomes'; value: Omit<Income, 'id' | 'createdAt'> }
  | { kind: 'investments'; value: Omit<Investment, 'id' | 'createdAt'> }
  | { kind: 'goals'; value: Omit<Goal, 'id' | 'createdAt'> }

export interface UpdateDebtInput {
  id: string
  value: Omit<Debt, 'id' | 'createdAt'>
}

export interface PayDebtInstallmentInput {
  debtId: string
  expectedInstallmentNumber: number
  paidAt?: string
}

export interface RestructureDebtInstallmentsInput {
  debtId: string
  payments: number
}

export interface PayCustomAmountInput {
  debtId: string
  amountPaid: number
  expectedInstallmentNumber: number
  paidAt?: string
}

export interface UpdateInstallmentAmountInput {
  debtId: string
  installmentAmount: number
}

export interface UndoDebtPaymentInput {
  debtId: string
  paymentId: string
}

export type CreateRecurringPaymentInput = Omit<
  RecurringPayment,
  'id' | 'createdAt'
>

export interface UpdateRecurringPaymentInput {
  id: string
  value: Partial<Omit<RecurringPayment, 'id' | 'createdAt'>>
}

const STORAGE_KEY = 'spends.sh:dashboard:v1'
export const DASHBOARD_QUERY_KEY = ['finance-dashboard'] as const
/** Prefix of the mutations that share one refetch once all have settled. */
const OPTIMISTIC_MUTATION_KEY = ['finance-dashboard', 'optimistic'] as const
const CREATE_ITEM_MUTATION_KEY = [
  ...OPTIMISTIC_MUTATION_KEY,
  'create-item',
] as const
const REMOVE_ITEM_MUTATION_KEY = [
  ...OPTIMISTIC_MUTATION_KEY,
  'remove-item',
] as const
const RECURRING_MUTATION_KEY = [
  ...OPTIMISTIC_MUTATION_KEY,
  'recurring-payments',
] as const
/** Sends recurring payment changes to the server one by one, in click order. */
const RECURRING_MUTATION_SCOPE = { id: 'recurring-payments' }

function roundMoney(value: number) {
  return Math.round(value * 100) / 100
}

export const DASHBOARD_SETTINGS_CHANGE_EVENT = 'finance-settings-change'
export const AVAILABLE_CURRENCIES = [
  'USD',
  'PEN',
  'EUR',
  'GBP',
  'MXN',
  'COP',
] as const
const DEFAULT_ENABLED_CURRENCIES = ['USD', 'PEN'] as const

type DebtDoc = Doc<'debts'>

async function getOrCreateAppUser(
  apiClient: ReturnType<typeof useApi>,
  currency = 'USD',
) {
  return await apiClient.mutation(api.users.ensureCurrent, { currency })
}

function toDebtMutationValue(value: Omit<Debt, 'id' | 'createdAt'>) {
  return {
    name: value.name,
    lender: value.lender,
    type: value.type,
    currency: value.currency,
    balance: value.balance,
    rate: value.rate,
    payments: value.payments,
    ...(value.paymentMode ? { paymentMode: value.paymentMode } : {}),
    ...(typeof value.remainingInstallments === 'number'
      ? { remainingInstallments: value.remainingInstallments }
      : {}),
    ...(typeof value.minimumPayment === 'number'
      ? { minimumPayment: value.minimumPayment }
      : {}),
    ...(typeof value.targetPayment === 'number'
      ? { targetPayment: value.targetPayment }
      : {}),
    ...(typeof value.dueDay === 'number' ? { dueDay: value.dueDay } : {}),
    ...(typeof value.originalBalance === 'number'
      ? { originalBalance: value.originalBalance }
      : {}),
    ...(typeof value.currentPlanVersion === 'number'
      ? { currentPlanVersion: value.currentPlanVersion }
      : {}),
    dueDate: value.dueDate,
    status: value.status ?? 'active',
  }
}

function toDebt(value: DebtDoc): Debt {
  return {
    id: value._id,
    name: value.name,
    lender: value.lender,
    type: value.type,
    currency: value.currency,
    balance: value.balance,
    rate: value.rate,
    payments: value.payments,
    paymentMode: value.paymentMode,
    remainingInstallments: value.remainingInstallments,
    minimumPayment: value.minimumPayment,
    targetPayment: value.targetPayment,
    dueDay: value.dueDay,
    dueDate: value.dueDate,
    originalBalance: value.originalBalance,
    currentPlanVersion: value.currentPlanVersion,
    status: value.status,
    createdAt: new Date(value.createdAt).toISOString(),
    updatedAt: new Date(value.updatedAt).toISOString(),
  }
}

function getDefaultDebtPaymentMode(type: DebtType): DebtPaymentMode {
  return type === 'Credit card' ? 'revolving' : 'installments'
}

/**
 * Maps an `expenses` row from D1 onto the `Expense` shape the dashboard uses.
 * Expenses live in the database (not localStorage) so the public API and email
 * imports are visible in the UI too.
 */
export function toExpenseFromRow(value: Doc<'expenses'>): Expense {
  return {
    id: value._id,
    amount: value.amount,
    currency: value.currency,
    category: value.category,
    description: value.description,
    ...(value.merchant ? { merchant: value.merchant } : {}),
    spentAt: value.spentAt,
    createdAt: new Date(value.createdAt).toISOString(),
    ...(value.updatedAt
      ? { updatedAt: new Date(value.updatedAt).toISOString() }
      : {}),
  }
}

/**
 * Identity of an expense used to merge the database and any rows a browser
 * still has in localStorage, so the same expense is never stored twice.
 * Accepts both a D1 row and a local `Expense`.
 */
export function expenseFingerprint(value: Record<string, any>) {
  return [
    String(value.spentAt ?? ''),
    String(value.currency ?? '').toUpperCase(),
    Number(value.amount ?? 0).toFixed(2),
    String(value.description ?? '')
      .trim()
      .toLowerCase(),
  ].join('|')
}

/**
 * Identity of a recurring payment used to merge the database and any rows a
 * browser still has in localStorage.
 */
export function recurringPaymentFingerprint(value: Record<string, any>) {
  return [
    String(value.name ?? '')
      .trim()
      .toLowerCase(),
    String(value.currency ?? '').toUpperCase(),
    Number(value.amount ?? 0).toFixed(2),
    String(value.startDate ?? ''),
  ].join('|')
}

/** Demo rows shipped in `seedData`; never migrate these to the database. */
const SEED_RECURRING_IDS = new Set([
  'recurring-netflix',
  'recurring-spotify',
  'recurring-phone',
])

/**
 * Maps a `recurring_payments` row from D1 onto the dashboard shape.
 * Recurring payments live in the database so the public API is visible too.
 */
export function toRecurringPaymentFromRow(
  value: Doc<'recurringPayments'>,
): RecurringPayment {
  return {
    id: value._id,
    name: value.name,
    category: value.category,
    amount: value.amount,
    currency: value.currency,
    cadence: 'monthly',
    dueDay: value.dueDay,
    status: value.status,
    startDate: value.startDate,
    ...(value.endDate ? { endDate: value.endDate } : {}),
    createdAt: new Date(value.createdAt).toISOString(),
    ...(value.updatedAt
      ? { updatedAt: new Date(value.updatedAt).toISOString() }
      : {}),
  }
}

function normalizeDebtInstallments(value: number) {
  return Math.max(1, Math.round(value))
}

function deriveDebtDueDay(dueDate: string) {
  return new Date(`${dueDate}T00:00:00`).getDate() || 1
}

function buildDebtRecord(
  value: Omit<Debt, 'id' | 'createdAt'>,
  {
    id,
    createdAt,
    updatedAt,
  }: { id: string; createdAt: string; updatedAt?: string },
): Debt {
  const payments = normalizeDebtInstallments(value.payments)

  return {
    ...value,
    id,
    payments,
    paymentMode: value.paymentMode ?? getDefaultDebtPaymentMode(value.type),
    remainingInstallments:
      typeof value.remainingInstallments === 'number'
        ? normalizeDebtInstallments(value.remainingInstallments)
        : payments,
    dueDay:
      typeof value.dueDay === 'number'
        ? Math.max(1, Math.min(31, Math.round(value.dueDay)))
        : deriveDebtDueDay(value.dueDate),
    originalBalance:
      typeof value.originalBalance === 'number'
        ? value.originalBalance
        : value.balance,
    currentPlanVersion:
      typeof value.currentPlanVersion === 'number'
        ? Math.max(1, Math.round(value.currentPlanVersion))
        : 1,
    activePlan: value.activePlan ?? null,
    installmentPlans: value.installmentPlans,
    installmentPayments: value.installmentPayments,
    status: value.status ?? 'active',
    createdAt,
    updatedAt: updatedAt ?? createdAt,
  }
}

function sortDebtsByDueDate(debts: Debt[]) {
  return [...debts].sort(
    (left, right) =>
      +new Date(`${left.dueDate}T00:00:00`) -
      +new Date(`${right.dueDate}T00:00:00`),
  )
}

type FinanceDashboardMutationContext = {
  previousDashboard?: DashboardData
  /** Undoes only this mutation's record, on top of the latest cache. */
  rollback?: (current: DashboardData) => DashboardData
}

async function replaceDebtRows(
  apiClient: ReturnType<typeof useApi>,
  userId: Id<'users'>,
  debts: Debt[],
) {
  const existing = await apiClient.query(api.debts.listByUser, { userId })

  await Promise.all(
    existing.map((debt: { _id: string }) =>
      apiClient.mutation(api.debts.remove, { id: debt._id }),
    ),
  )

  await Promise.all(
    debts.map((debt) =>
      apiClient.mutation(api.debts.create, {
        userId,
        ...toDebtMutationValue(debt),
      }),
    ),
  )
}

const seedData: DashboardData = {
  debts: [
    {
      id: 'debt-visa',
      name: 'Visa card',
      lender: 'Mercury Bank',
      type: 'Credit card',
      currency: 'USD',
      balance: 1850,
      rate: 26.9,
      payments: 12,
      dueDate: '2026-05-21',
      createdAt: '2026-04-03T09:00:00.000Z',
    },
    {
      id: 'debt-car',
      name: 'Car loan',
      lender: 'Drive Credit',
      type: 'Loan',
      currency: 'USD',
      balance: 8400,
      rate: 6.4,
      payments: 24,
      dueDate: '2026-05-28',
      createdAt: '2026-03-11T09:00:00.000Z',
    },
    {
      id: 'debt-laptop',
      name: 'Laptop payment plan',
      lender: 'Tech Store',
      type: 'Other',
      currency: 'USD',
      balance: 960,
      rate: 0,
      payments: 6,
      dueDate: '2026-05-20',
      createdAt: '2026-04-01T09:00:00.000Z',
    },
  ],
  expenses: [],
  emailExpenseImports: [],
  recurringPaymentChecks: [],
  recurringPayments: [
    {
      id: 'recurring-netflix',
      name: 'Netflix',
      category: 'Subscription',
      amount: 15.99,
      currency: 'USD',
      dueDay: 5,
      status: 'active',
      startDate: '2026-04-15',
      createdAt: '2026-04-15T09:00:00.000Z',
    },
    {
      id: 'recurring-spotify',
      name: 'Spotify',
      category: 'Subscription',
      amount: 10.99,
      currency: 'USD',
      dueDay: 10,
      status: 'active',
      startDate: '2026-04-20',
      createdAt: '2026-04-20T09:00:00.000Z',
    },
    {
      id: 'recurring-phone',
      name: 'Phone plan',
      category: 'Utilities',
      amount: 65.0,
      currency: 'USD',
      dueDay: 20,
      status: 'active',
      startDate: '2026-04-08',
      createdAt: '2026-04-08T09:00:00.000Z',
    },
  ],
  incomes: [],
  investments: [],
  goals: [],
  settings: {
    currency: 'USD',
    enabledCurrencies: ['USD', 'PEN'],
    theme: 'dark',
    motion: 'full',
    usdPenRate: DEFAULT_USD_PEN_RATE,
    lastUpdated: '2026-03-10T16:00:00.000Z',
  },
}

const seedDebtIds = new Set(seedData.debts.map((item) => item.id))
const seedExpenseIds = new Set(seedData.expenses.map((item) => item.id))
const seedIncomeIds = new Set(seedData.incomes.map((item) => item.id))
const seedInvestmentIds = new Set(seedData.investments.map((item) => item.id))
const seedGoalIds = new Set(seedData.goals.map((item) => item.id))

function cloneDashboardData(data: DashboardData): DashboardData {
  return JSON.parse(JSON.stringify(data)) as DashboardData
}

function normalizeCurrencyCode(value: string) {
  return value.trim().toUpperCase()
}

function getValidCurrencyCodeOrNull(value: unknown) {
  if (typeof value !== 'string') {
    return null
  }

  const normalized = normalizeCurrencyCode(value)
  const allowed = new Set(AVAILABLE_CURRENCIES)
  if (allowed.has(normalized as (typeof AVAILABLE_CURRENCIES)[number])) {
    return normalized
  }

  return null
}

function sanitizeEnabledCurrencies(
  input: string[] | undefined,
  fallbackCurrency: string,
) {
  const allowed = new Set(AVAILABLE_CURRENCIES)
  const normalized = (input ?? [])
    .map(normalizeCurrencyCode)
    .filter((currency) =>
      allowed.has(currency as (typeof AVAILABLE_CURRENCIES)[number]),
    )
  const unique = Array.from(new Set(normalized))

  if (unique.length) {
    return unique
  }

  const fallback = normalizeCurrencyCode(fallbackCurrency)
  if (allowed.has(fallback as (typeof AVAILABLE_CURRENCIES)[number])) {
    return [fallback]
  }

  return [...DEFAULT_ENABLED_CURRENCIES]
}

function emptyDashboardData(currency = 'USD'): DashboardData {
  const normalizedCurrency = normalizeCurrencyCode(currency)
  const enabledCurrencies = sanitizeEnabledCurrencies(
    [...DEFAULT_ENABLED_CURRENCIES],
    normalizedCurrency,
  )

  return {
    debts: [],
    expenses: [],
    emailExpenseImports: [],
    incomes: [],
    investments: [],
    goals: [],
    recurringPayments: [],
    recurringPaymentChecks: [],
    settings: {
      currency: enabledCurrencies.includes(normalizedCurrency)
        ? normalizedCurrency
        : enabledCurrencies[0]!,
      enabledCurrencies,
      theme: 'dark',
      motion: 'full',
      usdPenRate: DEFAULT_USD_PEN_RATE,
      lastUpdated: new Date().toISOString(),
    },
  }
}

function normalizeDashboardData(input: unknown): DashboardData {
  const fallback = emptyDashboardData()

  if (!input || typeof input !== 'object') {
    return fallback
  }

  const value = input as Partial<DashboardData>

  return {
    debts: Array.isArray(value.debts)
      ? value.debts.map((debt) => ({
          ...debt,
          currency:
            getValidCurrencyCodeOrNull(debt.currency) ??
            fallback.settings.currency,
          payments:
            typeof (debt as any).payments === 'number'
              ? (debt as any).payments
              : 1,
          paymentMode:
            debt.paymentMode === 'revolving' ||
            debt.paymentMode === 'installments'
              ? debt.paymentMode
              : debt.type === 'Credit card'
                ? 'revolving'
                : 'installments',
          remainingInstallments:
            typeof debt.remainingInstallments === 'number'
              ? debt.remainingInstallments
              : typeof (debt as any).payments === 'number'
                ? Math.max(1, Math.round((debt as any).payments))
                : 1,
          dueDay:
            typeof debt.dueDay === 'number'
              ? Math.max(1, Math.min(31, Math.round(debt.dueDay)))
              : new Date(`${debt.dueDate}T00:00:00`).getDate() || 1,
          originalBalance:
            typeof debt.originalBalance === 'number'
              ? debt.originalBalance
              : debt.balance,
          currentPlanVersion:
            typeof debt.currentPlanVersion === 'number'
              ? Math.max(1, Math.round(debt.currentPlanVersion))
              : 1,
          status: debt.status === 'closed' ? 'closed' : 'active',
          updatedAt:
            typeof debt.updatedAt === 'string'
              ? debt.updatedAt
              : debt.createdAt,
        }))
      : fallback.debts,
    expenses: Array.isArray(value.expenses)
      ? value.expenses.map((expense) => ({
          ...expense,
          currency:
            getValidCurrencyCodeOrNull(expense.currency) ??
            fallback.settings.currency,
          spentAt:
            typeof expense.spentAt === 'string' && expense.spentAt
              ? expense.spentAt
              : typeof expense.createdAt === 'string' && expense.createdAt
                ? expense.createdAt.slice(0, 10)
                : new Date().toISOString().slice(0, 10),
          updatedAt:
            typeof expense.updatedAt === 'string'
              ? expense.updatedAt
              : expense.createdAt,
        }))
      : fallback.expenses,
    emailExpenseImports: Array.isArray(value.emailExpenseImports)
      ? value.emailExpenseImports
      : fallback.emailExpenseImports,
    incomes: Array.isArray(value.incomes) ? value.incomes : fallback.incomes,
    investments: Array.isArray(value.investments)
      ? value.investments
      : fallback.investments,
    goals: Array.isArray(value.goals) ? value.goals : fallback.goals,
    recurringPayments: Array.isArray(value.recurringPayments)
      ? value.recurringPayments.map((payment) => ({
          ...payment,
          currency:
            getValidCurrencyCodeOrNull(payment.currency) ??
            fallback.settings.currency,
          dueDay:
            typeof payment.dueDay === 'number'
              ? Math.max(1, Math.min(31, Math.round(payment.dueDay)))
              : 1,
          status:
            payment.status === 'paused' || payment.status === 'cancelled'
              ? payment.status
              : 'active',
          startDate:
            typeof payment.startDate === 'string' && payment.startDate
              ? payment.startDate
              : typeof payment.createdAt === 'string' && payment.createdAt
                ? payment.createdAt.slice(0, 10)
                : new Date().toISOString().slice(0, 10),
          cadence: 'monthly',
          updatedAt:
            typeof payment.updatedAt === 'string'
              ? payment.updatedAt
              : typeof payment.createdAt === 'string'
                ? payment.createdAt
                : new Date().toISOString(),
        }))
      : fallback.recurringPayments,
    recurringPaymentChecks: Array.isArray(value.recurringPaymentChecks)
      ? value.recurringPaymentChecks
          .filter(
            (check) =>
              check &&
              typeof check.id === 'string' &&
              typeof check.recurringPaymentId === 'string' &&
              typeof check.month === 'string',
          )
          .map((check) => ({
            id: check.id,
            recurringPaymentId: check.recurringPaymentId,
            month: check.month,
            amount: typeof check.amount === 'number' ? check.amount : 0,
            paidAt:
              typeof check.paidAt === 'string'
                ? check.paidAt
                : new Date().toISOString().slice(0, 10),
          }))
      : [],
    settings: {
      currency: (() => {
        const rawCurrency =
          typeof value.settings?.currency === 'string'
            ? normalizeCurrencyCode(value.settings.currency)
            : fallback.settings.currency
        const enabled = sanitizeEnabledCurrencies(
          Array.isArray(value.settings?.enabledCurrencies)
            ? value.settings?.enabledCurrencies
            : fallback.settings.enabledCurrencies,
          rawCurrency,
        )

        return enabled.includes(rawCurrency) ? rawCurrency : enabled[0]!
      })(),
      enabledCurrencies: sanitizeEnabledCurrencies(
        Array.isArray(value.settings?.enabledCurrencies)
          ? value.settings?.enabledCurrencies
          : fallback.settings.enabledCurrencies,
        typeof value.settings?.currency === 'string'
          ? value.settings.currency
          : fallback.settings.currency,
      ),
      theme:
        value.settings?.theme === 'light' || value.settings?.theme === 'dark'
          ? value.settings.theme
          : fallback.settings.theme,
      motion:
        value.settings?.motion === 'reduced' ||
        value.settings?.motion === 'full'
          ? value.settings.motion
          : fallback.settings.motion,
      usdPenRate:
        typeof value.settings?.usdPenRate === 'number' &&
        Number.isFinite(value.settings.usdPenRate) &&
        value.settings.usdPenRate > 0
          ? value.settings.usdPenRate
          : fallback.settings.usdPenRate,
      lastUpdated:
        typeof value.settings?.lastUpdated === 'string'
          ? value.settings.lastUpdated
          : fallback.settings.lastUpdated,
    },
  }
}

export function getStoredDashboardSettings(): DashboardSettings {
  if (typeof window === 'undefined') {
    return emptyDashboardData().settings
  }

  const raw = window.localStorage.getItem(STORAGE_KEY)

  if (!raw) {
    return emptyDashboardData().settings
  }

  try {
    return normalizeDashboardData(JSON.parse(raw)).settings
  } catch {
    return emptyDashboardData().settings
  }
}

function starterDashboardData(currency = 'USD'): DashboardData {
  const next = cloneDashboardData(seedData)
  const normalizedCurrency = normalizeCurrencyCode(currency)
  const enabledCurrencies = sanitizeEnabledCurrencies(
    next.settings.enabledCurrencies,
    normalizedCurrency,
  )

  next.settings = {
    ...next.settings,
    currency: enabledCurrencies.includes(normalizedCurrency)
      ? normalizedCurrency
      : enabledCurrencies[0]!,
    enabledCurrencies,
    theme: 'dark',
    motion: 'full',
    lastUpdated: new Date().toISOString(),
  }

  return next
}

async function readDashboardData(): Promise<DashboardData> {
  if (typeof window === 'undefined') {
    return starterDashboardData()
  }

  const raw = window.localStorage.getItem(STORAGE_KEY)

  if (!raw) {
    return starterDashboardData()
  }

  try {
    return normalizeDashboardData(JSON.parse(raw))
  } catch {
    return starterDashboardData()
  }
}

async function writeDashboardData(data: DashboardData): Promise<DashboardData> {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    window.dispatchEvent(new Event(DASHBOARD_SETTINGS_CHANGE_EVENT))
  }

  return data
}

async function updateDashboardData(
  updater: (current: DashboardData) => DashboardData,
): Promise<DashboardData> {
  const current = await readDashboardData()
  const next = updater(current)

  return writeDashboardData({
    ...next,
    settings: {
      ...next.settings,
      lastUpdated: new Date().toISOString(),
    },
  })
}

function createId(prefix: string) {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return `${prefix}-${crypto.randomUUID()}`
  }

  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

function toExpenseFromEmailImport(
  item: EmailExpenseImport,
  createdAt = new Date().toISOString(),
  category = 'Email import',
): Expense | null {
  if (typeof item.amount !== 'number' || !item.currency || !item.spentAt) {
    return null
  }

  return {
    id: `expense-email-${item.emailId}`,
    amount: item.amount,
    currency: item.currency,
    category,
    description: item.merchant ?? item.subject ?? 'Email expense',
    merchant: item.merchant,
    spentAt: item.spentAt,
    createdAt,
    updatedAt: createdAt,
  }
}

/**
 * Loads the whole dashboard in a single round trip.
 *
 * Exported rather than inlined so it can be called outside the hook (a route
 * loader, a test) and so the fetch stays separate from the React wiring.
 */
export async function fetchDashboardData(
  apiClient: ApiClient = createApiClient(),
): Promise<DashboardData> {
  let localData = await readDashboardData()

  // One round trip for the whole page. This used to be seven sequential
  // calls, which cost seconds of waiting on every load.
  const payload = await apiClient.query(api.dashboard.bootstrap, {})

  if (!payload) {
    throw new Error('Unauthenticated')
  }

  const user = payload.user
  let debtRows = payload.debts as any[]
  let expenseRows = payload.expenses as any[]
  let recurringRows = payload.recurringPayments as any[]
  const checkRows = payload.recurringPaymentChecks as any[]
  const emailExpenseImports = payload.emailExpenseImports as any[]
  const installmentOverview = payload.installmentOverview as any[]

  // Migration path for a browser that still holds rows locally. The local copy
  // is cleared afterwards: an empty database also means "the user deleted every
  // debt", and those must not come back. Demo rows are never migrated.
  const localDebts = localData.debts.filter((debt) => !seedDebtIds.has(debt.id))

  if (localDebts.length) {
    if (!debtRows.length) {
      await Promise.all(
        localDebts.map((debt) =>
          apiClient.mutation(api.debts.create, {
            userId: user._id,
            ...toDebtMutationValue(debt),
          }),
        ),
      )

      debtRows = await apiClient.query(api.debts.listByUser, {
        userId: user._id,
      })
    }

    localData = await writeDashboardData({ ...localData, debts: [] })
  }

  if (localData.expenses.length) {
    const known = new Set(
      expenseRows.map((row: Doc<'expenses'>) => expenseFingerprint(row)),
    )
    const missing = localData.expenses.filter(
      (expense) => !known.has(expenseFingerprint(expense)),
    )

    if (missing.length) {
      await Promise.all(
        missing.map((expense) =>
          apiClient.mutation(api.expenses.create, {
            userId: user._id,
            amount: expense.amount,
            currency: expense.currency,
            category: expense.category,
            description: expense.description,
            ...(expense.merchant ? { merchant: expense.merchant } : {}),
            spentAt: expense.spentAt,
          }),
        ),
      )

      expenseRows = await apiClient.query(api.expenses.listByUser, {
        userId: user._id,
      })
    }

    localData = await writeDashboardData({ ...localData, expenses: [] })
  }

  // Demo rows that ship in seedData are never migrated.
  const localRecurring = localData.recurringPayments.filter(
    (payment) => !SEED_RECURRING_IDS.has(payment.id),
  )

  if (localRecurring.length) {
    const knownRecurring = new Set(
      recurringRows.map((row: Doc<'recurringPayments'>) =>
        recurringPaymentFingerprint(row),
      ),
    )
    const missingRecurring = localRecurring.filter(
      (payment) => !knownRecurring.has(recurringPaymentFingerprint(payment)),
    )

    if (missingRecurring.length) {
      await Promise.all(
        missingRecurring.map((payment) =>
          apiClient.mutation(api.recurringPayments.create, {
            userId: user._id,
            name: payment.name,
            category: payment.category,
            currency: payment.currency,
            amount: payment.amount,
            dueDay: payment.dueDay,
            startDate: payment.startDate,
            ...(payment.endDate ? { endDate: payment.endDate } : {}),
            status: payment.status,
          }),
        ),
      )

      recurringRows = await apiClient.query(api.recurringPayments.listByUser, {
        userId: user._id,
      })
    }

    localData = await writeDashboardData({
      ...localData,
      recurringPayments: [],
    })
  }

  const installmentOverviewByDebtId = new Map(
    installmentOverview.map(
      (item: {
        debtId: string
        originalBalance: number
        currentPlanVersion: number
        plans: DebtInstallmentPlan[]
        payments: DebtInstallmentPayment[]
      }) => [item.debtId, item] as const,
    ),
  )

  return {
    ...localData,
    expenses: expenseRows.map((row: Doc<'expenses'>) => toExpenseFromRow(row)),
    recurringPayments: recurringRows.map((row: Doc<'recurringPayments'>) =>
      toRecurringPaymentFromRow(row),
    ),
    recurringPaymentChecks: checkRows.map((row: any) => ({
      id: row._id,
      recurringPaymentId: row.recurringPaymentId,
      month: row.month,
      amount: row.amount,
      paidAt: row.paidAt,
    })),
    emailExpenseImports: emailExpenseImports.map((item: any) => ({
      id: item._id,
      emailId: item.emailId,
      messageId: item.messageId,
      from: item.from,
      to: item.to,
      subject: item.subject,
      merchant: item.merchant,
      amount: item.amount,
      currency: item.currency,
      spentAt: item.spentAt,
      occurredAt: item.occurredAt,
      source: item.source,
      category: item.category,
      status: item.status,
      createdAt: new Date(item.createdAt).toISOString(),
      updatedAt: new Date(item.updatedAt).toISOString(),
    })),
    debts: debtRows.map((debt: any) => {
      const nextDebt = toDebt(debt)
      const overview = installmentOverviewByDebtId.get(debt._id)

      if (!overview) {
        return nextDebt
      }

      const installmentPlans: DebtInstallmentPlan[] = overview.plans.map(
        (plan) => ({
          ...plan,
          status: plan.status as DebtPlanStatus,
        }),
      )
      const installmentPayments: DebtInstallmentPayment[] =
        overview.payments.map(
          (payment) => ({ ...payment }) as DebtInstallmentPayment,
        )

      const activePlan =
        installmentPlans.find((plan) => plan.status === 'active') ??
        installmentPlans.at(-1) ??
        null

      return {
        ...nextDebt,
        originalBalance: overview.originalBalance,
        currentPlanVersion: overview.currentPlanVersion,
        activePlan,
        installmentPlans,
        installmentPayments,
      }
    }),
  }
}

export function useFinanceDashboard(enabled = true) {
  const apiClient = useApi()

  return useQuery({
    queryKey: DASHBOARD_QUERY_KEY,
    queryFn: () => fetchDashboardData(apiClient),
    enabled,
    staleTime: 0,
    gcTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
  })
}

export function useFinanceActions() {
  const apiClient = useApi()
  const queryClient = useQueryClient()

  const syncCache = (next: DashboardData) => {
    queryClient.setQueryData(DASHBOARD_QUERY_KEY, next)
  }
  /** Local data has no real debts or expenses, so it must not replace them. */
  const syncLocalCollections = (local: DashboardData) => {
    const current = queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

    if (current) {
      syncCache(mergeLocalCollections(current, local))
    }
  }
  /**
   * Refetches once the last optimistic mutation settles. An earlier refetch
   * would return without the pending ones and make their rows flicker.
   */
  const invalidateDashboardWhenIdle = () => {
    // The mutation that is settling still counts as pending.
    if (queryClient.isMutating({ mutationKey: OPTIMISTIC_MUTATION_KEY }) <= 1) {
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    }
  }
  const applyRollback = (
    context: FinanceDashboardMutationContext | undefined,
  ) => {
    const current = queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

    if (current && context?.rollback) {
      syncCache(context.rollback(current))
    }
  }
  /**
   * Recurring mutations run in order, so any other pending one for the same
   * payment is newer. Its state wins, and the final refetch reconciles.
   */
  const rollbackRecurringPayment = (
    id: string,
    context: FinanceDashboardMutationContext | undefined,
  ) => {
    const pendingForPayment = queryClient.isMutating({
      mutationKey: RECURRING_MUTATION_KEY,
      predicate: ({ state }) => {
        const variables = state.variables as string | { id?: string }
        return (typeof variables === 'string' ? variables : variables.id) === id
      },
    })

    if (pendingForPayment <= 1) {
      applyRollback(context)
    }
  }
  const updateDashboardDataFromCache = async (
    updater: (current: DashboardData) => DashboardData,
  ) => {
    const cached =
      queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY) ?? null
    const current = cached ?? (await readDashboardData())
    const updated = updater(current)
    const next = {
      ...updated,
      settings: {
        ...updated.settings,
        lastUpdated: new Date().toISOString(),
      },
    }

    // Debts live in the database; a local copy would bring deleted ones back.
    await writeDashboardData({ ...next, debts: [] })
    return next
  }

  const createItemMutation = useMutation({
    mutationKey: CREATE_ITEM_MUTATION_KEY,
    mutationFn: async (input: CreateItemInput) => {
      if (input.kind === 'debts') {
        const localData = await readDashboardData()
        const user = await getOrCreateAppUser(
          apiClient,
          localData.settings.currency,
        )

        await apiClient.mutation(api.debts.create, {
          userId: user._id,
          ...toDebtMutationValue(input.value),
        })

        return null
      }

      if (input.kind === 'expenses') {
        const localData = await readDashboardData()
        const user = await getOrCreateAppUser(
          apiClient,
          localData.settings.currency,
        )

        await apiClient.mutation(api.expenses.create, {
          userId: user._id,
          ...input.value,
        })

        return null
      }

      return updateDashboardData((current) => {
        const createdAt = new Date().toISOString()

        switch (input.kind) {
          case 'incomes':
            return {
              ...current,
              incomes: [
                {
                  ...input.value,
                  id: createId('income'),
                  createdAt,
                },
                ...current.incomes,
              ],
            }
          case 'investments':
            return {
              ...current,
              investments: [
                {
                  ...input.value,
                  id: createId('investment'),
                  createdAt,
                },
                ...current.investments,
              ],
            }
          case 'goals':
            return {
              ...current,
              goals: [
                {
                  ...input.value,
                  id: createId('goal'),
                  createdAt,
                },
                ...current.goals,
              ],
            }
        }
      })
    },
    onMutate: async (input): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })

      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (!previousDashboard) {
        return {}
      }

      if (input.kind === 'debts') {
        const createdAt = new Date().toISOString()
        const optimisticDebt = buildDebtRecord(input.value, {
          id: createId('temp-debt'),
          createdAt,
          updatedAt: createdAt,
        })

        syncCache({
          ...previousDashboard,
          debts: sortDebtsByDueDate([
            optimisticDebt,
            ...previousDashboard.debts,
          ]),
        })
      }

      if (input.kind === 'expenses') {
        const createdAt = new Date().toISOString()
        const id = createId('temp-expense')

        syncCache(
          addExpense(previousDashboard, {
            ...input.value,
            id,
            createdAt,
            updatedAt: createdAt,
          }),
        )

        return { rollback: (current) => removeExpense(current, id) }
      }

      return { previousDashboard }
    },
    onError: (_error, _input, context) => {
      applyRollback(context)

      if (context?.previousDashboard) {
        syncCache(context.previousDashboard)
      }
    },
    onSuccess: (next) => {
      if (next) {
        syncLocalCollections(next)
      }
    },
    // Every kind, since a refetch skipped by another mutation may depend on it.
    onSettled: invalidateDashboardWhenIdle,
  })

  const updateExpenseCategoryMutation = useMutation({
    mutationKey: [...OPTIMISTIC_MUTATION_KEY, 'expense-category'],
    mutationFn: async ({ id, category }: Pick<Expense, 'id' | 'category'>) => {
      await apiClient.mutation(api.expenses.update, {
        id: id as Id<'expenses'>,
        category,
      })
    },
    onMutate: async ({
      id,
      category,
    }): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const data = queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)
      const previous = data?.expenses.find((item) => item.id === id)
      if (!data || !previous) return {}

      syncCache(setExpenseCategory(data, id, category))
      return {
        rollback: (current) =>
          current.expenses.find((item) => item.id === id)?.category === category
            ? setExpenseCategory(current, id, previous.category)
            : current,
      }
    },
    onError: (_error, _input, context) => applyRollback(context),
    onSettled: invalidateDashboardWhenIdle,
  })

  const removeItemMutation = useMutation({
    mutationKey: REMOVE_ITEM_MUTATION_KEY,
    mutationFn: async ({
      kind,
      id,
    }: {
      kind: FinanceCollection
      id: string
    }) => {
      if (kind === 'debts') {
        await apiClient.mutation(api.debts.remove, { id: id as Id<'debts'> })
        return null
      }

      if (kind === 'expenses') {
        await apiClient.mutation(api.expenses.remove, {
          id: id as Id<'expenses'>,
        })
        return null
      }

      return updateDashboardData((current) => ({
        ...current,
        [kind]: current[kind].filter((item) => item.id !== id),
      }))
    },
    onMutate: async ({
      kind,
      id,
    }): Promise<FinanceDashboardMutationContext> => {
      if (kind !== 'debts' && kind !== 'expenses') {
        return {}
      }

      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })

      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (!previousDashboard) {
        return {}
      }

      if (kind === 'expenses') {
        const expense = previousDashboard.expenses.find(
          (item) => item.id === id,
        )
        syncCache(removeExpense(previousDashboard, id))

        return expense
          ? { rollback: (current) => addExpense(current, expense) }
          : {}
      }

      const debt = previousDashboard.debts.find((item) => item.id === id)
      syncCache({
        ...previousDashboard,
        debts: previousDashboard.debts.filter((item) => item.id !== id),
      })

      return debt
        ? {
            rollback: (current) => ({
              ...current,
              debts: sortDebtsByDueDate([...current.debts, debt]),
            }),
          }
        : {}
    },
    onError: (_error, _input, context) => applyRollback(context),
    onSuccess: (next) => {
      if (next) {
        syncLocalCollections(next)
      }
    },
    // Waits for the other deletions, or their rows would reappear.
    onSettled: invalidateDashboardWhenIdle,
  })

  const confirmEmailExpenseImportMutation = useMutation({
    mutationFn: async ({ category, id }: { category?: string; id: string }) => {
      const cached =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY) ?? null
      const item =
        cached?.emailExpenseImports.find((entry) => entry.id === id) ?? null

      await apiClient.mutation(api.expenses.confirmEmailImport, {
        ...(category ? { category } : {}),
        id: id as Id<'emailExpenseImports'>,
      })

      if (!item) {
        return null
      }

      return updateDashboardDataFromCache((current) => {
        const expense = toExpenseFromEmailImport(
          item,
          new Date().toISOString(),
          category,
        )

        return {
          ...current,
          emailExpenseImports: current.emailExpenseImports.filter(
            (entry) => entry.id !== id,
          ),
          expenses:
            expense &&
            !current.expenses.some((entry) => entry.id === expense.id)
              ? [expense, ...current.expenses]
              : current.expenses,
        }
      })
    },
    onMutate: async ({
      category,
      id,
    }): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (previousDashboard) {
        const item = previousDashboard.emailExpenseImports.find(
          (entry) => entry.id === id,
        )
        const expense = item
          ? toExpenseFromEmailImport(item, new Date().toISOString(), category)
          : null

        syncCache({
          ...previousDashboard,
          emailExpenseImports: previousDashboard.emailExpenseImports.filter(
            (entry) => entry.id !== id,
          ),
          expenses:
            expense &&
            !previousDashboard.expenses.some((entry) => entry.id === expense.id)
              ? [expense, ...previousDashboard.expenses]
              : previousDashboard.expenses,
        })
      }

      return { previousDashboard }
    },
    onError: (_error, _id, context) => {
      if (context?.previousDashboard) {
        syncCache(context.previousDashboard)
      }
    },
    onSuccess: (next) => {
      if (next) {
        syncCache(next)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })

  const dismissEmailExpenseImportMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.mutation(api.expenses.dismissEmailImport, {
        id: id as Id<'emailExpenseImports'>,
      })
      return null
    },
    onMutate: async (id): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (previousDashboard) {
        syncCache({
          ...previousDashboard,
          emailExpenseImports: previousDashboard.emailExpenseImports.filter(
            (item) => item.id !== id,
          ),
        })
      }

      return { previousDashboard }
    },
    onError: (_error, _id, context) => {
      if (context?.previousDashboard) {
        syncCache(context.previousDashboard)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })

  const updateEmailExpenseImportCategoryMutation = useMutation({
    mutationFn: async ({ category, id }: { category: string; id: string }) => {
      await apiClient.mutation(api.expenses.updateEmailImportCategory, {
        category,
        id: id as Id<'emailExpenseImports'>,
      })

      return updateDashboardDataFromCache((current) => ({
        ...current,
        emailExpenseImports: current.emailExpenseImports.map((item) =>
          item.id === id
            ? {
                ...item,
                category,
                updatedAt: new Date().toISOString(),
              }
            : item,
        ),
      }))
    },
    onMutate: async ({
      category,
      id,
    }): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (previousDashboard) {
        syncCache({
          ...previousDashboard,
          emailExpenseImports: previousDashboard.emailExpenseImports.map(
            (item) =>
              item.id === id
                ? {
                    ...item,
                    category,
                    updatedAt: new Date().toISOString(),
                  }
                : item,
          ),
        })
      }

      return { previousDashboard }
    },
    onError: (_error, _input, context) => {
      if (context?.previousDashboard) {
        syncCache(context.previousDashboard)
      }
    },
    onSuccess: (next) => {
      if (next) {
        syncCache(next)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })

  const updateDebtMutation = useMutation({
    mutationFn: async ({ id, value }: UpdateDebtInput) => {
      await apiClient.mutation(api.debts.update, {
        id: id as Id<'debts'>,
        ...toDebtMutationValue(value),
      })
      return null
    },
    onMutate: async ({
      id,
      value,
    }): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })

      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (!previousDashboard) {
        return {}
      }

      const updatedAt = new Date().toISOString()

      syncCache({
        ...previousDashboard,
        debts: sortDebtsByDueDate(
          previousDashboard.debts.map((debt) =>
            debt.id === id
              ? buildDebtRecord(
                  { ...debt, ...value, updatedAt },
                  {
                    id: debt.id,
                    createdAt: debt.createdAt,
                    updatedAt,
                  },
                )
              : debt,
          ),
        ),
      })

      return { previousDashboard }
    },
    onError: (_error, _input, context) => {
      if (context?.previousDashboard) {
        syncCache(context.previousDashboard)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })

  const payDebtInstallmentMutation = useMutation({
    mutationFn: async ({
      debtId,
      expectedInstallmentNumber,
      paidAt,
    }: PayDebtInstallmentInput) => {
      await apiClient.mutation(api.debts.payNextInstallment, {
        debtId: debtId as Id<'debts'>,
        expectedInstallmentNumber,
        ...(paidAt ? { paidAt } : {}),
        requestId: crypto.randomUUID(),
      })
      return null
    },
    onMutate: async ({
      debtId,
      expectedInstallmentNumber,
      paidAt,
    }): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (!previousDashboard) {
        return {}
      }

      const now = new Date().toISOString().slice(0, 10)
      const tempPaymentId = `temp-${crypto.randomUUID()}`

      syncCache({
        ...previousDashboard,
        debts: previousDashboard.debts.map((debt) => {
          if (debt.id !== debtId) {
            return debt
          }

          const activePlan =
            debt.activePlan ??
            (debt.installmentPlans ?? []).find((p) => p.status === 'active')

          if (
            !activePlan ||
            activePlan.nextInstallmentNumber !== expectedInstallmentNumber
          ) {
            return debt
          }

          const amountPaid = roundMoney(
            expectedInstallmentNumber === activePlan.installmentsTotal
              ? debt.balance
              : Math.min(debt.balance, activePlan.installmentAmount),
          )
          const newBalance = roundMoney(Math.max(0, debt.balance - amountPaid))
          const nextInstallmentNumber = expectedInstallmentNumber + 1
          const isCompleted =
            newBalance <= 0 ||
            nextInstallmentNumber > activePlan.installmentsTotal
          const newRemaining = Math.max(
            0,
            activePlan.installmentsTotal - nextInstallmentNumber + 1,
          )
          const updatedPlan = {
            ...activePlan,
            nextInstallmentNumber,
            status: isCompleted ? 'completed' : activePlan.status,
          }
          const tempPayment: DebtInstallmentPayment = {
            id: tempPaymentId,
            planVersion: activePlan.version,
            installmentNumber: expectedInstallmentNumber,
            amountPaid,
            paidAt: paidAt ?? now,
            createdAt: new Date().toISOString(),
          }

          return {
            ...debt,
            balance: newBalance,
            status: isCompleted ? 'closed' : 'active',
            remainingInstallments: newRemaining,
            installmentPlans: (debt.installmentPlans ?? []).map((plan) =>
              plan.version === activePlan.version ? updatedPlan : plan,
            ),
            installmentPayments: [
              ...(debt.installmentPayments ?? []),
              tempPayment,
            ],
            activePlan: updatedPlan,
          }
        }),
      })

      return { previousDashboard }
    },
    onError: (_error, _input, context) => {
      if (context?.previousDashboard) {
        syncCache(context.previousDashboard)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })

  const restructureDebtInstallmentsMutation = useMutation({
    mutationFn: async ({
      debtId,
      payments,
    }: RestructureDebtInstallmentsInput) => {
      await apiClient.mutation(api.debts.restructureInstallments, {
        debtId: debtId as Id<'debts'>,
        payments,
      })
      return null
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })

  const payCustomAmountMutation = useMutation({
    mutationFn: async ({
      debtId,
      amountPaid,
      expectedInstallmentNumber,
      paidAt,
    }: PayCustomAmountInput) => {
      await apiClient.mutation(api.debts.payCustomAmount, {
        debtId: debtId as Id<'debts'>,
        amountPaid,
        expectedInstallmentNumber,
        ...(paidAt ? { paidAt } : {}),
        requestId: crypto.randomUUID(),
      })
      return null
    },
    onMutate: async ({
      debtId,
      amountPaid,
      expectedInstallmentNumber,
    }): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (!previousDashboard) {
        return {}
      }

      const now = new Date().toISOString().slice(0, 10)
      const tempPaymentId = `temp-${crypto.randomUUID()}`

      syncCache({
        ...previousDashboard,
        debts: previousDashboard.debts.map((debt) => {
          if (debt.id !== debtId) {
            return debt
          }
          const activePlan =
            debt.activePlan ??
            (debt.installmentPlans ?? []).find((p) => p.status === 'active')
          if (
            activePlan &&
            activePlan.nextInstallmentNumber !== expectedInstallmentNumber
          ) {
            return debt
          }
          const newBalance = roundMoney(Math.max(0, debt.balance - amountPaid))
          const isCompleted = newBalance <= 0

          const totalInstallments = debt.payments ?? 1
          const paidCount = (debt.installmentPayments?.length ?? 0) + 1
          const remainingInstallments = Math.max(
            0,
            totalInstallments - paidCount,
          )

          let newInstallments = debt.installmentPlans ?? []
          let newPayments = debt.installmentPayments ?? []
          let newRemaining = remainingInstallments
          let newStatus: DebtStatus = debt.status ?? 'active'
          let newActivePlan = debt.activePlan

          if (isCompleted) {
            newStatus = 'closed'
            newRemaining = 0
          }

          if (activePlan && !isCompleted && remainingInstallments > 0) {
            const futureAmount = roundMoney(newBalance / remainingInstallments)
            const updatedPlan = {
              ...activePlan,
              installmentAmount: futureAmount,
            }
            newInstallments = (debt.installmentPlans ?? []).map((p) =>
              p.version === activePlan.version ? updatedPlan : p,
            )
            newActivePlan = updatedPlan
          }

          const tempPayment: DebtInstallmentPayment = {
            id: tempPaymentId,
            planVersion: newActivePlan?.version ?? 1,
            installmentNumber: newActivePlan?.nextInstallmentNumber ?? 1,
            amountPaid,
            paidAt: now,
            createdAt: new Date().toISOString(),
          }

          return {
            ...debt,
            balance: newBalance,
            status: newStatus,
            remainingInstallments: newRemaining,
            installmentPlans: newInstallments,
            installmentPayments: [...newPayments, tempPayment],
            activePlan: newActivePlan
              ? {
                  ...newActivePlan,
                  nextInstallmentNumber:
                    (newActivePlan.nextInstallmentNumber ?? 1) + 1,
                }
              : newActivePlan,
          }
        }),
      })

      return { previousDashboard }
    },
    onError: (_error, _input, context) => {
      if (context?.previousDashboard) {
        syncCache(context.previousDashboard)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })
  const updateInstallmentAmountMutation = useMutation({
    mutationFn: async ({
      debtId,
      installmentAmount,
    }: UpdateInstallmentAmountInput) => {
      await apiClient.mutation(api.debts.updateInstallmentAmount, {
        debtId: debtId as Id<'debts'>,
        installmentAmount,
      })
      return null
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })

  const undoDebtPaymentMutation = useMutation({
    mutationFn: async ({ debtId, paymentId }: UndoDebtPaymentInput) => {
      await apiClient.mutation(api.debts.undoLastPayment, {
        debtId: debtId as Id<'debts'>,
        paymentId: paymentId as Id<'debtPayments'>,
      })
      return null
    },
    onMutate: async ({
      debtId,
      paymentId,
    }): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (!previousDashboard) {
        return {}
      }

      syncCache({
        ...previousDashboard,
        debts: previousDashboard.debts.map((debt) => {
          if (debt.id !== debtId) {
            return debt
          }
          const payment = debt.installmentPayments?.find(
            (p) => p.id === paymentId,
          )
          if (!payment) {
            return debt
          }
          const newBalance = debt.balance + payment.amountPaid
          const newRemaining = (debt.remainingInstallments ?? debt.payments) + 1
          return {
            ...debt,
            balance: newBalance,
            remainingInstallments: newRemaining,
            status: 'active' as DebtStatus,
            installmentPayments:
              debt.installmentPayments?.filter((p) => p.id !== paymentId) ?? [],
          }
        }),
      })

      return { previousDashboard }
    },
    onError: (_error, _input, context) => {
      if (context?.previousDashboard) {
        syncCache(context.previousDashboard)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })

  const createRecurringPaymentMutation = useMutation({
    mutationKey: RECURRING_MUTATION_KEY,
    scope: RECURRING_MUTATION_SCOPE,
    mutationFn: async (input: CreateRecurringPaymentInput) => {
      const localData = await readDashboardData()
      const user = await getOrCreateAppUser(
        apiClient,
        localData.settings.currency,
      )

      return apiClient.mutation<string>(api.recurringPayments.create, {
        userId: user._id,
        name: input.name,
        category: input.category,
        currency:
          getValidCurrencyCodeOrNull(input.currency) ??
          localData.settings.currency,
        amount: input.amount,
        dueDay: input.dueDay,
        startDate: input.startDate,
        ...(input.endDate ? { endDate: input.endDate } : {}),
        status: input.status,
      })
    },
    onMutate: async (
      input,
    ): Promise<FinanceDashboardMutationContext & { temporaryId?: string }> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (!previousDashboard) {
        return {}
      }

      const createdAt = new Date().toISOString()
      const temporaryId = createId('temp-recurring')

      syncCache(
        putRecurringPayment(previousDashboard, {
          ...input,
          id: temporaryId,
          currency:
            getValidCurrencyCodeOrNull(input.currency) ??
            previousDashboard.settings.currency,
          createdAt,
          updatedAt: createdAt,
        }),
      )

      return {
        temporaryId,
        rollback: (current) => removeRecurringPayment(current, temporaryId),
      }
    },
    onError: (_error, _input, context) => applyRollback(context),
    onSuccess: (id, _input, context) => {
      const current =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      // The row is usable right away, without waiting for the refetch.
      if (current && context.temporaryId) {
        syncCache(replaceRecurringPaymentId(current, context.temporaryId, id))
      }
    },
    onSettled: invalidateDashboardWhenIdle,
  })

  const updateRecurringPaymentMutation = useMutation({
    mutationKey: RECURRING_MUTATION_KEY,
    scope: RECURRING_MUTATION_SCOPE,
    mutationFn: async ({ id, value }: UpdateRecurringPaymentInput) => {
      const currencyCode = value.currency
        ? getValidCurrencyCodeOrNull(value.currency)
        : null

      await apiClient.mutation(api.recurringPayments.update, {
        id,
        ...(value.name !== undefined ? { name: value.name } : {}),
        ...(value.category !== undefined ? { category: value.category } : {}),
        ...(currencyCode ? { currency: currencyCode } : {}),
        ...(value.amount !== undefined ? { amount: value.amount } : {}),
        ...(value.dueDay !== undefined ? { dueDay: value.dueDay } : {}),
        ...(value.startDate !== undefined
          ? { startDate: value.startDate }
          : {}),
        ...(value.endDate !== undefined ? { endDate: value.endDate } : {}),
        ...(value.status !== undefined ? { status: value.status } : {}),
      })

      return null
    },
    onMutate: async ({
      id,
      value,
    }): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)
      const previousPayment = previousDashboard?.recurringPayments.find(
        (payment) => payment.id === id,
      )

      if (!previousDashboard || !previousPayment) {
        return {}
      }

      syncCache(
        patchRecurringPayment(previousDashboard, id, {
          ...value,
          currency: value.currency
            ? (getValidCurrencyCodeOrNull(value.currency) ?? undefined)
            : undefined,
          updatedAt: new Date().toISOString(),
        }),
      )

      return {
        rollback: (current) => putRecurringPayment(current, previousPayment),
      }
    },
    onError: (_error, { id }, context) => rollbackRecurringPayment(id, context),
    onSettled: invalidateDashboardWhenIdle,
  })

  const removeRecurringPaymentMutation = useMutation({
    mutationKey: RECURRING_MUTATION_KEY,
    scope: RECURRING_MUTATION_SCOPE,
    mutationFn: async (id: string) => {
      await apiClient.mutation(api.recurringPayments.remove, { id })
      return null
    },
    onMutate: async (id): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)
      const previousPayment = previousDashboard?.recurringPayments.find(
        (payment) => payment.id === id,
      )

      if (!previousDashboard || !previousPayment) {
        return {}
      }

      syncCache(removeRecurringPayment(previousDashboard, id))

      return {
        rollback: (current) => putRecurringPayment(current, previousPayment),
      }
    },
    onError: (_error, id, context) => rollbackRecurringPayment(id, context),
    onSettled: invalidateDashboardWhenIdle,
  })

  const setRecurringPaymentCheckMutation = useMutation({
    mutationKey: RECURRING_MUTATION_KEY,
    scope: RECURRING_MUTATION_SCOPE,
    mutationFn: async ({
      id,
      month,
      paid,
    }: {
      id: string
      month: string
      paid: boolean
    }) => {
      await apiClient.mutation(api.recurringPayments.setCheck, {
        id,
        month,
        paid,
      })
      return null
    },
    onMutate: async (input): Promise<FinanceDashboardMutationContext> => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY })
      const previousDashboard =
        queryClient.getQueryData<DashboardData>(DASHBOARD_QUERY_KEY)

      if (!previousDashboard) {
        return {}
      }

      const { id, month } = input
      const previousCheck = findRecurringPaymentCheck(
        previousDashboard,
        id,
        month,
      )

      syncCache(
        toggleRecurringPaymentCheck(previousDashboard, input, {
          checkId: createId('temp-check'),
          now: new Date(),
        }),
      )

      return {
        rollback: (current) =>
          putRecurringPaymentCheck(current, id, month, previousCheck),
      }
    },
    onError: (_error, { id }, context) => rollbackRecurringPayment(id, context),
    onSettled: invalidateDashboardWhenIdle,
  })

  const updateSettingsMutation = useMutation({
    mutationFn: async (settings: Partial<DashboardSettings>) => {
      return updateDashboardData((current) => ({
        ...current,
        settings: (() => {
          const requestedCurrency =
            typeof settings.currency === 'string'
              ? normalizeCurrencyCode(settings.currency)
              : current.settings.currency
          const enabledCurrencies = sanitizeEnabledCurrencies(
            settings.enabledCurrencies ?? current.settings.enabledCurrencies,
            requestedCurrency,
          )
          const currency = enabledCurrencies.includes(requestedCurrency)
            ? requestedCurrency
            : enabledCurrencies[0]!

          return {
            ...current.settings,
            ...settings,
            currency,
            enabledCurrencies,
          }
        })(),
      }))
    },
    onSuccess: syncLocalCollections,
  })

  const resetDemoDataMutation = useMutation({
    mutationFn: async () => {
      const next = cloneDashboardData(seedData)
      const user = await getOrCreateAppUser(apiClient, next.settings.currency)
      await replaceDebtRows(apiClient, user._id, next.debts)
      return writeDashboardData(next)
    },
    onSuccess: (next) => {
      syncCache(next)
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })

  const clearDashboardMutation = useMutation({
    mutationFn: async (currency: string) => {
      const next = emptyDashboardData(currency)
      const user = await getOrCreateAppUser(apiClient, currency)
      await replaceDebtRows(apiClient, user._id, [])
      return writeDashboardData(next)
    },
    onSuccess: (next) => {
      syncCache(next)
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })
    },
  })

  return useMemo(
    () => ({
      createItem: createItemMutation.mutateAsync,
      removeItem: removeItemMutation.mutateAsync,
      confirmEmailExpenseImport: confirmEmailExpenseImportMutation.mutateAsync,
      dismissEmailExpenseImport: dismissEmailExpenseImportMutation.mutateAsync,
      updateExpenseCategory: updateExpenseCategoryMutation.mutateAsync,
      updateEmailExpenseImportCategory:
        updateEmailExpenseImportCategoryMutation.mutateAsync,
      updateDebt: updateDebtMutation.mutateAsync,
      payDebtInstallment: payDebtInstallmentMutation.mutateAsync,
      payCustomAmount: payCustomAmountMutation.mutateAsync,
      restructureDebtInstallments:
        restructureDebtInstallmentsMutation.mutateAsync,
      updateInstallmentAmount: updateInstallmentAmountMutation.mutateAsync,
      undoDebtPayment: undoDebtPaymentMutation.mutateAsync,
      createRecurringPayment: createRecurringPaymentMutation.mutateAsync,
      setRecurringPaymentCheck: setRecurringPaymentCheckMutation.mutateAsync,
      updateRecurringPayment: updateRecurringPaymentMutation.mutateAsync,
      removeRecurringPayment: removeRecurringPaymentMutation.mutateAsync,
      updateSettings: updateSettingsMutation.mutateAsync,
      resetDemoData: resetDemoDataMutation.mutateAsync,
      clearDashboard: clearDashboardMutation.mutateAsync,
      // Paid toggles are left out: they are instant and must not disable the UI.
      isWorking:
        createItemMutation.isPending ||
        removeItemMutation.isPending ||
        confirmEmailExpenseImportMutation.isPending ||
        dismissEmailExpenseImportMutation.isPending ||
        updateEmailExpenseImportCategoryMutation.isPending ||
        updateDebtMutation.isPending ||
        payDebtInstallmentMutation.isPending ||
        payCustomAmountMutation.isPending ||
        restructureDebtInstallmentsMutation.isPending ||
        updateInstallmentAmountMutation.isPending ||
        undoDebtPaymentMutation.isPending ||
        createRecurringPaymentMutation.isPending ||
        updateRecurringPaymentMutation.isPending ||
        removeRecurringPaymentMutation.isPending ||
        updateSettingsMutation.isPending ||
        resetDemoDataMutation.isPending ||
        clearDashboardMutation.isPending,
    }),
    [
      clearDashboardMutation.isPending,
      clearDashboardMutation.mutateAsync,
      confirmEmailExpenseImportMutation.isPending,
      confirmEmailExpenseImportMutation.mutateAsync,
      createItemMutation.isPending,
      createItemMutation.mutateAsync,
      createRecurringPaymentMutation.isPending,
      createRecurringPaymentMutation.mutateAsync,
      dismissEmailExpenseImportMutation.isPending,
      dismissEmailExpenseImportMutation.mutateAsync,
      updateExpenseCategoryMutation.mutateAsync,
      updateEmailExpenseImportCategoryMutation.isPending,
      updateEmailExpenseImportCategoryMutation.mutateAsync,
      payCustomAmountMutation.isPending,
      payCustomAmountMutation.mutateAsync,
      payDebtInstallmentMutation.isPending,
      payDebtInstallmentMutation.mutateAsync,
      removeItemMutation.isPending,
      removeItemMutation.mutateAsync,
      removeRecurringPaymentMutation.isPending,
      removeRecurringPaymentMutation.mutateAsync,
      restructureDebtInstallmentsMutation.isPending,
      restructureDebtInstallmentsMutation.mutateAsync,
      undoDebtPaymentMutation.isPending,
      undoDebtPaymentMutation.mutateAsync,
      updateInstallmentAmountMutation.isPending,
      updateInstallmentAmountMutation.mutateAsync,
      resetDemoDataMutation.isPending,
      resetDemoDataMutation.mutateAsync,
      setRecurringPaymentCheckMutation.mutateAsync,
      updateDebtMutation.isPending,
      updateDebtMutation.mutateAsync,
      updateRecurringPaymentMutation.isPending,
      updateRecurringPaymentMutation.mutateAsync,
      updateSettingsMutation.isPending,
      updateSettingsMutation.mutateAsync,
    ],
  )
}

export function formatCurrency(value: number, currency = 'USD') {
  const normalizedCurrency = normalizeCurrencyCode(currency)

  if (normalizedCurrency === 'PEN') {
    const absoluteValue = Math.abs(value)
    const sign = value < 0 ? '-' : ''
    const formattedValue = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(absoluteValue)

    return `${sign}S/${formattedValue}`
  }

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: normalizedCurrency || 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  }
}

export function formatCompactCurrency(value: number, currency = 'USD') {
  const normalizedCurrency = normalizeCurrencyCode(currency)

  if (normalizedCurrency === 'PEN') {
    const absoluteValue = Math.abs(value)
    const sign = value < 0 ? '-' : ''
    const formattedValue = new Intl.NumberFormat('en-US', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(absoluteValue)

    return `${sign}S/${formattedValue}`
  }

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: normalizedCurrency || 'USD',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value)
  } catch {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value)
  }
}

export function formatPercent(value: number) {
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(value))
}

export function getMonthlyIncomeAmount(income: Income) {
  switch (income.frequency) {
    case 'Weekly':
      return (income.amount * 52) / 12
    case 'Biweekly':
      return (income.amount * 26) / 12
    case 'Monthly':
      return income.amount
    case 'Quarterly':
      return income.amount / 3
    case 'Yearly':
      return income.amount / 12
    case 'One-time':
      return income.amount
  }
}

export function getDebtMonthlyPayment(balance: number, payments: number) {
  return balance / Math.max(1, payments)
}

export function getDebtPlannedPayment(
  debt: Pick<
    Debt,
    | 'balance'
    | 'payments'
    | 'remainingInstallments'
    | 'minimumPayment'
    | 'targetPayment'
    | 'status'
  >,
) {
  if (debt.status === 'closed') {
    return 0
  }

  if (typeof debt.targetPayment === 'number' && debt.targetPayment > 0) {
    return debt.targetPayment
  }

  if (typeof debt.minimumPayment === 'number' && debt.minimumPayment > 0) {
    return debt.minimumPayment
  }

  return getDebtMonthlyPayment(
    debt.balance,
    debt.remainingInstallments ?? debt.payments,
  )
}

function getMonthRange(month: string) {
  const [yearText, monthText] = month.split('-')
  const year = Number(yearText)
  const monthIndex = Number(monthText)

  if (!Number.isInteger(year) || !Number.isInteger(monthIndex)) {
    throw new Error('month must use YYYY-MM format')
  }

  const startDate = `${yearText}-${monthText}-01`
  const endDate = new Date(Date.UTC(year, monthIndex, 0))
    .toISOString()
    .slice(0, 10)

  return { startDate, endDate }
}

function isRecurringActiveInMonth(
  payment: Pick<RecurringPayment, 'startDate'> & { endDate?: string },
  startDate: string,
  endDate: string,
) {
  return (
    payment.startDate <= endDate &&
    (!payment.endDate || payment.endDate >= startDate)
  )
}

export function getMonthlySpendSummary(
  data: DashboardData,
  month: string,
  currency?: string,
): MonthlySpendSummary {
  const { startDate, endDate } = getMonthRange(month)
  const debtItems = data.debts.filter(
    (debt) =>
      debt.status !== 'closed' && (!currency || debt.currency === currency),
  )
  const recurringItems = data.recurringPayments.filter(
    (payment) =>
      payment.status === 'active' &&
      (!currency || payment.currency === currency) &&
      isRecurringActiveInMonth(payment, startDate, endDate),
  )
  const expenseItems = data.expenses.filter(
    (expense) =>
      expense.spentAt >= startDate &&
      expense.spentAt <= endDate &&
      (!currency || expense.currency === currency),
  )

  const plannedDebtPayments = debtItems.reduce(
    (sum, debt) => sum + getDebtPlannedPayment(debt),
    0,
  )
  const plannedRecurringPayments = recurringItems.reduce(
    (sum, payment) => sum + payment.amount,
    0,
  )
  const actualExpenses = expenseItems.reduce(
    (sum, expense) => sum + expense.amount,
    0,
  )

  const byCurrency = new Map<string, MonthlySpendCurrencySummary>()

  for (const debt of debtItems) {
    const current = byCurrency.get(debt.currency) ?? {
      currency: debt.currency,
      plannedDebtPayments: 0,
      plannedRecurringPayments: 0,
      actualExpenses: 0,
      totalMonthlySpend: 0,
    }
    current.plannedDebtPayments += getDebtPlannedPayment(debt)
    current.totalMonthlySpend += getDebtPlannedPayment(debt)
    byCurrency.set(debt.currency, current)
  }

  for (const payment of recurringItems) {
    const current = byCurrency.get(payment.currency) ?? {
      currency: payment.currency,
      plannedDebtPayments: 0,
      plannedRecurringPayments: 0,
      actualExpenses: 0,
      totalMonthlySpend: 0,
    }
    current.plannedRecurringPayments += payment.amount
    current.totalMonthlySpend += payment.amount
    byCurrency.set(payment.currency, current)
  }

  for (const expense of expenseItems) {
    const current = byCurrency.get(expense.currency) ?? {
      currency: expense.currency,
      plannedDebtPayments: 0,
      plannedRecurringPayments: 0,
      actualExpenses: 0,
      totalMonthlySpend: 0,
    }
    current.actualExpenses += expense.amount
    current.totalMonthlySpend += expense.amount
    byCurrency.set(expense.currency, current)
  }

  return {
    month,
    plannedDebtPayments,
    plannedRecurringPayments,
    actualExpenses,
    totalMonthlySpend:
      plannedDebtPayments + plannedRecurringPayments + actualExpenses,
    byCurrency: [...byCurrency.values()].sort((left, right) =>
      left.currency.localeCompare(right.currency),
    ),
    upcomingDebts: debtItems
      .filter((debt) => debt.dueDate >= startDate && debt.dueDate <= endDate)
      .sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
    upcomingRecurringPayments: recurringItems
      .slice()
      .sort((left, right) => left.dueDay - right.dueDay),
  }
}

export function getDashboardSummary(data: DashboardData) {
  const totalDebt = data.debts.reduce((sum, debt) => sum + debt.balance, 0)
  const monthlyIncome = data.incomes.reduce(
    (sum, income) => sum + getMonthlyIncomeAmount(income),
    0,
  )
  const totalInvestments = data.investments.reduce(
    (sum, investment) => sum + investment.currentValue,
    0,
  )
  const totalGoalCurrent = data.goals.reduce(
    (sum, goal) => sum + goal.current,
    0,
  )
  const totalGoalTarget = data.goals.reduce((sum, goal) => sum + goal.target, 0)
  const totalMinimums = data.debts.reduce(
    (sum, debt) => sum + getDebtPlannedPayment(debt),
    0,
  )
  const monthlyInvesting = data.investments.reduce(
    (sum, investment) => sum + investment.monthlyContribution,
    0,
  )

  return {
    totalDebt,
    monthlyIncome,
    totalInvestments,
    totalGoalCurrent,
    totalGoalTarget,
    totalMinimums,
    monthlyInvesting,
    netPosition: totalInvestments - totalDebt,
    goalProgress:
      totalGoalTarget > 0 ? (totalGoalCurrent / totalGoalTarget) * 100 : 0,
    freeCash: monthlyIncome - totalMinimums - monthlyInvesting,
  }
}

export function getDebtMonthlyTotalsByCurrency(debts: Debt[]) {
  const totals = new Map<string, number>()

  debts.forEach((debt) => {
    const current = totals.get(debt.currency) ?? 0
    totals.set(debt.currency, current + getDebtPlannedPayment(debt))
  })

  return [...totals.entries()]
    .map(([currency, total]) => ({ currency, total }))
    .sort((left, right) => left.currency.localeCompare(right.currency))
}

export function getRecentEntries(data: DashboardData): RecentEntry[] {
  return [
    ...data.debts.map((item) => ({
      id: item.id,
      label: item.name,
      kind: 'Debt' as const,
      meta: item.lender,
      amount: item.balance,
      createdAt: item.createdAt,
    })),
    ...data.incomes.map((item) => ({
      id: item.id,
      label: item.name,
      kind: 'Income' as const,
      meta: item.source,
      amount: item.amount,
      createdAt: item.createdAt,
    })),
    ...data.investments.map((item) => ({
      id: item.id,
      label: item.name,
      kind: 'Investment' as const,
      meta: item.account,
      amount: item.currentValue,
      createdAt: item.createdAt,
    })),
    ...data.goals.map((item) => ({
      id: item.id,
      label: item.name,
      kind: 'Goal' as const,
      meta: item.type,
      amount: item.target,
      createdAt: item.createdAt,
    })),
  ]
    .sort(
      (left, right) => +new Date(right.createdAt) - +new Date(left.createdAt),
    )
    .slice(0, 6)
}

export function getSoonestDate(values: string[]) {
  if (!values.length) {
    return null
  }

  return [...values].sort(
    (left, right) => +new Date(left) - +new Date(right),
  )[0]
}

export function getAverageRate(debts: Debt[]) {
  if (!debts.length) {
    return 0
  }

  return debts.reduce((sum, debt) => sum + debt.rate, 0) / debts.length
}

export function getAverageInvestmentChange(investments: Investment[]) {
  if (!investments.length) {
    return 0
  }

  return (
    investments.reduce((sum, investment) => sum + investment.changePct, 0) /
    investments.length
  )
}

export function isSeedDataActive(data: DashboardData) {
  return (
    data.debts.length === seedData.debts.length &&
    data.expenses.length === seedData.expenses.length &&
    data.incomes.length === seedData.incomes.length &&
    data.investments.length === seedData.investments.length &&
    data.goals.length === seedData.goals.length &&
    data.debts.every((item) => seedDebtIds.has(item.id)) &&
    data.expenses.every((item) => seedExpenseIds.has(item.id)) &&
    data.incomes.every((item) => seedIncomeIds.has(item.id)) &&
    data.investments.every((item) => seedInvestmentIds.has(item.id)) &&
    data.goals.every((item) => seedGoalIds.has(item.id))
  )
}

export function getDebtProjection(
  debts: Debt[],
  startDate = new Date(),
  maxMonths = 72,
): DebtProjectionPoint[] {
  const activeDebts = debts
    .filter((debt) => debt.balance > 0 && debt.status !== 'closed')
    .map((debt) => ({
      balance: debt.balance,
      rate: debt.rate / 100 / 12,
      payments: debt.payments,
      monthlyPrincipal: getDebtPlannedPayment(debt),
    }))

  if (!activeDebts.length) {
    return []
  }

  const totalBalance = () =>
    activeDebts.reduce((sum, debt) => sum + Math.max(debt.balance, 0), 0)

  const points: DebtProjectionPoint[] = [
    {
      monthIndex: 0,
      label: 'Now',
      balance: totalBalance(),
    },
  ]

  for (let monthIndex = 1; monthIndex <= maxMonths; monthIndex++) {
    activeDebts.forEach((debt) => {
      if (debt.balance <= 0) {
        return
      }

      const interest = debt.balance * debt.rate
      const expectedPayment = debt.monthlyPrincipal + interest
      const payment = Math.min(debt.balance + interest, expectedPayment)

      debt.balance = Math.max(debt.balance + interest - payment, 0)
    })

    const pointDate = new Date(startDate)
    pointDate.setMonth(pointDate.getMonth() + monthIndex)

    points.push({
      monthIndex,
      // "Sep '28", not "Sep 28": the bare two-digit year reads like a day.
      label: `${pointDate.toLocaleDateString('en-US', { month: 'short' })} '${String(pointDate.getFullYear()).slice(-2)}`,
      balance: totalBalance(),
    })

    if (points.at(-1)?.balance === 0) {
      break
    }
  }

  return points
}

export function getDebtMonthlyPlan(
  debts: Debt[],
  monthlyBudget: number,
  startDate = new Date(),
  maxMonths = 72,
): DebtMonthPlanRow[] {
  const activeDebts = debts
    .filter((debt) => debt.balance > 0 && debt.status !== 'closed')
    .map((debt) => ({
      id: debt.id,
      name: debt.name,
      balance: debt.balance,
      rate: debt.rate / 100 / 12,
      payments: debt.payments,
      monthlyPrincipal: getDebtPlannedPayment(debt),
    }))

  if (!activeDebts.length) {
    return []
  }

  const rows: DebtMonthPlanRow[] = []

  for (let monthIndex = 0; monthIndex < maxMonths; monthIndex++) {
    const pointDate = new Date(startDate)
    pointDate.setMonth(pointDate.getMonth() + monthIndex)

    const monthState = activeDebts
      .filter((debt) => debt.balance > 0)
      .map((debt) => {
        const interest = debt.balance * debt.rate
        const balanceWithInterest = debt.balance + interest
        const expectedPayment = debt.monthlyPrincipal + interest
        const minDue = Math.min(expectedPayment, balanceWithInterest)

        return {
          ...debt,
          interest,
          balanceWithInterest,
          minDue,
          payment: 0,
        }
      })

    if (!monthState.length) {
      break
    }

    const totalMinDue = monthState.reduce((sum, debt) => sum + debt.minDue, 0)
    let paymentPool = Math.max(monthlyBudget, totalMinDue)

    monthState.forEach((debt) => {
      const payment = Math.min(paymentPool, debt.minDue)
      debt.payment += payment
      debt.balanceWithInterest -= payment
      paymentPool -= payment
    })

    while (paymentPool > 0) {
      const target = monthState
        .filter((debt) => debt.balanceWithInterest > 0)
        .sort(
          (left, right) =>
            right.rate - left.rate || left.id.localeCompare(right.id),
        )
        .at(0)

      if (!target) {
        break
      }

      const extra = Math.min(paymentPool, target.balanceWithInterest)
      target.payment += extra
      target.balanceWithInterest -= extra
      paymentPool -= extra
    }

    monthState.forEach((state) => {
      const debt = activeDebts.find((item) => item.id === state.id)

      if (debt) {
        debt.balance = Math.max(state.balanceWithInterest, 0)
      }
    })

    const totalPayment = monthState.reduce((sum, debt) => sum + debt.payment, 0)
    const interest = monthState.reduce((sum, debt) => sum + debt.interest, 0)
    const endingBalance = activeDebts.reduce(
      (sum, debt) => sum + Math.max(debt.balance, 0),
      0,
    )

    const items = monthState.map((state) => {
      const debt = activeDebts.find((d) => d.id === state.id)
      return {
        id: state.id,
        name: state.name || state.id,
        payment: state.payment,
        interest: state.interest,
        principal: Math.max(state.payment - state.interest, 0),
        endingBalance: debt?.balance || 0,
      }
    })

    rows.push({
      monthIndex,
      label:
        monthIndex === 0
          ? 'This month'
          : pointDate.toLocaleDateString('en-US', {
              month: 'short',
              year: '2-digit',
            }),
      totalPayment,
      interest,
      principal: Math.max(totalPayment - interest, 0),
      endingBalance,
      debts: items,
    })

    if (endingBalance <= 0) {
      break
    }
  }

  return rows
}
