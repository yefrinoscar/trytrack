export interface ExpenseDescriptionParts {
  /** Description without the recognised time and operation segments. */
  title: string
  /** Minutes after midnight, or null. */
  minutes: number | null
  /** Operation number as written, without the "op." prefix, or null. */
  operation: string | null
}

// `\s` also matches the non-breaking spaces (U+00A0, U+202F) found in "p. m.".
const SEPARATOR = /\s+·\s+/
const TIME = /^(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s*m\.?)?$/i
const OPERATION = /^op(?:eraci[oó]n)?(?:\.\s*|\s+)(?:n[°º]\s*)?(\S*\d\S*)$/i

function parseTime(segment: string) {
  const match = TIME.exec(segment)
  if (!match) return null

  const hours = Number(match[1])
  const minutes = Number(match[2])
  const period = match[3]?.toLowerCase()
  if (minutes > 59) return null
  if (!period) return hours > 23 ? null : hours * 60 + minutes
  if (hours < 1 || hours > 12) return null
  return ((hours % 12) + (period === 'p' ? 12 : 0)) * 60 + minutes
}

/** Splits "Julio Alf* · 1:56 p. m. · op. 123456" into its parts. */
export function parseExpenseDescription(
  description: string,
): ExpenseDescriptionParts {
  const [first, ...rest] = description.trim().split(SEPARATOR)
  const title = [first]
  let minutes: number | null = null
  let operation: string | null = null

  for (const segment of rest) {
    const time: number | null = minutes === null ? parseTime(segment) : null
    const number: string | undefined =
      operation === null ? OPERATION.exec(segment)?.[1] : undefined

    if (time !== null) minutes = time
    else if (number) operation = number
    else title.push(segment)
  }

  return { title: title.join(' · '), minutes, operation }
}

/** 836 -> "1:56 PM" */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = String(minutes % 60).padStart(2, '0')
  return `${hours % 12 || 12}:${rest} ${hours < 12 ? 'AM' : 'PM'}`
}
