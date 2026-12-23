# API de deudas

Registra, consulta, edita, paga y borra deudas sin abrir la app. Funciona como
la [API de gastos](./api-expenses.md): misma clave, y el campo `email` indica de
qué cuenta es la deuda.

## Preparación

```bash
export KEY="tu_clave"   # la misma EXPENSES_API_KEY de gastos
export API="https://trytrack.yefri.workers.dev/api/v1"
```

Todas las peticiones llevan `Authorization: Bearer $KEY`. En los ejemplos,
cambia `tu@correo.com`, `ID_DEUDA` e `ID_PAGO` por tus valores.

| Acción           | Petición                                    |
| ---------------- | ------------------------------------------- |
| Registrar        | `POST /debts`                               |
| Consultar        | `GET /debts?email=`                         |
| Editar           | `PATCH /debts`                              |
| Borrar           | `DELETE /debts?id=` o `?email=` + un filtro |
| Pagar            | `POST /debt-payments`                       |
| Deshacer un pago | `DELETE /debt-payments?email=&id=`          |

## Registrar una deuda

| Campo      | Obligatorio | Reglas                                                                     |
| ---------- | ----------- | -------------------------------------------------------------------------- |
| `email`    | sí          | Cuenta dueña de la deuda                                                   |
| `name`     | sí          | No puede estar vacío                                                       |
| `balance`  | sí          | Lo que debes, mayor que `0`. Se redondea a 2 decimales                     |
| `currency` | sí          | 3 letras, por ejemplo `PEN` o `USD`                                        |
| `dueDate`  | sí          | Primer vencimiento, `YYYY-MM-DD`                                           |
| `lender`   | no          | A quién le debes. Por defecto `Personal ledger`                            |
| `type`     | no          | `Credit card`, `Loan`, `Mortgage` u `Other`. Por defecto `Other`           |
| `rate`     | no          | Tasa de interés, `0` o más. Solo informativa: no suma intereses a la cuota |
| `payments` | no          | Número de cuotas, de 1 a 600. Por defecto `1`                              |

Préstamo en 12 cuotas:

```bash
curl -X POST "$API/debts" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"email":"tu@correo.com","name":"Préstamo personal","lender":"BCP","type":"Loan","balance":6000,"currency":"PEN","rate":18.5,"payments":12,"dueDate":"2027-01-15"}'
```

Tarjeta de crédito en dólares:

```bash
curl -X POST "$API/debts" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"email":"tu@correo.com","name":"Visa","lender":"Interbank","type":"Credit card","balance":450.90,"currency":"USD","payments":3,"dueDate":"2027-01-05"}'
```

Un solo pago, con los campos mínimos:

```bash
curl -X POST "$API/debts" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"email":"tu@correo.com","name":"Préstamo de Ana","balance":200,"currency":"PEN","dueDate":"2026-12-31"}'
```

Responde `201` con `{"ok":true,"id":"ID_DEUDA"}`. Repetir la petición crea otra
deuda.

## Consultar deudas

```bash
# Todas
curl "$API/debts?email=tu@correo.com" -H "Authorization: Bearer $KEY"

# Por estado: active o closed
curl "$API/debts?email=tu@correo.com&status=active" -H "Authorization: Bearer $KEY"

# Una sola
curl "$API/debts?email=tu@correo.com&id=ID_DEUDA" -H "Authorization: Bearer $KEY"
```

Responde `200` con las deudas ordenadas por vencimiento:

```json
{
  "ok": true,
  "debts": [
    {
      "id": "ID_DEUDA",
      "name": "Laptop",
      "lender": "BCP",
      "type": "Loan",
      "currency": "PEN",
      "balance": 900,
      "originalBalance": 1000,
      "rate": 0,
      "payments": 10,
      "remainingInstallments": 9,
      "dueDate": "2027-02-15",
      "status": "active",
      "nextInstallment": {
        "number": 2,
        "amount": 100,
        "dueDate": "2027-02-15"
      },
      "paymentHistory": [
        {
          "id": "ID_PAGO",
          "planVersion": 1,
          "installmentNumber": 1,
          "amountPaid": 100,
          "paidAt": "2027-01-15",
          "createdAt": "2027-01-15T12:00:00.000Z"
        }
      ]
    }
  ]
}
```

`nextInstallment` es `null` cuando no queda nada por pagar.

## Pagar

| Campo               | Obligatorio | Reglas                                                          |
| ------------------- | ----------- | --------------------------------------------------------------- |
| `email`             | sí          | Cuenta dueña de la deuda                                        |
| `debtId`            | sí          | Deuda que pagas                                                 |
| `amount`            | no          | Por defecto, la próxima cuota. No puede superar el saldo        |
| `paidAt`            | no          | `YYYY-MM-DD`. Por defecto, hoy (UTC)                            |
| `requestId`         | no          | Texto único por pago. Reintentar con el mismo no paga dos veces |
| `installmentNumber` | no          | Devuelve `409` si no es la próxima cuota                        |

La próxima cuota completa:

```bash
curl -X POST "$API/debt-payments" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"email":"tu@correo.com","debtId":"ID_DEUDA"}'
```

Un monto libre, con fecha y protección contra pagos dobles:

```bash
curl -X POST "$API/debt-payments" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"email":"tu@correo.com","debtId":"ID_DEUDA","amount":800,"paidAt":"2027-01-14","requestId":"prestamo-2027-01"}'
```

Responde `201` con `id` (el del pago), `payment` y la deuda actualizada en
`debt`. Si el `requestId` ya se usó, responde `200` con el pago original.

Todo pago cuenta como la próxima cuota, sea cual sea el monto. Con un monto
libre, el saldo se reparte entre las cuotas restantes. Al llegar a `0`, la deuda
se cierra.

### Deshacer el último pago

```bash
curl -X DELETE "$API/debt-payments?email=tu@correo.com&id=ID_PAGO" \
  -H "Authorization: Bearer $KEY"
```

Solo se puede deshacer el pago más reciente de la deuda. Restaura el saldo, pero
`dueDate` no retrocede; corrígela con `PATCH` si hace falta.

## Editar una deuda

Envía `email`, `id` y solo los campos que cambian: cualquiera de los de
registrar, más `status` (`active` o `closed`).

```bash
# Nombre y vencimiento
curl -X PATCH "$API/debts" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"email":"tu@correo.com","id":"ID_DEUDA","name":"Préstamo BCP","dueDate":"2027-01-20"}'

# Repartir el saldo en 6 cuotas
curl -X PATCH "$API/debts" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"email":"tu@correo.com","id":"ID_DEUDA","payments":6}'
```

Responde `200` con la deuda actualizada en `debt`.

- Para registrar un pago usa `/debt-payments`, no `balance`: así queda en el
  historial.
- Si ya hay cuotas pagadas, cambiar `payments` crea un plan nuevo desde el mes
  siguiente. En ese caso envía `payments` solo; con otros campos devuelve `409`.
- Una deuda pagada por completo no se reabre con `PATCH`: deshaz su último pago.

## Borrar deudas

Borra también el historial de pagos y **no se puede deshacer**.

```bash
# Una
curl -X DELETE "$API/debts?email=tu@correo.com&id=ID_DEUDA" \
  -H "Authorization: Bearer $KEY"

# Todas las cerradas
curl -X DELETE "$API/debts?email=tu@correo.com&status=closed" \
  -H "Authorization: Bearer $KEY"
```

Sin `id`, hace falta al menos un filtro: `name`, `lender`, `type`, `currency` o
`status`. La coincidencia es exacta y varios filtros se combinan. Responde `200`
con `{"ok":true,"deleted":1}`.

## Errores

| Código | Cuándo                                                                      |
| ------ | --------------------------------------------------------------------------- |
| `400`  | El cuerpo no es un objeto JSON                                              |
| `401`  | Falta la clave o es incorrecta                                              |
| `404`  | La cuenta no existe, o no tiene esa deuda o ese pago                        |
| `409`  | El estado de la deuda no lo permite (ya pagada, monto mayor al saldo, etc.) |
| `422`  | Campos inválidos (detalle en `fields`) o falta un filtro                    |
| `503`  | `EXPENSES_API_KEY` no está configurada en el Worker                         |
