import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { BrandLogo } from '@/components/brand-logo'
import { KindFilterBar, MonthGrid, StatusMark } from '@/components/month-grid'
import type { KindFilter } from '@/components/month-grid'
import { Button } from '@/components/ui/button'
import type { CalendarEntry, OutflowKind } from '@/lib/month-calendar'

const APP_NAME = 'Trytracker'
const APP_URL = 'https://trytrack.yefri.workers.dev'
const TITLE = `${APP_NAME} · Mira tu mes completo antes de pagarlo`
const DESCRIPTION =
  'Cuotas, pagos fijos y gastos del día en un solo calendario. Conecta Gmail si quieres y los avisos de Yape, BCP y BBVA quedan listos para confirmar.'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: DESCRIPTION },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:type', content: 'website' },
      { property: 'og:locale', content: 'es_PE' },
      { property: 'og:url', content: APP_URL },
      { property: 'og:image', content: `${APP_URL}/credit-cards.png` },
    ],
  }),
  component: LandingPage,
})

const EXAMPLE_TODAY = 21
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const
const FILTER_LABELS: Record<KindFilter, string> = {
  all: 'Todo',
  debt: 'Cuotas',
  fixed: 'Fijos',
  expense: 'Gastos',
}

/** A made-up month. The page labels it as an example. */
const EXAMPLE_ENTRIES: CalendarEntry[] = (
  [
    [1, 'Alquiler', 1400, 'fixed'],
    [5, 'Internet', 99, 'fixed'],
    [8, 'Netflix', 44.9, 'fixed'],
    [10, 'Tarjeta 3/6', 380, 'debt'],
    [12, 'Mercado', 126.5, 'expense'],
    [15, 'Laptop 7/12', 245, 'debt'],
    [18, 'Taxi', 18, 'expense'],
    [19, 'Cena', 86, 'expense'],
    [20, 'Farmacia', 42.3, 'expense'],
    [22, 'Luz', 112, 'fixed'],
    [28, 'Préstamo 4/24', 310, 'debt'],
    [30, 'Gimnasio', 120, 'fixed'],
  ] satisfies Array<[number, string, number, OutflowKind]>
).map(([day, label, amount, kind]) => ({
  id: `example-${day}`,
  kind,
  label,
  amount,
  currency: 'PEN',
  day,
  status: day <= EXAMPLE_TODAY ? 'out' : 'due',
  overdue: false,
}))

function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col" lang="es">
      <header className="page-wrap flex items-center justify-between px-4 py-5">
        <BrandLogo />
        <Link
          className="touch-tall inline-flex items-center no-underline"
          search={{ redirect: '/debts' }}
          to="/login"
        >
          Entrar
        </Link>
      </header>
      <main className="flex-1">
        <Hero />
        <Kinds />
        <Gmail />
      </main>
      <SiteFooter />
    </div>
  )
}

function Hero() {
  return (
    <section className="page-wrap px-4 pt-8 sm:pt-14">
      <div className="grid items-end gap-x-12 gap-y-7 pb-9 md:grid-cols-[1.5fr_1fr]">
        <h1 className="text-[clamp(2.4rem,6vw,4.25rem)] leading-[1.03] font-medium tracking-[-0.035em] text-balance">
          Mira tu mes completo antes de pagarlo.
        </h1>
        <div>
          <p className="text-muted-foreground leading-relaxed">
            Cuotas, pagos fijos y gastos del día en un solo calendario. Sabes
            cuánto ya salió y cuánto falta.
          </p>
          <Button asChild className="mt-5 h-11 px-5 text-base" size="lg">
            <Link search={{ redirect: '/debts', mode: 'signUp' }} to="/login">
              Crear cuenta gratis
            </Link>
          </Button>
        </div>
      </div>
      <ExampleMonth />
    </section>
  )
}

function ExampleMonth() {
  const [filter, setFilter] = useState<KindFilter>('all')
  const total = (status: CalendarEntry['status']) => {
    const sum = EXAMPLE_ENTRIES.filter(
      (entry) =>
        entry.status === status && (filter === 'all' || entry.kind === filter),
    ).reduce((amount, entry) => amount + entry.amount, 0)
    return `S/ ${sum.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-4">
        <dl aria-live="polite" className="flex gap-8">
          {(
            [
              ['out', 'Ya salió'],
              ['due', 'Falta por salir'],
            ] as const
          ).map(([status, label]) => (
            <div key={status}>
              <dt className="text-muted-foreground flex items-center gap-2 text-sm">
                <StatusMark status={status} />
                {label}
              </dt>
              <dd className="mt-0.5 font-mono text-lg font-medium tracking-tight sm:text-2xl">
                {total(status)}
              </dd>
            </div>
          ))}
        </dl>
        <KindFilterBar
          groupLabel="Mostrar"
          labels={FILTER_LABELS}
          value={filter}
          onChange={setFilter}
        />
      </div>
      <MonthGrid
        daysInMonth={31}
        entries={EXAMPLE_ENTRIES}
        filter={filter}
        leadingBlanks={1}
        primaryCurrency="PEN"
        today={EXAMPLE_TODAY}
        todayLabel="hoy"
        weekdays={WEEKDAYS}
      />
      <p className="text-muted-foreground mt-3 text-sm">
        Un mes de ejemplo, visto el día 21. Montos en soles.
      </p>
    </div>
  )
}

function Kinds() {
  const items = [
    {
      title: 'Cuotas',
      color: 'text-kind-debt',
      body: 'Saldo, cuota que sigue y fecha de vencimiento. Si pagas otro monto, el plan se ajusta.',
    },
    {
      title: 'Pagos fijos',
      color: 'text-kind-fixed',
      body: 'Alquiler, internet y suscripciones aparecen desde el primer día del mes.',
    },
    {
      title: 'Gastos',
      color: 'text-kind-expense',
      body: 'Anótalos a mano o deja que lleguen desde los avisos de tu banco.',
    },
  ]

  return (
    <section className="page-wrap px-4 py-16 sm:py-24">
      <h2 className="text-3xl leading-tight font-medium tracking-tight text-balance sm:text-4xl">
        Tres tipos de plata que sale, una sola cuenta
      </h2>
      <div className="mt-8 grid gap-8 md:grid-cols-3">
        {items.map((item) => (
          <div key={item.title}>
            <h3 className={`font-semibold ${item.color}`}>{item.title}</h3>
            <p className="text-muted-foreground mt-1.5 leading-relaxed">
              {item.body}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}

function Gmail() {
  return (
    <section className="bg-card">
      <div className="page-wrap grid gap-x-12 gap-y-6 px-4 py-16 sm:py-24 md:grid-cols-2">
        <h2 className="text-3xl leading-tight font-medium tracking-tight text-balance sm:text-4xl">
          Si conectas Gmail, casi no tienes que anotar
        </h2>
        <div className="text-muted-foreground space-y-3 leading-relaxed">
          <p>
            Trytracker lee los avisos de Yape, BCP y BBVA y los deja pendientes.
            Cuentan en tu mes cuando tú los confirmas.
          </p>
          <p>
            El acceso es de solo lectura y lo quitas cuando quieras. Nunca
            pedimos la clave de tu banco.
          </p>
        </div>
      </div>
    </section>
  )
}

function SiteFooter() {
  return (
    <footer className="page-wrap flex flex-wrap items-center justify-between gap-4 px-4 py-7 text-sm">
      <BrandLogo />
      <nav aria-label="Legal" className="flex gap-5">
        <Link className="touch-tall inline-flex items-center" to="/privacy">
          Privacidad
        </Link>
        <Link className="touch-tall inline-flex items-center" to="/terms">
          Términos
        </Link>
      </nav>
    </footer>
  )
}
