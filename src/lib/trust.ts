// The trust hub's computed facts: the CRA countdown is derived at build
// time from the authored dates, never typed as a day count.

import { CRA_DATES } from '../config/trust'
import type { CraDate } from '../config/trust'

export interface CraCountdown extends CraDate {
  // Days elapsed since the date when it is in force, days remaining when
  // it is still ahead.
  days: number
  state: 'in-force' | 'upcoming'
}

const DAY_MS = 86_400_000

function utcMidnight(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

export function craCountdown(now: Date = new Date()): CraCountdown[] {
  const today = utcMidnight(now)
  return CRA_DATES.map((date) => {
    const target = Date.parse(`${date.iso}T00:00:00Z`)
    const delta = Math.round((target - today) / DAY_MS)
    return delta <= 0
      ? { ...date, days: -delta, state: 'in-force' as const }
      : { ...date, days: delta, state: 'upcoming' as const }
  })
}

export function pluralDays(n: number): string {
  return `${n} day${n === 1 ? '' : 's'}`
}
