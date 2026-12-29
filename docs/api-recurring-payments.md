# API de pagos recurrentes

Para registrar un recibo de un servicio conocido, usa `PATCH` con el ID del servicio y el mes facturado. No envíes también el recibo a `POST /expenses`. La plantilla conserva su importe de referencia y cada mes tiene su propio importe pagado.

Usa la misma clave de servidor que en la [API de gastos](api-expenses.md). Define `EXPENSES_API_KEY` en el entorno de la automatización. No la incluyas en el cliente ni en registros.

## 1. Buscar el servicio y comprobar el mes

```bash
BASE=https://trytrack.yefri.workers.dev/api/v1
curl -sS -G "$BASE/recurring-payments" \
  -H "Authorization: Bearer $EXPENSES_API_KEY" \
  --data-urlencode 'email=cuenta@example.com' \
  --data-urlencode 'month=2026-12'
```

`GET` devuelve el catálogo de la cuenta en `payments`, incluso los servicios pausados, cancelados o sin pago. Comprueba la vigencia antes de automatizar. El arreglo `paid` contiene las marcas guardadas del mes. Una sugerencia visual basada en un gasto no constituye una marca guardada.

```json
{
  "ok": true,
  "month": "2026-12",
  "payments": [
    {
      "id": "servicio-1",
      "name": "Energía Sur",
      "category": "Servicios",
      "currency": "PEN",
      "amount": 80,
      "dueDay": 10,
      "startDate": "2026-01-01",
      "endDate": null,
      "status": "active",
      "paid": false
    }
  ],
  "paid": []
}
```

## 2. Registrar o corregir el pago

```bash
curl -sS -X PATCH "$BASE/recurring-payments" \
  -H "Authorization: Bearer $EXPENSES_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"email":"cuenta@example.com","id":"servicio-1","month":"2026-12","paid":true,"amount":93.40,"paidAt":"2026-12-09"}'
```

- Son obligatorios `email`, `id` del servicio y `paid` booleano. Usa el mes facturado `YYYY-MM` explícito, también en GET. Si lo omites se usa el mes actual UTC.
- `amount` es el importe positivo en la moneda del servicio. Se redondea a dos decimales. `paidAt` es la fecha efectiva `YYYY-MM-DD`, que puede caer en otro mes.
- La primera marca usa el importe de referencia y la fecha actual UTC si se omiten. Repetir la petición conserva una sola marca. En una corrección solo cambian los campos enviados.
- Para desmarcar, envía `paid:false` sin importe ni fecha. Esto conserva la plantilla.

Tras el `200`, repite el GET. Busca en `paid` una entrada con `recurringPaymentId: "servicio-1"`, `amount: 93.4` y `paidAt: "2026-12-09"`. El campo `paid[].id` identifica la marca y no sirve para PATCH. Si ya existe un gasto diario histórico, revísalo por separado. PATCH no lo elimina.

## 3. Detectar recibos automáticamente

Si tu integración recibe tanto compras como recibos, puede enviar cada movimiento una sola vez a la API de gastos.

```bash
curl -sS "$BASE/expenses" \
  -H "Authorization: Bearer $EXPENSES_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"email":"cuenta@example.com","description":"Recibo enero","merchant":"Energia Sur","amount":71.25,"currency":"PEN","spentAt":"2027-01-08"}'
```

La detección busca dentro de la cuenta un servicio activo con vencimiento vigente en el mes de `spentAt`, misma moneda y nombre completo igual a `merchant` o `description` tras normalizar mayúsculas, tildes y separadores. El importe puede variar.

| HTTP | Resultado y acción                                                                                                                                          |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200  | Una coincidencia. Devuelve `recurringPaymentId`, `month` y `paid:true`. No crea gasto diario. Repetir la misma fecha e importe devuelve el mismo resultado. |
| 409  | Varios candidatos o una marca distinta. No crea gasto ni sobrescribe la marca. Revisa el GET y corrige con PATCH si corresponde.                            |
| 201  | Sin coincidencia o con `detectRecurring:false`. Se creó un gasto diario con `id`. Evita reintentos ciegos de gastos ordinarios.                             |

Para nombres bancarios variables, monedas distintas o pagos fuera del mes facturado, identifica el servicio por ID y usa PATCH directamente. La detección descrita se aplica a la API pública de gastos.

## Administrar plantillas

- `POST /api/v1/recurring-payments` crea una plantilla y devuelve `201` con `{ "ok": true, "id": "..." }`. Envía una sola vez, por ejemplo, `{"email":"cuenta@example.com","name":"Energía Sur","amount":80,"currency":"PEN","dueDay":10,"startDate":"2026-01-01"}`. El día va de 1 a 31. Son opcionales `category`, `endDate` y `status` (`active` por defecto, `paused` o `cancelled`).
- `DELETE /api/v1/recurring-payments?id=...` elimina la plantilla. Con `email` y filtros por `name`, `category`, `currency` o `status` elimina todas las coincidencias y devuelve `deleted`.

Los errores comunes son `400` para JSON inválido, `401` para autorización inválida, `404` para cuenta o servicio inexistente, `422` para campos inválidos y `503` si falta la clave del servidor.
