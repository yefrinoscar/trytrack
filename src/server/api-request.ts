import { DebtConflictError } from './api/debts'
import { findUserByEmail } from './api/users'
import {
  API_DISABLED_MESSAGE,
  isApiAuthorized,
  isApiKeyConfigured,
  jsonResponse,
} from './api-key'

/** Request plumbing shared by the public debt endpoints. */

export type Fields = Record<string, string>

/** An error response thrown from anywhere inside `handleApi`. */
class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields?: Fields,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export function fail(status: number, message: string): never {
  throw new ApiError(status, message)
}

export function assertValid(fields: Fields) {
  if (Object.keys(fields).length > 0) {
    throw new ApiError(422, 'Validation failed.', fields)
  }
}

/** Checks the key, runs the handler and turns known errors into responses. */
export async function handleApi(
  request: Request,
  run: () => Promise<Response>,
): Promise<Response> {
  if (!isApiKeyConfigured()) {
    return jsonResponse({ error: API_DISABLED_MESSAGE }, 503)
  }
  if (!isApiAuthorized(request)) {
    return jsonResponse({ error: 'Unauthorized.' }, 401)
  }

  try {
    return await run()
  } catch (error) {
    if (error instanceof ApiError) {
      return jsonResponse(
        {
          error: error.message,
          ...(error.fields ? { fields: error.fields } : {}),
        },
        error.status,
      )
    }
    if (error instanceof DebtConflictError) {
      return jsonResponse({ error: error.message }, 409)
    }
    throw error
  }
}

export async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => undefined)
  if (body === undefined) {
    fail(400, 'Body must be valid JSON.')
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    fail(400, 'Body must be a JSON object.')
  }
  return body as Record<string, unknown>
}

export async function requireAccount(email: string) {
  const user = await findUserByEmail(email)
  return user ?? fail(404, `No account found for ${email}.`)
}

/** Accepts numbers and numeric strings; anything else is NaN. */
export function asNumber(value: unknown) {
  if (typeof value === 'number') return value
  return typeof value === 'string' && value.trim() ? Number(value) : Number.NaN
}

/** True for a real calendar day written as YYYY-MM-DD. */
export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}
