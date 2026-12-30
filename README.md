# Trytracker

Personal finance tracker for debts, recurring payments and email-imported
expenses. Runs entirely on Cloudflare Workers with a D1 (SQLite) database.

- **App**: TanStack Start + Router + Query (React 19), Tailwind + shadcn
- **Database**: Cloudflare D1 via Drizzle ORM
- **Auth**: Better Auth (email + password), D1-backed
- **Hosting**: Cloudflare Workers (`trytrack`), Nitro `cloudflare_module` preset

See [docs/architecture.md](docs/architecture.md) for how the pieces fit together.

## API de gastos para bots

Para consultar o conciliar gastos confirmados, usa **GET /api/v1/expenses**.
Configura `EXPENSES_API_KEY` en el gestor de secretos del bot y `ACCOUNT_EMAIL`
con el correo de la cuenta. Usa la misma clave que para POST y DELETE. Envía
la clave únicamente en el encabezado de autorización y evita registrarla en logs.

### Consultar gastos de diciembre

```bash
curl --fail-with-body -sS -G 'https://trytrack.yefri.workers.dev/api/v1/expenses' \
  -H "Authorization: Bearer $EXPENSES_API_KEY" \
  --data-urlencode "email=$ACCOUNT_EMAIL" \
  --data-urlencode 'month=2026-12' \
  --data-urlencode 'category=Other (provisional)'
```

| Parámetro    | Cómo usarlo                                                             |
| ------------ | ----------------------------------------------------------------------- |
| `email`      | Obligatorio. Sin otros filtros devuelve todo el historial de la cuenta. |
| `month`      | Mes en formato `YYYY-MM`. No se combina con `from` ni `to`.             |
| `from`, `to` | Fechas inclusivas en formato `YYYY-MM-DD`. Puedes enviar una o ambas.   |
| `category`   | Coincidencia exacta. Conserva espacios, mayúsculas y paréntesis.        |
| `currency`   | Código de tres letras, por ejemplo `PEN` o `USD`.                       |

Los filtros se aplican juntos. Para revisar todas las variantes de `Other`,
omite `category` y agrupa los resultados por su valor exacto. `Other`,
`Other (provisional)` y `Other provisional` son categorías distintas.

### Interpretar la respuesta

Ejemplo ficticio de una respuesta HTTP 200 en JSON.

```json
{
  "ok": true,
  "count": 1,
  "totals": { "PEN": 42.5 },
  "expenses": [
    {
      "id": "example-id",
      "spentAt": "2026-12-10",
      "amount": 42.5,
      "currency": "PEN",
      "category": "Other (provisional)",
      "merchant": null,
      "description": "Regalo"
    }
  ]
}
```

- Lee `expenses` del más reciente al más antiguo. Usa `id` para identificar cada
  registro. Busca el comercio en `merchant` y `description`, ya que `merchant` puede ser nulo.
- Usa `count` para verificar la cantidad de registros y `totals` para conciliar
  por moneda. La API no convierte divisas. Si se solicita un total en soles,
  indica el tipo de cambio utilizado y redondea el resultado a dos decimales.
- Si `count` es cero, la respuesta contiene `expenses: []` y `totals: {}`.
  Los correos pendientes y los pagos registrados solo como recurrentes quedan fuera.
- Si recibes HTML o un error HTTP, informa que falló la consulta. No lo interpretes
  como saldo cero ni crees gastos para compensar. Revisa la ruta si recibes HTML,
  la clave si recibes 401, la cuenta si recibes 404 y `fields` si recibes 422.
  Un 503 indica que falta configurar la clave en el Worker.

Para otras operaciones, consulta [crear y eliminar gastos](docs/api-expenses.md),
[pagos recurrentes](docs/api-recurring-payments.md) y [deudas](docs/api-debts.md).

## Getting started

```bash
vp install
cp .env.example .env.local   # set BETTER_AUTH_SECRET and SITE_URL
vp run db:migrate:local      # create the local D1 schema
vp dev --port 3000
```

`vp dev` uses a local SQLite file when the D1 binding is absent. Set
`LOCAL_DB_PATH` to use a different file.

## Commands

```bash
vp dev --port 3000      # dev server
vp build                # production build (Cloudflare Worker)
vp test                 # unit + data-layer integration tests
vp check                # format, lint and type check
vp check --fix          # apply formatting/lint fixes
vp run deploy:worker    # deploy with wrangler
```

Database:

```bash
vp run db:generate       # drizzle-kit generate + copy into migrations/
vp run db:migrate:local  # apply migrations to local D1
vp run db:migrate:remote # apply migrations to production D1
```

## Deploying

```bash
vp build
vp run db:migrate:remote
vp run deploy:worker
```

Set the Worker secrets before deploying:

```bash
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put SITE_URL           # e.g. https://trytrack.yefri.workers.dev
```

The D1 binding (`DB`) is declared in `vite.config.ts` and generated into
`.output/server/wrangler.json` at build time.

## Project layout

```
src/routes/          file-based routes (pages + /api handlers)
src/server/api/      D1 data functions (debts, expenses, users, …)
src/server/db/       Drizzle schema, client, helpers
src/server/auth.ts   Better Auth setup
src/lib/finance.ts   dashboard query/mutation hooks
migrations/          D1 migrations (wrangler)
scripts/             one-off tools (Gmail backfill import)
```

## Historical note

This app previously used Convex for its database, functions and auth. It now
runs entirely on Cloudflare with an empty D1 database.
