import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Field, parseMoney } from '@/features/finance/shared'
import type { FinanceActions } from '@/features/finance/shared'
import { formatCurrency } from '@/lib/finance'
import type { Income, IncomeFrequency } from '@/lib/finance'
import { dateKey } from '@/lib/month-forecast'

const FREQUENCIES: Array<{ value: IncomeFrequency; label: string }> = [
  { value: 'Monthly', label: 'Every month' },
  { value: 'Biweekly', label: 'Every two weeks' },
  { value: 'Weekly', label: 'Every week' },
  { value: 'Quarterly', label: 'Every three months' },
  { value: 'Yearly', label: 'Every year' },
  { value: 'One-time', label: 'Only once' },
]

export function IncomeDialog({
  open,
  onOpenChange,
  incomes,
  currency,
  settingsCurrency,
  enabledCurrencies,
  actions,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  incomes: Income[]
  /** Preselected for a new income. */
  currency: string
  /** What incomes saved without a currency are in. */
  settingsCurrency: string
  enabledCurrencies: string[]
  actions: FinanceActions
}) {
  const empty = {
    name: '',
    amount: '',
    currency,
    frequency: 'Monthly' as IncomeFrequency,
    date: dateKey(new Date()),
  }
  const [form, setForm] = useState(empty)
  const [error, setError] = useState<string | null>(null)
  const currencies = [...new Set([currency, ...enabledCurrencies])]

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = parseMoney(form.amount)
    if (amount <= 0) {
      setError('Enter an amount greater than 0.')
      return
    }
    if (!form.date) {
      setError('Choose a payday.')
      return
    }
    setError(null)
    try {
      await actions.createItem({
        kind: 'incomes',
        value: {
          name: form.name.trim() || 'Salary',
          source: '',
          amount,
          currency: form.currency,
          frequency: form.frequency,
          nextDate: form.date,
        },
      })
      setForm(empty)
    } catch {
      setError('Your income was not saved. Try again.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Income</DialogTitle>
          <DialogDescription>
            Used to estimate your month. Saved only in this browser.
          </DialogDescription>
        </DialogHeader>

        {incomes.length ? (
          <ul className="mt-4">
            {incomes.map((income) => (
              <li
                key={income.id}
                className="border-border flex items-center justify-between gap-3 border-t py-2.5 text-sm"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {income.name}
                  </span>
                  <span className="text-muted-foreground">
                    {
                      FREQUENCIES.find(
                        (item) => item.value === income.frequency,
                      )?.label
                    }
                    , payday {income.nextDate}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <span className="font-mono">
                    {formatCurrency(
                      income.amount,
                      income.currency ?? settingsCurrency,
                    )}
                  </span>
                  <Button
                    aria-label={`Delete ${income.name}`}
                    className="tap-target"
                    disabled={actions.isWorking}
                    size="icon-xs"
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      void actions.removeItem({
                        kind: 'incomes',
                        id: income.id,
                      })
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        <form className="mt-4 space-y-4" noValidate onSubmit={submit}>
          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <Field htmlFor="income-amount" label="Amount">
              <Input
                id="income-amount"
                inputMode="decimal"
                placeholder="0.00"
                value={form.amount}
                onChange={(event) =>
                  setForm({ ...form, amount: event.target.value })
                }
              />
            </Field>
            <Field htmlFor="income-currency" label="Currency">
              <Select
                id="income-currency"
                value={form.currency}
                onChange={(event) =>
                  setForm({ ...form, currency: event.target.value })
                }
              >
                {currencies.map((code) => (
                  <option key={code}>{code}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field htmlFor="income-date" label="A payday">
              <Input
                id="income-date"
                type="date"
                value={form.date}
                onChange={(event) =>
                  setForm({ ...form, date: event.target.value })
                }
              />
            </Field>
            <Field htmlFor="income-frequency" label="Repeats">
              <Select
                id="income-frequency"
                value={form.frequency}
                onChange={(event) =>
                  setForm({
                    ...form,
                    frequency: event.target.value as IncomeFrequency,
                  })
                }
              >
                {FREQUENCIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field htmlFor="income-name" label="Name (optional)">
            <Input
              id="income-name"
              placeholder="Salary"
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
            />
          </Field>
          <p className="text-muted-foreground text-sm">
            Paid on the 15th and the 30th? Add each one as its own monthly
            income.
          </p>
          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}
          <Button className="w-full" disabled={actions.isWorking} type="submit">
            Add income
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
