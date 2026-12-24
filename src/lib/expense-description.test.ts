import { describe, expect, test } from 'vite-plus/test'
import {
  formatMinutes,
  parseExpenseDescription,
} from '#/lib/expense-description'

const minutesOf = (time: string) =>
  parseExpenseDescription(`Shop · ${time}`).minutes
const titleOf = (segment: string) =>
  parseExpenseDescription(`Shop · ${segment}`).title

describe('parseExpenseDescription', () => {
  test('separates title and time, and drops the operation', () => {
    expect(
      parseExpenseDescription('Julio Alf* · 1:56 p. m. · op. 123456'),
    ).toEqual({ title: 'Julio Alf*', minutes: 836 })
    expect(
      parseExpenseDescription('DLC*UBER RIDES · 7:49 a. m. · op. 99'),
    ).toEqual({ title: 'DLC*UBER RIDES', minutes: 469 })
    expect(
      parseExpenseDescription('SA LISTO ARAMBURU II · op. 1 · 9:20 p. m.'),
    ).toEqual({ title: 'SA LISTO ARAMBURU II', minutes: 1280 })
  })

  test('drops an operation that names the bank', () => {
    expect(
      parseExpenseDescription(
        'DLC*UBER RIDES · 7:49 p. m. · operación BCP 151109',
      ),
    ).toEqual({ title: 'DLC*UBER RIDES', minutes: 1189 })
  })

  test.each(['Lunch', 'Cafe 24', '16:04', 'op. 123', 'A·16:04', '· 16:04'])(
    'keeps %j as the title',
    (title) => {
      expect(parseExpenseDescription(title)).toEqual({
        title,
        minutes: null,
      })
    },
  )

  test('trims the title and never leaves it empty', () => {
    expect(parseExpenseDescription('  Lunch  ').title).toBe('Lunch')
    expect(parseExpenseDescription(' · 16:04').title).toBe('· 16:04')
    expect(parseExpenseDescription('').title).toBe('')
  })

  test.each([
    ['1:56 p. m.', 836],
    ['1:56\u00a0p.\u00a0m.', 836],
    ['1:56\u202fp.\u00a0m.', 836],
    ['1:56 PM', 836],
    ['1:56pm', 836],
    ['7:49 a.m.', 469],
    ['12:00 a. m.', 0],
    ['12:00 p. m.', 720],
    ['16:04', 964],
    ['00:00', 0],
  ])('reads the time %j', (time, minutes) => {
    expect(minutesOf(time)).toBe(minutes)
  })

  test.each(['13:00 p. m.', '0:30 a. m.', '25:00', '24:00', '9:75', 'at 9:20'])(
    'leaves %j in the title',
    (time) => {
      expect(minutesOf(time)).toBeNull()
      expect(parseExpenseDescription(`Shop · ${time}`).title).toBe(
        `Shop · ${time}`,
      )
    },
  )

  test.each([
    'op. 123',
    'op 123',
    'OP. 00-12A',
    'operación 123',
    'Operación N° 123',
    'op. N° 123',
    'operación BCP 151109',
    'operación BCP 036241',
    'operacio\u0301n BCP 151109',
    'Operación BBVA N° 00-12A',
    'op. Yape 123',
    'op. 12 extra',
    'N° de operación 123',
    'Nro. operación 123',
  ])('drops the operation %j', (segment) => {
    expect(titleOf(segment)).toBe('Shop')
  })

  test.each([
    'op. abc',
    'op.',
    'opera2',
    'shop 12',
    'Open 24',
    'operación BCP',
  ])('does not take %j for an operation', (segment) => {
    expect(titleOf(segment)).toBe(`Shop · ${segment}`)
  })

  test('keeps unknown segments and repeated times in the title', () => {
    expect(
      parseExpenseDescription(
        'Shop · Lima · 16:04 · 17:00 · op. 1 · op. 2 · gift',
      ),
    ).toEqual({
      title: 'Shop · Lima · 17:00 · gift',
      minutes: 964,
    })
  })
})

test.each([
  [0, '12:00 AM'],
  [469, '7:49 AM'],
  [720, '12:00 PM'],
  [836, '1:56 PM'],
  [1439, '11:59 PM'],
])('formats %i minutes as %s', (minutes, expected) => {
  expect(formatMinutes(minutes)).toBe(expected)
})
